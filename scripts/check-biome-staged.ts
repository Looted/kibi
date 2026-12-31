#!/usr/bin/env bun
// The pre-commit Biome check: the files a commit is responsible for.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

const BIOME = path.resolve(
  import.meta.dir,
  "..",
  "node_modules",
  ".bin",
  "biome",
);

function git(cwd: string, args: readonly string[]): string {
  const result = spawnSync("git", [...args], {
    cwd,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

/** The commits a merge in progress brings in; none when there is no merge. */
function mergedHeads(cwd: string): string[] {
  const file = path.resolve(
    cwd,
    git(cwd, ["rev-parse", "--git-path", "MERGE_HEAD"]).trim(),
  );
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").filter(Boolean);
}

/**
 * The staged files to check. While a merge is being committed, a file that is
 * the same as in one of its parents came through unedited, so only files that
 * differ from every parent are the commit's own.
 */
export function listCheckedFiles(cwd: string): string[] {
  const staged = (against: readonly string[]) =>
    git(cwd, [
      "diff",
      "--cached",
      "--name-only",
      "--no-renames",
      "--diff-filter=ACMT",
      "-z",
      ...against,
    ])
      .split("\0")
      .filter(Boolean);
  return mergedHeads(cwd).reduce((files, head) => {
    const edited = new Set(staged([head]));
    return files.filter((file) => edited.has(file));
  }, staged([]));
}

export function main(cwd = process.cwd(), biome = BIOME): number {
  const files = listCheckedFiles(cwd);
  if (files.length === 0) return 0;
  const result = spawnSync(
    biome,
    ["check", "--no-errors-on-unmatched", ...files],
    { cwd, stdio: "inherit" },
  );
  return result.status ?? 1;
}

if (import.meta.main) process.exit(main());
