import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { isMap, isSeq, parseDocument } from "yaml";
import { analyzeSourceText } from "../../extractors/symbols-coordinator.js";
import {
  type DeclarationSource,
  declarationLocator,
} from "../../traceability/staged-declaration-change.js";
import { detectDeclarationRenames } from "../../traceability/symbol-rename.js";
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

/** The earlier versions of `file`, newest first, one per distinct content. */
function earlierVersions(cwd: string, file: string): string[] {
  const revisions = (
    git(cwd, ["log", "--format=%H", `-n${HISTORY_COMMITS}`, "--", file]) ?? ""
  )
    .split("\n")
    .filter((revision) => revision !== "");
  const versions: string[] = [];
  for (const spec of [
    `HEAD:${file}`,
    ...revisions.flatMap((revision) => [
      `${revision}:${file}`,
      `${revision}^:${file}`,
    ]),
  ]) {
    const content = git(cwd, ["show", spec]);
    if (content !== null && !versions.includes(content)) versions.push(content);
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
  if (!isMap(item)) return null;
  const value = item.get(key);
  return typeof value === "string" ? value : null;
}

function linksOf(item: unknown): string[] {
  if (!isMap(item)) return [];
  const rows: string[] = [];
  const relationships = item.toJSON().relationships;
  for (const relationship of Array.isArray(relationships) ? relationships : [])
    if (
      typeof relationship?.type === "string" &&
      typeof relationship?.target === "string"
    )
      rows.push(`${relationship.type} ${relationship.target}`);
  return rows;
}

/**
 * Move the links of every symbol entry whose declaration a change renamed:
 * the entry keeps its id and links and takes the new name (and the new file
 * when git moved it). Only a one-to-one rename is applied, found by
 * comparing the old declaration, read from the file's recent history, with
 * the unrecorded declarations of the file now; anything else is left as it
 * is. Returns what moved, empty when the manifest was not changed.
 */
export function moveRenamedSymbolLinks(
  manifestPath: string,
  workspaceRoot: string,
): MovedSymbolLinks[] {
  const raw = readText(manifestPath);
  if (raw === null) return [];
  const doc = parseDocument(raw);
  const symbols = doc.get("symbols");
  if (!isSeq(symbols)) return [];

  const byFile = new Map<string, unknown[]>();
  for (const item of symbols.items) {
    const file = field(item, "sourceFile");
    if (file === null || field(item, "title") === null) continue;
    byFile.set(file, [...(byFile.get(file) ?? []), item]);
  }

  const moved: MovedSymbolLinks[] = [];
  for (const [file, items] of byFile) {
    const linked = items.filter((item) => linksOf(item).length > 0);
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
    }
    const after = source(current, content);
    const titles = items.map((item) => field(item, "title") as string);
    const defined = (title: string) =>
      after.analysis.symbols.some(
        (symbol) =>
          declarationLocator(symbol) === title || symbol.name === title,
      );
    const stale = linked
      .map((item) => field(item, "title") as string)
      .filter((title) => !defined(title));
    const renamedFile = current !== file;
    if (stale.length === 0 && !renamedFile) continue;

    let renames: Array<{ from: string; to: string }> = [];
    if (stale.length > 0) {
      for (const text of earlierVersions(workspaceRoot, file)) {
        const before = source(file, text);
        const found = detectDeclarationRenames(before, after, titles);
        if (found.renames.length > 0 || found.ambiguous.length > 0) {
          renames = found.renames;
          break;
        }
      }
    }
    for (const item of items) {
      if (!isMap(item)) continue;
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
      if (rename !== undefined) item.set("title", to);
      if (renamedFile) item.set("sourceFile", current);
    }
  }
  if (moved.length === 0) return [];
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
