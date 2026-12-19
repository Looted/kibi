/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { execFileSync, spawn, spawnSync } from "node:child_process";
import {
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
import { devNull, tmpdir } from "node:os";
import path from "node:path";
import {
  PROOF_TEST_REPORT_ENV,
  proofTestReportPath,
} from "../../proof/command-test-report.js";
import { PROOF_RUNS_DIR } from "../../proof/integrations.js";
import type { ProofIntegration } from "../../proof/integrations.js";
import { PROOF_CERTIFICATES_ENV } from "../../public/proof-certificates.js";
import type { ReplayFile } from "./replay-base.js";
import type { ReplayRunDeps, ReplayRunOutput } from "./replay-base-run.js";

const GIT_MAX_BUFFER = 256 * 1024 * 1024;
/** How much of a run's output is kept for the report. */
const OUTPUT_TAIL_CHARS = 4000;
const TERM_GRACE_MS = 2000;

/**
 * Variables Git sets for a hook (and `kibi check --changed` for its scratch
 * index) that point a command at the repository being committed. A command
 * the replay starts must find its own repository, so it never inherits them:
 * `git worktree add` would otherwise check the replay tree out into the real
 * index.
 */
const REPOSITORY_ENV = [
  "GIT_DIR",
  "GIT_WORK_TREE",
  "GIT_INDEX_FILE",
  "GIT_PREFIX",
  "GIT_COMMON_DIR",
  "GIT_OBJECT_DIRECTORY",
  "GIT_ALTERNATE_OBJECT_DIRECTORIES",
  "GIT_QUARANTINE_PATH",
  "GIT_NAMESPACE",
] as const;

/** `env` without the variables that name the repository a hook runs for. */
export function withoutRepositoryEnv(
  env: NodeJS.ProcessEnv,
): NodeJS.ProcessEnv {
  const clean = { ...env };
  for (const name of REPOSITORY_ENV) delete clean[name];
  return clean;
}

function git(cwd: string, args: readonly string[]): Buffer {
  return execFileSync("git", [...args], {
    cwd,
    maxBuffer: GIT_MAX_BUFFER,
    stdio: ["ignore", "pipe", "pipe"],
    env: withoutRepositoryEnv(process.env),
  });
}

/**
 * A commit object holding `tree` on top of `parent`, so the replay can check
 * the tree out like any revision. It is written to the object database only:
 * no ref, index or working tree changes. Without `tree`, the index content.
 */
export function stagedCommit(
  root: string,
  parent: string,
  tree?: string,
): string {
  const run = (args: string[]): string =>
    execFileSync("git", args, {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      env: {
        ...process.env,
        GIT_AUTHOR_NAME: "kibi",
        GIT_AUTHOR_EMAIL: "kibi@localhost",
        GIT_COMMITTER_NAME: "kibi",
        GIT_COMMITTER_EMAIL: "kibi@localhost",
      },
    })
      .toString()
      .trim();
  return run([
    "commit-tree",
    tree ?? run(["write-tree"]),
    "-p",
    parent,
    "-m",
    "staged",
  ]);
}

/**
 * Link the workspace's ignored entries (installed dependencies, build output)
 * into a checkout of a revision, which a clean checkout lacks. Returns the
 * links made; removing a link never touches what it points at.
 */
export function linkIgnoredEntries(
  workspaceRoot: string,
  directory: string,
): string[] {
  const links: string[] = [];
  for (const entry of ignoredEntries(workspaceRoot)) {
    const target = path.join(directory, entry);
    if (lstatSyncSafe(target)) continue;
    mkdirSync(path.dirname(target), { recursive: true });
    const source = path.join(workspaceRoot, entry);
    if (path.basename(entry) === "node_modules")
      mirrorNodeModules(source, target, workspaceRoot, directory);
    else symlinkSync(source, target);
    links.push(target);
  }
  return links;
}

export type ReplayWorktree = Readonly<{
  /** The temporary tree the old tests run in. */
  directory: string;
  restoreBase: ReplayRunDeps["restoreBase"];
  restoreHead: ReplayRunDeps["restoreHead"];
  readSources: ReplayRunDeps["readSources"];
  run: ReplayRunDeps["run"];
  /** Remove the temporary tree. */
  dispose(): void;
  /** Stop the run in progress, if any, and remove the tree (on a signal). */
  stop(): void;
}>;

/**
 * Ignored files and directories of the workspace (installed dependencies,
 * build output) that a clean checkout of head lacks. Entries under `.kb/` are
 * left out: knowledge and proof state belong to the revision under test.
 */
function ignoredEntries(workspaceRoot: string): string[] {
  const listed = git(workspaceRoot, [
    "ls-files",
    "--others",
    "--ignored",
    "--exclude-standard",
    "--directory",
    "-z",
  ]).toString("utf8");
  return listed
    .split("\0")
    .map((entry) => entry.replace(/\/$/, ""))
    .filter((entry) => entry !== "" && !entry.startsWith(".kb/"));
}

/**
 * Check out head in a temporary Git worktree and link the workspace's ignored
 * dependency and build directories into it, so the old tests run against the
 * head code with the toolchain the workspace already has. The workspace
 * itself is never written to.
 */
export function createReplayWorktree(input: {
  workspaceRoot: string;
  baseCommit: string;
  headCommit: string;
  timeoutMs: number;
  /** How long a stopped run may take to exit before it is killed. */
  killGraceMs?: number;
}): ReplayWorktree {
  const directory = mkdtempSync(path.join(tmpdir(), "kibi-replay-base-"));
  const links: string[] = [];
  const dispose = (): void => {
    // Removing a link never touches what it points at.
    for (const link of links) rmSync(link, { recursive: true, force: true });
    rmSync(directory, { recursive: true, force: true });
    // Drops the registration of the tree just removed. It reports nothing: a
    // failure here must not hide the replay's results.
    spawnSync("git", ["worktree", "prune"], {
      cwd: input.workspaceRoot,
      stdio: "ignore",
      env: withoutRepositoryEnv(process.env),
    });
  };
  try {
    // The checkout must not run the repository's hooks (post-checkout of a
    // tool that syncs, say): the replay tree is scratch space.
    git(input.workspaceRoot, [
      "-c",
      `core.hooksPath=${devNull}`,
      "worktree",
      "add",
      "--detach",
      "--force",
      directory,
      input.headCommit,
    ]);
    links.push(...linkIgnoredEntries(input.workspaceRoot, directory));
  } catch (error) {
    dispose();
    throw error;
  }

  const restoreBase: ReplayRunDeps["restoreBase"] = (file: ReplayFile) => {
    const content = git(input.workspaceRoot, [
      "show",
      `${input.baseCommit}:${file.basePath as string}`,
    ]);
    const target = path.join(directory, file.path);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  };
  const restoreHead: ReplayRunDeps["restoreHead"] = (file: ReplayFile) => {
    if (file.deleted) {
      rmSync(path.join(directory, file.path), { force: true });
      return;
    }
    git(directory, ["checkout", input.headCommit, "--", file.path]);
  };
  const show = (commit: string, file: string | undefined): string => {
    if (file === undefined) return "";
    try {
      return git(input.workspaceRoot, ["show", `${commit}:${file}`]).toString(
        "utf8",
      );
    } catch {
      return "";
    }
  };
  const readSources: ReplayRunDeps["readSources"] = (file) => ({
    base: show(input.baseCommit, file.basePath),
    head: file.deleted ? "" : show(input.headCommit, file.path),
  });
  let active: { stop(): void } | undefined;
  const run: ReplayRunDeps["run"] = async ({
    integration,
    testId,
    testFiles,
  }) =>
    runIntegration(
      directory,
      input,
      integration,
      testId,
      testFiles,
      (current) => {
        active = current;
      },
    );
  const stop = (): void => {
    active?.stop();
    dispose();
  };
  return {
    directory,
    restoreBase,
    restoreHead,
    readSources,
    run,
    dispose,
    stop,
  };
}

/**
 * A `node_modules` of the replay tree: every package of the workspace's own
 * one linked in, except the links to the workspace's own packages, which
 * point at the replay tree's copy of them so the old tests import the head
 * code, not the workspace's.
 */
function mirrorNodeModules(
  source: string,
  target: string,
  workspaceRoot: string,
  directory: string,
  depth = 0,
): void {
  mkdirSync(target, { recursive: true });
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name);
    const to = path.join(target, entry.name);
    if (entry.isSymbolicLink()) {
      const resolved = path.resolve(source, readlinkSync(from));
      const relative = path.relative(workspaceRoot, resolved);
      const own =
        !relative.startsWith("..") &&
        !path.isAbsolute(relative) &&
        !relative.split(path.sep).includes("node_modules");
      symlinkSync(own ? path.join(directory, relative) : resolved, to);
    } else if (entry.isDirectory() && entry.name.startsWith("@") && depth === 0)
      mirrorNodeModules(from, to, workspaceRoot, directory, 1);
    else symlinkSync(from, to);
  }
}

/**
 * Signal a run and, on POSIX, the process group it leads, so the test
 * runner's workers stop with it. A run that already ended is not an error.
 */
export function signalRun(
  child: { pid?: number | undefined; kill(signal: NodeJS.Signals): unknown },
  ownGroup: boolean,
  signal: NodeJS.Signals,
  killGroup: (pid: number, signal: NodeJS.Signals) => unknown = process.kill,
): void {
  try {
    if (ownGroup && child.pid !== undefined) killGroup(-child.pid, signal);
    else child.kill(signal);
  } catch {
    // The run already ended.
  }
}

function lstatSyncSafe(target: string): boolean {
  try {
    lstatSync(target);
    return true;
  } catch {
    return false;
  }
}

/** The environment `kibi prove` gives a command integration, for one test. */
async function runIntegration(
  directory: string,
  input: { headCommit: string; timeoutMs: number; killGraceMs?: number },
  integration: ProofIntegration,
  testId: string,
  testFiles: readonly string[],
  track: (current: { stop(): void } | undefined) => void,
): Promise<ReplayRunOutput> {
  const { commandEnvironment } = await import("../../commands/prove.js");
  const artifactPath = path.resolve(
    directory,
    integration.artifact ?? path.join(PROOF_RUNS_DIR, `${integration.id}.json`),
  );
  const reportPath = proofTestReportPath(artifactPath);
  const certificateDir = path.join(
    directory,
    PROOF_RUNS_DIR,
    "certificates",
    integration.id,
  );
  mkdirSync(path.dirname(artifactPath), { recursive: true });
  mkdirSync(certificateDir, { recursive: true });
  rmSync(reportPath, { force: true });
  const env: NodeJS.ProcessEnv = {
    ...withoutRepositoryEnv(
      commandEnvironment(
        integration,
        integration.command,
        input.headCommit,
        directory,
        [testId],
        artifactPath,
      ),
    ),
    [PROOF_TEST_REPORT_ENV]: reportPath,
    [PROOF_CERTIFICATES_ENV]: certificateDir,
    KIBI_PROOF_SOURCE_FILES: JSON.stringify([...testFiles].sort()),
  };
  // A ledger of earlier unit results must never stand in for the old test.
  delete env.KIBI_PROOF_UNIT_RESULTS;
  const [command, ...args] = integration.command as [string, ...string[]];
  const started = Date.now();
  const outcome = await new Promise<{
    exitCode: number;
    timedOut: boolean;
    output: string;
  }>((resolve) => {
    const ownGroup = process.platform !== "win32";
    let tail = "";
    let timedOut = false;
    const keep = (chunk: Buffer): void => {
      tail = (tail + chunk.toString("utf8")).slice(-OUTPUT_TAIL_CHARS);
    };
    const child = spawn(command, args, {
      cwd: directory,
      env,
      shell: false,
      stdio: ["ignore", "pipe", "pipe"],
      detached: ownGroup,
    });
    child.stdout.on("data", keep);
    child.stderr.on("data", keep);
    const stop = (signal: NodeJS.Signals): void =>
      signalRun(child, ownGroup, signal);
    track({ stop: () => stop("SIGTERM") });
    const timer = setTimeout(() => {
      timedOut = true;
      stop("SIGTERM");
      setTimeout(
        () => stop("SIGKILL"),
        input.killGraceMs ?? TERM_GRACE_MS,
      ).unref();
    }, input.timeoutMs);
    child.once("error", (error) => {
      clearTimeout(timer);
      track(undefined);
      resolve({ exitCode: 127, timedOut: false, output: String(error) });
    });
    child.once("close", (code) => {
      clearTimeout(timer);
      track(undefined);
      resolve({ exitCode: code ?? 1, timedOut, output: tail });
    });
  });
  let report: unknown;
  try {
    report = JSON.parse(readFileSync(reportPath).toString());
  } catch {
    report = undefined;
  }
  return {
    ...outcome,
    ...(report === undefined ? {} : { report }),
    durationMs: Date.now() - started,
  };
}
