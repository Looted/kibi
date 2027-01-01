import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as childProcess from "node:child_process";
import { execFileSync } from "node:child_process";
import {
  chmodSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkoutSessionNote,
  workspaceWithoutGit,
} from "../src/checkout-hooks.js";
import { gitAvailable, overrideGitLookup } from "../src/git-executable.js";
import {
  RepositoryUnreadable,
  gitMissingIn,
  locateRepository,
  readConfigValues,
  readHeadBranch,
  readTrackedPaths,
  repositoryWithoutMarker,
} from "../src/git-repository-files.js";
import {
  GIT_MISSING_NOT_CHECKED,
  gitMissingAdvisory,
  gitMissingRefusal,
  notCheckedLine,
  notCheckedNames,
} from "../src/version-control.js";

const GIT = Bun.which("git") as string;
const roots: string[] = [];
const savedPath = process.env.PATH;
const savedBranch = process.env.KIBI_BRANCH;

afterEach(() => {
  overrideGitLookup({});
  process.env.PATH = savedPath;
  if (savedBranch === undefined)
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
  else process.env.KIBI_BRANCH = savedBranch;
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

/** This process finds no Git, on PATH or anywhere else. */
function withoutGit(): void {
  process.env.PATH = "";
  overrideGitLookup({ locations: () => [] });
}

function temporary(): string {
  const root = realpathSync(
    mkdtempSync(path.join(os.tmpdir(), "kibi-repo-files-")),
  );
  roots.push(root);
  return root;
}

function git(root: string, ...args: string[]): string {
  return execFileSync(
    GIT,
    ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
    { cwd: root, encoding: "utf8" },
  );
}

function write(root: string, file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function repository(...init: string[]): string {
  const root = temporary();
  git(root, "init", "-q", "-b", "main", ...init);
  write(root, ".kb/manifest.json", "{}\n");
  write(root, "src/a.ts", "a\n");
  git(root, "add", "-A");
  git(root, "commit", "-qm", "init");
  return root;
}

const env = {};
const located = (root: string) => locateRepository(root, env);

function refuses(run: () => unknown, reason: string): void {
  expect(run).toThrow(RepositoryUnreadable);
  expect(run).toThrow(reason);
}

describe("a repository read from its own files", () => {
  test("a .git directory, from the root and from a folder inside it", () => {
    const root = repository();
    const found = located(path.join(root, "src"));
    expect(found).toEqual({
      worktreeRoot: root,
      gitDir: path.join(root, ".git"),
      commonDir: path.join(root, ".git"),
      hashBytes: 20,
    });
    expect(readHeadBranch(found)).toBe("main");
    expect(readTrackedPaths(found, root)).toEqual([
      ".kb/manifest.json",
      "src/a.ts",
    ]);
    expect(readTrackedPaths(found, path.join(root, "src"))).toEqual(["a.ts"]);
  });

  test("an unborn branch has a name and tracks nothing yet", () => {
    const root = temporary();
    git(root, "init", "-q", "-b", "fresh");
    const found = located(root);
    expect(readHeadBranch(found)).toBe("fresh");
    expect(readTrackedPaths(found, root)).toEqual([]);
  });

  test("a linked worktree, a submodule, a separate Git directory and SHA-256", () => {
    const main = repository();
    const linked = path.join(temporary(), "linked");
    git(main, "worktree", "add", "-q", "-b", "topic", linked);
    const worktree = located(linked);
    expect(readHeadBranch(worktree)).toBe("topic");
    expect(worktree.commonDir).toBe(path.join(main, ".git"));
    expect(readTrackedPaths(worktree, linked)).toContain("src/a.ts");
    // The main checkout's own settings say nothing about a linked one.
    git(main, "config", "core.bare", "true");
    expect(readHeadBranch(located(linked))).toBe("topic");
    git(main, "config", "extensions.worktreeConfig", "true");
    expect(readHeadBranch(located(linked))).toBe("topic");
    write(
      main,
      `.git/worktrees/${path.basename(linked)}/config.worktree`,
      "[core]\n\tbare = true\n",
    );
    refuses(() => located(linked), "the repository is bare");

    const parent = temporary();
    git(parent, "init", "-q", "-b", "main");
    const source = repository();
    git(
      parent,
      "-c",
      "protocol.file.allow=always",
      "submodule",
      "add",
      "-q",
      source,
      "lib",
    );
    const submodule = located(path.join(parent, "lib"));
    expect(submodule.worktreeRoot).toBe(path.join(parent, "lib"));
    expect(readHeadBranch(submodule)).toBe("main");

    const apart = temporary();
    git(
      apart,
      "init",
      "-q",
      "-b",
      "main",
      "--separate-git-dir",
      path.join(temporary(), "store"),
    );
    expect(readHeadBranch(located(apart))).toBe("main");

    const sha256 = repository("--object-format=sha256");
    expect(located(sha256).hashBytes).toBe(32);
    expect(readTrackedPaths(located(sha256), sha256)).toContain("src/a.ts");
  });

  test("refuses what the .git entry cannot settle", () => {
    const root = repository();
    for (const variable of [
      "GIT_DIR",
      "GIT_WORK_TREE",
      "GIT_COMMON_DIR",
      "GIT_INDEX_FILE",
    ])
      refuses(
        () => locateRepository(root, { [variable]: "x" }),
        `${variable} is set`,
      );
    refuses(
      () => locateRepository(temporary(), { GIT_CEILING_DIRECTORIES: "" }),
      "no .git entry",
    );

    const dotGit = (text: string) => {
      const folder = temporary();
      writeFileSync(path.join(folder, ".git"), text);
      return folder;
    };
    refuses(() => located(dotGit("one\ntwo\n")), "is malformed");
    refuses(() => located(dotGit("elsewhere\n")), "no gitdir line");
    refuses(
      () => located(dotGit("gitdir: /no/such/place\n")),
      "not a directory",
    );

    const empty = temporary();
    mkdirSync(path.join(empty, ".git"));
    refuses(() => located(empty), "no objects folder");

    // A `.git` file that borrows another worktree's Git directory.
    const main = repository();
    const linked = path.join(temporary(), "linked");
    git(main, "worktree", "add", "-q", "-b", "topic", linked);
    const stolen = temporary();
    cpSync(path.join(linked, ".git"), path.join(stolen, ".git"));
    refuses(() => located(stolen), "belongs to another worktree");
    write(main, ".git/worktrees/linked/gitdir", "/no/such/.git\n");
    refuses(() => located(linked), "cannot be resolved");
  });

  test("refuses the formats and settings only Git can apply", () => {
    const configured = (config: string) => {
      const root = repository();
      writeFileSync(path.join(root, ".git", "config"), config);
      return root;
    };
    refuses(
      () => located(configured("[extensions]\n\trefStorage = reftable\n")),
      "reftable format",
    );
    expect(
      readHeadBranch(
        located(configured("[extensions]\n\trefStorage = files\n")),
      ),
    ).toBe("main");
    refuses(() => located(configured("[core] bare = yes\n")), "is bare");
    refuses(() => located(configured("[core]\n\tbare\n")), "is bare");
    refuses(
      () => located(configured("[core]\n\tbare = maybe\n")),
      "unreadable value for core.bare",
    );
    refuses(
      () => located(configured(`[core]\n\tworktree = ${temporary()}\n`)),
      "core.worktree",
    );
    expect(
      readHeadBranch(located(configured("[core]\n\tworktree = ..\n"))),
    ).toBe("main");
    refuses(
      () => located(configured("[extensions]\n\tobjectformat = sha3\n")),
      "unknown object format",
    );
    const bare = configured("");
    rmSync(path.join(bare, ".git", "config"));
    expect(readHeadBranch(located(bare))).toBe("main");
    mkdirSync(path.join(bare, ".git", "config"));
    refuses(() => located(bare), "cannot be read");
  });

  test("refuses when HEAD does not name one branch for certain", () => {
    const root = repository();
    const found = located(root);
    const head = path.join(root, ".git", "HEAD");
    for (const state of ["rebase-merge", "rebase-apply"]) {
      mkdirSync(path.join(root, ".git", state));
      refuses(() => readHeadBranch(found), "rebase is in progress");
      rmSync(path.join(root, ".git", state), { recursive: true });
    }
    writeFileSync(head, `${git(root, "rev-parse", "HEAD")}`);
    refuses(() => readHeadBranch(found), "HEAD is detached");
    writeFileSync(head, "ref: refs/remotes/origin/main\n");
    refuses(() => readHeadBranch(found), "does not name a branch");
    writeFileSync(head, "ref: refs/heads/a\nb\n");
    refuses(() => readHeadBranch(found), "is malformed");
    rmSync(head);
    refuses(() => readHeadBranch(found), "is missing");
    symlinkSync("refs/heads/main", head);
    refuses(() => readHeadBranch(found), "symbolic link");
  });

  test("refuses an index it cannot read", () => {
    const root = repository();
    const found = located(root);
    const index = path.join(root, ".git", "index");
    writeFileSync(index, "nonsense");
    refuses(() => readTrackedPaths(found, root), "not a Git index");
    rmSync(index);
    mkdirSync(index);
    refuses(() => readTrackedPaths(found, root), "cannot be read");
    if (process.getuid?.() !== 0) {
      chmodSync(path.join(root, ".git", "HEAD"), 0o000);
      refuses(() => readHeadBranch(found), "cannot be read");
    }
  });

  test("config values keep quotes and drop comments", () => {
    expect([
      ...readConfigValues(
        [
          "[core]",
          '  worktree = "a # b" ; note',
          "  bare=false # note",
          '  escaped = a\\"b',
          '[core "sub"]',
          "  bare = true",
          "[other]",
          "  bare = true",
          "[Extensions]",
          "  refStorage = files",
          "  not a line!",
        ].join("\r\n"),
      ),
    ]).toEqual([
      ["core.worktree", "a # b"],
      ["core.bare", "false"],
      ["core.escaped", 'a"b'],
      ["extensions.refstorage", "files"],
    ]);
  });

  test("a bare repository and GIT_DIR leave no .git entry", () => {
    const bare = temporary();
    git(bare, "init", "-q", "--bare");
    expect(repositoryWithoutMarker(path.join(bare, "refs"), {})).toContain(
      "bare repository",
    );
    expect(repositoryWithoutMarker(temporary(), { GIT_DIR: "x" })).toBe(
      "GIT_DIR is set",
    );
    expect(repositoryWithoutMarker(temporary(), { GIT_WORK_TREE: "x" })).toBe(
      "GIT_WORK_TREE is set",
    );
    expect(repositoryWithoutMarker(temporary(), {})).toBeNull();
    // A probe that cannot start Git, as on a machine without it.
    withoutGit();
    const spawn = spyOn(childProcess, "spawnSync").mockImplementation((() => ({
      error: new Error("spawn git ENOENT"),
      status: null,
    })) as unknown as typeof childProcess.spawnSync);
    try {
      expect(workspaceWithoutGit(bare)).toBeNull();
      expect(workspaceWithoutGit(temporary())).toBe("git_unavailable");
    } finally {
      spawn.mockRestore();
    }
  });

  test("Git is missing only for a repository with no executable anywhere", () => {
    const root = repository();
    expect(gitAvailable()).toBe(true);
    expect(gitMissingIn(root)).toBe(false);
    withoutGit();
    expect(gitAvailable()).toBe(false);
    expect(gitMissingIn(root)).toBe(true);
    expect(gitMissingIn(temporary())).toBe(false);
    overrideGitLookup({ locations: () => [GIT] });
    expect(gitAvailable()).toBe(true);
  });

  test("the session start warns with the branch, or says why Kibi refuses", () => {
    const root = repository();
    withoutGit();
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
    expect(checkoutSessionNote(root)).toBe(gitMissingAdvisory("main"));
    process.env.KIBI_BRANCH = " named ";
    expect(checkoutSessionNote(root)).toBe(gitMissingAdvisory("named"));
    Reflect.deleteProperty(process.env, "KIBI_BRANCH");
    writeFileSync(path.join(root, ".git", "HEAD"), "nonsense\n");
    const refused = checkoutSessionNote(root);
    expect(refused).toStartWith(
      gitMissingRefusal(
        `${path.join(root, ".git", "HEAD")} does not name a branch`,
      ),
    );
    expect(refused).toContain("ask the person once whether to install Git");
  });

  test("the warning names every check that did not run and the fix", () => {
    const names = GIT_MISSING_NOT_CHECKED.map((entry) => entry.check);
    expect(notCheckedNames()).toBe(names.join(", "));
    expect(notCheckedLine()).toContain("never passed");
    const warning = gitMissingAdvisory("topic");
    expect(warning).toContain("read branch 'topic'");
    expect(warning).toContain("ask the person once whether to install it");
    expect(warning).toContain(notCheckedNames());
    expect(gitMissingRefusal("why")).toContain(": why. It refuses");
  });
});
