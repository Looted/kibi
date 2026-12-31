import { afterEach, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createHookEngine } from "@getkibi/agent-core/hook-engine";
import {
  isOwnedByWorkspace,
  ownedRelativePath,
} from "@getkibi/agent-core/workspace-optin";

/** Temporary directories of one suite, real Git checkouts and Node hosts. */
function createSandbox() {
  const directories: string[] = [];
  const directory = (prefix = "kibi-e2e-"): string => {
    const made = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), prefix)),
    );
    directories.push(made);
    return made;
  };
  return {
    directory,
    /** A Git checkout that has adopted Kibi, with two committed sources. */
    workspace(): string {
      const root = directory("kibi-e2e-ws-");
      write(root, ".kb/manifest.json", "{}\n");
      write(root, "src/a.ts", "export const a = 1;\n");
      write(root, "src/b.ts", "export const b = 1;\n");
      initRepository(root);
      return root;
    },
    cleanup(): void {
      for (const made of directories.splice(0)) {
        fs.rmSync(made, { recursive: true, force: true });
      }
    },
  };
}

function write(root: string, relative: string, text = ""): string {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

function run(cwd: string, command: string, args: string[]): void {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")}: ${result.stderr}`);
  }
}

function git(cwd: string, ...args: string[]): void {
  run(cwd, "git", [
    "-c",
    "user.name=test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    ...args,
  ]);
}

function initRepository(root: string): void {
  git(root, "init", "--quiet");
  git(root, "add", "-A");
  git(root, "commit", "--quiet", "--allow-empty", "-m", "start");
}

const sandbox = createSandbox();
afterEach(() => sandbox.cleanup());

/** A checkout holding a linked worktree, a repository and a Kibi workspace. */
function checkouts() {
  const root = sandbox.workspace();
  git(root, "worktree", "add", "--quiet", "-b", "side", ".worktrees/side");
  write(root, "vendor/repo/src/lib.ts", "export {};\n");
  initRepository(path.join(root, "vendor/repo"));
  write(root, "packages/inner/.kb/manifest.json", "{}\n");
  write(root, "packages/inner/src/inner.ts", "export {};\n");
  return root;
}

const nested = [
  ".worktrees/side/src/a.ts",
  "vendor/repo/src/lib.ts",
  "vendor/repo/src/not-there-yet.ts",
  "packages/inner/src/inner.ts",
];

describe("the shared workspace ownership check", () => {
  test("owns its files, by any path that resolves to them", () => {
    const root = checkouts();
    const alias = path.join(sandbox.directory(), "alias");
    fs.symlinkSync(root, alias);
    fs.symlinkSync("src", path.join(root, "linked"));
    expect(ownedRelativePath(root, "src/a.ts")).toBe("src/a.ts");
    expect(ownedRelativePath(root, "linked/a.ts")).toBe("src/a.ts");
    expect(ownedRelativePath(root, path.join(alias, "src/a.ts"))).toBe(
      "src/a.ts",
    );
    expect(ownedRelativePath(alias, path.join(root, "src/new/c.ts"))).toBe(
      "src/new/c.ts",
    );
  });

  test.each(nested)("does not own %s, below a nested boundary", (file) => {
    const root = checkouts();
    expect(isOwnedByWorkspace(root, file)).toBe(false);
  });

  test("does not own what a symlink leads out of it or below a boundary", () => {
    const root = checkouts();
    const outside = sandbox.directory();
    write(outside, "secret.ts");
    const links: Record<string, string> = {
      "to-outside.ts": path.join(outside, "secret.ts"),
      "to-nothing-outside.ts": path.join(outside, "new.ts"),
      "to-worktree": ".worktrees/side",
      "to-nothing-nested.ts": "vendor/repo/src/new.ts",
    };
    for (const [name, target] of Object.entries(links)) {
      fs.symlinkSync(target, path.join(root, name));
    }
    for (const file of [
      "to-outside.ts",
      "to-nothing-outside.ts",
      "to-worktree/src/a.ts",
      "to-nothing-nested.ts",
    ]) {
      expect([file, ownedRelativePath(root, file)]).toEqual([file, undefined]);
    }
  });

  test("keeps another checkout's edits out of the session", () => {
    const root = checkouts();
    const engine = createHookEngine({
      cwd: root,
      sessionId: "ownership",
      stateBaseDir: sandbox.directory(),
      env: {},
    });
    for (const filePath of [...nested, "src/b.ts"]) {
      engine.onPostToolUse({ toolName: "Edit", filePath });
    }
    expect(engine.stateStore.getUncheckedEdits()).toEqual(["src/b.ts"]);
  });
});

describe("directories the workspace links out of itself", () => {
  /** A workspace whose `.kb` and `src` live elsewhere. */
  function linked() {
    const root = sandbox.workspace();
    const store = sandbox.directory();
    const shared = sandbox.directory();
    fs.renameSync(path.join(root, ".kb"), path.join(store, "kb"));
    fs.symlinkSync(path.join(store, "kb"), path.join(root, ".kb"));
    fs.rmSync(path.join(root, "src"), { recursive: true });
    write(shared, "a.ts", "export const a = 1;\n");
    fs.symlinkSync(shared, path.join(root, "src"));
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-a\n    sourceFile: src/a.ts\n",
    );
    return { root, store, shared };
  }

  test("owns .kb and a source directory with recorded code", () => {
    const { root } = linked();
    expect(ownedRelativePath(root, ".kb/requirements/REQ-a.md")).toBe(
      ".kb/requirements/REQ-a.md",
    );
    expect(ownedRelativePath(root, "src/a.ts")).toBe("src/a.ts");
    expect(ownedRelativePath(root, "src/new/b.ts")).toBe("src/new/b.ts");
    const engine = createHookEngine({
      cwd: root,
      sessionId: "linked",
      stateBaseDir: sandbox.directory(),
      env: {},
    });
    expect(
      engine.onPreToolUse({
        toolName: "Write",
        filePath: ".kb/requirements/REQ-a.md",
      }).advisory,
    ).toContain("Kibi-managed knowledge");
  });

  test("leaves other links out, and further links below, unowned", () => {
    const { root, shared } = linked();
    const elsewhere = sandbox.directory();
    write(elsewhere, "c.ts");
    fs.symlinkSync(elsewhere, path.join(root, "unrecorded"));
    fs.symlinkSync(elsewhere, path.join(shared, "onward"));
    fs.symlinkSync(path.join(elsewhere, "c.ts"), path.join(root, "c.ts"));
    for (const file of ["unrecorded/c.ts", "src/onward/c.ts", "c.ts"])
      expect([file, ownedRelativePath(root, file)]).toEqual([file, undefined]);
    // A linked directory that is a repository of its own stays outside.
    fs.mkdirSync(path.join(shared, ".git"));
    expect(ownedRelativePath(root, "src/a.ts")).toBeUndefined();
  });
});
