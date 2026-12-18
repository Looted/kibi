import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { InputError } from "../../src/cli-errors.js";
import { prepareBaseRange } from "../../src/traceability/base-range.js";

let root: string;
const cleanEnv = () => {
  const {
    GIT_INDEX_FILE: _i,
    GIT_DIR: _d,
    GIT_WORK_TREE: _w,
    GIT_OBJECT_DIRECTORY: _o,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: _a,
    ...env
  } = process.env;
  return env;
};
const git = (args: string[], cwd = root) =>
  execFileSync("git", args, {
    cwd,
    env: cleanEnv(),
    encoding: "utf8",
  }).trim();
const write = (file: string, text: string) => {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
};
const commit = (message: string) => {
  git(["add", "-A"]);
  git([
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.com",
    "commit",
    "-q",
    "-m",
    message,
  ]);
  return git(["rev-parse", "HEAD"]);
};

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-base-range-test-"));
  git(["init", "-q", "-b", "main"]);
  write("a.txt", "one\n");
  write("keep.txt", "keep\n");
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const refusal = (fn: () => unknown): InputError => {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(InputError);
    return error as InputError;
  }
  throw new Error("expected a refusal");
};

describe("prepareBaseRange", () => {
  test("holds the range's tree staged over its merge-base, without touching the real repository", () => {
    const first = commit("first");
    git(["checkout", "-q", "-b", "topic"]);
    write("a.txt", "two\n");
    write("new.txt", "added\n");
    commit("topic 1");
    rmSync(path.join(root, "keep.txt"));
    const head = commit("topic 2");
    // The base branch moves on after the fork: its change is not the range's.
    git(["checkout", "-q", "main"]);
    write("later.txt", "later\n");
    commit("main moves on");
    git(["checkout", "-q", "topic"]);
    write("dirty.txt", "uncommitted\n");
    const indexBefore = git(["ls-files", "--stage"]);
    const headBefore = git(["rev-parse", "HEAD"]);

    const range = prepareBaseRange(root, "main");
    try {
      expect(range.mergeBase).toBe(first);
      expect(git(["rev-parse", "HEAD"], range.root)).toBe(first);
      expect(git(["diff", "--cached", "--name-status"], range.root)).toBe(
        "M\ta.txt\nD\tkeep.txt\nA\tnew.txt",
      );
      expect(git(["write-tree"], range.root)).toBe(
        git(["rev-parse", `${head}^{tree}`]),
      );
      // The working tree is the range's final tree: committed, not dirty.
      expect(readFileSync(path.join(range.root, "a.txt"), "utf8")).toBe(
        "two\n",
      );
      expect(existsSync(path.join(range.root, "dirty.txt"))).toBe(false);
      expect(existsSync(path.join(range.root, "later.txt"))).toBe(false);
      expect(git(["diff", "--name-only"], range.root)).toBe("");
    } finally {
      range.dispose();
    }
    expect(existsSync(range.root)).toBe(false);
    expect(git(["ls-files", "--stage"])).toBe(indexBefore);
    expect(git(["rev-parse", "HEAD"])).toBe(headBefore);
    expect(git(["status", "--porcelain"])).toBe("?? dirty.txt");
    expect(git(["branch", "--list"])).not.toContain("kibi-base-range");
  });

  test("an empty range stages nothing", () => {
    commit("first");
    const range = prepareBaseRange(root, "HEAD");
    try {
      expect(git(["diff", "--cached", "--name-only"], range.root)).toBe("");
    } finally {
      range.dispose();
    }
  });

  test("links the workspace's node_modules so the gate finds its plugins", () => {
    commit("first");
    mkdirSync(path.join(root, "node_modules"));
    const range = prepareBaseRange(root, "HEAD");
    try {
      expect(
        lstatSync(path.join(range.root, "node_modules")).isSymbolicLink(),
      ).toBe(true);
    } finally {
      range.dispose();
    }
    expect(existsSync(path.join(root, "node_modules"))).toBe(true);
  });

  test("ignores the Git environment of the process that asks", () => {
    commit("first");
    const saved = process.env.GIT_INDEX_FILE;
    process.env.GIT_INDEX_FILE = path.join(root, "not-the-index");
    try {
      const range = prepareBaseRange(root, "HEAD");
      range.dispose();
    } finally {
      if (saved === undefined)
        Reflect.deleteProperty(process.env, "GIT_INDEX_FILE");
      else process.env.GIT_INDEX_FILE = saved;
    }
  });

  test.each(["", "  ", "--all", "-x"])(
    "refuses %p as a ref, by code",
    (base) => {
      commit("first");
      const error = refusal(() => prepareBaseRange(root, base));
      expect(error.code).toBe("VALIDATION_FAILED");
      expect(error.retryable).toBe(false);
      expect(error.detail).toContain("not a ref");
    },
  );

  test("refuses a ref that names no commit, pointing at the history to fetch", () => {
    commit("first");
    const error = refusal(() => prepareBaseRange(root, "origin/nope"));
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.detail).toContain('"origin/nope" does not name a commit');
    expect(error.detail).toContain("fetch-depth: 0");
  });

  test("refuses a repository with no commit to judge", () => {
    const error = refusal(() => prepareBaseRange(root, "main"));
    expect(error.code).toBe("VALIDATION_FAILED");
  });

  test("refuses a HEAD that names no commit", () => {
    const first = commit("first");
    const error = refusal(() =>
      prepareBaseRange(root, first, (args, cwd) => {
        if (args.includes("HEAD^{commit}")) throw new Error("no head");
        return execFileSync("git", [...args], { cwd, encoding: "utf8" });
      }),
    );
    expect(error.detail).toStartWith("HEAD does not name a commit");
  });

  test("refuses histories that share no commit", () => {
    commit("first");
    git(["checkout", "-q", "--orphan", "other"]);
    git(["rm", "-rfq", "."]);
    write("b.txt", "other\n");
    commit("unrelated");
    const error = refusal(() => prepareBaseRange(root, "main"));
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.detail).toContain("share no commit");
    expect(error.detail).toContain("fetch-depth: 0");
  });

  test("removes the scratch repository when building it fails", () => {
    commit("first");
    const made: string[] = [];
    expect(() =>
      prepareBaseRange(root, "HEAD", (args, cwd) => {
        if (args[0] === "read-tree") {
          made.push(cwd);
          throw new Error("read-tree failed");
        }
        return execFileSync("git", [...args], {
          cwd,
          encoding: "utf8",
        });
      }),
    ).toThrow("read-tree failed");
    expect(made.length).toBe(1);
    expect(existsSync(made[0] as string)).toBe(false);
  });
});
