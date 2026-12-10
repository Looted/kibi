import {
  type DeclarationSource,
  declarationLocator,
  declarationOwnText,
} from "./staged-declaration-change.js";

/**
 * Which linked declarations a change renamed: a name the manifest links that
 * the new version no longer defines, and one new name whose own text, with
 * the old name written as the new one, is the old declaration.
 */

export interface DeclarationRename {
  from: string;
  to: string;
}

export interface DeclarationRenameDetection {
  /** One old name to one new name, each claimed by exactly one other. */
  renames: DeclarationRename[];
  /** Old names that more than one new name, or a contested one, fits. */
  ambiguous: string[];
}

type AnalyzedSymbol = DeclarationSource["analysis"]["symbols"][number];

const NAME_CHAR = "\\p{L}\\p{N}_$";
/** Stands for the renamed identifier while two texts are compared. */
const PLACEHOLDER = "\u0001";

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** `text` with the whole identifier `from` written as `to`. */
function renameIdentifier(text: string, from: string, to: string): string {
  return text.replace(
    new RegExp(
      `(?<![${NAME_CHAR}])${escapeRegExp(from)}(?![${NAME_CHAR}])`,
      "gu",
    ),
    () => to,
  );
}

function definesTitle(symbol: AnalyzedSymbol, title: string): boolean {
  return declarationLocator(symbol) === title || symbol.name === title;
}

function ownText(source: DeclarationSource, symbol: AnalyzedSymbol): string {
  return declarationOwnText(
    source.content,
    symbol,
    source.analysis.symbols,
    source.analysis.language,
  );
}

/**
 * The renames between two versions of one file. Every declaration that
 * `before` defines and `after` does not is a candidate, whether the manifest
 * records it or not (`titles` are the recorded names), and a new name must be
 * unrecorded. A rename of one declaration changes the text of those that call
 * it, so each rename found is applied to the old texts before the rest are
 * compared, until a round finds nothing new. `elsewhere` are renames found
 * outside the declarations compared, such as a helper in another file.
 */
export function detectDeclarationRenames(
  before: DeclarationSource,
  after: DeclarationSource,
  titles: readonly string[],
  elsewhere: readonly DeclarationRename[] = [],
): DeclarationRenameDetection {
  const recorded = new Set(titles);
  const definedAfter = (symbol: AnalyzedSymbol) =>
    after.analysis.symbols.some(
      (other) =>
        declarationLocator(other) === declarationLocator(symbol) ||
        other.name === symbol.name,
    );
  // Every declaration the old version had and the new one lacks is a
  // candidate, linked or not: a helper nobody links still changes the text
  // of the linked declarations that call it.
  const gone = before.analysis.symbols
    .filter((symbol) => !definedAfter(symbol))
    .map((symbol) => declarationLocator(symbol));
  const fresh = after.analysis.symbols.filter(
    (symbol) =>
      !recorded.has(declarationLocator(symbol)) &&
      !recorded.has(symbol.name) &&
      !before.analysis.symbols.some(
        (old) => declarationLocator(old) === declarationLocator(symbol),
      ),
  );
  // Names the change renamed in other places (a helper in another file, a
  // nested one) are written into every old text, except the declarations
  // compared here, whose own names the comparison pairs.
  const seed = elsewhere.filter((rename) => !gone.includes(rename.from));
  const renames: DeclarationRename[] = [];
  const ambiguous = new Set<string>();
  const claimed = new Set<AnalyzedSymbol>();
  let pending = gone;
  for (let progress = true; progress && pending.length > 0; ) {
    progress = false;
    const matches = new Map<string, AnalyzedSymbol[]>();
    for (const title of pending) {
      const old = before.analysis.symbols.find((symbol) =>
        definesTitle(symbol, title),
      ) as AnalyzedSymbol;
      let oldText = ownText(before, old);
      for (const rename of [...seed, ...renames])
        oldText = renameIdentifier(oldText, rename.from, rename.to);
      const expected = renameIdentifier(oldText, old.name, PLACEHOLDER);
      matches.set(
        title,
        fresh.filter(
          (symbol) =>
            !claimed.has(symbol) &&
            symbol.kind === old.kind &&
            renameIdentifier(
              ownText(after, symbol),
              symbol.name,
              PLACEHOLDER,
            ) === expected &&
            expected.includes(PLACEHOLDER),
        ),
      );
    }
    const wanted = new Map<AnalyzedSymbol, number>();
    for (const found of matches.values())
      for (const symbol of found)
        wanted.set(symbol, (wanted.get(symbol) ?? 0) + 1);
    const unresolved: string[] = [];
    for (const title of pending) {
      const found = matches.get(title) as AnalyzedSymbol[];
      const only = found[0] as AnalyzedSymbol | undefined;
      if (found.length === 1 && only !== undefined && wanted.get(only) === 1) {
        renames.push({ from: title, to: declarationLocator(only) });
        claimed.add(only);
        progress = true;
      } else {
        unresolved.push(title);
        if (found.length > 0) ambiguous.add(title);
      }
    }
    pending = unresolved;
  }
  return {
    renames,
    ambiguous: [...ambiguous].filter(
      (title) => pending.includes(title) && recorded.has(title),
    ),
  };
}
