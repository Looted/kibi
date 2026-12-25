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

export function namedChildren(node: Node): Node[] {
  const children: Node[] = [];
  for (let index = 0; index < node.namedChildCount; index += 1) {
    const child = node.namedChild(index);
    if (child !== null) children.push(child);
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

export function normalizeTypeText(value: string): string {
  return value
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\s*([*&:,<>\[\]])\s*/g, "$1");
}
