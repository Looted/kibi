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
 * Which paths Git tracks, read from the repository's index file, for a
 * machine without a Git executable. The format is `DIRC` versions 2, 3 and 4
 * (gitformat-index). Anything that would make the list wrong is refused: an
 * unknown version, an extension Git marks as required to read the index (a
 * split or sparse index among them), a truncated or damaged file.
 */

import { createHash } from "node:crypto";

/** The index cannot be read for certain; the message says why. */
export class GitIndexUnreadable extends Error {
  override name = "GitIndexUnreadable";
}

const EXTENDED_FLAG = 0x4000;
const NAME_LENGTH_MASK = 0x0fff;
/** Fields before the object id: times, device, inode, mode, owner, size. */
const STAT_BYTES = 40;

/**
 * The paths the index lists, relative to the repository root, each once (a
 * conflicted path has one entry per side). `hashBytes` is the object id size:
 * 20 for SHA-1, 32 for SHA-256.
 */
export function parseGitIndex(index: Buffer, hashBytes: 20 | 32): string[] {
  const end = index.length - hashBytes;
  if (end < 12 || index.toString("latin1", 0, 4) !== "DIRC")
    throw new GitIndexUnreadable("it is not a Git index");
  const version = index.readUInt32BE(4);
  if (version < 2 || version > 4)
    throw new GitIndexUnreadable(`index version ${version} is not supported`);
  const checksum = index.subarray(end);
  // `index.skipHash` writes zeros instead of a checksum.
  if (
    checksum.some((byte) => byte !== 0) &&
    !createHash(hashBytes === 20 ? "sha1" : "sha256")
      .update(index.subarray(0, end))
      .digest()
      .equals(checksum)
  )
    throw new GitIndexUnreadable("its checksum does not match");

  const truncated = () => new GitIndexUnreadable("it ends inside an entry");
  const nameEnd = (from: number): number => {
    // Searched before the checksum, whose bytes end no name.
    const found = index.subarray(0, end).indexOf(0, from);
    if (found === -1) throw truncated();
    return found;
  };

  const count = index.readUInt32BE(8);
  const paths = new Set<string>();
  let previous: Buffer = Buffer.alloc(0);
  let at = 12;
  for (let entry = 0; entry < count; entry += 1) {
    const start = at;
    at += STAT_BYTES + hashBytes;
    if (at + 2 > end) throw truncated();
    const flags = index.readUInt16BE(at);
    at += 2;
    if ((flags & EXTENDED_FLAG) !== 0) {
      if (version === 2)
        throw new GitIndexUnreadable("a version 2 entry has extended flags");
      at += 2;
    }
    let name: Buffer;
    if (version === 4) {
      // The name drops `strip` bytes from the previous one and adds a suffix.
      if (at >= end) throw truncated();
      let byte = index[at++] as number;
      let strip = byte & 0x7f;
      while ((byte & 0x80) !== 0) {
        if (at >= end) throw truncated();
        byte = index[at++] as number;
        strip = (strip + 1) * 128 + (byte & 0x7f);
      }
      if (strip > previous.length)
        throw new GitIndexUnreadable("an entry's name cannot be rebuilt");
      const stop = nameEnd(at);
      name = Buffer.concat([
        previous.subarray(0, previous.length - strip),
        index.subarray(at, stop),
      ]);
      at = stop + 1;
    } else {
      const length = flags & NAME_LENGTH_MASK;
      // A name too long for the flags field ends at its first NUL.
      const stop = length === NAME_LENGTH_MASK ? nameEnd(at) : at + length;
      // A stop past the entries leaves `at` past `end`, refused below.
      if (index[stop] !== 0) throw truncated();
      name = index.subarray(at, stop);
      // One to eight NULs pad the entry to a multiple of eight bytes.
      at = start + Math.floor((stop - start) / 8) * 8 + 8;
    }
    previous = name;
    paths.add(name.toString("utf8"));
  }

  while (at < end) {
    if (at + 8 > end) throw truncated();
    const signature = index.toString("latin1", at, at + 4);
    // An extension whose name starts with a lowercase letter changes what the
    // entries mean: `link` (split index) and `sdir` (sparse index).
    if (/^[a-z]/.test(signature))
      throw new GitIndexUnreadable(
        `it uses the "${signature}" extension (a split or sparse index)`,
      );
    at += 8 + index.readUInt32BE(at + 4);
  }
  if (at !== end) throw truncated();
  return [...paths];
}
