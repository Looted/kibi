/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import * as path from "node:path";
import { readSyncCacheRecord } from "../../utils/content-freshness.js";
import { authoredSourcesSync } from "../../vcs/source-inventory.js";
import {
  type SyncCache,
  hashFile,
  sourceExtractionRemediation,
} from "./cache.js";

/**
 * Why a source is quarantined: the error code sync reports for it. These
 * are the only causes that leave one source out of the compiled store
 * while every other source compiles; every other sync failure stops the
 * whole sync.
 */
export type QuarantineCode =
  | "SOURCE_EXTRACTION_FAILED"
  | "INVENTORY_INGESTION_FAILED"
  | "PROOF_RECEIPT_HISTORY_REWRITTEN"
  | "PENDING_SOURCE_HASH_DRIFT"
  | "PENDING_SOURCE_MISSING";

/** What the sync cache records about one quarantined source. */
export type SourceQuarantineEntry = {
  code: QuarantineCode;
  /** The error sync reported for the source. */
  message: string;
  /** The command or edit that lifts the quarantine. */
  fix: string;
  /** SHA-256 of the bytes that failed; absent when the file is missing. */
  hash?: string;
  /** For a pending-source quarantine, the hash its receipt promises. */
  receiptHash?: string;
  /** Relationships left out because an endpoint lives in this source. */
  blockedRelationships: number;
};

/** One quarantined source as sync, status, doctor and check report it. */
export type SourceQuarantine = SourceQuarantineEntry & {
  /** Workspace-relative POSIX path of the source. */
  source: string;
};

/** How a pending-source file that drifted is quarantined. */
export function pendingDriftQuarantine(
  relative: string,
  expected: string,
  actual: string,
): SourceQuarantine {
  return {
    source: relative,
    code: "PENDING_SOURCE_HASH_DRIFT",
    message: `Pending source hash drift for ${relative}: Kibi wrote this untracked file and it was edited outside Kibi since (expected ${expected}, found ${actual}).`,
    fix: `Stage the file (git add ${relative}) so Git tracks the bytes Kibi compiles, or write the change through kb_upsert (CLI: kibi upsert); if nobody edited it, run 'kibi migrate' to fold the stale receipt. Then run kibi sync.`,
    hash: actual,
    receiptHash: expected,
    blockedRelationships: 0,
  };
}

/** How a pending-source file that is gone is quarantined. */
export function pendingMissingQuarantine(
  relative: string,
  expected: string,
): SourceQuarantine {
  return {
    source: relative,
    code: "PENDING_SOURCE_MISSING",
    message: `Pending source is missing: ${relative} was written by Kibi, is not tracked by Git and no longer exists.`,
    fix: `Restore ${relative} or rewrite its entity with kb_upsert; if the file was deleted on purpose, run 'kibi branch recover --apply' to rebuild the branch KB from the sources that remain. Then run kibi sync.`,
    receiptHash: expected,
    blockedRelationships: 0,
  };
}

/** One source proposition-complete ingestion refused. */
export type InventoryFailure = Readonly<{
  id: string;
  errors: string[];
  uninventoried: boolean;
  noun?: "requirement" | "ADR";
}>;

/** How a requirement whose proposition inventory failed is quarantined. */
export function inventoryQuarantine(
  source: string,
  errors: readonly string[],
  uninventoried: boolean,
  hash: string,
  noun: "requirement" | "ADR" = "requirement",
): SourceQuarantine {
  return {
    source,
    code: "INVENTORY_INGESTION_FAILED",
    message: `Proposition-complete ingestion failed: ${errors.join("; ")}.`,
    fix: uninventoried
      ? "Run 'kibi migrate': it derives the inventory from the requirement's prose the way kb_upsert does and lists any it cannot derive. Or run kb_model mode analyze (CLI: kibi model) and write the returned inventory with kb_upsert, or retire the requirement through a superseding one. Then run kibi sync."
      : `Run 'kibi migrate' to re-derive the drifted inventory with the semantic advisor (it lists any that need a manual fix), or run kb_model mode analyze with the ${noun}'s id and complete prose and write the inventory with kb_upsert. Then run kibi sync.`,
    hash,
    blockedRelationships: 0,
  };
}

/**
 * What `kibi sync --validate-only` says when requirements fail
 * proposition-complete ingestion: it validates and publishes nothing, so it
 * refuses instead of quarantining. Every failing requirement is listed.
 */
export function inventoryRefusalMessage(
  failures: ReadonlyMap<string, InventoryFailure>,
): string {
  const uninventoried = [...failures.values()].filter(
    ({ uninventoried: none }) => none,
  );
  return [
    `${failures.size} ${[...failures.values()].some(({ noun }) => noun === "ADR") ? "source(s)" : "requirement(s)"} failed proposition-complete ingestion:`,
    ...[...failures].map(
      ([key, { errors }]) =>
        `  ${key}: proposition-complete ingestion failed: ${errors.join("; ")}.`,
    ),
    ...(uninventoried.length > 0
      ? [
          `${[...failures]
            .filter(([, { uninventoried: none }]) => none)
            .map(([, { id }]) => id)
            .join(
              ", ",
            )} state(s) no inventory. Run 'kibi migrate': it derives each one from the requirement's prose the way kb_upsert does (a claim a grounding link names is modeled, every other assertive claim is recorded as missing) and lists any it cannot derive. Or run kb_model mode analyze (CLI: kibi model) with the requirement's id and its complete semantic_text and write the returned inventory contract with kb_upsert, or retire it through a superseding requirement.`,
        ]
      : []),
    ...(uninventoried.length < failures.size
      ? [
          "Run 'kibi migrate' to re-derive inventories that drifted with the semantic advisor (it lists any that need a manual fix), or run kb_model mode analyze with the requirement's id and complete prose and preserve its inventory contract.",
        ]
      : []),
  ].join("\n");
}

/** How a source sync could not extract is quarantined. */
export function extractionQuarantine(
  source: string,
  message: string,
  hash: string | undefined,
): SourceQuarantine {
  return {
    source,
    code: "SOURCE_EXTRACTION_FAILED",
    message,
    fix: sourceExtractionRemediation(source, message),
    ...(hash !== undefined ? { hash } : {}),
    blockedRelationships: 0,
  };
}

/** The telemetry category of a sync's quarantine: one cause, or `mixed`. */
export function quarantineCategory(
  quarantined: readonly Pick<SourceQuarantine, "code">[],
): string | undefined {
  const codes = new Set(quarantined.map(({ code }) => code));
  if (codes.size === 0) return undefined;
  if (codes.size > 1) return "mixed";
  return [...codes][0]?.toLowerCase();
}

/** The cache record of a list of quarantined sources, keyed by source. */
export function quarantineRecord(
  quarantined: readonly SourceQuarantine[],
): Record<string, SourceQuarantineEntry> {
  return Object.fromEntries(
    [...quarantined]
      .sort((left, right) => left.source.localeCompare(right.source))
      .map(({ source, ...entry }) => [source, entry]),
  );
}

/** The lines sync prints for its quarantined sources. */
export function formatQuarantine(
  quarantined: readonly SourceQuarantine[],
): string[] {
  if (quarantined.length === 0) return [];
  const lines = [
    `${quarantined.length} source(s) quarantined: left out of the compiled KB, every other source compiled. kibi check blocks until each is fixed.`,
  ];
  for (const item of quarantined) {
    lines.push(`  ${item.source} [${item.code}]`);
    lines.push(`    ${item.message}`);
    lines.push(`    Fix: ${item.fix}`);
    if (item.blockedRelationships > 0) {
      lines.push(
        `    Blocks ${item.blockedRelationships} relationship(s) until it compiles.`,
      );
    }
  }
  return lines;
}

/**
 * The relationships a quarantined source blocks: edges, among `edges`, with
 * an endpoint among the entity ids the source declares.
 */
export function countBlockedRelationships(
  ids: ReadonlySet<string>,
  edges: Iterable<{ type: string; from: string; to: string }>,
): number {
  const blocked = new Set<string>();
  for (const edge of edges) {
    if (ids.has(edge.from) || ids.has(edge.to)) {
      blocked.add(`${edge.type}\0${edge.from}\0${edge.to}`);
    }
  }
  return blocked.size;
}

function sha256(file: string): string | null {
  try {
    return createHash("sha256").update(readFileSync(file)).digest("hex");
  } catch {
    return null;
  }
}

/** Whether Git tracks `relative`; a workspace without Git tracks nothing. */
function trackedByGit(workspaceRoot: string, relative: string): boolean {
  const sources = authoredSourcesSync(workspaceRoot, [relative]);
  return sources.kind === "git" && sources.tracked.has(relative);
}

/**
 * Whether the quarantine a sync recorded for `source` still holds. A source
 * quarantined for its bytes holds while those bytes are on disk; a pending
 * source holds while Git still does not track the file and the file still
 * differs from (or is missing for) its receipt.
 */
export function quarantineHolds(
  workspaceRoot: string,
  source: string,
  entry: SourceQuarantineEntry,
): boolean {
  const absolute = path.resolve(workspaceRoot, source);
  if (entry.code === "PENDING_SOURCE_MISSING") {
    return !existsSync(absolute) && !trackedByGit(workspaceRoot, source);
  }
  if (entry.code === "PENDING_SOURCE_HASH_DRIFT") {
    const actual = sha256(absolute);
    return (
      actual !== null &&
      actual !== entry.receiptHash &&
      !trackedByGit(workspaceRoot, source)
    );
  }
  if (!existsSync(absolute)) return false;
  try {
    return hashFile(workspaceRoot, absolute) === entry.hash;
  } catch {
    return false;
  }
}

/**
 * Every source the last sync quarantined that is still quarantined, ordered
 * by path. A file edited, staged or removed since drops out; the next sync
 * judges it again.
 */
export function readSourceQuarantine(
  workspaceRoot: string,
  storePath: string,
  syncCache?: Pick<SyncCache, "quarantined"> | null,
): SourceQuarantine[] {
  const cache =
    syncCache === undefined
      ? (readSyncCacheRecord(storePath) as Pick<
          SyncCache,
          "quarantined"
        > | null)
      : syncCache;
  const recorded = cache?.quarantined;
  if (recorded === undefined || recorded === null) return [];
  return Object.entries(recorded)
    .filter(([source, entry]) => quarantineHolds(workspaceRoot, source, entry))
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([source, entry]) => ({ source, ...entry }));
}

/** Stale-reason code for a quarantined source that is not an extraction failure. */
export const SOURCE_QUARANTINED = "source_quarantined";

/**
 * One blocking stale reason per source the last sync quarantined for a cause
 * other than a failed extraction (which has its own reason code): its
 * entities are missing from the store, so the KB is not current.
 */
export function sourceQuarantineReasons(
  workspaceRoot: string,
  storePath: string,
  syncCache?: Pick<SyncCache, "quarantined"> | null,
): Record<string, unknown>[] {
  return readSourceQuarantine(workspaceRoot, storePath, syncCache)
    .filter(({ code }) => code !== "SOURCE_EXTRACTION_FAILED")
    .map((item) => ({
      code: SOURCE_QUARANTINED,
      path: item.source,
      entityIds: [],
      errorCode: item.code,
      detail: `${item.source} is quarantined (${item.code}), so the entities it declares are missing from the KB: ${item.message}`,
      remediation: item.fix,
      blocking: true,
    }));
}
