import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { openStagedCodeTree } from "../../src/traceability/staged-code-tree.js";
import { execFileSync } from "../helpers/isolated-env.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

/** A repository whose index holds `files`; a string starting with `->` is a symlink. */
function repository(files: Record<string, string>) {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-code-tree-"));
  roots.push(root);
  const git = (...args: string[]) =>
    execFileSync("git", args, { cwd: root, stdio: "pipe" });
  git("init", "-q", "-b", "main");
  for (const [file, content] of Object.entries(files)) {
    const absolute = path.join(root, file);
    mkdirSync(path.dirname(absolute), { recursive: true });
    if (content.startsWith("->")) symlinkSync(content.slice(2), absolute);
    else writeFileSync(absolute, content);
  }
  git("add", "-A");
  const tree = git("write-tree").toString("utf8").trim();
  return { root, tree, readGit: (args: readonly string[]) => git(...args) };
}

function open(files: Record<string, string>) {
  const repo = repository(files);
  const code = openStagedCodeTree(repo.root, repo.tree, repo.readGit);
  return { ...repo, code };
}

describe("closure", () => {
  test("follows relative imports however they name the file", () => {
    const { code } = open({
      "src/channels.ts": [
        'import { A } from "./a.js";',
        'export * from "./dir";',
        'const b = require("./b");',
        'import("./data.json");',
        'import "./cycle";',
        'import fs from "node:fs";',
        'import x from "../../outside";',
      ].join("\n"),
      "src/a.ts": "export const A = 1;\n",
      "src/dir/index.ts": "export const D = 1;\n",
      "src/b.mts": "export {};\n",
      "src/data.json": "{}\n",
      "src/cycle.ts": 'import "./channels";\n',
      "src/unrelated.ts": "",
    });
    expect([...code.closure("src/channels.ts")].sort()).toStrictEqual([
      "src/a.ts",
      "src/b.mts",
      "src/channels.ts",
      "src/cycle.ts",
      "src/data.json",
      "src/dir/index.ts",
    ]);
  });

  test("names every path an import that resolves to nothing could mean", () => {
    const { code } = open({ "src/channels.ts": 'import "./gone.js";\n' });
    const closure = code.closure("src/channels.ts");
    expect(closure).toContain("src/gone.js");
    expect(closure).toContain("src/gone.ts");
    expect(closure).toContain("src/gone.js/index.ts");
    // Asked again, it is the same answer.
    expect(code.closure("src/channels.ts")).toBe(closure);
  });

  test("includes a symlink and the file it points to, and not one that leaves the tree", () => {
    const { code } = open({
      "src/real.ts": 'import "./dep";\n',
      "src/dep.ts": "",
      "src/channels.ts": "->real.ts",
      "src/out.ts": "->../../etc/passwd",
      "src/abs.ts": "->/etc/passwd",
    });
    expect([...code.closure("src/channels.ts")].sort()).toStrictEqual([
      "src/channels.ts",
      "src/dep.ts",
      "src/real.ts",
    ]);
    expect(code.closure("src/out.ts")).toStrictEqual(["src/out.ts"]);
    expect(code.closure("src/abs.ts")).toStrictEqual(["src/abs.ts"]);
  });

  test("takes the files beside a Python or Prolog domain, of its language only", () => {
    const { code } = open({
      "pkg/hosts.py": "HOSTS = []\n",
      "pkg/other.py": "",
      "pkg/link.py": "->other.py",
      "pkg/readme.md": "",
      "pkg/sub/deep.py": "",
      "pkg/hosts.pl": "",
    });
    expect([...code.closure("pkg/hosts.py")].sort()).toStrictEqual([
      "pkg/hosts.py",
      "pkg/other.py",
    ]);
    expect(code.closure("pkg/hosts.pl")).toStrictEqual(["pkg/hosts.pl"]);
  });

  test("a file the tree does not hold is only itself", () => {
    const { code } = open({ "src/a.ts": "" });
    expect(code.closure("src/old.ts")).toStrictEqual(["src/old.ts"]);
  });

  test("ignores a submodule and keeps every blob", () => {
    const repo = repository({ "src/a.ts": "", "src/b.ts": "" });
    const read = (args: readonly string[]) =>
      args[0] === "ls-tree"
        ? Buffer.from(
            `160000 commit ${"0".repeat(40)}\tsrc/a.ts\u0000100644 blob ${repo
              .readGit(["rev-parse", ":src/b.ts"])
              .toString("utf8")
              .trim()}\tsrc/b.ts\u0000`,
          )
        : repo.readGit(args);
    const code = openStagedCodeTree(repo.root, repo.tree, read);
    expect(code.closure("src/a.ts")).toStrictEqual(["src/a.ts"]);
    expect(code.closure("src/b.ts")).toStrictEqual(["src/b.ts"]);
  });
});

describe("materialize", () => {
  test("copies the closure and the configuration beside it from the index", () => {
    const { code, root } = open({
      "package.json": '{"type":"module"}\n',
      "tsconfig.json": "{}\n",
      "tsconfig.base.json": "{}\n",
      "packages/x/package.json": "{}\n",
      "packages/x/src/channels.ts": 'import "./dep";\nexport const C = [];\n',
      "packages/x/src/dep.ts": "export {};\n",
      "packages/x/src/unrelated.ts": "",
      "other/package.json": "{}\n",
      "big.bin": "x".repeat(1024),
    });
    // The working tree differs from the index: the index is what is copied.
    writeFileSync(path.join(root, "packages/x/src/dep.ts"), "// working\n");
    const directory = code.materialize("packages/x/src/channels.ts");
    try {
      const copied = (file: string) =>
        readFileSync(path.join(directory, file), "utf8");
      expect(copied("packages/x/src/dep.ts")).toBe("export {};\n");
      expect(copied("package.json")).toBe('{"type":"module"}\n');
      expect(copied("tsconfig.base.json")).toBe("{}\n");
      expect(copied("packages/x/package.json")).toBe("{}\n");
      for (const absent of [
        "packages/x/src/unrelated.ts",
        "other/package.json",
        "big.bin",
      ])
        expect(existsSync(path.join(directory, absent))).toBe(false);
      // A second file reuses the directory and the copies already made.
      expect(code.materialize("packages/x/src/dep.ts")).toBe(directory);
    } finally {
      code.dispose();
    }
    expect(existsSync(directory)).toBe(false);
  });

  test("recreates a symlink that stays in the tree and its target", () => {
    const { code } = open({
      "src/real.ts": "export const C = [];\n",
      "src/channels.ts": "->real.ts",
      "src/out.ts": "->../../etc/passwd",
    });
    const directory = code.materialize("src/channels.ts");
    try {
      expect(
        lstatSync(path.join(directory, "src/channels.ts")).isSymbolicLink(),
      ).toBe(true);
      expect(readlinkSync(path.join(directory, "src/channels.ts"))).toBe(
        "real.ts",
      );
      expect(readFileSync(path.join(directory, "src/real.ts"), "utf8")).toBe(
        "export const C = [];\n",
      );
      code.materialize("src/out.ts");
      expect(existsSync(path.join(directory, "src/out.ts"))).toBe(false);
    } finally {
      code.dispose();
    }
  });

  test("links the installed dependencies in", () => {
    const repo = repository({ "src/a.ts": "" });
    mkdirSync(path.join(repo.root, "node_modules/dep"), { recursive: true });
    writeFileSync(path.join(repo.root, "node_modules/dep/index.js"), "");
    writeFileSync(path.join(repo.root, ".gitignore"), "node_modules\n");
    const code = openStagedCodeTree(repo.root, repo.tree, repo.readGit);
    const directory = code.materialize("src/a.ts");
    try {
      expect(
        existsSync(path.join(directory, "node_modules/dep/index.js")),
      ).toBe(true);
    } finally {
      code.dispose();
    }
  });

  test("leaves no scratch directory when the tree cannot be read or linked", () => {
    const scratch = () =>
      readdirSync(os.tmpdir()).filter((name) =>
        name.startsWith("kibi-staged-code-"),
      );
    const before = scratch();
    const repo = repository({ "src/a.ts": "" });
    const unreadable = openStagedCodeTree(repo.root, repo.tree, () => {
      throw new Error("no such tree");
    });
    expect(() => unreadable.materialize("src/a.ts")).toThrow("no such tree");
    unreadable.dispose();
    // A workspace that is not a repository cannot list its ignored entries.
    const bare = mkdtempSync(path.join(os.tmpdir(), "kibi-not-a-repo-"));
    roots.push(bare);
    const unlinked = openStagedCodeTree(bare, repo.tree, repo.readGit);
    expect(() => unlinked.materialize("src/a.ts")).toThrow();
    unlinked.dispose();
    expect(scratch()).toStrictEqual(before);
  });

  test("disposing before anything was copied does nothing", () => {
    const { code } = open({ "src/a.ts": "" });
    expect(() => code.dispose()).not.toThrow();
  });
});
