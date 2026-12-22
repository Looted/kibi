#!/usr/bin/env bun
/**
 * CI & pre-commit ratchet lint forbidding newly added `*.coverage.test.*` files.
 *
 * Usage:
 *   bun run scripts/check-no-new-coverage-tests.ts [--staged] [--base <ref>] [--audit]
 *
 * Exits 1 if any newly added file matches `*.coverage.test.*`.
 */

import { execFileSync } from "node:child_process";

const COVERAGE_TEST_RE = /\.coverage\.test\.[cm]?[jt]sx?$/i;

export function findForbiddenCoverageTests(
  addedFiles: readonly string[],
): readonly string[] {
  return addedFiles.filter((file) => COVERAGE_TEST_RE.test(file.trim()));
}

export function listAddedFiles(options: {
  staged?: boolean;
  base?: string;
  cwd?: string;
}): string[] {
  const args = options.staged
    ? ["diff", "--cached", "--name-only", "--diff-filter=A"]
    : [
        "diff",
        "--name-only",
        "--diff-filter=A",
        `${options.base ?? "HEAD~1"}...HEAD`,
      ];
  const output = execFileSync("git", args, {
    cwd: options.cwd ?? process.cwd(),
    encoding: "utf8",
  });
  return output
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const staged = args.includes("--staged");
  const baseIdx = args.indexOf("--base");
  const base = baseIdx !== -1 ? args[baseIdx + 1] : undefined;

  const added = listAddedFiles({ staged, base });
  const forbidden = findForbiddenCoverageTests(added);
  if (forbidden.length > 0) {
    console.error(
      "Error: Adding new *.coverage.test.* files is forbidden (write behavioral / obligation-driven tests instead):",
    );
    for (const file of forbidden) {
      console.error(`  - ${file}`);
    }
    process.exit(1);
  }
  console.log(
    `OK: 0 newly added *.coverage.test.* files (${added.length} added file(s) checked).`,
  );
}
