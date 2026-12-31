import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { listCheckedFiles, main } from "../check-biome-staged.js";

const ROOT = path.resolve(import.meta.dir, "..", "..");
const SCRIPT = path.join(ROOT, "scripts", "check-biome-staged.ts");
const UNFORMATTED = "const   c=3\n";

// A Git hook running these tests exports GIT_DIR and GIT_INDEX_FILE, which
// would point the temporary repositories back at this checkout.
const gitVariables = Object.keys(process.env).filter((key) =>
  key.startsWith("GIT_"),
);
for (const key of gitVariables) delete process.env[key];

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

function git(cwd: string, ...args: string[]): void {
  const result = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (result.status !== 0) throw new Error(result.stderr);
}

function commit(cwd: string, files: Record<string, string>): void {
  for (const [file, body] of Object.entries(files)) {
    writeFileSync(path.join(cwd, file), body);
  }
  git(cwd, "add", "-A");
  git(cwd, "commit", "-qm", "change");
}

/**
 * A branch in the middle of a conflicted merge of `main`, which brought in a
 * file Biome rejects. The conflict is resolved and staged.
 */
function mergingRepository(resolution: string): string {
  const cwd = mkdtempSync(path.join(tmpdir(), "biome-staged-"));
  roots.push(cwd);
  git(cwd, "init", "-q", "-b", "main");
  git(cwd, "config", "user.email", "test@example.com");
  git(cwd, "config", "user.name", "Test");
  git(cwd, "config", "commit.gpgsign", "false");
  commit(cwd, { "biome.json": "{}\n", "shared.ts": "export const a = 1;\n" });
  git(cwd, "checkout", "-qb", "branch");
  commit(cwd, { "shared.ts": "export const a = 2;\n" });
  git(cwd, "checkout", "-q", "main");
  commit(cwd, { "shared.ts": "export const a = 3;\n", "debt.ts": UNFORMATTED });
  git(cwd, "checkout", "-q", "branch");
  spawnSync("git", ["merge", "main"], { cwd });
  writeFileSync(path.join(cwd, "shared.ts"), resolution);
  git(cwd, "add", "shared.ts");
  return cwd;
}

describe("the staged Biome check", () => {
  test("checks every staged file outside a merge", () => {
    const cwd = mergingRepository("export const a = 4;\n");
    git(cwd, "commit", "-qm", "merge");
    writeFileSync(path.join(cwd, "new.ts"), UNFORMATTED);
    git(cwd, "add", "new.ts");
    expect(listCheckedFiles(cwd)).toEqual(["new.ts"]);
    expect(main(cwd)).not.toBe(0);
  });

  test("leaves what a merge brought in unedited alone", () => {
    const cwd = mergingRepository("export const a = 4;\n");
    expect(listCheckedFiles(cwd)).toEqual(["shared.ts"]);
    expect(main(cwd)).toBe(0);
  });

  test("still judges the merge's own resolution", () => {
    const cwd = mergingRepository(UNFORMATTED);
    expect(main(cwd)).not.toBe(0);
  });

  test("passes with nothing staged, and fails when Biome cannot run", () => {
    const cwd = mergingRepository("export const a = 4;\n");
    expect(main(cwd, path.join(cwd, "no-biome"))).toBe(1);
    git(cwd, "commit", "-qm", "merge");
    expect(main(cwd)).toBe(0);
    expect(() => listCheckedFiles(tmpdir())).toThrow("failed");
  });

  test("is the pre-commit hook's Biome entry", () => {
    expect(
      readFileSync(path.join(ROOT, ".pre-commit-config.yaml"), "utf8"),
    ).toContain("entry: bun scripts/check-biome-staged.ts");
    expect(spawnSync("bun", [SCRIPT], { cwd: ROOT }).status).toBeNumber();
  });
});
