// executable_for TEST-source-analysis-v2-contract
import { afterEach, describe, expect, it } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import {
  BLOB_BYTES_PER_CALL,
  PATHSPEC_CHARS_PER_CALL,
  captureDiffSnapshot,
  captureStagedSnapshot,
} from "../../src/traceability/git-change-snapshot.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

function git(root: string, args: string[]): string {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function createRepo(): string {
  const root = mkdtempSync(join(tmpdir(), "kibi-snapshot-batching-"));
  roots.push(root);
  git(root, ["init", "-b", "main"]);
  git(root, ["config", "user.name", "Snapshot Test"]);
  git(root, ["config", "user.email", "snapshot@example.test"]);
  return root;
}

function commitAll(root: string): void {
  git(root, ["add", "-A"]);
  git(root, ["commit", "-m", "change"]);
}

/**
 * Runs `work` with a `git` first on PATH that logs each call's arguments
 * before running the real one; returns the logged calls.
 */
function loggedGitCalls(work: () => void): string[][] {
  const bin = mkdtempSync(join(tmpdir(), "kibi-git-spy-"));
  roots.push(bin);
  const realGit = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
  const log = join(bin, "calls.log");
  const script = join(bin, "git");
  writeFileSync(
    script,
    `#!/bin/sh\nprintf '%s\\037' "$@" >> '${log}'\nprintf '\\n' >> '${log}'\nexec '${realGit}' "$@"\n`,
  );
  chmodSync(script, 0o755);
  writeFileSync(log, "");
  const previous = process.env.PATH;
  process.env.PATH = `${bin}${delimiter}${previous ?? ""}`;
  try {
    work();
  } finally {
    process.env.PATH = previous;
  }
  return readFileSync(log, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => line.split("\u001f").filter(Boolean));
}

const spy = it.skipIf(process.platform === "win32");

describe("a file replaced by a directory", () => {
  it("is a deletion of the file, and holds nothing of the files under it", () => {
    const root = createRepo();
    mkdirSync(join(root, "src"));
    writeFileSync(join(root, "src", "dirfile"), "export const a = 1;\n");
    commitAll(root);
    rmSync(join(root, "src", "dirfile"));
    mkdirSync(join(root, "src", "dirfile"));
    writeFileSync(
      join(root, "src", "dirfile", "inner.ts"),
      "export const inner = 2;\n",
    );
    git(root, ["add", "-A"]);

    const rows = new Map(
      captureStagedSnapshot(root).inventory.map((row) => [row.path, row]),
    );
    const replaced = rows.get("src/dirfile");
    expect(replaced?.status).toBe("D");
    expect(replaced?.previousContent).toBe("export const a = 1;\n");
    expect(replaced).not.toHaveProperty("content");
    expect(rows.get("src/dirfile/inner.ts")?.content).toBe(
      "export const inner = 2;\n",
    );
  });
});

describe("snapshot inventory batches its Git calls", () => {
  spy(
    "reads many changed files in a few Git processes, with each file's own diff and content",
    () => {
      const root = createRepo();
      const dir = "d".repeat(70);
      mkdirSync(join(root, dir));
      const count = Math.ceil(
        (PATHSPEC_CHARS_PER_CALL * 3) / (dir.length + 20),
      );
      for (let i = 0; i < count; i += 1) {
        writeFileSync(
          join(root, dir, `edit-${i}.ts`),
          `export const a${i} = 1;\nexport const b${i} = 2;\n`,
        );
        writeFileSync(
          join(root, dir, `move-${i}.ts`),
          `export const m${i} = "${"x".repeat(60)}";\n`,
        );
        writeFileSync(
          join(root, dir, `gone-${i}.ts`),
          `export const g${i} = 3;\n`,
        );
      }
      commitAll(root);
      for (let i = 0; i < count; i += 1) {
        writeFileSync(
          join(root, dir, `edit-${i}.ts`),
          `export const a${i} = 1;\nexport const b${i} = 9;\nexport const c${i} = 3;\n`,
        );
        git(root, [
          "mv",
          join(dir, `move-${i}.ts`),
          join(dir, `moved-${i}.ts`),
        ]);
        git(root, ["rm", "-q", join(dir, `gone-${i}.ts`)]);
        writeFileSync(
          join(root, dir, `new-${i}.ts`),
          `export const n${i} = ${i};\n`,
        );
      }
      git(root, ["add", "-A"]);

      let snapshot = captureStagedSnapshot(root);
      const calls = loggedGitCalls(() => {
        snapshot = captureStagedSnapshot(root);
      });
      // 4 changed files per index, thousands of characters of paths: the
      // calls grow with the paths' length, not with their number.
      expect(snapshot.inventory.length).toBe(count * 4);
      expect(calls.length).toBeLessThan(count);
      const diffs = calls.filter((call) => call.includes("diff"));
      expect(diffs.length).toBeGreaterThan(1);
      // One call per group of rows, not one per row.
      expect(diffs.length).toBeLessThan(snapshot.inventory.length / 20);

      const byPath = new Map(snapshot.inventory.map((row) => [row.path, row]));
      for (const row of snapshot.inventory) {
        // A copy names its source like a rename names its old path.
        const from = row.oldPath ?? row.copyFromPath;
        const paths = from ? [from, row.path] : [row.path];
        const perPath = git(root, [
          "diff",
          "--cached",
          "--no-ext-diff",
          "--no-color",
          "--src-prefix=a/",
          "--dst-prefix=b/",
          "-U0",
          "-M",
          "-C",
          "--find-copies-harder",
          "--",
          ...paths.map((path) => `:(literal)${path}`),
        ]);
        // The row's own section: a copy's source may also be edited, and
        // that edit is its own row's diff.
        const header = `diff --git a/${from ?? row.path} b/${row.path}\n`;
        const own = perPath
          .split(/^(?=diff --git )/m)
          .find((section) => section.startsWith(header));
        expect(row.diffText).toBe(own as string);
      }
      const probe = count - 1;
      expect(byPath.get(`${dir}/edit-${probe}.ts`)).toMatchObject({
        status: "M",
        previousContent: `export const a${probe} = 1;\nexport const b${probe} = 2;\n`,
        content: `export const a${probe} = 1;\nexport const b${probe} = 9;\nexport const c${probe} = 3;\n`,
      });
      expect(byPath.get(`${dir}/moved-${probe}.ts`)).toMatchObject({
        status: "R",
        oldPath: `${dir}/move-${probe}.ts`,
      });
      expect(byPath.get(`${dir}/gone-${probe}.ts`)).toMatchObject({
        status: "D",
        previousContent: `export const g${probe} = 3;\n`,
      });
      expect(byPath.get(`${dir}/new-${probe}.ts`)).toMatchObject({
        status: "A",
        hunkRanges: [{ start: 1, end: 1 }],
      });
    },
    120_000,
  );

  spy(
    "reads blobs past one call's output limit in several calls",
    () => {
      const root = createRepo();
      writeFileSync(join(root, "small.ts"), "export const s = 1;\n");
      commitAll(root);
      const bytes = Math.floor(BLOB_BYTES_PER_CALL / 2) + 1024;
      for (const name of ["big-a.txt", "big-b.txt", "big-c.txt"]) {
        writeFileSync(join(root, name), `${name[4]}`.repeat(bytes));
      }
      writeFileSync(join(root, "small.ts"), "export const s = 2;\n");
      git(root, ["add", "-A"]);

      let snapshot = captureStagedSnapshot(root);
      const calls = loggedGitCalls(() => {
        snapshot = captureStagedSnapshot(root);
      });
      const batches = calls.filter(
        (call) => call[0] === "cat-file" && call.includes("--batch"),
      );
      expect(batches.length).toBeGreaterThan(1);
      const byPath = new Map(snapshot.inventory.map((row) => [row.path, row]));
      expect(byPath.get("big-b.txt")?.content).toBe("b".repeat(bytes));
      expect(byPath.get("small.ts")).toMatchObject({
        previousContent: "export const s = 1;\n",
        content: "export const s = 2;\n",
      });
    },
    120_000,
  );

  it("labels each diff by file whatever the user's prefix settings", () => {
    const root = createRepo();
    writeFileSync(join(root, "a.ts"), "export const a = 1;\n");
    writeFileSync(join(root, "b.ts"), "export const b = 1;\n");
    commitAll(root);
    const base = git(root, ["rev-parse", "HEAD"]).trim();
    git(root, ["config", "diff.noprefix", "true"]);
    writeFileSync(join(root, "a.ts"), "export const a = 2;\n");
    writeFileSync(join(root, "b.ts"), "export const b = 2;\n");
    commitAll(root);
    const snapshot = captureDiffSnapshot(root, base, "HEAD");
    const byPath = new Map(snapshot.inventory.map((row) => [row.path, row]));
    for (const name of ["a.ts", "b.ts"]) {
      const text = byPath.get(name)?.diffText as string;
      expect(text.startsWith(`diff --git a/${name} b/${name}\n`)).toBe(true);
      expect(text.match(/^diff --git /gm)).toHaveLength(1);
      expect(byPath.get(name)?.hunkRanges).toStrictEqual([
        { start: 1, end: 1 },
      ]);
    }
  });

  it("diffs a file whose name git quotes on its own", () => {
    const root = createRepo();
    writeFileSync(join(root, 'we"ird.ts'), "export const w = 1;\n");
    writeFileSync(join(root, "plain.ts"), "export const p = 1;\n");
    commitAll(root);
    const base = git(root, ["rev-parse", "HEAD"]).trim();
    writeFileSync(join(root, 'we"ird.ts'), "export const w = 2;\n");
    writeFileSync(join(root, "plain.ts"), "export const p = 2;\n");
    commitAll(root);
    const snapshot = captureDiffSnapshot(root, base, "HEAD");
    const byPath = new Map(snapshot.inventory.map((row) => [row.path, row]));
    const quoted = byPath.get('we"ird.ts');
    expect(quoted?.diffText).toContain("-export const w = 1;");
    expect(quoted?.diffText).toContain("+export const w = 2;");
    expect(quoted?.diffText).not.toContain("plain.ts");
    expect(byPath.get("plain.ts")?.diffText).not.toContain("ird.ts");
    expect(quoted?.hunkRanges).toStrictEqual([{ start: 1, end: 1 }]);
  });
});
