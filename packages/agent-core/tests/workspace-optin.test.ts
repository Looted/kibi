import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  ownedRelativePath,
  resolveKibiWorkspace,
} from "../src/workspace-optin";

const tempRoots: string[] = [];

function createTempRoot(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(root);
  return root;
}

function optInWorkspace(root: string): void {
  fs.mkdirSync(path.join(root, ".kb"), { recursive: true });
  fs.writeFileSync(path.join(root, ".kb", "manifest.json"), "{}");
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("workspace opt-in resolution", () => {
  test("marks a workspace opted in when its root owns .kb/manifest.json", () => {
    const workspace = createTempRoot("kibi-agent-core-optin-");
    optInWorkspace(workspace);

    expect(resolveKibiWorkspace(workspace)).toEqual({
      root: workspace,
      optedIn: true,
    });
  });

  test("stays unconfigured when .kb exists without a manifest", () => {
    const workspace = createTempRoot("kibi-agent-core-unconfigured-");
    fs.mkdirSync(path.join(workspace, ".kb"));

    const resolution = resolveKibiWorkspace(workspace);

    expect(resolution.optedIn).toBe(false);
    expect(resolution.root).toBe(workspace);
  });

  test("resolves subdirectories to the opted-in repository root", () => {
    const workspace = createTempRoot("kibi-agent-core-subdir-");
    optInWorkspace(workspace);
    const nested = path.join(workspace, "packages", "codex", "src");
    fs.mkdirSync(nested, { recursive: true });

    expect(resolveKibiWorkspace(nested)).toEqual({
      root: workspace,
      optedIn: true,
    });
  });

  test("treats a git worktree root with its own manifest as opted in", () => {
    const worktree = createTempRoot("kibi-agent-core-worktree-");
    optInWorkspace(worktree);
    // Git worktrees carry a .git file, not a directory.
    fs.writeFileSync(
      path.join(worktree, ".git"),
      "gitdir: /elsewhere/main.git",
    );

    expect(resolveKibiWorkspace(worktree)).toEqual({
      root: worktree,
      optedIn: true,
    });
  });

  test("does not inherit opt-in from an unrelated enclosing repository", () => {
    const enclosing = createTempRoot("kibi-agent-core-enclosing-");
    optInWorkspace(enclosing);
    const nested = path.join(enclosing, "vendored-project");
    fs.mkdirSync(path.join(nested, ".git"), { recursive: true });

    expect(resolveKibiWorkspace(nested)).toEqual({
      root: nested,
      optedIn: false,
    });
  });

  test("reports a plain repository without Kibi as unconfigured at its root", () => {
    const workspace = createTempRoot("kibi-agent-core-plain-");
    fs.mkdirSync(path.join(workspace, ".git"), { recursive: true });
    const nested = path.join(workspace, "src");
    fs.mkdirSync(nested);

    const resolution = resolveKibiWorkspace(nested);

    expect(resolution.root).toBe(workspace);
    expect(resolution.optedIn).toBe(false);
  });

  test("honors the supported Kibi workspace environment overrides", () => {
    const workspace = createTempRoot("kibi-agent-core-env-");
    optInWorkspace(workspace);
    const elsewhere = createTempRoot("kibi-agent-core-env-other-");

    for (const key of ["KIBI_WORKSPACE", "KIBI_PROJECT_ROOT", "KIBI_ROOT"]) {
      const resolution = resolveKibiWorkspace(elsewhere, {
        [key]: workspace,
      } as NodeJS.ProcessEnv);
      expect(resolution).toEqual({ root: workspace, optedIn: true });
    }
  });

  test("treats an empty cwd as the process cwd", () => {
    const workspace = createTempRoot("kibi-agent-core-cwd-");
    optInWorkspace(workspace);

    expect(
      resolveKibiWorkspace("", {
        KIBI_WORKSPACE: workspace,
      } as NodeJS.ProcessEnv),
    ).toEqual({
      root: workspace,
      optedIn: true,
    });
  });

  test("ignores blank environment overrides", () => {
    const workspace = createTempRoot("kibi-agent-core-env-blank-");
    optInWorkspace(workspace);
    const other = createTempRoot("kibi-agent-core-env-blank-other-");
    optInWorkspace(other);

    expect(
      resolveKibiWorkspace(workspace, {
        KIBI_WORKSPACE: "   ",
        KIBI_PROJECT_ROOT: "",
        KIBI_ROOT: ` ${other} `,
      } as NodeJS.ProcessEnv),
    ).toStrictEqual({ root: other, optedIn: true });
    expect(
      resolveKibiWorkspace(workspace, {
        KIBI_WORKSPACE: "   ",
      } as NodeJS.ProcessEnv),
    ).toStrictEqual({ root: workspace, optedIn: true });
  });

  test("reads process.env by default", () => {
    const workspace = createTempRoot("kibi-agent-core-env-default-");
    optInWorkspace(workspace);
    const saved = process.env.KIBI_ROOT;
    process.env.KIBI_ROOT = workspace;
    try {
      expect(resolveKibiWorkspace(undefined)).toStrictEqual({
        root: workspace,
        optedIn: true,
      });
    } finally {
      if (saved === undefined) Reflect.deleteProperty(process.env, "KIBI_ROOT");
      else process.env.KIBI_ROOT = saved;
    }
  });

  test("a missing or blank start directory walks from the process cwd", () => {
    const workspace = createTempRoot("kibi-agent-core-cwd-walk-");
    const nested = path.join(workspace, "nested");
    fs.mkdirSync(nested);
    const previous = process.cwd();
    process.chdir(nested);
    try {
      for (const startDir of [undefined, "", "   "]) {
        expect(resolveKibiWorkspace(startDir, {})).toStrictEqual({
          root: fs.realpathSync(nested),
          optedIn: false,
        });
      }
      optInWorkspace(workspace);
      expect(resolveKibiWorkspace("  ", {})).toStrictEqual({
        root: fs.realpathSync(workspace),
        optedIn: true,
      });
    } finally {
      process.chdir(previous);
    }
  });

  test("a start directory without manifest or git ancestors is its own root", () => {
    const workspace = createTempRoot("kibi-agent-core-no-boundary-");
    const nested = path.join(workspace, "a", "b");
    fs.mkdirSync(nested, { recursive: true });

    expect(resolveKibiWorkspace(nested, {})).toStrictEqual({
      root: nested,
      optedIn: false,
    });
  });
});

describe("files reached through a directory linked out of the workspace", () => {
  const real = (prefix: string) => fs.realpathSync(createTempRoot(prefix));

  function write(root: string, file: string, text = ""): void {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), text);
  }

  /** A workspace with `dir` linked to a directory outside it. */
  function linked(dir: string, sourceFileLine?: string) {
    const root = real("kibi-agent-core-linked-");
    const outside = real("kibi-agent-core-outside-");
    fs.mkdirSync(path.dirname(path.join(root, dir)), { recursive: true });
    fs.symlinkSync(outside, path.join(root, dir));
    if (sourceFileLine !== undefined)
      write(root, ".kb/symbols.yaml", `symbols:\n${sourceFileLine}\n`);
    return { root, outside };
  }

  test.each([
    ["src", "  - sourceFile: src/a.ts"],
    ["src", "    sourceFile: src/a.ts"],
    ["src", '    sourceFile: "src/a.ts"'],
    ["src", "    sourceFile: './src/a.ts'"],
    ["apps/web/src", "\tsourceFile:apps/web/src/a.ts"],
    ["c++", "    sourceFile: c++/a.cc"],
    ["lib (old)", "    sourceFile: lib (old)/a.ts"],
  ])("owns %s when the knowledge base writes %j", (dir, line) => {
    const { root } = linked(dir, line);
    expect(ownedRelativePath(root, `${dir}/deep/b.ts`)).toBe(
      `${dir}/deep/b.ts`,
    );
  });

  test.each([
    undefined,
    "    sourceFile: other/src/a.ts",
    "    sourceFile: srcs/a.ts",
    "    sourceFile: src",
    "    title: 'see sourceFile: src/a.ts'",
    "    note_sourceFile: src/a.ts",
  ])("does not own a directory with no recorded code: %j", (line) => {
    const { root } = linked("src", line);
    expect(ownedRelativePath(root, "src/a.ts")).toBeUndefined();
  });

  test("owns .kb without any record, but not the link itself", () => {
    const { root } = linked(".kb");
    expect(ownedRelativePath(root, ".kb/facts/F.md")).toBe(".kb/facts/F.md");
    expect(ownedRelativePath(root, ".kb")).toBeUndefined();
  });

  test("reads the path under the root as given or as resolved", () => {
    const { root } = linked("src", "    sourceFile: src/a.ts");
    const alias = path.join(real("kibi-agent-core-alias-"), "ws");
    fs.symlinkSync(root, alias);
    for (const [workspace, file] of [
      [alias, path.join(alias, "src/a.ts")],
      [alias, path.join(root, "src/a.ts")],
      [root, path.join(root, "src/a.ts")],
    ] as const)
      expect(ownedRelativePath(workspace, file)).toBe("src/a.ts");
  });

  test("owns nothing outside the root, and no plain or returning path", () => {
    const { root, outside } = linked("src", "    sourceFile: src/a.ts");
    expect(ownedRelativePath(root, path.join(outside, "a.ts"))).toBeUndefined();
    expect(ownedRelativePath(root, "../elsewhere/a.ts")).toBeUndefined();
    expect(ownedRelativePath(root, ".")).toBeUndefined();
    fs.symlinkSync(root, path.join(outside, "back"));
    expect(ownedRelativePath(root, "src/back")).toBeUndefined();
  });

  test("follows no second link that leads away from the first", () => {
    const { root, outside } = linked("src", "    sourceFile: src/a.ts");
    const elsewhere = real("kibi-agent-core-elsewhere-");
    fs.symlinkSync(elsewhere, path.join(outside, "onward"));
    expect(ownedRelativePath(root, "src/onward/c.ts")).toBeUndefined();
    fs.mkdirSync(path.join(outside, "in"));
    fs.symlinkSync(path.join(outside, "in"), path.join(outside, "inner"));
    expect(ownedRelativePath(root, "src/inner/c.ts")).toBe("src/inner/c.ts");
  });

  test("leaves a linked checkout of its own out", () => {
    const { root, outside } = linked("src", "    sourceFile: src/a.ts");
    write(outside, ".git/HEAD");
    expect(ownedRelativePath(root, "src/a.ts")).toBeUndefined();
  });
});
