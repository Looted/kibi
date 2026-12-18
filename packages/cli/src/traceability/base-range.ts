import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { InputError } from "../cli-errors.js";

/**
 * A scratch repository that holds a commit range as one staged commit: its
 * HEAD is the range's merge-base and its index and working tree are the
 * range's final tree, so `kibi check --staged` run in it judges the whole
 * range the way the commit gate judges one commit.
 */
export type BaseRangeRepo = Readonly<{
  /** The scratch repository's root, to run the staged gate in. */
  root: string;
  /** The commit the range starts from: merge-base(base, HEAD). */
  mergeBase: string;
  /** Removes the scratch repository; the real repository is never touched. */
  dispose: () => void;
}>;

type GitRunner = (args: readonly string[], cwd: string) => string;

const defaultGit: GitRunner = (args, cwd) => {
  // The real index and object store belong to the caller; the scratch
  // repository must not inherit them.
  const {
    GIT_INDEX_FILE: _index,
    GIT_DIR: _dir,
    GIT_WORK_TREE: _tree,
    GIT_OBJECT_DIRECTORY: _objects,
    GIT_ALTERNATE_OBJECT_DIRECTORIES: _alternates,
    ...env
  } = process.env;
  return execFileSync("git", [...args], {
    cwd,
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    // rationale: keeps git's stdin closed and its stderr off the terminal;
    // a failure is reported through the thrown error.
    // Stryker disable next-line ArrayDeclaration
    stdio: ["ignore", "pipe", "pipe"],
  });
};

/** The ref names the scratch repository's HEAD branch; never a real branch. */
const SCRATCH_BRANCH = "kibi-base-range";

/**
 * Builds the scratch repository for the range merge-base(`base`, HEAD)..HEAD.
 * It shares the real repository's objects through `objects/info/alternates`
 * and checks the range's final tree out into its own working directory, so
 * the real index, HEAD and working tree are never read for writing. A
 * `node_modules` directory beside the real repository is linked in so the
 * gate finds the workspace's plugins.
 */
export function prepareBaseRange(
  workspaceRoot: string,
  base: string,
  git: GitRunner = defaultGit,
): BaseRangeRepo {
  if (base.trim() === "" || base.startsWith("-"))
    throw new InputError(
      "VALIDATION_FAILED",
      `"${base}" is not a ref to judge the range from. Name a branch, tag or commit, for example origin/main.`,
    );
  const run = (args: readonly string[], cwd = workspaceRoot) => git(args, cwd);
  const resolve = (rev: string): string => {
    try {
      return run([
        "rev-parse",
        "--verify",
        "--quiet",
        `${rev}^{commit}`,
      ]).trim();
    } catch {
      throw new InputError(
        "VALIDATION_FAILED",
        `${rev === "HEAD" ? "HEAD" : `"${base}"`} does not name a commit in this repository, so there is no range to judge. In CI, fetch the base branch first (for example actions/checkout with fetch-depth: 0).`,
      );
    }
  };
  resolve(base);
  const head = resolve("HEAD");
  let mergeBase: string;
  try {
    mergeBase = run(["merge-base", `${base}^{commit}`, "HEAD"]).trim();
  } catch {
    mergeBase = "";
  }
  if (mergeBase === "")
    throw new InputError(
      "VALIDATION_FAILED",
      `"${base}" and HEAD share no commit in the history this clone holds, so the range cannot be judged. In CI, fetch the full history (for example actions/checkout with fetch-depth: 0).`,
    );
  const objects = path.resolve(
    workspaceRoot,
    run(["rev-parse", "--git-path", "objects"]).trim(),
  );
  const root = mkdtempSync(path.join(tmpdir(), "kibi-base-range-"));
  const dispose = () => rmSync(root, { recursive: true, force: true });
  try {
    run(["init", "--quiet"], root);
    mkdirSync(path.join(root, ".git", "objects", "info"), { recursive: true });
    writeFileSync(
      path.join(root, ".git", "objects", "info", "alternates"),
      `${objects}\n`,
    );
    run(["update-ref", `refs/heads/${SCRATCH_BRANCH}`, mergeBase], root);
    run(["symbolic-ref", "HEAD", `refs/heads/${SCRATCH_BRANCH}`], root);
    // The index and working tree hold the range's final tree, so the diff
    // the gate judges is the whole range against its merge-base.
    run(["read-tree", head], root);
    run(["checkout-index", "--all", "--force"], root);
    const modules = path.join(workspaceRoot, "node_modules");
    if (existsSync(modules))
      symlinkSync(modules, path.join(root, "node_modules"), "dir");
  } catch (error) {
    dispose();
    throw error;
  }
  return { root, mergeBase, dispose };
}
