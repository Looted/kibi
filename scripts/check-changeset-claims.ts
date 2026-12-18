/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * Checks the claims of every pending changeset (see changeset-claims.ts).
 *
 *   bun run scripts/check-changeset-claims.ts             # the working tree
 *   bun run scripts/check-changeset-claims.ts --staged    # the Git index
 *
 * `--staged` is the pre-commit entry: it reads the changesets and the test
 * files they link from the index, so it judges what the commit would record.
 * `release:check` and CI run the working-tree form.
 */

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { type ClaimRepo, checkChangesetClaims } from "./changeset-claims";

/** Reads files and lists `.changeset` as the Git index holds them. */
export function indexRepo(cwd: string): ClaimRepo {
  const git = (args: string[]) =>
    spawnSync("git", args, { cwd, encoding: "utf8", maxBuffer: 64 << 20 });
  return {
    read: (path) => {
      const shown = git(["show", `:${path}`]);
      return shown.status === 0 ? shown.stdout : undefined;
    },
    list: (dir) => {
      const listed = git(["ls-files", "-z", "--", dir]);
      if (listed.status !== 0) return [];
      return listed.stdout
        .split("\0")
        .filter((line) => line.startsWith(`${dir}/`))
        .map((line) => line.slice(dir.length + 1))
        .filter((name) => name !== "" && !name.includes("/"));
    },
  };
}

export function worktreeRepo(cwd: string): ClaimRepo {
  return {
    read: (path) => {
      const file = join(cwd, path);
      return existsSync(file) ? readFileSync(file, "utf8") : undefined;
    },
    list: (dir) =>
      existsSync(join(cwd, dir)) ? readdirSync(join(cwd, dir)) : [],
  };
}

/** Runs the check; returns the process exit code. */
export function main(
  argv: readonly string[],
  cwd: string = process.cwd(),
  out: { log: (line: string) => void; error: (line: string) => void } = console,
): number {
  const repo = argv.includes("--staged") ? indexRepo(cwd) : worktreeRepo(cwd);
  const report = checkChangesetClaims(repo);
  for (const note of report.notes) out.log(`note: ${note}`);
  if (report.problems.length === 0) {
    out.log(
      `Changeset claims: ${report.claims.length} claim(s), each linked to a test.`,
    );
    return 0;
  }
  for (const problem of report.problems) out.error(`✗ ${problem}`);
  out.error(
    "Link a claim to its test with `<!-- test: path/to/file.test.ts::test name -->` after the sentence (see CONTRIBUTING.md, 'Changeset claims'), or reword the sentence.",
  );
  return 1;
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2));
