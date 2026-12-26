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
 * again from whatever their sources say then.
 */

import {
  appendFileSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import { resolveBranchAttachment } from "./branch-resolver.js";
import { branchStorePath } from "./branch-store-locator.js";

export const STORE_WRITES_FILE = "store-writes.log";

/** An entity a write changed, and the authored file it wrote, if any. */
export type StoreWrite = Readonly<{ id: string; source?: string }>;

export type StoreWrites = Readonly<{
  writes: readonly StoreWrite[];
  /** The bytes read, which a finished sync consumes. */
  consumed: string;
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

/** Note writes before they reach the store; noting one twice is harmless. */
export function noteStoreWrites(
  storePath: string,
  writes: readonly StoreWrite[],
): void {
  // A store that does not exist yet has compiled nothing to diverge from.
  if (writes.length === 0 || !existsSync(storePath)) return;
  appendFileSync(
    path.join(storePath, STORE_WRITES_FILE),
    writes.map((write) => `${JSON.stringify(write)}\n`).join(""),
  );
}

/** `noteStoreWrites` for the store of the branch a call is attached to. */
export function noteAttachedStoreWrites(
  context: Readonly<{
    workspaceRoot: string;
    branchAttachment?: Readonly<{ kbBranch: string }> | undefined;
  }>,
  writes: readonly StoreWrite[],
): void {
  const attachment =
    context.branchAttachment ?? resolveBranchAttachment(context.workspaceRoot);
  // Without a branch there is no store to write either.
  if ("error" in attachment) return;
  noteStoreWrites(
    branchStorePath(context.workspaceRoot, attachment.kbBranch),
    writes,
  );
}

function readLog(storePath: string): string {
  try {
    return readFileSync(path.join(storePath, STORE_WRITES_FILE), "utf8");
  } catch {
    return "";
  }
}

export function readStoreWrites(storePath: string): StoreWrites {
  const consumed = readLog(storePath);
  const writes: StoreWrite[] = [];
  for (const line of consumed.split("\n")) {
    try {
      writes.push(JSON.parse(line) as StoreWrite);
    } catch {
      // An empty or cut-off line names no write.
    }
  }
  return { writes, consumed };
}

/** Drop what a published sync compiled; writes noted since then stay. */
export function consumeStoreWrites(storePath: string, read: StoreWrites): void {
  if (read.consumed === "") return;
  const current = readLog(storePath);
  if (!current.startsWith(read.consumed)) return;
  writeFileSync(
    path.join(storePath, STORE_WRITES_FILE),
    current.slice(read.consumed.length),
  );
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
