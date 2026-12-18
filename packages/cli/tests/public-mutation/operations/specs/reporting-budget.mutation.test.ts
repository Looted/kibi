import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as discovery from "../../../../src/public/operations/discovery-executors.js";
import type {
  OperationContext,
  PrologPort,
  PrologQueryResult,
} from "../../../../src/public/operations/runtime-types.js";
import {
  COVERAGE_FULL_LISTING,
  executeCoverage,
  summarizeSymbolRepairPlan,
} from "../../../../src/public/operations/specs/reporting.js";

const roots: string[] = [];
const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const json = (value: unknown): PrologQueryResult => ({
  success: true,
  bindings: { JsonString: JSON.stringify(value) },
});

function engine(respond: (goal: string) => unknown) {
  const goals: string[] = [];
  const prolog = {
    oneShotMode: true,
    goals,
    async query(goal: string) {
      goals.push(goal);
      return json(respond(goal));
    },
  };
  return prolog as unknown as PrologPort & { goals: string[] };
}

function context(prolog: PrologPort): OperationContext {
  const root = mkdtempSync(join(tmpdir(), "kibi-coverage-budget-"));
  roots.push(root);
  return {
    workspaceRoot: root,
    signal: new AbortController().signal,
    clock: () => new Date("2026-03-04T05:06:07.000Z"),
    prolog,
  } as OperationContext;
}

function row(index: number, size = 300) {
  return {
    id: `REQ-${String(index).padStart(3, "0")}`,
    proofStatus: "missing",
    proofGaps: [],
    proofRepairs: [],
    note: "x".repeat(size),
    testResolutions: [{ test: "TEST-a", resolved: true }],
    proofStages: {
      semanticInventory: { status: "missing", detail: "y".repeat(20) },
    },
  };
}

/** An engine answering every coverage page from `all`, as the real one does. */
function paged(
  all: readonly unknown[],
  extra: Record<string, unknown> = { matched: all.length },
) {
  return engine((goal) => {
    if (!goal.includes("coverage_report_json")) return {};
    const numbers = [...goal.matchAll(/, (\d+), (\d+), '/g)].at(-1);
    const limit = Number(numbers?.[1]);
    const offset = Number(numbers?.[2]);
    return {
      summary: { total: all.length },
      rows: all.slice(offset, offset + limit),
      ...extra,
    };
  });
}

function quietStatus() {
  spies.push(
    spyOn(discovery, "executeStatus").mockResolvedValue({
      content: [],
    } as never),
  );
}

const sizeOf = (value: unknown) => JSON.stringify(value).length;

describe("the full-listing marker", () => {
  test("is the process-wide registry symbol", () => {
    expect(COVERAGE_FULL_LISTING as symbol).toBe(
      Symbol.for("kibi.coverage.fullListing"),
    );
  });
});

describe("summarizeSymbolRepairPlan", () => {
  test("reduces each list to its length and keeps the rest", () => {
    const summary = summarizeSymbolRepairPlan({
      version: 2,
      items: [1, 2, 3],
      none: [],
      nested: { keep: [1] },
    });
    expect(summary).toMatchObject({
      version: 2,
      itemsCount: 3,
      noneCount: 0,
      nested: { keep: [1] },
    });
    expect(Object.keys(summary).sort()).toEqual([
      "hint",
      "itemsCount",
      "nested",
      "noneCount",
      "version",
    ]);
    expect(String(summary.hint)).toContain('fields: "full"');
  });
});

describe("kb_coverage plans by grouping and field detail", () => {
  test("a symbol report summarizes its symbol plan and has no requirement plan", async () => {
    quietStatus();
    const rows = [{ id: "SYM-a", coverage: 0 }];
    const summary = (
      await executeCoverage({ by: "symbol" }, context(paged(rows)))
    ).structuredContent as Record<string, unknown>;
    expect(summary).not.toHaveProperty("symbolRepairPlan");
    expect(summary).not.toHaveProperty("repairPlan");
    expect(summary).not.toHaveProperty("repairPlanSummary");
    expect(summary.symbolRepairPlanSummary).toMatchObject({
      hint: expect.stringContaining('fields: "full"'),
    });
    const full = (
      await executeCoverage(
        { by: "symbol", fields: "full" },
        context(paged(rows)),
      )
    ).structuredContent as Record<string, unknown>;
    expect(full).toHaveProperty("symbolRepairPlan");
    expect(full).not.toHaveProperty("symbolRepairPlanSummary");
    expect(full).not.toHaveProperty("repairPlan");
  });

  test("a requirement report has a requirement plan and no symbol plan", async () => {
    quietStatus();
    const rows = [row(1, 10)];
    for (const fields of [undefined, "full"] as const) {
      const data = (await executeCoverage({ fields }, context(paged(rows))))
        .structuredContent as Record<string, unknown>;
      expect(Object.keys(data)).not.toContain("symbolRepairPlan");
      expect(Object.keys(data)).not.toContain("symbolRepairPlanSummary");
      expect(Object.keys(data)).toContain(
        fields === "full" ? "repairPlan" : "repairPlanSummary",
      );
      expect(Object.keys(data)).not.toContain(
        fields === "full" ? "repairPlanSummary" : "repairPlan",
      );
    }
  });

  test("full fields keep each row whole and summary fields reduce it", async () => {
    quietStatus();
    const rows = [row(1, 10)];
    const full = (
      await executeCoverage({ fields: "full" }, context(paged(rows)))
    ).structuredContent;
    expect(full?.rows[0]).toHaveProperty("testResolutions");
    expect(full?.rows[0]?.proofStages).toEqual(rows[0]?.proofStages);
    const summary = (await executeCoverage({}, context(paged(rows))))
      .structuredContent;
    expect(summary?.rows[0]).not.toHaveProperty("testResolutions");
    const byType = (
      await executeCoverage({ by: "type" }, context(paged([{ ...row(1, 10) }])))
    ).structuredContent;
    expect(byType?.rows[0]).toHaveProperty("testResolutions");
  });
});

describe("kb_coverage size budget", () => {
  const rows = Array.from({ length: 10 }, (_, index) => row(index, 2000));

  test("a result exactly as large as the budget is not cut", async () => {
    quietStatus();
    const whole = (await executeCoverage({ limit: 10 }, context(paged(rows))))
      .structuredContent;
    const exact = sizeOf(whole);
    const kept = (
      await executeCoverage({ limit: 10 }, context(paged(rows)), {
        budget: exact,
      })
    ).structuredContent;
    expect(kept).toEqual(whole);
    expect(kept).not.toHaveProperty("truncated");
    const cut = (
      await executeCoverage({ limit: 10 }, context(paged(rows)), {
        budget: exact - 1,
      })
    ).structuredContent;
    expect(cut?.truncated).toBe(true);
    expect(cut?.rows.length).toBeLessThan(10);
  });

  test("shrinks in proportion to the overshoot", async () => {
    quietStatus();
    const big = Array.from({ length: 40 }, (_, index) => row(index, 400));
    const kept: number[] = [];
    for (const budget of [4000, 8000, 12_000]) {
      const data = (
        await executeCoverage({ limit: 40 }, context(paged(big)), { budget })
      ).structuredContent;
      expect(sizeOf(data)).toBeLessThanOrEqual(budget);
      const returned = data?.truncation?.returned ?? 0;
      kept.push(returned);
      expect(data?.rows.length).toBeLessThanOrEqual(returned);
      // The next page starts where this one ended.
      expect(data?.truncation?.nextOffset).toBe(returned);
      expect(data?.truncation?.omitted).toBe(40 - returned);
    }
    expect(kept).toEqual([5, 12, 20]);
  });

  test("stops reading pages once the rows read overflow the budget, but not at equal size", async () => {
    quietStatus();
    const many = Array.from({ length: 40 }, (_, index) => row(index));
    const shaped = (count: number) =>
      sizeOf(
        many.slice(0, count).map((entry) => {
          const { testResolutions: _drop, proofStages, ...rest } = entry;
          return {
            ...rest,
            proofStages: {
              semanticInventory: proofStages.semanticInventory.status,
            },
          };
        }),
      );
    const reads = async (budget: number) => {
      const prolog = paged(many);
      await executeCoverage({ limit: 40 }, context(prolog), { budget });
      return prolog.goals.filter((goal) =>
        goal.includes("coverage_report_json"),
      ).length;
    };
    // Exactly one page fills the budget: a second page is still read.
    expect(await reads(shaped(10))).toBe(2);
    // One character less, and the first page is enough.
    expect(await reads(shaped(10) - 1)).toBe(1);
    expect(await reads(shaped(20) - 1)).toBe(2);
    // A whole-report reader reads everything.
    const prolog = paged(many);
    await executeCoverage(
      { [COVERAGE_FULL_LISTING]: true, limit: 40 } as never,
      context(prolog),
      {
        budget: 10,
      },
    );
    expect(
      prolog.goals.filter((goal) => goal.includes("coverage_report_json")),
    ).toHaveLength(4);
  });

  test("plans cover exactly the rows kept", async () => {
    quietStatus();
    const data = (
      await executeCoverage(
        { limit: 10, offset: 2, tags: ["b", "a"], fields: "full" },
        context(paged([...rows, ...rows, ...rows].map((entry, i) => row(i)))),
        { budget: 6000 },
      )
    ).structuredContent;
    const kept = data?.rows.length ?? 0;
    expect(kept).toBeGreaterThan(0);
    expect(kept).toBeLessThan(10);
    expect(data?.repairPlan?.scope).toMatchObject({
      by: "req",
      tags: ["a", "b"],
      offset: 2,
      limit: kept,
    });
  });

  test("a whole page keeps the requested limit in its plan", async () => {
    quietStatus();
    const data = (
      await executeCoverage(
        { limit: 7, fields: "full" },
        context(paged([row(1, 10), row(2, 10)])),
      )
    ).structuredContent;
    expect(data?.repairPlan?.scope).toMatchObject({ by: "req", limit: 7 });
  });
});

describe("kb_coverage truncation details", () => {
  const small = (count: number) =>
    Array.from({ length: count }, (_, index) => row(index, 10));

  test("a page of a longer report that fits is not truncated", async () => {
    quietStatus();
    const data = (
      await executeCoverage(
        { limit: 3, offset: 1 },
        context(paged(small(40), { matched: 40 })),
      )
    ).structuredContent as Record<string, unknown>;
    expect(data.rows).toHaveLength(3);
    expect(data).not.toHaveProperty("truncated");
    expect(data).not.toHaveProperty("truncation");
  });

  test("the last page of a report is not truncated", async () => {
    quietStatus();
    const all = small(12);
    const data = (
      await executeCoverage(
        { limit: 10, offset: 4 },
        context(paged(all, { matched: 12 })),
      )
    ).structuredContent as Record<string, unknown>;
    expect(data.rows).toHaveLength(8);
    expect(data).not.toHaveProperty("truncated");
  });

  test("a short page of a longer report says where to continue", async () => {
    quietStatus();
    const data = (
      await executeCoverage(
        { limit: 10, offset: 5 },
        context(
          engine((goal) =>
            goal.includes("coverage_report_json")
              ? { summary: {}, rows: small(3), matched: 40 }
              : {},
          ),
        ),
      )
    ).structuredContent;
    expect(data?.truncation).toMatchObject({
      returned: 3,
      total: 40,
      omitted: 32,
      nextOffset: 8,
    });
    expect(data?.truncation?.hint).toContain("Rows past the budget");
  });

  test("a budget below one share of every row still keeps a row", async () => {
    quietStatus();
    const data = (
      await executeCoverage(
        { limit: 2 },
        context(paged([row(0, 10_000), row(1, 10_000)])),
        { budget: 3000 },
      )
    ).structuredContent;
    expect(data?.truncation?.returned).toBe(1);
    expect(sizeOf(data)).toBeLessThanOrEqual(3000);
  });

  test("a matched count that is not a number is ignored", async () => {
    quietStatus();
    const big = Array.from({ length: 10 }, (_, index) => row(index, 3000));
    for (const matched of [null, "10"]) {
      const data = (
        await executeCoverage({ limit: 10 }, context(paged(big, { matched })))
      ).structuredContent;
      expect(data?.truncation).toBeDefined();
      expect(data?.truncation).not.toHaveProperty("total");
      expect(data?.truncation).not.toHaveProperty("omitted");
      expect(data?.truncation).not.toHaveProperty("nextOffset");
      expect(data?.truncation?.hint).toContain("Rows past the budget");
    }
  });

  test("the last rows of a report cut by the budget have nothing after them", async () => {
    quietStatus();
    const big = Array.from({ length: 10 }, (_, index) => row(index, 3000));
    const data = (
      await executeCoverage(
        { limit: 10, offset: 0 },
        context(paged(big, { matched: 10 })),
      )
    ).structuredContent;
    const kept = data?.rows.length ?? 0;
    expect(data?.truncation).toMatchObject({ total: 10, omitted: 10 - kept });
    // The report ends here when every row was read and kept.
    const full = (
      await executeCoverage(
        { limit: 10, fields: "full" },
        context(paged(big, { matched: 10 })),
        { budget: 1_000_000 },
      )
    ).structuredContent;
    expect(full).not.toHaveProperty("truncation");
  });

  test("an overflow with every row kept says the result was cut to the budget", async () => {
    quietStatus();
    const data = (
      await executeCoverage(
        { limit: 1 },
        context(paged([row(0, 40_000)], { matched: 1 })),
      )
    ).structuredContent;
    expect(data?.truncation?.hint).toBe(
      "The result was cut to the budget; omittedFields names the parts left out.",
    );
    const rowsLeft = (
      await executeCoverage(
        { limit: 10 },
        context(
          paged(
            Array.from({ length: 10 }, (_, index) => row(index, 3000)),
            { matched: 10 },
          ),
        ),
      )
    ).structuredContent;
    expect(rowsLeft?.truncation?.hint).toBe(
      "Rows past the budget were left out; page with offset, or narrow with tags or statuses.",
    );
  });
});
