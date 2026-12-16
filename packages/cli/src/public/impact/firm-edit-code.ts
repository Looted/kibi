import {
  type FirmEditCode,
  firmEditCode,
  firmEditFile,
  firmEditFileHash,
  firmEditOwnCode,
  plainCommentOnlyEdit,
} from "@getkibi/agent-core/firm-edit-review";
import type { ExtractedSymbol } from "../../traceability/symbol-extract.js";

/**
 * How firm code is read for a firm-edit review, in one place: the commit
 * gate (`firm-edit-gate.ts`, `firm-edit-staged.ts`) asks for a receipt with
 * these hashes and `kibi review-firm-edit` records them, so a receipt the
 * gate asks for is one the review writes. A plain `// ` prose comment of a
 * JS or TS file is not part of the code (see `plainLineComment`); anything
 * else, block and documentation comments and decorators included, is.
 */

/** The code of a declaration, from its span in `content`. */
export function symbolCode(
  content: string,
  symbol: Pick<ExtractedSymbol, "location">,
): FirmEditCode | undefined {
  return firmEditCode(
    content,
    symbol.location.startLine,
    symbol.location.endLine,
    { path: symbol.location.file },
  );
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

/** What a declaration holds by itself: its code less nested declarations. */
function ownCode(
  content: string,
  symbol: ExtractedSymbol,
  all: readonly ExtractedSymbol[],
): ReturnType<typeof firmEditOwnCode> {
  const { startLine, endLine } = symbol.location;
  return firmEditOwnCode(
    content,
    symbol.location,
    all
      .filter(
        (other) =>
          other !== symbol &&
          startLine <= other.location.startLine &&
          other.location.endLine <= endLine &&
          (other.location.startLine !== startLine ||
            other.location.endLine !== endLine),
      )
      .map((other) => other.location),
    symbol.location.file,
  );
}

/**
 * Whether the change to a declaration only adds, removes or rewords plain
 * `// ` prose comments: the one declaration of that name before the change
 * differs as written but is the same without them. Any doubt (no base, a
 * second declaration of the name, a file whose comments cannot be read) says
 * no.
 */
export function plainCommentOnlyChange(input: {
  symbol: ExtractedSymbol;
  content: string;
  symbols: readonly ExtractedSymbol[];
  baseContent: string | undefined;
  baseSymbols: readonly ExtractedSymbol[];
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
    ownCode(baseContent, before[0] as ExtractedSymbol, baseSymbols),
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
