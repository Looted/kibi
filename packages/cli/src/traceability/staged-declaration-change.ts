import { normalizeDeclarationText } from "@getkibi/agent-core/declaration-text";
import type { SourceAnalysisResult } from "@getkibi/plugin-sdk";
import { lineOwnership } from "./line-ownership.js";
import {
  declarationLines,
  partialAnalysisSymbolsUsable,
} from "./symbol-extract.js";

/**
 * Which declarations of a staged source file the commit adds or changes,
 * judged against the base tree's version of the same file.
 *
 * A declaration is in the change when its locator is new, or when its own
 * text (its lines minus the lines of declarations nested inside it) differs
 * from every base declaration with that locator once normalized (see
 * `normalizeDeclarationText`). In a C-style language, reformatting and
 * comments do not put a declaration in the change; moving it inside the file
 * never does.
 */

type AnalyzedSymbol = SourceAnalysisResult["symbols"][number];

export interface DeclarationSource {
  analysis: SourceAnalysisResult;
  content: string;
}

/** The identity a declaration keeps across versions of one file. */
export function declarationLocator(symbol: AnalyzedSymbol): string {
  return (symbol as { qualifiedName?: string }).qualifiedName ?? symbol.name;
}

/** A span key that matches a symbol extracted from the same analysis. */
export function declarationSpanKey(span: {
  startLine: number;
  endLine: number;
}): string {
  return `${span.startLine}:${span.endLine}`;
}

/**
 * Whether a base analysis places its declarations well enough to compare
 * against. A failed analysis, or a partial one whose symbols are unusable,
 * does not: every declaration of the staged file is then in the change.
 */
export function baseAnalysisUsable(analysis: SourceAnalysisResult): boolean {
  const status = (analysis as { status?: string }).status;
  if (status === undefined || status === "ok") return true;
  return partialAnalysisSymbolsUsable(
    analysis as Parameters<typeof partialAnalysisSymbolsUsable>[0],
  );
}

export { normalizeDeclarationText };

/**
 * Reads the declarations of one analysis: a declaration's own text,
 * normalized, is the lines it owns, so neither those of declarations nested in
 * it nor of clauses that stand between its own. Ask only for members of
 * `symbols`.
 */
export function declarationTexts(
  content: string,
  symbols: readonly AnalyzedSymbol[],
  language?: string,
): (symbol: AnalyzedSymbol) => string {
  const ownership = lineOwnership(symbols.map(declarationLines));
  const indexes = new Map(symbols.map((symbol, index) => [symbol, index]));
  const lines = content.split(/\r?\n/);
  return (symbol) => {
    const index = indexes.get(symbol) as number;
    const own = ownership.linesOf(index).map((line) => lines[line - 1] ?? "");
    return normalizeDeclarationText(own.join("\n"), language);
  };
}

/**
 * The declarations of `after` that the commit adds or changes. A missing or
 * unusable base puts every declaration in the change.
 */
export function declarationsInChange(
  before: DeclarationSource | null,
  after: DeclarationSource,
): Set<AnalyzedSymbol> {
  const afterSymbols = after.analysis.symbols;
  if (!before || !baseAnalysisUsable(before.analysis)) {
    return new Set(afterSymbols);
  }
  const beforeText = declarationTexts(
    before.content,
    before.analysis.symbols,
    before.analysis.language,
  );
  const afterText = declarationTexts(
    after.content,
    afterSymbols,
    after.analysis.language,
  );
  const baseTexts = new Map<string, Set<string>>();
  for (const symbol of before.analysis.symbols) {
    const locator = declarationLocator(symbol);
    const texts = baseTexts.get(locator) ?? new Set<string>();
    texts.add(beforeText(symbol));
    baseTexts.set(locator, texts);
  }
  const changed = new Set<AnalyzedSymbol>();
  for (const symbol of afterSymbols) {
    const texts = baseTexts.get(declarationLocator(symbol));
    if (!texts?.has(afterText(symbol))) {
      changed.add(symbol);
    }
  }
  return changed;
}

/**
 * Whether the staged gate judges an extracted symbol: a declaration with a
 * symbol record is always judged by the hunks it owns; one without a record
 * only when the commit adds or changes it.
 */
export function judgedByCommit(
  symbol: { location: { startLine: number; endLine: number } },
  recorded: boolean,
  changedSpanKeys: ReadonlySet<string> | null,
): boolean {
  if (recorded || changedSpanKeys === null) return true;
  return changedSpanKeys.has(declarationSpanKey(symbol.location));
}
