import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as fs from "node:fs";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  currentBootId,
  processStartTicks,
} from "../../src/prolog/store-lock.js";
import { branchStorePath } from "../../src/utils/branch-store-locator.js";
import {
  type NoteWriter,
  STORE_WRITES_DIRECTORY,
  STORE_WRITE_NOTE_MAX_AGE_MS,
  consumeStoreWrites,
  isNoteWriterAlive,
  noteAttachedStoreWrites,
  noteStoreWrites,
  readStoreWrites,
  sourcesOfStoreWrites,
  storeWritesWithoutSource,
  transactionStoreWrites,
} from "../../src/utils/store-writes.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function directory(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-store-writes-"));
  roots.push(root);
  return root;
}
const notes = (store: string) => path.join(store, STORE_WRITES_DIRECTORY);
const ids = (store: string) =>
  readStoreWrites(store)
    .writes.map(({ id }) => id)
    .sort();

describe("the notes of store writes", () => {
  test("keep each batch in a whole file of its own, naming its writer", () => {
    const store = directory();
    const before = Date.now();
    noteStoreWrites(store, [{ id: "REQ-a", source: ".kb/requirements/a.md" }]);

    const [name, ...rest] = readdirSync(notes(store));
    expect(rest).toStrictEqual([]);
    expect(name).toEndWith(".json");
    const note = JSON.parse(
      readFileSync(path.join(notes(store), String(name)), "utf8"),
    );
    expect(note.writer).toStrictEqual({
      pid: process.pid,
      bootId: currentBootId(),
      startTicks: processStartTicks(process.pid),
    });
    expect(note.at).toBeGreaterThanOrEqual(before);
    expect(note.writes).toStrictEqual([
      { id: "REQ-a", source: ".kb/requirements/a.md" },
    ]);
    noteStoreWrites(store, [{ id: "SYM-b" }, { id: "SYM-c" }]);
    expect(ids(store)).toStrictEqual(["REQ-a", "SYM-b", "SYM-c"]);
  });

  test("are flushed to disk before they get their name", () => {
    const store = directory();
    const order: string[] = [];
    const sync = fs.fsyncSync;
    const rename = fs.renameSync;
    const synced = spyOn(fs, "fsyncSync").mockImplementation((handle) => {
      order.push("fsync");
      sync(handle);
    });
    const renamed = spyOn(fs, "renameSync").mockImplementation((from, to) => {
      order.push("rename");
      rename(from, to);
    });
    try {
      noteStoreWrites(store, [{ id: "REQ-a" }]);
    } finally {
      synced.mockRestore();
      renamed.mockRestore();
    }
    expect(order).toStrictEqual(["fsync", "rename"]);
  });

  test("close the file where it cannot be flushed, and fail the write", () => {
    const store = directory();
    const close = fs.closeSync;
    let closed = 0;
    const synced = spyOn(fs, "fsyncSync").mockImplementation(() => {
      throw new Error("disk full");
    });
    const closing = spyOn(fs, "closeSync").mockImplementation((handle) => {
      closed += 1;
      close(handle);
    });
    try {
      expect(() => noteStoreWrites(store, [{ id: "REQ-a" }])).toThrow(
        "disk full",
      );
    } finally {
      synced.mockRestore();
      closing.mockRestore();
    }
    expect(closed).toBe(1);
    expect(ids(store)).toStrictEqual([]);
  });

  test("settle without failing the write where the store has gone", () => {
    const store = directory();
    const settle = noteStoreWrites(store, [{ id: "REQ-a" }]);
    rmSync(notes(store), { recursive: true });
    expect(settle).not.toThrow();
  });

  test("keep a write noted while a sync compiles the ones it read", () => {
    const store = directory();
    noteStoreWrites(store, [{ id: "REQ-read" }])();
    const read = readStoreWrites(store);

    noteStoreWrites(store, [{ id: "REQ-during" }])();
    consumeStoreWrites(read);
    consumeStoreWrites(read);

    expect(ids(store)).toStrictEqual(["REQ-during"]);
    expect(readdirSync(notes(store))).toHaveLength(2);
  });

  test("keep a note whose write reaches the store after a sync read it", () => {
    const store = directory();
    const settle = noteStoreWrites(store, [{ id: "REQ-slow" }]);
    // The sync reads and compiles while the store write is still on its way.
    const before = readStoreWrites(store);
    expect(before.writes).toStrictEqual([{ id: "REQ-slow" }]);
    settle();
    // The marker is an empty file beside the note.
    const marker = readdirSync(notes(store)).find((name) =>
      name.endsWith(".done"),
    );
    expect(readFileSync(path.join(notes(store), String(marker)), "utf8")).toBe(
      "",
    );
    consumeStoreWrites(before);
    expect(ids(store)).toStrictEqual(["REQ-slow"]);

    consumeStoreWrites(readStoreWrites(store));
    expect(readdirSync(notes(store))).toStrictEqual([]);
  });

  test("drop an unsettled note only once the process that noted it is gone", () => {
    const store = directory();
    noteStoreWrites(store, [{ id: "REQ-crashed" }]);
    const asked: NoteWriter[] = [];

    consumeStoreWrites(
      readStoreWrites(store, {
        writerAlive: (writer) => {
          asked.push(writer);
          return true;
        },
      }),
    );
    expect(asked.map(({ pid }) => pid)).toStrictEqual([process.pid]);
    expect(ids(store)).toStrictEqual(["REQ-crashed"]);

    consumeStoreWrites(readStoreWrites(store, { writerAlive: () => false }));
    expect(ids(store)).toStrictEqual([]);
  });

  test("drop a note whose pid now belongs to another process", () => {
    const store = directory();
    noteStoreWrites(store, [{ id: "REQ-reused" }]);
    const [name] = readdirSync(notes(store));
    const file = path.join(notes(store), String(name));
    const note = JSON.parse(readFileSync(file, "utf8"));
    // The pid is this running process's, the start is not.
    note.writer.startTicks = "1";
    note.writer.bootId = "an-earlier-boot";
    writeFileSync(file, JSON.stringify(note));

    consumeStoreWrites(readStoreWrites(store));
    expect(readdirSync(notes(store))).toStrictEqual([]);
  });

  test("drop an unsettled note past its maximum age even with its writer alive", () => {
    const store = directory();
    noteStoreWrites(store, [{ id: "REQ-old" }]);
    const [name] = readdirSync(notes(store));
    const { at } = JSON.parse(
      readFileSync(path.join(notes(store), String(name)), "utf8"),
    );
    const writerAlive = () => true;

    expect(
      readStoreWrites(store, {
        now: at + STORE_WRITE_NOTE_MAX_AGE_MS,
        writerAlive,
      }).files,
    ).toStrictEqual([]);
    expect(
      readStoreWrites(store, {
        now: at + STORE_WRITE_NOTE_MAX_AGE_MS + 1,
        writerAlive,
      }).files,
    ).toStrictEqual([path.join(notes(store), String(name))]);
    expect(STORE_WRITE_NOTE_MAX_AGE_MS).toBe(3_600_000);
  });

  test("report a note that cannot be read, and consume it", () => {
    const store = directory();
    noteStoreWrites(store, [{ id: "REQ-good" }])();
    const broken = [
      "",
      '{"writer":',
      "null",
      "[]",
      '{"writer":{"pid":1},"at":1}',
      '{"writes":[],"at":1}',
      '{"writes":[],"writer":{"pid":"1"},"at":1}',
      '{"writes":[],"writer":{"pid":1}}',
    ].map((text, index) => {
      const file = path.join(notes(store), `broken-${index}.json`);
      writeFileSync(file, text);
      return file;
    });
    const unopenable = path.join(notes(store), "directory.json");
    mkdirSync(unopenable);

    const read = readStoreWrites(store);
    expect([...read.unreadable].sort()).toStrictEqual(
      [...broken, unopenable].sort(),
    );
    expect(read.writes).toStrictEqual([{ id: "REQ-good" }]);
    consumeStoreWrites(read);
    expect(readdirSync(notes(store))).toStrictEqual([]);
  });

  test("skip a note another sync consumed since it was listed", () => {
    const store = directory();
    noteStoreWrites(store, [{ id: "REQ-a" }]);
    const listed = readdirSync(notes(store));
    const list = spyOn(fs, "readdirSync").mockImplementation(
      () => [...listed, "gone.json"] as never,
    );
    try {
      const read = readStoreWrites(store);
      expect(read.unreadable).toStrictEqual([]);
      expect(read.writes).toStrictEqual([{ id: "REQ-a" }]);
    } finally {
      list.mockRestore();
    }
  });

  test("report a note directory that cannot be listed", () => {
    const store = directory();
    writeFileSync(notes(store), "not a directory");
    expect(readStoreWrites(store)).toStrictEqual({
      writes: [],
      files: [],
      unreadable: [notes(store)],
    });
  });

  test("are not written for no write or for a store not yet there", () => {
    const store = directory();
    noteStoreWrites(store, []);
    expect(existsSync(notes(store))).toBe(false);
    const missing = path.join(store, "absent");
    noteStoreWrites(missing, [{ id: "REQ-a" }])();
    expect(existsSync(missing)).toBe(false);
  });

  test("read as none where there are none, and skip a note not yet in place", () => {
    const store = directory();
    expect(readStoreWrites(store)).toStrictEqual({
      writes: [],
      files: [],
      unreadable: [],
    });
    mkdirSync(notes(store));
    writeFileSync(path.join(notes(store), "cut.tmp"), '[{"id":');
    expect(readStoreWrites(store)).toStrictEqual({
      writes: [],
      files: [],
      unreadable: [],
    });
  });

  test("go to the store of the attached branch", () => {
    const workspaceRoot = directory();
    const store = branchStorePath(workspaceRoot, "topic");
    mkdirSync(store, { recursive: true });
    noteAttachedStoreWrites(
      { workspaceRoot, branchAttachment: { kbBranch: "topic" } },
      [{ id: "REQ-a" }],
    );
    expect(ids(store)).toStrictEqual(["REQ-a"]);
  });

  test("go nowhere where no branch resolves", () => {
    const workspaceRoot = directory();
    mkdirSync(path.join(workspaceRoot, ".git"));
    expect(() =>
      noteAttachedStoreWrites({ workspaceRoot }, [{ id: "REQ-a" }]),
    ).not.toThrow();
    expect(existsSync(path.join(workspaceRoot, ".kb"))).toBe(false);
  });
});

describe("whether the writer of a note still runs", () => {
  const writer = { pid: 7, bootId: "boot", startTicks: "100" };
  const probes = {
    alive: (pid: number) => pid === 7,
    bootId: () => "boot",
    startTicks: (pid: number) => (pid === 7 ? "100" : null),
  };

  test("asks for the same pid, boot and start", () => {
    expect(isNoteWriterAlive(writer, probes)).toBe(true);
    expect(isNoteWriterAlive({ ...writer, pid: 8 }, probes)).toBe(false);
    expect(isNoteWriterAlive({ ...writer, bootId: "old" }, probes)).toBe(false);
    expect(isNoteWriterAlive({ ...writer, startTicks: "99" }, probes)).toBe(
      false,
    );
    expect(isNoteWriterAlive(writer, { ...probes, alive: () => false })).toBe(
      false,
    );
  });

  test("knows this process by default", () => {
    expect(
      isNoteWriterAlive({
        pid: process.pid,
        bootId: currentBootId(),
        startTicks: processStartTicks(process.pid),
      }),
    ).toBe(true);
  });
});

describe("what a store transaction writes", () => {
  test("is each entity with its source and the start of each edge", () => {
    expect(
      transactionStoreWrites(
        [
          {
            entity: { id: "REQ-a", source: ".kb/requirements/a.md" },
            relationships: [{ from: "SYM-a", to: "REQ-a" }],
          },
          { entity: { id: "FACT-b" }, relationships: [] },
        ],
        [{ from: "REQ-old", to: "SCEN-a" }],
      ),
    ).toStrictEqual([
      { id: "REQ-a", source: ".kb/requirements/a.md" },
      { id: "FACT-b" },
      { id: "SYM-a" },
      { id: "REQ-old" },
    ]);
  });
});

describe("what a sync does with the noted writes", () => {
  test("compiles again the sources that declare a noted entity", () => {
    expect(
      sourcesOfStoreWrites(new Set(["REQ-a"]), {
        "a.md": ["FACT-z", "REQ-a"],
        "b.md": ["REQ-b"],
      }),
    ).toStrictEqual(new Set(["a.md"]));
  });

  test("removes only entities whose .kb file no longer declares them", () => {
    expect(
      storeWritesWithoutSource(
        [
          { id: "REQ-gone", source: ".kb/requirements/gone.md" },
          { id: "REQ-declared", source: ".kb/requirements/kept.md" },
          { id: "REQ-failed", source: ".kb/requirements/broken.md" },
          { id: "SYM-code", source: "src/a.ts" },
          { id: "REQ-elsewhere", source: "docs/.kb/a.md" },
          { id: "REQ-unsourced" },
        ],
        new Set(["REQ-declared"]),
        new Set([".kb/requirements/broken.md"]),
      ),
    ).toStrictEqual(["REQ-gone"]);
  });
});
