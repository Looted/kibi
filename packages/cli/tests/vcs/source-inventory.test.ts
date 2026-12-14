import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { GitListingFailure, failureReason } from "../../src/cli-errors.js";
import { nodeGit } from "../../src/public/operations/node-ports.js";
import {
  authoredSources,
  authoredSourcesSync,
  kbFilesOnDisk,
} from "../../src/vcs/source-inventory.js";
import {
  cleanup,
  gitRepository,
  isolateFromRepositories,
  plainDirectory,
  write,
} from "./vcs-fixtures.js";

beforeEach(isolateFromRepositories);
afterEach(cleanup);

describe("authoredSources", () => {
  test("in a repository the tracked files are listed, under the pathspec only", async () => {
    const root = gitRepository();
    write(root, ".kb/requirements/REQ-a.md", "a");
    write(root, ".kb/requirements/REQ-b.md", "b");
    write(root, "src/a ts.ts", "x");
    execFileSync("git", [
      "-C",
      root,
      "add",
      ".kb/requirements/REQ-a.md",
      "src",
    ]);
    expect(await authoredSources(root)).toStrictEqual({
      kind: "git",
      tracked: new Set([".kb/requirements/REQ-a.md", "src/a ts.ts"]),
    });
    expect(authoredSourcesSync(root, [".kb"])).toStrictEqual({
      kind: "git",
      tracked: new Set([".kb/requirements/REQ-a.md"]),
    });
  });

  test("a repository with nothing tracked lists nothing", async () => {
    const root = gitRepository();
    expect(await authoredSources(root, [".kb"])).toStrictEqual({
      kind: "git",
      tracked: new Set(),
    });
  });

  test("outside any repository every file on disk is input", async () => {
    const root = plainDirectory();
    expect(await authoredSources(root)).toStrictEqual({ kind: "disk" });
    expect(authoredSourcesSync(root, [".kb"])).toStrictEqual({ kind: "disk" });
  });

  test("a repository Git refuses keeps Git's failure", async () => {
    const root = plainDirectory();
    fs.mkdirSync(path.join(root, ".git"));
    await expect(authoredSources(root)).rejects.toThrow();
    expect(() => authoredSourcesSync(root)).toThrow();
  });

  test("a repository Git refuses is a coded refusal, not a bare child-process error", async () => {
    const root = plainDirectory();
    fs.mkdirSync(path.join(root, ".git"));
    const refused = await authoredSources(root).catch(
      (error: unknown) => error,
    );
    expect(refused).toBeInstanceOf(GitListingFailure);
    expect(refused).toMatchObject({ retryable: false });
    expect((refused as GitListingFailure).code).toMatch(
      /^(GIT_REPOSITORY_UNREADABLE|GIT_NOT_AVAILABLE|BRANCH_UNRESOLVED)$/,
    );
    expect((refused as Error).message).toContain("git status");
    expect((refused as Error).cause).toBeDefined();
    expect(() => authoredSourcesSync(root)).toThrow(GitListingFailure);
    await expect(nodeGit.workspaceSnapshot!(root)).rejects.toBeInstanceOf(
      GitListingFailure,
    );
  });

  test("a listing that fails inside a readable repository names Git's own reason", async () => {
    const root = gitRepository();
    const bin = path.join(root, "..", `fake-git-${path.basename(root)}`);
    fs.mkdirSync(bin);
    const real = execFileSync("which", ["git"], { encoding: "utf8" }).trim();
    const script = path.join(bin, "git");
    fs.writeFileSync(
      script,
      `#!/bin/sh\ncase " $* " in *" ls-files "*) echo "fatal: detected dubious ownership in repository" >&2; exit 128;; esac\nexec "${real}" "$@"\n`,
      { mode: 0o755 },
    );
    const savedPath = process.env.PATH;
    process.env.PATH = `${bin}${path.delimiter}${savedPath}`;
    try {
      const refused = await authoredSources(root).catch(
        (error: unknown) => error,
      );
      expect(refused).toBeInstanceOf(GitListingFailure);
      expect((refused as GitListingFailure).code).toBe(
        "GIT_REPOSITORY_UNREADABLE",
      );
      expect((refused as Error).message).toContain("dubious ownership");
      expect((refused as Error).message).not.toContain("Command failed");
      await expect(nodeGit.workspaceSnapshot!(root)).rejects.toBeInstanceOf(
        GitListingFailure,
      );
    } finally {
      process.env.PATH = savedPath;
      fs.rmSync(bin, { recursive: true, force: true });
    }
  });
});

describe("failureReason", () => {
  test("is the first line of stderr, else of the message, else the value", () => {
    expect(failureReason({ stderr: "fatal: x\nmore", message: "m" })).toBe(
      "fatal: x",
    );
    expect(failureReason({ stderr: "  ", message: "Command failed\nx" })).toBe(
      "Command failed",
    );
    expect(failureReason("plain")).toBe("plain");
    expect(failureReason(undefined)).toBe("undefined");
  });
});

describe("kbFilesOnDisk", () => {
  test("lists every file under .kb, sorted, dot files included", () => {
    const root = plainDirectory();
    write(root, ".kb/symbols.yaml", "");
    write(root, ".kb/adr/ADR-1.md", "");
    write(root, ".kb/.hidden", "");
    write(root, "README.md", "");
    fs.mkdirSync(path.join(root, ".kb", "empty"));
    expect(kbFilesOnDisk(root)).toEqual([
      ".kb/.hidden",
      ".kb/adr/ADR-1.md",
      ".kb/symbols.yaml",
    ]);
  });
});
