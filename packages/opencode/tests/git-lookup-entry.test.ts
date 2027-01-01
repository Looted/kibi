import { afterEach, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { overrideGitLookup } from "@getkibi/agent-core/git-executable";

import kibiOpencodePlugin from "../src/plugin";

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
  await kibiOpencodePlugin({
    directory: workspace,
    worktree: workspace,
  } as never);
  expect(process.env.PATH).toBe(`${empty}${path.delimiter}${installed}`);
});
