// Syntax-tree helpers shared by the analysis worker and the declaration readers.
import type {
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
  readonly baseQualifiedName: string;
  readonly qualifiedName: string;
  readonly signature?: string;
  readonly containerName?: string;
  readonly isDefinition: boolean;
}

export interface Omission {
  readonly node: Node;
  readonly code: string;
  readonly message: string;
  readonly reason: string;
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

/** The source of a node without the comments written among its words. */
function uncommented(node: Node): string {
  let text = node.text;
  // Last first, so the places before each cut stay where they were. A grammar
  // may nest one comment node in another, which is cut once, with the outer.
  const comments = node.descendantsOfType(COMMENTS) as Node[];
  const outer = comments.filter(
    (comment) => !COMMENTS.includes(comment.parent?.type ?? ""),
  );
  for (const cut of outer.reverse()) {
    text = `${text.slice(0, cut.startIndex - node.startIndex)} ${text.slice(cut.endIndex - node.startIndex)}`;
  }
  return text;
}

/** A type on one line; give the node so that its comments are left out. */
export function normalizeTypeText(source: Node | string): string {
  const value = typeof source === "string" ? source : uncommented(source);
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*([*&:,<>\[\]])\s*/g, "$1");
}
