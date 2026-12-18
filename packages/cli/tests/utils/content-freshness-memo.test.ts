import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  BRANCH_STORE_STALE,
  QUARANTINE_REASON_CODES,
  UNTRACKED_REASON_CODE,
  confirmSourceNewerReasons,
  createFreshnessMemo,
  missingCachedKbSourceReasons,
  readSyncCacheRecord,
  staleStoreWarningNote,
} from "../../src/utils/content-freshness.js";

const base = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-freshness-memo-"));
afterAll(() => fs.rmSync(base, { recursive: true, force: true }));
let counter = 0;

const sha = (value: string) => createHash("sha256").update(value).digest("hex");
const MEMO = "freshness-memo.json";

function workspace(files: Record<string, string> = {}): {
  root: string;
  store: string;
  memoPath: string;
} {
  const root = path.join(base, `w${counter++}`);
  const store = path.join(root, ".kb", "branches", "main");
  fs.mkdirSync(store, { recursive: true });
  for (const [file, contents] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), contents);
  }
  return { root, store, memoPath: path.join(store, MEMO) };
}

type Row = {
  mtimeMs: unknown;
  ctimeMs: unknown;
  size: unknown;
  ino: unknown;
  sha256: unknown;
};

/** The memo row a store would hold for a file as it is now. */
function rowFor(absolute: string, sha256: unknown = "planted"): Row {
  const st = fs.statSync(absolute);
  return {
    mtimeMs: st.mtimeMs,
    ctimeMs: st.ctimeMs,
    size: st.size,
    ino: st.ino,
    sha256,
  };
}

/** Write a memo file; its mtime (whole seconds) decides which files are racy. */
function plantMemo(
  memoPath: string,
  files: Record<string, unknown>,
  { version = 1, mtimeSec = Date.now() / 1000 + 600 } = {},
): void {
  fs.writeFileSync(memoPath, JSON.stringify({ version, files }));
  fs.utimesSync(memoPath, mtimeSec, mtimeSec);
}

const readMemo = (memoPath: string) =>
  JSON.parse(fs.readFileSync(memoPath, "utf8")) as {
    version: number;
    files: Record<string, Row>;
  };

describe("persisted memo hits", () => {
  test("a row matching the file's stat answers without reading the file", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "AAAA" });
    plantMemo(memoPath, { "a.txt": rowFor(path.join(root, "a.txt")) });
    expect(createFreshnessMemo(store).fileSha256(root, "a.txt")).toBe(
      "planted",
    );
  });

  test("a row differing in any stat field is rehashed", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "AAAA" });
    const absolute = path.join(root, "a.txt");
    const row = rowFor(absolute);
    for (const field of ["mtimeMs", "ctimeMs", "size", "ino"] as const) {
      plantMemo(memoPath, {
        "a.txt": { ...row, [field]: (row[field] as number) + 1 },
      });
      expect(createFreshnessMemo(store).fileSha256(root, "a.txt")).toBe(
        sha("AAAA"),
      );
    }
  });

  test("a row is trusted only when the file is older than the memo", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "AAAA" });
    const absolute = path.join(root, "a.txt");
    const second = Math.floor(Date.now() / 1000) + 3600;
    fs.utimesSync(absolute, second, second);
    // The file's mtime is newer than its ctime, so it is the racy time.
    const row = rowFor(absolute);
    const memoAt = (sec: number) => {
      plantMemo(memoPath, { "a.txt": row }, { mtimeSec: sec });
      return createFreshnessMemo(store).fileSha256(root, "a.txt");
    };
    expect(memoAt(second + 1)).toBe("planted");
    // Written in the same tick as the file: not provably unchanged.
    expect(memoAt(second)).toBe(sha("AAAA"));
    // Written before the file's mtime, though after its ctime.
    expect(memoAt(second - 60)).toBe(sha("AAAA"));
  });

  test("a memo of another version is ignored", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "AAAA" });
    plantMemo(
      memoPath,
      { "a.txt": rowFor(path.join(root, "a.txt")) },
      { version: 2 },
    );
    expect(createFreshnessMemo(store).fileSha256(root, "a.txt")).toBe(
      sha("AAAA"),
    );
  });

  test("a memo without a files object, or that is not JSON, starts empty", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "AAAA" });
    fs.writeFileSync(memoPath, JSON.stringify({ version: 1 }));
    expect(createFreshnessMemo(store).fileSha256(root, "a.txt")).toBe(
      sha("AAAA"),
    );
    fs.writeFileSync(memoPath, "null");
    expect(createFreshnessMemo(store).fileSha256(root, "a.txt")).toBe(
      sha("AAAA"),
    );
    fs.writeFileSync(memoPath, "{not json");
    expect(createFreshnessMemo(store).fileSha256(root, "a.txt")).toBe(
      sha("AAAA"),
    );
  });

  test("a backslash path reads the file under its slashed key", () => {
    const { root, store, memoPath } = workspace({ "docs/a.txt": "AAAA" });
    const memo = createFreshnessMemo(store);
    expect(memo.fileSha256(root, "docs\\a.txt")).toBe(sha("AAAA"));
    memo.save();
    expect(Object.keys(readMemo(memoPath).files)).toEqual(["docs/a.txt"]);
  });

  test("a directory is not a file even when the memo holds a row for it", () => {
    const { root, store, memoPath } = workspace({ "dir/x.txt": "x" });
    plantMemo(memoPath, { dir: rowFor(path.join(root, "dir")) });
    expect(createFreshnessMemo(store).fileSha256(root, "dir")).toBeNull();
  });
});

describe("memo rows read from disk", () => {
  test("rows with a wrong shape are dropped when the memo is saved again", () => {
    const { root, store, memoPath } = workspace({
      "good.txt": "G",
      "new.txt": "N",
    });
    const good = rowFor(path.join(root, "good.txt"));
    plantMemo(memoPath, {
      nothing: null,
      array: [],
      mtime: { ...good, mtimeMs: "1" },
      ctime: { ...good, ctimeMs: null },
      size: { ...good, size: "1" },
      ino: { ...good, ino: "1" },
      sha: { ...good, sha256: 1 },
      missing: { mtimeMs: 1 },
      "good.txt": good,
    });
    const memo = createFreshnessMemo(store);
    expect(memo.fileSha256(root, "new.txt")).toBe(sha("N"));
    expect(memo.fileSha256(root, "good.txt")).toBe("planted");
    memo.save();
    expect(Object.keys(readMemo(memoPath).files).sort()).toEqual([
      "good.txt",
      "new.txt",
    ]);
  });
});

describe("saving the memo", () => {
  test("every file hashed in an instance is saved, with its stat", () => {
    const { root, store, memoPath } = workspace({
      "a.txt": "A",
      "b.txt": "BB",
    });
    const memo = createFreshnessMemo(store);
    expect(memo.fileSha256(root, "a.txt")).toBe(sha("A"));
    expect(memo.fileSha256(root, "b.txt")).toBe(sha("BB"));
    memo.save();
    expect(readMemo(memoPath)).toStrictEqual({
      version: 1,
      files: {
        "a.txt": rowFor(path.join(root, "a.txt"), sha("A")),
        "b.txt": rowFor(path.join(root, "b.txt"), sha("BB")),
      },
    });
  });

  test("nothing is written when no file was hashed or every row hit", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "A" });
    createFreshnessMemo(store).save();
    expect(fs.existsSync(memoPath)).toBe(false);

    const planted = JSON.stringify({
      version: 1,
      files: { "a.txt": rowFor(path.join(root, "a.txt")) },
    });
    plantMemo(memoPath, JSON.parse(planted).files);
    const memo = createFreshnessMemo(store);
    expect(memo.fileSha256(root, "a.txt")).toBe("planted");
    memo.save();
    expect(fs.readFileSync(memoPath, "utf8")).toBe(planted);
  });

  test("a second save without new hashes writes nothing", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "A" });
    const memo = createFreshnessMemo(store);
    memo.fileSha256(root, "a.txt");
    memo.save();
    expect(fs.existsSync(memoPath)).toBe(true);
    fs.rmSync(memoPath);
    memo.save();
    expect(fs.existsSync(memoPath)).toBe(false);
  });

  test("only the newest 50000 rows are kept", () => {
    const { root, store, memoPath } = workspace({ "real.txt": "R" });
    const filler: Record<string, Row> = {};
    for (let i = 0; i < 50_000; i++)
      filler[`old/${i}`] = {
        mtimeMs: 1,
        ctimeMs: 1,
        size: 1,
        ino: 1,
        sha256: "x",
      };
    plantMemo(memoPath, filler);
    const memo = createFreshnessMemo(store);
    memo.fileSha256(root, "real.txt");
    memo.save();
    const keys = Object.keys(readMemo(memoPath).files);
    expect(keys).toHaveLength(50_000);
    expect(keys[0]).toBe("old/1");
    expect(keys.at(-1)).toBe("real.txt");
  });

  test("exactly 50000 rows are all kept", () => {
    const { root, store, memoPath } = workspace({ "real.txt": "R" });
    const filler: Record<string, Row> = {};
    for (let i = 0; i < 49_999; i++)
      filler[`old/${i}`] = {
        mtimeMs: 1,
        ctimeMs: 1,
        size: 1,
        ino: 1,
        sha256: "x",
      };
    plantMemo(memoPath, filler);
    const memo = createFreshnessMemo(store);
    memo.fileSha256(root, "real.txt");
    memo.save();
    const keys = Object.keys(readMemo(memoPath).files);
    expect(keys).toHaveLength(50_000);
    expect(keys[0]).toBe("old/0");
  });

  describe("when the write fails", () => {
    const spies: Array<{ mockRestore(): void }> = [];
    afterEach(() => {
      for (const spy of spies.splice(0)) spy.mockRestore();
    });

    test("save leaves no temporary file and does not throw", () => {
      const { root, store, memoPath } = workspace({ "a.txt": "A" });
      const memo = createFreshnessMemo(store);
      memo.fileSha256(root, "a.txt");
      spies.push(
        spyOn(fs, "renameSync").mockImplementation(() => {
          throw new Error("rename denied");
        }),
      );
      expect(() => memo.save()).not.toThrow();
      expect(fs.readdirSync(store)).toEqual([]);
      expect(fs.existsSync(memoPath)).toBe(false);
    });

    test("a store that vanished does not make save throw", () => {
      const { root, store } = workspace({ "a.txt": "A" });
      const memo = createFreshnessMemo(store);
      memo.fileSha256(root, "a.txt");
      fs.rmSync(store, { recursive: true });
      expect(() => memo.save()).not.toThrow();
      expect(fs.existsSync(store)).toBe(false);
    });
  });
});

describe("one answer per path and instance", () => {
  const spies: Array<{ mockRestore(): void }> = [];
  afterEach(() => {
    for (const spy of spies.splice(0)) spy.mockRestore();
  });

  test("a hashed file keeps its first answer", () => {
    const { root, store } = workspace({ "a.txt": "A" });
    const memo = createFreshnessMemo(store);
    expect(memo.fileSha256(root, "a.txt")).toBe(sha("A"));
    fs.writeFileSync(path.join(root, "a.txt"), "changed");
    expect(memo.fileSha256(root, "a.txt")).toBe(sha("A"));
  });

  test("a row hit keeps its answer", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "A" });
    plantMemo(memoPath, { "a.txt": rowFor(path.join(root, "a.txt")) });
    const memo = createFreshnessMemo(store);
    expect(memo.fileSha256(root, "a.txt")).toBe("planted");
    fs.writeFileSync(path.join(root, "a.txt"), "changed");
    expect(memo.fileSha256(root, "a.txt")).toBe("planted");
  });

  test("a missing file stays missing", () => {
    const { root, store } = workspace();
    const memo = createFreshnessMemo(store);
    expect(memo.fileSha256(root, "later.txt")).toBeNull();
    fs.writeFileSync(path.join(root, "later.txt"), "now");
    expect(memo.fileSha256(root, "later.txt")).toBeNull();
  });

  test("a directory stays a non-file", () => {
    const { root, store } = workspace({ "d/x.txt": "x" });
    const memo = createFreshnessMemo(store);
    expect(memo.fileSha256(root, "d")).toBeNull();
    fs.rmSync(path.join(root, "d"), { recursive: true });
    fs.writeFileSync(path.join(root, "d"), "now a file");
    expect(memo.fileSha256(root, "d")).toBeNull();
  });

  test("a file that cannot be read has no hash, and stays without one", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "A" });
    const memo = createFreshnessMemo(store);
    const read = spyOn(fs, "readFileSync").mockImplementation(((
      file: fs.PathOrFileDescriptor,
    ) => {
      if (String(file).endsWith("a.txt")) throw new Error("EACCES");
      return Buffer.from("");
    }) as typeof fs.readFileSync);
    spies.push(read);
    expect(memo.fileSha256(root, "a.txt")).toBeNull();
    read.mockRestore();
    expect(memo.fileSha256(root, "a.txt")).toBeNull();
    memo.save();
    expect(fs.existsSync(memoPath)).toBe(false);
  });
});

describe("confirmSourceNewerReasons saves the memo", () => {
  test("a confirmed file's hash is remembered in the store", () => {
    const { root, store, memoPath } = workspace({ "a.txt": "A" });
    fs.writeFileSync(
      path.join(store, "sync-cache.json"),
      JSON.stringify({ version: 2, hashes: { "a.txt": sha("A") } }),
    );
    const result = confirmSourceNewerReasons(root, store, [
      { code: "indexed_source_newer", path: "a.txt" },
    ]);
    expect(result.dropped).toHaveLength(1);
    expect(Object.keys(readMemo(memoPath).files)).toEqual(["a.txt"]);
  });

  test("an explicit sync cache wins over the one on disk, null included", () => {
    const { root, store } = workspace({ "a.txt": "A" });
    fs.writeFileSync(
      path.join(store, "sync-cache.json"),
      JSON.stringify({ version: 2, hashes: { "a.txt": sha("other") } }),
    );
    const reason = [{ code: "indexed_source_newer", path: "a.txt" }];
    expect(
      confirmSourceNewerReasons(root, store, reason, {
        hashes: { "a.txt": sha("A") },
      }).dropped,
    ).toHaveLength(1);
    fs.writeFileSync(
      path.join(store, "sync-cache.json"),
      JSON.stringify({ version: 2, hashes: { "a.txt": sha("A") } }),
    );
    expect(
      confirmSourceNewerReasons(root, store, reason, null).dropped,
    ).toHaveLength(0);
  });
});

describe("readSyncCacheRecord", () => {
  test("reads the store's sync cache object, and nothing else", () => {
    const { store } = workspace();
    expect(readSyncCacheRecord(store)).toBeNull();
    const cache = path.join(store, "sync-cache.json");
    fs.writeFileSync(cache, "{broken");
    expect(readSyncCacheRecord(store)).toBeNull();
    fs.writeFileSync(cache, "[1]");
    expect(readSyncCacheRecord(store)).toBeNull();
    fs.writeFileSync(cache, JSON.stringify({ version: 2 }));
    expect(readSyncCacheRecord(store)).toEqual({ version: 2 });
  });
});

describe("missingCachedKbSourceReasons", () => {
  const shard = (name: string) => ({
    code: "relationship_source_missing",
    path: `.kb/relationships/${name}`,
    entityIds: [],
  });

  test("without a readable sync cache nothing is missing", () => {
    const { root, store } = workspace();
    expect(missingCachedKbSourceReasons(root, store)).toEqual([]);
    expect(missingCachedKbSourceReasons(root, store, new Set(), null)).toEqual(
      [],
    );
  });

  test("an explicit sync cache wins over the one on disk, null included", () => {
    const { root, store } = workspace();
    const cache = (name: string) =>
      JSON.stringify({
        relationshipHashes: { [`.kb/relationships/${name}`]: "h" },
      });
    fs.writeFileSync(path.join(store, "sync-cache.json"), cache("disk.yaml"));
    expect(
      missingCachedKbSourceReasons(
        root,
        store,
        new Set(),
        JSON.parse(cache("given.yaml")),
      ),
    ).toEqual([shard("given.yaml")]);
    expect(missingCachedKbSourceReasons(root, store, new Set(), null)).toEqual(
      [],
    );
  });

  test("a shard still on disk is not missing, and a backslash key is slashed", () => {
    const { root, store } = workspace({ ".kb/relationships/kept.yaml": "x" });
    fs.writeFileSync(
      path.join(store, "sync-cache.json"),
      JSON.stringify({
        relationshipHashes: {
          ".kb/relationships/kept.yaml": "h",
          ".kb\\relationships\\gone.yaml": "h",
        },
      }),
    );
    expect(missingCachedKbSourceReasons(root, store)).toEqual([
      shard("gone.yaml"),
    ]);
  });
});

describe("stale reason codes", () => {
  test("their values are part of the diagnostics contract", () => {
    expect(BRANCH_STORE_STALE).toBe("branch_store_stale");
    expect(UNTRACKED_REASON_CODE).toBe("untracked_authored_source");
    expect([...QUARANTINE_REASON_CODES].sort()).toEqual([
      "source_extraction_failed",
      "source_quarantined",
    ]);
  });
});

describe("staleStoreWarningNote wording", () => {
  test("without paths there is no location", () => {
    expect(staleStoreWarningNote(1)).toBe(
      "Note: KB store is stale (1 uncompiled change). Run `kibi sync` before relying on these results.",
    );
    expect(staleStoreWarningNote(0, [])).toBe(
      "Note: KB store is stale (0 uncompiled changes). Run `kibi sync` before relying on these results.",
    );
    expect(staleStoreWarningNote(2, ["", ""])).toBe(
      "Note: KB store is stale (2 uncompiled changes). Run `kibi sync` before relying on these results.",
    );
  });

  test("at most three distinct paths are named, with the remainder counted", () => {
    expect(staleStoreWarningNote(5, ["a", "a", "", "b", "c", "d", "e"])).toBe(
      "Note: KB store is stale (5 uncompiled changes (a, b, c (+2 more))). Run `kibi sync` before relying on these results.",
    );
    expect(staleStoreWarningNote(3, ["a", "b", "c"])).toBe(
      "Note: KB store is stale (3 uncompiled changes (a, b, c)). Run `kibi sync` before relying on these results.",
    );
    expect(staleStoreWarningNote(2, ["a", "a"])).toBe(
      "Note: KB store is stale (2 uncompiled changes (a (+1 more))). Run `kibi sync` before relying on these results.",
    );
  });

  test("untracked sources are worded by number", () => {
    const untracked = UNTRACKED_REASON_CODE;
    expect(staleStoreWarningNote(1, ["a"], [untracked])).toBe(
      "Note: 1 authored source is not tracked by Git (a) and ignored by sync, so what it declares is missing from the compiled KB. Stage it with `git add`, then run `kibi sync`.",
    );
    expect(staleStoreWarningNote(2, ["a", "b"], [untracked, untracked])).toBe(
      "Note: 2 authored sources are not tracked by Git (a, b) and ignored by sync, so what they declare are missing from the compiled KB. Stage them with `git add`, then run `kibi sync`.",
    );
  });

  test("untracked sources among other changes keep the sync advice", () => {
    expect(
      staleStoreWarningNote(
        3,
        ["a"],
        [UNTRACKED_REASON_CODE, "indexed_source_newer", "indexed_source_newer"],
      ),
    ).toBe(
      "Note: KB store is stale (3 uncompiled changes (a (+2 more))). Run `kibi sync` before relying on these results.",
    );
    expect(staleStoreWarningNote(1, ["a"], [])).toStartWith(
      "Note: KB store is stale",
    );
  });

  test("quarantined sources are worded by number, and non-string codes are ignored", () => {
    expect(staleStoreWarningNote(1, ["a"], ["source_quarantined", 7])).toBe(
      "Note: 1 source is quarantined (a) and missing from the compiled KB, so what it states may be absent from these results. `kibi sync` cannot lift a quarantine: fix the source as `kibi check` (kb_check) describes, then sync.",
    );
    expect(
      staleStoreWarningNote(
        3,
        ["a"],
        ["source_extraction_failed", "indexed_source_newer", null],
      ),
    ).toBe(
      "Note: KB store is stale (3 uncompiled changes (a (+2 more))), 1 of them quarantined. Run `kibi sync` for the others before relying on these results; `kibi sync` cannot lift a quarantine: fix the source as `kibi check` (kb_check) describes, then sync.",
    );
  });
});
