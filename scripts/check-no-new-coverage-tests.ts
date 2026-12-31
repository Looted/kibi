#!/usr/bin/env bun
/**
 * Ratchet against coverage-only test files, run by the pre-commit hook and CI:
 * no file may be added, or renamed, to a `*.coverage.test.*` or
 * `*-coverage.test.*` name. Files under a `coverage-isolates/` directory are
 * exempt: the unit-coverage runner gives each of them its own process. A
 * coverage-only test that keeps its file name in another directory has moved,
 * even when its text was rewritten too much for Git to call it a rename.
 *
 * Usage:
 *   bun scripts/check-no-new-coverage-tests.ts --staged       # the Git index
 *   bun scripts/check-no-new-coverage-tests.ts --base <ref>   # <ref>...HEAD
 *
 * With neither flag the base is HEAD~1. Exits 1 on a forbidden file, and when
 * the check cannot run.
 */

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix, resolve } from "node:path";
import { parseMergeHeads } from "./staged-mutation.js";

const COVERAGE_TEST_RE = /[.-]coverage\.test\.[cm]?[jt]sx?$/i;
const ISOLATE_DIR_RE = /(^|\/)coverage-isolates\//;

export type AddedFile = Readonly<{ path: string; renamedFrom?: string }>;

export function isCoverageOnlyTest(path: string): boolean {
  return COVERAGE_TEST_RE.test(path) && !ISOLATE_DIR_RE.test(path);
}

/**
 * The added or renamed files that introduce a coverage-only test. Moving one
 * that already had such a name adds none.
 */
export function findForbiddenCoverageTests(
  files: readonly AddedFile[],
): string[] {
  return files
    .filter(
      ({ path, renamedFrom }) =>
        isCoverageOnlyTest(path) &&
        !(renamedFrom !== undefined && isCoverageOnlyTest(renamedFrom)),
    )
    .map(({ path }) => path);
}

/**
 * Git reports a move as a rename only while most of the text survives. An added
 * coverage-only test whose file name a removed coverage-only test had is the
 * same file moved, however much of it was rewritten. Each removed file accounts
 * for one added file.
 */
export function pairMoves(
  added: readonly AddedFile[],
  removed: readonly string[],
): AddedFile[] {
  const spare = removed.filter(isCoverageOnlyTest);
  return added.map((file) => {
    if (file.renamedFrom !== undefined || !isCoverageOnlyTest(file.path)) {
      return file;
    }
    const at = spare.findIndex(
      (gone) => posix.basename(gone) === posix.basename(file.path),
    );
    if (at < 0) return file;
    const [renamedFrom] = spare.splice(at, 1);
    return { ...file, renamedFrom };
  });
}

/** Parse `git diff --name-status -z` output of added and renamed entries. */
export function parseNameStatus(output: string): AddedFile[] {
  const fields = output.split("\0");
  const files: AddedFile[] = [];
  let index = 0;
  while (index < fields.length - 1) {
    const status = fields[index++] as string;
    if (status.startsWith("R")) {
      const renamedFrom = fields[index++] as string;
      files.push({ path: fields[index++] as string, renamedFrom });
    } else {
      files.push({ path: fields[index++] as string });
    }
  }
  return files;
}

function git(cwd: string, args: string[]) {
  return spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
}

function gitOutput(cwd: string, args: string[]): string {
  const result = git(cwd, args);
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr.trim()}`);
  }
  return result.stdout;
}

function mergeHeads(cwd: string): string[] {
  const path = gitOutput(cwd, ["rev-parse", "--git-path", "MERGE_HEAD"]).trim();
  try {
    return parseMergeHeads(readFileSync(resolve(cwd, path), "utf8"));
  } catch {
    return [];
  }
}

/**
 * Files the index (`staged`) or `base...HEAD` adds or renames. While a merge is
 * being committed, files a merged branch already has are not additions.
 */
export function listAddedFiles(options: {
  staged?: boolean;
  base?: string;
  cwd?: string;
}): AddedFile[] {
  const cwd = options.cwd ?? process.cwd();
  const range = options.staged
    ? ["--cached"]
    : [`${options.base ?? "HEAD~1"}...HEAD`];
  const diff = (filter: string, renames: string) =>
    gitOutput(cwd, [
      "diff",
      "--name-status",
      "-z",
      renames,
      `--diff-filter=${filter}`,
      ...range,
    ]);
  const files = pairMoves(
    parseNameStatus(diff("AR", "-M")),
    parseNameStatus(diff("D", "-M")).map(({ path }) => path),
  );
  if (!options.staged) return files;
  const heads = mergeHeads(cwd);
  return files.filter(
    ({ path }) =>
      !heads.some(
        (head) => git(cwd, ["cat-file", "-e", `${head}:${path}`]).status === 0,
      ),
  );
}

export function parseArguments(argv: readonly string[]): {
  staged: boolean;
  base?: string;
} {
  let staged = false;
  let base: string | undefined;
  for (let index = 0; index < argv.length; index += 1) {
    const argument = argv[index];
    if (argument === "--staged") {
      staged = true;
    } else if (argument === "--base") {
      const value = argv[++index];
      if (!value || value.startsWith("-")) {
        throw new Error("--base needs a Git ref");
      }
      base = value;
    } else {
      throw new Error(`unknown argument: ${argument}`);
    }
  }
  if (staged && base !== undefined) {
    throw new Error("--staged and --base cannot be combined");
  }
  return { staged, base };
}

export function main(argv: readonly string[], cwd = process.cwd()): number {
  try {
    const added = listAddedFiles({ ...parseArguments(argv), cwd });
    const forbidden = findForbiddenCoverageTests(added);
    if (forbidden.length > 0) {
      console.error(
        "Error: new coverage-only test files are forbidden. Put behavioral tests in the test file for the code they exercise:",
      );
      for (const file of forbidden) console.error(`  - ${file}`);
      return 1;
    }
    console.log(
      `OK: no new coverage-only test files (${added.length} added or renamed file(s) checked).`,
    );
    return 0;
  } catch (error) {
    // Fail closed: a check that cannot run must not pass.
    console.error(
      `coverage-test check failed to run: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
