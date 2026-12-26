import { afterEach, describe, expect, test } from "bun:test";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { branchStorePath } from "../../src/utils/branch-store-locator.js";
import {
  STORE_WRITES_FILE,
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
const log = (store: string) => path.join(store, STORE_WRITES_FILE);

describe("the log of store writes", () => {
  test("keeps each write on its own line until a sync consumes it", () => {
    const store = directory();
    noteStoreWrites(store, [{ id: "REQ-a", source: ".kb/requirements/a.md" }]);
    noteStoreWrites(store, [{ id: "SYM-b" }, { id: "SYM-c" }]);

    expect(readFileSync(log(store), "utf8")).toBe(
      '{"id":"REQ-a","source":".kb/requirements/a.md"}\n{"id":"SYM-b"}\n{"id":"SYM-c"}\n',
    );
    const read = readStoreWrites(store);
    expect(read.writes).toStrictEqual([
      { id: "REQ-a", source: ".kb/requirements/a.md" },
      { id: "SYM-b" },
      { id: "SYM-c" },
    ]);

    noteStoreWrites(store, [{ id: "REQ-later" }]);
    consumeStoreWrites(store, read);

    expect(readFileSync(log(store), "utf8")).toBe('{"id":"REQ-later"}\n');
  });

  test("writes nothing for no write or for a store not yet there", () => {
    const store = directory();
    noteStoreWrites(store, []);
    expect(existsSync(log(store))).toBe(false);
    const missing = path.join(store, "absent");
    noteStoreWrites(missing, [{ id: "REQ-a" }]);
    expect(existsSync(missing)).toBe(false);
  });

  test("reads past a cut-off line and reads a missing log as empty", () => {
    const store = directory();
    expect(readStoreWrites(store)).toStrictEqual({ writes: [], consumed: "" });
    consumeStoreWrites(store, { writes: [], consumed: "" });
    expect(existsSync(log(store))).toBe(false);
    appendFileSync(log(store), '{"id":"REQ-a"}\n{"id":');
    expect(readStoreWrites(store).writes).toStrictEqual([{ id: "REQ-a" }]);
  });

  test("leaves a log that no longer starts with what was read", () => {
    const store = directory();
    appendFileSync(log(store), '{"id":"REQ-other"}\n');
    consumeStoreWrites(store, { writes: [], consumed: '{"id":"REQ-a"}\n' });
    expect(readFileSync(log(store), "utf8")).toBe('{"id":"REQ-other"}\n');
  });

  test("notes a write in the store of the attached branch", () => {
    const workspaceRoot = directory();
    const store = branchStorePath(workspaceRoot, "topic");
    mkdirSync(store, { recursive: true });
    noteAttachedStoreWrites(
      { workspaceRoot, branchAttachment: { kbBranch: "topic" } },
      [{ id: "REQ-a" }],
    );
    expect(readStoreWrites(store).writes).toStrictEqual([{ id: "REQ-a" }]);
  });

  test("notes nothing where no branch resolves", () => {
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
