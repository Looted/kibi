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

/**
 * A shipped step runner for `command` proof integrations.
 *
 * A project declares each proof-bearing test's steps (argv arrays) in a
 * steps file; `kibi proof run-steps` is the integration's command. It runs
 * the steps of the tests kibi prove selected (KIBI_PROOF_TEST_IDS), each
 * distinct argv once, and writes a kibi.proof-test-report.v1 to
 * KIBI_PROOF_TEST_REPORT so every test keeps its own receipt: one failing
 * step fails only the tests that declare it.
 */

import { spawn } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  statSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { InputError } from "../cli-errors.js";
import {
  PROOF_TEST_REPORT_ENV,
  PROOF_TEST_REPORT_VERSION,
} from "./command-test-report.js";

/**
 * Where `kibi proof run-steps` reads steps when no source is given: one
 * `<test_id>.json` file per test, so parallel branches that each add a test
 * never edit the same file.
 */
export const DEFAULT_PROOF_STEPS_DIR = "proof/steps";

/** The single steps file read when the steps directory does not exist. */
export const DEFAULT_PROOF_STEPS_PATH = "proof/steps.json";

const DEFAULT_STEP_TIMEOUT_MS = 15 * 60_000;
const TERM_GRACE_MS = 2_000;

export type ProofStepEntry = Readonly<{
  test_id: string;
  steps: readonly (readonly string[])[];
}>;

export type ProofStepAttempt = Readonly<{
  outcome: "passed" | "failed" | "timed_out";
  exit_code: number | null;
}>;

function fail(message: string): never {
  throw new InputError("VALIDATION_FAILED", `kibi proof run-steps: ${message}`);
}

/** Validate a steps file: unique test ids, each with non-empty argv steps. */
export function validateProofSteps(value: unknown): ProofStepEntry[] {
  if (!Array.isArray(value) || value.length === 0)
    fail("the steps file must be a non-empty JSON array of {test_id, steps}");
  const ids = new Set<string>();
  return value.map((entry, index) => {
    if (entry === null || typeof entry !== "object" || Array.isArray(entry))
      fail(`entry ${index} must be an object`);
    const row = entry as Record<string, unknown>;
    const testId = typeof row.test_id === "string" ? row.test_id.trim() : "";
    if (testId === "") fail(`entry ${index} has an empty test_id`);
    if (ids.has(testId)) fail(`duplicate test_id ${JSON.stringify(testId)}`);
    ids.add(testId);
    if (!Array.isArray(row.steps) || row.steps.length === 0)
      fail(`${testId} must declare at least one step`);
    const steps = row.steps.map((argv, stepIndex) => {
      if (
        !Array.isArray(argv) ||
        argv.length === 0 ||
        argv.some((part) => typeof part !== "string") ||
        (argv[0] as string).trim() === ""
      )
        fail(
          `${testId} step ${stepIndex + 1} must be a non-empty string argv array`,
        );
      return [...(argv as string[])];
    });
    return { test_id: testId, steps };
  });
}

function readJson(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file).toString());
  } catch (error) {
    // readFileSync and JSON.parse only throw Error instances.
    fail(`cannot read ${file}: ${(error as Error).message}`);
  }
}

function isDirectory(target: string): boolean {
  return statSync(target, { throwIfNoEntry: false })?.isDirectory() === true;
}

/**
 * The step files of a steps directory: regular `*.json` files whose name
 * does not start with a dot (editor and AppleDouble `._*` files are not
 * step files).
 */
function stepFileNames(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true })
    .filter(
      (entry) =>
        entry.isFile() &&
        entry.name.endsWith(".json") &&
        !entry.name.startsWith("."),
    )
    .map((entry) => entry.name)
    .sort();
}

/**
 * The entries of a steps directory: each `<test_id>.json` file holds one
 * `{test_id, steps}` object, and a file whose test_id differs from its name
 * is refused so two tests can never share or shadow a file.
 */
function readStepsDirectory(directory: string): unknown[] {
  const files = stepFileNames(directory);
  if (files.length === 0)
    fail(
      `no step files in ${directory}; add one <test_id>.json file per proof-bearing test`,
    );
  return files.map((name) => {
    const value = readJson(path.join(directory, name));
    const expected = name.slice(0, -".json".length);
    // null, an array or a scalar declares no test_id.
    const declared = (value as Record<string, unknown> | null)?.test_id;
    if (declared !== expected)
      fail(
        `${path.join(directory, name)} declares test_id ${JSON.stringify(declared)}; a proof steps file must hold one {test_id, steps} object whose test_id is its file name`,
      );
    return value;
  });
}

/**
 * The validated steps of a source: the given path, a directory or a file, or
 * by default the proof/steps directory, else proof/steps.json. When both
 * defaults exist the source is ambiguous (a half-finished move would run
 * only some tests), so it is refused.
 */
export function loadProofSteps(
  workspaceRoot: string,
  stepsPath?: string,
): ProofStepEntry[] {
  const directory = path.resolve(workspaceRoot, DEFAULT_PROOF_STEPS_DIR);
  const file = path.resolve(workspaceRoot, DEFAULT_PROOF_STEPS_PATH);
  if (stepsPath === undefined && isDirectory(directory) && existsSync(file))
    fail(
      `both ${DEFAULT_PROOF_STEPS_DIR}/ and ${DEFAULT_PROOF_STEPS_PATH} exist; move each entry of ${DEFAULT_PROOF_STEPS_PATH} to ${DEFAULT_PROOF_STEPS_DIR}/<test_id>.json and delete it, or remove the ${DEFAULT_PROOF_STEPS_DIR} directory`,
    );
  const source =
    stepsPath === undefined
      ? isDirectory(directory)
        ? directory
        : file
      : path.resolve(workspaceRoot, stepsPath);
  if (isDirectory(source))
    return validateProofSteps(readStepsDirectory(source));
  const value = readJson(source);
  const name = path.basename(source);
  // A per-test <test_id>.json file stores one {test_id, steps} object rather
  // than the array held by proof/steps.json. Passing it directly checks the
  // same filename === test_id rule as reading its directory.
  if (
    stepsPath !== undefined &&
    source !== file &&
    name.endsWith(".json") &&
    name !== "steps.json" &&
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value)
  ) {
    const expected = name.slice(0, -".json".length);
    const declared = (value as Record<string, unknown>).test_id;
    if (declared !== expected)
      fail(
        `${source} declares test_id ${JSON.stringify(declared)}; a proof steps file must hold one {test_id, steps} object whose test_id is its file name`,
      );
    return validateProofSteps([value]);
  }
  return validateProofSteps(value);
}

/** The selected tests' entries, in request order; a missing id is an error. */
export function selectProofSteps(
  entries: readonly ProofStepEntry[],
  testIds: readonly string[],
): ProofStepEntry[] {
  const byId = new Map(entries.map((entry) => [entry.test_id, entry]));
  const missing = testIds.filter((id) => !byId.has(id));
  if (missing.length > 0) fail(`no steps declared for ${missing.join(", ")}`);
  return testIds.map((id) => byId.get(id) as ProofStepEntry);
}

/** Build the per-test report from each step's attempt (keyed by argv). */
export function buildStepReport(
  selected: readonly ProofStepEntry[],
  attempts: ReadonlyMap<string, ProofStepAttempt>,
): Readonly<{
  version: typeof PROOF_TEST_REPORT_VERSION;
  tests: readonly Record<string, unknown>[];
}> {
  return {
    version: PROOF_TEST_REPORT_VERSION,
    tests: selected.map((entry) => {
      const steps = entry.steps.map((argv, index) => {
        const attempt = attempts.get(JSON.stringify(argv)) ?? {
          outcome: "failed" as const,
          exit_code: null,
        };
        return {
          step_index: index + 1,
          command: [...argv],
          outcome: attempt.outcome,
          exit_code: attempt.exit_code,
        };
      });
      const failure = steps.find((step) => step.outcome !== "passed");
      return {
        test_id: entry.test_id,
        outcome: failure === undefined ? "passed" : failure.outcome,
        steps,
      };
    }),
  };
}

const running = new Set<ReturnType<typeof spawn>>();

function signalGroup(
  child: ReturnType<typeof spawn>,
  signal: NodeJS.Signals,
): void {
  const pid = child.pid;
  // rationale: on POSIX a child always has a pid here and leads its own group;
  // these guards only matter on Windows, which a POSIX test host cannot emulate
  // (a group signal to a non-leader fails and falls back to child.kill).
  // Stryker disable next-line ConditionalExpression,LogicalOperator,StringLiteral
  if (process.platform !== "win32" && pid !== undefined) {
    try {
      process.kill(-pid, signal);
      return;
    } catch {
      // The group may already be gone.
    }
  }
  // An exited child returns false here rather than throwing.
  // rationale: on POSIX this is reached only once the group is gone, when
  // the child has exited and the call does nothing; it matters on Windows.
  // Stryker disable next-line CallExpression
  child.kill(signal);
}

/** Run one step once, in its own process group, with a timeout. */
function runStep(
  argv: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
  timeoutMs: number,
): Promise<ProofStepAttempt> {
  const [command, ...args] = argv as [string, ...string[]];
  return new Promise((resolve) => {
    let timedOut = false;
    let child: ReturnType<typeof spawn>;
    try {
      child = spawn(command, args, {
        cwd,
        env,
        shell: false,
        stdio: "inherit",
        // rationale: detaching only changes behaviour together with the
        // Windows branch of signalGroup, which a POSIX host cannot emulate.
        // Stryker disable next-line ConditionalExpression,StringLiteral
        detached: process.platform !== "win32",
      });
    } catch {
      resolve({ outcome: "failed", exit_code: null });
      return;
    }
    running.add(child);
    const timer = setTimeout(() => {
      timedOut = true;
      signalGroup(child, "SIGTERM");
      setTimeout(() => signalGroup(child, "SIGKILL"), TERM_GRACE_MS).unref();
    }, timeoutMs);
    const done = (code: number | null) => {
      clearTimeout(timer);
      running.delete(child);
      resolve({
        outcome: timedOut ? "timed_out" : code === 0 ? "passed" : "failed",
        exit_code: code,
      });
    };
    child.once("error", () => done(null));
    child.once("close", (code) => done(code));
  });
}

/**
 * Run the selected tests' steps (each distinct argv once, in declaration
 * order), write the per-test report when KIBI_PROOF_TEST_REPORT names a
 * path, and return the exit code: 0 only when every step passed. A step
 * never sees the outer report path, so a nested kibi prove cannot overwrite
 * the report this run writes. SIGINT and SIGTERM stop the running step's
 * whole process group before the runner exits.
 */
export async function runProofSteps(options: {
  workspaceRoot: string;
  stepsPath?: string;
  testIds?: readonly string[];
  env?: NodeJS.ProcessEnv;
  write?: (line: string) => void;
}): Promise<number> {
  const env = options.env ?? process.env;
  const write = options.write ?? ((line: string) => console.error(line));
  const entries = loadProofSteps(options.workspaceRoot, options.stepsPath);
  let testIds = options.testIds;
  if (testIds === undefined) {
    const raw = env.KIBI_PROOF_TEST_IDS;
    testIds =
      raw === undefined || raw.trim() === ""
        ? entries.map((entry) => entry.test_id)
        : (JSON.parse(raw) as string[]);
  }
  const selected = selectProofSteps(entries, testIds);
  const timeoutMs = (() => {
    const value = Number(env.KIBI_PROOF_STEP_TIMEOUT_MS);
    return Number.isFinite(value) && value > 0
      ? value
      : DEFAULT_STEP_TIMEOUT_MS;
  })();
  const stepEnv: NodeJS.ProcessEnv = { ...env };
  delete stepEnv[PROOF_TEST_REPORT_ENV];

  const stop = (signal: NodeJS.Signals) => {
    for (const child of running) signalGroup(child, signal);
    process.exit(signal === "SIGINT" ? 130 : 143);
  };
  const onInt = () => stop("SIGINT");
  const onTerm = () => stop("SIGTERM");
  process.once("SIGINT", onInt);
  process.once("SIGTERM", onTerm);
  const attempts = new Map<string, ProofStepAttempt>();
  try {
    for (const entry of selected)
      for (const [index, argv] of entry.steps.entries()) {
        const key = JSON.stringify(argv);
        if (attempts.has(key)) continue;
        write(`[proof] ${entry.test_id} step ${index + 1}: ${argv.join(" ")}`);
        attempts.set(
          key,
          await runStep(argv, options.workspaceRoot, stepEnv, timeoutMs),
        );
      }
  } finally {
    process.removeListener("SIGINT", onInt);
    process.removeListener("SIGTERM", onTerm);
  }
  const report = buildStepReport(selected, attempts);
  const reportPath = env[PROOF_TEST_REPORT_ENV];
  if (typeof reportPath === "string" && reportPath.trim() !== "") {
    mkdirSync(path.dirname(reportPath), { recursive: true });
    const temporary = `${reportPath}.${process.pid}.tmp`;
    writeFileSync(temporary, `${JSON.stringify(report, null, 2)}\n`);
    renameSync(temporary, reportPath);
  }
  const failing = report.tests.filter((test) => test.outcome !== "passed");
  write(
    failing.length === 0
      ? `[proof] every step passed for ${selected.length} test(s)`
      : `[proof] ${failing.length} of ${selected.length} test(s) have a failing step: ${failing.map((test) => test.test_id).join(", ")}`,
  );
  return failing.length === 0 ? 0 : 1;
}
