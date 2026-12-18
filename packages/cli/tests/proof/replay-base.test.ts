import { describe, expect, test } from "bun:test";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import {
  REPLAY_BASE_VERSION,
  type ReplayReport,
  countOutcomes,
  isRestated,
  judgeRun,
  looksEnvironmental,
  looksUnrunnable,
  verdictFor,
  countVerdicts,
  type ReplayResult,
  planReplayBase,
  renderReplayBase,
} from "../../src/operations/proof/replay-base.js";

type Link = [type: string, from: string, to: string];

function entity(
  type: string,
  id: string,
  fields: Record<string, unknown> = {},
  sourceFile?: string,
): ExtractionResult {
  return {
    entity: {
      id,
      type,
      title: id,
      status: "active",
      source: `.kb/${id}.md`,
      ...fields,
    },
    relationships: [],
    ...(sourceFile === undefined ? {} : { sourceFile }),
  } as unknown as ExtractionResult;
}

function knowledge(
  results: ExtractionResult[],
  links: Link[],
): ExtractionResult[] {
  const byId = new Map(results.map((result) => [result.entity.id, result]));
  for (const [type, from, to] of links)
    (byId.get(from) as ExtractionResult).relationships.push({
      type,
      from,
      to,
    } as never);
  return results;
}

const firm = { firmness: "firm" };
const contract = {
  version: "kibi.proof-contract.v1",
  integration: "self-proof",
  required_proofs: [{ symbol_id: "SYM-t", target: "default" }],
};

/** A firm requirement verified through a scenario by one test. */
function world(
  overrides: {
    req?: Record<string, unknown>;
    test?: Record<string, unknown>;
    links?: Link[];
    extra?: ExtractionResult[];
    testFile?: string;
    codeFile?: string;
  } = {},
): ExtractionResult[] {
  return knowledge(
    [
      entity("req", "REQ-a", { ...firm, ...overrides.req }),
      entity("scenario", "SCEN-a"),
      entity("test", "TEST-a", {
        proof_contract: contract,
        ...overrides.test,
      }),
      entity("symbol", "SYM-t", {}, overrides.testFile ?? "tests/a.test.ts"),
      entity("symbol", "SYM-code", {}, overrides.codeFile ?? "src/a.ts"),
      ...(overrides.extra ?? []),
    ],
    [
      ["specified_by", "REQ-a", "SCEN-a"],
      ["verified_by", "SCEN-a", "TEST-a"],
      ["covered_by", "SYM-code", "TEST-a"],
      ["executable_for", "SYM-t", "TEST-a"],
      ...(overrides.links ?? []),
    ],
  );
}

const modified = (path: string) => ({ path, status: "M" });

describe("planReplayBase", () => {
  test("plans a test whose source and covered code both changed", () => {
    const plan = planReplayBase({
      knowledge: world(),
      changes: [modified("tests/a.test.ts"), modified("src/a.ts")],
    });
    expect(plan.firmTests).toBe(1);
    expect(plan.testsChanged).toBe(1);
    expect(plan.skipped).toStrictEqual([]);
    expect(plan.candidates).toStrictEqual([
      {
        testId: "TEST-a",
        requirementIds: ["REQ-a"],
        integration: "self-proof",
        testFiles: [
          {
            path: "tests/a.test.ts",
            basePath: "tests/a.test.ts",
            deleted: false,
          },
        ],
        codeFiles: ["src/a.ts"],
      },
    ]);
  });

  test("ignores a test whose code or source did not change", () => {
    const base = { knowledge: world() };
    expect(
      planReplayBase({ ...base, changes: [modified("src/a.ts")] }),
    ).toMatchObject({ firmTests: 1, testsChanged: 0, candidates: [] });
    expect(
      planReplayBase({ ...base, changes: [modified("tests/a.test.ts")] }),
    ).toMatchObject({ firmTests: 1, testsChanged: 1, candidates: [] });
  });

  test("counts the test's own source as the test, never as covered code", () => {
    const plan = planReplayBase({
      knowledge: world({
        links: [["covered_by", "SYM-t", "TEST-a"]],
        codeFile: "src/other.ts",
      }),
      changes: [modified("tests/a.test.ts")],
    });
    expect(plan.candidates).toStrictEqual([]);
  });

  test("reads the test's source from required proofs, bindings and executable_for", () => {
    const plan = planReplayBase({
      knowledge: world({
        test: {
          proof_bindings: [
            {
              symbol_id: "SYM-b",
              target: "default",
              source_file: "./tests/./b.ts",
            },
            { symbol_id: "SYM-missing", target: "default", source_file: "" },
            { symbol_id: "SYM-missing", target: "default" },
          ],
        },
        extra: [
          entity("symbol", "SYM-b", {}, "tests/b-symbol.ts"),
          entity("adr", "SYM-e"),
        ],
        links: [["executable_for", "SYM-e", "TEST-a"]],
      }),
      changes: [modified("tests/b.ts"), modified("src/a.ts")],
    });
    expect(
      plan.candidates[0]?.testFiles.map((file) => file.path),
    ).toStrictEqual(["tests/b.ts"]);
    const viaSymbol = planReplayBase({
      knowledge: world({
        test: {
          proof_bindings: [{ symbol_id: "SYM-b", target: "default" }],
        },
        extra: [entity("symbol", "SYM-b", {}, "tests/b-symbol.ts")],
      }),
      changes: [modified("tests/b-symbol.ts"), modified("src/a.ts")],
    });
    expect(viaSymbol.candidates).toHaveLength(1);
  });

  test("falls back to the entity source when a symbol names no source file", () => {
    const knowledgeBase = world();
    const symbol = knowledgeBase.find(
      (result) => result.entity.id === "SYM-t",
    ) as ExtractionResult;
    delete (symbol as { sourceFile?: string }).sourceFile;
    symbol.entity.source = "tests\\a.test.ts";
    const plan = planReplayBase({
      knowledge: knowledgeBase,
      changes: [modified("tests/a.test.ts"), modified("src/a.ts")],
    });
    expect(plan.candidates).toHaveLength(1);
  });

  test("finds tests through every link a requirement can have", () => {
    const viaValidates = planReplayBase({
      knowledge: world({
        links: [["validates", "TEST-a", "SCEN-a"]],
      }),
      changes: [modified("tests/a.test.ts"), modified("src/a.ts")],
    });
    expect(viaValidates.candidates).toHaveLength(1);
    const direct = planReplayBase({
      knowledge: knowledge(
        [
          entity("req", "REQ-a", firm),
          entity("test", "TEST-d", { proof_contract: contract }),
          entity("test", "TEST-v", { proof_contract: contract }),
          entity("symbol", "SYM-t", {}, "tests/a.test.ts"),
          entity("symbol", "SYM-code", {}, "src/a.ts"),
        ],
        [
          ["validates", "TEST-d", "REQ-a"],
          ["verified_by", "REQ-a", "TEST-v"],
          ["covered_by", "SYM-code", "TEST-d"],
          ["covered_by", "SYM-code", "TEST-v"],
          ["executable_for", "SYM-t", "TEST-d"],
          ["executable_for", "SYM-t", "TEST-v"],
        ],
      ),
      changes: [modified("tests/a.test.ts"), modified("src/a.ts")],
    });
    expect(
      direct.candidates.map((candidate) => candidate.testId),
    ).toStrictEqual(["TEST-d", "TEST-v"]);
  });

  test("ignores requirements that are not current and firm", () => {
    const changes = [modified("tests/a.test.ts"), modified("src/a.ts")];
    for (const req of [
      { firmness: "default" },
      { status: "retired" },
      { status: "deprecated" },
    ])
      expect(
        planReplayBase({ knowledge: world({ req }), changes }).firmTests,
      ).toBe(0);
    const superseded = planReplayBase({
      knowledge: world({
        extra: [entity("req", "REQ-new", { firmness: "default" })],
        links: [["supersedes", "REQ-new", "REQ-a"]],
      }),
      changes,
    });
    expect(superseded.firmTests).toBe(0);
    const notReq = planReplayBase({
      knowledge: world({
        extra: [entity("adr", "ADR-x")],
        links: [["supersedes", "ADR-x", "REQ-a"]],
      }),
      changes,
    });
    expect(notReq.firmTests).toBe(1);
  });

  test("ignores a retired test and a link to something that is not a test", () => {
    const changes = [modified("tests/a.test.ts"), modified("src/a.ts")];
    expect(
      planReplayBase({
        knowledge: world({ test: { status: "retired" } }),
        changes,
      }).firmTests,
    ).toBe(0);
    expect(
      planReplayBase({
        knowledge: world({
          extra: [entity("scenario", "SCEN-b")],
          links: [
            ["verified_by", "REQ-a", "SCEN-b"],
            ["verified_by", "REQ-a", "TEST-gone"],
          ],
        }),
        changes,
      }).firmTests,
    ).toBe(1);
  });

  test("lists each test once with every firm requirement it verifies", () => {
    const plan = planReplayBase({
      knowledge: world({
        extra: [entity("req", "REQ-b", firm)],
        links: [
          ["verified_by", "REQ-b", "TEST-a"],
          ["verified_by", "REQ-b", "TEST-a"],
        ],
      }),
      changes: [modified("tests/a.test.ts"), modified("src/a.ts")],
    });
    expect(plan.candidates[0]?.requirementIds).toStrictEqual([
      "REQ-a",
      "REQ-b",
    ]);
  });

  test("orders candidates by test id", () => {
    const plan = planReplayBase({
      knowledge: knowledge(
        [
          entity("req", "REQ-a", firm),
          entity("test", "TEST-z", { proof_contract: contract }),
          entity("test", "TEST-b", { proof_contract: contract }),
          entity("symbol", "SYM-t", {}, "tests/a.test.ts"),
          entity("symbol", "SYM-code", {}, "src/a.ts"),
        ],
        [
          ["verified_by", "REQ-a", "TEST-z"],
          ["verified_by", "REQ-a", "TEST-b"],
          ["covered_by", "SYM-code", "TEST-z"],
          ["covered_by", "SYM-code", "TEST-b"],
          ["executable_for", "SYM-t", "TEST-z"],
          ["executable_for", "SYM-t", "TEST-b"],
        ],
      ),
      changes: [modified("tests/a.test.ts"), modified("src/a.ts")],
    });
    expect(plan.candidates.map((candidate) => candidate.testId)).toStrictEqual([
      "TEST-b",
      "TEST-z",
    ]);
  });

  test("skips a test whose source the range adds", () => {
    const plan = planReplayBase({
      knowledge: world(),
      changes: [{ path: "tests/a.test.ts", status: "A" }, modified("src/a.ts")],
    });
    expect(plan.candidates).toStrictEqual([]);
    expect(plan.skipped).toStrictEqual([
      {
        testId: "TEST-a",
        requirementIds: ["REQ-a"],
        outcome: "skipped",
        verdict: "skipped",
        reasonCode: "test_added",
        reason:
          "the range adds the test's source, so there is no earlier version to replay",
        integration: "self-proof",
        testFiles: ["tests/a.test.ts"],
        codeFiles: ["src/a.ts"],
      },
    ]);
  });

  test("a skipped test without a contract names no integration", () => {
    const plan = planReplayBase({
      knowledge: world({ test: { proof_contract: undefined } }),
      changes: [{ path: "tests/a.test.ts", status: "A" }, modified("src/a.ts")],
    });
    expect(plan.skipped[0]).not.toHaveProperty("integration");
    const candidate = planReplayBase({
      knowledge: world({ test: { proof_contract: undefined } }),
      changes: [modified("tests/a.test.ts"), modified("src/a.ts")],
    });
    expect(candidate.candidates[0]).not.toHaveProperty("integration");
  });

  test("follows renames and deletions to the base path", () => {
    const renamed = planReplayBase({
      knowledge: world(),
      changes: [
        { path: "tests/a.test.ts", status: "R", oldPath: "tests/old.test.ts" },
        { path: "src/a.ts", status: "D" },
      ],
    });
    expect(renamed.candidates[0]?.testFiles).toStrictEqual([
      {
        path: "tests/a.test.ts",
        basePath: "tests/old.test.ts",
        deleted: false,
      },
    ]);
    const stale = planReplayBase({
      knowledge: world({ testFile: "tests/old.test.ts" }),
      changes: [
        { path: "tests/a.test.ts", status: "R", oldPath: "tests/old.test.ts" },
        modified("src/a.ts"),
      ],
    });
    expect(stale.candidates[0]?.testFiles).toStrictEqual([
      {
        path: "tests/a.test.ts",
        basePath: "tests/old.test.ts",
        deleted: false,
      },
    ]);
    const deleted = planReplayBase({
      knowledge: world(),
      changes: [{ path: "tests/a.test.ts", status: "D" }, modified("src/a.ts")],
    });
    expect(deleted.candidates[0]?.testFiles).toStrictEqual([
      { path: "tests/a.test.ts", basePath: "tests/a.test.ts", deleted: true },
    ]);
  });

  test("normalizes paths with parent segments", () => {
    const plan = planReplayBase({
      knowledge: world({
        testFile: "tests/x/../a.test.ts",
        codeFile: "../src/a.ts",
      }),
      changes: [modified("tests/a.test.ts"), modified("../src/a.ts")],
    });
    expect(plan.candidates).toHaveLength(1);
  });
});

describe("planReplayBase restated requirements", () => {
  const changes = [modified("tests/a.test.ts"), modified("src/a.ts")];
  const at = (statement: string) => ({ semantic_text: statement });

  test("names the requirements the range adds or rewrites", () => {
    const head = world({ req: at("Totals round to cents.") });
    const unchanged = planReplayBase({
      knowledge: head,
      baseKnowledge: world({ req: at("Totals round to cents.") }),
      changes,
    });
    expect(unchanged.candidates[0]).not.toHaveProperty(
      "restatedRequirementIds",
    );
    const rewritten = planReplayBase({
      knowledge: head,
      baseKnowledge: world({ req: at("Totals round half up.") }),
      changes,
    });
    expect(rewritten.candidates[0]?.restatedRequirementIds).toStrictEqual([
      "REQ-a",
    ]);
    const added = planReplayBase({
      knowledge: head,
      baseKnowledge: [],
      changes,
    });
    expect(added.candidates[0]?.restatedRequirementIds).toStrictEqual([
      "REQ-a",
    ]);
  });

  test("judges nothing without the base knowledge, and carries onto skipped tests", () => {
    expect(
      planReplayBase({ knowledge: world(), changes }).candidates[0],
    ).not.toHaveProperty("restatedRequirementIds");
    const skipped = planReplayBase({
      knowledge: world(),
      baseKnowledge: [],
      changes: [{ path: "tests/a.test.ts", status: "A" }, modified("src/a.ts")],
    });
    expect(skipped.skipped[0]?.restatedRequirementIds).toStrictEqual(["REQ-a"]);
  });
});

describe("judgeRun", () => {
  test("a clean exit passes and a failing one fails", () => {
    expect(judgeRun({ exitCode: 0, output: "" })).toStrictEqual({
      outcome: "passes",
    });
    expect(judgeRun({ exitCode: 1, output: "1 fail" })).toStrictEqual({
      outcome: "fails",
    });
  });

  test("a failure that reads as a build or load error needs review", () => {
    for (const output of [
      "error: Cannot find module './gone.js'",
      "ModuleNotFoundError: No module named 'x'",
      "SyntaxError: Unexpected token",
      "src/a.ts(3,1): error TS2304: Cannot find name 'x'.",
      "SyntaxError: The requested module './a' does not provide an export named 'b'",
      "error[E0432]: unresolved import",
      "Error: spawn bunx ENOENT",
      'Error: Executable not found in $PATH: "bunx"',
    ])
      expect(judgeRun({ exitCode: 1, output })).toMatchObject({
        outcome: "not_runnable",
        reasonCode: "build_or_load_error",
      });
    expect(looksUnrunnable("expected 1 to be 2")).toBe(false);
  });

  test("a timeout is not a verdict", () => {
    expect(judgeRun({ exitCode: 1, timedOut: true, output: "" })).toStrictEqual(
      {
        outcome: "not_runnable",
        reasonCode: "timed_out",
        reason: "the run timed out",
      },
    );
  });

  test("a per-test report decides over the exit code", () => {
    expect(
      judgeRun({ exitCode: 1, reported: "passed", output: "" }),
    ).toStrictEqual({ outcome: "passes" });
    expect(
      judgeRun({ exitCode: 1, reported: "failed", output: "1 fail" }),
    ).toStrictEqual({ outcome: "fails" });
    expect(
      judgeRun({
        exitCode: 1,
        reported: "failed",
        output: "Cannot find module 'x'",
      }),
    ).toMatchObject({
      outcome: "not_runnable",
      reasonCode: "build_or_load_error",
    });
    expect(
      judgeRun({ exitCode: 1, reported: "errored", output: "" }),
    ).toStrictEqual({
      outcome: "not_runnable",
      reasonCode: "run_not_passed",
      reason: "the run reported the test as errored",
    });
  });
});

describe("report rendering", () => {
  const results = [
    {
      testId: "TEST-a",
      requirementIds: ["REQ-a"],
      outcome: "fails",
      verdict: "behaviour_changed",
      testFiles: ["tests/a.test.ts"],
      codeFiles: ["src/a.ts"],
      failedSteps: ["step 1 failed (exit 1): bun test"],
      outputTail: "line one\nline two",
    },
    {
      testId: "TEST-b",
      requirementIds: ["REQ-a", "REQ-b"],
      outcome: "not_runnable",
      verdict: "not_runnable",
      reason: "the run timed out",
      testFiles: ["tests/b.test.ts"],
      codeFiles: ["src/b.ts"],
      outputTail: "",
    },
    {
      testId: "TEST-c",
      requirementIds: ["REQ-c"],
      outcome: "passes",
      verdict: "passes",
      testFiles: ["tests/c.test.ts"],
      codeFiles: ["src/c.ts"],
    },
    {
      testId: "TEST-d",
      requirementIds: ["REQ-d"],
      outcome: "skipped",
      verdict: "skipped",
      testFiles: ["tests/d.test.ts"],
      codeFiles: ["src/d.ts"],
    },
  ] as const;
  const report = (over: Partial<ReplayReport>): ReplayReport => ({
    version: REPLAY_BASE_VERSION,
    base: "main",
    head: "HEAD",
    baseCommit: "a".repeat(40),
    headCommit: "b".repeat(40),
    firmTests: 9,
    testsChanged: 4,
    counts: countOutcomes([]),
    verdicts: countVerdicts([]),
    results: [],
    ...over,
  });

  test("counts each outcome", () => {
    expect(countOutcomes(results)).toStrictEqual({
      passes: 1,
      fails: 1,
      not_runnable: 1,
      skipped: 1,
    });
  });

  test("notes a requirement the range restated", () => {
    const text = renderReplayBase(
      report({
        results: [{ ...results[0], restatedRequirementIds: ["REQ-a"] }],
        planned: [
          {
            testId: "TEST-p",
            requirementIds: ["REQ-p", "REQ-q"],
            restatedRequirementIds: ["REQ-q"],
            testFiles: [],
            codeFiles: [],
          },
        ],
      }),
    );
    expect(text).toContain(
      "restated in this range: REQ-a (a test edited with its requirement is expected to differ)",
    );
    expect(text).toContain("  TEST-p  (REQ-p, REQ-q), restated: REQ-q");
  });

  test("renders one block per result and the counts", () => {
    const text = renderReplayBase(
      report({
        results: [...results],
        counts: countOutcomes(results),
        verdicts: countVerdicts(results),
      }),
    );
    expect(text).toContain("main..HEAD (report only");
    expect(text).toContain(
      "9 test(s) verify a current firm requirement; 4 changed",
    );
    expect(text).toContain("behaviour changed  TEST-a  (REQ-a)");
    expect(text).toContain("keeps its checks");
    expect(text).toContain("failed step: step 1 failed (exit 1): bun test");
    expect(text).toContain("  output (end):\n    line one\n    line two");
    expect(text).toContain("not runnable  TEST-b  (REQ-a, REQ-b)");
    expect(text).toContain("reason: the run timed out");
    expect(text).toContain("passes  TEST-c  (REQ-c)");
    expect(text).toContain("skipped  TEST-d  (REQ-d)");
    expect(text).toContain(
      "Replayed 4: 1 passes, 1 fails, 1 not runnable, 1 skipped.",
    );
    expect(text).toContain(
      "Verdicts: 1 passes, 0 expected change, 0 possible weakening, 1 behaviour changed, 1 not runnable, 1 skipped.",
    );
    expect(text.match(/output \(end\)/g)).toHaveLength(1);
  });

  test("shows only the end of a long output, with long lines clipped", () => {
    const lines = Array.from({ length: 40 }, (_, index) => `row ${index}`);
    lines[39] = "x".repeat(300);
    const text = renderReplayBase(
      report({
        results: [{ ...results[0], outputTail: lines.join("\n") }],
        counts: countOutcomes([results[0]]),
        verdicts: countVerdicts([results[0]]),
      }),
    );
    expect(text).not.toContain("row 24\n");
    expect(text).toContain("    row 25\n");
    expect(text).toContain(`    ${"x".repeat(200)}…\n`);
    expect(text).not.toContain("x".repeat(201));
  });

  test("says when nothing qualified", () => {
    const text = renderReplayBase(report({}));
    expect(text).toContain("No test changed together with the code");
  });

  test("a dry run lists what would be replayed", () => {
    const text = renderReplayBase(
      report({
        planned: [
          {
            testId: "TEST-p",
            requirementIds: ["REQ-p"],
            testFiles: [
              { path: "tests/p.ts", basePath: "tests/p.ts", deleted: false },
            ],
            codeFiles: ["src/p.ts"],
          },
        ],
      }),
    );
    expect(text).toContain("Dry run: 1 test(s) would be replayed.");
    expect(text).toContain("  TEST-p  (REQ-p)");
    expect(text).toContain("old test source: tests/p.ts");
    expect(text).toContain("changed code: src/p.ts");
    expect(text).not.toContain("No test changed");
    expect(text).not.toContain("Replayed");
    const withSkipped = renderReplayBase(
      report({
        planned: [],
        results: [results[3]],
        counts: countOutcomes([results[3]]),
        verdicts: countVerdicts([results[3]]),
      }),
    );
    expect(withSkipped).toContain("Not replayable: 1 skipped.");
  });
});

describe("planReplayBase restated, retired and companion files", () => {
  const changes = [modified("tests/a.test.ts"), modified("src/a.ts")];

  test("a status or firmness move of the requirement restates it", () => {
    for (const [head, base] of [
      [{ status: "closed" }, { status: "open" }],
      [{ firmness: "firm" }, { firmness: "soft" }],
    ] as const) {
      const plan = planReplayBase({
        knowledge: world({ req: head }),
        baseKnowledge: world({ req: base }),
        changes,
      });
      expect(plan.candidates[0]?.restatedRequirementIds).toStrictEqual([
        "REQ-a",
      ]);
    }
  });

  test("a requirement the test verified at base that the range retires is named", () => {
    const old = (fields: Record<string, unknown>) =>
      entity("req", "REQ-old", { ...firm, ...fields });
    const link: Link = ["specified_by", "REQ-old", "SCEN-a"];
    const closed = planReplayBase({
      knowledge: world({
        extra: [old({ status: "superseded" })],
        links: [link],
      }),
      baseKnowledge: world({
        extra: [old({ status: "active" })],
        links: [link],
      }),
      changes,
    });
    expect(closed.candidates[0]?.retiredRequirementIds).toStrictEqual([
      "REQ-old",
    ]);
    // Superseded by a new link, though the record still reads active.
    const successor = entity("req", "REQ-new", firm);
    const supersedes: Link = ["supersedes", "REQ-new", "REQ-old"];
    const replaced = planReplayBase({
      knowledge: world({
        extra: [old({}), successor],
        links: [link, supersedes],
      }),
      baseKnowledge: world({ extra: [old({})], links: [link] }),
      changes,
    });
    expect(replaced.candidates[0]?.retiredRequirementIds).toStrictEqual([
      "REQ-old",
    ]);
    // Already retired at base, or retired but not behind this test: no note.
    const already = planReplayBase({
      knowledge: world({
        extra: [old({ status: "superseded" })],
        links: [link],
      }),
      baseKnowledge: world({
        extra: [old({ status: "superseded" })],
        links: [link],
      }),
      changes,
    });
    expect(already.candidates[0]).not.toHaveProperty("retiredRequirementIds");
    const unrelated = planReplayBase({
      knowledge: world({ extra: [old({ status: "superseded" })] }),
      baseKnowledge: world({ extra: [old({ status: "active" })] }),
      changes,
    });
    expect(unrelated.candidates[0]).not.toHaveProperty("retiredRequirementIds");
    // The same retirement already carried a successor at base: not new.
    const known = planReplayBase({
      knowledge: world({
        extra: [old({}), successor],
        links: [link, supersedes],
      }),
      baseKnowledge: world({
        extra: [old({}), successor],
        links: [link, supersedes],
      }),
      changes,
    });
    expect(known.candidates[0]).not.toHaveProperty("retiredRequirementIds");
  });

  test("a retirement is carried onto a skipped test", () => {
    const old = entity("req", "REQ-old", { ...firm, status: "superseded" });
    const link: Link = ["specified_by", "REQ-old", "SCEN-a"];
    const plan = planReplayBase({
      knowledge: world({ extra: [old], links: [link] }),
      baseKnowledge: world({
        extra: [entity("req", "REQ-old", firm)],
        links: [link],
      }),
      changes: [{ path: "tests/a.test.ts", status: "A" }, modified("src/a.ts")],
    });
    expect(plan.skipped[0]?.retiredRequirementIds).toStrictEqual(["REQ-old"]);
  });

  test("a copied step file has no base version to restore", () => {
    const plan = planReplayBase({
      knowledge: world(),
      changes: [...changes, { path: "proof/steps/TEST-a.json", status: "C" }],
    });
    expect(plan.candidates[0]).not.toHaveProperty("companionFiles");
    const copied = planReplayBase({
      knowledge: world(),
      changes: [{ path: "tests/a.test.ts", status: "C" }, modified("src/a.ts")],
    });
    expect(copied.skipped[0]?.reasonCode).toBe("test_added");
  });

  test("a step file the range changed travels with the test", () => {
    const plan = planReplayBase({
      knowledge: world(),
      changes: [...changes, modified("proof/steps/TEST-a.json")],
    });
    expect(plan.candidates[0]?.companionFiles).toStrictEqual([
      {
        path: "proof/steps/TEST-a.json",
        basePath: "proof/steps/TEST-a.json",
        deleted: false,
      },
    ]);
    const added = planReplayBase({
      knowledge: world(),
      changes: [...changes, { path: "proof/steps/TEST-a.json", status: "A" }],
    });
    expect(added.candidates[0]).not.toHaveProperty("companionFiles");
    expect(plan.candidates[0]?.testFiles).toHaveLength(1);
  });
});

describe("report rendering of the verdict evidence", () => {
  test("lists retired requirements, step files, runs and the checks lost", () => {
    const row: ReplayResult = {
      testId: "TEST-w",
      requirementIds: ["REQ-w"],
      retiredRequirementIds: ["REQ-old"],
      outcome: "fails",
      verdict: "possible_weakening",
      attempts: 2,
      checks: {
        languages: ["javascript"],
        baseChecks: 3,
        headChecks: 2,
        baseCases: 1,
        headCases: 1,
        weakened: true,
        evidence: ["assertions 3 -> 2"],
        removedCases: ["tests/w.test.ts: old case"],
      },
      testFiles: ["tests/w.test.ts"],
      codeFiles: ["src/w.ts"],
    };
    const text = renderReplayBase({
      version: REPLAY_BASE_VERSION,
      base: "a",
      head: "b",
      baseCommit: "a".repeat(40),
      headCommit: "b".repeat(40),
      firmTests: 1,
      testsChanged: 1,
      counts: countOutcomes([row]),
      verdicts: countVerdicts([row]),
      results: [row],
      planned: [
        {
          testId: "TEST-w",
          requirementIds: ["REQ-w"],
          retiredRequirementIds: ["REQ-old"],
          testFiles: [],
          companionFiles: [
            {
              path: "proof/steps/TEST-w.json",
              basePath: "proof/steps/TEST-w.json",
              deleted: false,
            },
          ],
          codeFiles: [],
        },
      ],
    });
    expect(text).toContain("POSSIBLE WEAKENING  TEST-w  (REQ-w)");
    expect(text).toContain("check lost or loosened: assertions 3 -> 2");
    expect(text).toContain("case no longer present: tests/w.test.ts: old case");
    expect(text).toContain("runs: 2 (a failing run is retried once)");
    expect(text).toContain("retired in this range: REQ-old");
    expect(text).toContain("  TEST-w  (REQ-w), retired: REQ-old");
    expect(text).toContain("old step file: proof/steps/TEST-w.json");
  });
});

describe("verdicts", () => {
  const checks = (weakened: boolean) => ({
    languages: ["javascript" as const],
    baseChecks: 2,
    headChecks: 1,
    baseCases: 1,
    headCases: 1,
    weakened,
    evidence: [],
    removedCases: [],
  });

  test("only a failure is weighed against the change", () => {
    expect(verdictFor({ outcome: "passes", restated: true })).toBe("passes");
    expect(verdictFor({ outcome: "not_runnable", restated: false })).toBe(
      "not_runnable",
    );
    expect(verdictFor({ outcome: "skipped", restated: false })).toBe("skipped");
  });

  test("a failure is expected when restated, else weakening or a changed behaviour", () => {
    const failing = { outcome: "fails", restated: false } as const;
    expect(
      verdictFor({ ...failing, restated: true, checks: checks(true) }),
    ).toBe("expected_change");
    expect(verdictFor({ ...failing, checks: checks(true) })).toBe(
      "possible_weakening",
    );
    expect(verdictFor({ ...failing, checks: checks(false) })).toBe(
      "behaviour_changed",
    );
    expect(verdictFor(failing)).toBe("behaviour_changed");
  });

  test("a test is restated when every requirement is, or one was retired", () => {
    const base = { requirementIds: ["REQ-a", "REQ-b"] };
    expect(isRestated(base)).toBe(false);
    expect(isRestated({ ...base, restatedRequirementIds: ["REQ-a"] })).toBe(
      false,
    );
    expect(
      isRestated({ ...base, restatedRequirementIds: ["REQ-a", "REQ-b"] }),
    ).toBe(true);
    expect(isRestated({ ...base, retiredRequirementIds: ["REQ-o"] })).toBe(
      true,
    );
  });

  test("counts each verdict", () => {
    const row = (verdict: ReplayResult["verdict"]) =>
      ({ verdict }) as ReplayResult;
    expect(
      countVerdicts([row("passes"), row("passes"), row("expected_change")]),
    ).toStrictEqual({
      passes: 2,
      expected_change: 1,
      possible_weakening: 0,
      behaviour_changed: 0,
      not_runnable: 0,
      skipped: 0,
    });
  });
});

describe("environment failures", () => {
  test("names the environment when no check failed", () => {
    for (const output of [
      'error: Test "x" timed out after 5000ms',
      "Error: ENOENT: no such file or directory, open 'dist/x.js'",
      "bin/hook-runner.mjs is out of date",
      "npm error code 1",
      "CampaignArtifactError target_budget_insufficient_before_canary",
    ])
      expect(looksEnvironmental(output)).toBe(true);
    expect(looksEnvironmental("1 fail")).toBe(false);
  });

  test("a failing check keeps the failure even beside a timeout", () => {
    expect(
      looksEnvironmental(
        "error: expect(received).toBe(expected)\nExpected: 1\nReceived: 2\ntimed out after 5000ms",
      ),
    ).toBe(false);
  });

  test("judges an environment failure not runnable, with or without a report", () => {
    const output = "Error: ENOENT: no such file or directory";
    expect(judgeRun({ exitCode: 1, output })).toMatchObject({
      outcome: "not_runnable",
      reasonCode: "environment_error",
    });
    expect(judgeRun({ exitCode: 1, reported: "failed", output })).toMatchObject(
      { reasonCode: "environment_error" },
    );
    expect(judgeRun({ exitCode: 1, output: "1 fail" })).toStrictEqual({
      outcome: "fails",
    });
  });
});
