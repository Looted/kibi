import { describe, expect, test } from "bun:test";
import { analyzeTestOracleStrength } from "../../src/operations/proof/test-oracle-strength.js";
import {
  parseLcovExecutedLines,
  planSymbolSpanMicroMutations,
  verifyTraceCoverage,
} from "../../src/operations/proof/trace-coverage.js";

describe("test-oracle-strength analyzer", () => {
  test("rejects zero-assertion, tautological, unguarded conditional, and forbidden-mock tests", () => {
    const weakTestSource = `
import { mock, spyOn } from "bun:test";
mock.module("../src/retry.js", () => ({ executeWithRetry: () => 1 }));

test("empty test", () => {
  const x = 1 + 1;
});

test("tautology test", () => {
  expect([1, 2].length >= 0).toBe(true);
});

test("lone defined test", () => {
  expect(result).toBeDefined();
});

test("conditional assertion", () => {
  if (flag) {
    expect(1).toBe(1);
  }
});
`;
    const report = analyzeTestOracleStrength(weakTestSource, {
      testFile: "tests/weak.test.ts",
      forbiddenMockSymbols: [
        {
          symbolId: "SYM-retry-execute",
          name: "executeWithRetry",
          sourceFile: "src/retry.ts",
          relationship: "implements",
        },
      ],
    });

    expect(report.passed).toBe(false);
    expect(report.testCount).toBe(4);
    const kinds = report.findings.map((f) => f.kind);
    expect(kinds).toContain("zero_assertions");
    expect(kinds).toContain("tautological_assertion");
    expect(kinds).toContain("unguarded_conditional_assertion");
    expect(kinds).toContain("forbidden_target_mock");
  });

  test("accepts strong tests with concrete assertions and no forbidden mocks", () => {
    const strongTestSource = `
test("enforces max retries", () => {
  const result = executeWithRetry(3);
  expect(result.attempts).toBe(3);
  expect(result.status).toBe("rejected");
});
`;
    const report = analyzeTestOracleStrength(strongTestSource, {
      testFile: "tests/strong.test.ts",
      forbiddenMockSymbols: [
        {
          symbolId: "SYM-retry-execute",
          name: "executeWithRetry",
          sourceFile: "src/retry.ts",
          relationship: "implements",
        },
      ],
    });
    expect(report.passed).toBe(true);
    expect(report.findings).toEqual([]);
  });
});

describe("trace-verified covered_by and coordinate-scoped micro-mutation", () => {
  test("verifies executed lines inside production symbol spans and reports uninstrumented explicitly", () => {
    const lcov = [
      "SF:/repo/src/retry.ts",
      "DA:10,0",
      "DA:11,3",
      "DA:12,3",
      "DA:30,0",
      "end_of_record",
    ].join("\n");
    const hits = parseLcovExecutedLines(lcov);

    const verified = verifyTraceCoverage(
      [
        {
          symbolId: "SYM-retry-execute",
          sourceFile: "src/retry.ts",
          sourceLine: 10,
          sourceEndLine: 15,
        },
      ],
      hits,
    );
    expect(verified.coverageTrace).toBe("verified");
    expect(verified.symbols[0]?.executed).toBe(true);
    expect(verified.symbols[0]?.hitLines).toEqual([11, 12]);

    const missing = verifyTraceCoverage(
      [
        {
          symbolId: "SYM-retry-unused",
          sourceFile: "src/retry.ts",
          sourceLine: 25,
          sourceEndLine: 35,
        },
      ],
      hits,
    );
    expect(missing.coverageTrace).toBe("missing_hits");
    expect(missing.uncoveredSymbolIds).toEqual(["SYM-retry-unused"]);

    const uninstrumented = verifyTraceCoverage(
      [
        {
          symbolId: "SYM-retry-execute",
          sourceFile: "src/retry.ts",
          sourceLine: 10,
          sourceEndLine: 15,
        },
      ],
      null,
    );
    expect(uninstrumented.coverageTrace).toBe("uninstrumented");
  });

  test("plans micro-mutations strictly within [sourceLine, sourceEndLine]", () => {
    const src = [
      "export function outside(a: number) {",
      "  return a === 1;",
      "}",
      "export function inside(attempts: number, ok: boolean) {",
      "  if (attempts <= 3 && ok === true) {",
      "    return true;",
      "  }",
      "  return false;",
      "}",
    ].join("\n");

    const sites = planSymbolSpanMicroMutations(src, {
      sourceLine: 4,
      sourceEndLine: 9,
    });
    expect(sites.length).toBe(3);
    expect(sites.every((s) => s.line >= 4 && s.line <= 9)).toBe(true);
    expect(sites[0]?.line).toBe(5);
    expect(sites[0]?.original).toBe("===");
    expect(sites[0]?.replacement).toBe("!==");
  });
});
