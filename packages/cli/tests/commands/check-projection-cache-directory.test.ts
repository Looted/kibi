import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { projectionCacheDirectory } from "../../src/commands/check.js";
import { projectionCacheLocation } from "../../src/traceability/projection-cache.js";
import {
  type BranchResolverDeps,
  DETACHED_SNAPSHOT_KB_BRANCH,
  _setBranchResolverDepsForTests,
  resolveReadBranchAttachment,
} from "../../src/utils/branch-resolver.js";
import { ensureBranchStoreManifest } from "../../src/utils/branch-store-locator.js";

const HEAD = "0123456789abcdef0123456789abcdef01234567";
const SHOW = "git branch --show-current";
const POINTS = "git branch --points-at HEAD --format=%(refname:short)";
const VERIFY = "git rev-parse --verify HEAD";

function git(answers: Record<string, string>): void {
  const answer = (command: string) => {
    if (command.startsWith("git check-ref-format --branch")) return "";
    const value = answers[command];
    if (value === undefined) throw new Error(`unexpected ${command}`);
    return value;
  };
  _setBranchResolverDepsForTests({
    execSync: ((command: string) =>
      answer(command)) as BranchResolverDeps["execSync"],
    execFileSync: ((file: string, args: string[]) =>
      answer([file, ...args].join(" "))) as BranchResolverDeps["execFileSync"],
  });
}

let workspace = "";
let savedBranch: string | undefined;
let savedCacheHome: string | undefined;
let cacheHome = "";
beforeEach(() => {
  workspace = mkdtempSync(path.join(os.tmpdir(), "kibi-projection-dir-"));
  cacheHome = path.join(workspace, "cache-home");
  savedCacheHome = process.env.XDG_CACHE_HOME;
  process.env.XDG_CACHE_HOME = cacheHome;
  savedBranch = process.env.KIBI_BRANCH;
  Reflect.deleteProperty(process.env, "KIBI_BRANCH");
});
afterEach(() => {
  if (savedCacheHome === undefined)
    Reflect.deleteProperty(process.env, "XDG_CACHE_HOME");
  else process.env.XDG_CACHE_HOME = savedCacheHome;
  _setBranchResolverDepsForTests({});
  if (savedBranch === undefined)
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
  else process.env.KIBI_BRANCH = savedBranch;
  rmSync(workspace, { recursive: true, force: true });
});

describe("projectionCacheDirectory", () => {
  test("is the attached branch's store directory", () => {
    git({ [SHOW]: "main", [POINTS]: "main\n", [VERIFY]: HEAD });
    const attachment = resolveReadBranchAttachment(workspace);
    const directory = projectionCacheDirectory(workspace, { branch: "main" });
    const store = (attachment as { storePath: string }).storePath;
    // The cache is outside the branch store, which the gate leaves alone.
    expect(directory).toBeUndefined();
    ensureBranchStoreManifest(workspace, "main");
    const located = projectionCacheDirectory(workspace, { branch: "main" });
    expect(located).toBe(projectionCacheLocation(store));
    expect(
      located?.startsWith(path.join(cacheHome, "kibi", "projection")),
    ).toBe(true);
    expect(located?.startsWith(store)).toBe(false);
  });

  test("is none for an explicit store", () => {
    git({ [SHOW]: "main", [POINTS]: "main\n", [VERIFY]: HEAD });
    // The attached branch has a store, so only the explicit store rules it out.
    ensureBranchStoreManifest(workspace, "main");
    expect(
      projectionCacheDirectory(workspace, { kbPath: "/tmp/store" }),
    ).toBeUndefined();
  });

  test("is none for the read-only snapshot of a detached checkout", () => {
    git({ [SHOW]: "", [POINTS]: "a\nb\n", [VERIFY]: `${HEAD}\n` });
    // The snapshot's store exists, so only its read-only mode rules it out.
    ensureBranchStoreManifest(workspace, DETACHED_SNAPSHOT_KB_BRANCH);
    const attachment = resolveReadBranchAttachment(workspace);
    expect((attachment as { readOnly?: unknown }).readOnly).toBeDefined();
    expect(
      projectionCacheDirectory(workspace, { branch: "kibi-internal/x" }),
    ).toBeUndefined();
  });

  test("is none when no branch store can be resolved", () => {
    git({ [SHOW]: "main", [POINTS]: "main\n", [VERIFY]: HEAD });
    process.env.KIBI_BRANCH = "kibi-internal/reserved";
    expect(
      projectionCacheDirectory(workspace, { branch: "main" }),
    ).toBeUndefined();
  });
});
