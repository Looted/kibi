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
