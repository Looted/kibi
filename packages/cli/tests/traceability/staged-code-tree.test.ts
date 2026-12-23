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
      "pkg/link.py",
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
      args[0] === "ls-tree" && args.at(-1)?.endsWith("src/")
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

  test("a whole read checks every staged file out, even when the loads resolve", () => {
    const { code, root } = open({
      "src/channels.ts": 'export const C = ["a"];\n',
      "src/unrelated.ts": "export const U = 1;\n",
      "docs/readme.md": "text\n",
    });
    writeFileSync(path.join(root, "src/unrelated.ts"), "// working\n");
    try {
      const bounded = code.materialize("src/channels.ts");
      expect(existsSync(path.join(bounded, "src/unrelated.ts"))).toBe(false);
      const whole = code.widen("src/channels.ts");
      expect(whole).toBe(bounded);
      expect(
        readFileSync(path.join(whole as string, "src/unrelated.ts"), "utf8"),
      ).toBe("export const U = 1;\n");
      expect(existsSync(path.join(whole as string, "docs/readme.md"))).toBe(
        true,
      );
      // Widened once: there is nothing more to read.
      expect(code.widen("src/channels.ts")).toBeNull();
      expect(code.materialize("src/channels.ts")).toBe(bounded);
    } finally {
      code.dispose();
    }
  });

  test("a copy differs from the staged tree where a read probed or listed", () => {
    const { code } = open({
      "src/channels.ts": 'import "./kinds/index.ts";\n',
      "src/kinds/index.ts": "",
      "src/kinds/email.json": "{}",
      "docs/readme.md": "text\n",
    });
    try {
      const copy = code.materialize("src/channels.ts");
      const trace = (files: string[], directories: string[] = []) => ({
        files,
        directories,
        opaque: false,
      });
      // Present in the copy, or in neither: nothing differs.
      expect(
        code.differs(trace(["src/channels.ts", "src/kinds/index.ts"]), copy),
      ).toBe(false);
      expect(code.differs(trace(["no/such/file", ""]), copy)).toBe(false);
      // A file, or a directory, the tree has and the copy lacks.
      expect(code.differs(trace(["src/kinds/email.json"]), copy)).toBe(true);
      expect(code.differs(trace(["docs"]), copy)).toBe(true);
      // A listed directory the copy holds only part of.
      expect(code.differs(trace([], ["src/kinds"]), copy)).toBe(true);
      expect(code.differs(trace([], ["src"]), copy)).toBe(false);
      // A listed path that is a file in the tree is no directory listing.
      expect(code.differs(trace([], ["src/channels.ts"]), copy)).toBe(false);
      expect(code.widen("src/channels.ts")).toBe(copy);
      expect(code.differs(trace(["docs"], ["src/kinds", ""]), copy)).toBe(
        false,
      );
    } finally {
      code.dispose();
    }
  });

  test("a recursive listing compares the whole subtree", () => {
    const { code } = open({
      "src/channels.ts": 'import "../channels/kinds/prefix.ts";\n',
      "channels/kinds/prefix.ts": "",
      "channels/kinds/email.json": "{}",
      "channels/top.json": "{}",
    });
    try {
      const copy = code.materialize("src/channels.ts");
      const tree = {
        files: [],
        directories: ["channels"],
        trees: ["channels"],
        opaque: false,
      };
      // The directory itself lists the same entries; a subdirectory holds fewer.
      expect(code.differs({ ...tree, trees: [] }, copy)).toBe(true);
      expect(code.differs({ ...tree, directories: [] }, copy)).toBe(true);
      code.widen("src/channels.ts");
      expect(code.differs(tree, copy)).toBe(false);
    } finally {
      code.dispose();
    }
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

/** The files `entry` loads, sorted, and whether the load is unbounded. */
function loads(
  files: Record<string, string>,
  entry: string,
  prepare: (root: string) => void = () => undefined,
) {
  const repo = repository(files);
  prepare(repo.root);
  const code = openStagedCodeTree(repo.root, repo.tree, repo.readGit);
  return {
    ...repo,
    code,
    files: [...code.closure(entry)].sort(),
    unbounded: code.unbounded(entry),
  };
}

const link = (root: string, from: string, to: string) => {
  mkdirSync(path.dirname(path.join(root, from)), { recursive: true });
  symlinkSync(to, path.join(root, from));
};

describe("what a domain loads", () => {
  test("lists directories, never the whole tree", () => {
    const repo = repository({
      "src/a.ts": 'import "./b";\n',
      "src/b.ts": "",
      "other/deep/x.ts": "",
    });
    const calls: (readonly string[])[] = [];
    const code = openStagedCodeTree(repo.root, repo.tree, (args) => {
      calls.push(args);
      return repo.readGit(args);
    });
    code.closure("src/a.ts");
    for (const args of calls.filter((call) => call[0] === "ls-tree")) {
      expect(args).not.toContain("-r");
      if (args.includes("--")) expect(args.at(-1)).toBe(":(literal)src/");
    }
  });

  test("resolves a tsconfig paths alias, through extends and comments", () => {
    const found = loads(
      {
        "tsconfig.json": '{ "extends": "./tsconfig.base", "include": [] }\n',
        "tsconfig.base.json":
          '{ // aliases\n "compilerOptions": { "paths": { "@lib/*": ["lib/src/*",], "@exact": ["lib/exact.ts"] } } }\n',
        "app/src/channels.ts":
          'import { A } from "@lib/a";\nimport { E } from "@exact";\nexport const C = [];\n',
        "lib/src/a.ts": 'import "./b";\n',
        "lib/src/b.ts": "",
        "lib/exact.ts": "",
        "lib/unrelated.ts": "",
      },
      "app/src/channels.ts",
    );
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining([
        "lib/src/a.ts",
        "lib/src/b.ts",
        "lib/exact.ts",
        "tsconfig.base.json",
        "tsconfig.json",
      ]),
    );
    expect(found.files).not.toContain("lib/unrelated.ts");
  });

  test("takes the paths of the config that sets them, relative to its baseUrl", () => {
    const found = loads(
      {
        "tsconfig.json":
          '{ "extends": "./base/tsconfig.json", "compilerOptions": { "baseUrl": "src" } }\n',
        "base/tsconfig.json":
          '{ "compilerOptions": { "paths": { "~/*": ["*"] } } }\n',
        "src/channels.ts": 'import "~/a";\nimport "b";\nimport "./c";\n',
        "src/a.ts": "",
        "src/b.ts": "",
        "src/c.ts": "",
      },
      "src/channels.ts",
    );
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining(["src/a.ts", "src/b.ts", "src/c.ts"]),
    );
  });

  test("an alias that resolves to nothing, or a tsconfig it cannot read, is unbounded", () => {
    expect(
      loads(
        {
          "tsconfig.json":
            '{ "compilerOptions": { "paths": { "@x/*": ["nope/*"] } } }',
          "src/a.ts": 'import "@x/y";\n',
        },
        "src/a.ts",
      ).unbounded,
    ).toBe(true);
    expect(
      loads(
        { "tsconfig.json": "{ nope", "src/a.ts": 'import "@x/y";\n' },
        "src/a.ts",
      ).unbounded,
    ).toBe(true);
    expect(
      loads(
        { "tsconfig.json": '"text"', "src/a.ts": 'import "@x/y";\n' },
        "src/a.ts",
      ).unbounded,
    ).toBe(true);
  });

  test("reads a tsconfig whose extends is a package, a missing file or a loop", () => {
    const found = loads(
      {
        "tsconfig.json":
          '{ "extends": ["@tsconfig/node", "./gone", "./tsconfig.json"] }',
        "src/a.ts": 'import "./b";\n',
        "src/b.ts": "",
      },
      "src/a.ts",
    );
    expect(found.unbounded).toBe(false);
    expect(found.files).toContain("src/b.ts");
  });

  test("reads block comments, and refuses one that never closes", () => {
    expect(
      loads(
        {
          "tsconfig.json":
            '/* c */ { "compilerOptions": { "paths": { "@a": ["a.ts"] } } }',
          "a.ts": 'import "@a";\n',
        },
        "a.ts",
      ).unbounded,
    ).toBe(false);
    expect(
      loads({ "tsconfig.json": "/* open", "a.ts": 'import "@a";\n' }, "a.ts")
        .unbounded,
    ).toBe(true);
  });

  test("resolves package.json imports", () => {
    const files = {
      "package.json":
        '{ "imports": { "#a": { "node": "./src/a.ts", "default": "./src/a.js" }, "#dir/*": ["./src/*.ts", "bare"], "#n": null } }',
      "src/channels.ts": 'import "#a";\nimport "#dir/b";\n',
      "src/a.ts": "",
      "src/b.ts": "",
    };
    const found = loads(files, "src/channels.ts");
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining(["src/a.ts", "src/b.ts", "package.json"]),
    );
    expect(
      loads(
        { ...files, "src/channels.ts": 'import "#n";\n' },
        "src/channels.ts",
      ).unbounded,
    ).toBe(true);
    expect(
      loads({ "src/channels.ts": 'import "#none";\n' }, "src/channels.ts")
        .unbounded,
    ).toBe(true);
  });

  test("resolves a workspace package linked under node_modules to its tracked directory", () => {
    const files = {
      "packages/shared/package.json":
        '{ "name": "@x/shared", "main": "./dist/index.js", "exports": { ".": { "import": "./src/index.ts", "types": "./dist/index.d.ts" }, "./sub": "./src/sub.ts", "./feat/*": "./src/feat/*.ts" } }',
      "packages/shared/src/index.ts": 'export * from "./more";\n',
      "packages/shared/src/more.ts": "",
      "packages/shared/src/sub.ts": "",
      "packages/shared/src/feat/x.ts": "",
      "packages/shared/src/unrelated.ts": "",
      "packages/app/src/channels.ts":
        'import "@x/shared";\nimport "@x/shared/sub";\nimport "@x/shared/feat/x";\n',
    };
    const found = loads(files, "packages/app/src/channels.ts", (root) =>
      link(root, "node_modules/@x/shared", "../../packages/shared"),
    );
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining([
        "packages/shared/src/index.ts",
        "packages/shared/src/more.ts",
        "packages/shared/src/sub.ts",
        "packages/shared/src/feat/x.ts",
        "packages/shared/package.json",
      ]),
    );
    expect(found.files).not.toContain("packages/shared/src/unrelated.ts");
  });

  test("a workspace package without exports loads its main, module or index", () => {
    const files = {
      "pkgs/a/package.json": '{ "main": "lib/main", "module": "lib/esm.js" }',
      "pkgs/a/lib/main.ts": "",
      "pkgs/a/lib/esm.js": "",
      "pkgs/b/index.ts": "",
      "pkgs/b/deep/file.ts": "",
      "pkgs/c/package.json": '{ "exports": "./c.ts" }',
      "pkgs/c/c.ts": "",
      "app/channels.ts":
        'import "a";\nimport "b";\nimport "b/deep/file";\nimport "c";\n',
    };
    const found = loads(files, "app/channels.ts", (root) => {
      for (const name of ["a", "b", "c"])
        link(root, `app/node_modules/${name}`, `../../pkgs/${name}`);
    });
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining([
        "pkgs/a/lib/main.ts",
        "pkgs/a/lib/esm.js",
        "pkgs/b/index.ts",
        "pkgs/b/deep/file.ts",
        "pkgs/c/c.ts",
      ]),
    );
  });

  test("an installed package outside the tracked tree names no staged code", () => {
    const found = loads(
      {
        "src/a.ts":
          'import fs from "node:fs";\nimport "fs/promises";\nimport "bun:test";\nimport "dep";\nimport "@s/ignored";\nimport "outside";\n',
      },
      "src/a.ts",
      (root) => {
        mkdirSync(path.join(root, "node_modules/dep"), { recursive: true });
        mkdirSync(path.join(root, "node_modules/@s"), { recursive: true });
        mkdirSync(path.join(root, "ignored"));
        link(root, "node_modules/@s/ignored", "../../ignored");
        const elsewhere = mkdtempSync(
          path.join(os.tmpdir(), "kibi-elsewhere-"),
        );
        roots.push(elsewhere);
        link(root, "node_modules/outside", elsewhere);
      },
    );
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(["src/a.ts"]);
  });

  test("a package nothing installs, an absolute path or a URL is unbounded", () => {
    for (const specifier of ["missing-package", "/abs/x", "https://x/y.js"])
      expect(
        loads({ "src/a.ts": `import "${specifier}";\n` }, "src/a.ts").unbounded,
      ).toBe(true);
  });

  test("follows a symlinked directory and the files behind it", () => {
    const found = loads(
      {
        "app/shared": "->../lib",
        "app/channels.ts": 'import "./shared/a";\nimport "./shared/dir";\n',
        "lib/a.ts": "",
        "lib/dir/index.ts": "",
        "lib/dir/package.json": '{ "main": "entry.ts" }',
        "lib/dir/entry.ts": "",
        "app/away": "->../../outside",
        "app/self": "->self",
        "app/abs": "->/etc",
      },
      "app/channels.ts",
    );
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining([
        "app/shared",
        "lib/a.ts",
        "lib/dir/entry.ts",
        "lib/dir/package.json",
      ]),
    );
    // A link out of the tree, to itself or to an absolute path names nothing.
    for (const name of ["away", "self", "abs"])
      expect(
        loads(
          {
            [`app/${name}`]:
              name === "away"
                ? "->../../outside"
                : name === "self"
                  ? "->self"
                  : "->/etc",
            "app/c.ts": `import "./${name}/x";\n`,
          },
          "app/c.ts",
        ).files,
      ).toContain(`app/${name}/x.ts`);
  });

  test("an entry that is a symlink to a directory is only its link", () => {
    expect(
      loads({ "src/real": "->../other", "other/x.ts": "" }, "src/real").files,
    ).toStrictEqual(["src/real"]);
  });

  test("resolves Python modules from the package root, the repository root and relative imports", () => {
    const found = loads(
      {
        "services/hosts/__init__.py": "",
        "services/hosts/catalog.py":
          "import os, json as j\nfrom . import helpers\nfrom .names import NAMES\nfrom .. import sibling\nfrom common.kinds import KINDS, other\nimport vendor.deep.mod, enum\nfrom ns.part import thing\n",
        "services/hosts/helpers.py": "",
        "services/hosts/names.py": "",
        "services/__init__.py": "",
        "services/sibling.py": "",
        "common/__init__.py": "",
        "common/kinds.py": "from typing import List\n",
        "vendor/deep/mod.py": "",
        "vendor/__init__.py": "",
        "vendor/deep/__init__.py": "",
        "ns/part.py": "",
        "services/hosts/unrelated.txt": "",
      },
      "services/hosts/catalog.py",
    );
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining([
        "services/hosts/helpers.py",
        "services/hosts/names.py",
        "services/sibling.py",
        "common/kinds.py",
        "common/__init__.py",
        "vendor/deep/mod.py",
        "ns/part.py",
      ]),
    );
  });

  test("reads Python imports with Python's parser: parenthesized, continued, nested and dynamic", () => {
    const files = {
      "app/__init__.py": "",
      "app/m.py": [
        "from common import (",
        "    kinds,  # the kinds",
        "    other as extra,",
        ")",
        "from common import \\",
        "    third",
        "def later():",
        "    try:",
        "        import fourth",
        "    except ImportError:",
        "        pass",
        'TEXT = """',
        "import not_a_module",
        '"""',
        "import importlib",
        'importlib.import_module("fifth")',
      ].join("\n"),
      "common/__init__.py": "",
      "common/kinds.py": "",
      "common/other.py": "",
      "common/third.py": "",
      "fourth.py": "",
      "fifth.py": "",
    };
    const found = loads(files, "app/m.py");
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining([
        "common/kinds.py",
        "common/other.py",
        "common/third.py",
        "fourth.py",
        "fifth.py",
      ]),
    );
    expect(found.files).not.toContain("not_a_module.py");
    for (const dynamic of [
      "import importlib\nimportlib.import_module(name)\n",
      "__import__(f'x.{y}')\n",
      "import importlib\nimportlib.import_module('.rel', __package__)\n",
      "import importlib\nimportlib.import_module()\n",
    ])
      expect(loads({ "a/m.py": dynamic }, "a/m.py").unbounded).toBe(true);
  });

  test("a Python interpreter that cannot start or answers badly yields to the next", () => {
    const environment = { ...process.env };
    const directory = mkdtempSync(path.join(os.tmpdir(), "kibi-python-"));
    roots.push(directory);
    const script = (name: string, body: string) => {
      const file = path.join(directory, name);
      writeFileSync(file, `#!/bin/sh\n${body}\n`, { mode: 0o755 });
      return file;
    };
    try {
      for (const interpreter of [
        path.join(directory, "no-such-python"),
        script("junk", "echo not json"),
        script("fails", "exit 3"),
      ]) {
        process.env.KIBI_PYTHON = interpreter;
        const found = loads({ "a/m.py": "import os\n" }, "a/m.py");
        expect(found.unbounded).toBe(false);
      }
      // No interpreter parses the source: anything may be loaded.
      process.env.KIBI_PYTHON = path.join(directory, "no-such-python");
      // Only git is left on the path.
      mkdirSync(path.join(directory, "bin"));
      symlinkSync(
        execFileSync("which", ["git"], { encoding: "utf8" }).trim(),
        path.join(directory, "bin", "git"),
      );
      process.env.PATH = path.join(directory, "bin");
      expect(loads({ "a/m.py": "import os\n" }, "a/m.py").unbounded).toBe(true);
    } finally {
      for (const name of ["KIBI_PYTHON", "PATH"])
        if (environment[name] === undefined)
          Reflect.deleteProperty(process.env, name);
        else process.env[name] = environment[name];
    }
  });

  test("a Python source that does not parse may load anything", () => {
    expect(loads({ "a/m.py": "def broken(:\n" }, "a/m.py").unbounded).toBe(
      true,
    );
  });

  test("a Python module that is not tracked and not standard is unbounded", () => {
    for (const source of ["import yaml\n", "from requests.adapters import X\n"])
      expect(loads({ "a/m.py": source }, "a/m.py").unbounded).toBe(true);
    expect(
      loads(
        { "a/m.py": "from a.missing import X\n", "a/__init__.py": "" },
        "a/m.py",
      ).unbounded,
    ).toBe(true);
  });

  test("follows Prolog loads and the libraries a tracked pack holds", () => {
    const found = loads(
      {
        "pl/hosts.pl":
          ":- use_module(other).\n:- use_module('../lib/util.pl').\n:- use_module(library(mine)).\n:- use_module(library(lists)).\n:- [gone, 'extra'].\n",
        "pl/other.pl": "",
        "lib/util.pl": "",
        "prolog/mine.pl": "",
        "pl/extra.pro": "",
        "pl/unrelated.pl": "",
      },
      "pl/hosts.pl",
    );
    expect(found.unbounded).toBe(false);
    expect(found.files).toStrictEqual(
      expect.arrayContaining([
        "pl/other.pl",
        "lib/util.pl",
        "prolog/mine.pl",
        "pl/extra.pro",
        // A load that resolves to nothing names what it could have meant.
        "pl/gone.pl",
      ]),
    );
  });
});

describe("a domain that loads something unresolvable", () => {
  const unresolvable = {
    "tsconfig.json": "{}\n",
    "src/channels.ts": 'import "missing-package";\nexport const C = ["a"];\n',
    "src/unrelated.ts": "export const U = 1;\n",
    "docs/readme.md": "text\n",
  };

  test("checks the whole staged tree out of a throwaway index", () => {
    const { code, root } = open(unresolvable);
    // The working tree differs from the index: the index is what is read.
    writeFileSync(path.join(root, "src/unrelated.ts"), "// working\n");
    const hostile = {
      GIT_DIR: process.env.GIT_DIR,
      GIT_INDEX_FILE: process.env.GIT_INDEX_FILE,
    };
    expect(code.unbounded("src/channels.ts")).toBe(true);
    process.env.GIT_DIR = path.join(root, "nowhere");
    process.env.GIT_INDEX_FILE = path.join(root, "nowhere-index");
    let directory = "";
    try {
      directory = code.materialize("src/channels.ts");
    } finally {
      for (const [name, value] of Object.entries(hostile))
        if (value === undefined) delete process.env[name];
        else process.env[name] = value;
    }
    try {
      expect(
        readFileSync(path.join(directory, "src/unrelated.ts"), "utf8"),
      ).toBe("export const U = 1;\n");
      expect(existsSync(path.join(directory, "docs/readme.md"))).toBe(true);
      // The repository's own index is untouched.
      expect(
        execFileSync("git", ["status", "--porcelain"], {
          cwd: root,
          stdio: "pipe",
        }).toString("utf8"),
      ).toContain("M src/unrelated.ts");
      // Asked again, the same directory is reused.
      expect(code.materialize("src/channels.ts")).toBe(directory);
    } finally {
      code.dispose();
    }
    expect(existsSync(directory)).toBe(false);
  });

  test("a directory already holding a bounded read is completed", () => {
    const { code } = open({
      ...unresolvable,
      "src/bounded.ts": "export const B = [];\n",
    });
    const directory = code.materialize("src/bounded.ts");
    try {
      expect(existsSync(path.join(directory, "src/unrelated.ts"))).toBe(false);
      expect(code.materialize("src/channels.ts")).toBe(directory);
      expect(existsSync(path.join(directory, "src/unrelated.ts"))).toBe(true);
      // Nothing more is copied one by one afterwards.
      expect(code.materialize("src/bounded.ts")).toBe(directory);
    } finally {
      code.dispose();
    }
  });

  test("leaves no scratch directory when the checkout fails", () => {
    const scratch = () =>
      readdirSync(os.tmpdir()).filter(
        (name) =>
          name.startsWith("kibi-staged-code-") ||
          name.startsWith("kibi-staged-index-"),
      );
    const before = scratch();
    const repo = repository(unresolvable);
    const code = openStagedCodeTree(repo.root, "0".repeat(40), repo.readGit);
    // An unknown tree cannot be listed, so nothing is resolved either.
    expect(() => code.materialize("src/channels.ts")).toThrow();
    const missing = openStagedCodeTree(repo.root, repo.tree, (args) =>
      args[0] === "ls-tree" || args[0] === "cat-file"
        ? repo.readGit(args)
        : Buffer.alloc(0),
    );
    const broken = mkdtempSync(path.join(os.tmpdir(), "kibi-not-a-repo-"));
    roots.push(broken);
    const unlinked = openStagedCodeTree(broken, repo.tree, repo.readGit);
    expect(() => unlinked.materialize("src/channels.ts")).toThrow();
    missing.dispose();
    expect(scratch()).toStrictEqual(before);
  });
});
