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

import { execFileSync } from "node:child_process";
import path from "node:path";
import { replayCandidates } from "../operations/proof/replay-base-run.js";
import { createReplayWorktree } from "../operations/proof/replay-base-worktree.js";
import {
  REPLAY_BASE_VERSION,
  type ReplayReport,
  type ReplayResult,
  countOutcomes,
  countVerdicts,
  planReplayBase,
  renderReplayBase,
} from "../operations/proof/replay-base.js";
import { loadProofIntegrations } from "../proof/integrations.js";
import {
  captureDiffSnapshot,
  captureStagedSnapshot,
} from "../traceability/git-change-snapshot.js";
import { readSnapshotKnowledge } from "../traceability/snapshot-knowledge.js";
import { refuseWithoutGit } from "../vcs/git-boundary.js";

/** Longest a single replayed test may run before it is reported not runnable. */
export const DEFAULT_REPLAY_TIMEOUT_MINUTES = 30;

export type ProofReplayBaseOptions = Readonly<{
  /** The revision the change starts from; with `staged`, HEAD is the base. */
  base?: string;
  head?: string;
  /**
   * Judge the staged change: base is HEAD and head is the index content,
   * replayed in a temporary worktree with the staged tree checked out.
   */
  staged?: boolean;
  json?: boolean;
  /** Plan only: list the tests that would be replayed without running them. */
  dryRun?: boolean;
  timeoutMinutes?: number;
  /** Replay only these tests. */
  tests?: readonly string[];
  workspaceRoot?: string;
}>;

/** Parse a `--timeout <minutes>` value: a positive whole number. */
export function parseReplayTimeout(value: string): number {
  const minutes = /^[1-9]\d{0,4}$/.test(value.trim()) ? Number(value) : 0;
  if (minutes < 1)
    throw new Error(
      `proof replay-base: --timeout must be a whole number of minutes from 1 to 99999 (got '${value}')`,
    );
  return minutes;
}

function resolveCommit(root: string, ref: string): string {
  try {
    return execFileSync(
      "git",
      ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`],
      { cwd: root, stdio: ["ignore", "pipe", "pipe"] },
    )
      .toString()
      .trim();
  } catch {
    throw new Error(`proof replay-base: '${ref}' is not a commit`);
  }
}

/**
 * A commit object holding the index tree on top of HEAD, so the replay can
 * check the staged content out like any revision. It is written to the object
 * database only: no ref, index or working tree changes.
 */
function stagedCommit(root: string, parent: string): string {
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
    run(["write-tree"]),
    "-p",
    parent,
    "-m",
    "staged",
  ]);
}

/**
 * The base revision's knowledge, to tell the requirements the range restates.
 * A base whose knowledge cannot be read leaves that out of the report; it
 * never stops the replay.
 */
function baseKnowledge(
  snapshot: ReturnType<typeof captureDiffSnapshot>,
): Pick<Parameters<typeof planReplayBase>[0], "baseKnowledge"> {
  try {
    return {
      baseKnowledge: readSnapshotKnowledge(
        snapshot.readGit,
        snapshot.baseTree,
        snapshot.readBlobs,
      ),
    };
  } catch {
    return {};
  }
}

/**
 * Report, for every test that verifies a current firm requirement and whose
 * own source changed together with the code its requirement's receipts cover,
 * whether the test as it was at `base` still passes on the code at `head`.
 *
 * Report only: the exit code is 0 whatever the results, so the report can be
 * read before anything gates on it. Nothing in the workspace is written; the
 * old tests run in a temporary Git worktree of head.
 */
export async function proofReplayBaseCommand(
  options: ProofReplayBaseOptions,
): Promise<{ exitCode: number }> {
  const root = path.resolve(options.workspaceRoot ?? process.cwd());
  const refusal = refuseWithoutGit(
    root,
    "proof_replay",
    "kibi proof replay-base",
  );
  if (refusal !== null) return refusal;
  const staged = options.staged === true;
  if (staged && (options.base !== undefined || options.head !== undefined))
    throw new Error(
      "proof replay-base: --staged judges the index against HEAD; do not combine it with --base or --head",
    );
  if (!staged && options.base === undefined)
    throw new Error("proof replay-base: pass --base <ref> or --staged");
  const planStarted = Date.now();
  const base = staged ? "HEAD" : (options.base as string);
  const head = staged ? "index" : (options.head ?? "HEAD");
  const baseCommit = resolveCommit(root, base);
  const headCommit = staged
    ? stagedCommit(root, baseCommit)
    : resolveCommit(root, head);
  const snapshot = staged
    ? captureStagedSnapshot(root)
    : captureDiffSnapshot(root, baseCommit, headCommit);
  const planned = planReplayBase({
    knowledge: readSnapshotKnowledge(
      snapshot.readGit,
      snapshot.headTree,
      snapshot.readBlobs,
    ),
    ...baseKnowledge(snapshot),
    changes: snapshot.inventory,
  });
  const selected = new Set(options.tests ?? []);
  const plan =
    selected.size === 0
      ? planned
      : {
          ...planned,
          candidates: planned.candidates.filter((candidate) =>
            selected.has(candidate.testId),
          ),
          skipped: planned.skipped.filter((result) =>
            selected.has(result.testId),
          ),
        };

  const planMs = Date.now() - planStarted;
  const replayStarted = Date.now();
  let results: ReplayResult[];
  if (options.dryRun === true || plan.candidates.length === 0) {
    results = [...plan.skipped];
  } else {
    const worktree = createReplayWorktree({
      workspaceRoot: root,
      baseCommit,
      headCommit,
      timeoutMs:
        (options.timeoutMinutes ?? DEFAULT_REPLAY_TIMEOUT_MINUTES) * 60_000,
    });
    // Stopping kibi stops the run and removes the tree instead of leaving
    // both behind.
    const onSignal = (signal: "SIGINT" | "SIGTERM") => () => {
      worktree.stop();
      process.exit(signal === "SIGINT" ? 130 : 143);
    };
    const handlers = {
      SIGINT: onSignal("SIGINT"),
      SIGTERM: onSignal("SIGTERM"),
    };
    process.once("SIGINT", handlers.SIGINT);
    process.once("SIGTERM", handlers.SIGTERM);
    try {
      const replayed = await replayCandidates(
        plan.candidates,
        {
          integrations: loadProofIntegrations(worktree.directory),
          restoreBase: worktree.restoreBase,
          restoreHead: worktree.restoreHead,
          readSources: worktree.readSources,
          run: worktree.run,
        },
        (message) => process.stderr.write(`proof replay-base: ${message}\n`),
      );
      results = [...plan.skipped, ...replayed];
    } finally {
      process.off("SIGINT", handlers.SIGINT);
      process.off("SIGTERM", handlers.SIGTERM);
      worktree.dispose();
    }
  }
  results.sort((a, b) => (a.testId < b.testId ? -1 : 1));
  const report: ReplayReport = {
    version: REPLAY_BASE_VERSION,
    base,
    head,
    baseCommit,
    headCommit,
    firmTests: plan.firmTests,
    testsChanged: plan.testsChanged,
    counts: countOutcomes(results),
    verdicts: countVerdicts(results),
    timings: { planMs, replayMs: Date.now() - replayStarted },
    results,
    ...(options.dryRun === true ? { planned: plan.candidates } : {}),
  };
  process.stdout.write(
    options.json === true
      ? `${JSON.stringify(report, null, 2)}\n`
      : renderReplayBase(report),
  );
  return { exitCode: 0 };
}
