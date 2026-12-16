import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import {
  confirmMetaFreshness,
  confirmSourceNewerReasons,
  staleStoreWarningNote,
} from "../../src/utils/content-freshness.js";

/**
 * A store compiled before an untracked, upsert-only `.kb/symbols.yaml` was
 * ever visible to sync has no hash for that manifest nor for the code files
 * its symbols reference. The coordinate artifact still records each symbol's
 * source hash, and that evidence alone confirms an mtime-only reason.
 */

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

const SOURCE = "src/export.ts";
const SOURCE_BYTES = "export function exportReport() {\n  return 'csv';\n}\n";

function workspace(coordinateHash: string | null): {
  root: string;
  store: string;
} {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-content-freshness-"));
  roots.push(root);
  const store = path.join(root, ".kb", "branches", "main");
  mkdirSync(store, { recursive: true });
  mkdirSync(path.join(root, "src"), { recursive: true });
  writeFileSync(path.join(root, SOURCE), SOURCE_BYTES);
  writeFileSync(
    path.join(root, ".kb", "symbols.yaml"),
    `symbols:\n  - id: SYM-demo-export-report\n    title: exportReport\n    sourceFile: ${SOURCE}\n`,
  );
  // Markdown only: the manifest and the code file have no cached hash.
  writeFileSync(
    path.join(store, "sync-cache.json"),
    JSON.stringify({
      version: 2,
      hashes: { ".kb/requirements/REQ-demo-export.md": sha256("req") },
      seenAt: {},
    }),
  );
  if (coordinateHash !== null) {
    writeFileSync(
      path.join(root, ".kb", "symbol-coordinates.yaml"),
      [
        "version: 2",
        "coordinates:",
        "  abc123:",
        `    identityHash: ${sha256("identity")}`,
        `    sourceHash: ${coordinateHash}`,
        `    sourceFile: ${SOURCE}`,
        "    sourceLine: 1",
        "",
      ].join("\n"),
    );
  }
  return { root, store };
}

const reason = {
  code: "indexed_source_newer",
  path: SOURCE,
  entityIds: ["SYM-demo-export-report"],
};

describe("confirmSourceNewerReasons", () => {
  test("drops a reason whose file matches the coordinate artifact's source hash although the manifest was never hashed", () => {
    const { root, store } = workspace(sha256(SOURCE_BYTES));
    expect(confirmSourceNewerReasons(root, store, [reason])).toEqual({
      kept: [],
      dropped: [reason],
    });
  });

  test("keeps the reason when the file no longer matches the recorded source hash", () => {
    const { root, store } = workspace(sha256("an older version\n"));
    expect(confirmSourceNewerReasons(root, store, [reason])).toEqual({
      kept: [reason],
      dropped: [],
    });
  });

  test("keeps the reason when neither the cache nor the coordinates record evidence", () => {
    const { root, store } = workspace(null);
    expect(confirmSourceNewerReasons(root, store, [reason])).toEqual({
      kept: [reason],
      dropped: [],
    });
  });
});

describe("confirmMetaFreshness", () => {
  // The meta block kb_graph, kb_find_gaps and kb_coverage return.
  const meta = (store: string) => ({
    kbPath: store,
    syncState: "stale",
    dirty: true,
    staleReasons: [reason],
    staleReasonCount: 1,
    staleReasonsTruncated: false,
  });

  test("a checkout that changed no byte leaves a reporting payload fresh", () => {
    const { root, store } = workspace(sha256(SOURCE_BYTES));
    const confirmed = confirmMetaFreshness(
      { nodes: [], meta: meta(store) },
      root,
    );
    expect(confirmed.meta).toEqual({
      kbPath: store,
      syncState: "fresh",
      dirty: false,
      staleReasons: [],
      staleReasonCount: 0,
      staleReasonsTruncated: false,
    });
    expect(confirmed.nodes).toEqual([]);
  });

  test("a changed file keeps the payload stale, and a payload without meta is returned as is", () => {
    const { root, store } = workspace(sha256("an older version\n"));
    const payload = { nodes: [], meta: meta(store) };
    expect(confirmMetaFreshness(payload, root)).toBe(payload);
    const bare: { nodes: string[]; meta?: Record<string, unknown> } = {
      nodes: [],
    };
    expect(confirmMetaFreshness(bare, root)).toBe(bare);
  });
});

describe("staleStoreWarningNote", () => {
  test("advises a sync for a source that only needs compiling", () => {
    expect(staleStoreWarningNote(2, [".kb/a.md", ".kb/b.md"])).toBe(
      "Note: KB store is stale (2 uncompiled changes (.kb/a.md, .kb/b.md)). Run `kibi sync` before relying on these results.",
    );
    expect(
      staleStoreWarningNote(1, [".kb/a.md"], ["indexed_source_newer"]),
    ).toStartWith("Note: KB store is stale (1 uncompiled change");
  });

  test("never sends a quarantined source to a sync that cannot lift it", () => {
    const only = staleStoreWarningNote(
      1,
      [".kb/a.md"],
      ["source_extraction_failed"],
    );
    expect(only).toContain("1 source is quarantined (.kb/a.md)");
    expect(only).toContain("`kibi sync` cannot lift a quarantine");
    expect(only).not.toContain("Run `kibi sync`");
    const several = staleStoreWarningNote(
      2,
      [".kb/a.md", ".kb/b.md"],
      ["source_quarantined", "source_quarantined"],
    );
    expect(several).toContain("2 sources are quarantined");
    const mixed = staleStoreWarningNote(
      3,
      [".kb/a.md"],
      ["source_quarantined", "indexed_source_newer", "x"],
    );
    expect(mixed).toContain("1 of them quarantined");
    expect(mixed).toContain("Run `kibi sync` for the others");
    expect(mixed).toContain("cannot lift a quarantine");
  });

  test("tells the person to stage an authored file Git does not track", () => {
    expect(
      staleStoreWarningNote(1, [".kb/a.md"], ["untracked_authored_source"]),
    ).toBe(
      "Note: 1 authored source is not tracked by Git (.kb/a.md) and ignored by sync, so what it declares is missing from the compiled KB. Stage it with `git add`, then run `kibi sync`.",
    );
    expect(
      staleStoreWarningNote(
        2,
        [],
        ["untracked_authored_source", "untracked_authored_source"],
      ),
    ).toContain("2 authored sources are not tracked by Git");
  });
});
