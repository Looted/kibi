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
 * SHA-256 match the pinned ones.
 */

import { createHash } from "node:crypto";
import {
  closeSync,
  mkdirSync,
  openSync,
  readFileSync,
  renameSync,
  rmSync,
  statSync,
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

/** `$XDG_CACHE_HOME/kibi/models/...`, else `~/.cache/kibi/models/...`. */
export function modelDirectory(env: Env): string {
  const cache =
    env["XDG_CACHE_HOME"]?.trim() || path.join(os.homedir(), ".cache");
  return path.join(
    cache,
    "kibi",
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

/** Take a lock file; false when a live holder has it. */
export function acquireLock(file: string, now = Date.now()): boolean {
  try {
    mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
    if (isLocked(file, now)) return false;
    rmSync(file, { force: true });
    // rationale: "wx" only matters when another process takes the lock between the two calls.
    // Stryker disable next-line StringLiteral
    writeFileSync(file, String(process.pid), { flag: "wx", mode: 0o600 });
    return true;
  } catch {
    return false;
  }
}

export function isLocked(file: string, now = Date.now()): boolean {
  try {
    return now - statSync(file).mtimeMs < LOCK_STALE_MS;
  } catch {
    return false;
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

async function downloadFile(
  directory: string,
  file: ModelFile,
  fetcher: typeof fetch,
): Promise<void> {
  const target = path.join(directory, file.path);
  const partial = `${target}.${process.pid}.part`;
  mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
  const response = await fetcher(modelFileUrl(file));
  if (!response.ok || response.body === null)
    throw new Error(`${file.path}: HTTP ${response.status}`);
  const hash = createHash("sha256");
  let size = 0;
  // rationale: a descriptor left open cannot be seen from a test on every
  // platform; the digest and size tests cover what the block writes.
  // Stryker disable BlockStatement,CallExpression
  const handle = openSync(partial, "w", 0o600);
  try {
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.length;
      // Stop a body that runs past the pinned size before it fills the disk.
      if (size > file.size) break;
      hash.update(chunk);
      writeSync(handle, chunk);
    }
  } finally {
    closeSync(handle);
  }
  // Stryker restore BlockStatement,CallExpression
  if (size !== file.size || hash.digest("hex") !== file.sha256) {
    // rationale: the partial file was just written, so force changes nothing.
    // Stryker disable next-line BooleanLiteral,ObjectLiteral
    rmSync(partial, { force: true });
    throw new Error(
      `${file.path}: the download does not match the pinned digest`,
    );
  }
  renameSync(partial, target);
}

/**
 * Fetch the missing model files. A failure is recorded so that searches do
 * not start another download at once.
 */
export async function downloadModel(
  directory: string,
  options: Readonly<{
    fetch?: typeof fetch;
    files?: readonly ModelFile[];
  }> = {},
): Promise<boolean> {
  const lock = path.join(directory, DOWNLOAD_LOCK);
  if (!acquireLock(lock)) return false;
  try {
    for (const file of options.files ?? MODEL_FILES)
      if (!isModelPresent(directory, [file]))
        await downloadFile(directory, file, options.fetch ?? fetch);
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
