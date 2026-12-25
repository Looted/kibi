import { createHash } from "node:crypto";
import path from "node:path";
import { assertCallHoldsNoSecret } from "../../public/operations/input-recovery.js";

import {
  loadCurrentRequirementTexts,
  loadEntityIds,
} from "../../public/operations/discovery-entities.js";
import { executeStatus } from "../../public/operations/discovery-executors.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import { readWorkspaceSnapshot } from "../../public/operations/workspace-snapshot.js";
import { loadReviewRequirements } from "../planning/conflict-review.js";
import {
  type SemanticRelationship,
  stagedLogicalGroundingError,
} from "../semantic-advisor/ingestion-boundary.js";
import { claimPlanActivation } from "./activation.js";
import {
  buildBootstrapCandidates,
  isProvenanceStubCandidate,
} from "./candidates.js";
import type { ExistingRequirement } from "./claim-restatement.js";
import { withConflictReviewSignals } from "./conflict-review.js";
import { discoverBootstrap } from "./discovery.js";
import { buildIntentClaimCandidates } from "./intent-claims.js";
import { normalizeBootstrapContext, presentBootstrap } from "./presentation.js";
import { SubjectKeyRegistry, shareSubjectFacts } from "./requirement-claims.js";
import {
  enrichBootstrapWithOfflineSemantics,
  hasActiveOfflineBootstrapPlugins,
} from "./semantic-enrichment.js";
import type {
  ActivationPolicy,
  BootstrapDeclaredContext,
  Candidate,
  PlanBootstrapArgs,
  PlanBootstrapResult,
  SourceOnlySignal,
} from "./types.js";
import { validateBootstrapPayload } from "./validation.js";

export function filterSourceOnlySignals(
  signals: readonly SourceOnlySignal[],
  entityTypes: readonly string[] | undefined,
): readonly SourceOnlySignal[] {
  return entityTypes && entityTypes.length > 0
    ? signals.filter((signal) => entityTypes.includes(signal.kind))
    : signals;
}
import { bootstrapEmptyKbSnapshotId } from "./types.js";

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.max(minimum, Math.min(maximum, value));
}

function titleKey(candidate: Candidate): string {
  return `${candidate.entityType}::${candidate.title.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

function firstUpsertId(candidate: Candidate): string {
  const first =
    candidate.applyPlan.find(
      (payload) => payload.type === candidate.entityType,
    ) ?? candidate.applyPlan[0];
  if (typeof first?.id === "string") return first.id;
  const nested = (first?.properties as { id?: unknown } | null | undefined)?.id;
  return typeof nested === "string" ? nested : "";
}

function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function selectBootstrapCandidates(
  input: readonly Candidate[],
  existingIds: ReadonlySet<string>,
  entityTypes: readonly string[] | undefined,
  maximum: number,
): {
  readonly candidates: readonly Candidate[];
  readonly suppressed: readonly Readonly<Record<string, unknown>>[];
  readonly sourceOnlySignals: readonly SourceOnlySignal[];
  readonly diagnostics: readonly string[];
} {
  const allowed = entityTypes?.length ? new Set(entityTypes) : null;
  const lane = (candidate: Candidate): number => {
    if (candidate.sourceKind === "intent_claim") return 0;
    if (
      candidate.entityType === "req" &&
      ["typed_markdown", "generic_markdown"].includes(candidate.sourceKind)
    )
      return 1;
    // Provenance stubs state no claim, so they take the budget last: a
    // candidate with a claim is never suppressed as over_limit by a stub.
    return isProvenanceStubCandidate(candidate) ? 3 : 2;
  };
  const suppressed: Readonly<Record<string, unknown>>[] = [];
  const sourceOnlySignals: SourceOnlySignal[] = [];
  const diagnostics: string[] = [];
  const suppress = (
    candidate: Candidate,
    reason: string,
    message?: string,
  ): void => {
    suppressed.push({
      candidateId: candidate.candidateId,
      reason,
      sourcePath: candidate.sourcePath,
      entityType: candidate.entityType,
      ...(message ? { message } : {}),
    });
  };
  const writable = input
    .filter((candidate) => {
      if (allowed && !allowed.has(candidate.entityType)) {
        // A filtered claim is the caller's choice, not a dropped claim.
        if (candidate.sourceKind === "intent_claim")
          suppress(candidate, "filtered_by_entity_type");
        return false;
      }
      if (existingIds.has(firstUpsertId(candidate))) {
        suppress(candidate, "entity_exists");
        return false;
      }
      try {
        if (candidate.applyPlan.length === 0)
          throw new Error("Candidate has no write actions");
        for (const payload of candidate.applyPlan)
          validateBootstrapPayload(payload, new Date());
        return true;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        suppress(candidate, "invalid_write", message);
        diagnostics.push(
          `Invalid bootstrap candidate at ${candidate.sourcePath}: ${message}`,
        );
        sourceOnlySignals.push({
          kind: "req",
          title: `Author requirement: ${candidate.title}`,
          sourcePath: candidate.sourcePath,
          confidence: candidate.confidence,
          evidence: candidate.evidence,
        });
        return false;
      }
    })
    .sort(
      (left, right) =>
        lane(left) - lane(right) ||
        right.confidence - left.confidence ||
        left.sourcePath.localeCompare(right.sourcePath) ||
        left.candidateId.localeCompare(right.candidateId),
    );
  const typedTitles = new Set(
    writable
      .filter((candidate) => candidate.sourceKind === "typed_markdown")
      .map(titleKey),
  );
  const selected = new Map<string, Candidate>();
  for (const candidate of writable) {
    const key = titleKey(candidate);
    if (candidate.sourceKind === "generic_markdown" && typedTitles.has(key)) {
      suppress(candidate, "shadowed_by_typed_source");
    } else if (selected.has(key)) {
      suppress(candidate, "duplicate_title");
    } else selected.set(key, candidate);
  }
  // Declared intent claims are never capped and sit outside the arithmetic:
  // they are what the human pointed at, and the schema already bounds them.
  // maxCandidates is the budget for candidates Kibi discovers itself, so a
  // long list of declared intent never starves the code, test and document
  // evidence that bootstrap is meant to link it to.
  const written = new Map<string, string>();
  const staged = new Map<string, Readonly<Record<string, unknown>>>();
  const candidates: Candidate[] = [];
  let discoveredCount = 0;
  let overLimit = 0;
  let overLimitStubs = 0;
  for (const candidate of selected.values()) {
    const discovered = candidate.sourceKind !== "intent_claim";
    if (discovered && discoveredCount >= maximum) {
      const stub = isProvenanceStubCandidate(candidate);
      suppressed.push({
        candidateId: candidate.candidateId,
        reason: "over_limit",
        sourcePath: candidate.sourcePath,
        entityType: candidate.entityType,
        provenanceStub: stub,
      });
      overLimit += 1;
      if (stub) overLimitStubs += 1;
      continue;
    }
    // Two candidates that write one entity ID with different content would
    // overwrite each other mid-apply and break the earlier one's grounding.
    const conflict = candidate.applyPlan.find((payload) => {
      const previous = written.get(payloadId(payload));
      return previous !== undefined && previous !== JSON.stringify(payload);
    });
    if (conflict) {
      suppress(
        candidate,
        "duplicate_entity",
        `Entity ${payloadId(conflict)} is already written by another candidate with different content.`,
      );
      continue;
    }
    const groundingError = stagedGroundingError(candidate, staged);
    if (groundingError) {
      suppress(candidate, "invalid_write", groundingError);
      diagnostics.push(
        `Invalid bootstrap candidate at ${candidate.sourcePath}: ${groundingError}`,
      );
      continue;
    }
    for (const payload of candidate.applyPlan) {
      const id = payloadId(payload);
      written.set(id, JSON.stringify(payload));
      staged.set(id, stagedEntity(payload));
    }
    if (discovered) discoveredCount += 1;
    candidates.push(candidate);
  }
  if (overLimit > 0)
    diagnostics.push(
      `${overLimit} discovered candidate(s) exceeded maxCandidates ${maximum} and are suppressed as over_limit, ${overLimitStubs} of them provenance stubs that state no claim (raise the limit only for the ${overLimit - overLimitStubs} with a claim); declared intent claims do not count against it.`,
    );
  return {
    candidates,
    suppressed,
    sourceOnlySignals,
    diagnostics,
  };
}

/**
 * Only validated writes reach here: each has an id, and a write's properties
 * override it, so without a string id of its own the properties name one.
 */
function payloadId(payload: Readonly<Record<string, unknown>>): string {
  if (typeof payload.id === "string") return payload.id;
  return String((payload.properties as Readonly<Record<string, unknown>>).id);
}

function stagedEntity(
  payload: Readonly<Record<string, unknown>>,
): Readonly<Record<string, unknown>> {
  return {
    ...(payload.properties as Readonly<Record<string, unknown>> | undefined),
    id: payloadId(payload),
    type: payload.type,
  };
}

/**
 * Run the write-time claim_key grounding check against the plan's own
 * earlier writes, so a mismatch is a suppressed candidate at plan time rather
 * than a terminal partial apply. Targets outside the plan are left to apply.
 */
function stagedGroundingError(
  candidate: Candidate,
  planned: ReadonlyMap<string, Readonly<Record<string, unknown>>>,
): string | null {
  const local = new Map(planned);
  for (const payload of candidate.applyPlan)
    local.set(payloadId(payload), stagedEntity(payload));
  for (const payload of candidate.applyPlan) {
    const relationships = Array.isArray(payload.relationships)
      ? (payload.relationships as readonly SemanticRelationship[])
      : [];
    const error = stagedLogicalGroundingError(payload, relationships, local);
    if (error) return error;
  }
  return null;
}

/**
 * One suppressedCandidates row per declared claim the activation mode does
 * not plan, so the per-source accounting names the real reason.
 */
function activationSuppressedClaims(
  declared: BootstrapDeclaredContext,
  activation: ActivationPolicy,
): readonly Readonly<Record<string, unknown>>[] {
  const sources = new Set(
    declared.knowledgeSources?.map((source) => source.id),
  );
  const rows = declared.intentClaims
    ?.filter((claim) => sources.has(claim.sourceId))
    .map((claim) => ({
      candidateId: "",
      reason: "suppressed_by_activation",
      sourcePath: claim.reference,
      entityType: (claim.kind ?? "intent") === "intent" ? "req" : "fact",
      statement: claim.statement,
      sourceId: claim.sourceId,
      activationMode: activation.activationMode,
    }));
  return rows ?? [];
}

type ExistingKnowledge = {
  readonly ids: ReadonlySet<string>;
  readonly requirements: readonly ExistingRequirement[];
};

const NO_EXISTING_KNOWLEDGE: ExistingKnowledge = {
  ids: new Set<string>(),
  requirements: [],
};

/**
 * IDs already in the KB, so declared claims and discovered candidates that
 * exist are counted under entity_exists instead of being planned again, and,
 * when intent claims are declared, the current requirements those claims may
 * restate. An attached root starts the lazy engine when the host supplied
 * none (the CLI does so for status anyway); an unattached root never starts
 * one.
 */
async function existingKnowledge(
  context: OperationContext,
  attached: boolean,
  withRequirements: boolean,
): Promise<ExistingKnowledge> {
  try {
    const prolog =
      context.prolog ?? (attached ? await context.ensureProlog?.() : undefined);
    if (!prolog) return NO_EXISTING_KNOWLEDGE;
    // Ids only: materializing every entity (receipt histories included)
    // just to build this set exceeds the bounded engine output.
    const ids = new Set((await loadEntityIds(prolog)).filter(Boolean));
    const texts = withRequirements
      ? await loadCurrentRequirementTexts(prolog)
      : [];
    const logic = await loadReviewRequirements(
      prolog,
      texts.map((requirement) => requirement.id),
    );
    const requirements = texts.map((requirement) => ({
      ...requirement,
      ...(logic.has(requirement.id)
        ? {
            modeled:
              (logic.get(requirement.id) as { modeled?: unknown }).modeled ===
              true,
          }
        : {}),
    }));
    return { ids, requirements };
  } catch (error) {
    throw new Error(
      `Bootstrap binding could not read existing entity IDs: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
}

async function expectedSnapshots(
  context: OperationContext,
  evidencePaths: readonly string[],
): Promise<{
  readonly branch: string;
  readonly kbSnapshotId: string;
  readonly workspaceSnapshot: string;
  readonly sourceHashes: Readonly<Record<string, string | null>>;
  readonly bindingDiagnostics: readonly string[];
}> {
  const diagnostics: string[] = [];
  try {
    const result = await executeStatus({}, context);
    const status = result.structuredContent;
    const workspace = await readWorkspaceSnapshot(context);
    const sourceHashes: Record<string, string | null> = {};
    if (!context.fs) {
      diagnostics.push(
        "Bootstrap plan binding requires a filesystem-capable runtime.",
      );
    } else {
      // Bind every evidence document that can affect candidate selection. The
      // workspace hash is still authoritative for the complete checkout, but
      // these per-source hashes make the plan's evidence set inspectable.
      // Layout providers legitimately surface directory rows (for example a
      // bare `src` entry); directories carry no hashable document content and
      // must not surface as binding diagnostics, which would otherwise block
      // an otherwise-ready thin-bootstrap plan.
      for (const relative of new Set(evidencePaths)) {
        try {
          const resolved = path.resolve(context.workspaceRoot, relative);
          if (!(await context.fs.stat(resolved)).isFile()) continue;
          sourceHashes[relative] = sha256(await context.fs.readFile(resolved));
        } catch {
          sourceHashes[relative] = null;
          diagnostics.push(
            `Bootstrap evidence source is unavailable: ${relative}`,
          );
        }
      }
    }
    const branch = status?.branch ?? context.branchAttachment?.kbBranch;
    const workspaceSnapshot = workspace.available
      ? workspace.snapshot.hash
      : undefined;
    const snapshotHash = /^[a-f0-9]{64}$/i.test(String(workspaceSnapshot))
      ? (workspaceSnapshot as string)
      : undefined;
    if (!branch || branch === "unknown")
      diagnostics.push(
        "Bootstrap plan binding could not determine the active Git branch.",
      );
    if (snapshotHash === undefined)
      diagnostics.push(
        "Bootstrap plan binding could not determine a current workspace snapshot.",
      );
    const rawSnapshot = status?.snapshotId;
    const kbSnapshotId =
      rawSnapshot === "missing" && branch && snapshotHash
        ? bootstrapEmptyKbSnapshotId({
            branch,
            workspaceSnapshot: snapshotHash,
            sourceHashes,
          })
        : rawSnapshot;
    if (
      !kbSnapshotId ||
      kbSnapshotId === "unknown" ||
      kbSnapshotId === "missing" ||
      kbSnapshotId === "unavailable"
    )
      diagnostics.push(
        "Bootstrap plan binding could not determine a current KB snapshot.",
      );
    return {
      branch: branch ?? "unavailable",
      kbSnapshotId: kbSnapshotId ?? "unavailable",
      workspaceSnapshot: workspaceSnapshot ?? "unavailable",
      sourceHashes,
      bindingDiagnostics: diagnostics,
    };
  } catch {
    return {
      branch: context.branchAttachment?.kbBranch ?? "unavailable",
      kbSnapshotId: "unavailable",
      workspaceSnapshot: "unavailable",
      sourceHashes: {},
      bindingDiagnostics: [
        "Bootstrap plan binding could not read current repository state.",
      ],
    };
  }
}

export async function executePlanBootstrap(
  args: PlanBootstrapArgs,
  context: OperationContext,
): Promise<PlanBootstrapResult> {
  // A declared claim that quotes a secret is refused here: its plan could
  // never be applied, and would repeat the value.
  assertCallHoldsNoSecret(
    "kb_plan_bootstrap",
    args as unknown as Record<string, unknown>,
  );
  const declared = normalizeBootstrapContext(args.bootstrapContext);
  // Normalized context lists intent claims only when there are some.
  const hasClaims = declared.intentClaims !== undefined;
  // Declared intent claims already carry the human's sources of truth, so
  // generic Markdown would mostly restate them as duplicate_title noise.
  const genericMarkdownDefaultOff =
    args.includeGenericMarkdown === undefined && hasClaims;
  const includeGenericMarkdown =
    args.includeGenericMarkdown ?? !genericMarkdownDefaultOff;
  const minConfidence = clamp(args.minConfidence ?? 0.8, 0.6, 0.95);
  const maxCandidates = clamp(Math.trunc(args.maxCandidates ?? 50), 1, 200);
  const entityBindingDiagnostics: string[] = [];
  const discovery = await discoverBootstrap(context);
  const attached =
    discovery.activation.activationState === "root_active_thin" ||
    discovery.activation.activationState === "root_active_seeded";
  const loadExistingRequirements =
    hasClaims ||
    (attached && (await hasActiveOfflineBootstrapPlugins(context)));
  const existing = await existingKnowledge(
    context,
    attached,
    loadExistingRequirements,
  ).catch((error: Error) => {
    entityBindingDiagnostics.push(error.message);
    return NO_EXISTING_KNOWLEDGE;
  });
  const existingIds = existing.ids;
  // Discovery runs before planning so its evidence paths can be bound into
  // the exact plan rather than leaving the reviewer to reconstruct them.
  const bound = await expectedSnapshots(
    context,
    discovery.evidence
      .map((evidence) => evidence.relativePath)
      .filter((value): value is string => Boolean(value)),
  );
  // One registry per plan keeps subject keys distinct across repository
  // documents and declared intent claims.
  const subjectKeys = new SubjectKeyRegistry();
  const built = discovery.activation.allowCandidateGeneration
    ? buildBootstrapCandidates(
        discovery.evidence,
        new Set<string>(),
        minConfidence,
        includeGenericMarkdown,
        subjectKeys,
      )
    : {
        // rationale: these candidates only pass the confidence floor below,
        // which drops a placeholder entry that has no confidence.
        // Stryker disable next-line ArrayDeclaration
        candidates: [],
        sourceOnlySignals: [],
        suppressed: [],
        diagnostics: [],
      };
  // Intent harvested from declared knowledge sources joins the repository
  // evidence under the same filters and selection. A seeded KB still plans
  // declared claims (deduplicated against the existing KB); only discovered
  // candidates stay off there.
  const allowDeclaredClaims =
    discovery.activation.allowDeclaredClaims ??
    discovery.activation.allowCandidateGeneration;
  const claimed = allowDeclaredClaims
    ? buildIntentClaimCandidates(
        declared,
        existingIds,
        minConfidence,
        subjectKeys,
        existing.requirements,
      )
    : {
        candidates: [],
        sourceOnlySignals: [],
        suppressed: activationSuppressedClaims(declared, discovery.activation),
        diagnostics: [],
      };
  const enriched = await enrichBootstrapWithOfflineSemantics(context, {
    builtCandidates: built.candidates,
    claimedCandidates: claimed.candidates,
    builtSignals: built.sourceOnlySignals,
    claimedSignals: claimed.sourceOnlySignals,
    existingRequirements: existing.requirements,
    evidence: discovery.evidence,
    includeGenericMarkdown,
  });
  // Claims next to prose-only current requirements name them for review,
  // planned or left for authoring: the plan cannot show they are consistent.
  const reviewSignals = await withConflictReviewSignals(
    enriched.claimedCandidates,
    existing.requirements,
    context.workspaceRoot,
    enriched.claimedSignals,
  );
  const filteredSignals = filterSourceOnlySignals(
    [...enriched.builtSignals, ...reviewSignals.signals],
    args.entityTypes,
  );
  const selected = selectBootstrapCandidates(
    [...enriched.builtCandidates, ...reviewSignals.candidates].filter(
      (candidate) => candidate.confidence >= minConfidence,
    ),
    existingIds,
    args.entityTypes,
    maxCandidates,
  );
  // Claims about the same subject share one subject fact.
  const shared = shareSubjectFacts(selected.candidates);
  const ignored = discovery.ignoredSources.map((sourcePath) => ({
    candidateId: "",
    reason: "ignored_source",
    sourcePath,
    entityType: "",
  }));
  const { bindingDiagnostics, ...expected } = bound;
  // A seeded plan holding only declared claims is applicable.
  const activation = claimPlanActivation(
    discovery.activation,
    shared.candidates,
  );
  return presentBootstrap({
    root: context.workspaceRoot,
    activation,
    discoverySummary: {
      ...discovery.summary,
      applyBlocked: activation.applyBlocked,
      reason: activation.reason,
      ...(activation.handoffMessage
        ? { handoffMessage: activation.handoffMessage }
        : {}),
    },
    migrationWarning: discovery.migrationWarning,
    pluginOffers: discovery.pluginOffers,
    ...(args.bootstrapContext
      ? { bootstrapContext: args.bootstrapContext }
      : {}),
    candidates: shared.candidates,
    sourceOnlySignals: [
      ...filteredSignals,
      ...filterSourceOnlySignals(selected.sourceOnlySignals, args.entityTypes),
    ],
    suppressedCandidates: [
      ...selected.suppressed,
      ...claimed.suppressed,
      ...built.suppressed,
      ...enriched.suppressed,
      ...ignored,
    ],
    expected,
    bindingDiagnostics: [...bindingDiagnostics, ...entityBindingDiagnostics],
    contextDiagnostics: [
      ...(genericMarkdownDefaultOff
        ? [
            "Generic Markdown candidates are off by default because intent claims were declared; pass includeGenericMarkdown: true to include them.",
          ]
        : []),
      ...claimed.diagnostics,
      ...enriched.diagnostics,
      ...reviewSignals.diagnostics,
      ...built.diagnostics,
      ...selected.diagnostics,
      ...shared.diagnostics,
    ],
  });
}
