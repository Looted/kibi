import { execSync } from "node:child_process";
import { isCliTraceOrDebugEnabled } from "../env.js";
import {
  isEntityLanePath,
  isDecisionApprovalPath,
  isFirmEditReceiptPath,
  isSymbolsManifestPath,
} from "../utils/kb-paths.js";
import { captureStagedSnapshot } from "./git-change-snapshot.js";

export type Status = "A" | "M" | "R" | "C" | "T" | "D";

export interface HunkRange {
  start: number; // 1-based start line in new file
  end: number; // inclusive end line in new file
}

export interface StagedFile {
  path: string;
  status: Status;
  oldPath?: string; // for renames
  hunkRanges: HunkRange[]; // ranges in new-file coordinates
  diffText?: string; // staged unified diff for the file
  content?: string; // staged file content (UTF-8)
}

export type StagedAnalysisDepth = "symbol" | "metadata" | "file" | "none";
export type StagedDisposition = "checked" | "advisory" | "skipped";
export type StagedSkipReason =
  | "binary"
  | "unsupported_encoding"
  | "symlink"
  | "submodule";

/** Complete Git-index record used by staged validation before any filtering. */
export interface StagedPath extends StagedFile {
  /** Source path for a copy; unlike oldPath, it remains in the tree. */
  copyFromPath?: string;
  analysisDepth: StagedAnalysisDepth;
  disposition: StagedDisposition;
  gitMode?: string;
  previousMode?: string;
  oldHunkRanges?: HunkRange[];
  previousContent?: string;
  skipReason?: StagedSkipReason;
}

type ExecFn = (cmd: string, opts: { encoding: "utf8" }) => string;
export type GitArgsExecFn = (args: readonly string[]) => Buffer;

// Staged manifests (e.g., .kb/symbols.yaml) can exceed Node's default 1 MiB
// exec buffer; without a larger bound the staged file is silently skipped and
// freshness checks compare against stale HEAD state.
const GIT_EXEC_MAX_BUFFER = 64 * 1024 * 1024;

function defaultExec(cmd: string, opts: { encoding: "utf8" }): string {
  return execSync(cmd, { ...opts, maxBuffer: GIT_EXEC_MAX_BUFFER });
}

function runGitArgs(args: readonly string[], exec: GitArgsExecFn): Buffer {
  try {
    return exec(args);
  } catch (err: unknown) {
    const e = err as { message?: unknown } | undefined;
    const message = e?.message ? String(e.message) : String(err);
    throw new Error(`git command failed: git ${args.join(" ")} -> ${message}`);
  }
}

function runGit(cmd: string, exec: ExecFn): string {
  try {
    return exec(cmd, { encoding: "utf8" });
  } catch (err: unknown) {
    // wrap common errors
    const e = err as { message?: unknown } | undefined;
    const message = e?.message ? String(e.message) : String(err);
    throw new Error(`git command failed: ${cmd} -> ${message}`);
  }
}

/**
 * Parse null-separated name-status output from git
 */
export function parseNameStatusNull(
  input: string,
): Array<{ status: string; parts: string[] }> {
  const entries = input.split("\0").filter(Boolean);
  const rows: Array<{ status: string; parts: string[] }> = [];

  for (let i = 0; i < entries.length; ) {
    const entry = entries[i] as string;

    if (entry.includes("\t")) {
      const [status, ...parts] = entry.split("\t") as [string, ...string[]];
      rows.push({ status, parts });
      i += 1;
      continue;
    }

    const status = entry;
    const isRenameOrCopy = /^[RC]\d*$/.test(status);
    const partCount = isRenameOrCopy ? 2 : 1;
    const parts = entries.slice(i + 1, i + 1 + partCount);
    // A status cut off from its paths names nothing to read.
    if (parts.length > 0) rows.push({ status, parts });
    i += 1 + partCount;
  }

  return rows;
}

const SUPPORTED_EXT = new Set([
  ".ts",
  ".tsx",
  ".js",
  ".jsx",
  ".mts",
  ".cts",
  ".mjs",
  ".cjs",
]);

function shouldLogTraceDebug(): boolean {
  return isCliTraceOrDebugEnabled();
}

function escapePath(p: string): string {
  return p.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function hasSupportedExt(p: string): boolean {
  for (const ext of SUPPORTED_EXT) {
    if (p.endsWith(ext)) return true;
  }
  return false;
}

function isEntityMarkdown(p: string): boolean {
  return p.endsWith(".md") && isEntityLanePath(p);
}

// The symbols manifest, its .yml spelling, or the coordinates overlay.
function isManifestFile(p: string): boolean {
  const posix = p.replaceAll("\\", "/");
  return posix === ".kb/symbols.yml" || isSymbolsManifestPath(posix);
}

/** Expects a POSIX path. */
function isRelationshipShard(posix: string): boolean {
  return (
    posix.startsWith(".kb/relationships/") &&
    (posix.endsWith(".yaml") || posix.endsWith(".yml"))
  );
}

function isKibiMetadataPath(p: string): boolean {
  const posix = p.replaceAll("\\", "/");
  return (
    isEntityMarkdown(posix) ||
    isManifestFile(posix) ||
    isRelationshipShard(posix) ||
    isFirmEditReceiptPath(posix) ||
    isDecisionApprovalPath(posix) ||
    posix === ".kb/manifest.json"
  );
}

function decodeText(
  buffer: Buffer,
): { content: string } | { skipReason: "binary" | "unsupported_encoding" } {
  if (buffer.includes(0)) return { skipReason: "binary" };
  try {
    return {
      content: new TextDecoder("utf-8", { fatal: true }).decode(buffer),
    };
  } catch {
    return { skipReason: "unsupported_encoding" };
  }
}

function parseMode(output: Buffer): string | undefined {
  const text = output.toString("utf8");
  return text.match(/^(\d{6})\s/)?.[1];
}

function normalizeNewFileHunks(ranges: HunkRange[], content: string): void {
  const lineCount = Math.max(1, content.split(/\r?\n/).length);
  for (const range of ranges) {
    if (range.end === Number.MAX_SAFE_INTEGER) range.end = lineCount;
  }
}

/**
 * Read every staged path from the index, preserving records that staged symbol
 * validation cannot inspect deeply. Blob contents always come from Git rather
 * than the working tree.
 */
export function getStagedInventory(exec?: GitArgsExecFn): StagedPath[] {
  // The normal path reads only immutable tree/blob object IDs captured from the
  // index. Keep the injectable reader path for existing callers and tests.
  if (!exec) {
    const snapshot = captureStagedSnapshot(process.cwd());
    snapshot.assertUnchanged();
    return snapshot.inventory;
  }

  let parsed: ReturnType<typeof parseNameStatusNull>;
  try {
    parsed = parseNameStatusNull(
      runGitArgs(
        ["diff", "--cached", "--name-status", "-z", "--diff-filter=ACMRTDC"],
        exec,
      ).toString("utf8"),
    );
  } catch (error) {
    throw new Error(`failed to list staged files: ${String(error)}`);
  }

  return parsed.map((entry): StagedPath => {
    const status = (entry.status[0] as Status) || "M";
    const oldPath = status === "R" ? entry.parts[0] : undefined;
    const copyFromPath = status === "C" ? entry.parts[0] : undefined;
    // Renames and copies list [source, destination]; other rows one path.
    const path = entry.parts.at(-1) as string;
    // A deletion is read from HEAD at its own path; everything else from the
    // index.
    const modeArgs =
      status === "D"
        ? ["ls-tree", "-z", "HEAD", "--", path]
        : ["ls-files", "--stage", "-z", "--", path];
    const gitMode = parseMode(runGitArgs(modeArgs, exec));

    if (gitMode === "120000" || gitMode === "160000") {
      return {
        path,
        status,
        ...(oldPath ? { oldPath } : {}),
        ...(copyFromPath ? { copyFromPath } : {}),
        hunkRanges: [],
        gitMode,
        analysisDepth: "none",
        disposition: "skipped",
        skipReason: gitMode === "120000" ? "symlink" : "submodule",
      };
    }

    const diffText = runGitArgs(
      ["diff", "--cached", "-U0", "--", path],
      exec,
    ).toString("utf8");
    const isNewFile = status === "A" || /\bdev\/null\b/.test(diffText);
    const hunkRanges = parseHunksFromDiff(diffText, isNewFile);
    const blobArgs =
      status === "D" ? ["show", `HEAD:${path}`] : ["show", `:${path}`];
    const decoded = decodeText(runGitArgs(blobArgs, exec));
    if ("skipReason" in decoded) {
      return {
        path,
        status,
        ...(oldPath ? { oldPath } : {}),
        ...(copyFromPath ? { copyFromPath } : {}),
        hunkRanges,
        diffText,
        ...(gitMode ? { gitMode } : {}),
        analysisDepth: "none",
        disposition: "skipped",
        skipReason: decoded.skipReason,
      };
    }

    normalizeNewFileHunks(hunkRanges, decoded.content);
    const deleted = status === "D";
    const analysisDepth: StagedAnalysisDepth = deleted
      ? "file"
      : hasSupportedExt(path)
        ? "symbol"
        : isKibiMetadataPath(path)
          ? "metadata"
          : "file";
    const content = deleted ? undefined : decoded.content;
    const previousContent = deleted ? decoded.content : undefined;
    return {
      path,
      status,
      ...(oldPath ? { oldPath } : {}),
      ...(copyFromPath ? { copyFromPath } : {}),
      hunkRanges,
      diffText,
      ...(content !== undefined ? { content } : {}),
      ...(previousContent !== undefined ? { previousContent } : {}),
      ...(gitMode ? { gitMode } : {}),
      analysisDepth,
      disposition: analysisDepth === "file" ? "advisory" : "checked",
    };
  });
}

/** Convert the complete inventory to the historical supported staged-file set. */
export function supportedStagedFiles(
  inventory: readonly StagedPath[],
): StagedFile[] {
  return inventory.flatMap((entry) => {
    if (
      entry.status === "D" ||
      entry.disposition === "skipped" ||
      (entry.analysisDepth !== "symbol" && entry.analysisDepth !== "metadata")
    ) {
      return [];
    }
    const {
      analysisDepth: _analysisDepth,
      disposition: _disposition,
      gitMode: _gitMode,
      previousContent: _previousContent,
      skipReason: _skipReason,
      ...file
    } = entry;
    return [file];
  });
}

/**
 * Where a diff removes lines without adding any: for each such hunk, the
 * new-file line after which the lines were removed (0 when they were at the
 * top of the file). A `-U0` hunk that only removes lines has no new-file
 * range, so `parseHunksFromDiff` does not see it.
 */
export function parseDeletionPoints(diffText: string): number[] {
  return parseDeletions(diffText).map((deletion) => deletion.after);
}

/** A hunk that only removes lines: where, and which old-file lines. */
export type DeletionHunk = {
  /** The new-file line after which the lines were removed (0: file top). */
  readonly after: number;
  readonly oldStart: number;
  readonly oldCount: number;
};

/** The hunks of a diff that remove lines without adding any. */
export function parseDeletions(diffText: string): DeletionHunk[] {
  return [
    ...diffText.matchAll(/^@@\s+-(\d+)(?:,(\d+))?\s+\+(\d+),0\s+@@/gm),
  ].map((match) => ({
    after: Number(match[3]),
    oldStart: Number(match[1]),
    oldCount: match[2] === undefined ? 1 : Number(match[2]),
  }));
}

/**
 * Parse unified diff hunks (new-file coordinates) from git diff output
 */
export function parseHunksFromDiff(
  diffText: string,
  isNewFile = false,
): HunkRange[] {
  const ranges: HunkRange[] = [];
  if (!diffText) return ranges;
  const regex = /^@@\s+-\d+(?:,\d+)?\s+\+(\d+)(?:,(\d+))?\s+@@/gm;
  let m: RegExpExecArray | null = null;
  while (true) {
    m = regex.exec(diffText);
    if (!m) break;
    const c = Number.parseInt(m[1] as string, 10);
    const d = m[2] ? Number.parseInt(m[2], 10) : 1;
    if (d > 0) {
      ranges.push({ start: c, end: c + d - 1 });
    }
  }
  // If no hunks found and isNewFile, treat entire file as changed (we'll use a sentinel later)
  if (ranges.length === 0 && isNewFile) {
    // Represent as a single wide range starting at 1, using Number.MAX_SAFE_INTEGER as a sentinel end to indicate unknown (we'll set later)
    ranges.push({ start: 1, end: Number.MAX_SAFE_INTEGER });
  }
  return ranges;
}

/**
 * Get staged files with statuses, hunks and content.
 */
export function getStagedFiles(exec: ExecFn = defaultExec): StagedFile[] {
  // 1. get staged name-status -z
  let nameStatus: string;
  try {
    nameStatus = runGit(
      "git diff --cached --name-status -z --diff-filter=ACMRD",
      exec,
    );
  } catch (err: unknown) {
    throw new Error(`failed to list staged files: ${String(err)}`);
  }

  const parsed = parseNameStatusNull(nameStatus);
  const results: StagedFile[] = [];

  for (const entry of parsed) {
    const statusRaw = entry.status;
    const status = (statusRaw[0] as Status) || "M";

    if (status === "D") {
      if (shouldLogTraceDebug()) {
        console.debug(`Skipping deleted file (staged): ${entry.parts[0]}`);
      }
      continue;
    }

    // Renames and copies list [source, destination]; read the destination.
    const path = entry.parts.at(-1) as string;
    const oldPath =
      status === "R" && entry.parts.length === 2 ? entry.parts[0] : undefined;

    if (
      !hasSupportedExt(path) &&
      !isEntityMarkdown(path) &&
      !isManifestFile(path)
    ) {
      if (shouldLogTraceDebug()) {
        console.debug(`Skipping unsupported extension: ${path}`);
      }
      continue;
    }

    // 4. compute hunks using git diff --cached -U0 -- <path>
    let diffText = "";
    try {
      // use new path for diff; quote the path to handle spaces
      diffText = runGit(`git diff --cached -U0 -- "${escapePath(path)}"`, exec);
    } catch (err: unknown) {
      if (shouldLogTraceDebug()) {
        console.debug(`Failed to get diff for ${path}: ${String(err)}`);
      }
    }

    // determine if new file: status 'A' or diff contains /dev/null in old file path
    const isNewFile = status === "A" || /\bdev\/null\b/.test(diffText);
    const hunkRanges = parseHunksFromDiff(diffText, isNewFile);

    // 5. read staged content using git show :<path>
    let content: string | undefined;
    try {
      content = runGit(`git show :"${escapePath(path)}"`, exec);
    } catch (err: unknown) {
      // binary or deleted in index
      // runGit always rethrows an Error naming the failed command.
      if (shouldLogTraceDebug()) {
        console.debug(
          `Skipping binary/deleted or unreadable staged file ${path}: ${(err as Error).message}`,
        );
      }
      continue;
    }

    // If we had a new-file sentinel (end = MAX_SAFE_INTEGER) set a realistic end as content lines
    const lines = content.split(/\r?\n/);
    for (const r of hunkRanges) {
      if (r.end === Number.MAX_SAFE_INTEGER) {
        r.end = Math.max(1, lines.length);
      }
    }

    results.push({
      path,
      status,
      ...(oldPath !== undefined ? { oldPath } : {}),
      hunkRanges,
      diffText,
      content,
    });
  }

  return results;
}

export default getStagedFiles;
