import { spawn } from "node:child_process";
import { mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PROVE_FAILURE_KINDS } from "@getkibi/agent-core/usage-telemetry";
import { OperationError } from "../cli-errors.js";
import { noteCliDetail, noteCliErrorCategory } from "../usage-telemetry.js";

import { executeIngestProof } from "../operations/proof/ingest-proof.js";
import type { IngestProofResult } from "../operations/proof/ingest-proof.js";
import { parseAtomList, parsePairList } from "../prolog/codec.js";
import {
  type FailedProofStep,
  PROOF_TEST_REPORT_ENV,
  PROOF_TEST_REPORT_VERSION,
  type ProofRunAttribution,
  attributeCommandRun,
  proofTestReportPath,
} from "../proof/command-test-report.js";
import type { ProofIntegration } from "../proof/integrations.js";
import {
  PROOF_RUNS_DIR,
  loadProofIntegrations,
  resolveIntegration,
} from "../proof/integrations.js";
import { convertJUnitXml } from "../proof/producers/junit-adapter.js";
import { convertTap } from "../proof/producers/tap-adapter.js";
import { loadEntities } from "../public/operations/discovery-entities.js";
import {
  runOperationJsonQuery,
  toPrologAtom,
} from "../public/operations/prolog-json.js";
import type {
  OperationContext,
  OperationRuntime,
} from "../public/operations/runtime-types.js";
import { ingestProofSpec } from "../public/operations/specs/proof.js";
import {
  currentProofBindingMode,
  perContractTestBindings,
} from "../public/operations/specs/reporting.js";
import { readWorkspaceSnapshot } from "../public/operations/workspace-snapshot.js";
import {
  PROOF_CASE_WITNESSES_ENV,
  PROOF_CERTIFICATES_ENV,
} from "../public/proof-certificates.js";
import {
  PROOF_RUN_VERSION,
  type ProofContract,
  type ProofResult,
  type ProofRunArtifact,
  caseWitnessErrors,
  proofBindingsErrors,
  proofRunArtifactErrors,
} from "../public/proof-protocol.js";
import { PROOF_RECEIPT_MAX_AGE_SECONDS } from "../public/proof-receipt.js";
import { createCliRuntime } from "../runtime/cli-runtime.js";

export type ProveCommandOptions = Readonly<{
  testId?: string;
  requirement?: string;
  integration?: string;
  integrationExcept?: string;
  all?: boolean;
  /** Keep only selected tests without a current passing receipt. */
  stale?: boolean;
  /**
   * Implies `stale`, judged as if the clock were this many hours later: keeps
   * selected tests that would lack a current passing receipt by then, so
   * receipts about to age out are re-proved before they do.
   */
  expiringWithinHours?: number;
  /** Skip integrations an interrupted run already ingested at this snapshot. */
  resume?: boolean;
  /** Keep only the index-th (1-based) of count disjoint parts of the selection. */
  shard?: ProveShard;
  /** Print the selected test ids and exit without running anything. */
  list?: boolean;
  workspaceRoot?: string;
}>;

export type ProveCommandDependencies = Readonly<{
  runtime?: OperationRuntime;
  ingestProof?: typeof executeIngestProof;
}>;

type SelectedTest = Record<string, unknown>;

export type ProveShard = Readonly<{ index: number; count: number }>;

/** Parse a `--shard K/N` value: 1 <= K <= N. */
export function parseProveShard(value: string): ProveShard {
  const match = /^([1-9]\d*)\/([1-9]\d*)$/.exec(value.trim());
  const index = Number(match?.[1]);
  const count = Number(match?.[2]);
  if (!match || index > count)
    throw new Error(
      `prove: --shard must be K/N with 1 <= K <= N (got '${value}')`,
    );
  return { index, count };
}

/** Longest `--expiring-within` window, about a century, so the shifted clock stays a valid date. */
const MAX_EXPIRING_WITHIN_HOURS = 1_000_000;

/** Parse an `--expiring-within <hours>` value: a positive whole number. */
export function parseProveExpiringWithin(value: string): number {
  const hours = /^[1-9]\d*$/.test(value.trim()) ? Number(value) : 0;
  if (hours < 1 || hours > MAX_EXPIRING_WITHIN_HOURS)
    throw new Error(
      `prove: --expiring-within must be a whole number of hours from 1 to ${MAX_EXPIRING_WITHIN_HOURS} (got '${value}')`,
    );
  return hours;
}

/** Whether the selection keeps only tests without a current passing receipt. */
function selectsStale(options: ProveCommandOptions): boolean {
  return Boolean(options.stale) || options.expiringWithinHours !== undefined;
}

/**
 * The shard's part of a selection. Tests are ordered by id and dealt out in
 * turn, so the parts are disjoint, together hold every selected test, differ
 * in size by at most one, and neighbouring ids (often one area's tests) land
 * in different parts.
 */
export function shardSelection<T extends Record<string, unknown>>(
  tests: readonly T[],
  shard: ProveShard,
): T[] {
  // rationale: selected tests have distinct ids (one knowledge-base entity
  // each), so the comparator is never asked to order two equal ids.
  // Stryker disable EqualityOperator
  const ordered = [...tests].sort((left, right) =>
    String(left.id) < String(right.id) ? -1 : 1,
  );
  // Stryker restore EqualityOperator
  return ordered.filter(
    (_, position) => position % shard.count === shard.index - 1,
  );
}

/**
 * Describe which paths moved when a proof snapshot refusal fires, so
 * consumers can see what kibi thinks changed instead of diffing by hand.
 * Snapshot-relevant changes come first (receipt-only and ignored edits do
 * not affect the hash), and the list is capped to keep the error readable.
 */
export function describeWorkspaceDrift(
  snapshot: Awaited<ReturnType<typeof readWorkspaceSnapshot>>,
): string {
  if (!snapshot.available) return " (workspace snapshot unavailable)";
  const changes = snapshot.snapshot.changes ?? [];
  const relevant = changes.filter((change) => change.snapshotRelevant);
  // Without a relevant change, every change is a receipt-only one.
  const pool = relevant.length > 0 ? relevant : changes;
  if (pool.length === 0) {
    return " (git reported no workspace changes; the hash drift may come from file content that git treats as unchanged)";
  }
  const maxPaths = 10;
  const listed = pool
    .slice(0, maxPaths)
    .map((change) => `${change.status.trim() || "M"} ${change.path}`);
  const more = pool.length - listed.length;
  return `; changed: ${listed.join(", ")}${more > 0 ? ` (+${more} more)` : ""}`;
}

/**
 * Parse a comma-separated integration selector ("a", "a,b,c") into a set of
 * trimmed, non-empty ids. An omitted selector yields an empty set; a blank
 * value or item fails fast instead of silently selecting every test.
 */
export function parseIntegrationSelector(
  value: string | undefined,
  flagName: string,
): Set<string> {
  if (value === undefined) return new Set();
  const ids = new Set<string>();
  for (const raw of value.split(",")) {
    const id = raw.trim();
    if (id === "")
      throw new OperationError(
        "VALIDATION_FAILED",
        `prove: ${flagName} contains an empty integration id. Pass comma-separated integration ids with no blank item (a doubled, leading or trailing comma, or a value of only spaces, leaves one), for example ${flagName} web-e2e,api-tests.`,
        false,
      );
    ids.add(id);
  }
  return ids;
}

function withId(entity: Record<string, unknown>): SelectedTest {
  if (typeof entity.id !== "string" || entity.id === "")
    throw new Error(
      `prove: loaded test entity ${typeof entity.title === "string" ? `"${entity.title}" ` : ""}is missing an id, so it cannot be selected or given a receipt. The compiled KB holds a test with no id: run kibi sync to rebuild it, and check the test's authored file.`,
    );
  return entity;
}

export function testId(test: SelectedTest): string {
  return String(test.id);
}

function parseContract(test: Record<string, unknown>): ProofContract | null {
  const contract = test.proof_contract;
  // typeof null is "object", and null is returned as it is.
  return typeof contract === "object" && !Array.isArray(contract)
    ? (contract as ProofContract | null)
    : null;
}

/** Why an integration produced no receipts (see PROVE_FAILURE_KINDS). */
export type ProveFailureKind = (typeof PROVE_FAILURE_KINDS)[number];

/** A failure of one integration that carries its fixed kind. */
export class ProveFailure extends Error {
  constructor(
    readonly kind: ProveFailureKind,
    message: string,
  ) {
    super(message);
    this.name = "ProveFailure";
  }
}

/**
 * A producer that left no report: when the runner also exited non-zero, the
 * runner failed before it could report; otherwise it never wrote one.
 */
export function missingReportKind(exitCode: number): ProveFailureKind {
  return exitCode === 0 ? "report_missing" : "runner_exit";
}

/** The kind of a start failure: a runner that is not there, or another cause. */
export function startFailureKind(error: unknown): ProveFailureKind {
  const code = (error as NodeJS.ErrnoException | null)?.code;
  return code === "ENOENT" || code === "EACCES" || code === "ENOTDIR"
    ? "runner_missing"
    : "runner_start_failed";
}

/** Run a proof integration's command and resolve with its exit code. */
export async function runChild(
  commandArgv: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv,
): Promise<number> {
  const [command, ...args] = commandArgv;
  if (!command)
    throw new Error("prove: integration command argv must be non-empty");
  return await new Promise((resolve, reject) => {
    // The producer runs in its own process group, so stopping kibi prove
    // stops the whole suite it started (a test runner and its workers), not
    // only kibi prove itself.
    const ownGroup = process.platform !== "win32";
    const child = spawn(command, args, {
      cwd,
      env,
      shell: false,
      stdio: "inherit",
      detached: ownGroup,
    });
    const forward = (signal: NodeJS.Signals) => {
      const pid = child.pid;
      try {
        if (ownGroup && pid !== undefined) process.kill(-pid, signal);
        else child.kill(signal);
      } catch {
        // The producer already exited.
      }
      process.exit(signal === "SIGINT" ? 130 : 143);
    };
    const onInt = () => forward("SIGINT");
    const onTerm = () => forward("SIGTERM");
    const onHup = () => forward("SIGHUP");
    process.once("SIGINT", onInt);
    process.once("SIGTERM", onTerm);
    process.once("SIGHUP", onHup);
    const settle = () => {
      process.removeListener("SIGINT", onInt);
      process.removeListener("SIGTERM", onTerm);
      process.removeListener("SIGHUP", onHup);
    };
    child.once("error", (error) => {
      settle();
      reject(error);
    });
    child.once("close", (code) => {
      settle();
      resolve(code ?? 1);
    });
  });
}

export function commandEnvironment(
  integration: ProofIntegration,
  commandArgv: readonly string[],
  snapshot: string,
  workspaceRoot: string,
  testIds: readonly string[],
  outputPath: string,
): NodeJS.ProcessEnv {
  return {
    ...process.env,
    KIBI_PROOF_RUN: "1",
    KIBI_PROOF_OUTPUT: outputPath,
    KIBI_PROOF_SNAPSHOT: snapshot,
    KIBI_PROOF_COMMAND_ARGV: JSON.stringify(commandArgv),
    KIBI_PROOF_INTEGRATION: integration.id,
    KIBI_PROOF_WORKSPACE: workspaceRoot,
    KIBI_PROOF_TEST_IDS: JSON.stringify(testIds),
  };
}

/** Where `kibi prove` records which integrations it has ingested. */
export const PROVE_PROGRESS_FILE = "prove-progress.json";

type ProveProgress = {
  version: "kibi.prove-progress.v1";
  snapshot: string;
  /** Integration id to the test ids whose receipts it wrote. */
  ingested: Record<string, string[]>;
};

/** Read the progress file; anything unreadable counts as no progress. */
export async function readProveProgress(
  runsDir: string,
): Promise<ProveProgress | null> {
  try {
    const parsed = JSON.parse(
      (await readFile(path.join(runsDir, PROVE_PROGRESS_FILE))).toString(),
    ) as Partial<ProveProgress>;
    if (
      parsed.version !== "kibi.prove-progress.v1" ||
      typeof parsed.snapshot !== "string" ||
      parsed.ingested === null ||
      typeof parsed.ingested !== "object"
    )
      return null;
    return parsed as ProveProgress;
  } catch {
    return null;
  }
}

/** Start a fresh progress record for a run that is not resuming. */
async function recordProgressReset(
  runsDir: string,
  progress: ProveProgress,
): Promise<void> {
  await writeFile(
    path.join(runsDir, PROVE_PROGRESS_FILE),
    `${JSON.stringify(progress, null, 2)}\n`,
  );
}

/**
 * Integrations a resumed run can skip: ingested at the same snapshot, for
 * every test this run selects for them.
 */
export function resumableIntegrations(
  progress: ProveProgress | null,
  snapshot: string,
  groups: ReadonlyMap<string, readonly SelectedTest[]>,
): Set<string> {
  const skip = new Set<string>();
  if (progress === null || progress.snapshot !== snapshot) return skip;
  for (const [integrationId, tests] of groups) {
    const done = new Set(progress.ingested[integrationId] ?? []);
    if (done.size > 0 && tests.every((test) => done.has(String(test.id))))
      skip.add(integrationId);
  }
  return skip;
}

/**
 * Narrow a Playwright integration's command to the spec files the selected
 * tests are bound to, so `kibi prove --test X` runs X's specs instead of the
 * whole suite. Only a direct `playwright test` invocation is narrowed, and
 * only when every selected test names its `proof_bindings[].source_file`;
 * otherwise the command runs unchanged and the reason says why.
 */
export function narrowedPlaywrightCommand(
  command: readonly string[],
  tests: readonly SelectedTest[],
): { argv: string[]; narrowed: boolean; reason?: string } {
  const argv = [...command];
  const runner = argv.findIndex(
    (arg, index) =>
      /(^|[\\/])playwright(\.c?js)?$/.test(arg) && argv[index + 1] === "test",
  );
  if (runner < 0)
    return {
      argv,
      narrowed: false,
      reason:
        "the command is not a direct `playwright test` invocation; narrow it from KIBI_PROOF_SOURCE_FILES",
    };
  const files = new Set<string>();
  for (const test of tests) {
    const own = proofSourceFiles(test);
    if (own.length === 0)
      return {
        argv,
        narrowed: false,
        reason: `test ${String(test.id)} has no proof_bindings[].source_file`,
      };
    for (const file of own) files.add(file);
  }
  return {
    argv: [...argv, ...[...files].sort().map(escapePlaywrightFilter)],
    narrowed: true,
  };
}

/**
 * Playwright interprets positional CLI arguments as regular expressions
 * matched against file paths, so metacharacters like `[id]` or `(group)`
 * must be escaped to match the bound spec file literally.
 */
function escapePlaywrightFilter(file: string): string {
  return file.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function proofSourceFiles(test: SelectedTest): string[] {
  const raw = test.proof_bindings;
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry) => {
    // A scalar entry has no source_file either.
    const file = (entry as { source_file?: unknown } | null)?.source_file;
    return typeof file === "string" && file !== "" ? [file] : [];
  });
}

function collectBindings(tests: readonly SelectedTest[]): {
  symbol_id: string;
  target: string;
  native_id?: string;
  aliases?: string[];
}[] {
  const bindings: {
    symbol_id: string;
    target: string;
    native_id?: string;
    aliases?: string[];
  }[] = [];
  for (const test of tests) {
    const raw = test.proof_bindings;
    if (!Array.isArray(raw)) continue;
    const errors = proofBindingsErrors(raw);
    if (errors.length > 0)
      throw new ProveFailure(
        "not_configured",
        `prove: test ${test.id} has invalid proof_bindings: ${errors.join("; ")}`,
      );
    // proofBindingsErrors has checked every field's type.
    for (const entry of raw) {
      const row = entry as {
        symbol_id: string;
        target: string;
        native_id?: string;
        aliases?: string[];
      };
      bindings.push({
        symbol_id: row.symbol_id,
        target: row.target,
        ...(row.native_id !== undefined ? { native_id: row.native_id } : {}),
        ...(row.aliases !== undefined ? { aliases: row.aliases } : {}),
      });
    }
  }
  return bindings;
}

function dedupeObligations(tests: readonly SelectedTest[]): ProofResult[] {
  const seen = new Set<string>();
  const results: ProofResult[] = [];
  for (const test of tests) {
    const contract = parseContract(test);
    if (!contract) continue;
    for (const obligation of contract.required_proofs) {
      const key = `${obligation.target}\0${obligation.symbol_id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      results.push({
        symbol_id: obligation.symbol_id,
        target: obligation.target,
        outcome: "passed",
        binding: "aggregate_run",
        attempts: { status: "unavailable" },
      });
    }
  }
  return results;
}

function markAggregateFailure(results: ProofResult[]): ProofResult[] {
  return results.map((result) => ({ ...result, outcome: "failed" as const }));
}

/**
 * Receipt state per proof-bearing test under the binding mode reports use.
 * `passed` means the test already has a current passing receipt; anything
 * else (missing, stale, contract_mismatch, invalid, failed) needs a run.
 */
export async function readTestReceiptStates(
  context: OperationContext,
  expiringWithinHours = 0,
): Promise<ReadonlyMap<string, string>> {
  // The receipt age limit is judged against this instant, so a later one
  // reports the receipts that will have expired by then.
  const asOf = new Date(
    context.clock().getTime() + expiringWithinHours * 3_600_000,
  );
  const snapshotEvidence = await readWorkspaceSnapshot(context);
  const snapshot = snapshotEvidence.available
    ? snapshotEvidence.snapshot.hash
    : "unknown";
  const bindingsDict = await perContractTestBindings(context);
  const bindingMode =
    bindingsDict !== null ? "per_contract" : currentProofBindingMode();
  const payload = await runOperationJsonQuery<{
    states?: Record<string, string>;
  }>(
    context.prolog as never,
    "discovery.pl",
    `discovery:test_receipt_states_json(${bindingMode}, ${bindingsDict ?? "_{}"}, ${toPrologAtom(snapshot)}, ${toPrologAtom(asOf.toISOString())}, ${PROOF_RECEIPT_MAX_AGE_SECONDS}, JsonString)`,
    "prove --stale",
  );
  return new Map(Object.entries(payload.states ?? {}));
}

async function selectTests(
  context: OperationContext,
  options: ProveCommandOptions,
): Promise<SelectedTest[]> {
  const bySelector = await selectTestsBySelector(context, options);
  const selected =
    options.shard === undefined
      ? bySelector
      : shardSelection(bySelector, options.shard);
  if (!selectsStale(options) || selected.length === 0) return selected;
  const states = await readTestReceiptStates(
    context,
    options.expiringWithinHours,
  );
  return selected.filter(
    (entity) => states.get(String(entity.id)) !== "passed",
  );
}

async function selectTestsBySelector(
  context: OperationContext,
  options: ProveCommandOptions,
): Promise<SelectedTest[]> {
  // Contract plus bindings only. Receipt histories are loaded again at ingest
  // and blow the Prolog output buffer when selected up front. JUnit and TAP
  // conversion needs the bindings before that reload.
  const loadAll = async (): Promise<Record<string, unknown>[]> =>
    loadEntities(context.prolog as never, {
      type: "test",
      projection: "proof_contract",
    });
  let candidates: SelectedTest[];
  if (options.testId) {
    const found = await loadEntities(context.prolog as never, {
      id: options.testId,
      type: "test",
      projection: "proof_contract",
    });
    candidates = found.map(withId);
  } else if (options.requirement) {
    const requirement = toPrologAtom(options.requirement);
    const scenarioResult = await context.prolog?.query(
      `findall([S,T], (kb_relationship(specified_by, ${requirement}, S), (kb_relationship(verified_by, S, T) ; kb_relationship(validates, T, S))), Rows)`,
    );
    const ids = new Set<string>();
    const scenarioRows = scenarioResult?.success
      ? scenarioResult.bindings.Rows
      : undefined;
    if (typeof scenarioRows === "string")
      for (const [, test] of parsePairList(scenarioRows)) ids.add(test);
    // A test that validates the requirement, or one the requirement names
    // as verified_by (as kb_record links it).
    const directResult = await context.prolog?.query(
      `findall(T, (kb_relationship(validates, T, ${requirement}) ; kb_relationship(verified_by, ${requirement}, T)), Rows)`,
    );
    const directRows = directResult?.success
      ? directResult.bindings.Rows
      : undefined;
    // Ids that name no loaded test drop out below.
    if (typeof directRows === "string")
      for (const id of parseAtomList(directRows)) ids.add(id);
    const all = await loadAll();
    candidates = all.filter((entity) => ids.has(String(entity.id))).map(withId);
  } else {
    candidates = (await loadAll()).map(withId);
  }
  const selected = candidates.filter(
    (entity) => parseContract(entity) !== null,
  );
  const includeIds = parseIntegrationSelector(
    options.integration,
    "--integration",
  );
  const excludeIds = parseIntegrationSelector(
    options.integrationExcept,
    "--integration-except",
  );
  if (includeIds.size === 0 && excludeIds.size === 0) return selected;
  return filterByIntegration(selected, includeIds, excludeIds);
}

/**
 * Keep the selected tests whose integration the selector names, refusing a
 * selector that leaves none.
 */
export function filterByIntegration(
  selected: readonly SelectedTest[],
  includeIds: ReadonlySet<string>,
  excludeIds: ReadonlySet<string>,
): SelectedTest[] {
  const filtered = selected.filter((entity) => {
    const { integration } = parseContract(entity) as ProofContract;
    if (includeIds.size > 0 && !includeIds.has(integration)) return false;
    return !excludeIds.has(integration);
  });
  if (filtered.length === 0) {
    const requested = [
      ...(includeIds.size > 0
        ? [`integrations: ${[...includeIds].sort().join(", ")}`]
        : []),
      ...(excludeIds.size > 0
        ? [`excluding: ${[...excludeIds].sort().join(", ")}`]
        : []),
    ].join("; ");
    throw new OperationError(
      "VALIDATION_FAILED",
      `prove: no proof-bearing tests match the integration selector (${requested}). Name an integration that .kb/proof/integrations.json declares and that a selected test's proof contract uses; \`kibi prove --all --list\` prints every test a run without a selector would prove.`,
      false,
    );
  }
  return filtered;
}

// One line per claim a certificate test names in proves: derived (with its
// scope), attested, or rejected with the reason.
function claimBindingLines(result: IngestProofResult): string[] {
  return result.results.flatMap((row) =>
    (row.claimBindings ?? []).map(
      (binding) =>
        `${row.testId} ${binding.claim_key}${binding.requirement_id ? ` (${binding.requirement_id})` : ""}: ${binding.binding}${binding.binding === "derived" && binding.scope ? `, ${binding.scope} scope` : ""}${binding.reason ? `: ${binding.reason}` : ""}${binding.binding === "derived" && row.scope !== undefined && row.scope !== "end_to_end" ? `; the receipt's verification_scope is ${row.scope}, and a claim is proved only once its requirement is tested end to end, so kibi proof explain keeps it unproved until an end_to_end receipt covers the scenario` : ""}`,
    ),
  );
}

// One line per certificate test whose certificate did not re-check: the test
// passed, but its receipt supports tested, not proved.
function certificateRejectionLines(result: IngestProofResult): string[] {
  return result.results.flatMap((row) =>
    row.certificateRejection === undefined
      ? []
      : [
          `${row.testId} ${row.kind ?? "certificate"}: certificate rejected, ${row.certificateRejection}`,
        ],
  );
}

// One line per test whose execution fingerprint changed since its previous
// receipt: earlier receipts no longer count as its evidence.
function fingerprintDriftLines(result: IngestProofResult): string[] {
  return result.results.flatMap((row) =>
    row.fingerprintDrift === undefined || row.fingerprintDrift.length === 0
      ? []
      : [
          `${row.testId}: execution fingerprint changed since its previous receipt (${row.fingerprintDrift.join(", ")}); earlier receipts no longer count`,
        ],
  );
}

// A test whose run passed but whose certificate or claim binding Kibi
// rejected is refused, not passed: it proves nothing about the code.
function refusedCount(result: IngestProofResult): number {
  return result.results.filter(
    (row) =>
      row.outcome === "passed" &&
      (row.certificateRejection !== undefined ||
        row.claimBindings?.some((binding) => binding.binding === "rejected") ===
          true),
  ).length;
}

function summarize(result: IngestProofResult): string {
  const refused = refusedCount(result);
  const parts = [
    `passed ${result.passed - refused}`,
    ...(refused > 0 ? [`refused ${refused}`] : []),
    `failed ${result.failed}`,
  ];
  if (result.unchanged > 0) parts.push(`unchanged ${result.unchanged}`);
  return parts.join(", ");
}

export async function proveCommand(
  options: ProveCommandOptions,
  deps: ProveCommandDependencies = {},
): Promise<{ exitCode: number }> {
  const workspaceRoot = options.workspaceRoot ?? process.cwd();
  const ingestProof = deps.ingestProof ?? executeIngestProof;
  const runtime =
    deps.runtime ??
    createCliRuntime(
      options.workspaceRoot === undefined ? {} : { workspaceRoot },
    );
  const context = await runtime.open(ingestProofSpec, {
    ...(options.workspaceRoot === undefined ? {} : { workspaceRoot }),
  });
  let completed = false;
  try {
    const selected = await selectTests(context, options);
    if (options.list) {
      process.stdout.write(
        `${JSON.stringify({ tests: selected.map((test) => String(test.id)).sort(), ...(options.shard === undefined ? {} : { shard: `${options.shard.index}/${options.shard.count}` }) })}\n`,
      );
      completed = true;
      return { exitCode: 0 };
    }
    if (selected.length === 0) {
      process.stdout.write(
        `${JSON.stringify({ passed: 0, certified: 0, failed: 0, message: selectsStale(options) ? "every selected test already has a current passing receipt" : "no proof-bearing tests selected" })}\n`,
      );
      completed = true;
      return { exitCode: 0 };
    }
    // Integrations are needed only to run something: a selection with no
    // proof-bearing test reports that without them.
    const integrations = loadProofIntegrations(context.workspaceRoot);
    if (!integrations.available)
      throw new OperationError(
        "PROOF_INTEGRATIONS_UNAVAILABLE",
        `prove: ${integrations.error}`,
        false,
      );
    const before = await readWorkspaceSnapshot(context);
    if (!before.available)
      throw new OperationError(
        "WORKSPACE_SNAPSHOT_UNAVAILABLE",
        `prove: ${before.error}`,
        true,
      );
    const snapshot = before.snapshot.hash;
    // Packed contracts run in separate processes; one shared packed-tarball
    // cache area per campaign snapshot replaces dozens of repeated packs and
    // installs with a single population. The snapshot hash is the provenance
    // key: different workspace state never sees another campaign's artifacts.
    process.env.KIBI_E2E_PACK_CACHE_KEY ??= snapshot;

    const groups = new Map<string, SelectedTest[]>();
    for (const test of selected) {
      // Selection keeps only tests with a contract.
      const { integration } = parseContract(test) as ProofContract;
      const list = groups.get(integration) ?? [];
      list.push(test);
      groups.set(integration, list);
    }

    const runsDir = path.join(context.workspaceRoot, PROOF_RUNS_DIR);
    await mkdir(runsDir, { recursive: true });

    // Each integration's receipts are written as soon as it finishes; the
    // progress file lets an interrupted run continue with --resume.
    const previous = options.resume ? await readProveProgress(runsDir) : null;
    const skipped = options.resume
      ? resumableIntegrations(previous, snapshot, groups)
      : new Set<string>();
    if (options.resume && previous !== null && previous.snapshot !== snapshot)
      process.stderr.write(
        "prove: the workspace changed since the interrupted run; running every selected integration\n",
      );
    const progress: ProveProgress = {
      version: "kibi.prove-progress.v1",
      snapshot,
      ingested:
        previous !== null && previous.snapshot === snapshot
          ? { ...previous.ingested }
          : {},
    };
    const recordProgress = async (
      integrationId: string,
      testIds: readonly string[],
    ): Promise<void> => {
      const done = new Set(progress.ingested[integrationId] ?? []);
      for (const id of testIds) done.add(id);
      progress.ingested[integrationId] = [...done].sort();
      await writeFile(
        path.join(runsDir, PROVE_PROGRESS_FILE),
        `${JSON.stringify(progress, null, 2)}\n`,
      );
    };
    if (!options.resume) await recordProgressReset(runsDir, progress);
    if (skipped.size > 0)
      process.stderr.write(
        `prove: resuming; skipping integrations already ingested at this snapshot: ${[...skipped].join(", ")}\n`,
      );
    const narrowSelection = Boolean(
      options.testId || options.requirement || selectsStale(options),
    );
    const pending = [...groups].filter(([id]) => !skipped.has(id));

    const ingestResults: IngestProofResult[] = [];
    const runAttribution = new Map<IngestProofResult, EvaluatedRun>();
    // Case witnesses Kibi could not use, per integration: warnings only.
    const witnessRejections = new Map<IngestProofResult, readonly string[]>();
    const failures: string[] = [];
    // The fixed kind of each failure, in the order of `failures`.
    const failureKinds: ProveFailureKind[] = [];
    const fail = (kind: ProveFailureKind, message: string): void => {
      failures.push(message);
      failureKinds.push(kind);
    };
    // Integrations a narrowing selector ran whole, with the reason, so a
    // caller reading only stdout learns why the run took the full suite.
    const notNarrowed: { integration: string; reason: string }[] = [];
    for (const [index, [integrationId, tests]] of pending.entries()) {
      process.stderr.write(
        `prove: running integration '${integrationId}' (${index + 1}/${pending.length}, ${tests.length} test${tests.length === 1 ? "" : "s"})\n`,
      );
      const integration = resolveIntegration(
        integrations.integrations,
        integrationId,
      );
      if (!integration) {
        fail(
          "not_configured",
          `integration '${integrationId}' (required by ${tests.map((t) => t.id).join(", ")}) is not configured in .kb/proof/integrations.json; plan it with kibi proof inspect --update ${integrationId} --json and apply the plan with kb_apply_plan`,
        );
        continue;
      }
      let commandArgv = [...integration.command];
      if (narrowSelection && integration.producer === "playwright") {
        const narrowed = narrowedPlaywrightCommand(commandArgv, tests);
        commandArgv = narrowed.argv;
        if (!narrowed.narrowed) {
          process.stderr.write(
            `prove: running the whole '${integrationId}' integration: ${narrowed.reason}\n`,
          );
          notNarrowed.push({
            integration: integrationId,
            reason: narrowed.reason as string,
          });
        }
      }
      const artifactPath = path.resolve(
        context.workspaceRoot,
        integration.artifact ??
          path.join(PROOF_RUNS_DIR, `${integrationId}.json`),
      );
      await mkdir(path.dirname(artifactPath), { recursive: true });
      await rm(artifactPath, { force: true });
      const selectedTestIds = tests.map((test) => String(test.id));
      // Command integrations may attribute their run per test; any report
      // left by an earlier run must never be read as this run's evidence.
      const testReportPath =
        integration.producer === "command"
          ? proofTestReportPath(artifactPath)
          : undefined;
      if (testReportPath !== undefined)
        await rm(testReportPath, { force: true });
      const env = commandEnvironment(
        integration,
        commandArgv,
        snapshot,
        context.workspaceRoot,
        selectedTestIds,
        artifactPath,
      );
      if (testReportPath !== undefined)
        env[PROOF_TEST_REPORT_ENV] = testReportPath;
      env.KIBI_PROOF_SOURCE_FILES = JSON.stringify(
        [...new Set(tests.flatMap(proofSourceFiles))].sort(),
      );
      // Certificate-kind tests leave one certificate per test here; any left
      // by an earlier run must never be read as this run's proof.
      const certificateDir = path.join(runsDir, "certificates", integrationId);
      await rm(certificateDir, { recursive: true, force: true });
      await mkdir(certificateDir, { recursive: true });
      env[PROOF_CERTIFICATES_ENV] = certificateDir;
      // Case witnesses are JSON lines, one file per test, in a directory of
      // their own: readCertificateDir reads every .json in the one above.
      const caseWitnessDir = path.join(
        runsDir,
        "case-witnesses",
        integrationId,
      );
      await rm(caseWitnessDir, { recursive: true, force: true });
      await mkdir(caseWitnessDir, { recursive: true });
      env[PROOF_CASE_WITNESSES_ENV] = caseWitnessDir;
      const startedAt = new Date().toISOString();
      let exitCode: number;
      try {
        exitCode = await runChild(commandArgv, context.workspaceRoot, env);
      } catch (error) {
        fail(
          startFailureKind(error),
          `integration '${integrationId}' failed to start: ${error instanceof Error ? error.message : String(error)}`,
        );
        continue;
      }
      const finishedAt = new Date().toISOString();

      let evaluated: EvaluatedRun;
      try {
        evaluated =
          testReportPath === undefined
            ? {
                artifacts: [
                  {
                    artifact: await buildArtifact({
                      integration,
                      commandArgv,
                      exitCode,
                      startedAt,
                      finishedAt,
                      artifactPath,
                      snapshot,
                      tests,
                    }),
                    testIds: selectedTestIds,
                  },
                ],
              }
            : buildCommandRunArtifacts({
                integration,
                commandArgv,
                exitCode,
                startedAt,
                finishedAt,
                snapshot,
                tests,
                attribution: await readCommandAttribution(
                  testReportPath,
                  selectedTestIds,
                  exitCode,
                ),
              });
      } catch (error) {
        fail(
          error instanceof ProveFailure ? error.kind : "report_invalid",
          `integration '${integrationId}': ${error instanceof Error ? error.message : String(error)}`,
        );
        continue;
      }
      try {
        evaluated = attachCertificates(
          evaluated,
          await readCertificateDir(certificateDir),
        );
      } catch (error) {
        fail(
          "certificate_invalid",
          `integration '${integrationId}': ${error instanceof Error ? error.message : String(error)}`,
        );
        continue;
      }
      const caseWitnessRead = await readCaseWitnessDir(
        caseWitnessDir,
        new Set(selectedTestIds),
      );
      const rejectedWitnesses = caseWitnessRead.rejections;
      evaluated = attachCaseWitnesses(evaluated, caseWitnessRead.witnesses);
      // A whole-run artifact is built from the same parts as its partitions
      // and carries only their certificates, so checking them covers it.
      const artifactErrors = evaluated.artifacts.flatMap((entry) =>
        proofRunArtifactErrors(entry.artifact),
      );
      if (artifactErrors.length > 0) {
        fail(
          "artifact_invalid",
          `integration '${integrationId}' produced an invalid kibi.proof-run.v1 artifact: ${artifactErrors.join("; ")}`,
        );
        continue;
      }
      await mkdir(path.dirname(artifactPath), { recursive: true });
      await writeFile(
        artifactPath,
        `${JSON.stringify(evaluated.wholeRun ?? (evaluated.artifacts[0] as EvaluatedRun["artifacts"][number]).artifact, null, 2)}\n`,
      );
      if (evaluated.wholeRun !== undefined) {
        for (const entry of evaluated.artifacts) {
          await writeFile(
            partitionArtifactPath(artifactPath, entry.artifact.run.outcome),
            `${JSON.stringify(entry.artifact, null, 2)}\n`,
          );
        }
      }
      const afterRun = await readWorkspaceSnapshot(context);
      if (!afterRun.available || afterRun.snapshot.hash !== snapshot) {
        fail(
          "workspace_changed",
          `integration '${integrationId}' changed the tracked workspace during proof execution; proof is bound to snapshot ${snapshot}${describeWorkspaceDrift(afterRun)}`,
        );
        continue;
      }
      // One ingest per partition: each test is evaluated only against the
      // slice of the run its own steps produced.
      const partitionResults: IngestProofResult[] = [];
      let ingestRefused = false;
      for (const entry of evaluated.artifacts) {
        try {
          const ingested = await ingestProof(
            {
              snapshot,
              artifact: entry.artifact as unknown as Record<string, unknown>,
              testIds: entry.testIds,
            },
            context,
          );
          partitionResults.push(ingested.structuredContent);
        } catch (error) {
          // An ingest that refused the artifact fails this integration; the
          // receipts other partitions already applied, and every other
          // integration's summary, are still reported. Engine, lock and
          // rollback errors still end the command.
          if (!isIngestRefusal(error)) throw error;
          ingestRefused = true;
          fail(
            "ingest_refused",
            `integration '${integrationId}': ${error.message}`,
          );
        }
      }
      if (partitionResults.length === 0) continue;
      const merged = mergeIngestResults(partitionResults);
      ingestResults.push(merged);
      runAttribution.set(merged, evaluated);
      witnessRejections.set(merged, rejectedWitnesses);
      if (!ingestRefused) await recordProgress(integrationId, selectedTestIds);
      process.stderr.write(
        `prove: ingested integration '${integrationId}' (${summarize(merged)})\n`,
      );
      for (const line of [
        ...certificateRejectionLines(merged),
        ...fingerprintDriftLines(merged),
        ...claimBindingLines(merged),
        ...rejectedWitnesses.map((line) => `case witness ignored: ${line}`),
      ])
        process.stderr.write(`prove: ${line}\n`);
      const afterIngest = await readWorkspaceSnapshot(context);
      if (!afterIngest.available || afterIngest.snapshot.hash !== snapshot) {
        fail(
          "workspace_changed",
          `the tracked workspace changed while receipts were applied; re-run kibi prove${describeWorkspaceDrift(afterIngest)}`,
        );
      }
    }

    const refused = ingestResults.reduce(
      (sum, result) => sum + refusedCount(result),
      0,
    );
    const passed =
      ingestResults.reduce((sum, result) => sum + result.passed, 0) - refused;
    const failed = ingestResults.reduce(
      (sum, result) => sum + result.failed,
      0,
    );
    const unchanged = ingestResults.reduce(
      (sum, result) => sum + result.unchanged,
      0,
    );
    // passed counts passing receipts; certified counts those whose certificate
    // re-checked, the only receipts that can support proved.
    const certified = ingestResults.reduce(
      (sum, result) =>
        sum +
        result.results.filter(
          (row) => row.outcome === "passed" && row.evidenceLevel === "proved",
        ).length,
      0,
    );
    const summary = {
      passed,
      ...(refused > 0 ? { refused } : {}),
      certified,
      failed,
      unchanged,
      runs: ingestResults.map((result) => {
        const { attribution } = runAttribution.get(result) as EvaluatedRun;
        // rationale: every merged result is added to witnessRejections
        // beside runAttribution, so the empty fallback is never read.
        // Stryker disable next-line ArrayDeclaration
        const rejections = witnessRejections.get(result) ?? [];
        return {
          integration: result.integration,
          summary: summarize(result),
          ...(rejections.length > 0
            ? { case_witness_rejections: rejections }
            : {}),
          ...(attribution === undefined
            ? {}
            : {
                attribution: attribution.attribution,
                // Only an aggregate attribution has a reason; JSON drops
                // the undefined one of a per-test attribution.
                attributionReason: (attribution as { reason?: string }).reason,
                ...(attribution.failedSteps.length > 0
                  ? { failedSteps: attribution.failedSteps }
                  : {}),
              }),
          results: result.results,
        };
      }),
      ...(notNarrowed.length > 0 ? { notNarrowed } : {}),
      ...(failures.length > 0 ? { failures } : {}),
    };
    if (failures.length > 0 && Object.keys(progress.ingested).length > 0)
      process.stderr.write(
        "prove: integrations that failed to produce receipts run again with the same selector plus --resume\n",
      );
    process.stdout.write(`${JSON.stringify(summary)}\n`);
    completed = true;
    await runtime.afterSuccess(ingestProofSpec, context);
    // A test that ran and failed is the expected outcome of a proof run; an
    // integration that produced no receipts is a separate failure.
    if (failed > 0) noteCliErrorCategory("tests_failed");
    else if (failures.length > 0) {
      noteCliErrorCategory("integration_failed");
      // The first failure names the run's sub-category.
      noteCliDetail({ failureKind: failureKinds[0] });
    }
    return { exitCode: failures.length > 0 || failed > 0 ? 1 : 0 };
  } finally {
    await runtime.close(
      context,
      completed
        ? { status: "success", result: 0 }
        : { status: "error", error: 1 },
    );
  }
}

/** Whether an ingest error refused the artifact itself (see ingest-proof). */
export function isIngestRefusal(error: unknown): error is Error {
  return (
    error instanceof Error && error.message.startsWith("Proof ingest failed:")
  );
}

/** Read every certificate a run left in its certificate directory. */
export async function readCertificateDir(
  directory: string,
): Promise<Record<string, unknown>[]> {
  let names: string[];
  try {
    names = (await readdir(directory)).filter((name) => name.endsWith(".json"));
  } catch {
    return [];
  }
  const certificates: Record<string, unknown>[] = [];
  for (const name of names.sort()) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(
        (await readFile(path.join(directory, name))).toString(),
      );
    } catch {
      throw new Error(`certificate ${name} is not valid JSON`);
    }
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed))
      throw new Error(`certificate ${name} is not a JSON object`);
    certificates.push(parsed as Record<string, unknown>);
  }
  return certificates;
}

/**
 * Give each artifact the certificates of its own tests, so a partition is
 * never evaluated against another test's certificate. A test may leave at
 * most one certificate per run.
 */
export function attachCertificates(
  evaluated: EvaluatedRun,
  certificates: readonly Record<string, unknown>[],
): EvaluatedRun {
  if (certificates.length === 0) return evaluated;
  const seen = new Set<string>();
  for (const certificate of certificates) {
    const id = String(certificate.test_id ?? "");
    if (seen.has(id))
      throw new Error(`the run left more than one certificate for ${id}`);
    seen.add(id);
  }
  const withOwn = (
    artifact: ProofRunArtifact,
    testIds: readonly string[],
  ): ProofRunArtifact => {
    const own = certificates.filter((certificate) =>
      testIds.includes(certificate.test_id as string),
    );
    return own.length === 0
      ? artifact
      : {
          ...artifact,
          certificates: [...(artifact.certificates ?? []), ...own],
        };
  };
  return {
    ...evaluated,
    artifacts: evaluated.artifacts.map((entry) => ({
      ...entry,
      artifact: withOwn(entry.artifact, entry.testIds),
    })),
    ...(evaluated.wholeRun === undefined
      ? {}
      : {
          wholeRun: withOwn(
            evaluated.wholeRun,
            evaluated.artifacts.flatMap((entry) => entry.testIds),
          ),
        }),
  };
}

/**
 * Read every observation a run left in its case-witness directory. A line
 * that is not valid JSON, not a valid observation, or names a test outside
 * this run is returned as a rejection; none of them fails the proof.
 */
export async function readCaseWitnessDir(
  directory: string,
  testIds: ReadonlySet<string>,
): Promise<{ witnesses: Record<string, unknown>[]; rejections: string[] }> {
  let names: string[];
  try {
    names = (await readdir(directory)).filter((name) =>
      name.endsWith(".jsonl"),
    );
  } catch {
    return { witnesses: [], rejections: [] };
  }
  const witnesses: Record<string, unknown>[] = [];
  const rejections: string[] = [];
  for (const name of names.sort()) {
    let text: string;
    try {
      text = (await readFile(path.join(directory, name))).toString();
    } catch {
      rejections.push(`${name}: could not be read`);
      continue;
    }
    const lines = text.split("\n");
    lines.forEach((line, index) => {
      if (line.trim() === "") return;
      const label = `${name}:${index + 1}`;
      let parsed: unknown;
      try {
        parsed = JSON.parse(line);
      } catch {
        rejections.push(`${label}: not valid JSON`);
        return;
      }
      const problems = caseWitnessErrors(parsed);
      if (problems.length > 0) {
        rejections.push(`${label}: ${problems.join("; ")}`);
        return;
      }
      const row = parsed as Record<string, unknown>;
      if (!testIds.has(row.test_id as string)) {
        rejections.push(
          `${label}: test ${String(row.test_id)} is not in this run`,
        );
        return;
      }
      witnesses.push(row);
    });
  }
  return { witnesses, rejections };
}

/** Give each artifact the case witnesses of its own tests. */
export function attachCaseWitnesses(
  evaluated: EvaluatedRun,
  witnesses: readonly Record<string, unknown>[],
): EvaluatedRun {
  if (witnesses.length === 0) return evaluated;
  const withOwn = (
    artifact: ProofRunArtifact,
    testIds: readonly string[],
  ): ProofRunArtifact => {
    // Sorted, so the artifact digest does not depend on the order parallel
    // workers appended their lines.
    const own = witnesses
      .filter((witness) => testIds.includes(witness.test_id as string))
      .map((witness) => JSON.stringify(witness))
      .sort()
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    return own.length === 0 ? artifact : { ...artifact, case_witnesses: own };
  };
  return {
    ...evaluated,
    artifacts: evaluated.artifacts.map((entry) => ({
      ...entry,
      artifact: withOwn(entry.artifact, entry.testIds),
    })),
    ...(evaluated.wholeRun === undefined
      ? {}
      : {
          wholeRun: withOwn(
            evaluated.wholeRun,
            evaluated.artifacts.flatMap((entry) => entry.testIds),
          ),
        }),
  };
}

/** The artifacts one integration run is evaluated through. */
export type EvaluatedRun = Readonly<{
  /** Each artifact is ingested against exactly its own tests. */
  artifacts: readonly Readonly<{
    artifact: ProofRunArtifact;
    testIds: readonly string[];
  }>[];
  /** The whole process run, kept when the evidence was partitioned. */
  wholeRun?: ProofRunArtifact;
  attribution?: ProofRunAttribution;
}>;

/** Read a command integration's optional per-test report and attribute it. */
export async function readCommandAttribution(
  reportPath: string,
  selectedTestIds: readonly string[],
  exitCode: number,
): Promise<ProofRunAttribution> {
  let raw: string;
  try {
    raw = (await readFile(reportPath)).toString();
  } catch {
    return attributeCommandRun({
      selectedTestIds,
      exitCode,
      report: undefined,
    });
  }
  let report: unknown;
  try {
    report = JSON.parse(raw);
  } catch (error) {
    return {
      attribution: "aggregate",
      reason: `the ${PROOF_TEST_REPORT_VERSION} is not valid JSON (${error instanceof Error ? error.message : String(error)}), so the run is evaluated as one unit`,
      failedSteps: [],
    };
  }
  return attributeCommandRun({ selectedTestIds, exitCode, report });
}

/** Where a partition's evaluated artifact is kept next to the run artifact. */
export function partitionArtifactPath(
  artifactPath: string,
  outcome: string,
): string {
  const stem = artifactPath.endsWith(".json")
    ? artifactPath.slice(0, -".json".length)
    : artifactPath;
  return `${stem}.${outcome}.json`;
}

function describeFailedStep(step: FailedProofStep): string {
  return `${step.testId} step ${step.stepIndex} ${step.outcome}${step.exitCode === null ? "" : ` (exit ${step.exitCode})`}: ${step.command.join(" ")}`;
}

/**
 * Build the kibi.proof-run.v1 evidence of a `command` integration run.
 *
 * Without per-test attribution the run is one unit, exactly as before: a
 * failing process fails every selected test. With a valid
 * kibi.proof-test-report.v1 the run is split into one artifact per test
 * outcome: tests whose own steps all passed are evaluated against a passing
 * slice (exit code 0, the aggregate result of their own steps), and each
 * failing outcome gets a failing slice that names the steps that failed. The
 * whole-process artifact is kept alongside for audit.
 */
export function buildCommandRunArtifacts(input: {
  integration: ProofIntegration;
  commandArgv: readonly string[];
  exitCode: number;
  startedAt: string;
  finishedAt: string;
  snapshot: string;
  tests: readonly SelectedTest[];
  attribution: ProofRunAttribution;
}): EvaluatedRun {
  const { integration, exitCode, tests, attribution } = input;
  const base = (
    run: ProofRunArtifact["run"],
    proofResults: ProofResult[],
    diagnostics: readonly string[],
  ): ProofRunArtifact => ({
    version: PROOF_RUN_VERSION,
    producer: {
      name: "kibi-command-producer",
      ...(integration.producer_version !== undefined
        ? { version: integration.producer_version }
        : {}),
    },
    integration: integration.id,
    command_argv: [...input.commandArgv],
    code_snapshot: input.snapshot,
    environment: {
      os: process.platform,
      arch: process.arch,
      runtime: { name: "node", version: process.version },
    },
    run,
    proof_results: proofResults,
    ...(diagnostics.length > 0 ? { diagnostics: [...diagnostics] } : {}),
  });
  const timing = { started_at: input.startedAt, finished_at: input.finishedAt };
  const allTestIds = tests.map((test) => String(test.id));
  const wholeResults = dedupeObligations(tests);
  const failedLines = attribution.failedSteps.map(describeFailedStep);

  if (attribution.attribution === "aggregate") {
    const passedRun = exitCode === 0;
    const artifact = base(
      {
        outcome: passedRun ? "passed" : "failed",
        exit_code: exitCode,
        ...timing,
      },
      passedRun ? wholeResults : markAggregateFailure(wholeResults),
      passedRun ? [] : [attribution.reason, ...failedLines],
    );
    return {
      artifacts: [{ artifact, testIds: allTestIds }],
      attribution,
    };
  }

  const byId = new Map(tests.map((test) => [String(test.id), test]));
  const artifacts = attribution.partitions.map((partition) => {
    const partitionTests = partition.testIds.map(
      (testId) => byId.get(testId) as SelectedTest,
    );
    const results = dedupeObligations(partitionTests).map((result) => ({
      ...result,
      outcome: partition.outcome,
    }));
    const artifact = base(
      {
        outcome: partition.outcome,
        exit_code: partition.exitCode,
        ...timing,
        ...(partition.outcome === "passed"
          ? {}
          : { failure_phase: "execution" as const }),
      },
      results,
      [
        `per-test attribution: ${partition.testIds.length} of ${allTestIds.length} selected test(s) whose own steps ${partition.outcome === "passed" ? "all passed" : `ended ${partition.outcome}`}; the integration process exited ${exitCode}`,
        ...partition.failedSteps.map(describeFailedStep),
      ],
    );
    return { artifact, testIds: partition.testIds };
  });
  const wholeRun = base(
    {
      outcome: exitCode === 0 ? "passed" : "failed",
      exit_code: exitCode,
      ...timing,
    },
    exitCode === 0 ? wholeResults : markAggregateFailure(wholeResults),
    [
      `evaluated per test: ${attribution.partitions.map((partition) => `${partition.testIds.length} ${partition.outcome}`).join(", ")}`,
      ...failedLines,
    ],
  );
  return { artifacts, wholeRun, attribution };
}

// Every evaluated run has at least one artifact, so there is a first result.
function mergeIngestResults(
  results: readonly IngestProofResult[],
): IngestProofResult {
  const first = results[0] as IngestProofResult;
  return {
    ...first,
    passed: results.reduce((sum, result) => sum + result.passed, 0),
    failed: results.reduce((sum, result) => sum + result.failed, 0),
    unchanged: results.reduce((sum, result) => sum + result.unchanged, 0),
    results: results.flatMap((result) => result.results),
  };
}

async function buildArtifact(input: {
  integration: ProofIntegration;
  commandArgv: readonly string[];
  exitCode: number;
  startedAt: string;
  finishedAt: string;
  artifactPath: string;
  snapshot: string;
  tests: readonly SelectedTest[];
}): Promise<ProofRunArtifact> {
  const {
    integration,
    commandArgv,
    exitCode,
    startedAt,
    finishedAt,
    artifactPath,
    snapshot,
    tests,
  } = input;
  const run = (outcome: ProofRunArtifact["run"]["outcome"]) => ({
    outcome,
    exit_code: exitCode,
    started_at: startedAt,
    finished_at: finishedAt,
  });
  // `command` integrations never reach this function: proveCommand builds
  // their artifacts with buildCommandRunArtifacts (per-test attribution).
  if (integration.producer === "junit" || integration.producer === "tap") {
    const nativePath = integration.artifact;
    if (!nativePath)
      throw new ProveFailure(
        "not_configured",
        `producer '${integration.producer}' requires an artifact path in .kb/proof/integrations.json`,
      );
    // The producer runs in the workspace root, where artifactPath already
    // resolves its native report.
    let native: string;
    try {
      native = (await readFile(artifactPath)).toString();
    } catch {
      throw new ProveFailure(
        missingReportKind(exitCode),
        `producer '${integration.producer}' did not produce its native report at ${nativePath}`,
      );
    }
    const bindings = collectBindings(tests);
    const conversion =
      integration.producer === "junit"
        ? convertJUnitXml(native, bindings)
        : convertTap(native, bindings);
    if (conversion.fatal) {
      throw new ProveFailure(
        "report_invalid",
        `producer '${integration.producer}' rejected its native report${conversion.diagnostics.length > 0 ? `: ${conversion.diagnostics.join("; ")}` : ""}`,
      );
    }
    if (conversion.results.length === 0)
      throw new ProveFailure(
        "no_tests_matched",
        `producer '${integration.producer}' produced no bound proof results${conversion.diagnostics.length > 0 ? `: ${conversion.diagnostics.join("; ")}` : ""}`,
      );
    return {
      version: PROOF_RUN_VERSION,
      producer: {
        name: `kibi-${integration.producer}-adapter`,
        ...(integration.producer_version !== undefined
          ? { version: integration.producer_version }
          : {}),
      },
      integration: integration.id,
      command_argv: [...commandArgv],
      code_snapshot: snapshot,
      environment: {
        os: process.platform,
        arch: process.arch,
        runtime: { name: "node", version: process.version },
      },
      run: run(
        conversion.results.every((result) => result.outcome === "passed")
          ? "passed"
          : "failed",
      ),
      proof_results: conversion.results,
      ...(conversion.diagnostics.length > 0
        ? { diagnostics: conversion.diagnostics }
        : {}),
    };
  }
  // Self-emitting producers (playwright and custom): read the emitted
  // kibi.proof-run.v1 artifact and enforce the process outcome.
  let parsed: Record<string, unknown>;
  try {
    parsed = JSON.parse((await readFile(artifactPath)).toString()) as Record<
      string,
      unknown
    >;
  } catch (error) {
    throw new ProveFailure(
      (error as NodeJS.ErrnoException).code === "ENOENT"
        ? missingReportKind(exitCode)
        : "report_invalid",
      `producer '${integration.producer}' did not emit a readable kibi.proof-run.v1 artifact at ${artifactPath}`,
    );
  }
  const artifact = parsed as unknown as ProofRunArtifact;
  const runRecord = parsed.run as Record<string, unknown> | undefined;
  const reportedOutcome = runRecord?.outcome;
  if (exitCode !== 0) {
    if (reportedOutcome === "passed") {
      throw new ProveFailure(
        "runner_exit",
        `producer '${integration.producer}' reported run.outcome 'passed' but the process exited with code ${exitCode}`,
      );
    }
  }
  return artifact;
}
