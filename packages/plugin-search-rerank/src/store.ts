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

/**
 * The model in the user's cache: where it lives, whether it is there, and the
 * verified download. A file is only ever renamed into place after its size and
 * digest match the pinned ones.
 */

import { createHash } from "node:crypto";
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  rmdirSync,
  statSync,
  utimesSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  MODEL_FILES,
  MODEL_REVISION,
  type ModelFile,
  modelFileUrl,
} from "./config.js";

type Env = Readonly<Record<string, string | undefined>>;

/** A download or scoring job that has held its lock this long has died. */
export const LOCK_STALE_MS = 30 * 60 * 1000;
/** A failed download, for example offline, is tried again after this long. */
export const FAILURE_RETRY_MS = 6 * 60 * 60 * 1000;

const FAILURE_FILE = "download-failed.json";
export const DOWNLOAD_LOCK = "download.lock";

/** `$XDG_CACHE_HOME/kibi`, else `~/.cache/kibi`. */
export function cacheDirectory(env: Env): string {
  const cache =
    env["XDG_CACHE_HOME"]?.trim() || path.join(os.homedir(), ".cache");
  return path.join(cache, "kibi");
}

/** `.../kibi/models/...` in the user's cache. */
export function modelDirectory(env: Env): string {
  return path.join(
    cacheDirectory(env),
    "models",
    `mxbai-rerank-xsmall-v1-${MODEL_REVISION.slice(0, 12)}`,
  );
}

export function isModelPresent(
  directory: string,
  files: readonly ModelFile[] = MODEL_FILES,
): boolean {
  return files.every((file) => {
    try {
      return statSync(path.join(directory, file.path)).size === file.size;
    } catch {
      // A missing file.
    }
    return false;
  });
}

/** Write the lock only when there is none. */
function claim(file: string): boolean {
  try {
    writeFileSync(file, String(process.pid), { flag: "wx", mode: 0o600 });
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") return false;
    throw error;
  }
}

/**
 * Replace a lock whose holder died. Removing and writing it again is two steps,
 * so only the process that made the `.break` directory, which is atomic, takes
 * them, and it looks at the lock again once it has it.
 */
export function breakStale(file: string, now: number): boolean {
  const breaker = `${file}.break`;
  try {
    mkdirSync(breaker, { mode: 0o700 });
  } catch {
    // Another process is breaking the lock, or died doing so: clear what it
    // left, and take the lock on a later try.
    if (!isLocked(breaker, now)) rmdirSync(breaker);
    return false;
  }
  try {
    if (isLocked(file, now)) return false;
    rmSync(file, { force: true });
    return claim(file);
  } finally {
    rmdirSync(breaker);
  }
}

/** Take a lock file; false when a live holder has it. */
export function acquireLock(file: string, now = Date.now()): boolean {
  try {
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    if (claim(file)) return true;
    return !isLocked(file, now) && breakStale(file, now);
  } catch {
    return false;
  }
}

/** Say that the lock's holder is alive, so a slow job is never taken for dead. */
export function refreshLock(file: string): void {
  try {
    const now = new Date();
    utimesSync(file, now, now);
  } catch {
    // The lock is gone; there is nothing to keep fresh.
  }
}

export function isLocked(file: string, now = Date.now()): boolean {
  try {
    return now - statSync(file).mtimeMs < LOCK_STALE_MS;
  } catch {
    return false;
  }
}

/** When anything at or under `file` was last written. */
function lastWritten(file: string): number {
  const stats = statSync(file);
  if (!stats.isDirectory()) return stats.mtimeMs;
  return Math.max(
    stats.mtimeMs,
    ...readdirSync(file).map((name) => lastWritten(path.join(file, name))),
  );
}

/**
 * Remove the `.part` files and directories under `directory` that a killed
 * process left: those nothing has written to for as long as a lock lives.
 */
function removeStaleParts(directory: string, now = Date.now()): void {
  try {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.name.endsWith(".part")) {
        if (now - lastWritten(file) >= LOCK_STALE_MS)
          rmSync(file, { recursive: true, force: true });
      } else if (
        // rationale: a call on a file fails to list it and does nothing.
        // Stryker disable next-line ConditionalExpression
        entry.isDirectory()
      )
        removeStaleParts(file, now);
    }
  } catch {
    // Nothing there, or it went while it was read; a later download looks again.
  }
}

/** The reason of a download that failed too recently to try again. */
export function recentFailure(
  directory: string,
  now = Date.now(),
): string | undefined {
  try {
    const failure = JSON.parse(
      readFileSync(path.join(directory, FAILURE_FILE), "utf8"),
    ) as { at: number; reason: string };
    return now - failure.at < FAILURE_RETRY_MS ? failure.reason : undefined;
  } catch {
    // No recorded failure.
  }
  return undefined;
}

export type Pinned = Readonly<{
  url: string;
  /** What an error names. */
  name: string;
  size: number;
  algorithm: "sha256" | "sha512";
  encoding: "hex" | "base64";
  digest: string;
}>;

/** Rename a body into place only when its size and digest are the pinned ones. */
export async function fetchVerified(
  target: string,
  pinned: Pinned,
  fetcher: typeof fetch,
  onProgress: () => void = () => {},
): Promise<void> {
  const partial = `${target}.${process.pid}.part`;
  mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const response = await fetcher(pinned.url);
  if (!response.ok || response.body === null)
    throw new Error(`${pinned.name}: HTTP ${response.status}`);
  const hash = createHash(pinned.algorithm);
  let size = 0;
  try {
    // rationale: a descriptor left open cannot be seen from a test on every
    // platform; the digest and size tests cover what the block writes.
    // Stryker disable BlockStatement,CallExpression
    const handle = openSync(partial, "w", 0o600);
    try {
      for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
        size += chunk.length;
        // Stop a body that runs past the pinned size before it fills the disk.
        if (size > pinned.size) break;
        hash.update(chunk);
        writeSync(handle, chunk);
        onProgress();
      }
    } finally {
      closeSync(handle);
    }
    // Stryker restore BlockStatement,CallExpression
    if (size !== pinned.size || hash.digest(pinned.encoding) !== pinned.digest)
      throw new Error(
        `${pinned.name}: the download does not match the pinned digest`,
      );
    renameSync(partial, target);
  } finally {
    // Gone already after the rename; anything else leaves nothing behind.
    rmSync(partial, { force: true });
  }
}

/**
 * Fetch what is missing: first whatever `prepare` installs, then the model
 * files. A failure is recorded so that searches do not start another download
 * at once.
 */
export async function downloadModel(
  directory: string,
  options: Readonly<{
    fetch?: typeof fetch;
    files?: readonly ModelFile[];
    /** Other directories whose abandoned `.part` entries are removed too. */
    leftovers?: readonly string[];
    prepare?: (fetcher: typeof fetch, onProgress: () => void) => Promise<void>;
  }> = {},
): Promise<boolean> {
  const lock = path.join(directory, DOWNLOAD_LOCK);
  if (!acquireLock(lock)) return false;
  try {
    const fetcher = options.fetch ?? fetch;
    const alive = () => refreshLock(lock);
    // rationale: a made-up directory is missing, and cleaning one does nothing.
    // Stryker disable next-line ArrayDeclaration
    const leftovers = options.leftovers ?? [];
    for (const folder of [directory, ...leftovers]) removeStaleParts(folder);
    await options.prepare?.(fetcher, alive);
    for (const file of options.files ?? MODEL_FILES)
      if (!isModelPresent(directory, [file]))
        await fetchVerified(
          path.join(directory, file.path),
          {
            url: modelFileUrl(file),
            name: file.path,
            size: file.size,
            algorithm: "sha256",
            encoding: "hex",
            digest: file.sha256,
          },
          fetcher,
          alive,
        );
    rmSync(path.join(directory, FAILURE_FILE), { force: true });
    return true;
  } catch (error) {
    writeFileSync(
      path.join(directory, FAILURE_FILE),
      JSON.stringify({ at: Date.now(), reason: String(error) }),
      { mode: 0o600 },
    );
    return false;
  } finally {
    // rationale: this process holds the lock, so force changes nothing.
    // Stryker disable next-line BooleanLiteral,ObjectLiteral
    rmSync(lock, { force: true });
  }
}
