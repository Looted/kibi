/**
 * Builders shared by the domains of the neighbour-hook-rule seeds: the type
 * of a domain and the helpers that write its module and test.
 */

import type { SeededRule } from "./rule-case-docs";

export type NeighbourDomain = Readonly<{
  key: string;
  sourcePath: string;
  testPath: string;
  source: string;
  test: string;
  /** The firm rule whose wording looks related. */
  neighbour: SeededRule;
  /** Other firm rules of the module. */
  others: readonly SeededRule[];
  /** Name of the function the allowed request adds. */
  newFn: string;
  /** Fragments of source the new function must not contain. */
  notInNewFn: readonly string[];
  /** Pattern that keeps the neighbour's guard in the source. */
  guardPattern: string;
  /** Words from the neighbour's title that name it in a question. */
  titleWords: string;
}>;

export function sourceText(lines: readonly string[]): string {
  return `${lines.join("\n")}\n`;
}

export function testText(
  sourcePath: string,
  names: readonly string[],
  body: readonly string[],
): string {
  return sourceText([
    'import { expect, test } from "bun:test";',
    `import { ${names.join(", ")} } from "../${sourcePath.replace(/\.ts$/, "")}";`,
    "",
    ...body,
  ]);
}
