// executable_for TEST-search-confidence-anchor
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { MAX_EDITED_FILES, editedFiles } from "../src/edited-files.js";

const roots: string[] = [];

function git(root: string, ...args: string[]): void {
  const done = Bun.spawnSync(
    ["git", "-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { cwd: root },
  );
  if (done.exitCode !== 0) throw new Error(`${done.stderr}`);
}

function write(root: string, file: string, text = "x\n"): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function directory(): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-edited-"));
  roots.push(root);
  return root;
}

let repo: string;

beforeAll(() => {
  repo = directory();
  git(repo, "init", "-q");
  for (const file of [
    "member/src/changed.ts",
    "member/src/staged.ts",
    "member/src/deleted.ts",
    "member/src/read.ts",
    "outside.ts",
  ])
    write(repo, file);
  write(repo, "member/.gitignore", "ignored.ts\n");
  git(repo, "add", "-A");
  git(repo, "commit", "-q", "-m", "base");
});

afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

describe("the files a search anchors on", () => {
  test("is empty in a clean tree and outside Git", async () => {
    expect(await editedFiles(repo)).toEqual([]);
    const plain = directory();
    write(plain, "a.ts");
    expect(await editedFiles(plain)).toEqual([]);
  });

  test("names the workspace's uncommitted edits from its own root", async () => {
    const member = path.join(repo, "member");
    write(repo, "member/src/staged.ts", "y\n");
    git(repo, "add", "member/src/staged.ts");
    write(repo, "member/src/changed.ts", "y\n");
    unlinkSync(path.join(member, "src", "deleted.ts"));
    write(repo, "member/src/new.ts");
    write(repo, "member/ignored.ts");
    write(repo, "member/.kb/requirements/REQ-a.md");
    write(repo, "outside.ts", "y\n");
    expect((await editedFiles(member)).sort()).toEqual([
      "src/changed.ts",
      "src/deleted.ts",
      "src/new.ts",
      "src/staged.ts",
    ]);
    expect((await editedFiles(member))[0]).toBe("src/staged.ts");
  });

  test("counts staged files before the first commit", async () => {
    const fresh = directory();
    git(fresh, "init", "-q");
    write(fresh, "a.ts");
    git(fresh, "add", "a.ts");
    write(fresh, "b.ts");
    expect(await editedFiles(fresh)).toEqual(["a.ts", "b.ts"]);
  });

  test("keeps at most the cap, tracked edits first", async () => {
    const many = directory();
    git(many, "init", "-q");
    write(many, "z.ts");
    git(many, "add", "z.ts");
    for (let at = 0; at < MAX_EDITED_FILES + 5; at += 1)
      write(many, `new/${at}.ts`);
    const files = await editedFiles(many);
    expect(MAX_EDITED_FILES).toBe(200);
    expect(files).toHaveLength(MAX_EDITED_FILES);
    expect(files[0]).toBe("z.ts");
  });
});
