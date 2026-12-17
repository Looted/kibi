import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type SourceQuarantine,
  countBlockedRelationships,
  extractionQuarantine,
  formatQuarantine,
  inventoryQuarantine,
  inventoryRefusalMessage,
  pendingDriftQuarantine,
  pendingMissingQuarantine,
  quarantineCategory,
  quarantineHolds,
  quarantineRecord,
  readSourceQuarantine,
  sourceQuarantineReasons,
} from "../../../src/commands/sync/quarantine.js";
import { git } from "../../helpers/in-process-workspace.js";

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

function repository(): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-quarantine-"));
  roots.push(root);
  git(root, "init -q");
  return root;
}

function write(root: string, relative: string, content: string): string {
  const absolute = path.join(root, relative);
  mkdirSync(path.dirname(absolute), { recursive: true });
  writeFileSync(absolute, content);
  return createHash("sha256").update(content).digest("hex");
}

describe("quarantine records", () => {
  test("each cause names its code, the error and the fix", () => {
    const drift = pendingDriftQuarantine(".kb/a.md", "aaa", "bbb");
    expect(drift).toMatchObject({
      source: ".kb/a.md",
      code: "PENDING_SOURCE_HASH_DRIFT",
      hash: "bbb",
      receiptHash: "aaa",
      blockedRelationships: 0,
    });
    expect(drift.message).toContain("expected aaa, found bbb");
    expect(drift.fix).toContain("git add .kb/a.md");

    const missing = pendingMissingQuarantine(".kb/b.md", "ccc");
    expect(missing).toMatchObject({
      code: "PENDING_SOURCE_MISSING",
      receiptHash: "ccc",
    });
    expect(missing).not.toHaveProperty("hash");
    expect(missing.fix).toContain("kibi branch recover --apply");

    const none = inventoryQuarantine(".kb/c.md", ["one", "two"], true, "h");
    expect(none).toMatchObject({
      code: "INVENTORY_INGESTION_FAILED",
      hash: "h",
      message: "Proposition-complete ingestion failed: one; two.",
    });
    expect(none.fix).toContain("derives the inventory");
    expect(inventoryQuarantine(".kb/c.md", ["x"], false, "h").fix).toContain(
      "re-derive the drifted inventory",
    );

    const extraction = extractionQuarantine(".kb/d.md", "/status bad", "h");
    expect(extraction).toMatchObject({
      code: "SOURCE_EXTRACTION_FAILED",
      hash: "h",
    });
    expect(extraction.fix).toContain("kibi migrate --yes");
    expect(
      extractionQuarantine(".kb/d.md", "bad", undefined),
    ).not.toHaveProperty("hash");
  });

  test("the category is the one cause, or mixed", () => {
    expect(quarantineCategory([])).toBeUndefined();
    const a = extractionQuarantine(".kb/a.md", "m", "h");
    const b = extractionQuarantine(".kb/b.md", "m", "h");
    expect(quarantineCategory([a, b])).toBe("source_extraction_failed");
    expect(
      quarantineCategory([a, pendingMissingQuarantine(".kb/c.md", "x")]),
    ).toBe("mixed");
  });

  test("the cache record is keyed by source, in order, without the key inside", () => {
    const record = quarantineRecord([
      extractionQuarantine(".kb/b.md", "m", "h"),
      extractionQuarantine(".kb/a.md", "m", "h"),
    ]);
    expect(Object.keys(record)).toEqual([".kb/a.md", ".kb/b.md"]);
    expect(record[".kb/a.md"]).not.toHaveProperty("source");
  });

  test("the printed block lists each source with its blocked relationships", () => {
    expect(formatQuarantine([])).toEqual([]);
    const lines = formatQuarantine([
      {
        ...extractionQuarantine(".kb/a.md", "bad", "h"),
        blockedRelationships: 2,
      },
      extractionQuarantine(".kb/b.md", "bad", "h"),
    ]);
    expect(lines[0]).toBe(
      "2 source(s) quarantined: left out of the compiled KB, every other source compiled. kibi check blocks until each is fixed.",
    );
    expect(lines).toContain("  .kb/a.md [SOURCE_EXTRACTION_FAILED]");
    expect(lines).toContain("    Blocks 2 relationship(s) until it compiles.");
    expect(lines.filter((line) => line.includes("Blocks"))).toHaveLength(1);
  });

  test("blocked relationships are the distinct edges with an endpoint in the source", () => {
    const edge = { type: "relates_to", from: "A", to: "B" };
    expect(
      countBlockedRelationships(new Set(["B"]), [
        edge,
        { ...edge },
        { type: "relates_to", from: "B", to: "C" },
        { type: "relates_to", from: "X", to: "Y" },
      ]),
    ).toBe(2);
  });

  test("a validate-only refusal lists every requirement with the fix that fits", () => {
    const both = inventoryRefusalMessage(
      new Map([
        ["a.md", { id: "REQ-A", errors: ["missing"], uninventoried: true }],
        [
          "b.md",
          { id: "REQ-B", errors: ["drift", "more"], uninventoried: false },
        ],
      ]),
    );
    expect(both).toContain(
      "2 requirement(s) failed proposition-complete ingestion:",
    );
    expect(both).toContain(
      "  b.md: proposition-complete ingestion failed: drift; more.",
    );
    expect(both).toContain("REQ-A state(s) no inventory.");
    expect(both).not.toContain("REQ-B state(s)");
    expect(both).toContain("re-derive inventories that drifted");
    const onlyNone = inventoryRefusalMessage(
      new Map([["a.md", { id: "REQ-A", errors: ["x"], uninventoried: true }]]),
    );
    expect(onlyNone).not.toContain("re-derive inventories that drifted");
    const onlyDrift = inventoryRefusalMessage(
      new Map([["a.md", { id: "REQ-A", errors: ["x"], uninventoried: false }]]),
    );
    expect(onlyDrift).not.toContain("state(s) no inventory");
  });
});

describe("whether a recorded quarantine still holds", () => {
  test("a source quarantined for its bytes holds while those bytes are on disk", () => {
    const root = repository();
    const hash = write(root, ".kb/requirements/a.md", "one");
    const entry = extractionQuarantine(".kb/requirements/a.md", "m", hash);
    expect(quarantineHolds(root, entry.source, entry)).toBe(true);
    write(root, ".kb/requirements/a.md", "two");
    expect(quarantineHolds(root, entry.source, entry)).toBe(false);
    rmSync(path.join(root, ".kb/requirements/a.md"));
    expect(quarantineHolds(root, entry.source, entry)).toBe(false);
    // A directory where the file was cannot be hashed.
    mkdirSync(path.join(root, ".kb/requirements/a.md"));
    expect(quarantineHolds(root, entry.source, entry)).toBe(false);
  });

  test("a drifted pending source holds until Git tracks it or it matches its receipt", () => {
    const root = repository();
    write(root, ".kb/scenarios/p.md", "drifted");
    const entry = pendingDriftQuarantine(
      ".kb/scenarios/p.md",
      "0".repeat(64),
      "x",
    );
    expect(quarantineHolds(root, entry.source, entry)).toBe(true);
    const matching = pendingDriftQuarantine(
      ".kb/scenarios/p.md",
      createHash("sha256").update("drifted").digest("hex"),
      "x",
    );
    expect(quarantineHolds(root, matching.source, matching)).toBe(false);
    git(root, "add .kb/scenarios/p.md");
    expect(quarantineHolds(root, entry.source, entry)).toBe(false);
    rmSync(path.join(root, ".kb/scenarios/p.md"));
    expect(quarantineHolds(root, entry.source, entry)).toBe(false);
  });

  test("a missing pending source holds while the file is absent and untracked", () => {
    const root = repository();
    const entry = pendingMissingQuarantine(
      ".kb/scenarios/m.md",
      "0".repeat(64),
    );
    expect(quarantineHolds(root, entry.source, entry)).toBe(true);
    write(root, ".kb/scenarios/m.md", "back");
    expect(quarantineHolds(root, entry.source, entry)).toBe(false);
  });

  test("outside Git nothing is tracked, so a pending quarantine holds on the file alone", () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-quarantine-nogit-"));
    roots.push(root);
    const entry = pendingMissingQuarantine(
      ".kb/scenarios/m.md",
      "0".repeat(64),
    );
    expect(quarantineHolds(root, entry.source, entry)).toBe(true);
  });

  test("reading the cache keeps only what holds, in path order", () => {
    const root = repository();
    const store = path.join(root, "store");
    const hash = write(root, ".kb/requirements/b.md", "one");
    expect(readSourceQuarantine(root, store)).toEqual([]);
    expect(readSourceQuarantine(root, store, null)).toEqual([]);
    expect(readSourceQuarantine(root, store, {})).toEqual([]);
    const cache = {
      quarantined: {
        ".kb/requirements/gone.md": {
          code: "SOURCE_EXTRACTION_FAILED" as const,
          message: "m",
          fix: "f",
          hash: "x",
          blockedRelationships: 0,
        },
        ".kb/requirements/b.md": {
          code: "INVENTORY_INGESTION_FAILED" as const,
          message: "m",
          fix: "f",
          hash,
          blockedRelationships: 1,
        },
        ".kb/scenarios/a.md": {
          code: "PENDING_SOURCE_MISSING" as const,
          message: "m",
          fix: "f",
          receiptHash: "r",
          blockedRelationships: 0,
        },
      },
    };
    const held: SourceQuarantine[] = readSourceQuarantine(root, store, cache);
    expect(held.map(({ source }) => source)).toEqual([
      ".kb/requirements/b.md",
      ".kb/scenarios/a.md",
    ]);
    // The same cache read from the store's sync-cache.json.
    mkdirSync(store, { recursive: true });
    writeFileSync(path.join(store, "sync-cache.json"), JSON.stringify(cache));
    expect(readSourceQuarantine(root, store)).toHaveLength(2);
  });

  test("status reasons skip extraction failures, which have their own code", () => {
    const root = repository();
    const hash = write(root, ".kb/requirements/b.md", "one");
    const reasons = sourceQuarantineReasons(root, path.join(root, "store"), {
      quarantined: {
        ".kb/requirements/b.md": {
          code: "INVENTORY_INGESTION_FAILED",
          message: "stale claims",
          fix: "Run kibi migrate.",
          hash,
          blockedRelationships: 0,
        },
        ".kb/requirements/c.md": {
          code: "SOURCE_EXTRACTION_FAILED",
          message: "bad",
          fix: "f",
          hash,
          blockedRelationships: 0,
        },
      },
    });
    expect(reasons).toEqual([
      {
        code: "source_quarantined",
        path: ".kb/requirements/b.md",
        entityIds: [],
        errorCode: "INVENTORY_INGESTION_FAILED",
        detail: expect.stringContaining("stale claims"),
        remediation: "Run kibi migrate.",
        blocking: true,
      },
    ]);
  });
});
