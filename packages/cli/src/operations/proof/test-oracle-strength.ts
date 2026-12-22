/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import path from "node:path";
import type { ForbiddenMockSymbol } from "../test-plan/derive-test-plan.js";

export type OracleFindingKind =
  | "zero_assertions"
  | "tautological_assertion"
  | "unguarded_conditional_assertion"
  | "forbidden_target_mock";

export type OracleStrengthFinding = Readonly<{
  kind: OracleFindingKind;
  line: number;
  testTitle?: string;
  message: string;
}>;

export type OracleStrengthOptions = Readonly<{
  testFile: string;
  forbiddenMockSymbols?: readonly ForbiddenMockSymbol[];
}>;

export type OracleStrengthReport = Readonly<{
  testFile: string;
  passed: boolean;
  testCount: number;
  findings: readonly OracleStrengthFinding[];
}>;

interface ExtractedTestBlock {
  title: string;
  startLine: number;
  body: string;
}

function lineNumberAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < source.length; i++) {
    if (source.charCodeAt(i) === 10) line++;
  }
  return line;
}

function extractTestBlocks(source: string): ExtractedTestBlock[] {
  const blocks: ExtractedTestBlock[] = [];
  const headerRe = /\b(?:test|it)\s*\(\s*(["'`])((?:\\.|(?!\1).)*)\1\s*,/g;
  let match: RegExpExecArray | null = headerRe.exec(source);
  while (match !== null) {
    const title = match[2] ?? "";
    const startLine = lineNumberAt(source, match.index);
    const openBrace = source.indexOf("{", match.index + match[0].length);
    if (openBrace !== -1) {
      let depth = 0;
      let endBrace = -1;
      for (let i = openBrace; i < source.length; i++) {
        const ch = source[i];
        if (ch === "{") depth++;
        else if (ch === "}") {
          depth--;
          if (depth === 0) {
            endBrace = i;
            break;
          }
        }
      }
      if (endBrace !== -1) {
        blocks.push({
          title,
          startLine,
          body: source.slice(openBrace + 1, endBrace),
        });
      }
    }
    match = headerRe.exec(source);
  }
  return blocks;
}

const ASSERTION_CALL_RE = /\b(?:expect|assert|assertEquals|assertStrictEquals|prop_assert)\s*\(/g;
const TAUTOLOGY_RE =
  /\.length\s*(?:>=|>)\s*0|\.toBeGreaterThanOrEqual\s*\(\s*0\s*\)|expect\s*\(\s*\[[^\]]*\]\s*\)\s*\.toContain\s*\(/;
const LONE_TO_BE_DEFINED_RE = /expect\s*\([^)]+\)\s*\.toBeDefined\s*\(\s*\)/;
const IF_WITH_ASSERT_RE = /\bif\s*\([^)]*\)\s*\{[^}]*\b(?:expect|assert)\s*\(/;

function normalizeModuleStem(filePath: string): string {
  const base = path.basename(filePath).replace(/\.(ts|tsx|js|jsx|mts|cts|mjs|cjs)$/, "");
  return base.toLowerCase();
}

/**
 * Inspect a TypeScript/JavaScript test file for weak-oracle anti-patterns:
 * zero-assertion tests, tautologies, unguarded conditional assertions, and
 * mocking of forbidden target symbols (`implements` / `constrained_by`).
 */
export function analyzeTestOracleStrength(
  source: string,
  options: OracleStrengthOptions,
): OracleStrengthReport {
  const findings: OracleStrengthFinding[] = [];
  const blocks = extractTestBlocks(source);

  for (const block of blocks) {
    const assertions = block.body.match(ASSERTION_CALL_RE) ?? [];
    if (assertions.length === 0) {
      findings.push({
        kind: "zero_assertions",
        line: block.startLine,
        testTitle: block.title,
        message: `Test "${block.title}" has zero assertions.`,
      });
      continue;
    }

    if (
      TAUTOLOGY_RE.test(block.body) ||
      (assertions.length === 1 && LONE_TO_BE_DEFINED_RE.test(block.body))
    ) {
      findings.push({
        kind: "tautological_assertion",
        line: block.startLine,
        testTitle: block.title,
        message: `Test "${block.title}" relies on a tautological or lone .toBeDefined() assertion.`,
      });
    }

    // Check unguarded conditional assertions: an assertion inside `if (...) { expect(...) }`
    // when the test has only assertions inside conditionals (no top-level assertion).
    if (IF_WITH_ASSERT_RE.test(block.body)) {
      const strippedIfs = block.body.replace(
        /\bif\s*\([^)]*\)\s*\{[^}]*\}/g,
        "",
      );
      const topLevelAssertions = strippedIfs.match(ASSERTION_CALL_RE) ?? [];
      if (topLevelAssertions.length === 0) {
        findings.push({
          kind: "unguarded_conditional_assertion",
          line: block.startLine,
          testTitle: block.title,
          message: `Test "${block.title}" places its assertions only inside an unguarded conditional branch.`,
        });
      }
    }
  }

  const forbidden = options.forbiddenMockSymbols ?? [];
  if (forbidden.length > 0) {
    const mockRe =
      /\b(?:mock\.module|vi\.mock|jest\.mock|spyOn)\s*\(\s*([^,)]+)/g;
    let m: RegExpExecArray | null = mockRe.exec(source);
    while (m !== null) {
      const targetArg = (m[1] ?? "").trim();
      const line = lineNumberAt(source, m.index);
      for (const sym of forbidden) {
        const stem = normalizeModuleStem(sym.sourceFile);
        const matchesModule =
          stem.length > 0 && targetArg.toLowerCase().includes(stem);
        const matchesSymbol =
          sym.name.length > 0 && targetArg.includes(sym.name);
        if (matchesModule || matchesSymbol) {
          findings.push({
            kind: "forbidden_target_mock",
            line,
            message: `Test mocks forbidden target ${sym.name} (${sym.sourceFile}, ${sym.relationship}).`,
          });
        }
      }
      m = mockRe.exec(source);
    }
  }

  return {
    testFile: options.testFile,
    passed: findings.length === 0,
    testCount: blocks.length,
    findings,
  };
}
