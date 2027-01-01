import { afterEach, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { overrideGitLookup } from "@getkibi/agent-core/git-executable";

import { main } from "../src/agent-plugin-hook-runner";

const roots: string[] = [];
const savedPath = process.env.PATH;
const stdin = Object.getOwnPropertyDescriptor(process, "stdin");

function tempRoot(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-git-entry-"));
  roots.push(root);
  return root;
}

afterEach(() => {
  overrideGitLookup({});
  process.env.PATH = savedPath;
  if (stdin) Object.defineProperty(process, "stdin", stdin);
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

test("a hook run finds an installed Git that is not on PATH", async () => {
  const installed = tempRoot();
  const git = path.join(installed, "git");
  writeFileSync(git, "#!/bin/sh\necho git version 9.9.9\n", { mode: 0o755 });
  overrideGitLookup({ locations: () => [git] });
  const empty = tempRoot();
  process.env.PATH = empty;
  Object.defineProperty(process, "stdin", {
    configurable: true,
    value: Readable.from(["{}"]),
  });
  const out = spyOn(process.stdout, "write").mockImplementation(() => true);
  try {
    await main();
  } finally {
    out.mockRestore();
  }
  expect(process.env.PATH).toBe(`${empty}${path.delimiter}${installed}`);
});
