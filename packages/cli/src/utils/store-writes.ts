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
 * flushed and renamed into place whole and never changed, and settled by a
 * marker once the write is over, however it ended. A sync compiles every note
 * it finds but removes only the settled ones: a write that reaches the store
 * after a sync read its note is still noted for the next one. A note whose
 * writer is gone, or older than STORE_WRITE_NOTE_MAX_AGE_MS, is removed too.
 */

import { randomUUID } from "node:crypto";
import {
  closeSync,
  existsSync,
  fsyncSync,
  mkdirSync,
  openSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import {
  currentBootId,
  isProcessAlive,
  processStartTicks,
} from "../prolog/store-lock.js";
import { resolveBranchAttachment } from "./branch-resolver.js";
import { branchStorePath } from "./branch-store-locator.js";

export const STORE_WRITES_DIRECTORY = "store-writes";

/** A store write takes seconds or minutes; no note waits longer than this. */
export const STORE_WRITE_NOTE_MAX_AGE_MS = 60 * 60 * 1000;

/** An entity a write changed, and the authored file it wrote, if any. */
export type StoreWrite = Readonly<{ id: string; source?: string }>;

export type StoreWrites = Readonly<{
  writes: readonly StoreWrite[];
  /** The files of the finished notes, which a finished sync consumes. */
  files: readonly string[];
  /** Notes that cannot be read, so what they wrote is unknown. */
  unreadable: readonly string[];
}>;

/** The process that noted a write, told apart from a later one with its pid. */
export type NoteWriter = Readonly<{
  pid: number;
  bootId: string | null;
  startTicks: string | null;
}>;

type Note = Readonly<{
  writer: NoteWriter;
  at: number;
  writes: readonly StoreWrite[];
}>;

export type WriterProbes = Readonly<{
  alive: (pid: number) => boolean;
  bootId: () => string | null;
  startTicks: (pid: number) => string | null;
}>;

const processProbes: WriterProbes = {
  alive: isProcessAlive,
  bootId: currentBootId,
  startTicks: processStartTicks,
};

/** Whether the process that noted a write still runs. */
export function isNoteWriterAlive(
  writer: NoteWriter,
  probes: WriterProbes = processProbes,
): boolean {
  return (
    probes.alive(writer.pid) &&
    writer.bootId === probes.bootId() &&
    writer.startTicks === probes.startTicks(writer.pid)
  );
}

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

/** Marks a note settled: its write is over, whether or not it succeeded. */
export type SettleStoreWrite = () => void;

const nothingToSettle: SettleStoreWrite = () => {};

/**
 * Note writes before they reach the store, and call the returned function when
 * the write is over. Noting one twice is harmless.
 */
export function noteStoreWrites(
  storePath: string,
  writes: readonly StoreWrite[],
): SettleStoreWrite {
  // A store that does not exist yet has compiled nothing to diverge from.
  if (writes.length === 0 || !existsSync(storePath)) return nothingToSettle;
  const directory = path.join(storePath, STORE_WRITES_DIRECTORY);
  mkdirSync(directory, { recursive: true });
  const note = path.join(directory, randomUUID());
  const content: Note = {
    writer: {
      pid: process.pid,
      bootId: currentBootId(),
      startTicks: processStartTicks(process.pid),
    },
    at: Date.now(),
    writes,
  };
  const handle = openSync(`${note}.tmp`, "w");
  try {
    writeFileSync(handle, JSON.stringify(content));
    // On disk before the name is, so a crash leaves no empty note.
    fsyncSync(handle);
  } finally {
    closeSync(handle);
  }
  renameSync(`${note}.tmp`, `${note}.json`);
  return () => {
    try {
      writeFileSync(`${note}.done`, "");
    } catch {
      // The note's directory went with its store, and the note with it. The
      // write it covers must not fail for that.
    }
  };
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

function parseNote(text: string): Note | null {
  try {
    // A text that is not a note throws here or fails the check.
    const note = JSON.parse(text) as Note;
    return Array.isArray(note.writes) &&
      typeof note.writer.pid === "number" &&
      typeof note.at === "number"
      ? note
      : null;
  } catch {
    return null;
  }
}

/**
 * Every noted write, settled or not. A note is consumable once it is settled,
 * once the process that noted it is gone, or once it is too old. This never
 * throws: a note it cannot read is reported and is consumable.
 */
export function readStoreWrites(
  storePath: string,
  {
    now = Date.now(),
    writerAlive = isNoteWriterAlive,
  }: Readonly<{
    now?: number;
    writerAlive?: (writer: NoteWriter) => boolean;
  }> = {},
): StoreWrites {
  const directory = path.join(storePath, STORE_WRITES_DIRECTORY);
  const names = new Set<string>();
  const writes: StoreWrite[] = [];
  const files: string[] = [];
  const unreadable: string[] = [];
  try {
    if (existsSync(directory))
      for (const name of readdirSync(directory)) names.add(name);
  } catch {
    unreadable.push(directory);
  }
  for (const name of names) {
    if (!name.endsWith(".json")) continue;
    const file = path.join(directory, name);
    let note: Note | null = null;
    try {
      note = parseNote(String(readFileSync(file)));
    } catch {
      // Another sync consumed it since it was listed.
      if (!existsSync(file)) continue;
    }
    if (note === null) {
      unreadable.push(file);
      files.push(file);
      continue;
    }
    writes.push(...note.writes);
    const done = `${path.parse(name).name}.done`;
    if (names.has(done)) files.push(file, path.join(directory, done));
    else if (
      now - note.at > STORE_WRITE_NOTE_MAX_AGE_MS ||
      !writerAlive(note.writer)
    )
      files.push(file);
  }
  return { writes, files, unreadable };
}

/** Drop the finished notes a published sync compiled; the others stay. */
export function consumeStoreWrites(read: StoreWrites): void {
  for (const file of read.files) rmSync(file, { recursive: true, force: true });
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
