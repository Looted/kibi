import { execFileSync } from "node:child_process";
import { extractFromManifestString } from "../extractors/manifest.js";
import { extractFromMarkdownString } from "../extractors/markdown.js";
import {
  CANONICAL_ENTITY_PATHS,
  KB_ROOT,
  isEntityLanePath,
} from "../utils/kb-paths.js";
import { loadYamlMemo as parseYaml } from "../utils/yaml-memo.js";
import type { StagedPath } from "./git-staged.js";

export const STAGED_FILE_COVERAGE_RESULT_VERSION =
  "kibi.staged-file-coverage.v1" as const;

export interface StagedFileCoverageRecord {
  path: string;
  oldPath?: string;
  status: StagedPath["status"];
  analysisDepth: StagedPath["analysisDepth"];
  disposition: StagedPath["disposition"];
  reason?: StagedPath["skipReason"];
  requirementIds: string[];
  evidencePaths: string[];
  providerId: string | null;
  sourceAnalysis?: {
    before: {
      status: string;
      language: string;
      symbolCount: number;
      providerId: string | null;
      inputFingerprint: string;
      providerFingerprint: string | null;
    } | null;
    after: {
      status: string;
      language: string;
      symbolCount: number;
      providerId: string | null;
      inputFingerprint: string;
      providerFingerprint: string | null;
    } | null;
  };
}

export interface StagedFileCoverageDiagnostic {
  id: "staged_file_ownership_missing" | "staged_file_impact_review_needed";
  severity: "warning";
  blocking: false;
  path: string;
  message: string;
  suggestion: string;
  requirementIds: string[];
  evidencePaths: string[];
}

export interface StagedFileCoverageResult {
  version: typeof STAGED_FILE_COVERAGE_RESULT_VERSION;
  snapshot?: { baseTree: string; headTree: string; headCommit: string | null };
  files: StagedFileCoverageRecord[];
  diagnostics: StagedFileCoverageDiagnostic[];
}

type Edge = { from: string; to: string };
type GitReader = (args: readonly string[]) => Buffer;
type BlobReader = (oids: readonly string[]) => ReadonlyMap<string, Buffer>;
type HeadFileReader = (path: string) => string;

function defaultGitReader(args: readonly string[]): Buffer {
  return execFileSync("git", args, {
    maxBuffer: 64 * 1024 * 1024,
    // rationale: stdin and stderr are only kept off the terminal; nothing
    // the reader returns or throws depends on them.
    // Stryker disable next-line ArrayDeclaration,StringLiteral
    stdio: ["ignore", "pipe", "ignore"],
  });
}

function readRequired(reader: GitReader, args: readonly string[]): string {
  try {
    return reader(args).toString("utf8");
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`git command failed: git ${args.join(" ")} -> ${message}`);
  }
}

function manifestEntries(
  content: string | null,
): ReturnType<typeof extractFromManifestString> {
  try {
    // No manifest (null) or a blank one has no symbols array and throws.
    return extractFromManifestString(
      content as string,
      CANONICAL_ENTITY_PATHS.symbols,
    );
  } catch {
    return [];
  }
}

/** A shard's `implements` edges, keyed by the symbol each one starts at. */
type EdgeIndex = ReadonlyMap<string, readonly Edge[]>;

/**
 * The `implements` edges of a relationship shard, by the symbol they start
 * at. A missing, blank, malformed or non-list shard has none.
 */
function implementsIndex(content: string | undefined): EdgeIndex {
  try {
    const parsed = parseYaml(content as string) as {
      relationships: unknown[];
    };
    const index = new Map<string, Edge[]>();
    for (const value of parsed.relationships) {
      // Reading a property of a primitive yields undefined.
      const row = value as Record<string, unknown> | null | undefined;
      if (row?.type !== "implements" || typeof row.to !== "string") continue;
      const edges = index.get(row.from as string);
      if (edges === undefined) index.set(row.from as string, [row as Edge]);
      else edges.push(row as Edge);
    }
    return index;
  } catch {
    return new Map();
  }
}

/** Each shard of a path-keyed set, parsed once per analysis. */
function indexShards(
  files: ReadonlyMap<string, string>,
): ReadonlyMap<string, EdgeIndex> {
  return new Map(
    [...files].map(([path, content]) => [path, implementsIndex(content)]),
  );
}

/** The `implements` edges of an indexed shard from one of `symbolIds`. */
function edgesFrom(index: EdgeIndex, symbolIds: ReadonlySet<string>): Edge[] {
  return [...symbolIds]
    .map((id) => index.get(id))
    .filter((edges) => edges !== undefined)
    .flat();
}

function headKbPaths(reader: GitReader): Set<string> {
  try {
    reader(["rev-parse", "--verify", "HEAD"]);
  } catch {
    // A repository with an unborn branch has no committed knowledge yet.
    return new Set();
  }
  const output = readRequired(reader, [
    "ls-tree",
    "-r",
    "--name-only",
    "-z",
    "HEAD",
    "--",
    ".kb",
  ]);
  // The trailing NUL adds "", which no knowledge path filter matches.
  return new Set(output.split("\0"));
}

function isCommittedKnowledgeInput(path: string): boolean {
  return (
    path === CANONICAL_ENTITY_PATHS.symbols ||
    path.startsWith(".kb/relationships/") ||
    (path.startsWith(".kb/requirements/") && path.endsWith(".md"))
  );
}

/**
 * Reads committed knowledge files. With a blob reader, every file the
 * analysis reads comes from one tree listing and one batched blob read
 * instead of one `git show` per file (a repository with a thousand
 * requirements spent seconds starting git processes).
 */
function headFileReader(
  reader: GitReader,
  headPaths: ReadonlySet<string>,
  readBlobs: BlobReader | undefined,
): HeadFileReader {
  if (!readBlobs)
    return (path) => readRequired(reader, ["show", `HEAD:${path}`]);
  const oids = new Map<string, string>();
  const listing = readRequired(reader, [
    "ls-tree",
    "-r",
    "-z",
    "HEAD",
    "--",
    ".kb",
  ]);
  for (const row of listing.split("\0")) {
    const tab = row.indexOf("\t");
    const path = row.slice(tab + 1);
    // The empty tail after the last NUL has no tab and names no file.
    if (
      !row.includes("\t") ||
      !headPaths.has(path) ||
      !isCommittedKnowledgeInput(path)
    )
      continue;
    oids.set(path, row.slice(0, tab).split(" ")[2] as string);
  }
  const blobs = readBlobs([...new Set(oids.values())]);
  return (path) => {
    const blob = blobs.get(oids.get(path) as string);
    if (!blob)
      throw new Error(
        `git command failed: git show HEAD:${path} -> missing blob`,
      );
    return blob.toString("utf8");
  };
}

function effectiveRelationshipFiles(
  inventory: readonly StagedPath[],
  headPaths: ReadonlySet<string>,
  readHead: HeadFileReader,
): { head: Map<string, string>; effective: Map<string, string> } {
  const head = new Map<string, string>();
  for (const path of headPaths) {
    if (!path.startsWith(".kb/relationships/")) continue;
    head.set(path, readHead(path));
  }
  const effective = new Map(head);
  for (const entry of inventory) {
    if (!entry.path.startsWith(".kb/relationships/")) continue;
    // Deleting an absent (or undefined) key is a no-op.
    effective.delete(entry.oldPath as string);
    if (entry.status === "D") effective.delete(entry.path);
    else if (entry.content !== undefined)
      effective.set(entry.path, entry.content);
  }
  return { head, effective };
}

function effectiveRequirementIds(
  inventory: readonly StagedPath[],
  headPaths: ReadonlySet<string>,
  readHead: HeadFileReader,
): Set<string> {
  const files = new Map<string, string>();
  for (const path of headPaths) {
    if (!path.startsWith(".kb/requirements/") || !path.endsWith(".md")) {
      continue;
    }
    files.set(path, readHead(path));
  }
  for (const entry of inventory) {
    files.delete(entry.oldPath as string);
    if (
      !entry.path.startsWith(".kb/requirements/") ||
      !entry.path.endsWith(".md")
    ) {
      continue;
    }
    if (entry.status === "D") files.delete(entry.path);
    else if (entry.content !== undefined) files.set(entry.path, entry.content);
  }

  const ids = new Set<string>();
  for (const [path, content] of files) {
    try {
      const result = extractFromMarkdownString(content, path);
      if (result.entity.type === "req") ids.add(result.entity.id);
    } catch {
      // Malformed staged entity markdown is reported by the staged validator.
    }
  }
  return ids;
}

function edgesOf(
  shards: ReadonlyMap<string, EdgeIndex>,
  symbolIds: ReadonlySet<string>,
): Edge[] {
  return [...shards.values()].flatMap((index) => edgesFrom(index, symbolIds));
}

function stagedManifestContent(
  inventory: readonly StagedPath[],
): string | null | undefined {
  const file = inventory.find(
    (entry) =>
      entry.path === CANONICAL_ENTITY_PATHS.symbols ||
      entry.path === ".kb/symbols.yml",
  );
  if (!file) return undefined;
  return file.status === "D" ? null : (file.content ?? null);
}

function isKibiManagedPath(path: string): boolean {
  return path.replaceAll("\\", "/").startsWith(`${KB_ROOT}/`);
}

function sourcePaths(entry: StagedPath): Set<string | undefined> {
  return new Set([entry.path, entry.oldPath]);
}

function entriesForPaths(
  entries: ReturnType<typeof extractFromManifestString>,
  paths: ReadonlySet<string | undefined>,
) {
  return entries.filter((entry) =>
    paths.has((entry.sourceFile ?? entry.entity.source).replaceAll("\\", "/")),
  );
}

function requirementEntity(entry: StagedPath) {
  try {
    // Without staged content the extraction throws.
    return extractFromMarkdownString(entry.content as string, entry.path)
      .entity;
  } catch {
    return null;
  }
}

function requirementDocument(
  entry: StagedPath,
): { path: string; id: string } | undefined {
  if (
    entry.status === "D" ||
    !entry.path.endsWith(".md") ||
    !isEntityLanePath(entry.path)
  ) {
    return undefined;
  }
  const entity = requirementEntity(entry);
  if (entity === null) return undefined;
  return entity.type === "req"
    ? { path: entry.path, id: entity.id }
    : undefined;
}

/** The staged entity documents that are requirements, with their ids. */
function stagedRequirementDocuments(
  inventory: readonly StagedPath[],
): { path: string; id: string }[] {
  return inventory
    .map(requirementDocument)
    .filter((document) => document !== undefined);
}

function relevantEntityEvidence(
  documents: readonly { path: string; id: string }[],
  requirementIds: ReadonlySet<string>,
): string[] {
  return documents
    .filter((document) => requirementIds.has(document.id))
    .map((document) => document.path);
}

function stableEntry(
  entry: ReturnType<typeof extractFromManifestString>[number],
): string {
  return JSON.stringify({
    id: entry.entity.id,
    title: entry.entity.title,
    sourceFile: entry.sourceFile,
    relationships: entry.relationships
      .map((relationship) => ({
        type: relationship.type,
        from: relationship.from,
        to: relationship.to,
      }))
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b))),
  });
}

// Without a staged manifest both entry lists come from the committed one.
function changedManifestEvidence(
  paths: ReadonlySet<string | undefined>,
  headEntries: ReturnType<typeof extractFromManifestString>,
  effectiveEntries: ReturnType<typeof extractFromManifestString>,
): string[] {
  const before = entriesForPaths(headEntries, paths).map(stableEntry).sort();
  const after = entriesForPaths(effectiveEntries, paths)
    .map(stableEntry)
    .sort();
  return JSON.stringify(before) === JSON.stringify(after)
    ? []
    : [CANONICAL_ENTITY_PATHS.symbols];
}

function changedRelationshipEvidence(
  symbolIds: ReadonlySet<string>,
  paths: readonly string[],
  head: ReadonlyMap<string, EdgeIndex>,
  effective: ReadonlyMap<string, EdgeIndex>,
): string[] {
  return paths.filter((path) => {
    const select = (index: EdgeIndex | undefined) =>
      edgesFrom(index ?? new Map(), symbolIds)
        .map((row) => `${row.from}\0${row.to}`)
        .sort();
    return (
      JSON.stringify(select(head.get(path))) !==
      JSON.stringify(select(effective.get(path)))
    );
  });
}

/** Resolve advisory file-level ownership from committed knowledge plus staged evidence. */
export function analyzeStagedFileCoverage(
  inventory: readonly StagedPath[],
  reader: GitReader = defaultGitReader,
  isGenerated?: (path: string) => boolean,
  readBlobs?: BlobReader,
): StagedFileCoverageResult {
  const headPaths = headKbPaths(reader);
  const readHead = headFileReader(reader, headPaths, readBlobs);
  const headManifest = headPaths.has(CANONICAL_ENTITY_PATHS.symbols)
    ? readHead(CANONICAL_ENTITY_PATHS.symbols)
    : null;
  const stagedManifest = stagedManifestContent(inventory);
  const headEntries = manifestEntries(headManifest);
  const effectiveEntries = manifestEntries(
    stagedManifest === undefined ? headManifest : stagedManifest,
  );
  const relationshipFiles = effectiveRelationshipFiles(
    inventory,
    headPaths,
    readHead,
  );
  const actualRequirementIds = effectiveRequirementIds(
    inventory,
    headPaths,
    readHead,
  );
  const headShards = indexShards(relationshipFiles.head);
  const effectiveShards = indexShards(relationshipFiles.effective);
  const relationshipPaths = [
    ...new Set([
      ...relationshipFiles.head.keys(),
      ...relationshipFiles.effective.keys(),
    ]),
  ];
  const requirementDocuments = stagedRequirementDocuments(inventory);
  const files: StagedFileCoverageRecord[] = [];
  const diagnostics: StagedFileCoverageDiagnostic[] = [];

  for (const entry of inventory) {
    const paths = sourcePaths(entry);
    const headOwned = entriesForPaths(headEntries, paths);
    const effectiveOwned = entriesForPaths(effectiveEntries, paths);
    // A surviving file is owned by what the change leaves behind; a link the
    // change removes no longer covers it. Only a deleted file keeps showing the
    // ownership it had at head.
    const deleted = entry.status === "D";
    const owned = deleted ? headOwned : effectiveOwned;
    const symbolIds = new Set(owned.map((item) => item.entity.id));
    // A symbol's inline relationships all start at that symbol.
    const inlineEdges = owned
      .flatMap((item) => item.relationships)
      .filter((row) => row.type === "implements");
    const requirementIds = [
      ...new Set(
        [
          ...inlineEdges,
          ...edgesOf(deleted ? headShards : effectiveShards, symbolIds),
        ]
          .filter((row) => actualRequirementIds.has(row.to))
          .map((row) => row.to),
      ),
    ].sort();
    // The three sources name distinct paths: the manifest, relationship
    // shards and entity documents.
    const evidencePaths = [
      ...changedManifestEvidence(paths, headEntries, effectiveEntries),
      ...changedRelationshipEvidence(
        symbolIds,
        relationshipPaths,
        headShards,
        effectiveShards,
      ),
      ...relevantEntityEvidence(requirementDocuments, new Set(requirementIds)),
    ].sort();

    files.push({
      path: entry.path,
      ...(entry.oldPath ? { oldPath: entry.oldPath } : {}),
      status: entry.status,
      analysisDepth: entry.analysisDepth,
      disposition: entry.disposition,
      ...(entry.skipReason ? { reason: entry.skipReason } : {}),
      requirementIds,
      evidencePaths,
      providerId: entry.analysisDepth === "symbol" ? "ts-morph" : null,
    });

    // Kibi writes everything under .kb/ (schema, manifest, entities); it is
    // knowledge, not product code, so it needs no requirement ownership.
    // A generated file no symbol owns is the generator's output, not
    // product code someone wrote, so it needs no requirement ownership.
    if (
      entry.analysisDepth !== "file" ||
      isKibiManagedPath(entry.path) ||
      (requirementIds.length === 0 && isGenerated?.(entry.path))
    )
      continue;
    if (requirementIds.length === 0) {
      diagnostics.push({
        id: "staged_file_ownership_missing",
        severity: "warning",
        blocking: false,
        path: entry.path,
        message: `Staged text file has no source-linked requirement ownership: ${entry.path}`,
        suggestion:
          "Review the change and add an authored file/module symbol with an implements relationship when it affects product behavior.",
        requirementIds: [],
        evidencePaths: [],
      });
    } else if (evidencePaths.length === 0) {
      diagnostics.push({
        id: "staged_file_impact_review_needed",
        severity: "warning",
        blocking: false,
        path: entry.path,
        message: `Review staged impact for ${entry.path}; existing ownership links to ${requirementIds.join(", ")} but no matching KB evidence changed.`,
        suggestion:
          "Confirm the linked requirements still describe the behavior, then stage the relevant requirement or ownership evidence when semantics changed.",
        requirementIds,
        evidencePaths: [],
      });
    }
  }

  return { version: STAGED_FILE_COVERAGE_RESULT_VERSION, files, diagnostics };
}
