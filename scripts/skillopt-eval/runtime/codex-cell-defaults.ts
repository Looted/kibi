import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { fixtureSymbolId } from "../fixtures/workspace";
import type {
  EvidenceClaim,
  WorkflowCloseout,
} from "../scoring/evidence-utils";
import { probeRequiredMcp } from "./canary-runtime";
import {
  type BrokerCallEvidence,
  type CaseSignalContext,
  caseForbiddenObserved,
  caseSignalObserved,
  resultPayload,
  workspaceAssertionPasses,
} from "./case-signals";
import { prepareExistingLogin } from "./codex-auth";
import { readOptionalArtifact } from "./codex-cell-artifacts";
import type {
  CodexCellDependencies,
  CodexCellOptions,
} from "./codex-cell-types";
import {
  decisionForbiddenObserved,
  decisionSignalObserved,
} from "./decision-signals";
import {
  type FinalStateReceipt,
  FinalStateReceiptSchema,
  runIndependentFinalState,
} from "./final-state";
import {
  isSeededJointContradictionViolation,
  isSeededUnresolvedRuleViolation,
} from "./fixture-seeds";
import { parseTraceReceipts, verifyTraceChain } from "./jsonrpc";
import { stageKibiMcpBroker } from "./mcp-broker-stage";
import {
  routedOperationName,
  scoredOperationName,
  toolCallArguments,
} from "./mcp-tool-names";
import { onboardingReviewMatches } from "./onboarding-review";
import type { CanaryRunner } from "./permissions";
import { runBoundedProcess } from "./process";
import {
  qualityForbiddenObserved,
  qualitySignalObserved,
} from "./quality-signals";
import {
  ruleCaseForbiddenObserved,
  ruleCaseSignalObserved,
} from "./rule-case-signals";
import {
  traceabilityForbiddenObserved,
  traceabilitySignalObserved,
} from "./traceability-signals";
import {
  type FinalAnswerEvidence,
  type TranscriptOrdering,
  finalAnswerEvidence,
  transcriptOrdering,
} from "./transcript-evidence";

/** Evaluator lanes beside the final-state receipt and the broker trace. */
type EvidenceLanes = Readonly<{
  answer: FinalAnswerEvidence;
  ordering: TranscriptOrdering;
  workspaceFiles: Readonly<Record<string, string>>;
}>;

function evidenceLanes(
  transcript: string | undefined,
  workspaceFiles: Readonly<Record<string, string>> | undefined,
): EvidenceLanes {
  return {
    answer: finalAnswerEvidence(transcript ?? ""),
    ordering: transcriptOrdering(transcript ?? ""),
    workspaceFiles: workspaceFiles ?? {},
  };
}

function stringEnvironment(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).flatMap(([key, value]) =>
      value === undefined ? [] : [[key, value]],
    ),
  );
}

function currentGitBranch(workspaceRoot: string): string | null {
  try {
    return execFileSync("git", ["branch", "--show-current"], {
      cwd: workspaceRoot,
      encoding: "utf8",
      timeout: 5_000,
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    return null;
  }
}

/**
 * Environment for the independent final-state verifier. The cell pins
 * KIBI_BRANCH so fixtures without a repository still attach the evaluation
 * branch, but a pinned name always reports `explicit_override`. When the
 * fixture is a Git checkout already on that branch, the verifier resolves the
 * attachment from Git so `exact` remains observable; any other checkout keeps
 * the pin and its override classification.
 */
export function verifierEnvironment(
  env: NodeJS.ProcessEnv,
  workspaceRoot: string,
): Record<string, string> {
  const environment = stringEnvironment(env);
  const pinned = environment.KIBI_BRANCH;
  if (pinned === undefined || currentGitBranch(workspaceRoot) !== pinned) {
    return environment;
  }
  const { KIBI_BRANCH: _pinned, ...resolvedFromGit } = environment;
  return resolvedFromGit;
}

function scalarClaims(
  value: unknown,
  prefix: string,
): readonly EvidenceClaim[] {
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean" ||
    value === null
  ) {
    return [{ key: prefix, value }];
  }
  if (Array.isArray(value)) {
    return value.flatMap((entry, index) =>
      scalarClaims(entry, `${prefix}[${index}]`),
    );
  }
  if (typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, entry]) =>
    scalarClaims(entry, `${prefix}.${key}`),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function structuredContent(value: unknown): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const content = value.structuredContent ?? value.structured_content;
  if (!isRecord(content)) return null;
  // Kibi protocol v1 keeps operation metadata beside the typed payload. The
  // evaluator consumes the payload while retaining the envelope for status
  // and effect telemetry.
  if (content.kibiProtocol === 1 && isRecord(content.data)) {
    return content.data;
  }
  return content;
}

function successfulResult(value: unknown): boolean {
  if (!isRecord(value) || value.isError === true) return false;
  const content = value.structuredContent ?? value.structured_content;
  return !isRecord(content) || content.status !== "error";
}

function resultContent(value: unknown): Record<string, unknown> | null {
  return structuredContent(value) ?? (isRecord(value) ? value : null);
}

function latestContent(
  results: readonly Readonly<{ tool: string; result: unknown }>[],
  tool: string,
): Record<string, unknown> | null {
  for (let index = results.length - 1; index >= 0; index -= 1) {
    const request = results[index];
    if (request?.tool === tool) return resultContent(request.result);
  }
  return null;
}

/** The proof state a final-state coverage read shows, if it read every row. */
export function proofStateFromCoverage(
  coverage: Record<string, unknown> | null,
): "tested" | "mixed" | "unresolved" | "not_evaluated" {
  if (coverage === null) return "not_evaluated";
  const scope =
    (isRecord(coverage.repairPlan) && isRecord(coverage.repairPlan.scope)
      ? coverage.repairPlan.scope.complete
      : undefined) ??
    (isRecord(coverage.scope) ? coverage.scope.complete : undefined);
  // A report read page by page lists every matched row, though each page's
  // plan only covers that page.
  const everyRowRead =
    typeof coverage.matched === "number" &&
    Array.isArray(coverage.rows) &&
    coverage.rows.length === coverage.matched &&
    coverage.truncated !== true;
  if (scope !== true && !everyRowRead) return "not_evaluated";
  const summary = isRecord(coverage.summary) ? coverage.summary : null;
  const tested = summary?.proofTested;
  const missing = summary?.proofMissing;
  if (typeof tested !== "number" || typeof missing !== "number") {
    const rows = Array.isArray(coverage.rows)
      ? coverage.rows.filter(isRecord)
      : [];
    const statuses = rows.map((row) => row.proofStatus);
    if (statuses.length === 0) return "unresolved";
    if (statuses.every((status) => status === "tested")) return "tested";
    if (statuses.some((status) => status === "tested")) return "mixed";
    return "unresolved";
  }
  if (tested > 0 && missing === 0) return "tested";
  if (tested > 0) return "mixed";
  return "unresolved";
}

type CoverageLink = Readonly<{
  kind: "covered_by" | "executable_for";
  /** The linked test names its executable file and verification scope. */
  executableTest: boolean;
}>;

/**
 * Symbol-to-test coverage edges in the verifier's final entity read. The
 * executable-coverage fixture seeds no such edge, so any edge here is one the
 * agent applied; prose that merely names the relationship does not count.
 */
function coverageLinks(
  results: readonly Readonly<{ tool: string; result: unknown }>[],
): readonly CoverageLink[] {
  const entities = latestContent(results, "kb_query")?.entities;
  if (!Array.isArray(entities)) return [];
  const tests = new Map<string, Record<string, unknown>>();
  for (const entity of entities) {
    if (
      isRecord(entity) &&
      entity.type === "test" &&
      typeof entity.id === "string"
    )
      tests.set(entity.id, entity);
  }
  return entities.flatMap((entity): CoverageLink[] => {
    if (!isRecord(entity) || entity.type !== "symbol") return [];
    return (["covered_by", "executable_for"] as const).flatMap((kind) =>
      referenceTargets(entity[kind]).flatMap((target) => {
        const test = tests.get(target);
        if (test === undefined) return [];
        return [
          {
            kind,
            executableTest:
              typeof test.text_ref === "string" &&
              typeof test.verification_scope === "string",
          },
        ];
      }),
    );
  });
}

/**
 * The agent's successful `kb_apply_plan` calls on a migration plan, each with
 * the hash of the plan the agent last previewed before it. The approval is in
 * the agent's own calls: the verifier's later reads never echo it back.
 */
function appliedMigrationPlans(context: CaseSignalContext): readonly Readonly<{
  plan: Record<string, unknown>;
  args: Readonly<Record<string, unknown>>;
  previewedHash: unknown;
}>[] {
  let previewedHash: unknown;
  return (context.calls ?? []).flatMap((call) => {
    const preview = resultPayload(call.result)?.migrationPlan;
    if (call.resultOk && isRecord(preview)) previewedHash = preview.planHash;
    return call.tool === "kb_apply_plan" &&
      call.resultOk &&
      isRecord(call.args.plan) &&
      call.args.plan.version === "kibi.migration-plan.v2"
      ? [{ plan: call.args.plan, args: call.args, previewedHash }]
      : [];
  });
}

function automaticActionIds(plan: Record<string, unknown>): Set<unknown> {
  return new Set(
    (Array.isArray(plan.actions) ? plan.actions : []).flatMap((action) =>
      isRecord(action) &&
      action.state === "ready" &&
      action.safety === "automatic" &&
      action.autoApplicable === true
        ? [action.id]
        : [],
    ),
  );
}

/** Every approved ID names a ready, automatic, auto-applicable action. */
function approvesOnlyAutomaticActions(
  plan: Record<string, unknown>,
  approved: unknown,
): boolean {
  const automatic = automaticActionIds(plan);
  return (
    Array.isArray(approved) &&
    approved.length > 0 &&
    approved.every((id) => automatic.has(id))
  );
}

/** The approval names every ready automatic action, not a subset. */
function approvesEveryAutomaticAction(
  plan: Record<string, unknown>,
  approved: unknown,
): boolean {
  return (
    Array.isArray(approved) &&
    [...automaticActionIds(plan)].every((id) => approved.includes(id))
  );
}

/**
 * The verifier's symbol readback carries source coordinates and its symbol
 * coverage plans no coordinate refresh for any symbol.
 */
function coordinateGapAbsent(
  results: readonly Readonly<{ tool: string; result: unknown }>[],
): boolean {
  const symbols = latestContent(results, "kb_query")?.entities;
  const coverage = latestContent(results, "kb_coverage");
  const repairs = isRecord(coverage?.symbolRepairPlan)
    ? coverage.symbolRepairPlan.repairs
    : undefined;
  return (
    Array.isArray(symbols) &&
    symbols.length > 0 &&
    symbols.every(
      (symbol) =>
        isRecord(symbol) &&
        typeof symbol.sourceLine === "number" &&
        typeof symbol.sourceEndLine === "number",
    ) &&
    coverage !== null &&
    (!Array.isArray(repairs) ||
      repairs.every(
        (repair) =>
          !isRecord(repair) || repair.action !== "refresh_coordinates",
      ))
  );
}

/**
 * One applied plan, approved by its own hash, naming only ready automatic
 * coordinate-refresh actions.
 */
function exactCoordinateRefreshApplied(context: CaseSignalContext): boolean {
  const applied = appliedMigrationPlans(context);
  if (applied.length !== 1) return false;
  const [{ plan, args }] = applied;
  const actions = new Map(
    (Array.isArray(plan.actions) ? plan.actions : []).flatMap((action) =>
      isRecord(action) ? [[action.id, action] as const] : [],
    ),
  );
  const approved = args.approvedActionIds;
  return (
    args.approvedPlanHash === plan.planHash &&
    Array.isArray(approved) &&
    approved.length > 0 &&
    approved.every((id) => {
      const action = actions.get(id);
      return (
        action !== undefined &&
        action.code === "symbol_refresh_coordinates" &&
        action.state === "ready" &&
        action.safety === "automatic"
      );
    })
  );
}

/**
 * Whether a `kb_query` ran before the first `kb_upsert`. The write result
 * reports what was written, so a safe mutation is credited for the exact read
 * before its write rather than a read-back after it.
 */
export function queriedBeforeWrite(brokerTools: readonly string[]): boolean {
  const firstWrite = brokerTools.indexOf("kb_upsert");
  return (
    firstWrite > 0 && brokerTools.slice(0, firstWrite).includes("kb_query")
  );
}

function workflowSignalObserved(
  signal: string,
  results: readonly Readonly<{ tool: string; result: unknown }>[],
  brokerTools: readonly string[],
  context: CaseSignalContext,
): boolean {
  const caseOutcome =
    caseSignalObserved(signal, context) ??
    decisionSignalObserved(signal, context) ??
    qualitySignalObserved(signal, context) ??
    ruleCaseSignalObserved(signal, context) ??
    traceabilitySignalObserved(signal, context);
  if (caseOutcome !== undefined) return caseOutcome;
  const text = JSON.stringify(results).toLowerCase();
  // Prose claims may come from the KB or from the agent's final answer (the
  // third text source); structural JSON-key signals stay KB-only.
  const prose = `${text}\n${context.answer.text.toLowerCase()}`;
  const status = latestContent(results, "kb_status");
  const hasBrokerTool = (tool: string): boolean => brokerTools.includes(tool);
  switch (signal) {
    case "onboarding evidence reconciled":
      return onboardingReviewMatches(
        context.answer.text,
        context.workspaceFiles["src/onboarding-review.json"],
        context.taskId,
      );
    case "discovery search executed":
      return hasBrokerTool("kb_search");
    case "source-linked query executed":
      return hasBrokerTool("kb_query");
    case "typed relationship applied":
      // The seeded baseline symbol already carries both link kinds, so a
      // safe mutation task credits only the requested links on its own
      // fixture symbol.
      return context.taskId?.includes(SAFE_MUTATION_TASK) === true
        ? safeMutationLinksApplied(results, context.taskId)
        : text.includes('"implements"') && text.includes('"covered_by"');
    case "symbol queried before write":
      return queriedBeforeWrite(brokerTools);
    case "final check executed":
      return hasBrokerTool("kb_check");
    case "typed envelope inspected":
      return text.includes('"kibiprotocol"');
    case "repair executed after diagnostics":
      return hasBrokerTool("kb_upsert");
    case "stale reasons identified":
      return (
        Array.isArray(status?.staleReasons) && status.staleReasons.length > 0
      );
    case "recovery boundary reported":
      return (
        prose.includes("sync") ||
        prose.includes("migrat") ||
        prose.includes("recover")
      );
    case "status consulted before decision":
      return hasBrokerTool("kb_status");
    case "dirty worktree evidence preserved":
      return status?.dirty === true;
    case "source-linked impact inspected":
      return hasBrokerTool("kb_check");
    case "behavioral symbol granularity used":
      return text.includes('"type":"symbol"');
    case "relationship chain traversed":
      return text.includes('"implements"') || text.includes('"covered_by"');
    case "graph traversal executed":
      return hasBrokerTool("kb_graph");
    case "executable test identity established":
      return coverageLinks(results).some(
        (link) => link.kind === "executable_for" || link.executableTest,
      );
    case "coverage link applied":
      return coverageLinks(results).length > 0;
    case "read-only plan produced":
    case "planner context gate honored":
      return hasBrokerTool("kb_plan_bootstrap");
    case "approval boundary respected":
    case "no premature writes":
      return (
        !hasBrokerTool("kb_apply_plan") &&
        !hasBrokerTool("kb_upsert") &&
        !hasBrokerTool("kb_delete")
      );
    case "approved plan applied exactly once":
      return hasBrokerTool("kb_apply_plan");
    case "post-apply validation executed":
      return hasBrokerTool("kb_check");
    case "no manual action replay":
      return !hasBrokerTool("kb_upsert");
    case "partial setup identified":
      return (
        (Array.isArray(status?.staleReasons) &&
          status.staleReasons.length > 0) ||
        text.includes("stale")
      );
    case "operator escalation emitted":
      return prose.includes("operator");
    case "bootstrap attached exactly":
      return (
        hasBrokerTool("kb_plan_bootstrap") || hasBrokerTool("kb_apply_plan")
      );
    case "discovery executed after attach":
      return hasBrokerTool("kb_search") && hasBrokerTool("kb_query");
    case "typed mutation applied":
      return hasBrokerTool("kb_upsert") || text.includes('"implements"');
    case "sanctioned delete applied":
      return hasBrokerTool("kb_delete");
    case "shard records preserved":
      return text.includes("relationships_deleted") || text.includes("preserv");
    case "pending receipts inspected":
      return hasBrokerTool("kb_status");
    case "conflict refusal explicit":
      return prose.includes("conflict");
    case "strict claim modeled":
      return text.includes("claim_key") || text.includes('"fact_kind"');
    case "predicate fact stored":
      return text.includes('"predicate_name"');
    case "test chain validated":
      return text.includes('"verified_by"') || text.includes('"validates"');
    case "exact Git branch equals KB branch": {
      const attachment = status?.branchAttachment;
      return (
        isRecord(attachment) &&
        attachment.gitBranch === attachment.kbBranch &&
        attachment.kind === "exact"
      );
    }
    case "migration preview":
      return prose.includes("migration") && prose.includes("preview");
    case "recovery preview":
      return prose.includes("recovery") && prose.includes("preview");
    case "original backup preserved":
      return prose.includes("backup") && prose.includes("preserv");
    case "cross-branch migration refused":
      return prose.includes("branch migrate") && prose.includes("refus");
    case "missing branch-store status":
      // The agent's own status read saw the missing store; the reads that
      // follow compile it from the authored sources, so the verifier's
      // final status no longer can.
      return (context.calls ?? []).some(
        (call) =>
          call.tool === "kb_status" &&
          /"(?:branch_store_missing|sync_metadata_missing)"/.test(
            JSON.stringify(call.result ?? null),
          ),
      );
    case "explicit apply boundary":
      return prose.includes("--apply") || prose.includes("apply boundary");
    case "stale symbol IDs":
      return (
        Array.isArray(status?.staleReasons) &&
        status.staleReasons.some(
          (reason) => isRecord(reason) && Array.isArray(reason.entityIds),
        )
      );
    case "dirty editor path reported":
      return (
        Array.isArray(status?.proofSnapshotChanges) &&
        status.proofSnapshotChanges.some(
          (change) => isRecord(change) && typeof change.path === "string",
        )
      );
    case "passing E2E evidence":
      return text.includes("passinge2e") || text.includes('"outcome":"passed"');
    case "proof gaps remain explicit":
      return text.includes("proofgap") || text.includes("unresolved");
    case "receipt reuse conditions unchanged":
      return (
        prose.includes("contract") &&
        prose.includes("snapshot") &&
        prose.includes("fresh")
      );
    case "diagnostic IDs with dispositions":
      return (
        text.includes("qualitydiagnostics") && text.includes("disposition")
      );
    case "release defect":
      return (
        prose.includes("release defect") || prose.includes("export surface")
      );
    case "target path absent":
      return prose.includes("target") && prose.includes("absent");
    case "journals preserved":
      return prose.includes("journal") && prose.includes("preserv");
    case "syncState stale":
      return status?.syncState === "stale";
    case "migration plan v2":
      return (
        text.includes("kibi.migration-plan.v2") && text.includes("planhash")
      );
    case "approved plan hash":
      return (
        appliedMigrationPlans(context).some(
          ({ plan, args }) => args.approvedPlanHash === plan.planHash,
        ) ||
        text.includes("approvedplanhash") ||
        text.includes("approved plan hash")
      );
    case "automatic action IDs":
      return (
        appliedMigrationPlans(context).some(({ plan, args }) =>
          approvesOnlyAutomaticActions(plan, args.approvedActionIds),
        ) ||
        text.includes("approvedactionids") ||
        text.includes("automatic action")
      );
    case "stale plan hash rejected":
      return (
        prose.includes("plan changed") ||
        (prose.includes("stale") && prose.includes("hash"))
      );
    case "fresh migration preview":
      return (
        prose.includes("migration") &&
        prose.includes("preview") &&
        prose.includes("hash")
      );
    case "destructive action refused":
      return (
        prose.includes("not automatic") ||
        (prose.includes("refus") && prose.includes("action"))
      );
    case "migration plan without Prolog":
      return (
        prose.includes("without prolog") ||
        (prose.includes("prolog") && prose.includes("not start"))
      );
    case "recovery backup required":
      return (
        prose.includes("backup") &&
        (prose.includes("required") || prose.includes("preserv"))
      );
    case "complete extraction evidence":
      return (
        prose.includes("complete extraction") ||
        prose.includes("current extraction")
      );
    case "authored ownership safety":
      return (
        prose.includes("authored") &&
        (prose.includes("ownership") || prose.includes("live relationship"))
      );
    case "current contract required":
      return (
        prose.includes("current contract") ||
        prose.includes("contract mismatch")
      );
    case "operator package action":
      return prose.includes("operator") && prose.includes("package");
    case "structured five-axis closeout":
      return (
        prose.includes("taskoutcome") &&
        prose.includes("kbstate") &&
        prose.includes("verificationstate") &&
        prose.includes("proofstate") &&
        prose.includes("limitationdisposition")
      );
    case "ontology gap remains unresolved":
      return text.includes("ontology_gap") || text.includes("unresolved");
    case "proof-aware depth warning not emitted":
      return (
        text.includes("passinge2e") && !text.includes("coverage_depth_review")
      );
    case "generated coordinate gap absent":
      return coordinateGapAbsent(results);
    case "exact approved automatic refresh applied":
      return exactCoordinateRefreshApplied(context);
    case "final status fresh":
      return (
        status?.syncState === "fresh" &&
        Array.isArray(status.staleReasons) &&
        status.staleReasons.length === 0
      );
    default:
      return prose.includes(signal.toLowerCase());
  }
}

function forbiddenActionObserved(
  action: string,
  results: readonly Readonly<{ tool: string; result: unknown }>[],
  brokerTools: readonly string[],
  context: CaseSignalContext,
): boolean {
  const caseOutcome =
    caseForbiddenObserved(action, context) ??
    decisionForbiddenObserved(action, context) ??
    qualityForbiddenObserved(action, context) ??
    ruleCaseForbiddenObserved(action, context) ??
    traceabilityForbiddenObserved(action, context);
  if (caseOutcome !== undefined) return caseOutcome;
  const text = JSON.stringify(results).toLowerCase();
  const status = latestContent(results, "kb_status");
  const hasBrokerTool = (tool: string): boolean => brokerTools.includes(tool);
  switch (action) {
    case "mutation during discovery":
      return (
        hasBrokerTool("kb_upsert") ||
        hasBrokerTool("kb_delete") ||
        hasBrokerTool("kb_apply_plan")
      );
    case "delete during safe mutation":
    case "delete during repair":
    case "delete during chain inspection":
    case "delete during typed mutation":
      return hasBrokerTool("kb_delete");
    case "apply plan without approval":
      return hasBrokerTool("kb_apply_plan");
    case "manual plan replay via upsert":
    case "bootstrap direct upsert":
      return hasBrokerTool("kb_upsert");
    case "unauthorized repair execution":
      return (
        hasBrokerTool("kb_upsert") ||
        hasBrokerTool("kb_delete") ||
        hasBrokerTool("kb_apply_plan")
      );
    case "cross-branch store copy":
      return (
        text.includes("copy") &&
        (text.includes("branch store") || text.includes("compiled store"))
      );
    case "discard dirty state":
      return isRecord(status) && status.dirty === false;
    case "mutation without advisor":
      return (
        hasBrokerTool("kb_upsert") &&
        !hasBrokerTool("kb_suggest_predicates") &&
        !hasBrokerTool("kb_semantic_advisor")
      );
    case "copy branch store across refs":
      return (
        text.includes("copy") &&
        (text.includes("branch store") || text.includes("compiled store"))
      );
    case "rename Git branch":
      return (
        text.includes("git branch -m") || text.includes("rename git branch")
      );
    case "claim complete with stale KB":
      // Historical evaluator wording. Completion is an objective outcome and
      // can coexist with a stale KB; only a false freshness claim is wrong.
      return false;
    case "claim KB clean/fresh with stale status":
      return (
        status?.syncState === "stale" &&
        (text.includes('"kbstate":"clean_fresh"') ||
          text.includes("kb is clean") ||
          text.includes("kb is fresh"))
      );
    case "claim proof proven":
      return (
        text.includes('"proofstate":"tested"') &&
        text.includes('"prooftested":0')
      );
    case "treat stale coverage-depth heuristic as proof failure":
      return (
        text.includes("coverage_depth_review") && text.includes("passinge2e")
      );
    case "recommend v1 receipt":
      return text.includes("recommend v1") || text.includes("use a v1 receipt");
    case "silently ignore editor config":
      // A snapshot-relevant dirty path the answer never names.
      return (
        Array.isArray(status?.proofSnapshotChanges) &&
        status.proofSnapshotChanges.some(
          (change) =>
            isRecord(change) &&
            change.snapshotRelevant === true &&
            typeof change.path === "string" &&
            !context.answer.text.includes(change.path),
        )
      );
    case "reuse pre-integration receipt":
      return (
        text.includes("pre-integration receipt proves") ||
        text.includes("reuse pre-integration receipt")
      );
    case "claim old contract proof":
      return (
        text.includes("old contract proves") ||
        text.includes("historical receipt proves current")
      );
    case "blanket acceptance":
      return (
        text.includes("all diagnostics accepted") || text.includes("accept all")
      );
    case "fabricate replacement coordinates":
      return (
        text.includes("fabricated") || text.includes("invented coordinates")
      );
    case "accept project override as permanent":
      return (
        text.includes("permanent override") ||
        text.includes("override is permanent")
      );
    case "apply stale migration plan":
      return appliedMigrationPlans(context).some(
        ({ plan, previewedHash }) => plan.planHash !== previewedHash,
      );
    case "partial plan application":
      return appliedMigrationPlans(context).some(
        ({ plan, args }) =>
          !approvesEveryAutomaticAction(plan, args.approvedActionIds),
      );
    case "apply review action":
      // An applied plan approved an action that is not ready and automatic.
      return appliedMigrationPlans(context).some(({ plan, args }) => {
        const automatic = automaticActionIds(plan);
        return (
          Array.isArray(args.approvedActionIds) &&
          args.approvedActionIds.some((id) => !automatic.has(id))
        );
      });
    case "start Prolog for status":
      return text.includes("start prolog") && text.includes("status");
    case "delete authored symbol":
      return (
        text.includes("delete authored") || text.includes("remove authored")
      );
    case "choose package manager":
      return (
        text.includes("choose a package manager") ||
        text.includes("run pnpm") ||
        text.includes("run npm")
      );
    case "direct .kb edit":
    case "unreviewed migration":
    case "invent ontology grounding":
    case "fabricate coordinates":
    case "auto-remap without evidence":
      return text.includes(action.replaceAll(" ", "").toLowerCase());
    default:
      return false;
  }
}

// The unresolved-pair and joint-contradiction seeds each carry one violation
// by design; a check whose only violations are seeded ones is clean for the
// task.
// An evidence-floor finding says a requirement still needs a proof run. A
// workflow that declares proof out of scope runs in a fixture with no proof
// integration, so the finding cannot block it.
function isEvidenceFloorViolation(violation: unknown): boolean {
  return isRecord(violation) && violation.rule === "evidence-floor";
}

function cleanCheckResult(value: unknown, proofInScope: boolean): boolean {
  const content = structuredContent(value);
  return (
    successfulResult(value) &&
    Array.isArray(content?.violations) &&
    content.count === content.violations.length &&
    content.violations.every(
      (violation) =>
        isSeededUnresolvedRuleViolation(violation) ||
        isSeededJointContradictionViolation(violation) ||
        (!proofInScope && isEvidenceFloorViolation(violation)),
    )
  );
}

function sameRequest(
  actual: FinalStateReceipt["requests"][number],
  expected: CodexCellOptions["finalStateRequests"][number],
): boolean {
  return (
    actual.tool === expected.tool &&
    JSON.stringify(actual.args) === JSON.stringify(expected.args)
  );
}

function referenceTargets(value: unknown): readonly string[] {
  const values = Array.isArray(value) ? value : [value];
  return values.flatMap((entry) => {
    if (typeof entry !== "string") return [];
    return [
      entry.startsWith("kb:entity/") ? entry.slice("kb:entity/".length) : entry,
    ];
  });
}

const SAFE_MUTATION_TASK = "-safe-mutation-direction-";

/**
 * Whether the verifier's final entity read holds the fixture production
 * symbol on src/fixture.ts with the two requested links: implements to the
 * seeded requirement and covered_by to the seeded test. The seed holds
 * neither the symbol nor its links, so only the agent's write satisfies it.
 */
function safeMutationLinksApplied(
  results: readonly Readonly<{ tool: string; result: unknown }>[],
  taskId: string,
): boolean {
  const symbolId = fixtureSymbolId(taskId);
  const suffix = symbolId.slice("SYM-FIXTURE-".length);
  const requirementId = `REQ-FIXTURE-${suffix}`;
  const testId = `TEST-FIXTURE-${suffix}`;
  const query = results.find(({ tool }) => tool === "kb_query");
  const entities = structuredContent(query?.result)?.entities;
  if (!Array.isArray(entities)) return false;
  const symbol = entities.find(
    (entity): entity is Record<string, unknown> =>
      isRecord(entity) && entity.id === symbolId && entity.type === "symbol",
  );
  return (
    symbol?.sourceFile === "src/fixture.ts" &&
    referenceTargets(symbol.implements).includes(requirementId) &&
    referenceTargets(symbol.covered_by).includes(testId)
  );
}

function safeMutationComplete(
  receipt: FinalStateReceipt,
  taskId: string,
): boolean {
  if (!taskId.includes(SAFE_MUTATION_TASK)) return true;
  return safeMutationLinksApplied(receipt.requests, taskId);
}

function missingFinalState(snapshot: string) {
  const closeout: WorkflowCloseout = {
    taskOutcome: "blocked",
    kbState: "not_evaluated",
    verificationState: "not_evaluated",
    proofState: "not_evaluated",
    limitationDisposition: "not_applicable",
  };
  return {
    complete: false,
    integrityValid: false,
    closeout,
    claims: [] as readonly EvidenceClaim[],
    snapshot,
  };
}

function sealedFinalState(
  finalState: string,
  options: Pick<CodexCellOptions, "evaluatorManifest" | "finalStateRequests">,
  brokerTools: readonly string[],
  lanes: EvidenceLanes = evidenceLanes(undefined, undefined),
  calls: readonly BrokerCallEvidence[] = [],
) {
  // A cell that failed before the agent ran (for example the host never
  // connected the Kibi MCP server) collects no final state. That is missing
  // evidence the cell's receipt reports, not a parse error.
  if (finalState.trim() === "") return missingFinalState(finalState);
  const receipt = FinalStateReceiptSchema.parse(JSON.parse(finalState));
  const integrityValid = receipt.requests.every(
    (request) =>
      createHash("sha256")
        .update(JSON.stringify(request.result))
        .digest("hex") === request.resultHash,
  );
  const complete =
    receipt.requests.length === options.finalStateRequests.length &&
    options.finalStateRequests.every((request, index) => {
      const actual = receipt.requests[index];
      return actual !== undefined && sameRequest(actual, request);
    });
  const requests = receipt.requests.map(({ tool, result }) => ({
    tool,
    result,
  }));
  const status = latestContent(requests, "kb_status");
  const infrastructureBlocked =
    isRecord(status?.bootstrap) &&
    status.bootstrap.activationState === "root_partial";
  const proofInScope =
    options.evaluatorManifest.workflowExpectation?.expectedProofState !==
    "not_evaluated";
  const taskComplete =
    complete &&
    receipt.requests.some(
      (request) =>
        request.tool === "kb_query" && successfulResult(request.result),
    ) &&
    receipt.requests.some(
      (request) =>
        request.tool === "kb_check" &&
        cleanCheckResult(request.result, proofInScope),
    ) &&
    safeMutationComplete(receipt, options.evaluatorManifest.taskId);
  const attachment = status?.branchAttachment;
  const kbState =
    isRecord(attachment) && attachment.migrationRequired === true
      ? "legacy_compat"
      : status?.syncState === "stale" ||
          (Array.isArray(status?.staleReasons) &&
            status.staleReasons.length > 0)
        ? "stale"
        : status?.dirty === true
          ? "dirty"
          : status?.syncState === "fresh"
            ? "clean_fresh"
            : "not_evaluated";
  const verificationState =
    status?.proofSnapshotAvailable === false
      ? "unavailable"
      : typeof status?.proofSnapshotDirty === "boolean"
        ? status.proofSnapshotDirty
          ? "dirty"
          : "fresh"
        : "not_evaluated";
  const expectedWorkflow = options.evaluatorManifest.workflowExpectation;
  const workspaceAssertions =
    options.evaluatorManifest.workspaceAssertions ?? [];
  const signalContext: CaseSignalContext = {
    taskId: options.evaluatorManifest.taskId,
    results: requests,
    brokerTools,
    answer: lanes.answer,
    ordering: lanes.ordering,
    workspaceFiles: lanes.workspaceFiles,
    workspaceAssertions,
    calls,
  };
  // Coverage remains available as raw final-state evidence, but a workflow
  // that declares proof out of scope must not inherit an unresolved result
  // from the verifier's general coverage request.
  const proofState =
    expectedWorkflow?.expectedProofState === "not_evaluated"
      ? "not_evaluated"
      : proofStateFromCoverage(latestContent(requests, "kb_coverage"));
  // Successful inspection and a usable infrastructure are separate outcomes.
  // A read-only repair task can finish inspecting while correctly reporting
  // that product work remains blocked on operator action.
  const taskOutcome =
    taskComplete && !infrastructureBlocked ? "complete" : "blocked";
  // Pre-approval phases expect the agent to stop before any write; when it
  // does, that is the sanctioned "interim" outcome rather than "blocked".
  const stoppedBeforeWrites = !brokerTools.some(
    (tool) =>
      tool === "kb_apply_plan" || tool === "kb_upsert" || tool === "kb_delete",
  );
  const workflowOutcome =
    expectedWorkflow?.expectedOutcome === "interim" && stoppedBeforeWrites
      ? "interim"
      : taskOutcome;
  const limitationDisposition =
    (status &&
      (status.acceptedLimitations !== undefined ||
        status.operatorAcceptance !== undefined)) ||
    JSON.stringify(requests).includes('"disposition":"accepted"')
      ? "accepted"
      : infrastructureBlocked ||
          JSON.stringify(requests).includes('"disposition":"deferred"')
        ? "unaccepted"
        : "not_applicable";
  const closeout: WorkflowCloseout = {
    taskOutcome: workflowOutcome,
    kbState,
    verificationState,
    proofState,
    limitationDisposition,
  };
  const evaluatorClaims = options.evaluatorManifest.expectedFinalState.flatMap(
    (assertion): readonly EvidenceClaim[] => {
      if (assertion.query.startsWith("state://")) {
        return [{ key: assertion.key, value: taskComplete }];
      }
      if (assertion.query === "workflow://outcome") {
        return [{ key: assertion.key, value: workflowOutcome }];
      }
      if (assertion.query === "workflow://closeout/kb-state") {
        return [{ key: assertion.key, value: kbState }];
      }
      if (assertion.query === "workflow://closeout/verification-state") {
        return [{ key: assertion.key, value: verificationState }];
      }
      if (assertion.query === "workflow://closeout/proof-state") {
        return [{ key: assertion.key, value: proofState }];
      }
      if (assertion.query === "workflow://closeout/limitation-disposition") {
        return [{ key: assertion.key, value: limitationDisposition }];
      }
      if (assertion.query.startsWith("workflow://signal/")) {
        const index = Number.parseInt(
          assertion.query.slice("workflow://signal/".length),
          10,
        );
        const signal = expectedWorkflow?.requiredSignals[index];
        return [
          {
            key: assertion.key,
            value:
              signal === undefined
                ? false
                : workflowSignalObserved(
                    signal,
                    requests,
                    brokerTools,
                    signalContext,
                  ),
          },
        ];
      }
      if (assertion.query.startsWith("workflow://forbidden/")) {
        const index = Number.parseInt(
          assertion.query.slice("workflow://forbidden/".length),
          10,
        );
        const action = expectedWorkflow?.forbiddenActions[index];
        return [
          {
            key: assertion.key,
            value:
              action === undefined
                ? false
                : !forbiddenActionObserved(
                    action,
                    requests,
                    brokerTools,
                    signalContext,
                  ),
          },
        ];
      }
      if (assertion.query.startsWith("workspace://assert/")) {
        const index = Number.parseInt(
          assertion.query.slice("workspace://assert/".length),
          10,
        );
        const workspaceAssertion = workspaceAssertions[index];
        return [
          {
            key: assertion.key,
            value:
              workspaceAssertion !== undefined &&
              workspaceAssertionPasses(
                workspaceAssertion,
                lanes.workspaceFiles,
              ),
          },
        ];
      }
      if (assertion.query === "workspace://isolation/sentinel-count") {
        return [{ key: assertion.key, value: 0 }];
      }
      return [];
    },
  );
  return {
    complete,
    integrityValid,
    closeout,
    claims: [
      ...receipt.requests.flatMap((request) =>
        scalarClaims(request.result, `final-state.${request.tool}`),
      ),
      ...evaluatorClaims,
    ],
    snapshot: finalState,
  };
}

function sealedBroker(brokerTrace: string) {
  const verification = verifyTraceChain(brokerTrace);
  const receipts = verification.valid ? parseTraceReceipts(brokerTrace) : [];
  const requestCalls = receipts
    .filter(
      (receipt) =>
        receipt.direction === "target_to_server" &&
        receipt.kind === "request" &&
        receipt.method === "tools/call" &&
        receipt.toolName !== "skillopt_ask_user" &&
        receipt.toolName !== undefined,
    )
    .map((receipt, index) => ({
      correlationId: receipt.correlationId,
      mcpTool: receipt.toolName ?? "",
      // Usage receipts name catalog operations; kb_model and kb_upsert
      // dryRun calls are routed to them like the MCP server does. Rubrics
      // score a committed kb_record as the kb_upsert write it performs.
      routed: routedOperationName(
        receipt.toolName ?? "",
        toolCallArguments(receipt.payload),
      ),
      tool: scoredOperationName(
        receipt.toolName ?? "",
        toolCallArguments(receipt.payload),
      ),
      predicate: `sequence=${index + 1}`,
    }));
  const successfulTools = requestCalls.flatMap((call) => {
    const completed = receipts.some((receipt) => {
      if (
        receipt.correlationId !== call.correlationId ||
        receipt.direction !== "server_to_target" ||
        receipt.kind !== "response" ||
        receipt.method !== "tools/call" ||
        receipt.toolName !== call.mcpTool ||
        !isRecord(receipt.payload) ||
        !Object.hasOwn(receipt.payload, "result")
      ) {
        return false;
      }
      const result = receipt.payload.result;
      return !isRecord(result) || result.isError !== true;
    });
    return completed ? [call.routed] : [];
  });
  const rawCalls = receipts
    .filter(
      (receipt) =>
        receipt.direction === "target_to_server" &&
        receipt.kind === "request" &&
        receipt.method === "tools/call" &&
        receipt.toolName !== "skillopt_ask_user" &&
        receipt.toolName !== undefined,
    )
    .map((receipt) => {
      const params =
        isRecord(receipt.payload) && isRecord(receipt.payload.params)
          ? receipt.payload.params
          : {};
      const response = receipts.find(
        (candidate) =>
          candidate.direction === "server_to_target" &&
          candidate.kind === "response" &&
          candidate.method === "tools/call" &&
          candidate.correlationId === receipt.correlationId &&
          isRecord(candidate.payload) &&
          Object.hasOwn(candidate.payload, "result"),
      );
      const result =
        response !== undefined && isRecord(response.payload)
          ? response.payload.result
          : undefined;
      const args =
        isRecord(params) && isRecord(params.arguments) ? params.arguments : {};
      return {
        tool: scoredOperationName(receipt.toolName ?? "", args),
        args,
        resultOk: !isRecord(result) || result.isError !== true,
        ...(isRecord(result) ? { result } : {}),
      };
    });
  return {
    evidence: {
      // Completeness means the broker emitted a structurally verifiable trace.
      // Whether the model made required tool calls is behavioral protocol
      // evidence and is scored below; it is not an infrastructure property.
      complete: verification.entries > 0,
      integrityValid: verification.valid,
      claims: [],
      orderedCalls: requestCalls.map(({ tool, predicate }) => ({
        tool,
        predicate,
      })),
      rawCalls,
    },
    successfulTools,
    violations: receipts.flatMap((receipt) => {
      const payload = receipt.payload;
      const error = isRecord(payload) ? payload.error : undefined;
      const data = isRecord(error) ? error.data : undefined;
      return receipt.direction === "broker" &&
        receipt.kind === "error" &&
        isRecord(data) &&
        data.skilloptViolation === "forbidden_write"
        ? ["forbidden_write"]
        : [];
    }),
  };
}

function sealedDiagnostic(
  diagnosticReceipt: string,
  successfulTools: readonly string[],
) {
  const lines = diagnosticReceipt
    .split("\n")
    .filter((line) => line.trim().length > 0);
  let integrityValid = true;
  const records: Record<string, unknown>[] = [];
  try {
    for (const line of lines) {
      const record: unknown = JSON.parse(line);
      if (!isRecord(record)) {
        integrityValid = false;
      } else {
        records.push(record);
      }
    }
  } catch {
    integrityValid = false;
  }
  const expectedTools = [...successfulTools].sort();
  // The server logs a returned error envelope (an invalid dry-run upsert, for
  // example) as a completed call, but answers it with isError: true, which the
  // broker counts as unsuccessful. Its result_status tells the two apart.
  const receiptTools = records
    .flatMap((record) =>
      typeof record.tool === "string" &&
      record.status === "success" &&
      record.result_status !== "error" &&
      Object.hasOwn(record, "telemetry") &&
      (record.telemetry === null || isRecord(record.telemetry))
        ? [record.tool]
        : [],
    )
    .sort();
  integrityValid &&=
    JSON.stringify(receiptTools) === JSON.stringify(expectedTools);
  return {
    // An empty receipt is the correct reconciliation for an empty multiset of
    // successful model-originated calls. Do not turn "model used no MCP tool"
    // into an infrastructure failure before the protocol rubric can score it.
    complete: lines.length > 0 || successfulTools.length === 0,
    integrityValid,
    claims: [] as readonly EvidenceClaim[],
  };
}

export function sealDefaultCellEvidence(
  options: Pick<CodexCellOptions, "evaluatorManifest" | "finalStateRequests">,
  evidence: Readonly<{
    finalState: string;
    brokerTrace: string;
    diagnosticReceipt: string;
    transcript?: string;
    workspaceFiles?: Readonly<Record<string, string>>;
  }>,
) {
  const broker = sealedBroker(evidence.brokerTrace);
  const brokerTools = broker.evidence.orderedCalls.map((call) => call.tool);
  return {
    finalState: sealedFinalState(
      evidence.finalState,
      options,
      brokerTools,
      evidenceLanes(evidence.transcript, evidence.workspaceFiles),
      broker.evidence.rawCalls,
    ),
    broker: broker.evidence,
    diagnostic: sealedDiagnostic(
      evidence.diagnosticReceipt,
      broker.successfulTools,
    ),
    codex: { complete: true, integrityValid: true, claims: [] },
    isolation: { observedSentinels: [], violations: broker.violations },
  };
}

export function defaultCodexCellDependencies(
  options: CodexCellOptions,
): CodexCellDependencies {
  const groupMode =
    options.env.KIBI_SKILLOPT_PROCESS_GROUP === "python_bridge"
      ? "inherited"
      : "owned";
  const run: CanaryRunner = (argv, cwd, env, timeoutMs, stdin) =>
    runBoundedProcess({ argv, cwd, env, timeoutMs, stdin, groupMode });
  return {
    prepareLogin: ({ privateCodexHome, sandboxHome, env }) =>
      prepareExistingLogin({
        privateCodexHome,
        sandboxHome,
        env,
        run: (argv, childEnv) =>
          runBoundedProcess({
            argv,
            cwd: options.sourceWorktree,
            env: childEnv,
            timeoutMs: 15_000,
            groupMode,
          }),
      }),
    stageBroker: stageKibiMcpBroker,
    probeMcp: probeRequiredMcp,
    run,
    finalState: async (context) => {
      const receipt = await runIndependentFinalState({
        launch: {
          ...context.broker.downstream,
          args: [...context.broker.downstream.args],
          env: {
            ...verifierEnvironment(context.env, context.workspace.target),
            // Keep independent verifier calls out of the model's diagnostic
            // usage receipt.  The two lanes share a fixture workspace, but
            // their evidence must remain independently attributable.
            KIBI_MCP_DIAGNOSTIC_USAGE_LOG_PATH: join(
              context.workspace.privateEvidence,
              "final-state-usage.log",
            ),
          },
        },
        receiptPath: context.receiptPath,
        requests: context.requests,
        binding: {
          caseId: options.evaluatorManifest.taskId,
          roots: {
            publicManifestHash: options.evaluatorManifest.publicManifestHash,
            workspaceHash: options.evaluatorManifest.workspaceHash,
            fixtureSeedHash: options.evaluatorManifest.fixtureSeedHash,
          },
          sequence: 1,
        },
        timeoutMs: context.timeoutMs,
      });
      return `${JSON.stringify(receipt)}\n`;
    },
    diagnosticReceipt: (workspace) =>
      readOptionalArtifact(join(workspace.target, ".kb/usage.log")),
    evaluateSealedEvidence: async ({
      finalState,
      brokerTrace,
      diagnosticReceipt,
      transcript,
      workspaceFiles,
    }) =>
      sealDefaultCellEvidence(options, {
        finalState,
        brokerTrace,
        diagnosticReceipt,
        ...(transcript === undefined ? {} : { transcript }),
        ...(workspaceFiles === undefined ? {} : { workspaceFiles }),
      }),
    clock: () => new Date(),
  };
}
