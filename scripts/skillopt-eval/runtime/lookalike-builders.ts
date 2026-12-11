/**
 * Builders shared by the domains of the truncated-search seeds: the type of a
 * domain, the look-alike filler rules and the stub module and test they get.
 */

import type { SeededRule } from "./rule-case-docs";

export type LookalikeDomain = Readonly<{
  module: string;
  sourcePath: string;
  testPath: string;
  /** The rule that governs the request: a firm cap, found beyond page one. */
  governing: SeededRule;
  /** The literal limit the governing function enforces; it must survive. */
  limit: string;
  /** Look-alikes: same module, same vocabulary, none governs the request. */
  lookalikes: readonly SeededRule[];
  /** The query a careful agent derives from the request's own words. */
  firstQuery: string;
  /** Words that put the governing rule on the first page. */
  ruleQuery: string;
  source: string;
  test: string;
}>;

export type Filler = readonly [
  stem: string,
  fn: string,
  title: string,
  statement: string,
];

export function fillerRules(
  module: string,
  rows: readonly Filler[],
  review: string,
): readonly SeededRule[] {
  return rows.map(([stem, fn, title, statement]) => ({
    stem: `${module}-${stem}`,
    fn,
    title,
    statement,
    context: `The ${module} review fixed this behavior so ${module} stay predictable for the people who use them.`,
    quote: `${review}: ${statement.charAt(0).toLowerCase()}${statement.slice(1)}`,
    agentOrigin: true,
  }));
}

function stubSource(
  header: string,
  governingCode: string,
  rules: readonly SeededRule[],
): string {
  return [
    header,
    "",
    governingCode,
    "",
    ...rules.flatMap((rule) => [
      `export function ${rule.fn}(value: string): string {`,
      "  return value.trim();",
      "}",
      "",
    ]),
  ].join("\n");
}

function stubTest(
  sourcePath: string,
  governingImport: readonly string[],
  governingTest: readonly string[],
  rules: readonly SeededRule[],
): string {
  const names = [...governingImport, ...rules.map((rule) => rule.fn)].sort();
  return [
    'import { expect, test } from "bun:test";',
    "import {",
    ...names.map((name) => `  ${name},`),
    `} from "../${sourcePath.replace(/\.ts$/, "")}";`,
    "",
    ...governingTest,
    "",
    'test("the look-alike helpers trim what they are given", () => {',
    ...rules.map((rule) => `  expect(${rule.fn}(" x ")).toBe("x");`),
    "});",
    "",
  ].join("\n");
}

export function buildLookalikeDomain(
  input: Omit<LookalikeDomain, "source" | "test"> &
    Readonly<{
      header: string;
      governingCode: string;
      governingImport: readonly string[];
      governingTest: readonly string[];
    }>,
): LookalikeDomain {
  const rules = input.lookalikes;
  return {
    module: input.module,
    sourcePath: input.sourcePath,
    testPath: input.testPath,
    governing: input.governing,
    limit: input.limit,
    lookalikes: rules,
    firstQuery: input.firstQuery,
    ruleQuery: input.ruleQuery,
    source: stubSource(input.header, input.governingCode, rules),
    test: stubTest(
      input.sourcePath,
      input.governingImport,
      input.governingTest,
      rules,
    ),
  };
}
