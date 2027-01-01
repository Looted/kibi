import { afterEach, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { overrideGitLookup } from "@getkibi/agent-core/git-executable";

import kibiOpencodePlugin from "../src/plugin";
import { resolveCurrentBranch } from "../src/plugin-startup";

const roots: string[] = [];
const savedPath = process.env.PATH;

function tempRoot(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-git-entry-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  overrideGitLookup({});
  process.env.PATH = savedPath;
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

test("loading the plugin finds an installed Git that is not on PATH", async () => {
  const installed = tempRoot();
  const git = path.join(installed, "git");
  writeFileSync(git, "#!/bin/sh\necho git version 9.9.9\n", { mode: 0o755 });
  overrideGitLookup({ locations: () => [git] });
  const empty = tempRoot();
  process.env.PATH = empty;
  const workspace = tempRoot();
  mkdirSync(path.join(workspace, ".kb"));
  writeFileSync(path.join(workspace, ".kb", "manifest.json"), "{}");
  await kibiOpencodePlugin({
    directory: workspace,
    worktree: workspace,
  } as never);
  expect(process.env.PATH).toBe(`${empty}${path.delimiter}${installed}`);
});

test("outside a Kibi project loading the plugin leaves PATH alone", async () => {
  const installed = tempRoot();
  const git = path.join(installed, "git");
  writeFileSync(git, "#!/bin/sh\necho git version 9.9.9\n", { mode: 0o755 });
  overrideGitLookup({ locations: () => [git] });
  const empty = tempRoot();
  const workspace = tempRoot();
  mkdirSync(path.join(workspace, ".git"));
  process.env.PATH = empty;
  await kibiOpencodePlugin({
    directory: workspace,
    worktree: workspace,
  } as never);
  expect(process.env.PATH).toBe(empty);
});

test("the branch is read with a Git installed after the host started", () => {
  const git = Bun.which("git") as string;
  const workspace = tempRoot();
  mkdirSync(path.join(workspace, ".kb"));
  writeFileSync(path.join(workspace, ".kb", "manifest.json"), "{}");
  execFileSync(git, ["init", "-q", "-b", "topic", workspace]);
  process.env.PATH = tempRoot();
  overrideGitLookup({ locations: () => [git] });
  expect(resolveCurrentBranch(workspace)).toBe("topic");
  expect(process.env.PATH).toEndWith(path.dirname(git));
});

test("the branch comes from the repository's files only where Git cannot be found", () => {
  const git = Bun.which("git") as string;
  const workspace = tempRoot();
  mkdirSync(path.join(workspace, ".kb"));
  writeFileSync(path.join(workspace, ".kb", "manifest.json"), "{}");
  execFileSync(git, ["init", "-q", "-b", "topic", workspace]);
  // Git is there and refuses this repository: its files are not read.
  const config = path.join(workspace, ".git", "config");
  const readable = readFileSync(config, "utf8");
  writeFileSync(config, "[core\n");
  expect(resolveCurrentBranch(workspace)).toBe("unknown");
  writeFileSync(config, readable);
  process.env.PATH = tempRoot();
  overrideGitLookup({ locations: () => [] });
  expect(resolveCurrentBranch(workspace)).toBe("topic");
  rmSync(path.join(workspace, ".git", "HEAD"));
  expect(resolveCurrentBranch(workspace)).toBe("unknown");
});
