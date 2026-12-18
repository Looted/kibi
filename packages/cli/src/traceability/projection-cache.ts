import { createHash } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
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

/** The files of a cache in `cacheDir`. */
export function projectionCachePaths(cacheDir: string): {
  manifest: string;
  snapshot: string;
} {
  return {
    manifest: path.join(cacheDir, PROJECTION_CACHE_MANIFEST_FILE),
    snapshot: path.join(cacheDir, PROJECTION_CACHE_SNAPSHOT_FILE),
  };
}

/** Where a snapshot is written before it replaces the cache's. */
export function projectionSnapshotTemporary(cacheDir: string): string {
  return `${projectionCachePaths(cacheDir).snapshot}.${process.pid}.tmp`;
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
 * The cache in `cacheDir` when it was written for `key` and its snapshot is
 * the one its manifest names, else undefined: a missing, truncated, torn or
 * foreign file is no cache. The snapshot's digest is what ties the two files
 * together, since two runs may replace them at once; the bytes are returned
 * so the snapshot that is loaded is the one that was checked.
 */
export function readProjectionCache(
  cacheDir: string,
  key: string,
): ProjectionCache | undefined {
  const paths = projectionCachePaths(cacheDir);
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
 * Replace the cache in `cacheDir` with the snapshot at `temporary` and the
 * entities it holds. Both files are renamed into place, the manifest last.
 * A failed write only costs the next run its cache.
 */
export function writeProjectionCache(
  cacheDir: string,
  key: string,
  temporary: string,
  triples: number,
  entities: ReadonlyMap<string, ProjectedEntity>,
): void {
  const paths = projectionCachePaths(cacheDir);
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

/**
 * The per-user directory of the projection cache of the branch store at
 * `storePath`: `$XDG_CACHE_HOME/kibi/projection/<id>`, else
 * `~/.cache/kibi/projection/<id>`, where `<id>` is a digest of the store's
 * real path, so every workspace and branch has its own. It is outside the
 * branch store, which the staged gate must leave as it found it. Undefined
 * when the store does not exist.
 */
export function projectionCacheLocation(
  storePath: string,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  let real: string;
  try {
    real = realpathSync(storePath);
  } catch {
    return undefined;
  }
  const xdg = env.XDG_CACHE_HOME?.trim();
  const root = xdg
    ? path.join(xdg, "kibi", "projection")
    : path.join(os.homedir(), ".cache", "kibi", "projection");
  return path.join(root, sha256(Buffer.from(real)).slice(0, 32));
}

function isPrivateDirectory(directory: string): boolean {
  const stats = lstatSync(directory);
  // rationale: Windows has no process.getuid; the call throws there and the
  // caller goes without a cache.
  // biome-ignore lint/style/noNonNullAssertion: getuid exists off Windows
  const owner = process.getuid!();
  return (
    stats.isDirectory() &&
    !stats.isSymbolicLink() &&
    stats.uid === owner &&
    (stats.mode & 0o077) === 0
  );
}

/**
 * Create `directory` (and the cache directories above it) private to this
 * user, and say whether it is one: a symbolic link, another owner's
 * directory, or one others can read or write is no place for a cache.
 */
export function ensurePrivateCacheDirectory(directory: string): boolean {
  const parent = path.dirname(directory);
  try {
    mkdirSync(path.dirname(parent), { recursive: true, mode: 0o700 });
    for (const level of [parent, directory]) {
      try {
        mkdirSync(level, { mode: 0o700 });
      } catch (error) {
        // A level that exists is checked below.
        if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      }
    }
    return isPrivateDirectory(parent) && isPrivateDirectory(directory);
  } catch {
    return false;
  }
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
