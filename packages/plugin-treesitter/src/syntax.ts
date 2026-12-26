// Syntax-tree helpers shared by the analysis worker and the declaration readers.
import type {
  SourceAnalysisClauseRangeV2,
  SourceAnalysisRangeV2,
  SourceSymbolKind,
} from "@getkibi/plugin-sdk";
import type { Node } from "web-tree-sitter";

export interface DefinitionCandidate {
  readonly name: string;
  readonly kind: SourceSymbolKind;
  readonly nativeKind: string;
  readonly definitionNode: Node;
  readonly nameNode: Node;
  readonly nameRange?: SourceAnalysisRangeV2;
  /** Span when it differs from definitionNode, e.g. all clauses of a Prolog predicate. */
  readonly range?: SourceAnalysisRangeV2;
  /** The lines of each clause, when the declaration is made of several. */
  readonly clauses?: readonly SourceAnalysisClauseRangeV2[];
  /** The lines between the clauses are not part of the declaration. */
  readonly apart?: true;
  readonly baseQualifiedName: string;
  readonly qualifiedName: string;
  readonly signature?: string;
  readonly containerName?: string;
  readonly isDefinition: boolean;
  /** Read beside the queries, so it never renames a queried declaration. */
  readonly supplementary?: true;
}

export interface Omission {
  readonly node: Node;
  readonly code: string;
  readonly message: string;
  readonly reason: string;
}

/** The contract's limit; this plugin takes only types from the SDK. */
const MAX_CLAUSE_RANGES = 10_000;

/**
 * The `clauses` of a declaration from the lines of each, in any order: ranges
 * that share a line are one. A declaration in one piece has none, and neither
 * has one with more than the contract carries, which is then read by its span.
 */
export function clauseRanges(lines: readonly SourceAnalysisClauseRangeV2[]): {
  clauses?: SourceAnalysisClauseRangeV2[];
} {
  const merged: { startLine: number; endLine: number }[] = [];
  for (const range of [...lines].sort((a, b) => a.startLine - b.startLine)) {
    const last = merged.at(-1);
    if (last !== undefined && range.startLine <= last.endLine)
      last.endLine = Math.max(last.endLine, range.endLine);
    else merged.push({ ...range });
  }
  return merged.length < 2 || merged.length > MAX_CLAUSE_RANGES
    ? {}
    : { clauses: merged };
}

/** Every grammar's comment nodes. */
const COMMENTS = [
  "comment",
  "line_comment",
  "block_comment",
  "multiline_comment",
  "documentation_comment",
];

/** Comments may stand between any two children, so a reader that takes a child
 *  by its place asks for the `code` ones. */
export function namedChildren(node: Node, only?: "code"): Node[] {
  const children: Node[] = [];
  for (let index = 0; index < node.namedChildCount; index += 1) {
    const child = node.namedChild(index);
    if (child !== null && !(only && COMMENTS.includes(child.type)))
      children.push(child);
  }
  return children;
}

export function ancestorsOf(node: Node): Node[] {
  const ancestors: Node[] = [];
  let current = node.parent;
  while (current !== null) {
    ancestors.unshift(current);
    current = current.parent;
  }
  return ancestors;
}

export function splitQualified(value: string): string[] {
  return value
    .replace(/^global::/, "")
    .split(/\.|\\|::/)
    .map((part) => part.trim())
    .filter(Boolean);
}

const WORD = /[\p{L}\p{N}_$]/u;

/**
 * The source of a node without the parts of these types, spaced as it would be
 * had they never been written among its words.
 */
function textWithout(node: Node, types: readonly string[]): string {
  let text = node.text;
  let from = node.startIndex;
  // Only the outermost of nested parts is cut: a grammar may wrap a comment.
  const parts = (node.descendantsOfType([...types]) as Node[]).filter(
    (part) => {
      if (part.startIndex < from) return false;
      from = part.endIndex;
      return true;
    },
  );
  // Last first, so the places before each cut stay where they were.
  for (const part of parts.reverse()) {
    const start = part.startIndex - node.startIndex;
    const end = part.endIndex - node.startIndex;
    const before = text.slice(0, start).trimEnd();
    const after = text.slice(end).trimStart();
    const left = before.slice(-1);
    const right = after.slice(0, 1);
    const spaced = before.length < start || after.length < text.length - end;
    const space =
      (WORD.test(left) && WORD.test(right)) ||
      (spaced && !/^$|[([<.]/.test(left) && !/^$|[)\]>.,:]/.test(right));
    text = `${before}${space ? " " : ""}${after}`;
  }
  return text;
}

/** A type on one line; give the node so that its comments, or the parts of the
 *  types in `without`, are left out. */
export function normalizeTypeText(
  source: Node | string,
  without: readonly string[] = COMMENTS,
): string {
  const value =
    typeof source === "string" ? source : textWithout(source, without);
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*([*&:,<>\[\]])\s*/g, "$1");
}
