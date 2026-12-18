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

import type { ExtractionResult } from "../../extractors/markdown.js";
import { loadProofIntegrations } from "../../proof/integrations.js";
import { replayCandidates } from "./replay-base-run.js";
import {
  type ReplayCandidate,
  type ReplayChange,
  type ReplayFile,
  type ReplayResult,
  isRestated,
  planReplayBase,
} from "./replay-base.js";
import {
  type ChecksComparison,
  type SourcePair,
  compareChecks,
} from "./replay-base-checks.js";
import { createReplayWorktree, stagedCommit } from "./replay-base-worktree.js";

/**
 * The commit-time warning about a weakened test (`kibi check --staged`, the
 * pre-commit hook). It never blocks and writes nothing.
 *
 * Cheap path, always: pick the tests that verify a current firm requirement
 * and change in the commit together with the code their receipts cover, then
 * compare each one's checks at HEAD and in the index. Only a test that lost
 * or loosened a check, on a requirement the commit leaves alone, is replayed:
 * its HEAD version runs against the staged tree. The warning is for a test
 * that then fails; one that passes means the old checks still hold.
 */

/** Turns the warning off when set to `0`, `false`, `no` or `off`. */
const COMMIT_WARNING_ENV = "KIBI_STAGED_WEAKENING_WARNING";
/** Whole seconds the confirming replay may take in total. */
const COMMIT_WARNING_TIMEOUT_ENV = "KIBI_STAGED_WEAKENING_TIMEOUT";
const DEFAULT_COMMIT_WARNING_TIMEOUT_SECONDS = 120;

type CommitWarningConfig = Readonly<{
  enabled: boolean;
  timeoutSeconds: number;
}>;

/** The warning's switch and replay budget, read from the environment. */
export function readCommitWarningConfig(
  env: NodeJS.ProcessEnv = process.env,
): CommitWarningConfig {
  const off = ["0", "false", "no", "off"].includes(
    String(env[COMMIT_WARNING_ENV]).trim().toLowerCase(),
  );
  const raw = (env[COMMIT_WARNING_TIMEOUT_ENV] ?? "").trim();
  const seconds = /^[1-9]\d{0,4}$/.test(raw) ? Number(raw) : undefined;
  return {
    enabled: !off,
    timeoutSeconds: seconds ?? DEFAULT_COMMIT_WARNING_TIMEOUT_SECONDS,
  };
}

/**
 * One finding of the warning, in the shape of the staged gate's advisory
 * diagnostics: it never blocks.
 *
 * - `test_weakened`: the HEAD version of the test fails on the staged code.
 * - `test_weakening_unconfirmed`: the test lost or loosened checks, but the
 *   replay could not say whether the old checks still hold.
 */
export type CommitWarning = Readonly<{
  id: "test_weakened" | "test_weakening_unconfirmed";
  severity: "warning";
  blocking: false;
  testId: string;
  requirementIds: readonly string[];
  /** The checks the test lost or loosened. */
  evidence: readonly string[];
  /** Why the replay could not confirm (unconfirmed warnings only). */
  reason?: string;
  /** The staged test source and covered code files. */
  testFiles: readonly string[];
  codeFiles: readonly string[];
  message: string;
  suggestion: string;
}>;

const EXITS =
  "Restore the check, or, if the rule really changed, supersede the requirement with the owner's words.";

function evidenceText(evidence: readonly string[]): string {
  const shown = evidence.slice(0, 5).join("; ");
  return evidence.length > 5
    ? `${shown}; and ${evidence.length - 5} more`
    : shown;
}

function warningFor(
  candidate: ReplayCandidate,
  checks: ChecksComparison,
  result: ReplayResult | undefined,
): CommitWarning | undefined {
  const base = {
    severity: "warning",
    blocking: false,
    testId: candidate.testId,
    requirementIds: candidate.requirementIds,
    evidence: checks.evidence,
    testFiles: candidate.testFiles.map((file) => file.path),
    codeFiles: candidate.codeFiles,
  } as const;
  const subject = `${candidate.testId} (verifies the firm requirement ${candidate.requirementIds.join(", ")})`;
  if (result?.outcome === "passes") return undefined;
  if (result?.outcome === "fails")
    return {
      ...base,
      id: "test_weakened",
      message: `${subject} lost or loosened checks in this commit, and its HEAD version fails on the staged code: ${evidenceText(checks.evidence)}. The requirement still holds as written, so the edit may have weakened what the test proves.`,
      suggestion: EXITS,
    };
  const reason =
    result?.reason ?? "the replay did not run (the budget was used up)";
  return {
    ...base,
    id: "test_weakening_unconfirmed",
    reason,
    message: `${subject} lost or loosened checks in this commit (${evidenceText(checks.evidence)}). Replaying its HEAD version on the staged code could not confirm whether the old checks still hold: ${reason}.`,
    suggestion: `${EXITS} To see the replay, run kibi proof replay-base --staged --tests ${candidate.testId}.`,
  };
}

type CommitWarningInput = Readonly<{
  workspaceRoot: string;
  /** HEAD's commit, the base of the staged change; none on a first commit. */
  baseCommit: string | null;
  /** The tree of the index, already written. */
  headTree: string;
  /** The staged change's authored knowledge, already loaded by the gate. */
  knowledge: readonly ExtractionResult[];
  /** The base revision's knowledge; read only when a test is flagged. */
  readBaseKnowledge: () => readonly ExtractionResult[];
  changes: readonly ReplayChange[];
  /** A changed test file's text at base and in the index. */
  readSources: (file: ReplayFile) => { base: string; head: string };
  config: CommitWarningConfig;
  /** Runs the confirming replay; the default replays in a temporary tree. */
  replay?: (
    candidates: readonly ReplayCandidate[],
  ) => Promise<readonly ReplayResult[]>;
}>;

/** Replay candidates in a temporary tree of the staged content, within budget. */
export async function replayInStagedTree(input: {
  workspaceRoot: string;
  baseCommit: string;
  headTree: string;
  timeoutMs: number;
  candidates: readonly ReplayCandidate[];
}): Promise<ReplayResult[]> {
  const worktree = createReplayWorktree({
    workspaceRoot: input.workspaceRoot,
    baseCommit: input.baseCommit,
    headCommit: stagedCommit(
      input.workspaceRoot,
      input.baseCommit,
      input.headTree,
    ),
    timeoutMs: input.timeoutMs,
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const replayed = replayCandidates(input.candidates, {
      integrations: (
        await import("../../proof/integrations.js")
      ).loadProofIntegrations(worktree.directory),
      restoreBase: worktree.restoreBase,
      restoreHead: worktree.restoreHead,
      readSources: worktree.readSources,
      run: worktree.run,
    });
    // Whatever the runs take in total, the commit waits no longer.
    const expired = new Promise<"expired">((resolve) => {
      timer = setTimeout(() => resolve("expired"), input.timeoutMs);
    });
    const winner = await Promise.race([replayed, expired]);
    if (winner !== "expired") return winner;
    worktree.stop();
    replayed.catch(() => undefined);
    return input.candidates.map(
      (candidate): ReplayResult => ({
        testId: candidate.testId,
        requirementIds: candidate.requirementIds,
        outcome: "not_runnable",
        verdict: "not_runnable",
        reasonCode: "timed_out",
        reason: `the replay used up its ${Math.round(input.timeoutMs / 1000)} s budget (${COMMIT_WARNING_TIMEOUT_ENV} sets it)`,
        testFiles: candidate.testFiles.map((file) => file.path),
        codeFiles: candidate.codeFiles,
      }),
    );
  } finally {
    clearTimeout(timer);
    worktree.dispose();
  }
}

/**
 * The warnings for a staged change; empty when nothing is flagged, the
 * warning is off, or this is a first commit. Never throws: a step that fails
 * leaves its test with an unconfirmed warning, a plan that fails leaves none.
 */
export async function stagedWeakeningWarnings(
  input: CommitWarningInput,
): Promise<CommitWarning[]> {
  if (!input.config.enabled || input.baseCommit === null) return [];
  const baseCommit = input.baseCommit;
  const plan = planReplayBase({
    knowledge: input.knowledge,
    changes: input.changes,
  });
  if (plan.candidates.length === 0) return [];
  const compared = plan.candidates.map((candidate) => ({
    candidate,
    checks: compareChecks(
      candidate.testFiles.map(
        (file): SourcePair => ({
          path: file.path,
          ...input.readSources(file),
        }),
      ),
    ),
  }));
  if (!compared.some((entry) => entry.checks.weakened)) return [];
  // Base knowledge is read only now, to tell the requirements the commit
  // restates: a test edited with its requirement is expected to differ.
  const flagged = new Set(
    planReplayBase({
      knowledge: input.knowledge,
      baseKnowledge: input.readBaseKnowledge(),
      changes: input.changes,
    })
      .candidates.filter((candidate) => !isRestated(candidate))
      .map((candidate) => candidate.testId),
  );
  const weakened = compared.filter(
    (entry) => entry.checks.weakened && flagged.has(entry.candidate.testId),
  );
  if (weakened.length === 0) return [];
  const toReplay = weakened.map((entry) => entry.candidate);
  let results: readonly ReplayResult[] = [];
  let failure: string | undefined;
  try {
    results = await (
      input.replay ??
      ((candidates) =>
        replayInStagedTree({
          workspaceRoot: input.workspaceRoot,
          baseCommit,
          headTree: input.headTree,
          timeoutMs: input.config.timeoutSeconds * 1000,
          candidates,
        }))
    )(toReplay);
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  }
  const byTest = new Map(results.map((result) => [result.testId, result]));
  return weakened.flatMap((entry) => {
    const result = byTest.get(entry.candidate.testId);
    const warning = warningFor(
      entry.candidate,
      entry.checks,
      result ??
        (failure === undefined
          ? undefined
          : ({
              outcome: "not_runnable",
              reason: `the replay could not start: ${failure}`,
            } as ReplayResult)),
    );
    return warning === undefined ? [] : [warning];
  });
}

/** The text the commit gate prints for the warnings. */
export function renderCommitWarnings(
  warnings: readonly CommitWarning[],
): string[] {
  return warnings.map(
    (warning) =>
      `Warning (does not block the commit): ${warning.message} ${warning.suggestion} ${COMMIT_WARNING_ENV}=0 turns this warning off.`,
  );
}
