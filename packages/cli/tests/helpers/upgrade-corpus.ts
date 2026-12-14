import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

/**
 * The per-release knowledge-base corpus: small KBs a published Kibi CLI wrote,
 * kept as one JSON file per CLI version so the current CLI can be run against
 * what older releases left behind (see `scripts/build-kb-corpus.ts` for the
 * generator and the Development section of the README for the workflow).
 *
 * A corpus file holds the files every scenario shares (`base`) and, per
 * scenario, the files that differ plus a recipe for recreating the Git state
 * the CLI left the working tree in. Branch stores are not kept: they are
 * derived data, and a half-restored store is a state no CLI produces. Each
 * branch keeps its `branch.json` and `sync-cache.json`, so the sync baseline
 * the upgrade rules read is the one the old CLI recorded.
 */

export const CORPUS_FORMAT = 1;

/** One commit of the recorded Git history. */
export type CorpusCommit = Readonly<{
  /** Branch the commit lands on; created from the current HEAD when missing. */
  branch: string;
  files: readonly string[];
  /** Branch merged into `branch` instead of committing `files`. */
  merge?: string;
  /** Content the file had in the commit when it differs from the final tree. */
  contents?: Readonly<Record<string, string>>;
}>;

export type CorpusGit = Readonly<{
  commits: readonly CorpusCommit[];
  /** Branch checked out at the end. */
  branch: string;
  /** Paths staged but not committed; every other file stays untracked. */
  staged: readonly string[];
}>;

export type CorpusScenario = Readonly<{
  description: string;
  /** Files that differ from `base` (or are missing there). */
  files: Readonly<Record<string, string>>;
  /** Files of `base` this scenario does not have. */
  without?: readonly string[];
  git: CorpusGit;
  /** `rule entityId` of each blocking `kibi check` finding on the CLI that wrote it. */
  ownBlocking: readonly string[];
}>;

export type CorpusFileContent = Readonly<{
  format: number;
  /** npm package the fixtures were written with, for example `kibi-cli@2.47.1`. */
  cli: string;
  /** What `kibi --version` printed. */
  version: string;
  base: Readonly<Record<string, string>>;
  scenarios: Readonly<Record<string, CorpusScenario>>;
}>;

export function serializeCorpusFile(content: CorpusFileContent): string {
  return `${JSON.stringify(content, null, 1)}\n`;
}

export function parseCorpusFile(text: string): CorpusFileContent {
  const parsed = JSON.parse(text) as CorpusFileContent;
  if (parsed.format !== CORPUS_FORMAT) {
    throw new Error(`unsupported corpus format ${String(parsed.format)}`);
  }
  return parsed;
}

/** The files of one scenario. */
export function scenarioTree(
  file: CorpusFileContent,
  name: string,
): Record<string, string> {
  const scenario = file.scenarios[name];
  if (scenario === undefined) throw new Error(`no scenario ${name}`);
  const tree = { ...file.base, ...scenario.files };
  for (const removed of scenario.without ?? [])
    Reflect.deleteProperty(tree, removed);
  return tree;
}

function writeTree(root: string, tree: Readonly<Record<string, string>>): void {
  for (const [relative, content] of Object.entries(tree)) {
    const target = path.join(root, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
}

/** Run git with a fixed identity, no hooks and no signing. */
export function git(root: string, args: readonly string[]): string {
  const result = spawnSync(
    "git",
    [
      "-c",
      "user.name=Corpus",
      "-c",
      "user.email=corpus@example.com",
      "-c",
      "commit.gpgsign=false",
      "-c",
      "core.hooksPath=/dev/null",
      "-c",
      "advice.detachedHead=false",
      ...args,
    ],
    { cwd: root, encoding: "utf8" },
  );
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout;
}

/** Recreate a scenario: its files, its history, its index, its checked-out branch. */
export function restoreScenario(
  file: CorpusFileContent,
  name: string,
  root: string,
): void {
  const tree = scenarioTree(file, name);
  const scenario = file.scenarios[name] as CorpusScenario;
  // The first commit always lands on `main`; a later branch forks from HEAD.
  git(root, ["init", "-q", "-b", "main"]);
  const created = new Set<string>(["main"]);
  let current = "main";
  for (const commit of scenario.git.commits) {
    if (commit.branch !== current) {
      const create = created.has(commit.branch) ? [] : ["-b"];
      git(root, ["checkout", "-q", ...create, commit.branch]);
      created.add(commit.branch);
      current = commit.branch;
    }
    if (commit.merge !== undefined) {
      git(root, ["merge", "-q", "--no-edit", commit.merge]);
      continue;
    }
    writeTree(root, { ...tree, ...commit.contents });
    git(root, ["add", "-f", "--", ...commit.files]);
    git(root, ["commit", "-q", "-m", `corpus ${commit.files.length}`]);
  }
  if (current !== scenario.git.branch) {
    git(root, ["checkout", "-q", scenario.git.branch]);
  }
  writeTree(root, tree);
  if (scenario.git.staged.length > 0) {
    git(root, ["add", "-f", "--", ...scenario.git.staged]);
  }
}
