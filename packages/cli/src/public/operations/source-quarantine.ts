/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 */

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { toCacheKey } from "../../commands/sync/cache.js";
import { discoverSourceFiles } from "../../commands/sync/discovery.js";
import { processExtractions } from "../../commands/sync/extraction.js";
import {
  type SourceQuarantine,
  extractionQuarantine,
  readSourceQuarantine,
} from "../../commands/sync/quarantine.js";
import { resolveBranchAttachment } from "../../utils/branch-resolver.js";
import { branchStorePath } from "../../utils/branch-store-locator.js";
import { readSyncCacheRecord } from "../../utils/content-freshness.js";
import type { Violation } from "../check-types.js";

/** Whether the workspace is inside a Git work tree. */
export function isGitWorkspace(workspaceRoot: string): boolean {
  let answer: string | undefined;
  try {
    answer = execFileSync(
      "git",
      ["-C", workspaceRoot, "rev-parse", "--is-inside-work-tree"],
      {
        encoding: "utf8",
        // rationale: the streams only keep git's own complaint off the console
        // Stryker disable next-line ArrayDeclaration
        stdio: ["ignore", "pipe", "ignore"],
      },
    );
  } catch {
    // Outside a work tree git fails, which reads as no work tree.
  }
  return answer?.trim() === "true";
}

/** The kb_check rule name for a source left out of the compiled store. */
export const SOURCE_QUARANTINED_RULE = "source-quarantined";

/** The sync cache of the branch store this workspace is attached to. */
function attachedStorePath(workspaceRoot: string): string | null {
  try {
    const attachment = resolveBranchAttachment(workspaceRoot);
    if ("error" in attachment) return null;
    return branchStorePath(workspaceRoot, attachment.kbBranch);
  } catch {
    return null;
  }
}

/**
 * The sources sync quarantines, as the staged gate and CI see them: those the
 * last sync recorded that still hold (a file staged, edited or removed since
 * drops out), without extracting anything.
 */
export function recordedQuarantine(workspaceRoot: string): SourceQuarantine[] {
  const store = attachedStorePath(workspaceRoot);
  return store === null ? [] : readSourceQuarantine(workspaceRoot, store);
}

/**
 * The sources sync would quarantine now: pending sources whose file drifted
 * or is gone, authored files that fail extraction (both judged live), and
 * requirements the last sync quarantined for their proposition inventory.
 */
export async function currentQuarantine(
  workspaceRoot: string,
): Promise<SourceQuarantine[]> {
  if (!isGitWorkspace(workspaceRoot)) return [];
  const recorded = recordedQuarantine(workspaceRoot);
  const live: SourceQuarantine[] = [];
  const discovery = await discoverSourceFiles(workspaceRoot, {
    trackedOnly: true,
    consumeTrackedPendingReceipts: false,
    quarantined: live,
  });
  const extraction = await processExtractions(
    discovery.markdownFiles,
    discovery.manifestFiles,
    true,
    workspaceRoot,
  );
  for (const { file, message } of extraction.errors) {
    const source = toCacheKey(workspaceRoot, file);
    live.push(extractionQuarantine(source, message, undefined));
  }
  const bySource = new Map<string, SourceQuarantine>();
  for (const item of recorded) {
    if (item.code === "INVENTORY_INGESTION_FAILED") {
      bySource.set(item.source, item);
    }
  }
  for (const item of live) {
    const known = recorded.find(({ source }) => source === item.source);
    bySource.set(item.source, {
      ...item,
      blockedRelationships: known?.blockedRelationships ?? 0,
    });
  }
  return [...bySource.values()].sort((left, right) =>
    left.source.localeCompare(right.source),
  );
}

/** One blocking finding per quarantined source: what, why and the fix. */
export function quarantineViolations(
  quarantined: readonly SourceQuarantine[],
): Violation[] {
  return quarantined.map((item) => ({
    rule: SOURCE_QUARANTINED_RULE,
    entityId: item.source,
    source: item.source,
    description: `${item.source} is quarantined (${item.code}), so the entities and relationships it declares are left out of the compiled KB: ${item.message}${item.blockedRelationships > 0 ? ` It blocks ${item.blockedRelationships} relationship(s).` : ""}`,
    suggestion: `${item.fix} Then rerun kb_check.`,
    evidence: {
      code: item.code,
      source: item.source,
      message: item.message,
      fix: item.fix,
      blockedRelationships: item.blockedRelationships,
    },
  }));
}

/** kb_check's `source-quarantined` findings for the workspace. */
export async function collectSourceQuarantineViolations(
  workspaceRoot: string,
): Promise<Violation[]> {
  return quarantineViolations(await currentQuarantine(workspaceRoot));
}

/**
 * The entity ids a quarantined source declares: what it last compiled, plus
 * the id its front matter (or its file name) states now.
 */
export function quarantinedEntityIds(
  workspaceRoot: string,
  quarantined: readonly SourceQuarantine[],
): Set<string> {
  const ids = new Set<string>();
  const store = attachedStorePath(workspaceRoot);
  const cache = store === null ? null : readSyncCacheRecord(store);
  const compiled = (cache?.sourceEntityIds ?? {}) as Record<string, string[]>;
  for (const { source } of quarantined) {
    for (const id of compiled[source] ?? []) ids.add(id);
    const absolute = path.resolve(workspaceRoot, source);
    let stated: string | undefined;
    if (existsSync(absolute)) {
      try {
        stated = /^id:\s*["']?([^\s"']+)["']?\s*$/m.exec(
          readFileSync(absolute, "utf8"),
        )?.[1];
      } catch {
        stated = undefined;
      }
    }
    ids.add(stated ?? path.basename(source, path.extname(source)));
  }
  return ids;
}
