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

import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import type {
  ExtractedRelationship,
  ExtractionResult,
} from "../../extractors/markdown.js";
import {
  isCurrentFirmRequirement,
  requirementStatement,
} from "../../public/impact/firm-edit-gate.js";

/**
 * "Old tests on new code" for firm requirements, report only.
 *
 * A change can edit a test that verifies a firm requirement and the code that
 * test vouches for in one commit range; `kibi prove` then re-runs the edited
 * test, so a weakened test passes and the requirement is tested again with
 * nothing comparing the test before and after. The plan below finds those
 * tests; the replay runs each one's base-revision version against the head
 * code. Nothing here gates anything.
 */

export const REPLAY_BASE_VERSION = "kibi.proof-replay-base.v1" as const;

/** One path a revision range changes (a subset of a diff snapshot's inventory). */
export type ReplayChange = Readonly<{
  path: string;
  status: string;
  /** The path before the change, for a rename. */
  oldPath?: string;
}>;

/** A changed file as the replay sees it: where it is at head and at base. */
export type ReplayFile = Readonly<{
  /** The path at head (the path a deleted file had). */
  path: string;
  /** The path at base; undefined when the range adds the file. */
  basePath?: string;
  /** Whether head no longer has the file. */
  deleted: boolean;
}>;

/** A test whose own source and whose requirement's code both changed. */
export type ReplayCandidate = Readonly<{
  testId: string;
  /** The current firm requirements the test verifies. */
  requirementIds: readonly string[];
  /**
   * The requirements the range adds or rewrites. A test edited for a
   * requirement the same change restates is expected to differ from its
   * base version, so a failure there says less than one on a requirement the
   * range left alone.
   */
  restatedRequirementIds?: readonly string[];
  /** The proof integration the test's contract names. */
  integration?: string;
  /** The test source files the range changed and that exist at base. */
  testFiles: readonly ReplayFile[];
  /** The freshness-scope code files (`covered_by`) the range changed. */
  codeFiles: readonly string[];
}>;

/** Machine-readable cause of a `skipped` or `not_runnable` result. */
export type ReplayReasonCode =
  | "test_added"
  | "no_proof_contract"
  | "integration_not_configured"
  | "producer_unsupported"
  | "timed_out"
  | "restore_failed"
  | "build_or_load_error"
  | "run_not_passed";

export type ReplayOutcome = "passes" | "fails" | "not_runnable" | "skipped";

export type ReplayResult = Readonly<{
  testId: string;
  requirementIds: readonly string[];
  /** The requirements among them that the range adds or rewrites. */
  restatedRequirementIds?: readonly string[];
  outcome: ReplayOutcome;
  /** Why a test was skipped or could not run. */
  reasonCode?: ReplayReasonCode;
  reason?: string;
  integration?: string;
  testFiles: readonly string[];
  codeFiles: readonly string[];
  exitCode?: number;
  durationMs?: number;
  /** The failing steps a per-test report named. */
  failedSteps?: readonly string[];
  /** The end of the run's output, kept for a test that fails or cannot run. */
  outputTail?: string;
}>;

export type ReplayCounts = Readonly<Record<ReplayOutcome, number>>;

export type ReplayReport = Readonly<{
  version: typeof REPLAY_BASE_VERSION;
  base: string;
  head: string;
  baseCommit: string;
  headCommit: string;
  /** Tests that verify a current firm requirement. */
  firmTests: number;
  /** Of those, tests whose source changed in the range. */
  testsChanged: number;
  counts: ReplayCounts;
  results: readonly ReplayResult[];
  /** With a dry run: the tests that would be replayed. */
  planned?: readonly ReplayCandidate[];
}>;

export type ReplayPlan = Readonly<{
  firmTests: number;
  testsChanged: number;
  candidates: readonly ReplayCandidate[];
  /** Tests found changed whose base version does not exist. */
  skipped: readonly ReplayResult[];
}>;

function normalizePath(file: string): string {
  const parts: string[] = [];
  for (const part of file.replaceAll("\\", "/").split("/")) {
    if (part === "" || part === ".") continue;
    if (part === ".." && parts.length > 0 && parts.at(-1) !== "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

function symbolFile(result: ExtractionResult): string {
  return normalizePath(result.sourceFile ?? result.entity.source);
}

type LinkIndex = {
  from(type: string, from: string): string[];
  to(type: string, to: string): string[];
};

function indexLinks(knowledge: readonly ExtractionResult[]): LinkIndex {
  const outgoing = new Map<string, string[]>();
  const incoming = new Map<string, string[]>();
  const add = (
    map: Map<string, string[]>,
    key: string,
    value: string,
  ): void => {
    const list = map.get(key) ?? [];
    list.push(value);
    map.set(key, list);
  };
  const seen = new Set<ExtractedRelationship>();
  for (const result of knowledge) {
    for (const link of result.relationships) {
      if (seen.has(link)) continue;
      seen.add(link);
      add(outgoing, `${link.type}\0${link.from}`, link.to);
      add(incoming, `${link.type}\0${link.to}`, link.from);
    }
  }
  return {
    from: (type, from) => outgoing.get(`${type}\0${from}`) ?? [],
    to: (type, to) => incoming.get(`${type}\0${to}`) ?? [],
  };
}

/**
 * The ids of the tests behind a requirement, found the way `kibi prove
 * --requirement` finds them: through a scenario the requirement is specified
 * by (`verified_by` the test, or the test `validates` the scenario), or
 * directly (the test `validates` the requirement, or it is `verified_by` it).
 */
function requirementTests(links: LinkIndex, requirementId: string): string[] {
  const tests = new Set<string>();
  for (const scenario of links.from("specified_by", requirementId)) {
    for (const test of links.from("verified_by", scenario)) tests.add(test);
    for (const test of links.to("validates", scenario)) tests.add(test);
  }
  for (const test of links.to("validates", requirementId)) tests.add(test);
  for (const test of links.from("verified_by", requirementId)) tests.add(test);
  return [...tests];
}

/** The source files of a test's own code: what the test is made of. */
function testSourceFiles(
  test: ExtractionResult,
  symbols: ReadonlyMap<string, ExtractionResult>,
  links: LinkIndex,
): string[] {
  const files = new Set<string>();
  const symbolIds = [
    ...(test.entity.proof_contract?.required_proofs ?? []).map(
      (proof) => proof.symbol_id,
    ),
    ...(test.entity.proof_bindings ?? []).map((binding) => binding.symbol_id),
    ...links.to("executable_for", test.entity.id),
  ];
  for (const id of symbolIds) {
    const symbol = symbols.get(id);
    if (symbol !== undefined) files.add(symbolFile(symbol));
  }
  for (const binding of test.entity.proof_bindings ?? []) {
    if (typeof binding.source_file === "string" && binding.source_file !== "")
      files.add(normalizePath(binding.source_file));
  }
  return [...files].sort();
}

/**
 * Find the tests that verify a current firm requirement and whose source
 * changed in the range together with the code the requirement's receipts
 * vouch for. `knowledge` is the head revision's authored knowledge.
 */
export function planReplayBase(input: {
  knowledge: readonly ExtractionResult[];
  /** The base revision's authored knowledge, to tell restated requirements. */
  baseKnowledge?: readonly ExtractionResult[];
  changes: readonly ReplayChange[];
}): ReplayPlan {
  const baseStatements = new Map(
    (input.baseKnowledge ?? [])
      .filter((result) => result.entity.type === "req")
      .map(
        (result) =>
          [result.entity.id, requirementStatement(result.entity)] as const,
      ),
  );
  const byId = new Map(
    input.knowledge.map((result) => [result.entity.id, result] as const),
  );
  const symbols = new Map(
    input.knowledge
      .filter((result) => result.entity.type === "symbol")
      .map((result) => [result.entity.id, result] as const),
  );
  const links = indexLinks(input.knowledge);
  const supersededBy = (id: string): string | undefined =>
    links
      .to("supersedes", id)
      .find((from) => byId.get(from)?.entity.type === "req");
  const changeByPath = new Map<string, ReplayFile>();
  for (const change of input.changes) {
    const file: ReplayFile = {
      path: normalizePath(change.path),
      ...(change.status === "A"
        ? {}
        : { basePath: normalizePath(change.oldPath ?? change.path) }),
      deleted: change.status === "D",
    };
    changeByPath.set(file.path, file);
    // A record that still names the path a rename moved away from.
    if (change.oldPath !== undefined)
      changeByPath.set(normalizePath(change.oldPath), file);
  }

  const firmByTest = new Map<string, string[]>();
  for (const result of input.knowledge) {
    if (!isCurrentFirmRequirement(result.entity, supersededBy)) continue;
    for (const testId of requirementTests(links, result.entity.id)) {
      const list = firmByTest.get(testId) ?? [];
      list.push(result.entity.id);
      firmByTest.set(testId, list);
    }
  }

  /** Whether the range adds the requirement or rewrites its statement. */
  const restated = (id: string): boolean => {
    if (input.baseKnowledge === undefined) return false;
    const before = baseStatements.get(id);
    const now = byId.get(id) as ExtractionResult;
    return before !== requirementStatement(now.entity);
  };
  const candidates: ReplayCandidate[] = [];
  const skipped: ReplayResult[] = [];
  let firmTests = 0;
  let testsChanged = 0;
  for (const [testId, requirementIds] of [...firmByTest].sort(([a], [b]) =>
    a < b ? -1 : 1,
  )) {
    const test = byId.get(testId);
    if (
      test === undefined ||
      test.entity.type !== "test" ||
      isRetiredStatus(test.entity.status)
    )
      continue;
    firmTests += 1;
    const sourceFiles = testSourceFiles(test, symbols, links);
    const changedTests = sourceFiles.flatMap((file) => {
      const change = changeByPath.get(file);
      return change === undefined ? [] : [change];
    });
    if (changedTests.length === 0) continue;
    testsChanged += 1;
    const testPaths = new Set(sourceFiles);
    const codeFiles = [
      ...new Set(
        links
          .to("covered_by", testId)
          .map((id) => symbols.get(id))
          .flatMap((symbol) =>
            symbol === undefined ? [] : [symbolFile(symbol)],
          )
          .filter((file) => !testPaths.has(file) && changeByPath.has(file)),
      ),
    ].sort();
    if (codeFiles.length === 0) continue;
    const integration = test.entity.proof_contract?.integration;
    const testFiles = changedTests.filter(
      (file) => file.basePath !== undefined,
    );
    const requirements = [...new Set(requirementIds)].sort();
    const rewritten = requirements.filter(restated);
    const restatedField =
      rewritten.length === 0 ? {} : { restatedRequirementIds: rewritten };
    if (testFiles.length === 0) {
      skipped.push({
        testId,
        requirementIds: requirements,
        ...restatedField,
        outcome: "skipped",
        reasonCode: "test_added",
        reason:
          "the range adds the test's source, so there is no earlier version to replay",
        ...(integration === undefined ? {} : { integration }),
        testFiles: changedTests.map((file) => file.path),
        codeFiles,
      });
      continue;
    }
    candidates.push({
      testId,
      requirementIds: requirements,
      ...restatedField,
      ...(integration === undefined ? {} : { integration }),
      testFiles,
      codeFiles,
    });
  }
  return { firmTests, testsChanged, candidates, skipped };
}

/**
 * Output of a failed run that says the old test could not be built or loaded
 * against the new code (a renamed module or export, a compile error) rather
 * than that its checks failed. Such a run needs a person's review.
 */
const UNRUNNABLE_OUTPUT: readonly RegExp[] = [
  /cannot find (?:module|package|name|symbol)/i,
  /module not found|modulenotfounderror|no module named|importerror/i,
  /could not resolve|unable to resolve|failed to resolve import/i,
  /does not provide an export named|no matching export|has no exported member|is not exported/i,
  /syntaxerror|error ts\d+|\bTS\d{4}:/i,
  /spawn \S+ ENOENT|command not found|executable not found/i,
  /could not compile|compilation (?:failed|error)|error\[E\d+\]|undefined reference|undeclared identifier/i,
];

/** Whether a failed run's output reads as "could not build or load". */
export function looksUnrunnable(output: string): boolean {
  return UNRUNNABLE_OUTPUT.some((pattern) => pattern.test(output));
}

/** How a finished replay run is judged. */
export type RunVerdict = Readonly<{
  outcome: Exclude<ReplayOutcome, "skipped">;
  reasonCode?: ReplayReasonCode;
  reason?: string;
}>;

const BUILD_OR_LOAD: RunVerdict = {
  outcome: "not_runnable",
  reasonCode: "build_or_load_error",
  reason: "the old test could not be built or loaded on the new code",
};

/**
 * Judge one replay run. A per-test report (the `kibi.proof-test-report.v1` a
 * command integration may write) decides when it names the test: its steps
 * failing is `fails`, a timeout or crash is `not_runnable`. Without one the
 * exit code decides, and a failure whose output reads as a build or load
 * error is `not_runnable` instead of `fails`.
 */
export function judgeRun(input: {
  exitCode: number;
  timedOut?: boolean;
  /** The test's outcome in a valid per-test report, when there is one. */
  reported?: string;
  output: string;
}): RunVerdict {
  if (input.timedOut === true)
    return {
      outcome: "not_runnable",
      reasonCode: "timed_out",
      reason: "the run timed out",
    };
  if (input.reported !== undefined) {
    if (input.reported === "passed") return { outcome: "passes" };
    if (input.reported === "failed")
      return looksUnrunnable(input.output)
        ? BUILD_OR_LOAD
        : { outcome: "fails" };
    return {
      outcome: "not_runnable",
      reasonCode: "run_not_passed",
      reason: `the run reported the test as ${input.reported}`,
    };
  }
  if (input.exitCode === 0) return { outcome: "passes" };
  return looksUnrunnable(input.output) ? BUILD_OR_LOAD : { outcome: "fails" };
}

export function countOutcomes(results: readonly ReplayResult[]): ReplayCounts {
  const counts: Record<ReplayOutcome, number> = {
    passes: 0,
    fails: 0,
    not_runnable: 0,
    skipped: 0,
  };
  for (const result of results) counts[result.outcome] += 1;
  return counts;
}

const OUTCOME_LABEL: Readonly<Record<ReplayOutcome, string>> = {
  passes: "passes",
  fails: "FAILS",
  not_runnable: "not runnable",
  skipped: "skipped",
};

const OUTCOME_ADVICE: Readonly<Record<ReplayOutcome, string>> = {
  passes: "the edit weakened nothing the old test checked",
  fails:
    "the old test fails on the new code: possible weakening; restore the behaviour or supersede the requirement",
  not_runnable:
    "the old test cannot run on the new code (for example a renamed API); review the test change",
  skipped: "not replayed",
};

/** How much of a run's output the text report shows; `--json` keeps all of it. */
const TEXT_OUTPUT_LINES = 15;
const TEXT_LINE_CHARS = 200;

function clip(line: string): string {
  return line.length > TEXT_LINE_CHARS
    ? `${line.slice(0, TEXT_LINE_CHARS)}…`
    : line;
}

/** The text report: one block per replayed test, then the counts. */
export function renderReplayBase(report: ReplayReport): string {
  const lines = [
    `kibi proof replay-base: ${report.base}..${report.head} (report only; the exit code does not depend on the results)`,
    `${report.firmTests} test(s) verify a current firm requirement; ${report.testsChanged} changed their own source in the range.`,
  ];
  if (report.planned !== undefined) {
    lines.push(
      "",
      `Dry run: ${report.planned.length} test(s) would be replayed.`,
    );
    for (const candidate of report.planned)
      lines.push(
        `  ${candidate.testId}  (${candidate.requirementIds.join(", ")})${candidate.restatedRequirementIds === undefined ? "" : `, restated: ${candidate.restatedRequirementIds.join(", ")}`}`,
        `    old test source: ${candidate.testFiles.map((file) => file.path).join(", ")}`,
        `    changed code: ${candidate.codeFiles.join(", ")}`,
      );
  } else if (report.results.length === 0)
    lines.push(
      "No test changed together with the code its requirement's receipts cover.",
    );
  for (const result of report.results) {
    lines.push(
      "",
      `${OUTCOME_LABEL[result.outcome]}  ${result.testId}  (${result.requirementIds.join(", ")})`,
      `  ${OUTCOME_ADVICE[result.outcome]}`,
    );
    if (result.reason !== undefined) lines.push(`  reason: ${result.reason}`);
    if (result.restatedRequirementIds !== undefined)
      lines.push(
        `  restated in this range: ${result.restatedRequirementIds.join(", ")} (a test edited with its requirement is expected to differ)`,
      );
    lines.push(
      `  old test source: ${result.testFiles.join(", ")}`,
      `  changed code: ${result.codeFiles.join(", ")}`,
    );
    for (const step of result.failedSteps ?? [])
      lines.push(`  failed step: ${step}`);
    if (result.outputTail !== undefined && result.outputTail !== "")
      lines.push(
        "  output (end):",
        ...result.outputTail
          .split("\n")
          .slice(-TEXT_OUTPUT_LINES)
          .map((line) => `    ${clip(line)}`),
      );
  }
  const { counts } = report;
  if (report.planned === undefined)
    lines.push(
      "",
      `Replayed ${report.results.length}: ${counts.passes} passes, ${counts.fails} fails, ${counts.not_runnable} not runnable, ${counts.skipped} skipped.`,
    );
  else if (report.results.length > 0)
    lines.push("", `Not replayable: ${counts.skipped} skipped.`);
  return `${lines.join("\n")}\n`;
}
