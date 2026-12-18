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

import { attributeCommandRun } from "../../proof/command-test-report.js";
import type {
  LoadedProofIntegrations,
  ProofIntegration,
} from "../../proof/integrations.js";
import { resolveIntegration } from "../../proof/integrations.js";
import {
  type ReplayCandidate,
  type ReplayFile,
  type ReplayOutcome,
  type ReplayReasonCode,
  type ReplayResult,
  type RunVerdict,
  isRestated,
  judgeRun,
  verdictFor,
} from "./replay-base.js";
import { type SourcePair, compareChecks } from "./replay-base-checks.js";

/** What one replay run of an old test left behind. */
export type ReplayRunOutput = Readonly<{
  exitCode: number;
  timedOut: boolean;
  /** The end of the run's combined output. */
  output: string;
  /** The parsed per-test report the run wrote, if it wrote one. */
  report?: unknown;
  durationMs: number;
}>;

export type ReplayRunDeps = Readonly<{
  /** The head revision's proof integrations. */
  integrations: LoadedProofIntegrations;
  /** Put the base revision's version of a test file in the replay tree. */
  restoreBase(file: ReplayFile): void | Promise<void>;
  /** Put the head revision's version of a test file back. */
  restoreHead(file: ReplayFile): void | Promise<void>;
  /** A test file's source at base and at head (empty when absent). */
  readSources(file: ReplayFile): { base: string; head: string };
  /** Run one test through its integration's command. */
  run(input: {
    integration: ProofIntegration;
    testId: string;
    testFiles: readonly string[];
  }): Promise<ReplayRunOutput>;
}>;

function restated(
  candidate: ReplayCandidate,
): Pick<ReplayResult, "restatedRequirementIds" | "retiredRequirementIds"> {
  return {
    ...(candidate.restatedRequirementIds === undefined
      ? {}
      : { restatedRequirementIds: candidate.restatedRequirementIds }),
    ...(candidate.retiredRequirementIds === undefined
      ? {}
      : { retiredRequirementIds: candidate.retiredRequirementIds }),
  };
}

function skipped(
  candidate: ReplayCandidate,
  reasonCode: ReplayReasonCode,
  reason: string,
): ReplayResult {
  return {
    testId: candidate.testId,
    requirementIds: candidate.requirementIds,
    ...restated(candidate),
    outcome: "skipped",
    verdict: "skipped",
    reasonCode,
    reason,
    ...(candidate.integration === undefined
      ? {}
      : { integration: candidate.integration }),
    testFiles: candidate.testFiles.map((file) => file.path),
    codeFiles: candidate.codeFiles,
  };
}

/** The test's own outcome and failing steps in a run's per-test report. */
function reportedOutcome(
  testId: string,
  exitCode: number,
  report: unknown,
): { outcome?: string; failedSteps: string[] } {
  if (report === undefined) return { failedSteps: [] };
  const attribution = attributeCommandRun({
    selectedTestIds: [testId],
    exitCode,
    report,
  });
  const failedSteps = attribution.failedSteps.map(
    (step) =>
      `step ${step.stepIndex} ${step.outcome}${step.exitCode === null ? "" : ` (exit ${step.exitCode})`}: ${step.command.join(" ")}`,
  );
  if (attribution.attribution !== "per_test") return { failedSteps };
  const partition = attribution.partitions.find((part) =>
    part.testIds.includes(testId),
  );
  return { ...(partition ? { outcome: partition.outcome } : {}), failedSteps };
}

/**
 * Replay each candidate: put the base version of its changed test files in
 * the replay tree, run the test through its integration (the same command and
 * per-test report `kibi prove` uses), and put the head files back. One test
 * runs at a time, so an exit code belongs to one test.
 */
export async function replayCandidates(
  candidates: readonly ReplayCandidate[],
  deps: ReplayRunDeps,
  onProgress: (message: string) => void = () => undefined,
): Promise<ReplayResult[]> {
  const results: ReplayResult[] = [];
  for (const [index, candidate] of candidates.entries()) {
    onProgress(
      `replaying ${candidate.testId} (${index + 1}/${candidates.length})`,
    );
    if (candidate.integration === undefined) {
      results.push(
        skipped(
          candidate,
          "no_proof_contract",
          "the test has no proof contract, so no integration runs it",
        ),
      );
      continue;
    }
    if (!deps.integrations.available) {
      results.push(
        skipped(
          candidate,
          "integration_not_configured",
          deps.integrations.error,
        ),
      );
      continue;
    }
    const integration = resolveIntegration(
      deps.integrations.integrations,
      candidate.integration,
    );
    if (integration === null) {
      results.push(
        skipped(
          candidate,
          "integration_not_configured",
          `integration '${candidate.integration}' is not configured in .kb/proof/integrations.json`,
        ),
      );
      continue;
    }
    if (integration.producer !== "command") {
      results.push(
        skipped(
          candidate,
          "producer_unsupported",
          `integration '${integration.id}' uses the '${integration.producer}' producer; only 'command' integrations are replayed`,
        ),
      );
      continue;
    }
    const base = {
      testId: candidate.testId,
      requirementIds: candidate.requirementIds,
      ...restated(candidate),
      integration: integration.id,
      testFiles: candidate.testFiles.map((file) => file.path),
      codeFiles: candidate.codeFiles,
    };
    const files = [...candidate.testFiles, ...(candidate.companionFiles ?? [])];
    const attempt = async (): Promise<{
      run: ReplayRunOutput;
      verdict: RunVerdict;
      failedSteps: string[];
    }> => {
      const run = await deps.run({
        integration,
        testId: candidate.testId,
        testFiles: base.testFiles,
      });
      const { outcome: reported, failedSteps } = reportedOutcome(
        candidate.testId,
        run.exitCode,
        run.report,
      );
      const verdict = judgeRun({
        exitCode: run.exitCode,
        timedOut: run.timedOut,
        ...(reported === undefined ? {} : { reported }),
        output: run.output,
      });
      return { run, verdict, failedSteps };
    };
    try {
      let restored: ReplayFile | undefined;
      try {
        for (const file of files) {
          restored = file;
          await deps.restoreBase(file);
        }
      } catch (error) {
        results.push({
          ...base,
          outcome: "not_runnable",
          verdict: "not_runnable",
          reasonCode: "restore_failed",
          reason: `could not restore ${restored?.path} from base: ${error instanceof Error ? error.message : String(error)}`,
        });
        continue;
      }
      let current = await attempt();
      let attempts = 1;
      // A failure or an environment error may be load; a second run decides.
      // A timeout or a build error would only repeat.
      if (
        current.verdict.outcome === "fails" ||
        current.verdict.reasonCode === "environment_error"
      ) {
        onProgress(`retrying ${candidate.testId}`);
        current = await attempt();
        attempts = 2;
      }
      let verdict: RunVerdict = current.verdict;
      let control: ReplayOutcome | undefined;
      if (verdict.outcome === "fails") {
        // The head test on the head code: if it fails here too, the replay
        // tree is broken and the old test's failure says nothing.
        for (const file of files) await deps.restoreHead(file);
        onProgress(`checking ${candidate.testId} on head`);
        const head = await attempt();
        control = head.verdict.outcome;
        if (control !== "passes")
          verdict = {
            outcome: "not_runnable",
            reasonCode: "replay_env_broken",
            reason: `the head version of the test also ${control === "fails" ? "fails" : "cannot run"} in the replay tree${head.verdict.reason === undefined ? "" : ` (${head.verdict.reason})`}`,
          };
      }
      const checks =
        verdict.outcome === "fails"
          ? compareChecks(
              candidate.testFiles.map(
                (file): SourcePair => ({
                  path: file.path,
                  ...deps.readSources(file),
                }),
              ),
            )
          : undefined;
      results.push({
        ...base,
        ...verdict,
        verdict: verdictFor({
          outcome: verdict.outcome,
          restated: isRestated(candidate),
          ...(checks === undefined ? {} : { checks }),
        }),
        exitCode: current.run.exitCode,
        durationMs: current.run.durationMs,
        ...(attempts > 1 ? { attempts } : {}),
        ...(control === undefined ? {} : { control }),
        ...(checks === undefined ? {} : { checks }),
        ...(current.failedSteps.length > 0
          ? { failedSteps: current.failedSteps }
          : {}),
        ...(verdict.outcome === "passes"
          ? {}
          : { outputTail: current.run.output }),
      });
    } finally {
      for (const file of files) await deps.restoreHead(file);
    }
  }
  return results;
}
