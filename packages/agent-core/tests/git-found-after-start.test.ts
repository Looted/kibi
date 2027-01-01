import { afterEach, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { execFileSync } from "node:child_process";
import { overrideGitLookup } from "../src/git-executable.js";
import { guardedChangeSince } from "../src/level-guard.js";

const git = Bun.which("git") as string;
const savedPath = process.env.PATH;
const roots: string[] = [];

afterEach(() => {
  overrideGitLookup({});
  process.env.PATH = savedPath;
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function tempRoot(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-git-late-"));
  roots.push(root);
  return root;
}

test("the level guard finds a Git installed after the host started", () => {
  const root = tempRoot();
  const run = (...args: string[]) =>
    execFileSync(git, ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
      cwd: root,
    });
  run("init", "-q", "-b", "main");
  mkdirSync(path.join(root, ".kb"));
  const level = (value: string) =>
    writeFileSync(
      path.join(root, "package.json"),
      JSON.stringify({ name: "app", kibi: { level: value } }),
    );
  level("test");
  run("add", "-A");
  run("-c", "commit.gpgsign=false", "commit", "-qm", "init");
  level("remember");

  process.env.PATH = tempRoot();
  overrideGitLookup({ locations: () => [] });
  expect(guardedChangeSince(root, "package.json", undefined)).toBeUndefined();

  overrideGitLookup({ locations: () => [git] });
  expect(guardedChangeSince(root, "package.json", undefined)).toMatchObject({
    kind: "level",
    from: "test",
    to: "remember",
  });
});
