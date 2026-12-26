import { afterEach, describe, expect, test } from "bun:test";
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
import { branchStorePath } from "../../src/utils/branch-store-locator.js";
import {
  STORE_WRITES_DIRECTORY,
  consumeStoreWrites,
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
  test("keep each batch in a whole file of its own", () => {
    const store = directory();
    noteStoreWrites(store, [{ id: "REQ-a", source: ".kb/requirements/a.md" }]);

    const [name, ...rest] = readdirSync(notes(store));
    expect(rest).toStrictEqual([]);
    expect(name).toEndWith(".json");
    expect(readFileSync(path.join(notes(store), String(name)), "utf8")).toBe(
      '[{"id":"REQ-a","source":".kb/requirements/a.md"}]',
    );
    noteStoreWrites(store, [{ id: "SYM-b" }, { id: "SYM-c" }]);
    expect(ids(store)).toStrictEqual(["REQ-a", "SYM-b", "SYM-c"]);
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
    const asked: number[] = [];

    consumeStoreWrites(
      readStoreWrites(store, (pid) => {
        asked.push(pid);
        return true;
      }),
    );
    expect(asked).toStrictEqual([process.pid]);
    expect(ids(store)).toStrictEqual(["REQ-crashed"]);

    consumeStoreWrites(readStoreWrites(store, () => false));
    expect(ids(store)).toStrictEqual([]);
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
    expect(readStoreWrites(store)).toStrictEqual({ writes: [], files: [] });
    mkdirSync(notes(store));
    writeFileSync(path.join(notes(store), "cut.tmp"), '[{"id":');
    expect(readStoreWrites(store)).toStrictEqual({ writes: [], files: [] });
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
