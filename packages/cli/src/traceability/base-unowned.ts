import type { SourceAnalysisResult } from "@getkibi/plugin-sdk";
import {
  type DeclarationSource,
  baseAnalysisUsable,
  declarationLocator,
} from "./staged-declaration-change.js";

/** A knowledge row as the snapshot reader gives it. */
type KnowledgeRow = Readonly<{
  entity: Readonly<{ type?: unknown; title?: unknown }>;
  sourceFile?: string;
  relationships: ReadonlyArray<Readonly<{ type: string }>>;
}>;

/**
 * The titles of the symbols of `file` that a requirement owned in `rows`
 * (the knowledge of the commit range's merge-base): symbol records with an
 * `implements` link.
 */
export function ownedSymbolTitles(
  rows: readonly KnowledgeRow[],
  file: string,
): ReadonlySet<string> {
  const owned = new Set<string>();
  for (const row of rows) {
    if (row.entity.type !== "symbol" || row.sourceFile !== file) continue;
    if (typeof row.entity.title !== "string") continue;
    if (row.relationships.some((link) => link.type === "implements"))
      owned.add(row.entity.title);
  }
  return owned;
}

/**
 * Whether a declaration already lacked an owner at the merge-base: its file's
 * base version declared it, and no requirement owned a symbol of that name
 * there. Debt of that kind is inherited by a range that edits it, not caused
 * by it. A base the analyzer could not place never inherits, and neither
 * does a declaration a requirement owned (it lost its owner in the range).
 */
export function alreadyUnownedAtBase(
  symbol: Readonly<{ name: string }>,
  base: DeclarationSource | null,
  ownedAtBase: ReadonlySet<string>,
): boolean {
  if (base === null || !baseAnalysisUsable(base.analysis)) return false;
  const declared = base.analysis.symbols.some(
    (candidate: SourceAnalysisResult["symbols"][number]) =>
      candidate.name === symbol.name ||
      declarationLocator(candidate) === symbol.name,
  );
  if (!declared) return false;
  for (const title of ownedAtBase)
    if (title === symbol.name || title.endsWith(`.${symbol.name}`))
      return false;
  return true;
}
