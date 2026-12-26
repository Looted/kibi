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

/*
 * What the store holds that kibi sync did not compile. A kb_upsert or
 * kb_delete changes the compiled store directly, while the sync cache still
 * describes the sources of the last compilation: a source put back to those
 * bytes would read as unchanged and the written entity would stay. Every such
 * write is noted here first, and the next sync compiles the noted entities
 * again from whatever their sources say then. Each note is a file of its own,
 * renamed into place whole and never changed, and settled by a marker once the
 * store has answered the write. A sync compiles every note it finds but removes
 * only the settled ones: a write that reaches the store after a sync read its
 * note is still noted for the next one.
 */

import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import { isProcessAlive } from "../prolog/store-lock.js";
import { resolveBranchAttachment } from "./branch-resolver.js";
import { branchStorePath } from "./branch-store-locator.js";

export const STORE_WRITES_DIRECTORY = "store-writes";

/** An entity a write changed, and the authored file it wrote, if any. */
export type StoreWrite = Readonly<{ id: string; source?: string }>;

export type StoreWrites = Readonly<{
  writes: readonly StoreWrite[];
  /** The files of the settled notes, which a finished sync consumes. */
  files: readonly string[];
}>;

type Row = Readonly<Record<string, unknown>>;

/**
 * What one store transaction writes: each entity with the authored file it
 * names as its source, and the entity each added or removed edge starts at.
 */
export function transactionStoreWrites(
  entries: readonly Readonly<{ entity: Row; relationships: readonly Row[] }>[],
  retractions: readonly Row[],
): StoreWrite[] {
  return [
    ...entries.map(({ entity: { id, source } }) =>
      typeof source === "string"
        ? { id: String(id), source }
        : { id: String(id) },
    ),
    ...[
      ...entries.flatMap(({ relationships }) => relationships),
      ...retractions,
    ].map(({ from }) => ({ id: String(from) })),
  ];
}

/** Marks a note settled: the store has answered its write. */
export type SettleStoreWrite = () => void;

const nothingToSettle: SettleStoreWrite = () => {};

/**
 * Note writes before they reach the store, and call the returned function once
 * the store has answered. Noting one twice is harmless.
 */
export function noteStoreWrites(
  storePath: string,
  writes: readonly StoreWrite[],
): SettleStoreWrite {
  // A store that does not exist yet has compiled nothing to diverge from.
  if (writes.length === 0 || !existsSync(storePath)) return nothingToSettle;
  const directory = path.join(storePath, STORE_WRITES_DIRECTORY);
  mkdirSync(directory, { recursive: true });
  const note = path.join(directory, `${process.pid}-${randomUUID()}`);
  writeFileSync(`${note}.tmp`, JSON.stringify(writes));
  renameSync(`${note}.tmp`, `${note}.json`);
  return () => writeFileSync(`${note}.done`, "");
}

/** `noteStoreWrites` for the store of the branch a call is attached to. */
export function noteAttachedStoreWrites(
  context: Readonly<{
    workspaceRoot: string;
    branchAttachment?: Readonly<{ kbBranch: string }> | undefined;
  }>,
  writes: readonly StoreWrite[],
): SettleStoreWrite {
  const attachment =
    context.branchAttachment ?? resolveBranchAttachment(context.workspaceRoot);
  // Without a branch there is no store to write either.
  if ("error" in attachment) return nothingToSettle;
  return noteStoreWrites(
    branchStorePath(context.workspaceRoot, attachment.kbBranch),
    writes,
  );
}

function noteNames(directory: string): string[] {
  try {
    return readdirSync(directory);
  } catch {
    return [];
  }
}

/**
 * Every noted write, settled or not. A note is consumable once the store has
 * answered its write, or once the process that noted it is gone.
 */
export function readStoreWrites(
  storePath: string,
  alive: (pid: number) => boolean = isProcessAlive,
): StoreWrites {
  const directory = path.join(storePath, STORE_WRITES_DIRECTORY);
  const names = new Set(noteNames(directory));
  const writes: StoreWrite[] = [];
  const files: string[] = [];
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(directory, name);
    writes.push(...(JSON.parse(readFileSync(file, "utf8")) as StoreWrite[]));
    const done = name.replace(/json$/, "done");
    if (names.has(done)) files.push(file, path.join(directory, done));
    else if (!alive(Number.parseInt(name, 10))) files.push(file);
  }
  return { writes, files };
}

/** Drop the settled notes a published sync compiled; the others stay. */
export function consumeStoreWrites(read: StoreWrites): void {
  for (const file of read.files) rmSync(file, { force: true });
}

/** The compiled sources that declare a noted entity, to compile again. */
export function sourcesOfStoreWrites(
  writtenIds: ReadonlySet<string>,
  sourceEntityIds: Readonly<Record<string, readonly string[]>>,
): Set<string> {
  return new Set(
    Object.entries(sourceEntityIds)
      .filter(([, ids]) => ids.some((id) => writtenIds.has(id)))
      .map(([source]) => source),
  );
}

/**
 * The noted entities to remove: those whose authored file under .kb/ no
 * longer declares them. An entity whose file sync could not compile keeps
 * what the write stored.
 */
export function storeWritesWithoutSource(
  writes: readonly StoreWrite[],
  declaredIds: ReadonlySet<string>,
  failedSources: ReadonlySet<string>,
): string[] {
  return writes
    .filter(
      ({ id, source }) =>
        source?.startsWith(".kb/") === true &&
        !declaredIds.has(id) &&
        !failedSources.has(source),
    )
    .map(({ id }) => id);
}
