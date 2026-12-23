import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  canonicalizeWorkspacePath,
  toWorkspacePath,
} from "../src/path-policy.js";

const tempDirs: string[] = [];

function workspaceWith(marker: ".git" | ".kb"): string {
  const outer = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-nested-paths-"));
  tempDirs.push(outer);
  fs.mkdirSync(path.join(outer, ".kb"));
  fs.writeFileSync(path.join(outer, ".kb", "manifest.json"), "{}");
  const nested = path.join(outer, "nested");
  fs.mkdirSync(path.join(nested, "src"), { recursive: true });
  if (marker === ".git") {
    fs.writeFileSync(path.join(nested, ".git"), "gitdir: elsewhere\n");
  } else {
    fs.mkdirSync(path.join(nested, ".kb"));
    fs.writeFileSync(path.join(nested, ".kb", "manifest.json"), "{}");
  }
  return outer;
}

afterEach(() => {
  for (const dir of tempDirs.splice(0)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("hook paths and nested checkouts", () => {
  for (const marker of [".git", ".kb"] as const) {
    test(`hook paths below a nested ${marker} boundary are not workspace paths`, () => {
      const outer = workspaceWith(marker);

      expect(toWorkspacePath(outer, "nested/src/a.ts")).toBeUndefined();
      expect(
        canonicalizeWorkspacePath(outer, {
          rawPath: path.join(outer, "nested", "src", "a.ts"),
        }),
      ).toBeUndefined();
      expect(toWorkspacePath(outer, "src/a.ts")?.relative).toBe("src/a.ts");
    });
  }

  test.skipIf(process.platform === "win32")(
    "a path that a symlink leads out of the workspace is not a workspace path",
    () => {
      const outer = workspaceWith(".git");
      const elsewhere = fs.mkdtempSync(
        path.join(os.tmpdir(), "kibi-nested-elsewhere-"),
      );
      tempDirs.push(elsewhere);
      fs.symlinkSync(elsewhere, path.join(outer, "linked"));

      expect(toWorkspacePath(outer, "linked/a.ts")).toBeUndefined();
    },
  );
});
