import { readFileSync, statSync } from "node:fs";
import * as path from "node:path";
import { scanSymbolsManifest } from "@getkibi/agent-core/knowledge-index";
import { parse as parseYaml } from "yaml";
import { getKbExistenceTargets, loadKbSyncPaths } from "./file-filter.js";
import { warn } from "./logger.js";

// ── Shared types ────────────────────────────────────────────────────

export function emptyLinkedTargets(): { ids: []; source: "none" } {
  return { ids: [], source: "none" };
}

export type SymbolsManifestRow = {
  id: string;
  sourceFile: string;
  links: string[];
  relationships: Array<{ type: string; target: string }>;
};

// ── YAML parser (symbols.yaml via yaml v2) ──────────────────────────
//
// Parses both block-style and flow-style `.kb/symbols.yaml` manifests
// (either `{ symbols: [...] }` or bare array `[...]`) without fragile
// line-regex scraping.

/** The keys of a YAML value: anything but a mapping has none of the manifest's. */
function asRecord(value: unknown): Record<string, unknown> {
  return (value ?? {}) as Record<string, unknown>;
}

export function parseSymbolsYaml(
  content: string,
  onError?: (error: unknown) => void,
): SymbolsManifestRow[] {
  let parsed: unknown;
  try {
    // A repeated key (a hand-resolved merge conflict) keeps its last value
    // instead of discarding the whole manifest.
    parsed = parseYaml(content, { uniqueKeys: false });
  } catch (error) {
    // The line scanner reads the entries the error leaves intact.
    onError?.(error);
    return manifestRows(scanSymbolsManifest(content));
  }
  const rawList = Array.isArray(parsed) ? parsed : asRecord(parsed).symbols;
  return Array.isArray(rawList) ? manifestRows(rawList) : [];
}

function manifestRows(rawList: readonly unknown[]): SymbolsManifestRow[] {
  const entries: SymbolsManifestRow[] = [];
  for (const item of rawList) {
    const rec = asRecord(item);
    const id = typeof rec.id === "string" ? rec.id.trim() : "";
    const sourceFile =
      typeof rec.sourceFile === "string" ? rec.sourceFile.trim() : "";
    if (!id || !sourceFile) continue;

    const links = Array.isArray(rec.links)
      ? rec.links
          .filter((entry): entry is string => typeof entry === "string")
          .map((entry) => entry.trim())
          .filter((entry) => /^REQ-[A-Za-z0-9_-]+$/.test(entry))
      : [];

    const relationships: Array<{ type: string; target: string }> = [];
    if (Array.isArray(rec.relationships)) {
      for (const rel of rec.relationships) {
        const relRec = asRecord(rel);
        const type = typeof relRec.type === "string" ? relRec.type.trim() : "";
        const target =
          typeof relRec.target === "string" ? relRec.target.trim() : "";
        if (type !== "" && target !== "") {
          relationships.push({ type, target });
        }
      }
    }

    entries.push({ id, sourceFile, links, relationships });
  }
  return entries;
}

// ── Doc-path identity mapping ───────────────────────────────────────

const DOC_ENTITY_PATTERN =
  /^(REQ|SCEN|TEST|ADR|FLAG|EVT|FACT)-[A-Za-z0-9_-]+\.md$/;

function resolveDocPathIdentity(
  worktree: string,
  relPath: string,
): string | null {
  const basename = path.posix.basename(relPath);
  if (!DOC_ENTITY_PATTERN.test(basename)) return null;
  // The file must live under one of the entity document roots.
  const underDocRoot = getKbExistenceTargets(worktree).some(
    (target) =>
      target.kind === "dir" && relPath.startsWith(`${target.relativePath}/`),
  );
  return underDocRoot ? basename.slice(0, -".md".length) : null;
}

// ── Symbols file resolution ─────────────────────────────────────────

// Parsing a large manifest takes hundreds of milliseconds and every edit asks
// for it, so the rows are kept until the file's mtime or size changes.
const manifestCache = new Map<
  string,
  { mtimeMs: number; size: number; rows: SymbolsManifestRow[] }
>();

function loadManifestRows(symbolsPath: string): SymbolsManifestRow[] {
  const { mtimeMs, size } = statSync(symbolsPath);
  const cached = manifestCache.get(symbolsPath);
  if (cached?.mtimeMs === mtimeMs && cached.size === size) return cached.rows;
  const rows = parseSymbolsYaml(readFileSync(symbolsPath, "utf8"), (error) =>
    warn(
      `Kibi: ${symbolsPath} has a YAML error, so only the entries that can still be read are used.`,
      { error: error instanceof Error ? error.message : String(error) },
    ),
  );
  manifestCache.set(symbolsPath, { mtimeMs, size, rows });
  return rows;
}

/** Rows of the symbols manifest for one file. A missing manifest throws,
 *  which the callers treat like a file without links. */
function readSymbolsRows(worktree: string, relPath: string) {
  const symbolsPath = path.join(worktree, loadKbSyncPaths(worktree).symbols);
  return loadManifestRows(symbolsPath).filter(
    (row) => row.sourceFile === relPath,
  );
}

function normalizeFilePath(worktree: string, filePath: string): string {
  // Normalize to forward-slash relative path from worktree
  return path
    .relative(worktree, path.resolve(worktree, filePath))
    .split(path.sep)
    .join("/");
}

// ── Public API ──────────────────────────────────────────────────────

// Priority order: implements → covered_by → executable_for
const REL_PRIORITY = ["implements", "covered_by", "executable_for"];

export function getFileLinkedEntityIds(
  worktree: string,
  filePath: string,
): { ids: string[]; source: "symbols" | "doc-path" | "none" } {
  try {
    const relPath = normalizeFilePath(worktree, filePath);

    // Check doc-path identity first
    const docId = resolveDocPathIdentity(worktree, relPath);
    if (docId) {
      return { ids: [docId], source: "doc-path" };
    }

    const matchedRows = readSymbolsRows(worktree, relPath);
    if (matchedRows.length === 0) {
      return emptyLinkedTargets();
    }

    // Relationships grouped by priority type, preserving file order within
    // each type, then the static links; first occurrence wins.
    const ordered = new Set<string>();
    for (const priorityType of REL_PRIORITY) {
      for (const row of matchedRows) {
        for (const r of row.relationships) {
          if (r.type === priorityType) ordered.add(r.target);
        }
      }
    }
    for (const row of matchedRows) {
      for (const l of row.links) ordered.add(l);
    }

    return { ids: [...ordered].slice(0, 3), source: "symbols" };
  } catch {
    return emptyLinkedTargets();
  }
}

export function getFileLinkedTargetsByType(
  worktree: string,
  filePath: string,
  relationshipTypes: string[],
): string[] {
  try {
    const relPath = normalizeFilePath(worktree, filePath);
    const targets = new Set<string>();
    for (const row of readSymbolsRows(worktree, relPath)) {
      for (const r of row.relationships) {
        if (relationshipTypes.includes(r.type)) targets.add(r.target);
      }
    }
    return [...targets];
  } catch {
    return [];
  }
}
