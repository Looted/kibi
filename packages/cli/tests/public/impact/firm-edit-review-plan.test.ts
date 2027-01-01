import { describe, expect, test } from "bun:test";
import { firmEditReviewPlan } from "../../../src/public/impact/firm-edit-gate.js";
import {
  type ChangedCheckContent,
  changedCheckContent,
  fitChangedCheckToBudget,
} from "../../../src/public/operations/changed-check.js";

const entry = (symbol: string, requirementId = "REQ-a", file = "src/a.ts") => ({
  requirementId,
  sourceFile: file,
  symbol,
  verdict: "keeps" as const,
  note: "" as const,
  statementVersion: "" as const,
});

const unreviewed = (
  reviews: readonly object[],
  extra: Record<string, unknown> = {},
) => ({
  id: "firm_edit_unreviewed",
  evidence: { reviewInput: { reviews, ...extra } },
});

describe("firmEditReviewPlan", () => {
  test("merges every unreviewed finding into one input with blank note and version", () => {
    expect(
      firmEditReviewPlan([
        unreviewed([entry("b", "REQ-b", "src/b.ts")]),
        unreviewed([entry("a"), entry("a2")]),
        unreviewed([entry("a")]),
      ]),
    ).toEqual({
      reviews: [entry("a"), entry("a2"), entry("b", "REQ-b", "src/b.ts")],
    });
  });

  test("never includes a finding whose review recorded that the change breaks the rule", () => {
    expect(
      firmEditReviewPlan([
        {
          id: "firm_edit_breaks_rule",
          evidence: { reviewInput: { reviews: [entry("broken", "REQ-x")] } },
        },
        unreviewed([entry("a")]),
      ]),
    ).toEqual({ reviews: [entry("a")] });
    expect(
      firmEditReviewPlan([
        {
          id: "firm_edit_breaks_rule",
          evidence: { reviewInput: { reviews: [entry("broken", "REQ-x")] } },
        },
        { id: "other" },
      ]),
    ).toBeUndefined();
  });

  test("asks for the staged code when any finding does", () => {
    expect(
      firmEditReviewPlan([
        unreviewed([entry("a")]),
        unreviewed([entry("b")], { staged: true }),
      ]),
    ).toEqual({ reviews: [entry("a"), entry("b")], staged: true });
  });

  test("skips a review row missing any one of its three names", () => {
    const whole = entry("a");
    const without = (key: string) =>
      Object.fromEntries(
        Object.entries(whole).filter(([name]) => name !== key),
      );
    expect(
      firmEditReviewPlan([
        unreviewed([
          without("requirementId"),
          without("sourceFile"),
          without("symbol"),
          { ...whole, requirementId: 7 },
          { ...whole, sourceFile: null },
          { ...whole, symbol: ["a"] },
          entry("kept"),
        ]),
      ]),
    ).toEqual({ reviews: [entry("kept")] });
  });

  test("skips an unreviewed finding that carries no evidence or no review list", () => {
    expect(
      firmEditReviewPlan([
        { id: "firm_edit_unreviewed" },
        unreviewed("not a list" as never),
        { id: "firm_edit_unreviewed", evidence: { reviewInput: {} } },
      ]),
    ).toBeUndefined();
  });

  test("skips malformed review rows", () => {
    expect(
      firmEditReviewPlan([
        unreviewed([{ requirementId: "REQ-a" }]),
        { id: "firm_edit_unreviewed", evidence: {} },
      ]),
    ).toBeUndefined();
  });
});

describe("firmEditReviewPlan in the changed check", () => {
  const plan = { reviews: [entry("a")] };
  const run = (structuredContent: Record<string, unknown>) =>
    changedCheckContent({
      exitCode: 1,
      stdout: `${JSON.stringify({ structuredContent })}\n`,
    });

  test("is passed through from the gate result", () => {
    const content = run({
      violations: [],
      diagnostics: [],
      firmEditReviewPlan: plan,
    });
    expect(content.firmEditReviewPlan).toEqual(plan);
    expect(run({ violations: [], diagnostics: [] })).not.toHaveProperty(
      "firmEditReviewPlan",
    );
  });

  test("survives a result cut to the size budget, whole", () => {
    const bigPlan = {
      reviews: Array.from({ length: 40 }, (_, index) =>
        entry(`symbol${index}`),
      ),
    };
    const violations = Array.from({ length: 200 }, (_, index) => ({
      rule: "symbol-traceability",
      entityId: `SYM-${index}`,
      description: "x".repeat(200),
    }));
    const content = run({
      violations,
      count: violations.length,
      diagnostics: [],
      firmEditReviewPlan: bigPlan,
    });
    const fitted: ChangedCheckContent = fitChangedCheckToBudget(
      content,
      0,
      20_000,
    );
    expect(fitted.truncated).toBe(true);
    expect(fitted.violations.length).toBeLessThan(violations.length);
    expect(fitted.firmEditReviewPlan).toEqual(bigPlan);
  });

  test("keeps the findings it answers ahead of other blocking ones when cut", () => {
    const blocking = (id: string, index: number) => ({
      id,
      blocking: true,
      message: `${id} ${index} ${"x".repeat(300)}`,
    });
    const stale = Array.from({ length: 200 }, (_, index) =>
      blocking("symbols_manifest_stale", index),
    );
    const unreviewed = Array.from({ length: 3 }, (_, index) =>
      blocking("firm_edit_unreviewed", index),
    );
    const cut = (firmEditReviewPlan?: unknown) =>
      fitChangedCheckToBudget(
        run({
          violations: [],
          diagnostics: [],
          qualityDiagnostics: [...stale, ...unreviewed],
          ...(firmEditReviewPlan === undefined ? {} : { firmEditReviewPlan }),
        }),
        0,
        20_000,
      ).qualityDiagnostics.map((finding) => finding.id);
    const withPlan = cut(plan);
    expect(withPlan.slice(0, 3)).toEqual(Array(3).fill("firm_edit_unreviewed"));
    expect(withPlan.length).toBeGreaterThan(3);
    // Without a plan the gate's own order stands.
    expect(cut()).not.toContain("firm_edit_unreviewed");
  });
});

describe("the verdict rows of a changed check", () => {
  const row = (symbol: string) => ({
    symbol,
    allowedVerdicts: ["keeps", "changes"],
    why: "w".repeat(200),
  });
  const content = (count: number) =>
    changedCheckContent({
      exitCode: 1,
      stdout: JSON.stringify({
        structuredContent: {
          violations: [],
          diagnostics: [],
          firmEditReviewVerdicts: Array.from({ length: count }, (_, index) =>
            row(`s${index}`),
          ),
        },
      }),
      stderr: "",
    });

  test("are passed on whole while the result fits, then lose their reasons", () => {
    expect(content(1).firmEditReviewVerdicts).toEqual([row("s0")]);
    expect(
      fitChangedCheckToBudget(content(3), 1, 4_000).firmEditReviewVerdicts,
    ).toEqual(
      ["s0", "s1", "s2"].map((symbol) => ({
        symbol,
        allowedVerdicts: ["keeps", "changes"],
      })),
    );
    // Too many to list row by row: grouped, and every symbol still named.
    expect(
      fitChangedCheckToBudget(content(60), 1, 4_000).firmEditReviewVerdicts,
    ).toEqual([
      {
        allowedVerdicts: ["keeps", "changes"],
        others: Array.from({ length: 60 }, (_, index) => ({
          symbol: `s${index}`,
        })),
      },
    ]);
    expect(
      fitChangedCheckToBudget(content(0), 1, 4_000).firmEditReviewVerdicts,
    ).toEqual([]);
  });
});
