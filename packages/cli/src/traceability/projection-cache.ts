import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import {
  coreSourcesDirectory,
  kibiPackageVersions,
  prologSourcesDigest,
} from "../package-versions.js";
import { resolveSwipl, swiplIdentity } from "../prolog/swipl-resolver.js";

/**
 * The projected base of the staged gate's scratch store, kept in the branch
 * store between runs. Projecting the non-symbol entities of Kibi's own
 * repository took about seven of the eleven seconds of a changed-files check,
 * and nearly all of it is the same on the next run. The cache is a snapshot
 * of the scratch store's RDF graph plus a manifest naming, for every
 * projected entity, a hash of exactly the goals that projected it. A run
 * loads the snapshot and projects only the entities whose hash differs.
 */
export const PROJECTION_CACHE_MANIFEST_FILE = "projection-cache.json";
export const PROJECTION_CACHE_SNAPSHOT_FILE = "projection-cache.snapshot";

/**
 * Bump it with any change to how entities are projected that the entity
 * hashes do not show: the cache of an older projection is then never loaded.
 */
export const PROJECTION_CACHE_VERSION = 1;

/** A delta past this share of the projected entities is a full projection. */
export const PROJECTION_DELTA_LIMIT = 0.25;

export type ProjectedEntity = {
  /** Hash of the entity's assertion goal and its relationship goals. */
  readonly hash: string;
  /** Entities its relationships point at, sorted. */
  readonly targets: readonly string[];
};

export type ProjectionManifest = {
  readonly version: number;
  readonly key: string;
  readonly snapshot: {
    readonly sha256: string;
    readonly triples: number;
  };
  readonly entities: Readonly<Record<string, ProjectedEntity>>;
};

/** What decides, besides the entities, what a projection holds. */
export type ProjectionKeyInputs = {
  readonly cacheVersion: number;
  readonly packageVersions: string;
  readonly coreSources: string | undefined;
  readonly coreSchemas: string | undefined;
  readonly swipl: string;
};

export function projectionCacheKey(inputs: ProjectionKeyInputs): string {
  return createHash("sha256").update(JSON.stringify(inputs)).digest("hex");
}

let currentKey: string | null | undefined;

/**
 * The key of this process's Prolog core, SWI-Prolog and Kibi build, or null
 * when the runtime cannot be identified (nothing is then cached). It is
 * read once per process.
 */
export function currentProjectionCacheKey(): string | null {
  if (currentKey !== undefined) return currentKey;
  try {
    const sources = coreSourcesDirectory();
    currentKey = projectionCacheKey({
      cacheVersion: PROJECTION_CACHE_VERSION,
      packageVersions: kibiPackageVersions(),
      coreSources: prologSourcesDigest(sources),
      // kb.pl loads the schema modules from the directory beside src/.
      coreSchemas: prologSourcesDigest(path.join(sources, "..", "schema")),
      swipl: swiplIdentity(resolveSwipl()),
    });
  } catch {
    currentKey = null;
  }
  return currentKey;
}

/** Forget the key read for this process; tests change its inputs. */
export function resetProjectionCacheKeyForTests(): void {
  currentKey = undefined;
}

/** The files of a cache in `storeDir`. */
export function projectionCachePaths(storeDir: string): {
  manifest: string;
  snapshot: string;
} {
  return {
    manifest: path.join(storeDir, PROJECTION_CACHE_MANIFEST_FILE),
    snapshot: path.join(storeDir, PROJECTION_CACHE_SNAPSHOT_FILE),
  };
}

/** Where a snapshot is written before it replaces the cache's. */
export function projectionSnapshotTemporary(storeDir: string): string {
  return `${projectionCachePaths(storeDir).snapshot}.${process.pid}.tmp`;
}

function sha256(bytes: Uint8Array): string {
  return createHash("sha256").update(bytes).digest("hex");
}

function isEntityRecord(value: unknown): value is ProjectedEntity {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.hash === "string" &&
    Array.isArray(record.targets) &&
    record.targets.every((target) => typeof target === "string")
  );
}

function isManifest(value: unknown): value is ProjectionManifest {
  if (typeof value !== "object" || value === null) return false;
  const manifest = value as Record<string, unknown>;
  const snapshot = manifest.snapshot as Record<string, unknown> | null;
  const entities = manifest.entities;
  return (
    manifest.version === PROJECTION_CACHE_VERSION &&
    typeof manifest.key === "string" &&
    typeof snapshot === "object" &&
    snapshot !== null &&
    typeof snapshot.sha256 === "string" &&
    typeof snapshot.triples === "number" &&
    typeof entities === "object" &&
    entities !== null &&
    Object.values(entities).every(isEntityRecord)
  );
}

export type ProjectionCache = {
  readonly manifest: ProjectionManifest;
  /** The snapshot's bytes, exactly as its digest was checked. */
  readonly snapshot: Uint8Array;
};

/**
 * The cache in `storeDir` when it was written for `key` and its snapshot is
 * the one its manifest names, else undefined: a missing, truncated, torn or
 * foreign file is no cache. The snapshot's digest is what ties the two files
 * together, since two runs may replace them at once; the bytes are returned
 * so the snapshot that is loaded is the one that was checked.
 */
export function readProjectionCache(
  storeDir: string,
  key: string,
): ProjectionCache | undefined {
  const paths = projectionCachePaths(storeDir);
  try {
    const parsed: unknown = JSON.parse(readFileSync(paths.manifest, "utf8"));
    if (!isManifest(parsed) || parsed.key !== key) return undefined;
    const snapshot = readFileSync(paths.snapshot);
    if (sha256(snapshot) !== parsed.snapshot.sha256) return undefined;
    return { manifest: parsed, snapshot };
  } catch {
    // A missing or unreadable file (or JSON null) is no cache.
    return undefined;
  }
}

/** Remove a leftover file; a cache that cannot be tidied is still a cache. */
export function discardProjectionFile(file: string): void {
  try {
    rmSync(file, { force: true, recursive: true });
  } catch {
    // Nothing reads a leftover temporary file.
  }
}

/**
 * Replace the cache in `storeDir` with the snapshot at `temporary` and the
 * entities it holds. Both files are renamed into place, the manifest last.
 * A failed write only costs the next run its cache.
 */
export function writeProjectionCache(
  storeDir: string,
  key: string,
  temporary: string,
  triples: number,
  entities: ReadonlyMap<string, ProjectedEntity>,
): void {
  const paths = projectionCachePaths(storeDir);
  const manifestTemporary = `${paths.manifest}.${process.pid}.tmp`;
  try {
    const digest = sha256(readFileSync(temporary));
    renameSync(temporary, paths.snapshot);
    writeFileSync(
      manifestTemporary,
      JSON.stringify({
        version: PROJECTION_CACHE_VERSION,
        key,
        snapshot: { sha256: digest, triples },
        entities: Object.fromEntries(entities),
      } satisfies ProjectionManifest),
    );
    renameSync(manifestTemporary, paths.manifest);
  } catch {
    discardProjectionFile(temporary);
    discardProjectionFile(manifestTemporary);
  }
}

/** True when `storeDir` can hold a cache. */
export function projectionCacheDirectoryExists(
  storeDir: string | undefined,
): storeDir is string {
  return storeDir !== undefined && existsSync(storeDir);
}

export type ProjectionDelta = {
  /** Entities the cache holds that the projection no longer has. */
  readonly removed: readonly string[];
  /** Entities to project again: changed, new, or pointing at a changed one. */
  readonly reproject: ReadonlySet<string>;
};

/**
 * What differs between the cached projection and `next`, or undefined when
 * so much does that projecting everything is cheaper. An entity pointing at
 * a changed or removed one is projected again with it: its relationship to
 * the changed entity is checked against the entity as it now is.
 */
export function projectionDelta(
  cached: ReadonlyMap<string, ProjectedEntity>,
  next: ReadonlyMap<string, ProjectedEntity>,
): ProjectionDelta | undefined {
  const removed: string[] = [];
  for (const id of cached.keys()) if (!next.has(id)) removed.push(id);
  const reproject = new Set<string>();
  const gone = new Set(removed);
  for (const [id, entity] of next) {
    if (cached.get(id)?.hash !== entity.hash) {
      reproject.add(id);
      gone.add(id);
    }
  }
  for (const [id, entity] of next) {
    if (reproject.has(id)) continue;
    if (entity.targets.some((target) => gone.has(target))) reproject.add(id);
  }
  if (removed.length + reproject.size > next.size * PROJECTION_DELTA_LIMIT)
    return undefined;
  return { removed, reproject };
}
