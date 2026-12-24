import { afterAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { typeScriptInstalls } from "../../src/operations/proof/source-code-readers.js";
import { analyzeTestOracleStrength } from "../../src/operations/proof/test-oracle-strength.js";
import {
  parseLcovExecutedLines,
  planSymbolSpanMicroMutations,
  verifyTraceCoverage,
} from "../../src/operations/proof/trace-coverage.js";
import { requireTypeScript } from "../../src/operations/proof/typescript-parser.js";

const repoRoot = path.resolve(import.meta.dir, "../../../..");

const analyze = (source: string, helpers: string[] = []) =>
  analyzeTestOracleStrength(source, {
    testFile: "tests/a.test.ts",
    assertionHelpers: helpers,
    workspaceRoot: repoRoot,
  });

const kindsByTitle = (source: string, helpers: string[] = []) =>
  analyze(source, helpers).findings.map((f) => `${f.kind} ${f.testTitle}`);

describe("test-oracle strength: what counts as a test and an assertion", () => {
  test("sees a module mock written with import()", () => {
    const report = analyzeTestOracleStrength(
      `test("t", () => { vi.mock(import("../src/limit")); expect(a).toBe(1); });`,
      {
        testFile: "tests/a.test.ts",
        workspaceRoot: repoRoot,
        forbiddenMockSymbols: [
          {
            symbolId: "SYM-limit",
            name: "limit",
            sourceFile: "src/limit.ts",
            relationship: "implements",
          },
        ],
      },
    );
    expect(report.findings.map((f) => f.kind)).toEqual([
      "forbidden_target_mock",
    ]);
  });

  test("reads each form of test declaration", () => {
    const report = analyze(`
      test.each([1, 2])("each %d", (n) => expect(n).toBe(n + 0));
      it.only("only", () => { expect(a).toBe(1); });
      test.skipIf(!ready)("skipIf", () => expect(a).toBe(1));
      const itProlog = hasSwipl ? test : test.skip;
      itProlog("alias", () => expect(a).toBe(1));
      test.each\`a\n\${1}\`("tagged", () => expect(a).toBe(1));
      test("options", { timeout: 5 }, async () => expect(a).toBe(1));
      test("page", async ({ page }) => { await expect(page).toHaveTitle("x"); });
      test("brace in string", () => { const t = "}"; expect(t).toBe("x"); });
      test(\`title \${name}\`, () => expect(a).toBe(1));
      function runCase() { expect(a).toBe(1); }
      test("by name", runCase);
      test("imported callback", importedCase);
      test("wrapped", withWorkspace(async () => { expect(a).toBe(1); }));
      const unlessCi = ci ? noop : test;
      unlessCi("second branch", () => expect(a).toBe(1));
      test.todo("later");
      test.describe("group", () => {});
      /x/.test("not a test");
      const fixture = \`test("inside a template", () => {});\`;
    `);
    expect(report.findings).toEqual([]);
    expect(report.passed).toBe(true);
    expect(report.testCount).toBe(13);
  });

  test("counts node assert, generic expect, helpers and thrown errors", () => {
    const report = analyze(
      `
      import assert from "node:assert/strict";
      import * as strict from "assert";
      import { ok, strictEqual as same } from "node:assert";
      const expectGolden = () => {};
      function check(value) { if (value) return; expect(value).toBe(true); }
      const twice = (v) => { check(v); ping(v); };
      const ping = (v) => twice(v);
      test("default", () => assert.equal(a, b));
      test("namespace", () => strict.ok(a));
      test("named", () => same(a, b));
      test("bare", () => ok(a));
      test("generic", () => expect<unknown>(a).toEqual(b));
      test("prefixed", () => expectSource(a));
      test("member", () => fc.assert(property));
      test("configured", () => verifies(a));
      test("local helper", () => check(a));
      test("recursive helpers", () => twice(a));
      test("throws", () => { if (!a) throw new Error("no a"); });
    `,
      ["verifies"],
    );
    expect(report.findings).toEqual([]);
    expect(report.testCount).toBe(11);
  });

  test("reports tests that assert nothing", () => {
    expect(
      kindsByTitle(`
        // expect(a) in a comment
        test("empty", () => {});
        test("strings only", () => { log("expect(a).toBe(1)"); });
        test("self recursion", () => { loop(); });
        function loop() { loop(); }
      `),
    ).toEqual([
      "zero_assertions empty",
      "zero_assertions strings only",
      "zero_assertions self recursion",
    ]);
  });

  test("does not count an expect without a matcher as an assertion", () => {
    expect(
      kindsByTitle(`
        test("statement", () => { expect(a); });
        test("awaited", async () => { (await expect(a)); });
        test("concise", () => expect(a));
        test("asymmetric only", () => { log(expect.any(Number)); });
        test("property matcher", () => { expect(a).to.be.ok; });
        test("kept", () => { const e = expect(a); e.toBe(1); });
      `),
    ).toEqual([
      "zero_assertions statement",
      "zero_assertions awaited",
      "zero_assertions concise",
      "zero_assertions asymmetric only",
    ]);
  });

  test("counts a throw only where it is the test's own check", () => {
    expect(
      kindsByTitle(`
        const need = (p) => { if (!p) throw new Error("no p"); };
        test("stub", () => {
          spy.mockImplementation(() => { throw new Error("boom"); });
          run();
        });
        test("callback", async () => { await load(function () { throw x; }); });
        test("guard helper", () => { need(a); });
        test("own guard", () => { if (a !== b) throw new Error("differs"); });
        test("own loop", () => {
          for (const x of xs) { if (!x) throw new Error("empty"); }
        });
        test("stub beside a conditional check", () => {
          stub(() => { throw x; });
          if (a) expect(a).toBe(1);
        });
      `),
    ).toEqual([
      "zero_assertions stub",
      "zero_assertions callback",
      "zero_assertions guard helper",
      "unguarded_conditional_assertion stub beside a conditional check",
    ]);
  });

  test("does not count a matcher that is never called", () => {
    expect(
      kindsByTitle(`
        test("not called", () => { expect(f()).toBeTruthy; });
        test("negated", () => { expect(f()).not.toBeNull; });
        test("voided", () => { void expect(f()); });
        test("resolves", async () => { await expect(f()).resolves; });
        test("polled", () => { expect.poll(f); });
        test("chai", () => { expect(f()).not.to.be.null; });
      `),
    ).toEqual([
      "zero_assertions not called",
      "zero_assertions negated",
      "zero_assertions voided",
      "zero_assertions resolves",
      "zero_assertions polled",
    ]);
  });

  test("counts an asserting helper passed by reference", () => {
    expect(
      kindsByTitle(`
        const check = (x) => expect(x).toBe(1);
        const log = (x) => write(x);
        test("forEach", () => { [1].forEach(check); });
        test("map", () => { items.map(check); });
        test("silent", () => { items.map(log); });
      `),
    ).toEqual(["zero_assertions silent"]);
  });

  test("reads tests declared through an alias or an extension", () => {
    const report = analyze(`
      import { test as spec, it as example } from "bun:test";
      const t2 = test.extend({});
      t2("extended", () => {});
      spec("renamed", () => {});
      example.only("renamed it", () => {});
      it.effect("effect", () => {});
    `);
    expect(report.findings.map((f) => f.testTitle)).toEqual([
      "extended",
      "renamed",
      "renamed it",
      "effect",
    ]);
    expect(report.testCount).toBe(4);
  });

  test("does not pass a file whose tests it cannot read", () => {
    for (const source of [
      'specify("runs", () => { expect(a).toBe(1); });',
      'describe("g", () => { scenario("runs", async () => {}); });',
      'Deno.test("runs", runCase);',
    ]) {
      const report = analyze(source);
      expect([report.testCount, report.passed]).toEqual([0, false]);
      expect(report.findings.map((f) => f.kind)).toEqual(["no_test_read"]);
    }
    for (const source of [
      "export const fixture = 1;",
      'describe("g", () => { beforeEach(() => {}); });',
      '/x/.test("not a test");',
    ]) {
      expect(analyze(source).passed).toBe(true);
    }
  });

  test("reads a file's own expect function as a helper", () => {
    expect(
      kindsByTitle(`
        async function expect(command) { assert.ok(run(command)); }
        test("own helper", async () => { await expect("echo"); });
      `),
    ).toEqual([]);
  });

  test("judges each assertion for tautology on its own", () => {
    const report = analyze(`
      test("strong", () => {
        expect(list.length > 0).toBe(true);
        expect([a, b]).toContain(x);
        expect(text.indexOf("a")).toBeGreaterThanOrEqual(0);
        expect(x).not.toBe(x);
        expect(true).toBe(false);
        expect(found).toBeDefined();
        if (list.length > 0) use(list);
        assert.equal(a, 1);
      });
      test("size", () => {
        expect(value).toBe(3);
        expect(list.length).toBeGreaterThanOrEqual(0);
        expect(set.size >= 0).toBeTruthy();
        expect(list.length >= 0).toEqual(true);
        expect(1).toStrictEqual(1);
        assert(true);
        assert.ok(list.length >= 0);
        assert.strictEqual("a", "a");
      });
      test("lone", () => { expect(load()).toBeDefined(); });
      test("lone not", () => { expect(load()).not.toBeDefined(); });
    `);
    expect(report.findings.map((f) => [f.testTitle, f.line])).toEqual([
      ["size", 14],
      ["size", 15],
      ["size", 16],
      ["size", 17],
      ["size", 18],
      ["size", 19],
      ["size", 20],
      ["lone", 22],
    ]);
    expect(new Set(report.findings.map((f) => f.kind))).toEqual(
      new Set(["tautological_assertion"]),
    );
  });

  test("reports assertions that only run under an if", () => {
    expect(
      kindsByTitle(`
        test("only then", () => { if (ready(x)) { expect(a).toBe(1); } });
        test("only else", () => { if (x) { log(); } else { expect(a).toBe(1); } });
        test("one branch", () => { if (x) { expect(a).toBe(1); } else { log(); } });
        test("both branches", () => { if (x) { expect(a).toBe(1); } else { expect(a).toBe(2); } });
        test("guard throws", () => { if (x) { throw new Error("x"); } });
        test("guard fails", () => { if (x) assert.fail("x"); });
        test("else fails", () => { if (x) { expect(a).toBe(1); } else { expect.fail("x"); } });
        test("asserting condition", () => { if (check.expect(x)) log(); });
        test("narrowed after", () => { expect(r.ok).toBe(true); if (r.ok) expect(r.v).toBe(1); });
      `),
    ).toEqual([
      "unguarded_conditional_assertion only then",
      "unguarded_conditional_assertion only else",
      "unguarded_conditional_assertion one branch",
    ]);
  });
});

describe("test-oracle strength: forbidden mocks", () => {
  const forbidden = [
    {
      symbolId: "SYM-a",
      name: "checkLimit",
      sourceFile: "src/limits/index.ts",
      relationship: "implements" as const,
    },
    {
      symbolId: "SYM-b",
      name: "resetLimit",
      sourceFile: "src/limits/index.ts",
      relationship: "constrained_by" as const,
    },
  ];
  const mocks = (source: string) =>
    analyzeTestOracleStrength(source, {
      testFile: "tests/unit/a.test.ts",
      forbiddenMockSymbols: forbidden,
    }).findings.map((f) => [f.line, f.message]);

  test("matches the resolved module and the spied method name", () => {
    expect(
      mocks(`mock.module("../../src/limits/index.js", () => ({}));
vi.mock("../../src/limits");
spyOn(limits, "checkLimit");
jest.spyOn(limits, "resetLimit");`),
    ).toEqual([
      [
        1,
        "Test mocks forbidden target checkLimit, resetLimit (src/limits/index.ts, implements).",
      ],
      [
        2,
        "Test mocks forbidden target checkLimit, resetLimit (src/limits/index.ts, implements).",
      ],
      [
        3,
        "Test mocks forbidden target checkLimit (src/limits/index.ts, implements).",
      ],
      [
        4,
        "Test mocks forbidden target resetLimit (src/limits/index.ts, constrained_by).",
      ],
    ]);
  });

  test("leaves other modules, other names and comments alone", () => {
    expect(
      mocks(`// never jest.mock("../../src/limits")
mock.module("../../src/search/index.js", () => ({}));
jest.mock("limits");
vi.mock(path);
mock.module();
spyOn(checkLimit, "other");
spyOn(limits, name);
spyOn(limits);
other.mock("../../src/limits");`),
    ).toEqual([]);
  });
});

describe("test-oracle strength on Kibi's own tests", () => {
  // Files that exercise node assert, `expect<T>()`, assertion helpers, and the
  // findings expected to remain.
  const expected: Record<string, string[]> = {
    "packages/cli/tests/proofs/claims/cursor-plugin-package.proof.test.ts": [],
    "packages/cli/tests/prolog.node.test.ts": [],
    "packages/cli/tests/proof/replay-base-checks.test.ts": [],
    "packages/cli/tests/runtime/cli-runtime-open.test.ts": [],
    "packages/mcp/tests/tools/thin-adapters.test.ts": [],
    "packages/opencode/tests/session-tracker.test.ts": [
      "zero_assertions logs 'No warnings recorded' when empty",
      "zero_assertions logs summary with warnings",
      "zero_assertions logs repeated patterns when present",
    ],
    "packages/opencode/tests/config-pure.test.ts": [
      "unguarded_conditional_assertion validates hookMode values",
    ],
  };

  test.each(Object.entries(expected))("%s", (testFile, findings) => {
    const report = analyzeTestOracleStrength(
      readFileSync(path.join(repoRoot, testFile), "utf8"),
      { testFile, workspaceRoot: repoRoot },
    );
    expect(report.testCount).toBeGreaterThan(0);
    expect(report.findings.map((f) => `${f.kind} ${f.testTitle}`)).toEqual(
      findings,
    );
  });
});

describe("trace-verified covered_by on Bun's own LCOV", () => {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-trace-"));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  const pkg = path.join(root, "packages/cli");
  mkdirSync(path.join(pkg, "src"), { recursive: true });
  writeFileSync(
    path.join(pkg, "src/x.ts"),
    [
      "export const arrowNever = (x: number) => {", // 1
      "  return x * 3;",
      "};",
      "export const lineNever = (x: number) => x + 1;", // 4
      "export function ran(x: number) {", // 5
      "  return x + 2;",
      "}",
    ].join("\n"),
  );
  writeFileSync(
    path.join(pkg, "x.test.ts"),
    'import { expect, test } from "bun:test";\nimport { ran } from "./src/x";\ntest("ran", () => expect(ran(1)).toBe(3));\n',
  );
  const run = spawnSync(
    process.execPath,
    ["test", "--coverage", "--coverage-reporter=lcov", "x.test.ts"],
    { cwd: pkg, encoding: "utf8" },
  );
  const span = (
    symbolId: string,
    sourceLine: number,
    sourceEndLine: number,
  ) => ({
    symbolId,
    sourceFile: "packages/cli/src/x.ts",
    sourceLine,
    sourceEndLine,
  });
  const spans = [
    span("arrowNever", 1, 3),
    span("lineNever", 4, 4),
    span("ran", 5, 7),
  ];
  const roots = { repoRoot: root, coverageRoot: "packages/cli" };

  test("does not count an import as a call, and resolves package-relative paths", () => {
    expect(run.status).toBe(0);
    const lcov = parseLcovExecutedLines(
      readFileSync(path.join(pkg, "coverage/lcov.info"), "utf8"),
    );
    // The declaration line of a never-called arrow is hit by the import.
    expect(lcov.get("src/x.ts")?.lines.get(1)).toBeGreaterThan(0);

    const result = verifyTraceCoverage(spans, lcov, roots);
    expect(result.coverageTrace).toBe("missing_hits");
    expect(result.uncoveredSymbolIds).toEqual(["arrowNever", "lineNever"]);
    expect(result.symbols[1]?.declarationOnly).toBe(true);
    expect(result.symbols[2]?.executed).toBe(true);
    expect(verifyTraceCoverage(spans.slice(2), lcov, roots).coverageTrace).toBe(
      "verified",
    );
    // Without the coverage root the package-relative paths match nothing.
    expect(
      verifyTraceCoverage(spans, lcov, { repoRoot: root, coverageRoot: root })
        .uncoveredSymbolIds,
    ).toEqual(["arrowNever", "lineNever", "ran"]);
  });

  test("uses function hit records where the tool writes them", () => {
    const lcov = parseLcovExecutedLines(
      [
        "DA:1,1",
        "SF:packages\\cli\\src\\x.ts",
        "FN:1,arrowNever",
        "FN:4,4,lineNever",
        "FNDA:0,arrowNever",
        "FNDA:2,lineNever",
        "FNDA:2,unknown",
        "DA:1,1",
        "DA:2,1",
        "DA:x,y",
        "end_of_record",
        "SF:packages/cli/src/x.ts",
        "FNDA:1,lineNever",
        "DA:2,1",
        "end_of_record",
      ].join("\n"),
    );
    expect(lcov.get("packages/cli/src/x.ts")?.lines.get(2)).toBe(2);
    const result = verifyTraceCoverage(spans.slice(0, 2), lcov, {
      repoRoot: root,
      coverageRoot: root,
    });
    expect(result.uncoveredSymbolIds).toEqual(["arrowNever"]);
    expect(result.symbols[1]?.executed).toBe(true);
  });

  test("does not count the closing line of a wrapped function as a run", () => {
    writeFileSync(
      path.join(pkg, "src/w.ts"),
      [
        "const wrap = <T>(f: T) => f;",
        "export const never = wrap(async (x: number) => {", // 2
        "  return x;",
        "});", // 4
        "export const called = wrap((x: number) => {", // 5
        "  return x;",
        "});",
      ].join("\n"),
    );
    writeFileSync(
      path.join(pkg, "w.test.ts"),
      'import { expect, test } from "bun:test";\nimport { called } from "./src/w";\ntest("called", () => expect(called(1)).toBe(1));\n',
    );
    const wrapped = spawnSync(
      process.execPath,
      ["test", "--coverage", "--coverage-reporter=lcov", "w.test.ts"],
      { cwd: pkg, encoding: "utf8" },
    );
    expect(wrapped.status).toBe(0);
    const lcov = parseLcovExecutedLines(
      readFileSync(path.join(pkg, "coverage/lcov.info"), "utf8"),
    );
    // The import runs the closing line too.
    expect(lcov.get("src/w.ts")?.lines.get(4)).toBeGreaterThan(0);
    const inFile = (id: string, from: number, to: number) => ({
      ...span(id, from, to),
      sourceFile: "packages/cli/src/w.ts",
    });
    expect(
      verifyTraceCoverage(
        [inFile("never", 2, 4), inFile("called", 5, 7)],
        lcov,
        roots,
      ).uncoveredSymbolIds,
    ).toEqual(["never"]);
  });

  test("reports an uninstrumented run and rejects an empty span list", () => {
    const result = verifyTraceCoverage(spans, null, roots);
    expect(result.coverageTrace).toBe("uninstrumented");
    expect(result.uncoveredSymbolIds).toHaveLength(3);
    // A source that cannot be read leaves the trace to speak for itself.
    const gone = { ...span("gone", 1, 3), sourceFile: "no/such.ts" };
    expect(verifyTraceCoverage([gone], null, roots).uncoveredSymbolIds).toEqual(
      ["gone"],
    );
    expect(() => verifyTraceCoverage([], null, roots)).toThrow(
      "at least one symbol span",
    );
  });
});

describe("symbol-span micro-mutation planning", () => {
  const source = [
    "const out = a === 1;",
    "export function inside(n: number, s: Set<true>) {",
    '  const text = "must be <= 3 && true"; // a > b',
    "  /* x || y",
    "   * false */",
    "  const t = `${n < 2} >= false`;",
    "  return n !== 3 ? n === 4 : n <= 5 || (n >= 6 && n > 7)",
    "    * 2;",
    "}",
    "const later = false;",
  ].join("\n");

  test("plans every operator on each line, with columns, from code only", () => {
    const sites = planSymbolSpanMicroMutations(source, {
      sourceLine: 2,
      sourceEndLine: 9,
    });
    expect(
      sites.map((s) => `${s.line}:${s.column} ${s.original}>${s.replacement}`),
    ).toEqual([
      "6:18 <><=",
      "7:12 !==>===",
      "7:22 ===>!==",
      "7:32 <=><",
      "7:37 ||>&&",
      "7:43 >=>>",
      "7:48 &&>||",
      "7:53 >>>=",
    ]);
    const lines = source.split("\n");
    for (const s of sites) {
      expect(
        lines[s.line - 1]?.slice(
          s.column - 1,
          s.column - 1 + s.original.length,
        ),
      ).toBe(s.original);
    }
  });

  test("mutates boolean literals but not literal types", () => {
    expect(
      planSymbolSpanMicroMutations(
        "let v: true = true; v = false; a = 1;",
        { sourceLine: 1, sourceEndLine: 1 },
        { fileName: "v.ts" },
      ).map((s) => s.original),
    ).toEqual(["true", "false"]);
  });

  test("says what to install when no TypeScript parser loads", () => {
    const attempts = typeScriptInstalls.attempts;
    typeScriptInstalls.attempts = () => [];
    try {
      expect(() => requireTypeScript(repoRoot)).toThrow("install typescript");
    } finally {
      typeScriptInstalls.attempts = attempts;
    }
  });
});
