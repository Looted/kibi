/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 */

import { execSync } from "node:child_process";
import { readFileSync, readdirSync } from "node:fs";
import * as path from "node:path";
import { branchStoresRoot } from "../../utils/branch-store-locator.js";

/** The output of a git command run in `cwd`; throws when git fails. */
export function gitText(cwd: string, command: string): string {
  return execSync(command, {
    cwd,
    encoding: "utf8",
    timeout: 5000,
    // rationale: stdio only keeps git's stderr off the terminal; the output
    // read here is the same either way, so no test can observe it.
    // Stryker disable next-line ArrayDeclaration,StringLiteral
    stdio: ["pipe", "pipe", "pipe"],
  });
}

/** The non-empty entries of a git command's output, or none when git fails. */
export function gitEntries(
  cwd: string,
  command: string,
  separator: string,
): string[] {
  try {
    return gitText(cwd, command).split(separator).filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Sources staged as new files (renames included) that HEAD does not contain yet. An empty branch
 * store compiles its first sync as a semantic baseline, which accepts
 * requirements without an inventory. Once another branch of the workspace has
 * synced, that grace covers committed history only: a new branch must not
 * accept a staged requirement its parent branch would refuse. Without a HEAD
 * commit (or outside Git) there is no history to tell apart, and the set is
 * empty.
 */
export function stagedNewSourceKeys(workspaceRoot: string): Set<string> {
  // Git prints forward-slash paths on every platform.
  return new Set(
    gitEntries(
      workspaceRoot,
      // --no-renames: a staged rename is a new source key too, judged on
      // the parent branch like any other addition.
      "git diff --cached --no-renames --name-only --relative --diff-filter=A -z HEAD",
      "\0",
    ),
  );
}

/**
 * The requirement sources HEAD contains, or null without a HEAD commit (or
 * outside Git): the first commit has no parent to tell a new source apart
 * from, so every source is part of its baseline. A requirement HEAD holds in
 * another directory (the legacy `documentation/requirements/`) is the same
 * source under its `.kb/requirements/` name: the layout migration moves it,
 * and Git judges the move as a rename, not as a new requirement.
 */
export function headRequirementSources(
  workspaceRoot: string,
): Set<string> | null {
  try {
    gitText(workspaceRoot, "git rev-parse --verify --quiet HEAD");
  } catch {
    return null;
  }
  const sources = new Set<string>();
  for (const file of gitEntries(
    workspaceRoot,
    "git ls-tree -r --name-only -z HEAD",
    "\0",
  )) {
    if (file.startsWith(".kb/requirements/")) {
      sources.add(file);
      continue;
    }
    const moved = /(?:^|\/)requirements\/([^/]+\.md)$/.exec(file);
    if (moved !== null) sources.add(`.kb/requirements/${moved[1]}`);
  }
  return sources;
}

/** Whether a branch store other than `livePath` has a non-empty sync cache. */
export function anotherBranchStoreSynced(
  workspaceRoot: string,
  livePath: string,
): boolean {
  const root = branchStoresRoot(workspaceRoot);
  let entries: string[];
  try {
    entries = readdirSync(root);
  } catch {
    return false;
  }
  for (const entry of entries) {
    const storePath = path.join(root, entry);
    if (path.resolve(storePath) === path.resolve(livePath)) continue;
    try {
      const cache = JSON.parse(
        readFileSync(path.join(storePath, "sync-cache.json"), "utf8"),
      ) as { hashes?: unknown };
      // Null hashes throw here: such a cache is unreadable too.
      if (
        typeof cache.hashes === "object" &&
        Object.keys(cache.hashes as object).length > 0
      )
        return true;
    } catch {
      // A store without a readable cache has not synced.
    }
  }
  return false;
}
