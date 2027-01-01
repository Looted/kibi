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
 * The ONNX runtime in the user's cache. Both tarballs are verified before any
 * entry is read; only the entries this platform needs are written, nothing of
 * the packages is run, and the finished tree is renamed into place.
 */

import { randomUUID } from "node:crypto";
import {
  closeSync,
  createReadStream,
  existsSync,
  mkdirSync,
  openSync,
  renameSync,
  rmSync,
  statSync,
  writeSync,
} from "node:fs";
import path from "node:path";
import { createGunzip } from "node:zlib";

import {
  RUNTIME_BINARIES,
  RUNTIME_PACKAGES,
  RUNTIME_VERSION,
  type RuntimePackage,
  binaryPath,
  runtimeTarballUrl,
} from "./config.js";
import { cacheDirectory, fetchVerified } from "./store.js";

type Env = Readonly<Record<string, string | undefined>>;

export const HOST_PLATFORM = `${process.platform}-${process.arch}`;

/** Why the runtime cannot be had on a platform, or undefined when it can. */
export function unsupportedPlatform(platform: string): string | undefined {
  return Object.hasOwn(RUNTIME_BINARIES, platform)
    ? undefined
    : `onnxruntime-node ${RUNTIME_VERSION} has no build for ${platform}`;
}

export function runtimeDirectory(env: Env, platform = HOST_PLATFORM): string {
  return path.join(
    cacheDirectory(env),
    "runtimes",
    `onnxruntime-node-${RUNTIME_VERSION}-${platform}`,
  );
}

/** The file that loading the runtime requires. */
export function runtimeEntry(directory: string): string {
  return path.join(
    directory,
    "node_modules",
    "onnxruntime-node",
    "dist",
    "index.js",
  );
}

export function isRuntimePresent(
  directory: string,
  platform = HOST_PLATFORM,
): boolean {
  const binaries = Object.entries(RUNTIME_BINARIES[platform] ?? {});
  const root = path.join(directory, "node_modules", "onnxruntime-node");
  try {
    statSync(runtimeEntry(directory));
    return (
      binaries.length > 0 &&
      binaries.every(
        ([name, size]) =>
          statSync(path.join(root, binaryPath(platform, name))).size === size,
      )
    );
  } catch {
    // A missing file.
  }
  return false;
}

/**
 * Where an entry of a package tarball goes under `target`, without the leading
 * `package/`; an entry that could name a place outside it is refused.
 */
function entryFile(target: string, name: string): string {
  const root = path.resolve(target);
  const file = path.resolve(root, name.slice(name.indexOf("/") + 1));
  if (
    name.includes("\\") ||
    name.split("/").includes("..") ||
    !file.startsWith(`${root}${path.sep}`)
  )
    throw new Error(`the archive entry ${name} leaves its directory`);
  return file;
}

/** Write the wanted regular files of a gzipped tar under `target`. */
export async function extractTarball(
  tarball: string,
  target: string,
  wanted: (entry: string) => boolean,
): Promise<void> {
  const source = createReadStream(tarball);
  const unzipped = createGunzip();
  source.on("error", (error) => unzipped.destroy(error));
  const chunks = source.pipe(unzipped)[Symbol.asyncIterator]();
  let held: Buffer = Buffer.alloc(0);
  /** Pass the next `length` bytes of the archive to `sink`, in pieces. */
  const read = async (length: number, sink: (piece: Buffer) => void) => {
    let left = length;
    while (left > 0) {
      if (held.length === 0) {
        const next = await chunks.next();
        if (next.done) throw new Error(`${tarball}: the archive is cut short`);
        held = next.value as Buffer;
      }
      const piece = held.subarray(0, left);
      sink(piece);
      held = held.subarray(piece.length);
      left -= piece.length;
    }
  };
  const skip = () => {};
  for (;;) {
    const pieces: Buffer[] = [];
    await read(512, (piece) => pieces.push(piece));
    const header = Buffer.concat(pieces);
    const text = (from: number, to: number) =>
      header.toString("utf8", from, to).split("\0")[0] as string;
    const name = text(0, 100);
    // A block of zeros ends the archive.
    if (name === "") return;
    const size = Number.parseInt(text(124, 136), 8);
    const type = text(156, 157);
    if ((type === "0" || type === "") && wanted(name)) {
      const file = entryFile(target, name);
      mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
      // rationale: a descriptor left open cannot be seen from a test on every
      // platform; the install tests cover what the block writes.
      // Stryker disable BlockStatement,CallExpression
      const handle = openSync(file, "w", 0o600);
      try {
        await read(size, (piece) => writeSync(handle, piece));
      } finally {
        closeSync(handle);
      }
      // Stryker restore BlockStatement,CallExpression
    } else await read(size, skip);
    await read((512 - (size % 512)) % 512, skip);
  }
}

/** A rename that fails because something is at the destination. */
function isTaken(error: unknown, destination: string): boolean {
  const { code } = error as NodeJS.ErrnoException;
  // Windows answers EPERM or EACCES for a directory that is there.
  return (
    ["ENOTEMPTY", "EEXIST", "EPERM", "EACCES"].includes(code as string) &&
    existsSync(destination)
  );
}

/**
 * Move a verified install into place. Another installer may finish at any
 * moment, and a finished install is never removed: an incomplete tree is first
 * moved aside, which only one process can do, and looked at again there.
 */
function publish(
  staging: string,
  directory: string,
  platform: string,
  rename: typeof renameSync,
): void {
  const move = (from: string, to: string): boolean => {
    try {
      rename(from, to);
      return true;
    } catch (error) {
      if (isTaken(error, to)) return false;
      throw error;
    }
  };
  if (move(staging, directory) || isRuntimePresent(directory, platform)) return;
  const aside = `${directory}.${process.pid}-${randomUUID()}.old.part`;
  try {
    rename(directory, aside);
  } catch (error) {
    // Another installer moved it first.
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  // It was finished between the look and the move: put it back.
  if (isRuntimePresent(aside, platform) && move(aside, directory)) return;
  rmSync(aside, { recursive: true, force: true });
  // Taken again: someone else won.
  move(staging, directory);
}

/** Fetch, verify and unpack the runtime unless it is already there. */
export async function installRuntime(
  directory: string,
  options: Readonly<{
    fetch: typeof fetch;
    packages?: readonly RuntimePackage[];
    platform?: string;
    /** Called as the download and unpacking go on. */
    onProgress?: () => void;
    rename?: typeof renameSync;
  }>,
): Promise<void> {
  const platform = options.platform ?? HOST_PLATFORM;
  const unsupported = unsupportedPlatform(platform);
  if (unsupported !== undefined) throw new Error(unsupported);
  if (isRuntimePresent(directory, platform)) return;
  const packages = options.packages ?? RUNTIME_PACKAGES;
  // Its own name, so that two installs never write into one directory.
  const staging = `${directory}.${process.pid}-${randomUUID()}.part`;
  const tarball = (name: string) => path.join(staging, `${name}.tgz`);
  try {
    for (const entry of packages)
      await fetchVerified(
        tarball(entry.name),
        {
          url: runtimeTarballUrl(entry.name),
          name: entry.name,
          size: entry.size,
          algorithm: "sha512",
          encoding: "base64",
          digest: entry.integrity.slice("sha512-".length),
        },
        options.fetch,
        options.onProgress,
      );
    for (const entry of packages) {
      await extractTarball(
        tarball(entry.name),
        path.join(staging, "node_modules", entry.name),
        (name) => entry.wanted(name, platform),
      );
      rmSync(tarball(entry.name));
      options.onProgress?.();
    }
    if (!isRuntimePresent(staging, platform))
      throw new Error(`the runtime archives lack the files of ${platform}`);
    publish(staging, directory, platform, options.rename ?? renameSync);
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}
