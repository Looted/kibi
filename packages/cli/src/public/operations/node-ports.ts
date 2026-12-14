import { execFile, execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import * as fsSync from "node:fs";
import * as fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import fg from "fast-glob";

import {
  gitListingFailure,
  probeWorkspaceVcs,
} from "../../vcs/workspace-vcs.js";
import { createRepoIgnorePolicy } from "../ignore-policy.js";
import { snapshotFileContent } from "./proof-receipt-projection.js";
import type { FilesystemPort, GitPort, NetworkPort } from "./runtime-types.js";

type NodeFilesystemPort = FilesystemPort & {
  readonly glob: (
    patterns: readonly string[],
    options: { readonly cwd: string; readonly includeIgnored?: boolean },
  ) => Promise<readonly string[]>;
};

type NodeGitPort = GitPort & {
  readonly ignoredPaths: (
    workspaceRoot: string,
    paths: readonly string[],
  ) => Promise<readonly string[]>;
};

const execFileAsync = promisify(execFile);
const SNAPSHOT_EXCLUDED_PREFIXES = [
  ".changeset/",
  ".kb/branches/",
  ".kb/recovery/",
  ".kb/proof/runs/",
  ".kb/briefs/",
  ".kb/migrations/",
  "docs/",
] as const;
const ALWAYS_IGNORED_GLOBS = [
  "**/.git/**",
  "**/.kb/branches/**",
  "**/.kb/recovery/**",
  "**/.kb/proof/runs/**",
  "**/.kb/briefs/**",
  "**/.kb/migrations/**",
  "**/node_modules/**",
  "**/vendor/**",
  "**/vendors/**",
  "**/third_party/**",
  "**/third-party/**",
  "**/dist/**",
  "**/build/**",
  "**/coverage/**",
  "**/target/**",
] as const;

function includedSnapshotPath(relativePath: string): boolean {
  return !SNAPSHOT_EXCLUDED_PREFIXES.some(
    (prefix) =>
      relativePath === prefix.slice(0, -1) || relativePath.startsWith(prefix),
  );
}

/**
 * A tracked markdown file whose only change is proof-receipt frontmatter
 * cannot alter the snapshot hash (receipts are stripped before hashing), so it
 * must not mark the workspace dirty either. CI proof runs append receipts to
 * tracked proof documents before reporting, and would otherwise always surface
 * a dirty-workspace warning.
 */
function isReceiptOnlyMarkdownChange(
  workspaceRoot: string,
  relativePath: string,
): boolean {
  if (!relativePath.endsWith(".md")) return false;
  try {
    const working = snapshotFileContent(
      relativePath,
      fsSync.readFileSync(path.join(workspaceRoot, relativePath)),
    );
    const committed = execFileSync(
      "git",
      ["-C", workspaceRoot, "show", `HEAD:${relativePath}`],
      {
        maxBuffer: 64 * 1024 * 1024,
        // A file staged but not committed yet has no HEAD blob; git's error
        // is expected here and must not reach the terminal.
        // rationale: stdio only keeps git's stderr off the console; stdout is
        // the same either way
        // Stryker disable next-line StringLiteral
        stdio: "pipe",
      },
    );
    return working.equals(snapshotFileContent(relativePath, committed));
  } catch {
    // An unreadable working file or a missing HEAD blob is a real change.
  }
  return false;
}

type Keyed = { readonly key: string };
// rationale: keys tie only for two names with one NFC form, whose relative
// order no comparison can decide
// Stryker disable next-line EqualityOperator
const byKey = (left: Keyed, right: Keyed) => (left.key < right.key ? -1 : 1);

/**
 * The files a workspace snapshot hashes: what Git lists (tracked and
 * untracked, not ignored) in a repository; outside any repository, the files
 * on disk the repository ignore rules would keep.
 */
async function snapshotListing(
  workspaceRoot: string,
): Promise<{ readonly listed: string; readonly git: boolean }> {
  try {
    const { stdout } = await execFileAsync(
      "git",
      [
        "-C",
        workspaceRoot,
        "ls-files",
        "--cached",
        "--others",
        "--exclude-standard",
        "-z",
      ],
      { maxBuffer: 64 * 1024 * 1024 },
    );
    return { listed: stdout, git: true };
  } catch (error) {
    const vcs = probeWorkspaceVcs(workspaceRoot);
    if (vcs.kind !== "none") throw gitListingFailure(vcs, error);
    const policy = createRepoIgnorePolicy(workspaceRoot);
    const files = await fg("**/*", {
      cwd: workspaceRoot,
      onlyFiles: true,
      dot: true,
      suppressErrors: true,
      ignore: [...ALWAYS_IGNORED_GLOBS],
    });
    const kept = files.filter((file) => !policy.isIgnored(file));
    return { listed: kept.map((file) => `${file}\0`).join(""), git: false };
  }
}

async function workspaceSnapshot(workspaceRoot: string) {
  const { listed, git } = await snapshotListing(workspaceRoot);
  // The snapshot names each file by its repo-relative path in Unicode NFC, so
  // a checkout whose filesystem reports decomposed names (macOS) hashes the
  // same commit to the same snapshot as a Linux CI runner. The raw name is
  // kept only to read the file.
  const paths = listed
    .split("\0")
    .filter(Boolean)
    .filter(includedSnapshotPath)
    .map((raw) => ({ raw, key: raw.normalize("NFC") }))
    .sort(byKey);
  const digest = createHash("sha256");
  digest.update("kibi.workspace-snapshot.v2\0");
  // Synchronous reads: one awaited read per file paid a file-handle round
  // trip each, about eight times the time of reading the same files directly.
  for (const { raw, key: relativePath } of paths) {
    digest.update(relativePath);
    digest.update("\0");
    try {
      const content = fsSync.readFileSync(path.join(workspaceRoot, raw));
      digest.update(snapshotFileContent(relativePath, content));
    } catch (error) {
      // Reading a listed path fails only with a filesystem error code.
      digest.update(`<${String((error as { code?: unknown }).code)}>`);
    }
    digest.update("\0");
  }
  // Without Git there is no committed state for a file to differ from.
  const { stdout: status } = git
    ? await execFileAsync(
        "git",
        [
          "-C",
          workspaceRoot,
          "status",
          "--porcelain=v1",
          "--untracked-files=normal",
          "-z",
        ],
        { maxBuffer: 16 * 1024 * 1024 },
      )
    : { stdout: "" };
  const rawChanges = status.split("\0").filter(Boolean);
  const changes: {
    path: string;
    status: string;
    snapshotRelevant: boolean;
    previousPath?: string;
  }[] = [];
  for (let index = 0; index < rawChanges.length; index++) {
    const entry = rawChanges[index] as string;
    const statusCode = entry.slice(0, 2);
    const relativePath = entry.slice(3).replaceAll("\\", "/");
    // A rename or copy entry is always followed by its source path.
    const previousPath =
      statusCode[0] === "R" || statusCode[0] === "C"
        ? (rawChanges[index + 1] as string).replaceAll("\\", "/")
        : undefined;
    // rationale: only a modified file can equal its HEAD blob, so the status
    // test only spares a git call for added, deleted and untracked files
    // Stryker disable next-line ConditionalExpression,StringLiteral
    const modified = statusCode.includes("M");
    const relevant =
      includedSnapshotPath(relativePath) &&
      !(modified && isReceiptOnlyMarkdownChange(workspaceRoot, relativePath));
    changes.push({
      path: relativePath,
      status: statusCode,
      snapshotRelevant:
        relevant ||
        (previousPath !== undefined && includedSnapshotPath(previousPath)),
      ...(previousPath !== undefined ? { previousPath } : {}),
    });
    if (previousPath !== undefined) index++;
  }
  const maxChanges = 200;
  return {
    version: "kibi.workspace-snapshot.v2" as const,
    hash: digest.digest("hex"),
    dirty: changes.some((change) => change.snapshotRelevant),
    fileCount: paths.length,
    changes: changes.slice(0, maxChanges),
    changeCount: changes.length,
    changesTruncated: changes.length > maxChanges,
  };
}

export const nodeFilesystem: NodeFilesystemPort = {
  readFile: (filePath) => fs.readFile(filePath, "utf8"),
  writeFile: async (filePath, data) => {
    // A string is written as UTF-8.
    await fs.writeFile(filePath, data);
  },
  rename: (from, to) => fs.rename(from, to),
  mkdir: async (directoryPath) => {
    await fs.mkdir(directoryPath, { recursive: true });
  },
  stat: (filePath) => fs.stat(filePath),
  unlink: (filePath) => fs.unlink(filePath),
  fsync: async (filePath) => {
    // Windows cannot open a directory handle; directory entries are durable
    // there once the rename returns.
    if (process.platform === "win32") {
      const stat = await fs.stat(filePath);
      if (stat.isDirectory()) return;
    }
    const handle = await fs.open(filePath, "r");
    try {
      await handle.sync();
    } finally {
      await handle.close();
    }
  },
  glob: (patterns, options) =>
    fg([...patterns], {
      cwd: options.cwd,
      onlyFiles: true,
      unique: true,
      dot: true,
      suppressErrors: true,
      ignore: [...ALWAYS_IGNORED_GLOBS],
    }),
};

export const nodeGit: NodeGitPort = {
  revParse: async (...args) => {
    const { stdout } = await execFileAsync("git", ["rev-parse", ...args]);
    return stdout.trim();
  },
  showToplevel: async () => {
    const { stdout } = await execFileAsync("git", [
      "rev-parse",
      "--show-toplevel",
    ]);
    return stdout.trim();
  },
  workspaceSnapshot,
  ignoredPaths: async (workspaceRoot, paths) => {
    const policy = createRepoIgnorePolicy(workspaceRoot);
    return paths.filter((candidate) => policy.isIgnored(candidate));
  },
};

export const nodeNetwork: NetworkPort = {
  fetch: (input, init) => globalThis.fetch(input, init),
};
