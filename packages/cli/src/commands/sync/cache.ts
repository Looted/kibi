/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { parseYaml as parseYAML } from "../../utils/yaml-frontmatter.js";
import entitySchema from "../../schemas/entity.schema.json" with {
  type: "json",
};

import type { SourceQuarantineEntry } from "./quarantine.js";

interface SyncCacheDeps {
  createHash: typeof createHash;
  existsSync: typeof existsSync;
  mkdirSync: typeof mkdirSync;
  readFileSync: typeof readFileSync;
  writeFileSync: typeof writeFileSync;
}

function resolveDeps(overrides?: Partial<SyncCacheDeps>): SyncCacheDeps {
  return {
    createHash,
    existsSync,
    mkdirSync,
    readFileSync,
    writeFileSync,
    ...overrides,
  };
}

export type SyncCache = {
  version: number;
  hashes: Record<string, string>;
  /** Content hashes for relationship shards; optional for v1 caches. */
  relationshipHashes?: Record<string, string>;
  /** Raw YAML byte hashes for symbol manifests, excluding coordinates/code. */
  manifestBytesHashes?: Record<string, string>;
  /** Normalized entity payload hashes, keyed by canonical entity ID. */
  entityHashes?: Record<string, string>;
  /** Entity IDs last compiled from each normalized source path. */
  sourceEntityIds?: Record<string, string[]>;
  /** Normalized relationship keys last compiled from each shard. */
  shardRelationships?: Record<string, string[]>;
  seenAt: Record<string, string>;
  semanticHashes: Record<string, string>;
  semanticContracts: Record<string, boolean>;
  /** Compiler contract that produced the cached compilation; see below. */
  compilerFingerprint?: string;
  /**
   * Authored sources the last sync could not extract, keyed like `hashes`:
   * their entities are missing from the store, so kb_status reports them.
   */
  extractionFailures?: Record<string, SourceExtractionFailure>;
  /**
   * Every authored source the last sync quarantined, keyed like `hashes`:
   * left out of the compiled store (a source that compiled before keeps its
   * last compiled entities), reported by kibi check as `source-quarantined`.
   */
  quarantined?: Record<string, SourceQuarantineEntry>;
};

/** One authored source the last sync could not extract. */
export type SourceExtractionFailure = {
  /** SHA-256 of the bytes that failed. */
  hash: string;
  /** The extraction error sync reported. */
  message: string;
  /**
   * The source failed in the store's first compilation (or in every sync
   * since), so it is legacy content that missed the semantic baseline, not
   * new authoring.
   */
  baseline?: boolean;
  /**
   * The semantic source hash and contract flag of the source's last
   * successful compilation, carried while it fails.
   */
  semanticHash?: string;
  semanticContract?: boolean;
};

/**
 * Whether a requirement source the last sync could not extract is still
 * accepted without a complete proposition inventory once it compiles with
 * prose hashing to `sourceHash`. Legacy content that missed the store's first
 * compilation keeps the baseline; a source that compiled before keeps it only
 * while its prose is the prose it last compiled with. kibi sync and kb_upsert
 * on the uncompiled file both apply this rule, so a write one accepts the
 * other never refuses.
 */
export function failedSourceKeepsSemanticBaseline(
  failure: SourceExtractionFailure,
  sourceHash: string,
): boolean {
  if (failure.semanticContract === true) return false;
  return failure.semanticHash === undefined
    ? failure.baseline === true
    : failure.semanticHash === sourceHash;
}

/** What `kibi sync` knows about a requirement source when it judges it. */
export type SemanticBoundaryFacts = Readonly<{
  /** The requirement states an inventory contract of its own. */
  advertisedContract: boolean;
  /** The sync cache holds the source (an earlier sync compiled it). */
  cached: boolean;
  /** The source joined the store's first-compilation semantic baseline. */
  inBaseline: boolean;
  /** What the last sync recorded when it could not extract the source. */
  previousFailure: SourceExtractionFailure | undefined;
  /** Whether the last successful compilation stated a contract. */
  previousContract: boolean | undefined;
  /** The semantic source hash the last successful compilation accepted. */
  previousSemanticHash: string | undefined;
  /** The semantic source hash of the prose now. */
  sourceHash: string;
}>;

/**
 * Whether `kibi sync` refuses a requirement source that lacks a complete
 * proposition inventory. Stored requirements that were accepted before keep
 * that treatment while their prose is unchanged; a source the store has not
 * compiled, outside the first compilation's baseline, is new authoring and
 * needs the inventory. `kibi migrate` asks the same question to derive the
 * inventories sync demands, and also those of requirements HEAD lacks.
 */
export function semanticBoundaryEnforced(
  facts: SemanticBoundaryFacts,
): boolean {
  if (facts.advertisedContract) return true;
  // A source the last sync could not extract is judged by what it last
  // compiled with, by the rule kb_upsert applies to that file.
  if (facts.previousFailure !== undefined)
    return !failedSourceKeepsSemanticBaseline(
      facts.previousFailure,
      facts.sourceHash,
    );
  return (
    (!facts.cached && !facts.inBaseline) ||
    facts.previousContract === true ||
    (facts.previousSemanticHash !== undefined &&
      facts.previousSemanticHash !== facts.sourceHash)
  );
}

function readExtractionFailures(
  cachePath: string,
  resolved: SyncCacheDeps,
): Record<string, SourceExtractionFailure> {
  // A missing or unreadable cache records no failures.
  try {
    const parsed = JSON.parse(resolved.readFileSync(cachePath, "utf8")) as {
      extractionFailures?: unknown;
    };
    if (
      parsed.extractionFailures === null ||
      typeof parsed.extractionFailures !== "object"
    )
      return {};
    return parsed.extractionFailures as Record<string, SourceExtractionFailure>;
  } catch {
    return {};
  }
}

/**
 * What the last sync recorded about an authored source it could not extract,
 * the record the next sync judges the source by; undefined when it compiled.
 */
export function sourceExtractionFailure(
  workspaceRoot: string,
  storePath: string,
  file: string,
  deps?: Partial<SyncCacheDeps>,
): SourceExtractionFailure | undefined {
  return readExtractionFailures(
    path.join(storePath, "sync-cache.json"),
    resolveDeps(deps),
  )[toCacheKey(workspaceRoot, path.resolve(workspaceRoot, file))];
}

/**
 * v2: cache identities are workspace-root relative instead of process-cwd
 * relative, and symbol manifests are fingerprinted together with their
 * generated coordinate artifact so artifact-only changes are never mistaken
 * for no-ops.
 */
export const SYNC_CACHE_VERSION = 2;
export const SYNC_CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * Identity of the entity property contract this CLI compiles against. Sync
 * skips unchanged sources by content hash, so a store compiled by a CLI with a
 * different contract (an older build that drops properties it does not know)
 * would otherwise keep that lossy compilation forever. A cache stamped with a
 * different fingerprint is discarded, which re-imports every source once.
 */
export const SYNC_COMPILER_FINGERPRINT = createHash("sha256")
  .update(JSON.stringify(entitySchema))
  .digest("hex");

/**
 * Stale reason for a branch store whose last compilation used a different
 * compiler contract than the running CLI. Status reports it so a lossy store is
 * visible before the next sync repairs it.
 */
export function compilerFingerprintReason(
  storePath: string,
  deps?: Partial<SyncCacheDeps>,
  syncCache?: Record<string, unknown> | null,
): Record<string, unknown> | null {
  const resolved = resolveDeps(deps);
  const cachePath = path.join(storePath, "sync-cache.json");
  // A missing or unreadable cache has no compilation to judge.
  let recorded: unknown;
  if (syncCache === null) {
    return null;
  }
  if (syncCache !== undefined) {
    recorded = syncCache.compilerFingerprint;
  } else {
    try {
      recorded = (
        JSON.parse(resolved.readFileSync(cachePath, "utf8")) as {
          compilerFingerprint?: unknown;
        }
      ).compilerFingerprint;
    } catch {
      return null;
    }
  }
  if (recorded === SYNC_COMPILER_FINGERPRINT) return null;
  return {
    code: "compiler_changed",
    path: cachePath,
    entityIds: [],
    detail:
      typeof recorded === "string"
        ? "The branch KB was compiled by a Kibi CLI with a different entity property contract, so unchanged sources may lack properties this CLI keeps. The next kibi sync re-imports every source."
        : "The branch KB was compiled by a Kibi CLI that did not record its entity property contract, so unchanged sources may lack properties this CLI keeps. The next kibi sync re-imports every source.",
    remediation: { command_argv: ["kibi", "sync"], applyRequired: false },
  };
}

/** Stale-reason code for an authored source the last sync could not extract. */
export const SOURCE_EXTRACTION_FAILED = "source_extraction_failed";

/**
 * One blocking reason per authored source the last sync could not extract
 * and that still has the bytes that failed: its entities are missing from the
 * store, so the KB is not current even when every compiled file is. A file
 * edited since then is reported by the changed-source reasons instead, and a
 * deleted one by nothing.
 */
export function sourceExtractionFailureReasons(
  workspaceRoot: string,
  storePath: string,
  deps?: Partial<SyncCacheDeps>,
  syncCache?: Record<string, unknown> | null,
): Record<string, unknown>[] {
  const failures: Record<string, SourceExtractionFailure> =
    syncCache === null
      ? {}
      : syncCache !== undefined
        ? syncCache.extractionFailures !== null &&
          typeof syncCache.extractionFailures === "object"
          ? (syncCache.extractionFailures as Record<
              string,
              SourceExtractionFailure
            >)
          : {}
        : readExtractionFailures(
            path.join(storePath, "sync-cache.json"),
            resolveDeps(deps),
          );
  const reasons: Record<string, unknown>[] = [];
  for (const [key, failure] of Object.entries(failures).sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    const absolute = path.resolve(workspaceRoot, key);
    let current: string;
    try {
      current = hashFile(workspaceRoot, absolute, deps);
    } catch {
      continue;
    }
    if (current !== failure?.hash) continue;
    const message = String(failure.message);
    reasons.push({
      code: SOURCE_EXTRACTION_FAILED,
      path: key,
      entityIds: [],
      detail: `${key} cannot be compiled, so the entities it declares are missing from the KB: ${message}`,
      remediation: sourceExtractionRemediation(key, message),
      blocking: true,
    });
  }
  return reasons;
}

/** How to make an authored source that sync cannot extract compile. */
export function sourceExtractionRemediation(
  file: string,
  message: string,
): string {
  if (/\/status\b/.test(message))
    return `Run 'kibi migrate --yes' to map a legacy requirement status (implemented, done and completed become closed with the tag implemented), or set status in ${file} to a status Kibi knows (open, in_progress, closed or retired for a requirement); then run kibi sync.`;
  // YAML that does not parse fails an upsert the same way, so only the file
  // itself can be fixed; a field error is one an upsert can replace.
  if (/\(\d+:\d+\)/.test(message))
    return `Fix the front matter of ${file} at the line named in the error by editing the file: kb_upsert and kibi upsert read the same front matter and fail on it too. Then run kibi sync.`;
  return `Fix the front matter of ${file} named in the error (edit the file, or rewrite the entity with kb_upsert so the write replaces the failing field), then run kibi sync.`;
}

export function toCacheKey(workspaceRoot: string, filePath: string): string {
  const root = path.resolve(workspaceRoot);
  return path
    .relative(root, path.resolve(root, filePath))
    .split(path.sep)
    .join("/");
}

export function hashFile(
  workspaceRoot: string,
  filePath: string,
  deps?: Partial<SyncCacheDeps>,
): string {
  const resolved = resolveDeps(deps);
  const content = resolved.readFileSync(filePath);
  return resolved.createHash("sha256").update(content).digest("hex");
}

/** Deterministically hash a JSON-compatible compiler payload. */
export function hashNormalized(value: unknown): string {
  const normalize = (input: unknown): unknown => {
    if (Array.isArray(input)) return input.map(normalize);
    if (input !== null && typeof input === "object") {
      return Object.fromEntries(
        Object.entries(input as Record<string, unknown>)
          .sort(([left], [right]) => left.localeCompare(right))
          .map(([key, child]) => [key, normalize(child)]),
      );
    }
    return input;
  };
  return createHash("sha256")
    .update(JSON.stringify(normalize(value)))
    .digest("hex");
}

/**
 * Composite fingerprint for a symbol manifest and its generated coordinate
 * artifact. The artifact is a compiler dependency of the manifest, so its
 * existence, emptiness, content, and deletion must all change the effective
 * source hash even though the authored YAML bytes stay identical.
 */
export function hashManifestWithCoordinates(
  workspaceRoot: string,
  manifestPath: string,
  coordinatesPath: string | null,
  deps?: Partial<SyncCacheDeps>,
): string {
  const resolved = resolveDeps(deps);
  const manifestContent = resolved.readFileSync(manifestPath);
  const manifestHash = resolved
    .createHash("sha256")
    .update(manifestContent)
    .digest("hex");
  let artifactState = "missing";
  let artifactHash = "";
  if (coordinatesPath !== null && resolved.existsSync(coordinatesPath)) {
    const content = resolved.readFileSync(coordinatesPath);
    artifactState = content.length > 0 ? "present" : "empty";
    artifactHash = resolved.createHash("sha256").update(content).digest("hex");
  }
  const referencedSources: Array<{
    path: string;
    state: "missing" | "outside-workspace" | "unreadable" | "present";
    sha256?: string;
  }> = [];
  let parsed = null as { symbols?: unknown } | null;
  try {
    parsed = parseYAML(manifestContent.toString()) as typeof parsed;
  } catch {
    // Extraction owns the user-facing YAML diagnostic. Fingerprinting must
    // still complete so malformed manifests cannot look cache-current.
  }
  const sourcePaths = new Set<string>();
  // Scalars and lists have no symbols field, and their entries no source.
  const symbols = parsed?.symbols;
  if (Array.isArray(symbols)) {
    for (const value of symbols) {
      const symbol = value as { sourceFile?: unknown; source?: unknown } | null;
      const sourceFile =
        typeof symbol?.sourceFile === "string"
          ? symbol.sourceFile
          : typeof symbol?.source === "string"
            ? symbol.source
            : "";
      if (sourceFile) sourcePaths.add(sourceFile);
    }
  }
  const root = path.resolve(workspaceRoot);
  for (const sourceFile of [...sourcePaths].sort()) {
    const absolute = path.resolve(root, sourceFile);
    const relative = path.relative(root, absolute);
    if (relative === ".." || relative.startsWith(`..${path.sep}`)) {
      referencedSources.push({
        path: sourceFile,
        state: "outside-workspace",
      });
    } else {
      try {
        referencedSources.push(
          resolved.existsSync(absolute)
            ? {
                path: sourceFile,
                state: "present",
                sha256: resolved
                  .createHash("sha256")
                  .update(resolved.readFileSync(absolute))
                  .digest("hex"),
              }
            : { path: sourceFile, state: "missing" },
        );
      } catch {
        referencedSources.push({ path: sourceFile, state: "unreadable" });
      }
    }
  }
  return resolved
    .createHash("sha256")
    .update(
      JSON.stringify({
        manifest: manifestHash,
        coordinates: { state: artifactState, sha256: artifactHash },
        referencedSources,
      }),
    )
    .digest("hex");
}

function emptySyncCache(): SyncCache {
  return {
    version: SYNC_CACHE_VERSION,
    hashes: {},
    seenAt: {},
    semanticHashes: {},
    semanticContracts: {},
  };
}

const OPTIONAL_CACHE_FIELDS = [
  "relationshipHashes",
  "manifestBytesHashes",
  "entityHashes",
  "sourceEntityIds",
  "shardRelationships",
  "compilerFingerprint",
  "extractionFailures",
  "quarantined",
] as const;

export function readSyncCache(
  cachePath: string,
  deps?: Partial<SyncCacheDeps>,
  options: {
    /** Discard a cache produced under a different compiler contract. */
    readonly compilerFingerprint?: string;
  } = {},
): SyncCache {
  const resolved = resolveDeps(deps);
  if (!resolved.existsSync(cachePath)) return emptySyncCache();

  try {
    const parsed = JSON.parse(
      resolved.readFileSync(cachePath, "utf8"),
    ) as Partial<SyncCache>;
    if (
      parsed.version !== SYNC_CACHE_VERSION ||
      (options.compilerFingerprint !== undefined &&
        parsed.compilerFingerprint !== options.compilerFingerprint)
    ) {
      return emptySyncCache();
    }

    const cache: SyncCache = {
      version: SYNC_CACHE_VERSION,
      hashes: parsed.hashes ?? {},
      seenAt: parsed.seenAt ?? {},
      semanticHashes: parsed.semanticHashes ?? {},
      semanticContracts: parsed.semanticContracts ?? {},
    };
    for (const field of OPTIONAL_CACHE_FIELDS) {
      if (parsed[field] !== undefined)
        (cache as Record<string, unknown>)[field] = parsed[field];
    }
    return cache;
  } catch {
    return emptySyncCache();
  }
}

export function writeSyncCache(
  cachePath: string,
  cache: SyncCache,
  deps?: Partial<SyncCacheDeps>,
): void {
  const resolved = resolveDeps(deps);
  const cacheDir = path.dirname(cachePath);
  if (!resolved.existsSync(cacheDir)) {
    resolved.mkdirSync(cacheDir, { recursive: true });
  }

  resolved.writeFileSync(
    cachePath,
    `${JSON.stringify(cache, null, 2)}
`,
    "utf8",
  );
}
