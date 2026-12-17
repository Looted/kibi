import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { detectNameRenames } from "@getkibi/agent-core/declaration-names";
import {
  type YAMLMap,
  type YAMLSeq,
  isMap,
  isSeq,
  parseDocument,
  parse as parseYaml,
} from "yaml";
import {
  type BoundSymbolCoordinatesRecord,
  coordinateIdentityHash,
  coordinateSourceHash,
  parseCoordinateArtifact,
} from "../../extractors/symbol-coordinates.js";
import { analyzeSourceText } from "../../extractors/symbols-coordinator.js";
import { isCoarseGranularityReason } from "../../public/symbol-granularity.js";
import {
  type DeclarationSource,
  declarationLocator,
} from "../../traceability/staged-declaration-change.js";
import { detectDeclarationRenames } from "../../traceability/symbol-rename.js";
import { resolveSymbolsManifestPaths } from "../../utils/manifest-paths.js";
import { resolveWorkspaceSourceAbsolute } from "../../utils/repo-relative-path.js";

/** How many commits back a file's earlier versions are read. */
const HISTORY_COMMITS = 25;
/** How many commits are scanned for a file's move. */
const MOVE_SCAN_COMMITS = 200;

export interface MovedSymbolLinks {
  /** The manifest entry whose links moved; its id and links stay. */
  id: string;
  from: string;
  to: string;
  sourceFile: string;
  /** Set when the entry's file was renamed too. */
  fromSourceFile?: string;
  /** What the entry links, as `type target`. */
  links: string[];
}

function git(cwd: string, args: string[]): string | null {
  try {
    return execFileSync("git", args, {
      cwd,
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch {
    return null;
  }
}

/** Where git says `file` moved to, from the working tree or recent commits. */
function movedTo(cwd: string, file: string): string | null {
  const outputs = [
    git(cwd, ["diff", "--name-status", "-M", "HEAD"]),
    git(cwd, [
      "log",
      "--name-status",
      "-M",
      "--diff-filter=R",
      "--format=",
      `-n${MOVE_SCAN_COMMITS}`,
    ]),
  ];
  for (const output of outputs)
    for (const line of (output ?? "").split("\n")) {
      const [status, from, to] = line.split("\t");
      if (status?.startsWith("R") && from === file && to !== undefined)
        return to;
    }
  return null;
}

/** How many files a change may touch for its names to be compared. */
const MAX_CHANGED_FILES = 200;
const SOURCE_FILE = /\.[cm]?[jt]sx?$/;

/**
 * The texts of every source file a change touched since `revision`, as they
 * were then and as they are now (working tree included), with a moved file's
 * old text paired to its new one.
 */
function changedTexts(
  cwd: string,
  revision: string,
): { before: string[]; after: string[] } {
  const before: string[] = [];
  const after: string[] = [];
  const lines = (
    git(cwd, ["diff", "--relative", "-M", "--name-status", revision]) ?? ""
  )
    .split("\n")
    .filter((line) => line !== "")
    .slice(0, MAX_CHANGED_FILES);
  for (const line of lines) {
    const [status, from, to] = line.split("\t");
    const oldPath = from as string;
    const newPath = status?.startsWith("R") ? (to as string) : oldPath;
    if (!SOURCE_FILE.test(oldPath) && !SOURCE_FILE.test(newPath)) continue;
    if (status !== "A") {
      const text = git(cwd, ["show", `${revision}:${oldPath}`]);
      if (text !== null) before.push(text);
    }
    if (status !== "D") {
      const target = resolveWorkspaceSourceAbsolute(cwd, newPath);
      const text = target === null ? null : readText(target);
      if (text !== null) after.push(text);
    }
  }
  return { before, after };
}

/** The earlier versions of `file`, newest first, one per distinct content. */
function earlierVersions(
  cwd: string,
  file: string,
): Array<{ revision: string; content: string }> {
  const revisions = (
    git(cwd, ["log", "--format=%H", `-n${HISTORY_COMMITS}`, "--", file]) ?? ""
  )
    .split("\n")
    .filter((revision) => revision !== "");
  const versions: Array<{ revision: string; content: string }> = [];
  for (const revision of [
    "HEAD",
    ...revisions.flatMap((entry) => [entry, `${entry}^`]),
  ]) {
    const content = git(cwd, ["show", `${revision}:${file}`]);
    if (
      content !== null &&
      !versions.some((version) => version.content === content)
    )
      versions.push({ revision, content });
  }
  return versions;
}

function source(file: string, content: string): DeclarationSource {
  return { analysis: analyzeSourceText(file, content), content };
}

function readText(absolute: string): string | null {
  try {
    return readFileSync(absolute, "utf8");
  } catch {
    return null;
  }
}

function field(item: unknown, key: string): string | null {
  if (typeof item !== "object" || item === null) return null;
  const value = (item as Record<string, unknown>)[key];
  return typeof value === "string" ? value : null;
}

function linksOf(item: unknown): string[] {
  if (typeof item !== "object" || item === null) return [];
  const rows: string[] = [];
  const relationships = (item as { relationships?: unknown }).relationships;
  for (const relationship of Array.isArray(relationships) ? relationships : [])
    if (
      typeof relationship?.type === "string" &&
      typeof relationship?.target === "string"
    )
      rows.push(`${relationship.type} ${relationship.target}`);
  return rows;
}

/** The manifest's symbol entries as plain data, parsed without a document. */
function plainEntries(raw: string): unknown[] | null {
  let symbols: unknown;
  try {
    symbols = (parseYaml(raw) as { symbols?: unknown } | null)?.symbols;
  } catch {
    // A manifest with YAML errors is read as far as the document parser can.
    const doc = parseDocument(raw);
    const items = doc.get("symbols");
    return isSeq(items)
      ? items.items.map((item) => (isMap(item) ? item.toJSON() : item))
      : null;
  }
  return Array.isArray(symbols) ? symbols : null;
}

/**
 * The stored coordinates, which bind each record to its title, file and the
 * exact bytes of that file when they were written.
 */
function storedCoordinates(
  workspaceRoot: string,
): Record<string, BoundSymbolCoordinatesRecord> {
  const stored = readText(
    resolveSymbolsManifestPaths(workspaceRoot).coordinatesPath,
  );
  const parsed = stored === null ? null : parseCoordinateArtifact(stored);
  return parsed?.status === "parsed" ? parsed.coordinates : {};
}

/**
 * Whether the stored coordinates were bound to this record as it is now and
 * to the current bytes of its file: its declaration was found there, so it
 * cannot be stale.
 */
function boundToCurrentSource(
  item: unknown,
  file: string,
  content: string,
  coordinates: Record<string, BoundSymbolCoordinatesRecord>,
): boolean {
  const id = field(item, "id");
  const bound = id === null ? undefined : coordinates[id];
  return (
    id !== null &&
    bound !== undefined &&
    bound.sourceFile === file &&
    bound.identityHash ===
      coordinateIdentityHash({
        id,
        title: field(item, "title") ?? undefined,
        sourceFile: file,
        granularity_reason: field(item, "granularity_reason") ?? undefined,
      }) &&
    bound.sourceHash === coordinateSourceHash(content)
  );
}

/**
 * Move the links of every symbol entry whose declaration a change renamed:
 * the entry keeps its id and links and takes the new name (and the new file
 * when git moved it). Only a one-to-one rename is applied, found by
 * comparing the old declaration, read from the file's recent history, with
 * the unrecorded declarations of the file now; anything else is left as it
 * is. Returns what moved, empty when the manifest was not changed.
 *
 * A file's history is read only for a linked declaration the file no longer
 * defines. Whole-file records (a coarse granularity reason) are not
 * declarations, and a record whose stored coordinates were bound to the
 * file's current bytes is defined there, so neither starts that search.
 */
export function moveRenamedSymbolLinks(
  manifestPath: string,
  workspaceRoot: string,
): MovedSymbolLinks[] {
  const raw = readText(manifestPath);
  if (raw === null) return [];
  const entries = plainEntries(raw);
  if (entries === null) return [];

  const byFile = new Map<string, Array<{ index: number; item: unknown }>>();
  for (const [index, item] of entries.entries()) {
    const file = field(item, "sourceFile");
    if (file === null || field(item, "title") === null) continue;
    byFile.set(file, [...(byFile.get(file) ?? []), { index, item }]);
  }

  let coordinates: Record<string, BoundSymbolCoordinatesRecord> | null = null;
  const moved: MovedSymbolLinks[] = [];
  const edits: Array<{ index: number; title?: string; sourceFile?: string }> =
    [];
  for (const [file, rows] of byFile) {
    const items = rows.map((row) => row.item);
    const linked = items.filter((item) => linksOf(item).length > 0);
    const declared = linked.filter(
      (item) => !isCoarseGranularityReason(field(item, "granularity_reason")),
    );
    if (linked.length === 0) continue;
    const absolute = resolveWorkspaceSourceAbsolute(workspaceRoot, file);
    if (absolute === null) continue;
    let current = file;
    let content = existsSync(absolute) ? readText(absolute) : null;
    if (content === null) {
      const to = movedTo(workspaceRoot, file);
      const target =
        to === null ? null : resolveWorkspaceSourceAbsolute(workspaceRoot, to);
      content = target === null ? null : readText(target);
      if (to === null || content === null) continue;
      current = to;
    } else {
      // The file is where the record says; with every declaration it links
      // bound to these very bytes (or none linked), nothing can be stale.
      if (declared.length === 0) continue;
      coordinates ??= storedCoordinates(workspaceRoot);
      const stored = coordinates;
      const bytes = content;
      if (
        declared.every((item) =>
          boundToCurrentSource(item, file, bytes, stored),
        )
      )
        continue;
    }
    const after = source(current, content);
    const titles = items.map((item) => field(item, "title") as string);
    const defined = (title: string) =>
      after.analysis.symbols.some(
        (symbol) =>
          declarationLocator(symbol) === title || symbol.name === title,
      );
    const stale = declared
      .map((item) => field(item, "title") as string)
      .filter((title) => !defined(title));
    const renamedFile = current !== file;
    if (stale.length === 0 && !renamedFile) continue;

    let renames: Array<{ from: string; to: string }> = [];
    if (stale.length > 0) {
      for (const version of earlierVersions(workspaceRoot, file)) {
        const before = source(file, version.content);
        const changed = changedTexts(workspaceRoot, version.revision);
        const found = detectDeclarationRenames(
          before,
          after,
          titles,
          detectNameRenames(changed.before, changed.after),
        );
        if (found.renames.length > 0 || found.ambiguous.length > 0) {
          renames = found.renames;
          break;
        }
      }
    }
    for (const { index, item } of rows) {
      const title = field(item, "title") as string;
      const rename = renames.find((candidate) => candidate.from === title);
      const to = rename?.to ?? title;
      // An entry another entry shares its title with cannot be told apart.
      if (items.filter((other) => field(other, "title") === title).length > 1)
        continue;
      if (rename === undefined && !(renamedFile && defined(title))) continue;
      if (linksOf(item).length === 0) continue;
      moved.push({
        id: field(item, "id") ?? title,
        from: title,
        to,
        sourceFile: current,
        ...(renamedFile ? { fromSourceFile: file } : {}),
        links: linksOf(item),
      });
      edits.push({
        index,
        ...(rename !== undefined ? { title: to } : {}),
        ...(renamedFile ? { sourceFile: current } : {}),
      });
    }
  }
  if (moved.length === 0) return [];
  // The manifest is parsed as a document, to keep its layout, only now.
  const doc = parseDocument(raw);
  const symbols = doc.get("symbols") as YAMLSeq;
  for (const edit of edits) {
    const item = symbols.items[edit.index] as YAMLMap;
    if (edit.title !== undefined) item.set("title", edit.title);
    if (edit.sourceFile !== undefined) item.set("sourceFile", edit.sourceFile);
  }
  const temporary = `${manifestPath}.kibi-tmp-${process.pid}`;
  writeFileSync(temporary, doc.toString({ lineWidth: 0 }), "utf8");
  renameSync(temporary, manifestPath);
  return moved;
}

/** One report line per moved entry. */
export function describeMovedSymbolLinks(
  moved: MovedSymbolLinks,
  workspaceRoot: string,
  manifestPath: string,
): string {
  const where = path.relative(workspaceRoot, manifestPath);
  const renamed =
    moved.from === moved.to ? "" : `${moved.from} renamed to ${moved.to}`;
  const file =
    moved.fromSourceFile === undefined
      ? ""
      : `${renamed === "" ? "" : ", "}${moved.fromSourceFile} moved to ${moved.sourceFile}`;
  return `✓ Moved ${moved.id} in ${where}: ${renamed}${file} (links kept: ${moved.links.join(", ")})`;
}
