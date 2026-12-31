import { KB_DEPENDENCY_INPUT_SCHEMA } from "../../../dependencies/kb-dependency-scope.js";
import { confirmMetaFreshness } from "../../../utils/content-freshness.js";
import { PROOF_RECEIPT_MAX_AGE_SECONDS } from "../../proof-receipt.js";
import { ADVERTISED_DESCRIPTION } from "../advertised-schema.js";
import { summarizeMigrationPlan } from "../check-format-shared.js";
import { executeStatus } from "../discovery-executors.js";
import {
  type LegacyMigrationPlan,
  buildLegacyMigrationPlanFromContext,
} from "../legacy-migration-plan.js";
import {
  type MigrationPlan,
  buildActionsFromCoverage,
  buildMigrationPlan,
  mergeMigrationPlans,
} from "../migration-plan.js";
import {
  runOperationJsonQuery,
  toPrologAtom,
  toPrologList,
} from "../prolog-json.js";
import { type RepairPlan, buildRepairPlan } from "../repair-plan.js";
import {
  RESULT_BUDGET_CHARS,
  type ResultTruncation,
  cutRowToBudget,
  edgesFromNodes,
  idListText,
  truncationSentence,
} from "../result-budget.js";
import type { ReceiptBinding } from "../../../operations/proof/code-scope.js";
import type { OperationContext } from "../runtime-types.js";
import {
  addCoordinateRepairEvidence,
  buildSymbolRepairPlan,
} from "../symbol-repair-plan.js";
import type { OperationResult, OperationSpec } from "../types.js";
import { readWorkspaceSnapshot } from "../workspace-snapshot.js";

const sizeOf = (value: unknown): number => JSON.stringify(value ?? null).length;

const ENTITY_TYPES = [
  "req",
  "scenario",
  "test",
  "adr",
  "flag",
  "event",
  "symbol",
  "fact",
] as const;
const ENTITY_TYPE_SET: ReadonlySet<string> = new Set(ENTITY_TYPES);

/**
 * The engine names the attached store by its directory key (a SHA-256 of the
 * branch name); meta.branch carries the branch name, as kb_status does, and
 * the key moves to meta.branchStoreKey.
 */
export function withBranchName<
  T extends { readonly meta?: Readonly<Record<string, unknown>> },
>(payload: T, context: Pick<OperationContext, "branchAttachment">): T {
  const meta = payload.meta;
  const name = context.branchAttachment?.kbBranch;
  if (meta === undefined || name === undefined || meta.branch === name)
    return payload;
  const key = typeof meta.branch === "string" ? meta.branch : undefined;
  return {
    ...payload,
    meta: {
      ...meta,
      branch: name,
      ...(key !== undefined && key !== "unknown"
        ? { branchStoreKey: key }
        : {}),
    },
  };
}

export type FindGapsInput = {
  readonly type?: string;
  readonly missingRelationships?: readonly string[];
  readonly presentRelationships?: readonly string[];
  readonly tags?: readonly string[];
  readonly sourceFile?: string;
  readonly limit?: number;
  readonly offset?: number;
};

export type FindGapsPayload = {
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  readonly count: number;
  /**
   * `total` matching rows before pagination and the `provenanceStubs`
   * (bootstrap facts tagged `bootstrap:provenance-stub`) that match the same
   * filters but are counted apart from knowledge.
   */
  readonly summary?: Readonly<{ total: number; provenanceStubs: number }>;
  readonly meta?: Readonly<Record<string, unknown>>;
};

export type CoverageInput = {
  readonly by?: "req" | "symbol" | "type";
  readonly tags?: readonly string[];
  readonly includePassing?: boolean;
  /** Requirement proof-status filter (req mode). Implies include-passing. */
  readonly statuses?: readonly string[];
  readonly includeTransitive?: boolean;
  readonly limit?: number;
  readonly offset?: number;
  readonly includeMigrationPreview?: boolean;
  readonly migrationLimit?: number;
  readonly migrationOffset?: number;
  readonly migrationPredicateLimit?: number;
  readonly migrationPredicateMinScore?: number;
  /** summary (default): stage statuses and plan summaries; full: everything. */
  readonly fields?: "summary" | "full";
};

export type CoveragePayload = {
  readonly summary: Readonly<Record<string, number>>;
  readonly rows: readonly Readonly<Record<string, unknown>>[];
  readonly repairPlan?: RepairPlan;
  readonly legacyMigrationPlan?: LegacyMigrationPlan;
  readonly symbolRepairPlan?: Readonly<Record<string, unknown>>;
  readonly migrationPlan?: MigrationPlan;
  readonly repairPlanSummary?: Readonly<Record<string, unknown>>;
  readonly symbolRepairPlanSummary?: Readonly<Record<string, unknown>>;
  readonly migrationPlanSummary?: Readonly<Record<string, unknown>>;
  /** Rows the filters select before paging. */
  readonly matched?: number;
  readonly truncated?: boolean;
  readonly truncation?: ResultTruncation;
  readonly omittedFields?: readonly string[];
  readonly meta?: Readonly<Record<string, unknown>>;
};

export type GraphInput = {
  readonly seedIds: readonly string[];
  readonly relationships?: readonly string[];
  readonly direction?: "outgoing" | "incoming" | "both";
  readonly depth?: number;
  readonly entityTypes?: readonly string[];
  readonly maxNodes?: number;
  readonly maxEdges?: number;
  readonly offset?: number;
};

export type GraphPayload = {
  readonly nodes: readonly Readonly<Record<string, unknown>>[];
  readonly edges: readonly Readonly<Record<string, unknown>>[];
  readonly truncated: boolean;
  /** Nodes the traversal reached, before paging. */
  readonly nodeCount?: number;
  readonly meta?: Readonly<Record<string, unknown>>;
};

function requireProlog(context: OperationContext) {
  if (context.prolog === undefined) {
    throw new Error("Reporting operation requires a Prolog runtime");
  }
  return context.prolog;
}

function validateEntityType(type?: string): void {
  if (type !== undefined && !ENTITY_TYPE_SET.has(type)) {
    throw new Error(
      `Invalid type '${type}'. Valid types: ${ENTITY_TYPES.join(", ")}. Use a single type value, or omit this parameter to query all entities.`,
    );
  }
}

const COVERAGE_PROOF_STATUSES: ReadonlySet<string> = new Set([
  "tested",
  "missing",
  "unresolved",
  "not_applicable",
]);

function validateCoverageStatus(status: string): string {
  if (!COVERAGE_PROOF_STATUSES.has(status)) {
    throw new Error(
      `Invalid coverage status '${status}'. Valid statuses: ${[...COVERAGE_PROOF_STATUSES].join(", ")}.`,
    );
  }
  return status;
}

export async function executeFindGaps(
  input: FindGapsInput,
  context: OperationContext,
): Promise<OperationResult<FindGapsPayload>> {
  validateEntityType(input.type);
  try {
    const payload = await runOperationJsonQuery<FindGapsPayload>(
      requireProlog(context),
      "discovery.pl",
      `discovery:find_gaps_json(${toPrologAtom(input.type)}, ${toPrologList(input.missingRelationships)}, ${toPrologList(input.presentRelationships)}, ${toPrologList(input.tags)}, ${toPrologAtom(input.sourceFile)}, ${input.limit ?? 100}, ${input.offset ?? 0}, JsonString)`,
      "Find-gaps execution",
    );
    const rows = payload.rows ?? [];
    const stubs = payload.summary?.provenanceStubs ?? 0;
    const stubNote =
      stubs > 0
        ? ` ${stubs} provenance stub(s) matched the filters and are counted apart (summary.provenanceStubs).`
        : "";
    return {
      content: [
        {
          type: "text",
          text:
            rows.length === 0
              ? `No matching gaps found.${stubNote}`
              : `${idListText("gap rows", "rows")({ ...payload, rows })}${stubNote}`,
        },
      ],
      structuredContent: withBranchName(
        confirmMetaFreshness(payload, context.workspaceRoot),
        context,
      ),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Find-gaps execution failed: ${message}`);
  }
}

export const findGapsSpec = {
  name: "kb_find_gaps",
  cliName: "find-gaps",
  description:
    "List KB entities by the relationships they lack or have. Use for questions like which requirements lack scenarios or tests; all filters must match, and a relationship counts in either direction. Use kb_coverage instead for proof status and repair plans, and kb_check for rule violations. No mutation side effects.",
  businessInputSchema: {
    type: "object",
    properties: {
      kb: KB_DEPENDENCY_INPUT_SCHEMA,
      type: {
        type: "string",
        enum: ENTITY_TYPES,
        description: "Only report entities of this type. Omit for all types.",
      },
      missingRelationships: {
        type: "array",
        items: { type: "string" },
        description:
          "Relationship types the entity must have none of, in either direction, for example specified_by or verified_by. verified_by and validates satisfy each other.",
        [ADVERTISED_DESCRIPTION]:
          "Relationship types the entity must have none of, e.g. specified_by or verified_by.",
      },
      presentRelationships: {
        type: "array",
        items: { type: "string" },
        description:
          "Relationship types the entity must have at least one of each, in either direction.",
      },
      tags: {
        type: "array",
        items: { type: "string" },
        description:
          "Keep entities carrying any of these metadata tags. Bootstrap provenance stubs appear in rows only when this names bootstrap:provenance-stub.",
        [ADVERTISED_DESCRIPTION]:
          "Keep entities carrying any of these metadata tags.",
      },
      sourceFile: {
        type: "string",
        description: "Keep entities whose source path contains this substring.",
      },
      limit: {
        type: "integer",
        minimum: 0,
        default: 100,
        description:
          "Maximum rows to return; count reports the full total. A result past its size budget returns fewer and says the offset to call again with.",
        [ADVERTISED_DESCRIPTION]:
          "Maximum rows; count reports the total. A result past its size budget returns fewer and names the next offset.",
      },
      offset: {
        type: "integer",
        default: 0,
        description: "Zero-based row offset for pagination.",
      },
    },
  },
  requiresProlog: true,
  effects: ["kb-read"],
  kbEffect: "read",
  execute: executeFindGaps,
} as const satisfies OperationSpec<FindGapsInput, FindGapsPayload>;

/**
 * Per-contract receipt binding (W2): compute the current binding hash for
 * every receipt-bearing test (contract + receipt-stripped authored document
 * + bound-symbol code scope) and hand the Prolog coverage stage a
 * TestId -> BindingHash dict. This is the default binding mode since slice 3;
 * KIBI_PROOF_BINDING_MODE=strict-snapshot opts out (receipts then match only
 * against the whole-workspace snapshot they were produced on).
 */
// A test's bindings as the proof context reads them: one hash, a list of
// the hashes a current receipt may carry, or, when a binding hash alone
// decides, the current and earlier hashes apart.
function prologBinding(binding: ReceiptBinding): string {
  const list = (hashes: readonly string[]) =>
    `[${hashes.map(toPrologAtom).join(", ")}]`;
  // A binding with earlier hashes is always exclusive.
  if (binding.exclusive)
    return `_{current: ${list(binding.current)}, earlier: ${list(binding.earlier)}}`;
  const [only, ...others] = binding.current as [string, ...string[]];
  return others.length === 0 ? toPrologAtom(only) : list(binding.current);
}

/** Reserved key of the bindings dict that carries current fingerprint components. */
export const FINGERPRINT_COMPONENTS_BINDING_KEY = "$fingerprint_components";

export function currentProofBindingMode(): "per_contract" | "strict_snapshot" {
  return process.env.KIBI_PROOF_BINDING_MODE?.trim() === "strict-snapshot"
    ? "strict_snapshot"
    : "per_contract";
}

export async function perContractTestBindings(
  context: OperationContext,
): Promise<string | null> {
  // In strict mode receipts are judged by the snapshot, so only the tests that
  // read project files need their bindings.
  const strict = currentProofBindingMode() !== "per_contract";
  // Without an engine the caller says what it cannot do.
  if (strict && !context.prolog) return null;
  const { loadEntities } = await import("../discovery-entities.js");
  const { currentFingerprintComponents } = await import(
    "../../../operations/proof/current-fingerprint.js"
  );
  const { loadProofIntegrations } = await import(
    "../../../proof/integrations.js"
  );
  const { FINGERPRINT_COMPONENT_NAMES } = await import(
    "../../proof-fingerprint.js"
  );
  const {
    contractCodeSymbolIds,
    contractSources,
    currentReceiptBinding,
    loadCoveredBySymbolsByTest,
    receiptBindingContract,
  } = await import("../../../operations/proof/code-scope.js");
  // Only the contract, scoped code, and authored source feed the binding
  // hash. The paged projection never materializes receipt histories, which
  // grow without bound and previously overflowed the bounded Prolog output
  // on real stores. Engine failures must surface: silently dropping to strict
  // snapshot semantics would hide an unhealthy engine behind stale receipts.
  let tests: Record<string, unknown>[];
  try {
    tests = await loadEntities(requireProlog(context), {
      type: "test",
      projection: "proof_contract",
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Per-contract receipt binding query failed: ${message}`);
  }
  const coveredBy = tests.length
    ? await loadCoveredBySymbolsByTest(requireProlog(context))
    : new Map<string, readonly string[]>();
  const entries: string[] = [];
  const fingerprintEntries: string[] = [];
  const sourceReads: string[] = [];
  const integrations = loadProofIntegrations(context.workspaceRoot);
  const fs = context.fs;
  const cache = new Map<string, readonly string[]>();
  for (const test of tests) {
    const testId = typeof test.id === "string" ? test.id : "";
    if (testId === "") continue;
    // The snapshot leaves ignored files out, so only the binding of a test
    // that reads the project's own files can tell whether what its receipt
    // read has changed.
    const contract = receiptBindingContract(test.proof_contract);
    const readsSource =
      contract !== null &&
      (contractSources(contract).length > 0 ||
        contractCodeSymbolIds(contract).length > 0);
    if (strict && !readsSource) continue;
    // The same computation ingest uses to write binding_hash. Unreadable or
    // non-markdown documents keep strict snapshot semantics for that test;
    // without fs every read fails, so no test is bound.
    // The execution fingerprint a receipt must have been proven under; a test
    // without a resolvable one keeps the receipt's other freshness checks.
    const components =
      !strict && integrations.available
        ? currentFingerprintComponents(test, integrations.integrations)
        : undefined;
    if (components !== undefined) {
      const parts = FINGERPRINT_COMPONENT_NAMES.map(
        (name) => `${name}: ${toPrologAtom(components[name])}`,
      );
      fingerprintEntries.push(
        `${toPrologAtom(testId)}: _{${parts.join(", ")}}`,
      );
    }
    const binding = await currentReceiptBinding({
      workspaceRoot: context.workspaceRoot,
      readFile: (absolute) =>
        (fs as NonNullable<OperationContext["fs"]>).readFile(absolute),
      test,
      // rationale: an unknown symbol id adds nothing to the code scope
      // Stryker disable next-line ArrayDeclaration
      coveredBySymbols: coveredBy.get(testId) ?? [],
      cache,
    });
    if (binding !== undefined) {
      const entry = `${toPrologAtom(testId)}: ${prologBinding(binding)}`;
      if (!strict) entries.push(entry);
      if (readsSource) sourceReads.push(entry);
    }
  }
  if (fingerprintEntries.length > 0)
    entries.push(
      `${toPrologAtom(FINGERPRINT_COMPONENTS_BINDING_KEY)}: _{${fingerprintEntries.join(", ")}}`,
    );
  if (sourceReads.length > 0)
    entries.push(`'$source_reads': _{${sourceReads.join(", ")}}`);
  // The members the code holds for each domain a set fact names, read once,
  // so the ladder holds a requirement to every one of them.
  const { domainMembersBinding, DOMAIN_MEMBERS_BINDING_KEY } = await import(
    "../domain-coverage.js"
  );
  const domains = strict
    ? null
    : await domainMembersBinding({
        ...context,
        prolog: requireProlog(context),
      });
  if (domains !== null)
    entries.push(`${toPrologAtom(DOMAIN_MEMBERS_BINDING_KEY)}: _{${domains}}`);
  if (entries.length === 0) return null;
  return `_{${entries.join(", ")}}`;
}

/**
 * Coverage rows can be large (full proof stages per requirement), so a
 * whole-KB report in one answer approaches the engine's bounded output cap.
 * Fetch it in small row pages instead; the engine memoizes the computed
 * report per store generation, so later pages only paginate and encode.
 */
export const COVERAGE_ROW_PAGE_SIZE = 10;

/**
 * The check time a coverage report is computed at: the end of the current
 * window. The engine keeps the last report for the same arguments and check
 * time, so repeated calls and the pages after the first reuse it instead of
 * recomputing it. The end, not the start: a receipt recorded earlier in the
 * window is never judged as dated after the check, and a receipt's age is
 * judged at most one window late.
 */
export const COVERAGE_CLOCK_WINDOW_MS = 15 * 60 * 1000;

export function coverageCheckTime(now: Date): string {
  const time = now.getTime();
  const intoWindow = time % COVERAGE_CLOCK_WINDOW_MS;
  return new Date(
    intoWindow === 0 ? time : time - intoWindow + COVERAGE_CLOCK_WINDOW_MS,
  ).toISOString();
}

export async function readCoveragePages(
  prolog: NonNullable<OperationContext["prolog"]>,
  goalFor: (limit: number, offset: number) => string,
  limit: number,
  offset: number,
  /** Stop reading once the rows read so far are enough to answer. */
  enough?: (rows: readonly Readonly<Record<string, unknown>>[]) => boolean,
  /** Compact memo-page goal that avoids resending TestBindings on pages 2..N. */
  memoPageGoalFor?: (limit: number, offset: number) => string,
): Promise<CoveragePayload> {
  const read = <T = CoveragePayload>(goal: string) =>
    runOperationJsonQuery<T>(prolog, "discovery.pl", goal, "Coverage execution");
  const first = await read(
    goalFor(Math.min(COVERAGE_ROW_PAGE_SIZE, limit), offset),
  );
  const rows = [...first.rows];
  // A short page is the last one.
  let full = rows.length === Math.min(COVERAGE_ROW_PAGE_SIZE, limit);
  let nextMemoPageGoal =
    prolog.oneShotMode === true ? undefined : memoPageGoalFor;
  while (full && rows.length < limit && !enough?.(rows)) {
    const pageLimit = Math.min(COVERAGE_ROW_PAGE_SIZE, limit - rows.length);
    const pageOffset = offset + rows.length;
    let page: CoveragePayload | undefined;
    if (nextMemoPageGoal !== undefined) {
      const memoGoal = nextMemoPageGoal(pageLimit, pageOffset);
      try {
        const memoPage = await read<
          CoveragePayload & { readonly memoHit?: boolean }
        >(memoGoal);
        if (memoPage.memoHit === true) {
          page = memoPage;
        } else {
          nextMemoPageGoal = undefined;
        }
      } catch {
        nextMemoPageGoal = undefined;
      }
    }
    const resolvedPage: CoveragePayload =
      page ?? (await read(goalFor(pageLimit, pageOffset)));
    rows.push(...resolvedPage.rows);
    full = resolvedPage.rows.length === pageLimit;
  }
  return { ...first, rows };
}

/**
 * Set on a coverage input by readers of the whole report (kibi report,
 * signoff, migrate, kb_apply_plan and the kibi coverage command): every
 * requested row and both plans in full, past the size budget an
 * agent-facing result keeps. A symbol, so no JSON input (MCP or the CLI
 * JSON route) can carry it.
 */
export const COVERAGE_FULL_LISTING: unique symbol = Symbol.for(
  "kibi.coverage.fullListing",
);

/** `input` marked for a reader of the whole report. */
export function withFullListing<T extends CoverageInput>(input: T): T {
  return { ...input, [COVERAGE_FULL_LISTING]: true };
}

/** Options for internal readers of the coverage report. */
export type CoverageOptions = Readonly<{
  /**
   * Every requested row and both plans in full, past the size budget: for
   * kibi report, signoff, migrate, kb_apply_plan and the kibi coverage
   * command, which read the whole report rather than hand it to an agent.
   */
  fullListing?: boolean;
  budget?: number;
}>;

/** A requirement row with each proof stage reduced to its status. */
export function summarizeCoverageRow(
  row: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const { testResolutions: _resolutions, proofStages, ...rest } = row;
  if (
    proofStages === null ||
    typeof proofStages !== "object" ||
    Array.isArray(proofStages)
  ) {
    return rest;
  }
  // Each stage keeps its status; evidence without one, such as the source
  // coordinates, is left to fields full.
  const statuses: Record<string, unknown> = {};
  for (const [stage, value] of Object.entries(proofStages)) {
    if (value === null || typeof value !== "object" || Array.isArray(value)) {
      statuses[stage] = value;
      continue;
    }
    const status = (value as Record<string, unknown>).status;
    if (status !== undefined) statuses[stage] = status;
  }
  return { ...rest, proofStages: statuses };
}

const COVERAGE_PLAN_HINT =
  'Pass fields: "full" (with filters or a small limit) for the batches and actions; kb_check includeMigrationPlan or kb_status gives the plan kb_apply_plan applies.';

/** The repair plan without its batches: what it covers and what is next. */
export function summarizeRepairPlan(
  plan: RepairPlan,
): Readonly<Record<string, unknown>> {
  return {
    version: plan.version,
    planId: plan.planId,
    status: plan.status,
    scope: plan.scope,
    summary: plan.summary,
    diagnostics: plan.diagnostics,
    hint: COVERAGE_PLAN_HINT,
  };
}

/** The symbol repair plan with each list reduced to its length. */
export function summarizeSymbolRepairPlan(
  plan: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  const summary: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(plan)) {
    if (Array.isArray(value)) summary[`${key}Count`] = value.length;
    else summary[key] = value;
  }
  return { ...summary, hint: COVERAGE_PLAN_HINT };
}

export async function executeCoverage(
  input: CoverageInput,
  context: OperationContext,
  options: CoverageOptions = {},
): Promise<OperationResult<CoveragePayload>> {
  try {
    const by = input.by ?? "req";
    const fullListing =
      options.fullListing === true ||
      (input as { [COVERAGE_FULL_LISTING]?: boolean })[
        COVERAGE_FULL_LISTING
      ] === true;
    const fullFields = fullListing || input.fields === "full";
    const budget = options.budget ?? RESULT_BUDGET_CHARS;
    const snapshotEvidence = await readWorkspaceSnapshot(context);
    const codeSnapshot = snapshotEvidence.available
      ? snapshotEvidence.snapshot.hash
      : "unknown";
    const checkedAt = coverageCheckTime(context.clock());
    const statuses = (input.statuses ?? []).map((status) =>
      validateCoverageStatus(status),
    );
    // A status filter judges receipts with the same per-contract binding as
    // the unfiltered report; otherwise its rows and summary disagree with
    // every other proof view.
    const bindingsDict =
      by === "req" ? await perContractTestBindings(context) : null;
    const goalFor = (limit: number, offset: number): string =>
      bindingsDict !== null && statuses.length > 0
        ? `discovery:coverage_report_json('${by}', ${toPrologList(input.tags)}, ${input.includePassing ?? false}, ${toPrologList(statuses)}, per_contract, ${bindingsDict}, ${input.includeTransitive ?? true}, ${limit}, ${offset}, ${toPrologAtom(codeSnapshot)}, ${toPrologAtom(checkedAt)}, ${PROOF_RECEIPT_MAX_AGE_SECONDS}, JsonString)`
        : bindingsDict !== null
          ? `discovery:coverage_report_json('${by}', ${toPrologList(input.tags)}, ${input.includePassing ?? false}, per_contract, ${bindingsDict}, ${input.includeTransitive ?? true}, ${limit}, ${offset}, ${toPrologAtom(codeSnapshot)}, ${toPrologAtom(checkedAt)}, ${PROOF_RECEIPT_MAX_AGE_SECONDS}, JsonString)`
          : statuses.length > 0
            ? `discovery:coverage_report_json('${by}', ${toPrologList(input.tags)}, ${input.includePassing ?? false}, ${toPrologList(statuses)}, ${input.includeTransitive ?? true}, ${limit}, ${offset}, ${toPrologAtom(codeSnapshot)}, ${toPrologAtom(checkedAt)}, ${PROOF_RECEIPT_MAX_AGE_SECONDS}, JsonString)`
            : `discovery:coverage_report_json('${by}', ${toPrologList(input.tags)}, ${input.includePassing ?? false}, ${input.includeTransitive ?? true}, ${limit}, ${offset}, ${toPrologAtom(codeSnapshot)}, ${toPrologAtom(checkedAt)}, ${PROOF_RECEIPT_MAX_AGE_SECONDS}, JsonString)`;
    const bindingMode =
      bindingsDict !== null ? "per_contract" : "strict_snapshot";
    const memoPageGoalFor = (limit: number, offset: number): string =>
      `discovery:coverage_memo_page_json('${by}', ${toPrologList(input.tags)}, ${input.includePassing ?? false}, ${toPrologList(statuses)}, ${bindingMode}, ${input.includeTransitive ?? true}, ${limit}, ${offset}, ${toPrologAtom(codeSnapshot)}, ${toPrologAtom(checkedAt)}, ${PROOF_RECEIPT_MAX_AGE_SECONDS}, JsonString)`;
    const shape = (row: Readonly<Record<string, unknown>>) =>
      fullFields || by !== "req" ? row : summarizeCoverageRow(row);
    const offset = input.offset ?? 0;
    const payload = await readCoveragePages(
      requireProlog(context),
      goalFor,
      input.limit ?? 100,
      offset,
      // Rows past the budget would be cut again, so they are not read.
      fullListing ? undefined : (rows) => sizeOf(rows.map(shape)) > budget,
      memoPageGoalFor,
    );
    const allRows =
      by === "req"
        ? await addCoordinateRepairEvidence(payload.rows, context)
        : payload.rows;
    // Coverage can still report its complete Prolog-backed domain in a
    // synthetic or non-Git workspace where branch status cannot be resolved.
    // Preserve the coverage plan and let status expose its own branch action
    // when an attachment is available.
    let statusPlan: MigrationPlan | undefined;
    try {
      const statusResult = await executeStatus({}, context);
      statusPlan = statusResult.structuredContent?.migrationPlan;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (!message.includes("Failed to resolve active branch")) throw error;
    }
    const confirmed = withBranchName(
      confirmMetaFreshness(payload, context.workspaceRoot),
      context,
    );
    const meta = {
      ...(confirmed.meta ?? {}),
      proofReceiptMaxAgeSeconds: PROOF_RECEIPT_MAX_AGE_SECONDS,
      proofSnapshot: codeSnapshot,
      proofSnapshotAvailable: snapshotEvidence.available,
      ...(snapshotEvidence.available
        ? {
            proofSnapshotDirty: snapshotEvidence.snapshot.dirty,
            proofSnapshotFileCount: snapshotEvidence.snapshot.fileCount,
            proofSnapshotVersion: snapshotEvidence.snapshot.version,
          }
        : { proofSnapshotError: snapshotEvidence.error }),
    };
    // The report for the first `count` rows, with plans for exactly them.
    const assemble = async (count: number): Promise<CoveragePayload> => {
      const rows = allRows.slice(0, count);
      const pageInput =
        fullListing || count === allRows.length
          ? input
          : { ...input, limit: count };
      const repairPlan = buildRepairPlan(
        { ...payload, rows },
        pageInput,
        codeSnapshot,
      );
      const symbolRepairPlan =
        by === "symbol"
          ? await buildSymbolRepairPlan(rows, context)
          : undefined;
      const legacyMigrationPlan =
        input.includeMigrationPreview === true && repairPlan !== undefined
          ? await buildLegacyMigrationPlanFromContext(
              repairPlan,
              input,
              codeSnapshot,
              context,
            )
          : undefined;
      const coveragePlan = buildMigrationPlan({
        expected: {
          branch: context.branchAttachment?.gitBranch ?? null,
          kbBranch: context.branchAttachment?.kbBranch ?? null,
          ...(typeof payload.meta?.snapshotId === "string"
            ? { kbSnapshotId: payload.meta.snapshotId }
            : {}),
          workspaceSnapshot: codeSnapshot,
        },
        evaluatedDomains: ["semantic", "proof", "symbol"],
        incompleteDomains:
          payload.meta?.scopeComplete === false ? ["coverage"] : [],
        // An undefined plan reads as no plan.
        actions: buildActionsFromCoverage({
          repairPlan,
          symbolRepairPlan,
        } as Parameters<typeof buildActionsFromCoverage>[0]),
      });
      const migrationPlan = statusPlan
        ? mergeMigrationPlans([statusPlan, coveragePlan])
        : coveragePlan;
      return {
        ...confirmed,
        rows: rows.map(shape),
        ...(fullFields
          ? {
              ...(repairPlan !== undefined ? { repairPlan } : {}),
              ...(symbolRepairPlan !== undefined ? { symbolRepairPlan } : {}),
              migrationPlan,
            }
          : {
              ...(repairPlan !== undefined
                ? { repairPlanSummary: summarizeRepairPlan(repairPlan) }
                : {}),
              ...(symbolRepairPlan !== undefined
                ? {
                    symbolRepairPlanSummary:
                      summarizeSymbolRepairPlan(symbolRepairPlan),
                  }
                : {}),
              migrationPlanSummary: {
                ...summarizeMigrationPlan(migrationPlan),
                hint: COVERAGE_PLAN_HINT,
              },
            }),
        ...(legacyMigrationPlan !== undefined ? { legacyMigrationPlan } : {}),
        meta,
      };
    };
    let count = allRows.length;
    let enrichedPayload = await assemble(count);
    if (!fullListing) {
      // Fewer rows (with their plans) until the result fits, at least one.
      while (count > 1 && sizeOf(enrichedPayload) > budget) {
        // The result is over the budget, so the share that fits is below
        // `count`: every pass drops at least one row.
        count = Math.max(
          1,
          Math.floor((count * budget) / sizeOf(enrichedPayload)),
        );
        enrichedPayload = await assemble(count);
      }
      const matched =
        typeof payload.matched === "number" ? payload.matched : undefined;
      const requested = Math.min(
        input.limit ?? 100,
        matched !== undefined ? Math.max(0, matched - offset) : allRows.length,
      );
      const leftOut = (total: number) => {
        const omitted = Math.max(0, total - offset - count);
        return {
          total,
          omitted,
          ...(omitted > 0 ? { nextOffset: offset + count } : {}),
        };
      };
      if (count < requested || sizeOf(enrichedPayload) > budget) {
        const truncation: ResultTruncation = {
          budgetChars: budget,
          returned: count,
          // Without a matched count nothing can be said to be left out.
          ...(matched === undefined ? {} : leftOut(matched)),
          hint:
            count < requested
              ? "Rows past the budget were left out; page with offset, or narrow with tags or statuses."
              : "The result was cut to the budget; omittedFields names the parts left out.",
        };
        enrichedPayload = {
          ...enrichedPayload,
          truncated: true,
          truncation,
        };
        // One row, or its plans, still too large: leave out its largest
        // parts and name them. A result within the budget is returned as is.
        enrichedPayload = cutRowToBudget(enrichedPayload, budget, [
          "rows",
          "summary",
          "matched",
          "meta",
          "truncated",
          "truncation",
        ]) as CoveragePayload;
      }
    }
    const summary = enrichedPayload.summary ?? {};
    const fullyCovered = Number(summary.fullyCovered ?? 0);
    const proofTested = Number(summary.proofTested ?? 0);
    const total = Number(summary.total ?? 0);
    const truncation = enrichedPayload.truncation;
    return {
      content: [
        {
          type: "text",
          text: `Coverage summary: ${fullyCovered} structurally covered and ${proofTested} tested end to end out of ${total}.${truncation ? ` ${truncationSentence(truncation)}` : ""}`,
        },
      ],
      structuredContent: enrichedPayload,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Coverage execution failed: ${message}`);
  }
}

export const coverageSpec = {
  name: "kb_coverage",
  cliName: "coverage",
  description:
    "Generate curated structural coverage and conservative end-to-end requirement proof reports for requirements, symbols, or grouped types. Use it to ask which requirements are tested end to end, how strong each requirement's evidence is (evidenceLevel: proved, tested, asserted or unverified), and what blocks the rest; use kb_find_gaps for a plain list of missing links and kb_check for rule violations. Rows give each requirement's proof-stage statuses with repair and migration plan summaries; fields full adds the stage evidence and the plans' batches and actions. A result stays within its size budget and says the offset to call again with. No mutation side effects.",
  businessInputSchema: {
    type: "object",
    properties: {
      kb: KB_DEPENDENCY_INPUT_SCHEMA,
      by: {
        type: "string",
        enum: ["req", "symbol", "type"],
        default: "req",
        description:
          "Report shape: req gives per-requirement proof status and a repair plan, symbol gives per-symbol ownership coverage, type gives counts per entity type.",
        [ADVERTISED_DESCRIPTION]:
          "Report shape: req (proof status and repair plan), symbol (ownership coverage) or type (counts per type).",
      },
      tags: {
        type: "array",
        items: { type: "string" },
        description:
          "Keep rows for entities carrying any of these metadata tags.",
      },
      includePassing: {
        type: "boolean",
        default: false,
        description:
          "Also return rows that are already tested or not applicable. By default only rows that still need repair are returned.",
      },
      statuses: {
        type: "array",
        items: {
          type: "string",
          enum: ["tested", "missing", "unresolved", "not_applicable"],
        },
        description:
          "Requirement proof-status filter (req mode): include only rows whose proofStatus is listed. Selecting statuses implies include-passing; not_applicable rows carry their typed applicability reason in proofStages.applicability.reason. The summary always reflects the whole KB.",
        [ADVERTISED_DESCRIPTION]:
          "req mode: include only rows whose proofStatus is listed. The summary always covers the whole KB.",
      },
      includeTransitive: {
        type: "boolean",
        default: true,
        description:
          "Count symbol coverage reached transitively through linked entities, not only direct links.",
      },
      limit: {
        type: "integer",
        minimum: 0,
        default: 100,
        description:
          "Maximum rows to return. A result past its size budget returns fewer and says the offset to call again with.",
      },
      fields: {
        type: "string",
        enum: ["summary", "full"],
        default: "summary",
        description:
          "summary returns each requirement's proof stages as their statuses and the repair and migration plans as summaries; full returns the stages' evidence and the plans' batches and actions, for fewer rows per page.",
        [ADVERTISED_DESCRIPTION]:
          "summary: stage statuses and plan summaries; full: stage evidence and full plans, fewer rows per page.",
      },
      offset: {
        type: "integer",
        default: 0,
        description: "Zero-based row offset for pagination.",
      },
      includeMigrationPreview: {
        type: "boolean",
        default: false,
        description:
          "Opt in to a deterministic, read-only kibi.legacy-migration-plan.v1 preview for ready semantic-inventory repair batches.",
      },
      migrationLimit: {
        type: "integer",
        minimum: 1,
        maximum: 10,
        default: 1,
        description:
          "Maximum requirement migration batches to preview. Defaults to one review batch.",
      },
      migrationOffset: {
        type: "integer",
        minimum: 0,
        default: 0,
        description: "Zero-based offset into ready semantic-inventory batches.",
      },
      migrationPredicateLimit: {
        type: "integer",
        minimum: 1,
        maximum: 20,
        default: 5,
        description:
          "Maximum exact predicate-schema candidates retained per assertive proposition.",
      },
      migrationPredicateMinScore: {
        type: "number",
        minimum: 0,
        maximum: 1,
        default: 0.35,
        description:
          "Minimum deterministic predicate-schema rank score retained in migration previews.",
      },
    },
  },
  requiresProlog: true,
  effects: ["kb-read"],
  kbEffect: "read",
  execute: (input: CoverageInput, context: OperationContext) =>
    executeCoverage(input, context),
} as const satisfies OperationSpec<CoverageInput, CoveragePayload>;

export async function executeGraph(
  input: GraphInput,
  context: OperationContext,
): Promise<OperationResult<GraphPayload>> {
  const depth = input.depth ?? 1;
  if (depth < 1 || depth > 5) {
    throw new RangeError("Graph depth must be between 1 and 5");
  }
  try {
    const payload = await runOperationJsonQuery<GraphPayload>(
      requireProlog(context),
      "discovery.pl",
      `discovery:graph_expand_json(${toPrologList(input.seedIds)}, ${toPrologList(input.relationships)}, '${input.direction ?? "outgoing"}', ${depth}, ${toPrologList(input.entityTypes)}, ${input.maxNodes ?? 200}, ${input.maxEdges ?? 500}, JsonString)`,
      "Graph execution",
    );
    // A page of the reached nodes, sorted by id, with the edges that leave
    // them; nodeCount says how many were reached.
    const offset = input.offset ?? 0;
    const reached = payload.nodes ?? [];
    const paged =
      offset > 0
        ? (edgesFromNodes(
            { ...payload, nodes: reached.slice(offset) },
            reached.slice(offset),
          ) as unknown as GraphPayload)
        : payload;
    const nodes = paged.nodes ?? [];
    const edges = paged.edges ?? [];
    return {
      content: [
        {
          type: "text",
          text:
            nodes.length === 0
              ? "Graph traversal returned no nodes."
              : `Graph traversal returned ${nodes.length} nodes and ${edges.length} edges from ${input.seedIds.join(", ")}.`,
        },
      ],
      structuredContent: withBranchName(
        confirmMetaFreshness(
          { ...paged, nodeCount: reached.length },
          context.workspaceRoot,
        ),
        context,
      ),
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Graph execution failed: ${message}`);
  }
}

export const graphSpec = {
  name: "kb_graph",
  cliName: "graph",
  description:
    "Run bounded graph traversal from one or more seed IDs across curated relationship types and return the nodes and edges reached. Use it to follow links from IDs you already have, such as a requirement to its scenarios and tests or a symbol to the requirements it implements; use kb_query to find entities by filter and kb_search to ask a question. Traversal stops at depth, maxNodes or maxEdges and then sets truncated. No mutation side effects.",
  businessInputSchema: {
    type: "object",
    required: ["seedIds"],
    properties: {
      kb: KB_DEPENDENCY_INPUT_SCHEMA,
      seedIds: {
        type: "array",
        items: { type: "string" },
        description:
          "Entity IDs to start from, for example REQ-... or SCEN-.... Seeds are always returned as nodes.",
      },
      relationships: {
        type: "array",
        items: { type: "string" },
        description:
          "Relationship types to follow, for example specified_by, verified_by or implements. Omit to follow every relationship type.",
        [ADVERTISED_DESCRIPTION]:
          "Relationship types to follow, e.g. specified_by, verified_by or implements. Omit to follow every type.",
      },
      direction: {
        type: "string",
        enum: ["outgoing", "incoming", "both"],
        default: "outgoing",
        description:
          "outgoing follows links from each node, incoming follows links pointing at it, both does either.",
      },
      depth: {
        type: "integer",
        default: 1,
        minimum: 1,
        maximum: 5,
        description: "Number of hops from the seeds.",
      },
      entityTypes: {
        type: "array",
        items: { type: "string" },
        description:
          "Keep only nodes of these types (req, scenario, test, adr, flag, event, symbol, fact) in the result, and the edges between them. Traversal still passes through other types.",
        [ADVERTISED_DESCRIPTION]:
          "Keep only nodes of these types and the edges between them; traversal still passes through other types.",
      },
      maxNodes: {
        type: "integer",
        minimum: 1,
        maximum: 2000,
        default: 200,
        description: "Stop and set truncated once this many nodes are reached.",
      },
      maxEdges: {
        type: "integer",
        minimum: 1,
        maximum: 5000,
        default: 500,
        description: "Stop and set truncated once this many edges are reached.",
      },
      offset: {
        type: "integer",
        minimum: 0,
        default: 0,
        description:
          "Zero-based offset into the reached nodes (sorted by id); each page lists the edges that leave its nodes.",
      },
    },
  },
  requiresProlog: true,
  effects: ["kb-read"],
  kbEffect: "read",
  execute: executeGraph,
} as const satisfies OperationSpec<GraphInput, GraphPayload>;
