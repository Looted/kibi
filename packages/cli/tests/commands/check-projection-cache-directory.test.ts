import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { projectionCacheDirectory } from "../../src/commands/check.js";
import {
  type BranchResolverDeps,
  _setBranchResolverDepsForTests,
  resolveReadBranchAttachment,
} from "../../src/utils/branch-resolver.js";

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
beforeEach(() => {
  workspace = mkdtempSync(path.join(os.tmpdir(), "kibi-projection-dir-"));
  savedBranch = process.env.KIBI_BRANCH;
  Reflect.deleteProperty(process.env, "KIBI_BRANCH");
});
afterEach(() => {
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
    expect(directory).toBe((attachment as { storePath: string }).storePath);
    expect(directory).toContain(path.join(".kb", "branches"));
  });

  test("is none for an explicit store", () => {
    git({ [SHOW]: "main", [POINTS]: "main\n", [VERIFY]: HEAD });
    expect(
      projectionCacheDirectory(workspace, { kbPath: "/tmp/store" }),
    ).toBeUndefined();
  });

  test("is none for the read-only snapshot of a detached checkout", () => {
    git({ [SHOW]: "", [POINTS]: "a\nb\n", [VERIFY]: `${HEAD}\n` });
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
