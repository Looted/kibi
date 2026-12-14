/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 */

import * as path from "node:path";
import { resolveBranchAttachment } from "../../utils/branch-resolver.js";
import { branchStorePath } from "../../utils/branch-store-locator.js";
import {
  SYNC_COMPILER_FINGERPRINT,
  readSyncCache,
  semanticBoundaryEnforced,
  toCacheKey,
} from "./cache.js";
import {
  anotherBranchStoreSynced,
  stagedNewSourceKeys,
} from "./git-sources.js";

/**
 * Whether the next `kibi sync` demands a proposition inventory of a
 * requirement source that states none, given the sync cache the current
 * branch store holds. A cache from another compiler contract is discarded by
 * sync, so it is here: the source then joins the first-compilation baseline
 * unless another branch store has synced and Git stages the file as new.
 * Outside a Git branch no sync can run, so nothing is demanded.
 */
export function syncInventoryDemand(
  workspaceRoot: string,
): (relativePath: string, sourceHash: string) => boolean {
  const attachment = resolveBranchAttachment(workspaceRoot);
  if ("error" in attachment) return () => false;
  const livePath = branchStorePath(workspaceRoot, attachment.kbBranch);
  const cache = readSyncCache(
    path.join(livePath, "sync-cache.json"),
    undefined,
    {
      compilerFingerprint: SYNC_COMPILER_FINGERPRINT,
    },
  );
  const failures = cache.extractionFailures ?? {};
  const excluded =
    Object.keys(cache.hashes).length === 0
      ? anotherBranchStoreSynced(workspaceRoot, livePath)
        ? stagedNewSourceKeys(workspaceRoot)
        : new Set<string>()
      : undefined;
  return (relativePath, sourceHash) => {
    const key = toCacheKey(
      workspaceRoot,
      path.join(workspaceRoot, relativePath),
    );
    const cached = cache.hashes[key] !== undefined;
    return semanticBoundaryEnforced({
      advertisedContract: false,
      cached,
      inBaseline: excluded !== undefined && !excluded.has(key),
      previousFailure: cached ? undefined : failures[key],
      previousContract: cache.semanticContracts[key],
      previousSemanticHash: cache.semanticHashes[key],
      sourceHash,
    });
  };
}
