import { afterAll, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

// The published entry point, as built.
const operations = pathToFileURL(
  path.resolve(import.meta.dir, "../../dist/public/operations/index.js"),
).href;
const workspace = mkdtempSync(path.join(os.tmpdir(), "kibi-strength-"));
afterAll(() => rmSync(workspace, { recursive: true, force: true }));

const write = (file: string, lines: string[]) => {
  mkdirSync(path.dirname(path.join(workspace, file)), { recursive: true });
  writeFileSync(path.join(workspace, file), `${lines.join("\n")}\n`);
};

test("a consumer judges its tests and symbol execution through the built package", () => {
  write("src/limit.ts", [
    "export const overLimit = (files: number) => {",
    '  return files > 5; // "<=" in a comment is not code',
    "};",
    "export function label() {",
    '  return "limit";',
    "}",
  ]);
  write("limit.test.ts", [
    'import { expect, test } from "bun:test";',
    'import { label } from "./src/limit";',
    'test("label", () => expect(label()).toBe("limit"));',
    'test("forgot to assert", () => {',
    "  label();",
    "});",
  ]);
  write("consumer.mjs", [
    'import { readFileSync } from "node:fs";',
    `import * as kibi from ${JSON.stringify(operations)};`,
    'const read = (file) => readFileSync(file, "utf8");',
    "const span = (symbolId, sourceLine, sourceEndLine) =>",
    '  ({ symbolId, sourceFile: "src/limit.ts", sourceLine, sourceEndLine });',
    "console.log(JSON.stringify({",
    '  oracle: kibi.analyzeTestOracleStrength(read("limit.test.ts"), { testFile: "limit.test.ts" }),',
    "  trace: kibi.verifyTraceCoverage(",
    '    [span("overLimit", 1, 3), span("label", 4, 6)],',
    '    kibi.parseLcovExecutedLines(read("coverage/lcov.info")),',
    '    { repoRoot: ".", coverageRoot: "." },',
    "  ),",
    '  mutations: kibi.planSymbolSpanMicroMutations(read("src/limit.ts"), { sourceLine: 1, sourceEndLine: 3 }),',
    "}));",
  ]);

  const coverage = spawnSync(
    process.execPath,
    ["test", "--coverage", "--coverage-reporter=lcov", "limit.test.ts"],
    { cwd: workspace, encoding: "utf8" },
  );
  expect(coverage.status).toBe(0);
  const run = spawnSync("node", ["consumer.mjs"], {
    cwd: workspace,
    encoding: "utf8",
  });
  expect(run.stderr).toBe("");
  const { oracle, trace, mutations } = JSON.parse(run.stdout);

  expect(
    oracle.findings.map((f: { kind: string; testTitle: string }) => [
      f.kind,
      f.testTitle,
    ]),
  ).toEqual([["zero_assertions", "forgot to assert"]]);
  // Importing the module ran the arrow function's declaration line only.
  expect(trace.uncoveredSymbolIds).toEqual(["overLimit"]);
  expect(mutations).toEqual([
    {
      line: 2,
      column: 16,
      original: ">",
      replacement: ">=",
      operator: "boundary",
    },
  ]);
}, 120_000);

test("a consumer gets no credit for an assertion or an operator that is only text", () => {
  write("src/notes.ts", [
    "export const one = () => 1;",
    "export const two = () => {",
    "  return 2;",
    "};",
    "export function describe(n: number) {",
    "  /* n >= 1 && n <= 2 */",
    "  const single = 'a === b || c';",
    '  const double = "x > y";',
    "  const template = `true && false < ${n > 1}`;",
    "  return [single, double, template];",
    "}",
  ]);
  write("notes.test.ts", [
    'import { expect, test } from "bun:test";',
    'import { describe as notes, two } from "./src/notes";',
    'test("calls two", () => expect(two()).toBe(2));',
    'test("only mentions expect", () => {',
    "  // expect(notes(2)).toHaveLength(3);",
    '  const text = "expect(notes(2)).toHaveLength(3)";',
    "  notes(text.length);",
    "});",
    'test("forgot the matcher", () => {',
    "  expect(notes(2));",
    "});",
  ]);
  write("notes-consumer.mjs", [
    'import { readFileSync } from "node:fs";',
    `import * as kibi from ${JSON.stringify(operations)};`,
    'const read = (file) => readFileSync(file, "utf8");',
    "const span = (symbolId, sourceLine, sourceEndLine) =>",
    '  ({ symbolId, sourceFile: "src/notes.ts", sourceLine, sourceEndLine });',
    "console.log(JSON.stringify({",
    '  oracle: kibi.analyzeTestOracleStrength(read("notes.test.ts"), { testFile: "notes.test.ts" }),',
    "  trace: kibi.verifyTraceCoverage(",
    '    [span("one", 1, 1), span("two", 2, 4), span("describe", 5, 11)],',
    '    kibi.parseLcovExecutedLines(read("coverage/lcov.info")),',
    '    { repoRoot: ".", coverageRoot: "." },',
    "  ),",
    '  mutations: kibi.planSymbolSpanMicroMutations(read("src/notes.ts"), { sourceLine: 5, sourceEndLine: 11 }),',
    "}));",
  ]);

  const coverage = spawnSync(
    process.execPath,
    ["test", "--coverage", "--coverage-reporter=lcov", "./notes.test.ts"],
    { cwd: workspace, encoding: "utf8" },
  );
  expect(coverage.status).toBe(0);
  const run = spawnSync("node", ["notes-consumer.mjs"], {
    cwd: workspace,
    encoding: "utf8",
  });
  expect(run.stderr).toBe("");
  const { oracle, trace, mutations } = JSON.parse(run.stdout);

  // An assertion written in a comment or a string, or an expect with no
  // matcher, asserts nothing.
  expect(
    oracle.findings.map((f: { kind: string; testTitle: string }) => [
      f.kind,
      f.testTitle,
    ]),
  ).toEqual([
    ["zero_assertions", "only mentions expect"],
    ["zero_assertions", "forgot the matcher"],
  ]);
  // An arrow function whose body never ran is not counted.
  expect(trace.uncoveredSymbolIds).toEqual(["one"]);
  // Only the comparison a template literal interpolates is code.
  expect(
    mutations.map((m: { line: number; original: string }) => [
      m.line,
      m.original,
    ]),
  ).toEqual([[9, ">"]]);
}, 120_000);
