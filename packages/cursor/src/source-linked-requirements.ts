import path from "node:path";

import {
  type IndexedSymbol,
  loadKnowledgeIndex,
} from "@getkibi/agent-core/knowledge-index";
import { implementedRequirementIds } from "@getkibi/agent-core/snippets";

const MAX_LINKED_REQUIREMENTS = 3;
const CURSOR_INDEX_OPTIONS = {
  legacyLinksAsImplements: false,
  cacheFileName: "cursor-knowledge-index.json",
} as const;

function toManifestPath(workspaceRoot: string, filePath: string): string {
  const absolute = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(workspaceRoot, filePath);
  return path.relative(workspaceRoot, absolute).split(path.sep).join("/");
}

export type SourceLinkedSymbols = {
  /** Manifest (workspace-relative, forward-slash) path of the file. */
  relativePath: string;
  /** Symbols in the file with typed relationships; empty when unlinked. */
  symbols: IndexedSymbol[];
};

/**
 * Typed symbol relationships for one file through the shared line-scanned
 * index. Cursor stores the cache beside its hook state, so subsequent hook
 * processes pay only two stats and a small JSON parse while the manifests are
 * unchanged.
 */
export function getSourceLinkedSymbols(
  workspaceRoot: string,
  filePath: string,
  cacheDir?: string,
): SourceLinkedSymbols {
  const relativePath = toManifestPath(workspaceRoot, filePath);
  const symbols =
    loadKnowledgeIndex(workspaceRoot, cacheDir, CURSOR_INDEX_OPTIONS).files[
      relativePath
    ] ?? [];
  return { relativePath, symbols };
}

/** Every linked file of the workspace, through the same cached index. */
export function linkedFiles(
  workspaceRoot: string,
  cacheDir?: string,
): Record<string, IndexedSymbol[]> {
  return loadKnowledgeIndex(workspaceRoot, cacheDir, CURSOR_INDEX_OPTIONS)
    .files;
}

/** Requirements the file's symbols implement (typed `implements` only). */
export function getSourceLinkedRequirementIds(
  workspaceRoot: string,
  editedPath: string,
  cacheDir?: string,
): string[] {
  const { symbols } = getSourceLinkedSymbols(
    workspaceRoot,
    editedPath,
    cacheDir,
  );
  return implementedRequirementIds(symbols).slice(0, MAX_LINKED_REQUIREMENTS);
}
