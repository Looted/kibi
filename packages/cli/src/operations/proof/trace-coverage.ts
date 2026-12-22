/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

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
}>;

export type TraceCoverageResult = Readonly<{
  coverageTrace: "verified" | "missing_hits" | "uninstrumented";
  symbols: readonly SymbolTraceVerification[];
  uncoveredSymbolIds: readonly string[];
}>;

export type MicroMutationSite = Readonly<{
  line: number;
  original: string;
  replacement: string;
  operator: "equality" | "boundary" | "logical" | "boolean";
}>;

/**
 * Parse LCOV text into a map of normalized file paths -> executed line numbers (hits > 0).
 */
export function parseLcovExecutedLines(
  lcovText: string,
): ReadonlyMap<string, ReadonlySet<number>> {
  const result = new Map<string, Set<number>>();
  let currentFile: string | null = null;

  for (const rawLine of lcovText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith("SF:")) {
      currentFile = line.slice(3).replace(/\\/g, "/");
      if (!result.has(currentFile)) {
        result.set(currentFile, new Set<number>());
      }
    } else if (line.startsWith("DA:") && currentFile !== null) {
      const [lineNumRaw, hitsRaw] = line.slice(3).split(",");
      const lineNum = Number.parseInt(lineNumRaw ?? "", 10);
      const hits = Number.parseInt(hitsRaw ?? "", 10);
      if (Number.isFinite(lineNum) && Number.isFinite(hits) && hits > 0) {
        result.get(currentFile)?.add(lineNum);
      }
    } else if (line === "end_of_record") {
      currentFile = null;
    }
  }
  return result;
}

/**
 * Verify that a test run executed at least one line inside each `covered_by`
 * production symbol span `[sourceLine, sourceEndLine]`. When `executedLinesByFile`
 * is null/undefined (e.g. an uninstrumented shell command), explicitly returns
 * `coverageTrace: "uninstrumented"`.
 */
export function verifyTraceCoverage(
  spans: readonly SymbolLineSpan[],
  executedLinesByFile: ReadonlyMap<string, ReadonlySet<number>> | null | undefined,
): TraceCoverageResult {
  if (!executedLinesByFile) {
    return {
      coverageTrace: "uninstrumented",
      symbols: spans.map((s) => ({
        symbolId: s.symbolId,
        sourceFile: s.sourceFile,
        executed: false,
        hitLines: [],
      })),
      uncoveredSymbolIds: spans.map((s) => s.symbolId),
    };
  }

  const symbols: SymbolTraceVerification[] = [];
  const uncoveredSymbolIds: string[] = [];

  for (const span of spans) {
    const norm = span.sourceFile.replace(/\\/g, "/");
    let fileHits: ReadonlySet<number> | undefined = executedLinesByFile.get(norm);
    if (!fileHits) {
      for (const [k, v] of executedLinesByFile.entries()) {
        if (k.endsWith(`/${norm}`) || k === norm) {
          fileHits = v;
          break;
        }
      }
    }

    const hitLines: number[] = [];
    if (fileHits) {
      for (let line = span.sourceLine; line <= span.sourceEndLine; line++) {
        if (fileHits.has(line)) hitLines.push(line);
      }
    }
    const executed = hitLines.length > 0;
    if (!executed) uncoveredSymbolIds.push(span.symbolId);
    symbols.push({
      symbolId: span.symbolId,
      sourceFile: span.sourceFile,
      executed,
      hitLines,
    });
  }

  return {
    coverageTrace: uncoveredSymbolIds.length === 0 ? "verified" : "missing_hits",
    symbols,
    uncoveredSymbolIds,
  };
}

const MICRO_MUTATION_RULES: ReadonlyArray<
  readonly [RegExp, string, string, MicroMutationSite["operator"]]
> = [
  [/===/, "===", "!==", "equality"],
  [/!==/, "!==", "===", "equality"],
  [/<=/, "<=", "<", "boundary"],
  [/>=/, ">=", ">", "boundary"],
  [/&&/, "&&", "||", "logical"],
  [/\|\|/, "||", "&&", "logical"],
  [/\btrue\b/, "true", "false", "boolean"],
  [/\bfalse\b/, "false", "true", "boolean"],
];

/**
 * Plan deterministic symbol-coordinate-scoped micro-mutations strictly within
 * `[sourceLine, sourceEndLine]` for `kibi prove --mutate`.
 */
export function planSymbolSpanMicroMutations(
  source: string,
  span: Readonly<{ sourceLine: number; sourceEndLine: number }>,
): readonly MicroMutationSite[] {
  const lines = source.split(/\r?\n/);
  const sites: MicroMutationSite[] = [];
  const start = Math.max(1, span.sourceLine);
  const end = Math.min(lines.length, span.sourceEndLine);

  for (let lineNum = start; lineNum <= end; lineNum++) {
    const text = lines[lineNum - 1] ?? "";
    const trimmed = text.trim();
    if (trimmed.startsWith("//") || trimmed.startsWith("*")) continue;
    for (const [re, original, replacement, operator] of MICRO_MUTATION_RULES) {
      if (re.test(text)) {
        sites.push({ line: lineNum, original, replacement, operator });
        break;
      }
    }
  }
  return sites;
}
