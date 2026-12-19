import { describe, expect, test } from "bun:test";
import {
  type CheckStructuredContent,
  fitScopedCheckToBudget,
  fitSymbolDebtToBudget,
  pageCheckFindings,
} from "../../../src/public/operations/check-format-shared.js";
import { RESULT_CEILING_CHARS } from "../../../src/public/operations/result-budget.js";
import type { Violation } from "../../../src/utils/rule-registry.js";

const size = (value: unknown) => JSON.stringify(value).length;

function violation(index: number, extra: Partial<Violation> = {}): Violation {
  return {
    rule: "required-fields",
    entityId: `REQ-${String(index).padStart(3, "0")}`,
    description: "Missing required field: title",
    suggestion: "Add title",
    ...extra,
  } as Violation;
}

function diagnostic(index: number, message?: string) {
  return {
    category: "integrity",
    severity: "error",
    message: message ?? `diagnostic ${String(index).padStart(3, "0")}`,
  };
}

function content(
  count: number,
  extra: Record<string, unknown> = {},
): CheckStructuredContent {
  return {
    violations: Array.from({ length: count }, (_, i) => violation(i)),
    count,
    evaluated: { rules: [] },
    diagnostics: Array.from({ length: count }, (_, i) => diagnostic(i)),
    ...extra,
  } as unknown as CheckStructuredContent;
}

/** A budget at which the fitted result fills it exactly, within a window. */
function exactBudget(
  input: CheckStructuredContent,
  from: number,
  to: number,
  accept: (fitted: CheckStructuredContent) => boolean,
): number {
  for (let budget = from; budget <= to; budget += 1) {
    const fitted = fitScopedCheckToBudget(input, budget);
    if (size(fitted) === budget && accept(fitted)) return budget;
  }
  throw new Error("no budget that the result fills exactly");
}

const bigPlan = (chars: number) =>
  ({
    planHash: "h",
    status: "ready",
    summary: {},
    actions: [
      { id: "a1", code: "c", state: "blocked", detail: "d".repeat(chars) },
    ],
  }) as never;

describe("a kept plan", () => {
  const margin = RESULT_CEILING_CHARS - 4_000;
  /** Content whose kept-plan result is exactly `target` characters. */
  const planned = (target: number, extra: Record<string, unknown> = {}) => {
    const build = (chars: number) =>
      content(1, { migrationPlan: bigPlan(chars), ...extra });
    return build(target - size(build(0)));
  };

  test("stays whole at the margin below the result ceiling and is summarized past it", () => {
    const at = planned(margin);
    expect(size(at)).toBe(margin);
    const big = RESULT_CEILING_CHARS + 10_000;
    const kept = fitScopedCheckToBudget(at, big, true, true);
    expect(kept).toBe(at);
    const past = planned(margin + 1);
    // Over the budget by a violation list that the cut then reduces.
    const withFindings = (input: CheckStructuredContent) =>
      ({
        ...input,
        ...content(80),
        migrationPlan: input.migrationPlan,
      }) as CheckStructuredContent;
    const budget = size(withFindings(past)) - 1_000;
    const left = fitScopedCheckToBudget(withFindings(past), budget, true, true);
    expect(left.migrationPlan).toBeUndefined();
    expect(left.migrationPlanSummary?.hint).toContain(
      "too large to return whole",
    );
    expect(left.truncation?.hint).toContain("too large to return whole");
    // Just inside the margin the plan is kept whole.
    const inside = withFindings(planned(margin - 1_100));
    const keptInside = fitScopedCheckToBudget(
      inside,
      size(inside) - 1_000,
      true,
      true,
    );
    expect(keptInside.migrationPlan).toBeDefined();
    expect(size(keptInside)).toBeLessThanOrEqual(size(inside) - 1_000);
  });

  test("only a plan that was asked for in full and is present is left out", () => {
    const huge = RESULT_CEILING_CHARS + 10_000;
    const withPlan = planned(margin + 2_000);
    // Not asked for in full: a result within its budget is returned whole.
    expect(fitScopedCheckToBudget(withPlan, huge, true, false)).toBe(withPlan);
    // Asked for in full but absent: the size alone leaves nothing out.
    const bulky = content(1, {
      qualityDiagnostics: [],
      nextActions: ["n".repeat(margin + 2_000)],
    });
    expect(size(bulky)).toBeGreaterThan(margin);
    expect(fitScopedCheckToBudget(bulky, huge, true, true)).toBe(bulky);
  });
});

describe("fitSymbolDebtToBudget at its boundaries", () => {
  const files = Array.from({ length: 4 }, (_, index) => ({
    path: `src/f${index}.ts`,
    unrecorded: ["a", "b"],
  }));
  const debt = { total: 8, fileCount: 4, files };
  const input = content(1);
  const bare = size({
    ...input,
    symbolDebt: { ...debt, files: [], filesOmitted: files.length },
  });
  const cost = size(files[0]) + 1;

  test("a debt that exactly fills the budget is kept whole", () => {
    expect(
      fitSymbolDebtToBudget(input, debt, size({ ...input, symbolDebt: debt })),
    ).toBe(debt);
  });

  test("a file is listed only when its cost and the bare debt fit the budget", () => {
    expect(fitSymbolDebtToBudget(input, debt, bare + cost - 1)).toStrictEqual({
      ...debt,
      files: [],
      filesOmitted: 4,
    });
    expect(fitSymbolDebtToBudget(input, debt, bare + cost)).toStrictEqual({
      ...debt,
      files: [files[0]],
      filesOmitted: 3,
    });
    expect(
      fitSymbolDebtToBudget(input, debt, bare + cost * 2 + cost - 1),
    ).toStrictEqual({
      ...debt,
      files: files.slice(0, 2),
      filesOmitted: 2,
    });
  });
});

describe("pageCheckFindings at its boundaries", () => {
  const PAGE_HINT =
    "The rule selection's findings are listed in pages; call again with offset for the next page. kibi check --format json lists every finding.";
  const input = content(6);
  /** The size the page holds before any finding, as the paging counts it. */
  const bare = (budget: number) =>
    size({
      ...input,
      violations: [],
      diagnostics: [],
      truncated: true,
      truncation: {
        budgetChars: budget,
        returned: 6,
        total: 6,
        omitted: 6,
        nextOffset: 6,
        hint: PAGE_HINT,
      },
    });
  const cost = (index: number) =>
    size(input.violations[index]) + size(input.diagnostics[index]) + 2;

  const three = content(3);

  test("a later page of a result that fits the budget is still a page", () => {
    const page = pageCheckFindings(three, 1, true, false, 100_000);
    expect(page.violations).toStrictEqual(three.violations.slice(1));
    expect(page.diagnostics).toStrictEqual(three.diagnostics.slice(1));
    expect(page.truncated).toBe(true);
    expect(page.truncation as unknown).toStrictEqual({
      budgetChars: 100_000,
      returned: 2,
      total: 3,
      omitted: 0,
      hint: "This is the last page of the rule selection's findings.",
    });
  });

  test("findings are listed while the marker and their cost fit the budget", () => {
    // The marker names the budget, so find the budget it is counted at.
    let exact = bare(1) + cost(0) + cost(1);
    while (bare(exact) + cost(0) + cost(1) !== exact)
      exact = bare(exact) + cost(0) + cost(1);
    const page = pageCheckFindings(input, 0, true, false, exact);
    expect(page.violations).toStrictEqual(input.violations.slice(0, 2));
    expect(page.truncation).toMatchObject({ returned: 2, nextOffset: 2 });
    const short = pageCheckFindings(input, 0, true, false, exact - 1);
    expect(short.violations).toStrictEqual(input.violations.slice(0, 1));
  });

  test("a finding with no diagnostic costs and lists only itself", () => {
    const lone = content(30, { diagnostics: [diagnostic(0)] });
    const page = pageCheckFindings(lone, 0, true, false, 1_200);
    expect(size(page)).toBeLessThanOrEqual(1_200);
    expect(page.violations.length).toBeGreaterThan(1);
    expect(page.diagnostics).toStrictEqual(
      lone.diagnostics.slice(0, page.violations.length),
    );
    expect(page.diagnostics).toHaveLength(1);
  });

  test("a first page that holds every finding is not marked as cut", () => {
    const extra = Array.from({ length: 3 }, (_, i) => diagnostic(i));
    const trailing = {
      ...three,
      diagnostics: [...extra, diagnostic(9, "m".repeat(2_000))],
    } as CheckStructuredContent;
    const paged = { ...trailing, diagnostics: extra };
    const budget = size(paged);
    expect(size(trailing)).toBeGreaterThan(budget);
    const page = pageCheckFindings(trailing, 0, true, false, budget + 400);
    expect(page.truncated).toBeUndefined();
    expect(page.truncation).toBeUndefined();
    expect(page.violations).toStrictEqual(three.violations);
  });

  test("a page that exactly fills the budget is returned whole, plan included", () => {
    const plan = bigPlan(RESULT_CEILING_CHARS);
    const single = content(1);
    const trailing = {
      ...single,
      migrationPlan: plan,
      diagnostics: [...single.diagnostics, diagnostic(9, "m".repeat(2_000))],
    } as CheckStructuredContent;
    const exact = size({ ...trailing, diagnostics: single.diagnostics });
    expect(size(trailing)).toBeGreaterThan(exact);
    const page = pageCheckFindings(trailing, 0, true, true, exact);
    expect(page.migrationPlan).toBe(plan);
    expect(page.violations).toStrictEqual(single.violations);
    expect(page.truncated).toBeUndefined();
  });
});

describe("fitScopedCheckToBudget stages", () => {
  const plan = {
    planHash: "h",
    status: "ready",
    summary: {},
    actions: Array.from({ length: 30 }, (_, i) => ({
      id: `a${i}`,
      code: "c",
      state: "ready",
      detail: "d".repeat(60),
    })),
  } as never;

  test("a plan summary that still exceeds the budget leaves the findings to be cut", () => {
    const input = content(60, { migrationPlan: plan });
    const budget = 2_500;
    const fitted = fitScopedCheckToBudget(input, budget);
    expect(fitted.migrationPlanSummary).toBeDefined();
    expect(size(fitted)).toBeLessThanOrEqual(budget);
    expect(fitted.violations.length).toBeLessThan(60);
    expect(fitted.violationGroups?.length).toBeGreaterThan(0);
  });

  test("a plan summary that exactly fills the budget ends the cut", () => {
    const input = content(2, { migrationPlan: plan });
    const budget = exactBudget(
      input,
      300,
      4_000,
      (fitted) =>
        fitted.migrationPlanSummary !== undefined &&
        fitted.violationGroups === undefined,
    );
    expect(fitScopedCheckToBudget(input, budget).violations).toStrictEqual(
      input.violations,
    );
  });

  test("findings are listed in a smaller share when the groups of the rest need the room", () => {
    // Every finding has a rule of its own, so the groups of the rest are big.
    const input = {
      ...content(60),
      violations: Array.from({ length: 60 }, (_, i) =>
        violation(i, { rule: `rule-${i}` }),
      ),
    } as CheckStructuredContent;
    const budget = 9_000;
    const fitted = fitScopedCheckToBudget(input, budget);
    expect(size(fitted)).toBeLessThanOrEqual(budget);
    expect(fitted.violations.length).toBeGreaterThan(0);
    expect(fitted.violations.length).toBeLessThan(60);
    expect(fitted.violationGroups).toHaveLength(60 - fitted.violations.length);
  });

  test("a share whose listing exactly fills the budget is kept", () => {
    const input = {
      ...content(60),
      violations: Array.from({ length: 60 }, (_, i) =>
        violation(i, { rule: `rule-${i}` }),
      ),
    } as CheckStructuredContent;
    const budget = exactBudget(
      input,
      3_000,
      9_000,
      (fitted) =>
        fitted.violations.length > 0 && fitted.violationGroups !== undefined,
    );
    expect(size(fitScopedCheckToBudget(input, budget))).toBe(budget);
  });

  test("a group keeps the tag of its findings", () => {
    const tagged = {
      ...content(40),
      violations: Array.from({ length: 40 }, (_, i) =>
        violation(i, { blocks: "commit" } as Partial<Violation>),
      ),
    } as CheckStructuredContent;
    const fitted = fitScopedCheckToBudget(tagged, 2_500);
    expect(fitted.violationGroups?.[0]).toMatchObject({ blocks: "commit" });
  });

  test("a finding is listed while its cost, with its diagnostic and separators, fits four fifths of the budget", () => {
    const input = content(200);
    const cost = size(violation(0)) + size(diagnostic(0)) + 2;
    for (const listed of [12, 13]) {
      // Room for `listed` findings less one character: one fewer is listed.
      let found: number | undefined;
      for (
        let budget = 1_500;
        budget < 6_000 && found === undefined;
        budget += 1
      ) {
        const base = size({
          ...input,
          truncated: true,
          truncation: {
            budgetChars: budget,
            hint: "The result was cut to its size budget. Narrow sourceFiles, or pass rules to page through those rules' findings; kibi check --format json lists every finding.",
          },
          violations: [],
          diagnostics: [],
        });
        const room = budget * 0.8 - base;
        if (room >= listed * cost - 1 && room < listed * cost) found = budget;
      }
      if (found === undefined) throw new Error("no budget");
      expect(fitScopedCheckToBudget(input, found).violations).toHaveLength(
        listed - 1,
      );
    }
  });
});

describe("fitScopedCheckToBudget impact lists", () => {
  /** A list of `count` strings that each cost `cost` characters in the cut. */
  const strings = (count: number, cost: number) =>
    Array.from({ length: count }, (_, i) => `${i}`.padEnd(cost - 3, "s"));
  const over = (lists: Record<string, unknown>) =>
    ({ ...content(60), ...lists }) as CheckStructuredContent;
  const budget = 10_000;

  test("lists that exactly fill their share are left whole", () => {
    const exact = (listSize: number) => {
      const lists = { sourceFiles: [""] };
      const fill = listSize - size([lists.sourceFiles]);
      return { sourceFiles: ["s".repeat(fill)] };
    };
    const input = over(exact(budget * 0.4));
    expect(size([input.sourceFiles])).toBe(budget * 0.4);
    const fitted = fitScopedCheckToBudget(input, budget);
    expect(fitted.sourceFiles).toStrictEqual(input.sourceFiles);
    expect(fitted.truncation?.lists).toBeUndefined();
    const more = over(exact(budget * 0.4 + 1));
    const cut = fitScopedCheckToBudget(more, budget);
    expect(cut.sourceFiles).toStrictEqual([]);
    expect(cut.truncation?.lists).toStrictEqual({
      sourceFiles: { returned: 0, total: 1 },
    });
  });

  test("a list takes up to half of what is left, each entry costing its size and a separator", () => {
    // Entries of cost 100 fill half of 4000 exactly; of cost 101, not quite.
    const hundred = over({ sourceFiles: strings(60, 100) });
    expect(size(hundred.sourceFiles?.[0])).toBe(99);
    expect(fitScopedCheckToBudget(hundred, budget).sourceFiles).toHaveLength(
      20,
    );
    const over101 = over({ sourceFiles: strings(60, 101) });
    expect(fitScopedCheckToBudget(over101, budget).sourceFiles).toHaveLength(
      19,
    );
  });

  test("what a list takes is no longer left for the lists after it", () => {
    const input = over({
      linkedEntities: strings(60, 100),
      nextActions: strings(60, 100),
    });
    const fitted = fitScopedCheckToBudget(input, budget);
    expect(fitted.linkedEntities).toHaveLength(20);
    expect(fitted.nextActions).toHaveLength(10);
    expect(fitted.truncation?.lists).toStrictEqual({
      linkedEntities: { returned: 20, total: 60 },
      nextActions: { returned: 10, total: 60 },
    });
  });

  test("a list cut for want of room lists each entry once", () => {
    const input = over({
      impactDiagnostics: [
        { id: "soft", blocks: "none" },
        { id: "hard", blocks: "commit" },
      ],
      sourceFiles: strings(60, 100),
    });
    const fitted = fitScopedCheckToBudget(input, budget);
    expect(fitted.impactDiagnostics as unknown).toStrictEqual([
      { id: "hard", blocks: "commit" },
      { id: "soft", blocks: "none" },
    ]);
    expect(fitted.sourceFiles?.length).toBeGreaterThan(0);
    expect(fitted.sourceFiles?.length).toBeLessThan(60);
  });

  test("only impact diagnostics are cut blocking first; other lists keep their order", () => {
    const blocking = (id: string) => ({ id, blocks: "commit" });
    const input = over({
      impactDiagnostics: Array.from({ length: 60 }, (_, i) => ({
        id: `d${i}`,
        blocks: i === 59 ? "commit" : "none",
        message: "m".repeat(100),
      })),
      nextActions: [{ id: "first", blocks: "none" }, blocking("second")],
    });
    const fitted = fitScopedCheckToBudget(input, budget);
    expect(fitted.nextActions).toStrictEqual(input.nextActions);
    const listed = fitted.impactDiagnostics as unknown as {
      id: string;
      blocks: string;
    }[];
    // The blocking one comes first, then the rest in their own order, once.
    expect(listed.map((entry) => entry.id).slice(0, 4)).toStrictEqual([
      "d59",
      "d0",
      "d1",
      "d2",
    ]);
    expect(new Set(listed.map((entry) => entry.id)).size).toBe(listed.length);
  });
});
