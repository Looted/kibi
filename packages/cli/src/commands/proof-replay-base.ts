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
  planReplayBase,
  renderReplayBase,
} from "../operations/proof/replay-base.js";
import { loadProofIntegrations } from "../proof/integrations.js";
import { captureDiffSnapshot } from "../traceability/git-change-snapshot.js";
import { readSnapshotKnowledge } from "../traceability/snapshot-knowledge.js";
import { refuseWithoutGit } from "../vcs/git-boundary.js";

/** Longest a single replayed test may run before it is reported not runnable. */
export const DEFAULT_REPLAY_TIMEOUT_MINUTES = 30;

export type ProofReplayBaseOptions = Readonly<{
  base: string;
  head?: string;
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
  const head = options.head ?? "HEAD";
  const baseCommit = resolveCommit(root, options.base);
  const headCommit = resolveCommit(root, head);
  const snapshot = captureDiffSnapshot(root, baseCommit, headCommit);
  const planned = planReplayBase({
    knowledge: readSnapshotKnowledge(
      snapshot.readGit,
      snapshot.headTree,
      snapshot.readBlobs,
    ),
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
    try {
      const replayed = await replayCandidates(
        plan.candidates,
        {
          integrations: loadProofIntegrations(worktree.directory),
          restoreBase: worktree.restoreBase,
          restoreHead: worktree.restoreHead,
          run: worktree.run,
        },
        (message) => process.stderr.write(`proof replay-base: ${message}\n`),
      );
      results = [...plan.skipped, ...replayed];
    } finally {
      worktree.dispose();
    }
  }
  results.sort((a, b) => (a.testId < b.testId ? -1 : 1));
  const report: ReplayReport = {
    version: REPLAY_BASE_VERSION,
    base: options.base,
    head,
    baseCommit,
    headCommit,
    firmTests: plan.firmTests,
    testsChanged: plan.testsChanged,
    counts: countOutcomes(results),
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
