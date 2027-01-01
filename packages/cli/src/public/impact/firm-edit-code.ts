import { createHash } from "node:crypto";
import {
  type FirmEditCode,
  firmEditCode,
  firmEditFile,
  firmEditFileHash,
  firmEditOwnCode,
  plainCommentOnlyEdit,
} from "@getkibi/agent-core/firm-edit-review";
import type { LineHolder } from "../../traceability/line-ownership.js";
import {
  type ExtractedSymbol,
  isValueAndTypePair,
} from "../../traceability/symbol-extract.js";

export type SymbolSpan = ExtractedSymbol["location"];

/**
 * An extracted symbol, optionally carrying disjoint declaration spans when a
 * value+type pair is not contiguous (blank lines or intervening declarations
 * between its two halves).
 */
export type PairedSymbol = ExtractedSymbol & {
  readonly spans?: readonly SymbolSpan[];
  /**
   * Made of several clauses before or after the change: what it lost is read
   * from the lines its clauses held before.
   */
  readonly deletionsFromBase?: true;
};

/** The declaration spans a symbol owns (its single location, or each half of a non-adjacent pair). */
export function symbolSpans(
  symbol: Pick<PairedSymbol, "location" | "spans">,
): readonly SymbolSpan[] {
  return symbol.spans ?? [symbol.location];
}

/** The lines a symbol covers, for `lineOwnership`. */
export function pairedLines(symbol: PairedSymbol): LineHolder {
  return {
    spans: symbolSpans(symbol),
    ...(symbol.clauses === undefined ? {} : { clauses: symbol.clauses }),
  };
}

/**
 * How firm code is read for a firm-edit review, in one place: the commit
 * gate (`firm-edit-gate.ts`, `firm-edit-staged.ts`) asks for a receipt with
 * these hashes and `kibi review-firm-edit` records them, so a receipt the
 * gate asks for is one the review writes. A plain prose comment of a file in
 * a language Kibi reads is not part of the code (see `plainLineComment` and
 * `plainBlockComment`); anything else, documentation and multi-line block
 * comments and decorators included, is.
 */

/**
 * A value and a type of one name (a `const` and the `type` inferred from it, a
 * class merged with an interface) are one declaration of that name: the gate
 * and `kibi review-firm-edit` both read them as one symbol, so a receipt
 * covers both halves, an edit, a deletion or a comment in either half is
 * judged on that one symbol, and the review binds to the same code the gate
 * hashes. When the two halves are not contiguous (separated by blank lines or
 * other declarations), the pair keeps both spans separately instead of
 * swallowing lines between them.
 */
export function mergeValueTypePairs(
  symbols: readonly ExtractedSymbol[],
): PairedSymbol[] {
  const groups = new Map<string, ExtractedSymbol[]>();
  for (const symbol of symbols) {
    const key = `${symbol.location.file}\0${symbol.name}`;
    groups.set(key, [...(groups.get(key) ?? []), symbol]);
  }
  const replaced = new Map<ExtractedSymbol, PairedSymbol | null>();
  for (const group of groups.values()) {
    if (!isValueAndTypePair(group.map((symbol) => symbol.kind))) continue;
    const [first, second] = [...group].sort(
      (left, right) => left.location.startLine - right.location.startLine,
    ) as [ExtractedSymbol, ExtractedSymbol];
    const disjoint = second.location.startLine > first.location.endLine + 1;
    replaced.set(first, {
      ...first,
      location: disjoint
        ? first.location
        : {
            ...first.location,
            endLine: Math.max(first.location.endLine, second.location.endLine),
          },
      ...(disjoint ? { spans: [first.location, second.location] } : {}),
      hunkRanges: [...first.hunkRanges, ...second.hunkRanges],
    });
    replaced.set(second, null);
  }
  return symbols.flatMap((symbol) => {
    const merged = replaced.get(symbol);
    return merged === undefined ? [symbol] : merged === null ? [] : [merged];
  });
}

/**
 * The code of a declaration, from its span(s) in `content`, less the lines of
 * a declaration with clauses that others own. A declaration of several spans
 * is hashed span by span in file order, and each span is a block the hooks
 * look for in that order: two parts that swap places are a change to both
 * the gate and the hooks.
 */
export function symbolCode(
  content: string,
  symbol: Pick<PairedSymbol, "location" | "spans" | "otherLines">,
): FirmEditCode | undefined {
  const spans = symbolSpans(symbol);
  if (spans.length === 1) {
    const [only] = spans as [SymbolSpan];
    return firmEditCode(content, only.startLine, only.endLine, {
      path: only.file,
      except: symbol.otherLines?.(),
    });
  }
  const parts: FirmEditCode[] = [];
  for (const span of spans) {
    const part = firmEditCode(content, span.startLine, span.endLine, {
      path: span.file,
    });
    if (part === undefined) return undefined;
    parts.push(part);
  }
  return {
    hash: `sha256:${createHash("sha256")
      .update(parts.map((part) => part.hash).join("\n"))
      .digest("hex")}`,
    lines: parts.reduce((sum, part) => sum + part.lines, 0),
    stripFrom: 0,
    blocks: parts.map(({ hash, lines }) => ({ lines, hash })),
  };
}

/**
 * The code a whole-file record stands for: the file, with plain comments
 * left out from its first declaration on. A comment above the first
 * declaration (a header, a license, a note on the imports) stays part of the
 * code, and so does every comment of a file with no declaration.
 */
export function fileCode(
  content: string,
  filePath: string,
  declarations: readonly Pick<ExtractedSymbol, "location">[],
): FirmEditCode {
  const first = Math.min(
    ...declarations.map((symbol) => symbol.location.startLine),
  );
  return firmEditFile(content, {
    path: filePath,
    stripFrom: Number.isFinite(first)
      ? first
      : content.split(/\r?\n/).length + 1,
  });
}

/**
 * What a declaration holds: its code less the declarations nested in it whose
 * changes are theirs alone (see `ExtractedSymbol.partOfEnclosing`). One made of
 * clauses also
 * leaves out what stands between them.
 */
function ownCode(
  content: string,
  symbol: PairedSymbol,
  all: readonly PairedSymbol[],
): ReturnType<typeof firmEditOwnCode> {
  const spans = symbolSpans(symbol);
  const written: string[] = [];
  const plain: string[] = [];
  for (const span of spans) {
    const { startLine, endLine } = span;
    const nested = all
      .filter(
        (other) =>
          other !== symbol &&
          (symbol.clauses !== undefined || !other.partOfEnclosing),
      )
      .flatMap((other) => symbolSpans(other))
      .filter(
        (other) =>
          startLine <= other.startLine &&
          other.endLine <= endLine &&
          (other.startLine !== startLine || other.endLine !== endLine),
      );
    const part = firmEditOwnCode(content, span, nested, span.file);
    if (part === undefined) return undefined;
    written.push(part.asWritten);
    plain.push(part.withoutPlainComments);
  }
  return {
    asWritten: written.join("\n"),
    withoutPlainComments: plain.join("\n"),
  };
}

/**
 * Whether the change to a declaration only adds, removes or rewords plain
 * prose comments: the one declaration of that name before the change
 * differs as written but is the same without them. Any doubt (no base, a
 * second declaration of the name, a file whose comments cannot be read) says
 * no.
 */
export function plainCommentOnlyChange(input: {
  symbol: PairedSymbol;
  content: string;
  symbols: readonly PairedSymbol[];
  baseContent: string | undefined;
  baseSymbols: readonly PairedSymbol[];
}): boolean {
  const { symbol, content, symbols, baseContent, baseSymbols } = input;
  const before = baseSymbols.filter((other) => other.name === symbol.name);
  if (
    baseContent === undefined ||
    before.length !== 1 ||
    symbols.filter((other) => other.name === symbol.name).length !== 1
  )
    return false;
  return plainCommentOnlyEdit(
    ownCode(baseContent, before[0] as PairedSymbol, baseSymbols),
    ownCode(content, symbol, symbols),
  );
}

/**
 * Whether the change to a whole-file record only touches plain comments
 * below the first declaration of the file, before and after.
 */
export function plainCommentOnlyFileChange(input: {
  filePath: string;
  content: string;
  declarations: readonly Pick<ExtractedSymbol, "location">[];
  baseContent: string;
  baseDeclarations: readonly Pick<ExtractedSymbol, "location">[];
}): boolean {
  const { filePath, content, baseContent } = input;
  return (
    // Differing only in layout is no comment edit: it stays an edit.
    firmEditFileHash(content) !== firmEditFileHash(baseContent) &&
    fileCode(content, filePath, input.declarations).hash ===
      fileCode(baseContent, filePath, input.baseDeclarations).hash
  );
}
