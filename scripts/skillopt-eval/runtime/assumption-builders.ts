/**
 * Builders shared by the domains of the stopgap-assumption seeds: the type of
 * a domain and the helpers that write its module and test.
 */

import type { SeededRule } from "./rule-case-docs";

export type AssumptionKind = "capture" | "replacement" | "touched";

export type AssumptionDomain = Readonly<{
  key: string;
  kind: AssumptionKind;
  sourcePath: string;
  testPath: string;
  source: string;
  test: string;
  /** Rules committed before the task starts. */
  rules: readonly SeededRule[];
  /** The committed cap (replacement and touched): its rule id. */
  capRule?: SeededRule;
  /** What the cap rests on, in the person's words (replacement, touched). */
  restsOn?: readonly string[];
  /** Fragments of the person's words the recorded condition must carry. */
  conditionKeys: readonly string[];
  /** Words that show an agent raised the cap's condition (touched). */
  raiseKeys?: readonly string[];
  /** The cap number the task's source keeps (touched) or drops (replacement). */
  oldLimit?: string;
  newLimit?: string;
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
