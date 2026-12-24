/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { readFileSync } from "node:fs";
import path from "node:path";
import type * as TS from "typescript";
import { requireTypeScript } from "./typescript-parser.js";

export type SymbolLineSpan = Readonly<{
  symbolId: string;
  sourceFile: string;
  sourceLine: number;
  sourceEndLine: number;
}>;

export type SymbolTraceVerification = Readonly<{
  symbolId: string;
  sourceFile: string;
  executed: boolean;
  hitLines: readonly number[];
  /**
   * The trace cannot tell a run from an import: the span has no function
   * record and no instrumented line besides its declaration.
   */
  declarationOnly?: true;
}>;

export type LcovFileCoverage = Readonly<{
  /** Every `DA:` line, with its hit count. */
  lines: ReadonlyMap<number, number>;
  /** `FN:`/`FNDA:` records. Empty for tools that write none, such as Bun. */
  functions: readonly Readonly<{ line: number; hits: number }>[];
}>;

export type TraceRoots = Readonly<{
  /** Directory the spans' `sourceFile` paths are relative to. */
  repoRoot: string;
  /** Directory the coverage run used for relative `SF:` paths. */
  coverageRoot: string;
}>;

export type TraceCoverageResult = Readonly<{
  coverageTrace: "verified" | "missing_hits" | "uninstrumented";
  symbols: readonly SymbolTraceVerification[];
  uncoveredSymbolIds: readonly string[];
}>;

export type MicroMutationSite = Readonly<{
  line: number;
  /** 1-based column of `original` in the line. */
  column: number;
  original: string;
  replacement: string;
  operator: "equality" | "boundary" | "logical" | "boolean";
}>;

/**
 * Parse LCOV text into per-file line and function records, keyed by the `SF:`
 * path as written (with forward slashes).
 */
export function parseLcovExecutedLines(
  lcovText: string,
): ReadonlyMap<string, LcovFileCoverage> {
  const result = new Map<
    string,
    {
      lines: Map<number, number>;
      functions: Map<string, { line: number; hits: number }>;
    }
  >();
  let current: ReturnType<typeof result.get>;

  for (const rawLine of lcovText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("SF:")) {
      const file = line.slice(3).replace(/\\/g, "/");
      current = result.get(file) ?? { lines: new Map(), functions: new Map() };
      result.set(file, current);
    } else if (line === "end_of_record") {
      current = undefined;
    } else if (current && line.startsWith("DA:")) {
      const [number, hits] = line.slice(3).split(",").map(Number);
      if (number !== undefined && hits !== undefined && Number.isFinite(hits)) {
        current.lines.set(number, (current.lines.get(number) ?? 0) + hits);
      }
    } else if (current && line.startsWith("FN:")) {
      // `FN:<line>,<name>`, or `FN:<line>,<end line>,<name>` from LCOV 2.
      const [start, ...rest] = line.slice(3).split(",");
      if (rest.length > 1 && /^\d+$/.test(rest[0] ?? "")) rest.shift();
      const name = rest.join(",");
      current.functions.set(name, {
        line: Number(start),
        hits: current.functions.get(name)?.hits ?? 0,
      });
    } else if (current && line.startsWith("FNDA:")) {
      const [hits, ...rest] = line.slice(5).split(",");
      const record = current.functions.get(rest.join(","));
      if (record) record.hits += Number(hits);
    }
  }
  return new Map(
    [...result].map(([file, record]) => [
      file,
      { lines: record.lines, functions: [...record.functions.values()] },
    ]),
  );
}

// `});` and the like: a line that only closes brackets runs no body.
const CLOSING_LINE = /^\s*(?:[)\]}]\s*)+[;,]?\s*$/;

/** The file's lines, or none where it cannot be read. */
function sourceLines(file: string): readonly string[] {
  try {
    return readFileSync(file, "utf8").split(/\r?\n/);
  } catch {
    return [];
  }
}

/**
 * Verify that a test run executed each `covered_by` production symbol span
 * `[sourceLine, sourceEndLine]`.
 *
 * Where the trace has function records inside the span, one of those functions
 * must have been called. Otherwise a line other than the span's first
 * instrumented line must have run: a runtime executes a declaration such as
 * `export const f = () => {` when the module is merely imported. A span with no
 * such line is reported `declarationOnly` and not executed. A line that only
 * closes brackets does not count either: importing a module runs the `});` of a
 * wrapped function.
 *
 * When `coverage` is null or undefined (an uninstrumented run), returns
 * `coverageTrace: "uninstrumented"`.
 */
export function verifyTraceCoverage(
  spans: readonly SymbolLineSpan[],
  coverage: ReadonlyMap<string, LcovFileCoverage> | null | undefined,
  roots: TraceRoots,
): TraceCoverageResult {
  if (spans.length === 0) {
    throw new Error("verifyTraceCoverage needs at least one symbol span.");
  }
  const byPath = new Map(
    [...(coverage ?? [])].map(([file, record]) => [
      path.resolve(roots.repoRoot, roots.coverageRoot, file),
      record,
    ]),
  );
  const symbols = spans.map((span): SymbolTraceVerification => {
    const file = path.resolve(roots.repoRoot, span.sourceFile);
    const record = byPath.get(file);
    const text = sourceLines(file);
    const inSpan = (line: number) =>
      line >= span.sourceLine && line <= span.sourceEndLine;
    const instrumented = [...(record?.lines ?? [])]
      .filter(([line]) => inSpan(line))
      .sort(([a], [b]) => a - b);
    const functions = (record?.functions ?? []).filter((f) => inSpan(f.line));
    const hitLines = instrumented
      .slice(1)
      .filter(
        ([line, hits]) => hits > 0 && !CLOSING_LINE.test(text[line - 1] ?? ""),
      )
      .map(([line]) => line);
    const executed =
      functions.length > 0
        ? functions.some((f) => f.hits > 0)
        : hitLines.length > 0;
    return {
      symbolId: span.symbolId,
      sourceFile: span.sourceFile,
      executed,
      hitLines,
      ...(functions.length === 0 && instrumented.length === 1
        ? { declarationOnly: true as const }
        : {}),
    };
  });
  const uncoveredSymbolIds = symbols
    .filter((symbol) => !symbol.executed)
    .map((symbol) => symbol.symbolId);

  return {
    coverageTrace: !coverage
      ? "uninstrumented"
      : uncoveredSymbolIds.length === 0
        ? "verified"
        : "missing_hits",
    symbols,
    uncoveredSymbolIds,
  };
}

/**
 * Plan deterministic micro-mutations of TypeScript/JavaScript operators and
 * boolean literals within `[sourceLine, sourceEndLine]`. Sites come from the
 * syntax tree, so text in strings, templates and comments is never mutated.
 */
export function planSymbolSpanMicroMutations(
  source: string,
  span: Readonly<{ sourceLine: number; sourceEndLine: number }>,
  options: Readonly<{ fileName?: string; workspaceRoot?: string }> = {},
): readonly MicroMutationSite[] {
  const ts = requireTypeScript(options.workspaceRoot ?? process.cwd());
  const file = ts.createSourceFile(
    options.fileName ?? "source.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
  );
  const replacements: Readonly<
    Record<string, readonly [string, MicroMutationSite["operator"]]>
  > = {
    "===": ["!==", "equality"],
    "!==": ["===", "equality"],
    "<": ["<=", "boundary"],
    "<=": ["<", "boundary"],
    ">": [">=", "boundary"],
    ">=": [">", "boundary"],
    "&&": ["||", "logical"],
    "||": ["&&", "logical"],
    true: ["false", "boolean"],
    false: ["true", "boolean"],
  };
  const sites: MicroMutationSite[] = [];

  const visit = (node: TS.Node): void => {
    // Types have no runtime behaviour to mutate.
    if (ts.isTypeNode(node)) return;
    const token = ts.isBinaryExpression(node)
      ? node.operatorToken
      : node.kind === ts.SyntaxKind.TrueKeyword ||
          node.kind === ts.SyntaxKind.FalseKeyword
        ? node
        : undefined;
    if (token) {
      const original = token.getText(file);
      const rule = replacements[original];
      const at = file.getLineAndCharacterOfPosition(token.getStart(file));
      const line = at.line + 1;
      if (rule && line >= span.sourceLine && line <= span.sourceEndLine) {
        const [replacement, operator] = rule;
        sites.push({
          line,
          column: at.character + 1,
          original,
          replacement,
          operator,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return sites.sort((a, b) => a.line - b.line || a.column - b.column);
}
