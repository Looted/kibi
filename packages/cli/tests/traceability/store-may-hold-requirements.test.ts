import { afterEach, describe, expect, it } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { EVIDENCE_FLOOR_SCHEMA_VERSION } from "../../src/public/operations/evidence-floor.js";
import {
  collectStagedEvidenceFloorViolations,
  storeMayHoldRequirements,
} from "../../src/traceability/staged-evidence-floor.js";
import { branchStorePath } from "../../src/utils/branch-store-locator.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function workspace(
  hashes?: Record<string, string> | string,
  entityHashes: Record<string, string> = {},
) {
  const root = mkdtempSync(join(tmpdir(), "kibi-floor-hold-"));
  roots.push(root);
  const storePath = join(root, "store");
  mkdirSync(storePath);
  if (hashes !== undefined)
    writeFileSync(
      join(storePath, "sync-cache.json"),
      typeof hashes === "string"
        ? hashes
        : JSON.stringify({ version: 2, hashes, entityHashes }),
    );
  return {
    root,
    storePath,
    ask: (ids: string[], documentsRemoved = false) =>
      storeMayHoldRequirements({
        workspaceRoot: root,
        storePath,
        ids,
        documentsRemoved,
      }),
  };
}

describe("storeMayHoldRequirements", () => {
  it("rules out a requirement no synced document and no pending source names", () => {
    const w = workspace({ ".kb/requirements/REQ-old.md": "abc" });
    expect(w.ask(["REQ-new"])).toBe(false);
  });

  it("keeps a requirement a synced document is named for", () => {
    const w = workspace({ ".kb/requirements/REQ-old.md": "abc" });
    expect(w.ask(["REQ-old"])).toBe(true);
    expect(w.ask(["REQ-new", "REQ-old"])).toBe(true);
  });

  it("keeps everything while a pending source waits for its sync", () => {
    const w = workspace({ ".kb/requirements/REQ-old.md": "abc" });
    mkdirSync(join(w.root, ".kb", "recovery", "pending-sources"), {
      recursive: true,
    });
    expect(w.ask(["REQ-new"])).toBe(false);
    writeFileSync(
      join(w.root, ".kb", "recovery", "pending-sources", "REQ-new.json"),
      "{}",
    );
    expect(w.ask(["REQ-new"])).toBe(true);
  });

  it("reads the store again on every call, so a sync between two runs counts", () => {
    const w = workspace({ ".kb/requirements/REQ-old.md": "abc" });
    expect(w.ask(["REQ-new"])).toBe(false);
    writeFileSync(
      join(w.storePath, "sync-cache.json"),
      JSON.stringify({
        version: 2,
        hashes: { ".kb/requirements/REQ-new.md": "def" },
        entityHashes: { "REQ-new": "def" },
      }),
    );
    expect(w.ask(["REQ-new"])).toBe(true);
  });

  it("keeps everything when the change deletes or renames a document", () => {
    const w = workspace({ ".kb/requirements/REQ-old.md": "abc" });
    expect(w.ask(["REQ-new"], true)).toBe(true);
  });

  it("keeps a requirement whose document is not named for its id", () => {
    const w = workspace(
      { ".kb/requirements/key-expiry.md": "abc" },
      { "REQ-key-expiry": "def" },
    );
    expect(w.ask(["REQ-key-expiry"])).toBe(true);
    expect(w.ask(["REQ-other"])).toBe(false);
  });

  it("keeps everything when the cache is missing or unreadable", () => {
    expect(workspace().ask(["REQ-new"])).toBe(true);
    expect(workspace("{not json").ask(["REQ-new"])).toBe(true);
    expect(workspace('{"version":2}').ask(["REQ-new"])).toBe(true);
    expect(workspace('{"hashes":[]}').ask(["REQ-new"])).toBe(true);
    // A cache without entity ids cannot rule out a document named otherwise.
    expect(
      workspace('{"hashes":{".kb/requirements/a.md":"x"}}').ask(["REQ-new"]),
    ).toBe(true);
  });
});

describe("collectStagedEvidenceFloorViolations", () => {
  it("answers no findings for a store that cannot hold the changed requirements", async () => {
    const root = mkdtempSync(join(tmpdir(), "kibi-floor-skip-"));
    roots.push(root);
    const storePath = branchStorePath(root, "main");
    mkdirSync(storePath, { recursive: true });
    writeFileSync(
      join(storePath, "sync-cache.json"),
      JSON.stringify({ version: 2, hashes: {} }),
    );
    const ask = (documentsRemoved: boolean) =>
      collectStagedEvidenceFloorViolations({
        workspaceRoot: root,
        branch: "main",
        requirementIds: ["REQ-new"],
        schemaVersion: EVIDENCE_FLOOR_SCHEMA_VERSION,
        stagedEntities: [],
        rules: new Set(["evidence-floor"]),
        documentsRemoved,
      });
    // Nothing to judge, so the store is left alone.
    expect(await ask(false)).toEqual([]);
  });
});
