import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { defaultBranches } from "@getkibi/agent-core/default-branch";
import {
  isDecisionApprovalPath,
  isEntityLanePath,
  isFirmEditReceiptPath,
  isKbKnowledgePath,
  isSymbolsManifestPath,
} from "../utils/kb-paths.js";
import type {
  HunkRange,
  StagedAnalysisDepth,
  StagedDisposition,
  StagedPath,
  Status,
} from "./git-staged.js";

const GIT_EXEC_MAX_BUFFER = 64 * 1024 * 1024;

export type SnapshotGitReader = (args: readonly string[]) => Buffer;

export interface GitChangeSnapshot {
  /** Tree at the captured base commit, or the canonical empty tree when unborn. */
  baseTree: string;
  /** The single tree written from the captured index (staged snapshots). */
  headTree: string;
  /** Captured base commit, or null for an unborn repository. */
  headCommit: string | null;
  /** Run a Git command against immutable captured trees/blobs. */
  readGit(args: readonly string[]): Buffer;
  /** Read immutable object IDs in one process; no working-tree reads. */
  readBlobs(oids: readonly string[]): ReadonlyMap<string, Buffer>;
  /** Reject a changed HEAD or index tree after staged analysis. */
  assertUnchanged(): void;
  inventory: StagedPath[];
  /**
   * Staged merge commits only: paths whose staged content is taken unchanged
   * from a merged parent. They are part of `baseTree`, so the inventory
   * holds only what the merge itself wrote (its conflict resolutions and
   * edits that differ from every parent).
   */
  mergeInherited?: readonly string[];
  /**
   * Staged merge commits only: the real tree OIDs of HEAD and each MERGE_HEAD
   * parent, so knowledge readers can inspect self-consistent parent trees
   * instead of the synthetic `mergeResolutionBase` tree.
   */
  mergeParentTrees?: readonly string[];
  /**
   * Staged merge commits only: the trees of the commits the merge joins,
   * including when it inherits no file.
   */
  mergeSides?: MergeSides;
  /**
   * Staged snapshots only: knowledge files the commit moves into the
   * canonical `.kb/` layout (for example after `kibi migrate`). `baseTree`
   * holds each source's committed content at its target path, so the
   * inventory shows only what the commit changed inside those files.
   */
  renameResolved?: ReadonlyArray<{ from: string; to: string }>;
}

/** What a pending merge joins: HEAD, and each commit being merged into it. */
export type MergeSides = Readonly<{
  headTree: string;
  incoming: ReadonlyArray<
    Readonly<{
      /** The commit being merged. */
      commit: string;
      /** The commit the two histories last shared, absent for unrelated ones. */
      baseCommit?: string;
      tree: string;
      /** The tree the two histories last shared, absent for unrelated ones. */
      baseTree?: string;
      /** Set when the remote's default branch already holds the commit. */
      published?: boolean;
    }>
  >;
}>;

interface TreeEntry {
  mode: string;
  type: string;
  oid: string;
}

interface NameStatusEntry {
  status: Status;
  oldPath?: string;
  path: string;
}

type DecodedText =
  | { content: string }
  | { skipReason: "binary" | "unsupported_encoding" };

function runGit(root: string, args: readonly string[]): Buffer {
  try {
    return execFileSync("git", [...args], {
      cwd: root,
      maxBuffer: GIT_EXEC_MAX_BUFFER,
      // rationale: only keeps git's stdin closed and its stderr off the
      // terminal; the captured stdout is the same either way.
      // Stryker disable next-line ArrayDeclaration
      stdio: ["ignore", "pipe", "ignore"],
    });
  } catch (error) {
    throw new Error(
      `git command failed: git ${args.join(" ")} -> ${(error as Error).message}`,
    );
  }
}

function gitText(root: string, args: readonly string[]): string {
  return runGit(root, args).toString("utf8").trim();
}

function readBlobs(
  root: string,
  oids: readonly string[],
  env?: NodeJS.ProcessEnv,
): ReadonlyMap<string, Buffer> {
  const result = new Map<string, Buffer>();
  const output = execFileSync("git", ["cat-file", "--batch"], {
    cwd: root,
    env,
    input: `${oids.join("\n")}\n`,
    maxBuffer: GIT_EXEC_MAX_BUFFER,
    // rationale: only keeps git's stderr off the terminal; the batch output
    // on stdout is the same either way.
    // Stryker disable next-line ArrayDeclaration
    stdio: ["pipe", "pipe", "pipe"],
  });
  let offset = 0;
  for (const oid of oids) {
    const newline = output.indexOf(10, offset);
    const header = output
      .subarray(offset, newline)
      .toString("ascii")
      .split(" ");
    const size = Number(header[2]);
    if (
      newline === -1 ||
      header[0] !== oid ||
      header[1] !== "blob" ||
      !Number.isSafeInteger(size) ||
      size < 0 ||
      newline + 1 + size >= output.length
    )
      throw new Error(`Invalid snapshot blob response: ${oid}`);
    const start = newline + 1;
    if (output[start + size] !== 10)
      throw new Error(`Invalid snapshot blob delimiter: ${oid}`);
    result.set(oid, output.subarray(start, start + size));
    offset = start + size + 1;
  }
  if (offset !== output.length)
    throw new Error("Unexpected trailing snapshot blob data");
  return result;
}

function resolveHeadCommit(root: string): string | null {
  try {
    return gitText(root, ["rev-parse", "--verify", "HEAD^{commit}"]);
  } catch (headError) {
    const ref = gitText(root, ["symbolic-ref", "-q", "HEAD"]);
    const presence = spawnSync(
      "git",
      ["show-ref", "--verify", "--quiet", ref],
      { cwd: root },
    );
    // Only a missing ref is unborn. A present ref pointing to a missing or
    // non-commit object is corruption, not an empty repository.
    if (presence.status === 1) return null;
    throw headError;
  }
}

function emptyTreeOid(root: string): string {
  return gitText(root, ["hash-object", "-t", "tree", "--stdin"]);
}

function treeForCommit(root: string, commit: string | null): string {
  return commit
    ? gitText(root, ["rev-parse", "--verify", `${commit}^{tree}`])
    : emptyTreeOid(root);
}

/** Parses `git diff --name-status -z` output: a status, then one or two paths. */
function parseNameStatus(input: Buffer): NameStatusEntry[] {
  const entries = input.toString("utf8").split("\0").filter(Boolean);
  const rows: NameStatusEntry[] = [];
  for (let index = 0; index < entries.length; index += 2) {
    const status = (entries[index] as string)[0] as Status;
    const path = entries[index + 1] as string;
    if (status === "R" || status === "C") {
      index += 1;
      rows.push({ status, oldPath: path, path: entries[index + 1] as string });
    } else {
      rows.push({ status, path });
    }
  }
  return rows;
}

function literalPathspec(path: string): string {
  return `:(literal)${path}`;
}

function readTreeEntry(
  root: string,
  tree: string,
  path: string,
): TreeEntry | undefined {
  const output = runGit(root, [
    "ls-tree",
    "-r",
    "-z",
    tree,
    "--",
    literalPathspec(path),
  ]);
  const first = output.toString("utf8");
  // rationale: the callers ask only for a path the tree holds (the source of
  // a relocation), so an empty listing is never seen.
  // Stryker disable next-line ConditionalExpression
  if (!first) return undefined;
  const [mode, type, oid] = first.slice(0, first.indexOf("\t")).split(" ") as [
    string,
    string,
    string,
  ];
  return { mode, type, oid };
}

/**
 * Characters of pathspec arguments one Git call takes: far under the 32,767
 * characters a Windows command line holds, with room for the other arguments.
 */
export const PATHSPEC_CHARS_PER_CALL = 12_000;

/** Bytes of blob content one `cat-file --batch` call returns. */
export const BLOB_BYTES_PER_CALL = 16 * 1024 * 1024;

/** Consecutive groups of `items` whose weights stay within `limit` each. */
function chunkBy<T>(
  items: readonly T[],
  weight: (item: T) => number,
  limit: number,
): T[][] {
  const chunks: T[][] = [];
  let used = 0;
  for (const item of items) {
    const cost = weight(item);
    const current = chunks.at(-1);
    // A group always holds an item, however heavy it is.
    if (current !== undefined && used + cost <= limit) {
      current.push(item);
      used += cost;
    } else {
      chunks.push([item]);
      used = cost;
    }
  }
  return chunks;
}

/** The tree entries of `paths`, one Git call per group of paths. */
function readTreeEntries(
  root: string,
  tree: string,
  paths: readonly string[],
): Map<string, TreeEntry> {
  const entries = new Map<string, TreeEntry>();
  const unique = [...new Set(paths)];
  for (const chunk of chunkBy(
    unique,
    (path) => path.length + 16,
    PATHSPEC_CHARS_PER_CALL,
  )) {
    const output = runGit(root, [
      "ls-tree",
      "-r",
      "-z",
      tree,
      "--",
      ...chunk.map(literalPathspec),
    ]).toString("utf8");
    for (const record of output.split("\0")) {
      // rationale: the output ends with a separator, so its last record is
      // empty; skipped or not, it only adds an entry under the key "", which
      // no lookup reads.
      // Stryker disable next-line ConditionalExpression,StringLiteral
      if (record === "") continue;
      const tab = record.indexOf("\t");
      const [mode, type, oid] = record.slice(0, tab).split(" ") as [
        string,
        string,
        string,
      ];
      entries.set(record.slice(tab + 1), { mode, type, oid });
    }
  }
  return entries;
}

/** The size of each blob, from one `cat-file --batch-check` call. */
function blobSizes(
  root: string,
  oids: readonly string[],
  env?: NodeJS.ProcessEnv,
): Map<string, number> {
  const sizes = new Map<string, number>();
  if (oids.length === 0) return sizes;
  const output = execFileSync("git", ["cat-file", "--batch-check"], {
    cwd: root,
    env,
    input: `${oids.join("\n")}\n`,
    maxBuffer: GIT_EXEC_MAX_BUFFER,
    // rationale: only keeps git's stderr off the terminal.
    // Stryker disable next-line ArrayDeclaration
    stdio: ["pipe", "pipe", "pipe"],
  }).toString("ascii");
  for (const line of output.split("\n")) {
    const [oid, , size] = line.split(" ") as [string, string, string];
    // rationale: the output ends with a newline, so its last line is empty;
    // kept or skipped, it only records a size under the key "", which no
    // blob id reads.
    // Stryker disable next-line ConditionalExpression,StringLiteral
    if (oid !== "") sizes.set(oid, Number(size));
  }
  return sizes;
}

/**
 * The bytes of the blobs, one `cat-file --batch` call's worth at a time: as
 * few calls as the output limit allows.
 */
function* blobBatches(
  root: string,
  oids: readonly string[],
  env?: NodeJS.ProcessEnv,
): Generator<ReadonlyMap<string, Buffer>> {
  const unique = [...new Set(oids)];
  const sizes = blobSizes(root, unique, env);
  for (const chunk of chunkBy(
    unique,
    (oid) => (sizes.get(oid) as number) + 64,
    BLOB_BYTES_PER_CALL,
  ))
    yield readBlobs(root, chunk, env);
}

/** The bytes of every blob, read in batches whatever their total size. */
export function readBlobsInBatches(
  root: string,
  oids: readonly string[],
  env?: NodeJS.ProcessEnv,
): ReadonlyMap<string, Buffer> {
  if (oids.some((oid) => !/^[a-f0-9]{40,64}$/.test(oid)))
    throw new Error("Invalid snapshot object ID");
  // One blob is one call: there is nothing to size.
  if (oids.length === 1) return readBlobs(root, oids, env);
  const blobs = new Map<string, Buffer>();
  for (const batch of blobBatches(root, oids, env))
    for (const [oid, bytes] of batch) blobs.set(oid, bytes);
  return blobs;
}

/**
 * The decoded text of every blob entry, read in as few `cat-file --batch`
 * calls as the output limit allows and decoded as each call returns, so no
 * more than one call's content is held as bytes.
 */
function decodeBlobs(
  root: string,
  entries: readonly (TreeEntry | undefined)[],
): Map<string, DecodedText> {
  const oids = entries.flatMap((entry) =>
    entry?.type === "blob" ? [entry.oid] : [],
  );
  const decoded = new Map<string, DecodedText>();
  for (const batch of blobBatches(root, oids)) {
    for (const [oid, bytes] of batch) {
      decoded.set(oid, decodeText(bytes));
    }
  }
  return decoded;
}

function decodeText(buffer: Buffer): DecodedText {
  if (buffer.includes(0)) return { skipReason: "binary" };
  try {
    return {
      content: new TextDecoder("utf-8", { fatal: true }).decode(buffer),
    };
  } catch {
    return { skipReason: "unsupported_encoding" };
  }
}

function hasSupportedExt(path: string): boolean {
  return /\.(?:ts|tsx|js|jsx|mts|cts|mjs|cjs)$/.test(path);
}

function isMetadataPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  const relationshipShard =
    normalized.startsWith(".kb/relationships/") &&
    (normalized.endsWith(".yaml") || normalized.endsWith(".yml"));
  return (
    (normalized.endsWith(".md") && isEntityLanePath(normalized)) ||
    relationshipShard ||
    isFirmEditReceiptPath(normalized) ||
    isDecisionApprovalPath(normalized) ||
    normalized === ".kb/manifest.json" ||
    normalized === ".kb/symbols.yml" ||
    isSymbolsManifestPath(normalized)
  );
}

function analysisFor(path: string, deleted: boolean): StagedAnalysisDepth {
  if (deleted) return "file";
  if (hasSupportedExt(path)) return "symbol";
  if (isMetadataPath(path)) return "metadata";
  return "file";
}

function parseHunkSides(diffText: string): {
  oldHunkRanges: HunkRange[];
  hunkRanges: HunkRange[];
} {
  const oldHunkRanges: HunkRange[] = [];
  const hunkRanges: HunkRange[] = [];
  const regex = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm;
  for (const match of diffText.matchAll(regex)) {
    const oldStart = Number(match[1]);
    const oldCount = Number(match[2] ?? 1);
    const newStart = Number(match[3]);
    const newCount = Number(match[4] ?? 1);
    if (oldCount > 0) {
      oldHunkRanges.push({ start: oldStart, end: oldStart + oldCount - 1 });
    }
    if (newCount > 0) {
      hunkRanges.push({ start: newStart, end: newStart + newCount - 1 });
    }
  }
  return { oldHunkRanges, hunkRanges };
}

function normalizeRanges(
  ranges: HunkRange[],
  content: string | undefined,
): void {
  // Content that cannot be decoded counts as a single line.
  const lineCount = content?.split(/\r?\n/).length ?? 1;
  for (const range of ranges) {
    if (range.end === Number.MAX_SAFE_INTEGER) range.end = lineCount;
  }
}

/**
 * Options of every per-file diff. The prefixes are fixed so a user's
 * `diff.noprefix` or `diff.mnemonicPrefix` cannot change the headers that
 * tell one file's diff from the next.
 */
const FILE_DIFF_OPTIONS = [
  "-c",
  "core.quotePath=false",
  "diff",
  "--no-ext-diff",
  "--no-color",
  "--src-prefix=a/",
  "--dst-prefix=b/",
  "-U0",
  "-M",
  "-C",
  "--find-copies-harder",
] as const;

function pathsOf(entry: NameStatusEntry): string[] {
  return entry.oldPath === undefined
    ? [entry.path]
    : [entry.oldPath, entry.path];
}

function diffForPath(
  root: string,
  baseTree: string,
  headTree: string,
  entry: NameStatusEntry,
): string {
  return runGit(root, [
    ...FILE_DIFF_OPTIONS,
    baseTree,
    headTree,
    "--",
    ...pathsOf(entry).map(literalPathspec),
  ]).toString("utf8");
}

/** The header line git writes for the diff of `entry`. */
function diffHeader(entry: NameStatusEntry): string {
  return `diff --git a/${entry.oldPath ?? entry.path} b/${entry.path}`;
}

/** One diff split into its per-file sections, keyed by header line. */
function diffSections(text: string): Map<string, string> {
  const starts = [...text.matchAll(/^diff --git /gm)].map(
    (match) => match.index as number,
  );
  const sections = new Map<string, string>();
  starts.forEach((start, at) => {
    const end = starts[at + 1] ?? text.length;
    const newline = text.indexOf("\n", start);
    sections.set(text.slice(start, newline), text.slice(start, end));
  });
  return sections;
}

/**
 * The diff of every row, one Git call per group of rows. A row's section is
 * the one `git diff` writes under its header; a row whose header cannot be
 * told apart (a name Git quotes) is diffed on its own.
 */
function diffTexts(
  root: string,
  baseTree: string,
  headTree: string,
  rows: readonly NameStatusEntry[],
): Map<NameStatusEntry, string> {
  const texts = new Map<NameStatusEntry, string>();
  for (const chunk of chunkBy(
    rows,
    (row) => pathsOf(row).reduce((sum, path) => sum + path.length + 16, 0),
    PATHSPEC_CHARS_PER_CALL,
  )) {
    const sections = diffSections(
      runGit(root, [
        ...FILE_DIFF_OPTIONS,
        baseTree,
        headTree,
        "--",
        ...[...new Set(chunk.flatMap(pathsOf))].map(literalPathspec),
      ]).toString("utf8"),
    );
    for (const row of chunk) {
      texts.set(
        row,
        sections.get(diffHeader(row)) ??
          diffForPath(root, baseTree, headTree, row),
      );
    }
  }
  return texts;
}

function skipReasonForMode(mode: string | undefined): StagedPath["skipReason"] {
  if (mode === "120000") return "symlink";
  if (mode === "160000") return "submodule";
  return undefined;
}

function buildInventory(
  root: string,
  baseTree: string,
  headTree: string,
): StagedPath[] {
  const rows = parseNameStatus(
    runGit(root, [
      "diff",
      "--name-status",
      "-z",
      "-M",
      "-C",
      "--find-copies-harder",
      "--diff-filter=ACMRTD",
      baseTree,
      headTree,
    ]),
  );

  // Every Git call below serves many rows: one process per row made a change
  // of thousands of files take minutes where processes start slowly.
  const oldEntries = readTreeEntries(
    root,
    baseTree,
    rows.map((row) => row.oldPath ?? row.path),
  );
  const newEntries = readTreeEntries(
    root,
    headTree,
    rows.map((row) => row.path),
  );
  const decodedBlobs = decodeBlobs(root, [
    ...rows.map((row) => oldEntries.get(row.oldPath ?? row.path)),
    ...rows.map((row) => newEntries.get(row.path)),
  ]);
  const decodedOf = (entry: TreeEntry | undefined) =>
    entry?.type === "blob" ? decodedBlobs.get(entry.oid) : undefined;
  const diffs = diffTexts(root, baseTree, headTree, rows);

  return rows.map((row): StagedPath => {
    const previousPath = row.oldPath ?? row.path;
    const oldEntry = oldEntries.get(previousPath);
    const newEntry = newEntries.get(row.path);
    const oldDecoded = decodedOf(oldEntry);
    const newDecoded = decodedOf(newEntry);
    const diffText = diffs.get(row) as string;
    const { oldHunkRanges, hunkRanges } = parseHunkSides(diffText);
    const oldContent =
      oldDecoded && "content" in oldDecoded ? oldDecoded.content : undefined;
    const newContent =
      newDecoded && "content" in newDecoded ? newDecoded.content : undefined;
    const oldIsPresent = oldEntry !== undefined;
    const newIsPresent = newEntry !== undefined;

    if (!oldIsPresent && newIsPresent && hunkRanges.length === 0) {
      hunkRanges.push({ start: 1, end: Number.MAX_SAFE_INTEGER });
    }
    if (oldIsPresent && !newIsPresent && oldHunkRanges.length === 0) {
      oldHunkRanges.push({ start: 1, end: Number.MAX_SAFE_INTEGER });
    }
    normalizeRanges(hunkRanges, newContent);
    normalizeRanges(oldHunkRanges, oldContent);

    // Every listed row has an entry on at least one side.
    const gitMode = (newEntry ?? (oldEntry as TreeEntry)).mode;
    const previousMode = oldEntry?.mode;
    const modeSkip = skipReasonForMode(gitMode);
    const decodeSkip =
      (newDecoded && "skipReason" in newDecoded
        ? newDecoded.skipReason
        : undefined) ??
      (oldDecoded && "skipReason" in oldDecoded
        ? oldDecoded.skipReason
        : undefined);
    const skipReason = modeSkip ?? decodeSkip;
    const pathFields =
      row.oldPath === undefined
        ? {}
        : row.status === "R"
          ? { oldPath: row.oldPath }
          : { copyFromPath: row.oldPath };
    if (skipReason) {
      return {
        path: row.path,
        status: row.status,
        ...pathFields,
        hunkRanges,
        oldHunkRanges,
        diffText,
        gitMode,
        ...(previousMode !== undefined ? { previousMode } : {}),
        ...(oldContent !== undefined ? { previousContent: oldContent } : {}),
        analysisDepth: "none",
        disposition: "skipped",
        skipReason,
      };
    }

    const deleted = !newIsPresent;
    const analysisDepth = analysisFor(row.path, deleted);
    const disposition: StagedDisposition =
      analysisDepth === "file" ? "advisory" : "checked";
    return {
      path: row.path,
      status: row.status,
      ...pathFields,
      hunkRanges,
      oldHunkRanges,
      diffText,
      ...(newContent !== undefined ? { content: newContent } : {}),
      ...(oldContent !== undefined ? { previousContent: oldContent } : {}),
      gitMode,
      ...(previousMode !== undefined ? { previousMode } : {}),
      analysisDepth,
      disposition,
    };
  });
}

function translateReadGit(
  root: string,
  args: readonly string[],
  baseTree: string,
  headTree: string,
  baseCommit: string | null,
): Buffer {
  if (args[0] === "diff" && args.includes("--cached")) {
    const translated = args
      .filter((arg) => arg !== "--cached")
      .map((arg) =>
        arg.startsWith("--diff-filter=") ? "--diff-filter=ACMRTD" : arg,
      );
    // Git reads options after the revisions, so the trees follow `diff`.
    translated.splice(1, 0, baseTree, headTree);
    return runGit(root, translated);
  }

  if (args[0] === "ls-files" && args.includes("--stage")) {
    const pathArgs = args.includes("--")
      ? args.slice(args.indexOf("--") + 1)
      : [];
    const output = runGit(root, [
      "ls-tree",
      "-r",
      "-z",
      headTree,
      ...(pathArgs.length ? ["--", ...pathArgs] : []),
    ]);
    const rows = output
      .toString("utf8")
      .split("\0")
      .filter(Boolean)
      .map((row) => {
        const tab = row.indexOf("\t");
        const [mode, , oid] = row.slice(0, tab).split(" ");
        return `${mode} ${oid} 0${row.slice(tab)}`;
      });
    return Buffer.from(rows.length ? `${rows.join("\0")}\0` : "");
  }

  if (args[0] === "ls-tree" && args.includes("HEAD")) {
    return runGit(
      root,
      args.map((arg) => (arg === "HEAD" ? baseTree : arg)),
    );
  }

  if (args[0] === "rev-parse") {
    const revision = args.find((arg) => arg.startsWith("HEAD"));
    if (revision === "HEAD^{tree}") return Buffer.from(`${baseTree}\n`);
    if (revision === "HEAD" || revision === "HEAD^{commit}") {
      if (!baseCommit) {
        throw new Error("HEAD does not resolve to a commit in this snapshot");
      }
      return Buffer.from(`${baseCommit}\n`);
    }
  }

  if (args[0] === "show") {
    const spec = String(args[1]);
    if (spec.startsWith(":")) {
      return runGit(root, ["show", `${headTree}:${spec.slice(1)}`]);
    }
    if (spec.startsWith("HEAD:")) {
      return runGit(root, [
        "show",
        `${baseTree}:${spec.slice("HEAD:".length)}`,
      ]);
    }
  }

  return runGit(root, args);
}

function snapshotFromTrees(
  root: string,
  baseTree: string,
  headTree: string,
  headCommit: string | null,
  readGit: (args: readonly string[]) => Buffer,
  assertUnchanged: () => void,
): GitChangeSnapshot {
  return {
    baseTree,
    headTree,
    headCommit,
    readGit,
    readBlobs: (oids) => readBlobsInBatches(root, oids),
    assertUnchanged,
    inventory: buildInventory(root, baseTree, headTree),
  };
}

/** The commits named by MERGE_HEAD while a merge commit is being made. */
function pendingMergeParents(root: string): string[] {
  const mergeHeadPath = gitText(root, [
    "rev-parse",
    "--git-path",
    "MERGE_HEAD",
  ]);
  let text: string;
  try {
    text = readFileSync(path.resolve(root, mergeHeadPath), "utf8");
  } catch {
    return [];
  }
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => /^[a-f0-9]{40,64}$/.test(line));
}

/**
 * Whether the remote's default branch already holds `commit`. What that commit
 * changed landed there, so a merge that takes it unchanged did not make it.
 */
function isPublished(root: string, commit: string): boolean {
  return defaultBranches(root).some((branch) => {
    // rationale: an empty catch body also returns a false value.
    // Stryker disable BlockStatement
    try {
      gitText(root, [
        "merge-base",
        "--is-ancestor",
        commit,
        `refs/remotes/origin/${branch}`,
      ]);
      return true;
    } catch {
      // Not an ancestor, or this clone records no such remote branch.
      return false;
    }
    // Stryker restore BlockStatement
  });
}

function mergeSidesOf(
  root: string,
  headCommit: string,
  parents: readonly string[],
): MergeSides {
  return {
    headTree: treeForCommit(root, headCommit),
    incoming: parents.map((parent) => {
      const tree = treeForCommit(root, parent);
      const published = isPublished(root, parent)
        ? { published: true as const }
        : {};
      try {
        const base = gitText(root, ["merge-base", headCommit, parent]);
        return {
          commit: parent,
          ...published,
          baseCommit: base,
          tree,
          baseTree: treeForCommit(root, base),
        };
      } catch {
        // git merge-base exits 1 for histories that share no commit.
        return { commit: parent, ...published, tree };
      }
    }),
  };
}

/**
 * The paths that differ between two trees. The empty entry after the last
 * terminator is in every set, so it never counts as an inherited path.
 */
function changedPaths(root: string, from: string, to: string): Set<string> {
  return new Set(
    runGit(root, ["diff", "--name-only", "-z", "--no-renames", from, to])
      .toString("utf8")
      .split("\0"),
  );
}

/**
 * For a staged merge commit, the tree the merge is judged against: HEAD
 * with every path the merge takes unchanged from a merged parent replaced
 * by that staged content. Diffing it against the staged tree leaves only
 * what the merge itself wrote, so debt inherited from the merged branch is
 * not charged to the merge. Null when no merge is in progress or nothing
 * is inherited.
 */
export function mergeResolutionBase(
  root: string,
  baseTree: string,
  headTree: string,
  parents: readonly string[],
): { baseTree: string; inherited: string[]; parentTrees: string[] } | null {
  const changed = changedPaths(root, baseTree, headTree);
  const inherited = new Set<string>();
  const parentTrees: string[] = [];
  for (const parent of parents) {
    const parentTree = treeForCommit(root, parent);
    parentTrees.push(parentTree);
    const differs = changedPaths(root, parentTree, headTree);
    for (const file of changed) {
      if (!differs.has(file)) inherited.add(file);
    }
  }
  if (inherited.size === 0) return null;
  const paths = [...inherited].sort();
  const listed = runGit(root, [
    "ls-tree",
    "-r",
    "-z",
    "--full-tree",
    headTree,
    "--",
    ...paths.map(literalPathspec),
  ])
    .toString("utf8")
    .split("\0")
    .filter(Boolean);
  const present = new Set<string>();
  const entries: string[] = [];
  for (const row of listed) {
    const tab = row.indexOf("\t");
    const [mode, , oid] = row.slice(0, tab).split(" ");
    const file = row.slice(tab + 1);
    present.add(file);
    entries.push(`${mode} ${oid}\t${file}`);
  }
  const zero = "0".repeat(baseTree.length);
  for (const file of paths) {
    // Deleted on the merged side and absent from the staged tree.
    if (!present.has(file)) entries.push(`0 ${zero}\t${file}`);
  }
  return {
    baseTree: writeTreeWithEntries(root, baseTree, entries, "kibi-merge-base-"),
    inherited: paths,
    parentTrees: [baseTree, ...parentTrees],
  };
}

/** Write `baseTree` with `--index-info` entries applied in a scratch index. */
function writeTreeWithEntries(
  root: string,
  baseTree: string,
  entries: readonly string[],
  prefix: string,
): string {
  const scratch = mkdtempSync(path.join(tmpdir(), prefix));
  const env = { ...process.env, GIT_INDEX_FILE: path.join(scratch, "index") };
  try {
    const git = (args: readonly string[], input?: string) =>
      execFileSync("git", [...args], {
        cwd: root,
        env,
        maxBuffer: GIT_EXEC_MAX_BUFFER,
        input,
        // rationale: only keeps git's stderr off the terminal.
        // Stryker disable next-line ArrayDeclaration
        stdio: ["pipe", "pipe", "ignore"],
      });
    git(["read-tree", baseTree]);
    git(["update-index", "-z", "--index-info"], `${entries.join("\0")}\0`);
    return git(["write-tree"]).toString("utf8").trim();
  } finally {
    rmSync(scratch, { recursive: true });
  }
}

function renamedPaths(
  root: string,
  from: string,
  to: string,
): Array<{ from: string; to: string }> {
  return parseNameStatus(
    runGit(root, [
      "diff",
      "--name-status",
      "-z",
      "-M",
      "--diff-filter=R",
      from,
      to,
    ]),
  ).map((row) => ({ from: row.oldPath as string, to: row.path }));
}

/**
 * True when `from -> to` moves one knowledge file from outside the canonical
 * layout into the same kind of canonical `.kb/` location: an entity lane
 * file into the same lane, or a symbols manifest / coordinates file onto the
 * canonical file of the same name (`.yml` and `.yaml` alike).
 */
function isKnowledgeRelocation(from: string, to: string): boolean {
  if (isKbKnowledgePath(from) || !isKbKnowledgePath(to)) return false;
  if (isSymbolsManifestPath(to)) {
    const stem = (file: string) =>
      path.posix.basename(file).replace(/\.ya?ml$/, "");
    return stem(from) === stem(to);
  }
  // The target is an entity lane path, `.kb/<lane>/...`.
  const lane = to.split("/")[1] as string;
  return `/${from}`.includes(`/${lane}/`);
}

/**
 * Relocations into `.kb/` that Git's similarity detection missed: a deleted
 * knowledge file and an added canonical file with the same file name, paired
 * only when the pairing is unambiguous. A small file that a migration both
 * moves and rewrites (a symbols manifest that gains a header and
 * legacy-link marks, a requirement that gains origin and tags) can fall
 * under Git's similarity threshold although it is the same file.
 */
function unpairedKnowledgeRelocations(
  root: string,
  baseTree: string,
  headTree: string,
  detected: ReadonlyArray<{ from: string; to: string }>,
): Array<{ from: string; to: string }> {
  const rows = parseNameStatus(
    runGit(root, [
      "diff",
      "--name-status",
      "-z",
      "--no-renames",
      "--diff-filter=AD",
      baseTree,
      headTree,
    ]),
  );
  const paired = new Set(
    detected.flatMap((rename) => [rename.from, rename.to]),
  );
  const deleted = rows
    .filter((row) => row.status === "D" && !paired.has(row.path))
    .map((row) => row.path);
  const added = rows
    .filter((row) => row.status === "A" && !paired.has(row.path))
    .map((row) => row.path);
  const candidates = (to: string) =>
    deleted.filter(
      (from) =>
        path.posix.basename(from) === path.posix.basename(to) &&
        isKnowledgeRelocation(from, to),
    );
  const relocations: Array<{ from: string; to: string }> = [];
  for (const to of added) {
    const matches = candidates(to);
    if (matches.length !== 1) continue;
    const from = matches[0] as string;
    if (added.filter((other) => candidates(other).includes(from)).length !== 1)
      continue;
    relocations.push({ from, to });
  }
  return relocations;
}

/**
 * For a staged snapshot, the tree a commit that relocates knowledge files
 * into `.kb/` is judged against: `baseTree` with each relocated file's
 * committed content placed at its new path and the old path removed.
 * Diffing it against the staged tree leaves only the edits the commit made
 * inside those files, so findings that already existed at the old path are
 * not charged to the move. Every other change, including an edit to a file
 * that was already canonical, is diffed as before. Null when nothing is
 * relocated.
 */
export function renameResolutionBase(
  root: string,
  baseTree: string,
  headTree: string,
): { baseTree: string; renames: Array<{ from: string; to: string }> } | null {
  const zero = "0".repeat(baseTree.length);
  const renames: Array<{ from: string; to: string }> = [];
  const entries: string[] = [];
  const detected = renamedPaths(root, baseTree, headTree).filter((rename) =>
    isKnowledgeRelocation(rename.from, rename.to),
  );
  for (const rename of [
    ...detected,
    ...unpairedKnowledgeRelocations(root, baseTree, headTree, detected),
  ]) {
    // Both kinds of relocation start from a path in the base tree.
    const source = readTreeEntry(root, baseTree, rename.from) as TreeEntry;
    if (source.type !== "blob") continue;
    renames.push(rename);
    entries.push(`0 ${zero}\t${rename.from}`);
    entries.push(`${source.mode} ${source.oid}\t${rename.to}`);
  }
  if (renames.length === 0) return null;
  return {
    baseTree: writeTreeWithEntries(
      root,
      baseTree,
      entries,
      "kibi-rename-base-",
    ),
    renames: renames.sort((left, right) => left.to.localeCompare(right.to)),
  };
}

/** Capture one immutable tree from the index and inventory only Git objects. */
export function captureStagedSnapshot(
  workspaceRoot: string,
): GitChangeSnapshot {
  const headCommit = resolveHeadCommit(workspaceRoot);
  const headTree = gitText(workspaceRoot, ["write-tree"]);
  const commitTree = treeForCommit(workspaceRoot, headCommit);
  const parents = pendingMergeParents(workspaceRoot);
  const merge = headCommit
    ? mergeResolutionBase(workspaceRoot, commitTree, headTree, parents)
    : null;
  const mergeTree = merge?.baseTree ?? commitTree;
  const relocation = renameResolutionBase(workspaceRoot, mergeTree, headTree);
  const baseTree = relocation?.baseTree ?? mergeTree;
  const readGit = (args: readonly string[]) =>
    translateReadGit(workspaceRoot, args, baseTree, headTree, headCommit);
  const assertUnchanged = () => {
    const currentHead = resolveHeadCommit(workspaceRoot);
    const currentIndexTree = gitText(workspaceRoot, ["write-tree"]);
    if (currentHead !== headCommit || currentIndexTree !== headTree) {
      throw new Error(
        "Git index or HEAD changed during staged analysis; retry the operation",
      );
    }
  };
  const snapshot = snapshotFromTrees(
    workspaceRoot,
    baseTree,
    headTree,
    headCommit,
    readGit,
    assertUnchanged,
  );
  return {
    ...snapshot,
    ...(merge
      ? {
          mergeInherited: merge.inherited,
          mergeParentTrees: merge.parentTrees,
        }
      : {}),
    ...(headCommit && parents.length > 0
      ? { mergeSides: mergeSidesOf(workspaceRoot, headCommit, parents) }
      : {}),
    ...(relocation ? { renameResolved: relocation.renames } : {}),
  };
}

/**
 * Capture changes between explicit revisions. The caller chooses `base`; for
 * merge-impact analysis this is commonly the merge base computed with
 * `git merge-base target head`. This helper resolves each input once and does
 * not silently choose a merge base of its own.
 */
export function captureDiffSnapshot(
  workspaceRoot: string,
  base: string,
  head: string,
): GitChangeSnapshot {
  const baseCommit = gitText(workspaceRoot, [
    "rev-parse",
    "--verify",
    "--end-of-options",
    `${base}^{commit}`,
  ]);
  const headCommit = gitText(workspaceRoot, [
    "rev-parse",
    "--verify",
    "--end-of-options",
    `${head}^{commit}`,
  ]);
  const baseTree = treeForCommit(workspaceRoot, baseCommit);
  const headTree = treeForCommit(workspaceRoot, headCommit);
  const readGit = (args: readonly string[]) =>
    translateReadGit(workspaceRoot, args, baseTree, headTree, baseCommit);
  return snapshotFromTrees(
    workspaceRoot,
    baseTree,
    headTree,
    baseCommit,
    readGit,
    () => undefined,
  );
}
