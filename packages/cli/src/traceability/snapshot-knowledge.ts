import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { extractFromManifestString } from "../extractors/manifest.js";
import {
  type ExtractionResult,
  extractFromMarkdownString,
} from "../extractors/markdown.js";
import { convertRecordToRelationship } from "../extractors/relationships.js";
import type { RelationshipRecord } from "../relationships/shards.js";
import { isEntityLanePath } from "../utils/kb-paths.js";
import { loadYamlMemo as parseYaml } from "../utils/yaml-memo.js";

type KnowledgeKind = "manifest" | "entity" | "shard";

function knowledgeKind(file: string): KnowledgeKind | null {
  if (file === ".kb/symbols.yaml" || file === ".kb/symbols.yml")
    return "manifest";
  if (isEntityLanePath(file) && file.endsWith(".md")) return "entity";
  if (file.startsWith(".kb/relationships/") && /\.ya?ml$/.test(file))
    return "shard";
  return null;
}

/** One authored knowledge file, with its text. */
type KnowledgeFile = { file: string; kind: KnowledgeKind; content: string };

/** A relationship of the knowledge that names an entity the tree lacks. */
export type DanglingRelationship = Readonly<{
  type: string;
  from: string;
  to: string;
}>;

/** The knowledge of a tree links to entities the tree does not hold. */
export class SnapshotDanglingRelationshipError extends Error {
  constructor(readonly relationships: readonly DanglingRelationship[]) {
    super(
      `Snapshot relationship has a missing endpoint: ${relationships
        .map((relation) => `${relation.from} -> ${relation.to}`)
        .join(", ")}`,
    );
    this.name = "SnapshotDanglingRelationshipError";
  }
}

/** Compile authored knowledge from regular blobs of one immutable Git tree. */
export function readSnapshotKnowledge(
  readGit: (args: readonly string[]) => Buffer,
  tree: string,
  readBlobs?: (oids: readonly string[]) => ReadonlyMap<string, Buffer>,
): ExtractionResult[] {
  return requireWholeKnowledge(compileTreeKnowledge(readGit, tree, readBlobs));
}

/**
 * The knowledge of a side a change is compared against, leaving out every
 * relationship with a missing endpoint: such a side may be a tree nothing was
 * committed from (a merge's comparison base), or hold a link the change being
 * judged repairs.
 */
export function readBaseSnapshotKnowledge(
  readGit: (args: readonly string[]) => Buffer,
  tree: string,
  readBlobs?: (oids: readonly string[]) => ReadonlyMap<string, Buffer>,
): ExtractionResult[] {
  return compileTreeKnowledge(readGit, tree, readBlobs).results;
}

/** Compiled knowledge, with the relationships it left out as dangling. */
type CompiledKnowledge = {
  results: ExtractionResult[];
  dangling: DanglingRelationship[];
};

function requireWholeKnowledge({
  results,
  dangling,
}: CompiledKnowledge): ExtractionResult[] {
  if (dangling.length > 0)
    throw new SnapshotDanglingRelationshipError(dangling);
  return results;
}

function compileTreeKnowledge(
  readGit: (args: readonly string[]) => Buffer,
  tree: string,
  readBlobs?: (oids: readonly string[]) => ReadonlyMap<string, Buffer>,
): CompiledKnowledge {
  const authored = readGit(["ls-tree", "-r", "-z", tree, "--", ".kb"])
    .toString("utf8")
    .split("\0")
    // The empty tail after the last NUL names no knowledge file.
    .flatMap((entry) => {
      const tab = entry.indexOf("\t");
      const file = entry.slice(tab + 1);
      const kind = knowledgeKind(file);
      return kind === null
        ? []
        : [{ metadata: entry.slice(0, tab).split(" "), file, kind }];
    });
  // An entry that is not a blob is refused below, by its file name.
  const blobs = readBlobs?.(
    authored.flatMap(({ metadata }) =>
      metadata[1] === "blob" ? [metadata[2] ?? ""] : [],
    ),
  );
  const files: KnowledgeFile[] = [];
  for (const { metadata, file, kind } of authored) {
    if (
      metadata[1] !== "blob" ||
      // includes(undefined) is false, like any other mode.
      !["100644", "100755"].includes(metadata[0] as string)
    )
      throw new Error(`Snapshot knowledge must be a regular file: ${file}`);
    const oid = metadata[2];
    if (!oid) throw new Error(`Missing snapshot object ID: ${file}`);
    const content = new TextDecoder("utf-8", { fatal: true }).decode(
      blobs?.get(oid) ?? readGit(["cat-file", "blob", oid]),
    );
    files.push({ file, kind, content });
  }
  return compileKnowledge(files);
}

/**
 * The authored knowledge of a working tree, compiled as a snapshot of the
 * same files would be: the files on disk, whatever Git holds of them.
 */
export function readWorkspaceKnowledge(
  workspaceRoot: string,
): ExtractionResult[] {
  const files: KnowledgeFile[] = [];
  const walk = (directory: string) => {
    for (const entry of readdirSync(path.join(workspaceRoot, directory), {
      withFileTypes: true,
    })) {
      const relative = `${directory}/${entry.name}`;
      if (entry.isDirectory()) walk(relative);
      else {
        const kind = knowledgeKind(relative);
        if (kind !== null)
          files.push({
            file: relative,
            kind,
            content: readFileSync(path.join(workspaceRoot, relative), "utf8"),
          });
      }
    }
  };
  walk(".kb");
  return requireWholeKnowledge(compileKnowledge(files));
}

function compileKnowledge(
  authored: readonly KnowledgeFile[],
): CompiledKnowledge {
  const results: ExtractionResult[] = [];
  const relationships: RelationshipRecord[] = [];
  const compile: Record<
    KnowledgeKind,
    (content: string, file: string) => void
  > = {
    manifest: (content, file) => {
      results.push(...extractFromManifestString(content, file));
    },
    entity: (content, file) => {
      if (/^---\r?\n/.test(content))
        results.push(extractFromMarkdownString(content, file));
    },
    shard: (content, file) => {
      const parsed = parseYaml(content) as {
        relationships?: unknown;
      } | null;
      if (!parsed || !Array.isArray(parsed.relationships))
        throw new Error(`Invalid snapshot relationship shard: ${file}`);
      for (const row of parsed.relationships) {
        // A non-object row has no string type, so it fails the same check.
        if (
          !row ||
          typeof row.type !== "string" ||
          typeof row.from !== "string" ||
          typeof row.to !== "string"
        )
          throw new Error(`Invalid snapshot relationship in ${file}`);
        relationships.push(row as RelationshipRecord);
      }
    },
  };
  for (const { file, kind, content } of authored) compile[kind](content, file);
  const byId = new Map<string, ExtractionResult>();
  const duplicates = new Map<string, ExtractionResult[]>();
  for (const result of results) {
    const previous = byId.get(result.entity.id);
    if (previous) {
      const declarations = duplicates.get(result.entity.id) ?? [previous];
      declarations.push(result);
      duplicates.set(result.entity.id, declarations);
    } else byId.set(result.entity.id, result);
  }
  if (duplicates.size > 0)
    throw new Error(
      `Duplicate snapshot entities: ${JSON.stringify(
        [...duplicates].map(([id, declarations]) => ({
          id,
          declarations: declarations.map((row) => ({
            title: row.entity.title,
            status: row.entity.status,
            source: row.entity.source,
            sourceFile: row.sourceFile,
          })),
        })),
      )}`,
    );
  const dangling: DanglingRelationship[] = [];
  const held = (relation: DanglingRelationship): boolean =>
    byId.has(relation.from) && byId.has(relation.to);
  for (const row of relationships) {
    const relation = convertRecordToRelationship(row);
    if (!held(relation)) {
      dangling.push(relation);
      continue;
    }
    const owner = byId.get(relation.from) as ExtractionResult;
    // A link the entity's own document declares may also sit in a shard;
    // sync stores it once, so the snapshot keeps one copy too.
    if (
      !owner.relationships.some(
        (known) => known.type === relation.type && known.to === relation.to,
      )
    )
      owner.relationships.push(relation);
  }
  for (const result of results) {
    dangling.push(...result.relationships.filter((row) => !held(row)));
    result.relationships = result.relationships.filter(held);
  }
  return { results, dangling };
}
