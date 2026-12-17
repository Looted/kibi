import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  SYNC_CACHE_VERSION,
  SYNC_COMPILER_FINGERPRINT,
  toCacheKey,
} from "../../src/commands/sync/cache.js";
import {
  commitInventoryDemand,
  syncInventoryDemand,
} from "../../src/commands/sync/inventory-demand.js";
import { ensureBranchStoreManifest } from "../../src/utils/branch-store-locator.js";

const SOURCE = ".kb/requirements/REQ-NEW.md";

let root: string;

// The proof workflow sets KIBI_BRANCH for its own checkout; these temp
// repositories attach by their own Git branch.
const hostBranch = process.env.KIBI_BRANCH;

function git(...args: string[]): void {
  execFileSync(
    "git",
    [
      "-c",
      "user.email=t@example.com",
      "-c",
      "user.name=T",
      "-c",
      "commit.gpgsign=false",
      "-C",
      root,
      ...args,
    ],
    { stdio: "pipe" },
  );
}

function writeCache(branch: string, cache: Record<string, unknown>): void {
  const store = ensureBranchStoreManifest(root, branch);
  writeFileSync(
    path.join(store, "sync-cache.json"),
    JSON.stringify({
      version: SYNC_CACHE_VERSION,
      compilerFingerprint: SYNC_COMPILER_FINGERPRINT,
      hashes: {},
      seenAt: {},
      semanticHashes: {},
      semanticContracts: {},
      ...cache,
    }),
  );
}

const key = () => toCacheKey(root, path.join(root, SOURCE));

beforeEach(() => {
  Reflect.deleteProperty(process.env, "KIBI_BRANCH");
  root = mkdtempSync(path.join(os.tmpdir(), "kibi-inventory-demand-"));
  git("init", "-q", "-b", "main");
  writeFileSync(path.join(root, "README.md"), "x\n");
  git("add", "README.md");
  git("commit", "-q", "-m", "init");
  mkdirSync(path.join(root, ".kb/requirements"), { recursive: true });
  writeFileSync(path.join(root, SOURCE), "req\n");
});

afterEach(() => {
  if (hostBranch !== undefined) process.env.KIBI_BRANCH = hostBranch;
  rmSync(root, { recursive: true, force: true });
});

describe("syncInventoryDemand", () => {
  test("demands nothing outside a Git branch", () => {
    const outside = mkdtempSync(path.join(os.tmpdir(), "kibi-no-git-"));
    try {
      expect(syncInventoryDemand(outside)(SOURCE, "h")).toBe(false);
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  test("a first compilation takes every source into its baseline", () => {
    expect(syncInventoryDemand(root)(SOURCE, "h")).toBe(false);
  });

  test("a staged new source demands one once another branch store has synced", () => {
    writeCache("other", { hashes: { "elsewhere.md": "e" } });
    git("add", SOURCE);
    expect(syncInventoryDemand(root)(SOURCE, "h")).toBe(true);
  });

  test("an unstaged source stays in the baseline even then", () => {
    writeCache("other", { hashes: { "elsewhere.md": "e" } });
    expect(syncInventoryDemand(root)(SOURCE, "h")).toBe(false);
  });

  test("a cache from another compiler contract is discarded, as sync discards it", () => {
    writeCache("main", {
      compilerFingerprint: "older",
      hashes: { "elsewhere.md": "e" },
    });
    expect(syncInventoryDemand(root)(SOURCE, "h")).toBe(false);
  });

  test("a source the store compiled keeps its legacy treatment while its prose is unchanged", () => {
    writeCache("main", {
      hashes: { [key()]: "f" },
      semanticHashes: { [key()]: "h" },
      semanticContracts: { [key()]: false },
    });
    const demand = syncInventoryDemand(root);
    expect(demand(SOURCE, "h")).toBe(false);
    expect(demand(SOURCE, "changed")).toBe(true);
  });

  test("a source the store does not hold is new authoring", () => {
    writeCache("main", { hashes: { "elsewhere.md": "e" } });
    expect(syncInventoryDemand(root)(SOURCE, "h")).toBe(true);
  });

  test("a source that failed extraction is judged by its last compilation", () => {
    writeCache("main", {
      hashes: { "elsewhere.md": "e" },
      extractionFailures: {
        [key()]: { hash: "x", message: "m", semanticHash: "h" },
      },
    });
    const demand = syncInventoryDemand(root);
    expect(demand(SOURCE, "h")).toBe(false);
    expect(demand(SOURCE, "changed")).toBe(true);
  });
});

describe("commitInventoryDemand", () => {
  const compiled = () =>
    writeCache("main", {
      hashes: { [key()]: "f" },
      semanticHashes: { [key()]: "h" },
      semanticContracts: { [key()]: false },
    });

  test("demands an inventory of a requirement HEAD does not contain, though the store compiled it", () => {
    compiled();
    // Sync would accept it; the staged gate would not.
    expect(syncInventoryDemand(root)(SOURCE, "h")).toBe(false);
    expect(commitInventoryDemand(root)(SOURCE, "h")).toBe(true);
    git("add", SOURCE);
    expect(commitInventoryDemand(root)(SOURCE, "h")).toBe(true);
  });

  test("leaves a committed requirement to sync's own rule", () => {
    compiled();
    git("add", SOURCE);
    git("commit", "-q", "-m", "req");
    const demand = commitInventoryDemand(root);
    expect(demand(SOURCE, "h")).toBe(false);
    expect(demand(SOURCE, "changed")).toBe(true);
  });

  test("a requirement HEAD holds in the legacy layout is the one the migration moved", () => {
    compiled();
    mkdirSync(path.join(root, "documentation/requirements"), {
      recursive: true,
    });
    writeFileSync(
      path.join(root, "documentation/requirements/REQ-NEW.md"),
      "req\n",
    );
    git("add", "documentation");
    git("commit", "-q", "-m", "legacy layout");
    const demand = commitInventoryDemand(root);
    // Moved, not new: sync's own rule applies.
    expect(demand(SOURCE, "h")).toBe(false);
    // A requirement of another name is new.
    expect(demand(".kb/requirements/REQ-OTHER.md", "h")).toBe(true);
  });

  test("a repository without a commit has no HEAD to be new against", () => {
    const fresh = mkdtempSync(path.join(os.tmpdir(), "kibi-no-head-"));
    try {
      execFileSync("git", ["init", "-q", "-b", "main"], { cwd: fresh });
      expect(commitInventoryDemand(fresh)(SOURCE, "h")).toBe(false);
    } finally {
      rmSync(fresh, { recursive: true, force: true });
    }
  });
});
