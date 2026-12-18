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
import type { ChecksComparison } from "./replay-base-checks.js";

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

export const REPLAY_BASE_VERSION = "kibi.proof-replay-base.v2" as const;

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
  /**
   * The requirements the test verified at base that the range closes or
   * supersedes: the test's job changed with them.
   */
  retiredRequirementIds?: readonly string[];
  /** The proof integration the test's contract names. */
  integration?: string;
  /** The test source files the range changed and that exist at base. */
  testFiles: readonly ReplayFile[];
  /**
   * Files that define how the test runs rather than what it checks (its
   * proof step file) and that the range changed: restored from base with the
   * test source, but not compared for lost checks.
   */
  companionFiles?: readonly ReplayFile[];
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
  | "environment_error"
  | "replay_env_broken"
  | "run_not_passed";

export type ReplayOutcome = "passes" | "fails" | "not_runnable" | "skipped";

/**
 * What a result means for a reader. `outcome` is what the old test did;
 * `verdict` weighs that against the change:
 *
 * - `passes`: the old test passes on the new code.
 * - `expected_change`: it fails, but the range adds, rewords, supersedes or
 *   closes the requirement, so a different test is expected.
 * - `possible_weakening`: it fails, the requirement was left alone, and the
 *   head test has strictly fewer or looser checks. The class a gate would
 *   block on.
 * - `behaviour_changed`: it fails, the requirement was left alone, and the
 *   head test keeps its checks (it was rewritten). Worth a look, not a gate.
 * - `not_runnable`: the run says nothing about the test (environment, build,
 *   load, timeout, broken replay tree).
 * - `skipped`: not replayed.
 */
export type ReplayVerdict =
  | "passes"
  | "expected_change"
  | "possible_weakening"
  | "behaviour_changed"
  | "not_runnable"
  | "skipped";

export const REPLAY_VERDICTS: readonly ReplayVerdict[] = [
  "passes",
  "expected_change",
  "possible_weakening",
  "behaviour_changed",
  "not_runnable",
  "skipped",
];

export type ReplayResult = Readonly<{
  testId: string;
  requirementIds: readonly string[];
  /** The requirements among them that the range adds or rewrites. */
  restatedRequirementIds?: readonly string[];
  /** The requirements the test verified at base that the range retires. */
  retiredRequirementIds?: readonly string[];
  outcome: ReplayOutcome;
  verdict: ReplayVerdict;
  /** Why a test was skipped or could not run. */
  reasonCode?: ReplayReasonCode;
  reason?: string;
  integration?: string;
  testFiles: readonly string[];
  codeFiles: readonly string[];
  exitCode?: number;
  durationMs?: number;
  /** Runs of the old test: 2 when a failing run was retried. */
  attempts?: number;
  /** The head test on head code, run when the old test failed. */
  control?: ReplayOutcome;
  /** What comparing the test's source at base and head found (for a fail). */
  checks?: ChecksComparison;
  /** The failing steps a per-test report named. */
  failedSteps?: readonly string[];
  /** The end of the run's output, kept for a test that fails or cannot run. */
  outputTail?: string;
}>;

export type ReplayCounts = Readonly<Record<ReplayOutcome, number>>;
export type ReplayVerdictCounts = Readonly<Record<ReplayVerdict, number>>;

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
  verdicts: ReplayVerdictCounts;
  /** Wall time of selecting the tests and of replaying them. */
  timings?: Readonly<{ planMs: number; replayMs: number }>;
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
      // A copy is a new path too: it has no version of its own at base.
      ...(change.status === "A" || change.status === "C"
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

  const baseEntities = new Map(
    (input.baseKnowledge ?? []).map(
      (result) => [result.entity.id, result.entity] as const,
    ),
  );
  /**
   * Whether the range adds the requirement, rewrites its statement, or moves
   * its status or firmness (closing or reopening it, making it firm).
   */
  const restated = (id: string): boolean => {
    if (input.baseKnowledge === undefined) return false;
    const before = baseEntities.get(id);
    const now = (byId.get(id) as ExtractionResult).entity;
    return (
      before === undefined ||
      baseStatements.get(id) !== requirementStatement(now) ||
      before.status !== now.status ||
      before.firmness !== now.firmness
    );
  };
  // The tests behind each requirement at base, and the requirements that
  // were current there and are retired or superseded now.
  const baseLinks = indexLinks(input.baseKnowledge ?? []);
  const retiredByTest = new Map<string, string[]>();
  for (const [id, before] of baseEntities) {
    const now = byId.get(id)?.entity;
    if (before.type !== "req" || now === undefined) continue;
    const gone =
      (isRetiredStatus(now.status as string | undefined) &&
        !isRetiredStatus(before.status as string | undefined)) ||
      (supersededBy(id) !== undefined &&
        !baseLinks
          .to("supersedes", id)
          .some((from) => baseEntities.get(from)?.type === "req"));
    if (!gone) continue;
    for (const testId of requirementTests(baseLinks, id)) {
      const list = retiredByTest.get(testId) ?? [];
      list.push(id);
      retiredByTest.set(testId, list);
    }
  }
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
    const retired = [...new Set(retiredByTest.get(testId) ?? [])].sort();
    const retiredField =
      retired.length === 0 ? {} : { retiredRequirementIds: retired };
    const companionFiles = [`proof/steps/${testId}.json`].flatMap((file) => {
      const change = changeByPath.get(file);
      return change === undefined || change.basePath === undefined
        ? []
        : [change];
    });
    if (testFiles.length === 0) {
      skipped.push({
        testId,
        requirementIds: requirements,
        ...restatedField,
        ...retiredField,
        outcome: "skipped",
        verdict: "skipped",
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
      ...retiredField,
      ...(integration === undefined ? {} : { integration }),
      testFiles,
      ...(companionFiles.length === 0 ? {} : { companionFiles }),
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

/**
 * Output of a failed run that names the environment rather than the old
 * test's checks: a test's own timeout, a missing file or artefact, a stale
 * build, an exhausted resource or budget, a failed package build.
 */
const ENVIRONMENT_OUTPUT: readonly RegExp[] = [
  /timed? ?out after \d|exceeded timeout|test timed out|timeout of \d+ ?ms|ETIMEDOUT|ESOCKETTIMEDOUT/i,
  /\bENOENT\b|no such file or directory|\bEACCES\b|\bENOSPC\b|\bEMFILE\b|\bEADDRINUSE\b|\bECONNREFUSED\b|\bECONNRESET\b/,
  /out of date|\bis stale\b|stale (?:bundle|artefact|artifact|build)|run `?(?:bun|npm|pnpm|yarn) (?:run )?build/i,
  /\bnpm (?:ERR!|error)\b|\bbun install\b.*\bfailed|lifecycle script|\bprepack\b|\bprepare\b.*\bfailed/i,
  /budget[_ ]insufficient|out of memory|heap out of memory|\bSIGKILL\b/i,
];

/** Output that shows a check of the old test failing, not the environment. */
const ASSERTION_OUTPUT =
  /expect\(received\)|\bExpected:|\bReceived:|AssertionError|assertion failed|\bassert(?:ion)?\b.*\bfailed/i;

/**
 * Whether a failed run's output reads as an environment failure: it names
 * one and shows no failing check. Output with both stays a failure.
 */
export function looksEnvironmental(output: string): boolean {
  return (
    ENVIRONMENT_OUTPUT.some((pattern) => pattern.test(output)) &&
    !ASSERTION_OUTPUT.test(output)
  );
}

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

const ENVIRONMENT: RunVerdict = {
  outcome: "not_runnable",
  reasonCode: "environment_error",
  reason:
    "the run failed on the environment (timeout, missing file or artefact, build failure), not on a check",
};

/** A failed run: not runnable when the output names the environment. */
function failure(output: string): RunVerdict {
  if (looksUnrunnable(output)) return BUILD_OR_LOAD;
  return looksEnvironmental(output) ? ENVIRONMENT : { outcome: "fails" };
}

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
    if (input.reported === "failed") return failure(input.output);
    return {
      outcome: "not_runnable",
      reasonCode: "run_not_passed",
      reason: `the run reported the test as ${input.reported}`,
    };
  }
  if (input.exitCode === 0) return { outcome: "passes" };
  return failure(input.output);
}

/**
 * What a result means: a failure on a requirement the range restated is an
 * expected change; otherwise lost or looser checks make it a possible
 * weakening and kept checks a changed behaviour.
 */
export function verdictFor(input: {
  outcome: ReplayOutcome;
  /** Whether the range restated every requirement the test verifies, or retired one. */
  restated: boolean;
  checks?: ChecksComparison;
}): ReplayVerdict {
  if (input.outcome !== "fails") return input.outcome;
  if (input.restated) return "expected_change";
  return input.checks?.weakened === true
    ? "possible_weakening"
    : "behaviour_changed";
}

/** Whether a failure on this requirement set is expected of the range. */
export function isRestated(input: {
  requirementIds: readonly string[];
  restatedRequirementIds?: readonly string[];
  retiredRequirementIds?: readonly string[];
}): boolean {
  if (input.retiredRequirementIds !== undefined) return true;
  return (
    input.restatedRequirementIds !== undefined &&
    input.requirementIds.every((id) =>
      input.restatedRequirementIds?.includes(id),
    )
  );
}

export function countVerdicts(
  results: readonly ReplayResult[],
): ReplayVerdictCounts {
  const counts = Object.fromEntries(
    REPLAY_VERDICTS.map((verdict) => [verdict, 0]),
  ) as Record<ReplayVerdict, number>;
  for (const result of results) counts[result.verdict] += 1;
  return counts;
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

const VERDICT_LABEL: Readonly<Record<ReplayVerdict, string>> = {
  passes: "passes",
  expected_change: "expected change",
  possible_weakening: "POSSIBLE WEAKENING",
  behaviour_changed: "behaviour changed",
  not_runnable: "not runnable",
  skipped: "skipped",
};

const VERDICT_ADVICE: Readonly<Record<ReplayVerdict, string>> = {
  passes: "the edit weakened nothing the old test checked",
  expected_change:
    "the old test fails, and the range restates the requirement it verifies",
  possible_weakening:
    "the old test fails on the new code and the new test has fewer or looser checks: restore the behaviour or the checks, or supersede the requirement",
  behaviour_changed:
    "the old test fails on the new code and the new test keeps its checks: review that the change of behaviour is intended",
  not_runnable:
    "the old test cannot run on the new code (for example a renamed API, or the environment); review the test change",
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
        `  ${candidate.testId}  (${candidate.requirementIds.join(", ")})${candidate.restatedRequirementIds === undefined ? "" : `, restated: ${candidate.restatedRequirementIds.join(", ")}`}${candidate.retiredRequirementIds === undefined ? "" : `, retired: ${candidate.retiredRequirementIds.join(", ")}`}`,
        `    old test source: ${candidate.testFiles.map((file) => file.path).join(", ")}`,
        ...(candidate.companionFiles === undefined
          ? []
          : [
              `    old step file: ${candidate.companionFiles.map((file) => file.path).join(", ")}`,
            ]),
        `    changed code: ${candidate.codeFiles.join(", ")}`,
      );
  } else if (report.results.length === 0)
    lines.push(
      "No test changed together with the code its requirement's receipts cover.",
    );
  for (const result of report.results) {
    lines.push(
      "",
      `${VERDICT_LABEL[result.verdict]}  ${result.testId}  (${result.requirementIds.join(", ")})`,
      `  ${VERDICT_ADVICE[result.verdict]}`,
    );
    for (const line of result.checks?.evidence ?? [])
      lines.push(`  check lost or loosened: ${line}`);
    for (const title of result.checks?.removedCases ?? [])
      lines.push(`  case no longer present: ${title}`);
    if (result.attempts !== undefined && result.attempts > 1)
      lines.push(`  runs: ${result.attempts} (a failing run is retried once)`);
    if (result.reason !== undefined) lines.push(`  reason: ${result.reason}`);
    if (result.retiredRequirementIds !== undefined)
      lines.push(
        `  retired in this range: ${result.retiredRequirementIds.join(", ")}`,
      );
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
  const { counts, verdicts } = report;
  if (report.planned === undefined)
    lines.push(
      "",
      `Replayed ${report.results.length}: ${counts.passes} passes, ${counts.fails} fails, ${counts.not_runnable} not runnable, ${counts.skipped} skipped.`,
      `Verdicts: ${verdicts.passes} passes, ${verdicts.expected_change} expected change, ${verdicts.possible_weakening} possible weakening, ${verdicts.behaviour_changed} behaviour changed, ${verdicts.not_runnable} not runnable, ${verdicts.skipped} skipped.`,
    );
  else if (report.results.length > 0)
    lines.push("", `Not replayable: ${verdicts.skipped} skipped.`);
  return `${lines.join("\n")}\n`;
}
