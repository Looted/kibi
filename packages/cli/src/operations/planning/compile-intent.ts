import { createHash } from "node:crypto";
import path from "node:path";
import { createShadowLog } from "../../plugins/shadow-log.js";

import { requirementStatementFromDocument } from "@getkibi/agent-core/firm-edit-review";
import { isRetiredStatus } from "@getkibi/agent-core/snippets";
import { effectiveFirmness } from "../../decision-firmness.js";

import {
  renderRequirementBody,
  reviseRequirementBody,
} from "../../entity-body-context.js";
import {
  type IntentSearchFacets,
  type IntentSearchMatch,
  type SourceLocation,
  executeIntentSearch,
} from "../../intent-search.js";
import { publicCapabilityStamp } from "../../plugins/compose-semantic-classifier.js";
import type { ProviderNotConsulted } from "../../plugins/provider-consultation.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import { executeStatus } from "../../public/operations/discovery-executors.js";
import {
  type AuthoredEntity,
  readAuthoredEntity,
} from "../../public/operations/entity-context.js";
import { assertCallHoldsNoSecret } from "../../public/operations/input-recovery.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import { firstSentence } from "../../utils/first-sentence.js";
import { buildWhatIfAnalysisGoal } from "../mutation/contradictions.js";
import { canonicalSourcePath } from "../mutation/source-authoring.js";
import type { RelationshipInput, UpsertInput } from "../mutation/types.js";
import { validateUpsertInput } from "../mutation/validation.js";
import {
  type ContradictionWitness,
  isBlockingWitness,
  parseWhatIfAnalysis,
} from "../mutation/what-if.js";
import { analyzeSemanticAdvisorInputWithPlugins } from "../semantic-advisor/plugin-orchestration.js";
import { canonicalize } from "../semantic-advisor/shared.js";
import type {
  SemanticAdvisorReceipt,
  SemanticInterpretationInput,
  SemanticModelingSuggestion,
} from "../semantic-advisor/types.js";
import {
  type ConflictReviewCandidate,
  type ConflictReviewDecision,
  MAX_REVIEW_CANDIDATES,
  REVIEW_CANDIDATE_MIN_SCORE,
  type UncheckedReason,
  loadReviewRequirements,
  reviewCandidate,
  reviewNextAction,
} from "./conflict-review.js";
import { storeCompilePlan } from "./plan-store.js";

export const COMPILE_PLAN_VERSION = "kibi.compile-plan.v1" as const;

export type CompileIntentArgs = Readonly<{
  intent: string;
  mode: "create" | "update";
  requirementId?: string;
  title?: string;
  sourceLocations?: readonly SourceLocation[];
  semanticFacets?: IntentSearchFacets;
  clauses?: readonly string[];
  interpretations?: readonly SemanticInterpretationInput[];
  scenarioDrafts?: readonly ScenarioDraft[];
  testDrafts?: readonly TestDraft[];
  proposalDecisions?: readonly ProposalDecision[];
  /**
   * Why the requirement exists, who asked and what does not fit its checked
   * meaning. Required when mode is create; rendered as `## Context`.
   */
  context?: string;
  /** Verbatim text the intent came from; rendered as a blockquote in `## Source`. */
  sourceExcerpt?: string;
  /** Locator of that text (ticket, URL, path); rendered in `## Source`. */
  sourceReference?: string;
  /**
   * The agent's verdict on each review candidate a previous compile returned:
   * whether the intent contradicts that current requirement.
   */
  conflictReviews?: readonly ConflictReviewDecision[];
}>;

export type ScenarioDraft = Readonly<{
  id?: string;
  title: string;
  body: string;
}>;

export type TestDraft = Readonly<{
  id?: string;
  title: string;
  body: string;
  /** Stable IDs of the scenario drafts that this test verifies. */
  scenarioIds?: readonly string[];
  verificationScope?: "unit" | "integration" | "end_to_end";
  verificationPerspective?: "internal" | "consumer";
}>;

export type ProposalDecision = Readonly<{
  proposalId: string;
  decision: "accept" | "reject";
}>;

/**
 * One witness from the staged what-if analysis. The engine's full evidence
 * (sides, facts, scenario, comparison) is kept alongside these normalized
 * fields so callers can act on more than requirement ids.
 */
export type {
  ContradictionWitness,
  WhatIfAnalysis,
} from "../mutation/what-if.js";
export type {
  ConflictReviewCandidate,
  ConflictReviewDecision,
  UncheckedReason,
} from "./conflict-review.js";
export { isBlockingWitness, parseWhatIfAnalysis } from "../mutation/what-if.js";

export type TraceabilityProposal = Readonly<{
  proposalId: string;
  candidateId: string;
  candidateType: string;
  relationship: Readonly<{ from: string; to: string; type: string }>;
  confidence: number;
  evidence: readonly string[];
  decision: "pending" | "accept" | "reject";
}>;

export type PlanStep = Readonly<Record<string, unknown>>;

export function compilePlanHash(
  plan: Readonly<Record<string, unknown>>,
): string {
  // The hash binds the plan body. The hash itself, the plugin provenance and
  // the nextActions a result carries beside the plan are not part of it.
  const {
    planHash: _ignored,
    nextActions: _next,
    capabilityPlugins: _plugins,
    ...body
  } = plan;
  return hash(body);
}

export type CompilePlanV1 = Readonly<{
  version: typeof COMPILE_PLAN_VERSION;
  planHash: string;
  status: "ready" | "needs_resolution" | "needs_review" | "blocked";
  expected: {
    branch: string;
    kbSnapshotId: string;
    workspaceSnapshot: string;
    sourceHashes: Readonly<Record<string, string | null>>;
  };
  target: {
    mode: "create" | "update";
    requirementId: string;
    selectionReason: string;
  };
  discovery: {
    candidates: readonly IntentSearchMatch[];
    abstained: boolean;
  };
  propositions: readonly {
    claimKey: string;
    text: string;
    span: { start: number; end: number };
    disposition:
      | "strict_property"
      | "predicate"
      | "rule"
      | "observation"
      | "nonlogical";
    status: "modeled" | "ambiguous" | "ontology_gap" | "nonlogical";
    origin: "host" | "deterministic";
  }[];
  contradictionAnalysis: {
    outcome: "no_conflict" | "conflict" | "unresolved";
    /** Witnesses that decided the outcome: introduced ones, plus staged ones naming the target requirement. */
    witnesses: readonly ContradictionWitness[];
    /** Staged witnesses the current KB does not have. */
    introduced?: readonly ContradictionWitness[];
    /** Current witnesses the plan resolves. */
    removed?: readonly ContradictionWitness[];
    /** Staged witnesses that already exist in the current KB. */
    unchanged?: readonly ContradictionWitness[];
    /** Why the check could not decide; empty when it could. */
    reasons?: readonly UncheckedReason[];
    /**
     * Current requirements the checker could not compare with the intent,
     * which the agent must compare and judge through conflictReviews.
     */
    reviewCandidates?: readonly ConflictReviewCandidate[];
    /** What the agent does next while the outcome is not decided. */
    nextAction?: string;
  };
  proposals: readonly TraceabilityProposal[];
  steps: readonly PlanStep[];
  sourceWrites: readonly SourceWritePlan[];
  /**
   * Relationships the plan removes from the store in the same transaction as
   * its steps. Their authored and shard bytes are in sourceWrites.
   */
  retractions?: readonly Readonly<{ type: string; from: string; to: string }>[];
  diagnostics: readonly string[];
  /**
   * What to do next, beside the plan and outside its hash: a ready plan names
   * the kb_apply_plan call that applies it by hash.
   */
  nextActions?: readonly Readonly<Record<string, unknown>>[];
  /** Bounded replace/augment/shadow provenance; never changes canonical steps. */
  capabilityPlugins?: Readonly<{
    stamps: readonly {
      pluginId: string;
      pluginVersion: string;
      capability: string;
      mode: string;
      external: boolean;
      network: boolean;
      metered: boolean;
      fallbackUsed?: boolean;
      model?: string;
    }[];
    classification: Readonly<{
      fallbackUsed: boolean;
      decisions: readonly {
        claimKey: string;
        lane: string;
        confidence: number;
      }[];
      shadowComparisons: readonly {
        pluginId: string;
        pluginVersion: string;
        capability: string;
        mode: string;
        external: boolean;
        network: boolean;
        metered: boolean;
        fallbackUsed?: boolean;
        model?: string;
        decisions: readonly {
          claimKey: string;
          lane: string;
          confidence: number;
        }[];
      }[];
    }> | null;
    ontology: Readonly<{
      replaced: boolean;
      matchCount: number;
      shadowMatchCount: number;
      shadowMatches: readonly {
        packId: string;
        schemaId: string;
        predicateName: string;
        confidence: number;
      }[];
    }>;
    /** Activated external providers that gave no answer, and why. */
    notConsulted?: readonly ProviderNotConsulted[];
  }>;
}>;

export type SourceWritePlan = Readonly<{
  path: string;
  mode: "write" | "delete";
  beforeHash: string | null;
  afterHash: string | null;
  body?: string;
  /**
   * The body is the base the plan's own steps render into, not the finished
   * document: set where a plan patches an authored document that one of its
   * steps also writes.
   */
  renderSteps?: boolean;
}>;

const AUTO_UPDATE_SCORE = 0.85;
const AUTO_UPDATE_MARGIN = 0.15;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function hash(value: unknown): string {
  return createHash("sha256").update(canonicalize(value)).digest("hex");
}

function shortHash(value: unknown, length = 8): string {
  return hash(value).slice(0, length);
}

function slug(value: string): string {
  const result = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 42);
  return result || "intent";
}

function requiredIntent(args: CompileIntentArgs): string {
  const intent = text(args.intent);
  if (!intent)
    throw new Error("Compile intent failed: intent must be non-empty");
  if (args.mode !== "create" && args.mode !== "update") {
    throw new Error("Compile intent failed: mode must be create or update");
  }
  if (
    args.mode === "update" &&
    args.requirementId !== undefined &&
    !text(args.requirementId)
  ) {
    throw new Error(
      "Compile intent failed: requirementId must be non-empty when supplied",
    );
  }
  if (args.mode === "create" && !text(args.context)) {
    throw new Error(
      "Compile intent failed: context must be non-empty when mode is create; state why the requirement exists, who asked and the source, or write 'Reason not stated' when the requester gave no reason",
    );
  }
  if (
    !text(args.context) &&
    (text(args.sourceExcerpt) !== "" || text(args.sourceReference) !== "")
  ) {
    throw new Error(
      "Compile intent failed: sourceExcerpt and sourceReference need context; supply context or drop them",
    );
  }
  return intent;
}

function validateLocation(location: SourceLocation): void {
  if (
    !text(location.path) ||
    path.isAbsolute(location.path) ||
    location.path.split(/[\\/]/).includes("..")
  ) {
    throw new Error(
      "Compile intent failed: sourceLocations.path must be workspace-relative",
    );
  }
}

function mergeRelationships(
  rows: readonly Record<string, unknown>[],
): Record<string, unknown>[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const key = `${text(row.type)}\0${text(row.from)}\0${text(row.to)}`;
    if (!key.replace(/\0/g, "")) return false;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function mergeSteps(steps: readonly PlanStep[]): PlanStep[] {
  const merged = new Map<string, Record<string, unknown>>();
  for (const raw of steps) {
    const step = { ...raw };
    const type = text(step.type);
    const id = text(step.id);
    if (!type || !id) continue;
    const key = `${type}:${id}`;
    const previous = merged.get(key);
    if (!previous) {
      merged.set(key, {
        ...step,
        ...(Array.isArray(step.relationships)
          ? { relationships: mergeRelationships(relationshipRows(step)) }
          : {}),
      });
      continue;
    }
    const properties = {
      ...(isRecord(previous.properties) ? previous.properties : {}),
      ...(isRecord(step.properties) ? step.properties : {}),
    };
    const relationships = mergeRelationships([
      ...relationshipRows(previous),
      ...relationshipRows(step),
    ]);
    merged.set(key, { ...previous, ...step, properties, relationships });
  }
  // Steps apply in order and a relationship needs both endpoints, so order
  // by what links to what: tests before the scenarios that are verified_by
  // them, and the requirement (specified_by, requires_*) last.
  const rank = (step: Record<string, unknown>) =>
    ({ test: 1, scenario: 2, req: 3 })[text(step.type)] ?? 0;
  return [...merged.values()].sort(
    (left, right) =>
      rank(left) - rank(right) || text(left.id).localeCompare(text(right.id)),
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The record relationships of a step; none when it lists none. */
function relationshipRows(step: PlanStep): Record<string, unknown>[] {
  return Array.isArray(step.relationships)
    ? step.relationships.filter(isRecord)
    : [];
}

// Each advisor suggestion carries an inventory in which only its own clause is
// modeled, so merging suggestion steps left the requirement with whichever
// inventory came last (or none). The compiled plan already knows every
// proposition's final status: write that one inventory, and a logic_claims
// manifest covering every assertive proposition, onto the requirement step.
function withRequirementInventory(
  steps: readonly PlanStep[],
  requirementId: string,
  receipt: SemanticAdvisorReceipt,
  propositions: CompilePlanV1["propositions"],
): PlanStep[] {
  if (propositions.length === 0) return [...steps];
  const roles = new Map(
    receipt.propositions.map((proposition) => [
      proposition.claim_key,
      proposition.role,
    ]),
  );
  const inventory = propositions.map((proposition) => ({
    claim_key: proposition.claimKey,
    claim_text: proposition.text,
    role: roles.get(proposition.claimKey) ?? "descriptive",
    status: proposition.status,
    span: proposition.span,
  }));
  const logicClaims = propositions
    .filter((proposition) => proposition.status !== "nonlogical")
    .map((proposition) => proposition.claimKey);
  return steps.map((step) => {
    if (text(step.type) !== "req" || text(step.id) !== requirementId)
      return step;
    const properties = isRecord(step.properties) ? step.properties : {};
    return {
      ...step,
      properties: {
        ...properties,
        // The schema rejects an empty list: prose with only context claims
        // declares none.
        ...(logicClaims.length > 0 ? { logic_claims: logicClaims } : {}),
        semantic_clauses: propositions.map((proposition) => proposition.text),
        semantic_inventory_version: receipt.inventory_contract.version,
        semantic_source_field: receipt.inventory_contract.source_field,
        semantic_source_hash: receipt.inventory_contract.source_hash,
        semantic_inventory: inventory,
      },
    };
  });
}

function propositionStatus(
  proposition: SemanticAdvisorReceipt["propositions"][number],
  suggestion: SemanticModelingSuggestion | undefined,
): CompilePlanV1["propositions"][number]["status"] {
  if (
    proposition.role === "rationale" ||
    proposition.role === "example" ||
    proposition.role === "subjective"
  ) {
    return "nonlogical";
  }
  if (suggestion?.kind === "ambiguity_observation") return "ambiguous";
  if (suggestion?.kind === "ontology_gap") return "ontology_gap";
  if (
    suggestion?.kind === "strict_property" ||
    suggestion?.kind === "predicate" ||
    suggestion?.kind === "rule"
  )
    return "modeled";
  if (proposition.status === "ambiguous") return "ambiguous";
  if (proposition.status === "ontology_gap" || proposition.status === "missing")
    return "ontology_gap";
  return proposition.status === "nonlogical" ? "nonlogical" : "modeled";
}

function propositionDisposition(
  proposition: SemanticAdvisorReceipt["propositions"][number],
  suggestion: SemanticModelingSuggestion | undefined,
): CompilePlanV1["propositions"][number]["disposition"] {
  if (
    proposition.role === "rationale" ||
    proposition.role === "example" ||
    proposition.role === "subjective"
  )
    return "nonlogical";
  if (suggestion?.kind === "strict_property") return "strict_property";
  if (suggestion?.kind === "predicate") return "predicate";
  if (suggestion?.kind === "rule") return "rule";
  return "observation";
}

function sourceFilesFor(
  locations: readonly SourceLocation[] | undefined,
): string[] {
  return Array.from(
    new Set(
      // Validated: every path is non-empty.
      (locations ?? []).map((location) => location.path.trim()),
    ),
  ).sort();
}

async function sourceHashes(
  context: OperationContext,
  locations: readonly SourceLocation[] | undefined,
): Promise<Record<string, string | null>> {
  const hashes: Record<string, string | null> = {};
  for (const relative of sourceFilesFor(locations)) {
    try {
      // Without a filesystem port the read throws, like a missing file.
      const fs = context.fs as NonNullable<OperationContext["fs"]>;
      const contents = await fs.readFile(
        path.join(context.workspaceRoot, relative),
      );
      hashes[relative] = createHash("sha256").update(contents).digest("hex");
    } catch {
      hashes[relative] = null;
    }
  }
  return hashes;
}

/**
 * A markdown source location may name the requirement's authored document.
 * Any other location is changed-code evidence and is never a write target.
 */
function requirementDocumentPath(
  locations: readonly SourceLocation[] | undefined,
): string | undefined {
  const explicit = locations?.[0]?.path.trim().replaceAll("\\", "/");
  if (!explicit || !/\.(?:md|mdx)$/i.test(explicit)) return undefined;
  // Kibi owns the .kb layout: entities there live at their canonical path.
  if (explicit.startsWith(".kb/")) return undefined;
  return explicit;
}

/**
 * Name the authored document every entity step writes, as `kb_upsert` would
 * choose it: the entity's existing authored document, else its canonical
 * `.kb/<lane>/<ID>.md` (the requirement may name its own markdown document).
 * `kb_apply_plan` renders each step's entity into its document and journals
 * the bytes with the rest of the plan. Without documents a plan's entities
 * lived only in the branch store and vanished on `kibi sync --rebuild` or a
 * fresh clone.
 *
 * The plan stays deterministic: it names targets and the requirement's body,
 * not bytes, because the document carries the origin the apply records.
 * Symbol steps keep the manifest path through `kb_upsert`, which also
 * refreshes their coordinates.
 */
async function withDocumentTargets(
  context: OperationContext,
  prolog: NonNullable<OperationContext["prolog"]>,
  steps: readonly PlanStep[],
  requirement: Readonly<{
    id: string;
    body?: string | undefined;
    path?: string | undefined;
  }>,
  now: Date,
): Promise<PlanStep[]> {
  if (!context.fs) return [...steps];
  const targeted: PlanStep[] = [];
  for (const step of steps) {
    const type = text(step.type);
    const id = text(step.id);
    const properties = isRecord(step.properties) ? step.properties : {};
    if (type === "symbol" || Object.keys(properties).length === 0) {
      targeted.push(step);
      continue;
    }
    const stepDocument = isRecord(step.document) ? step.document : {};
    const document: { path?: string | undefined; body?: string } =
      type === "req" && id === requirement.id
        ? {
            ...(requirement.body !== undefined
              ? { body: requirement.body }
              : {}),
            path: requirement.path,
          }
        : typeof stepDocument.body === "string"
          ? { body: stepDocument.body.replace(/\n*$/, "\n") }
          : {};
    const input: UpsertInput = {
      type,
      id,
      properties,
      relationships: relationshipRows(step) as RelationshipInput[],
      // An undefined path reads as none.
      document: document as NonNullable<UpsertInput["document"]>,
    };
    // An invalid entity or an unwritable document would fail the apply.
    const { entity } = validateUpsertInput(input, now);
    const existing =
      document.path === undefined
        ? (await loadEntities(prolog, { id, type }))[0]
        : undefined;
    targeted.push({
      ...step,
      document: {
        ...document,
        path: canonicalSourcePath(context, input, entity, existing),
      },
    });
  }
  return targeted;
}

/** Body of the requirement's existing authored document, when readable. */
async function existingRequirementBody(
  context: OperationContext,
  source: string,
): Promise<string | undefined> {
  if (!source.endsWith(".md")) return undefined;
  let body: string | undefined;
  try {
    // Without a filesystem port, or a readable entity, there is no body.
    const fs = context.fs as NonNullable<OperationContext["fs"]>;
    const raw = await fs.readFile(path.join(context.workspaceRoot, source));
    body = (readAuthoredEntity(String(raw), source) as AuthoredEntity).body;
  } catch {
    // An unreadable document has no body to revise.
  }
  return body;
}

function normalizedStatement(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * The requirement of `existingEntity` when it is a current firm requirement
 * (the person's rule: firm, or without a firmness and not written by an
 * agent) and the intent restates it, else undefined. The statement it holds
 * is read from its document as the firm-edit gate reads it, falling back to
 * the stored semantic text, then the title.
 */
export async function firmStatementChange(
  context: OperationContext,
  existingEntity: Readonly<Record<string, unknown>>,
  requirementId: string,
  intent: string,
): Promise<string | undefined> {
  if (text(existingEntity.id) === "") return undefined;
  if (isRetiredStatus(existingEntity.status as string | undefined))
    return undefined;
  if (
    effectiveFirmness("req", existingEntity.firmness, existingEntity.origin) !==
    "firm"
  )
    return undefined;
  let held: string | undefined;
  const document = text(existingEntity.source);
  if (document.endsWith(".md") && context.fs) {
    try {
      held = requirementStatementFromDocument(
        String(
          await context.fs.readFile(path.join(context.workspaceRoot, document)),
        ),
      );
    } catch {
      // An unreadable document falls back to the stored statement.
    }
  }
  held ??= text(existingEntity.semantic_text) || text(existingEntity.title);
  return normalizedStatement(held) === normalizedStatement(intent)
    ? undefined
    : requirementId;
}

function generatedRequirementId(intent: string): string {
  return `REQ-${slug(intent)}-${shortHash(intent).toUpperCase()}`;
}

/** Rolled-back staging goal for a plan's steps (see what_if_analysis/2). */
export function planWhatIfGoal(
  steps: readonly PlanStep[],
  now: Date,
  retractions: readonly Readonly<{
    type: string;
    from: string;
    to: string;
  }>[] = [],
): string {
  const removal =
    retractions.length === 0
      ? []
      : [
          {
            entity: { id: "retractions", type: "req" },
            relationships: retractions.map((edge) => ({
              type: edge.type,
              from: edge.from,
              to: edge.to,
            })) as RelationshipInput[],
            skipContradictionCheck: true,
            relationshipsRemoved: true,
          },
        ];
  return buildWhatIfAnalysisGoal([
    ...removal,
    ...steps.map((step) => {
      const relationships = relationshipRows(step).map((relationship) => ({
        type: text(relationship.type),
        from: text(relationship.from),
        to: text(relationship.to),
      })) as RelationshipInput[];
      const properties = isRecord(step.properties) ? step.properties : {};
      if (Object.keys(properties).length === 0) {
        return {
          entity: { id: text(step.id), type: text(step.type) },
          relationships,
          skipContradictionCheck: true,
          relationshipsOnly: true,
        };
      }
      const validated = validateUpsertInput(
        {
          type: text(step.type),
          id: text(step.id),
          properties,
          relationships,
        },
        now,
      );
      return {
        entity: validated.entity,
        relationships: validated.relationships,
        skipContradictionCheck: true,
      };
    }),
  ]);
}

// Check the KB as it would be after this plan, not the KB as it is: stage every
// planned step in a rolled-back transaction and compare its contradiction and
// scenario-feasibility witnesses with the current KB's. Any witness the plan
// introduces counts, whichever requirements it names; a staged witness that
// already existed counts only when it names the target requirement. Rule
// overlap the checker can neither prove nor exclude stays unresolved rather
// than becoming consistency.
async function contradictionAnalysis(
  prolog: NonNullable<OperationContext["prolog"]>,
  requirementId: string,
  steps: readonly PlanStep[],
  now: Date,
): Promise<CompilePlanV1["contradictionAnalysis"]> {
  const unavailable = {
    outcome: "unresolved" as const,
    witnesses: [],
    introduced: [],
    removed: [],
    unchanged: [],
    reasons: [{ reason: "analysis_unavailable" as const, ids: [] }],
  };
  let goal: string;
  try {
    goal = planWhatIfGoal(steps, now);
  } catch {
    return unavailable;
  }
  // A failed query binds no JSON, so it reads as unavailable too.
  const result = await prolog.query(goal);
  const analysis = parseWhatIfAnalysis(result.bindings.JsonString);
  if (analysis === null) return unavailable;
  const witnesses = [
    ...analysis.introduced,
    ...analysis.unchanged.filter((witness) =>
      witness.requirements.includes(requirementId),
    ),
  ];
  const outcome = witnesses.some(isBlockingWitness)
    ? "conflict"
    : witnesses.length > 0
      ? "unresolved"
      : "no_conflict";
  return {
    outcome,
    witnesses,
    introduced: analysis.introduced,
    removed: analysis.removed,
    unchanged: analysis.unchanged,
  };
}

// No witness is not the same as no conflict: the checker compares only what
// has a logical model. When a target proposition is unmodeled, or a related
// current requirement from discovery has no logic of its own, the outcome
// stays unresolved with the reason, and the related requirements become
// review candidates the agent compares and judges. The verdicts come back
// through conflictReviews: a conflict blocks the plan, a no_conflict clears
// that candidate. A pending review leaves a ready plan ready; the outcome and
// nextAction say what was not checked.
async function withConflictReview(
  prolog: NonNullable<OperationContext["prolog"]>,
  analysis: CompilePlanV1["contradictionAnalysis"],
  input: Readonly<{
    intent: string;
    requirementId: string;
    propositions: CompilePlanV1["propositions"];
    matches: readonly IntentSearchMatch[];
    decisions: readonly ConflictReviewDecision[];
  }>,
): Promise<{
  /** Always lists its reasons: an empty list when the check could decide. */
  analysis: CompilePlanV1["contradictionAnalysis"] & {
    reasons: readonly UncheckedReason[];
  };
  diagnostics: string[];
}> {
  const diagnostics: string[] = [];
  const decisions = new Map<string, ConflictReviewDecision>();
  for (const decision of input.decisions) {
    const id = text(decision.requirementId);
    if (id) decisions.set(id, decision);
  }
  const unmodeledClaims = input.propositions
    .filter(
      (proposition) =>
        proposition.status === "ontology_gap" ||
        proposition.status === "ambiguous",
    )
    .map((proposition) => proposition.claimKey);
  // Matches arrive best first, so the first score seen is the highest.
  const scores = new Map<string, number>();
  for (const match of input.matches) {
    const id = text(match.entity.id);
    if (
      text(match.entity.type) !== "req" ||
      !id ||
      id === input.requirementId ||
      match.score < REVIEW_CANDIDATE_MIN_SCORE ||
      scores.has(id)
    )
      continue;
    scores.set(id, match.score);
  }
  const requirements = await loadReviewRequirements(prolog, [
    ...scores.keys(),
    ...[...decisions.keys()].filter((id) => id !== input.requirementId),
  ]);
  // The target is never loaded as a related requirement.
  for (const id of decisions.keys()) {
    if (!requirements.has(id))
      diagnostics.push(
        `conflictReviews names ${id}, which is not a current requirement other than the target; its verdict was ignored.`,
      );
  }
  const candidates: ConflictReviewCandidate[] = [];
  let pendingCount = 0;
  for (const [id, score] of scores) {
    const requirement = requirements.get(id);
    if (!requirement) continue;
    const decision = decisions.get(id);
    if (!decision) {
      // A modeled target is compared logically with every modeled
      // requirement; only prose-only ones need the agent. An unmodeled
      // target cannot be compared with anything.
      if (unmodeledClaims.length === 0 && requirement.modeled) continue;
      if (pendingCount >= MAX_REVIEW_CANDIDATES) continue;
      pendingCount += 1;
    }
    candidates.push(
      reviewCandidate(input.intent, requirement, score, decision),
    );
  }
  // A verdict on a requirement discovery did not rank still counts: the
  // agent may know a conflict the search missed.
  for (const [id, decision] of decisions) {
    const requirement = requirements.get(id);
    if (!requirement || scores.has(id)) continue;
    candidates.push(reviewCandidate(input.intent, requirement, 0, decision));
  }
  const pending = candidates.filter(
    (candidate) => candidate.review === "pending",
  );
  const declaredConflicts = candidates.filter(
    (candidate) => candidate.review === "conflict",
  );
  const reasons: UncheckedReason[] = [...(analysis.reasons ?? [])];
  if (unmodeledClaims.length > 0)
    reasons.push({ reason: "unmodeled_target", ids: unmodeledClaims });
  // With a modeled target only unmodeled requirements are left pending.
  if (unmodeledClaims.length === 0 && pending.length > 0)
    reasons.push({
      reason: "unmodeled_related",
      ids: pending.map((candidate) => candidate.requirementId),
    });
  const outcome: CompilePlanV1["contradictionAnalysis"]["outcome"] =
    analysis.outcome === "conflict" || declaredConflicts.length > 0
      ? "conflict"
      : analysis.outcome === "unresolved" || reasons.length > 0
        ? "unresolved"
        : "no_conflict";
  if (declaredConflicts.length > 0)
    diagnostics.push(
      `By your review the intent contradicts current requirement ${declaredConflicts.map((candidate) => candidate.requirementId).join(", ")}: ask the human which rule holds, then supersede or change the conflicting requirement, or change the intent, before applying this plan.`,
    );
  if (pending.length > 0)
    diagnostics.push(
      `Contradiction check incomplete: Kibi could not compare this intent logically with current requirement ${pending.map((candidate) => candidate.requirementId).join(", ")}. Compare them (contradictionAnalysis.reviewCandidates) and send your verdicts in conflictReviews.`,
    );
  // Nothing is left to do when there is no conflict.
  const nextAction = reviewNextAction(candidates, unmodeledClaims);
  return {
    analysis: {
      ...analysis,
      outcome,
      reasons,
      reviewCandidates: candidates,
      ...(nextAction !== undefined ? { nextAction } : {}),
    },
    diagnostics,
  };
}

function proposalFor(
  requirementId: string,
  match: IntentSearchMatch,
): Omit<TraceabilityProposal, "decision"> | null {
  const candidateId = text(match.entity.id);
  const candidateType = text(match.entity.type);
  // A requirement match, like any other type, links nothing.
  if (!candidateId) return null;
  const relationship =
    candidateType === "scenario"
      ? { from: requirementId, to: candidateId, type: "specified_by" }
      : candidateType === "symbol"
        ? { from: candidateId, to: requirementId, type: "implements" }
        : candidateType === "test"
          ? { from: candidateId, to: requirementId, type: "covered_by" }
          : null;
  if (!relationship) return null;
  const proposalId =
    `PROP-${shortHash({ candidateId, relationship })}`.toUpperCase();
  return {
    proposalId,
    candidateId,
    candidateType,
    relationship,
    confidence: match.score,
    evidence: match.reasons,
  };
}

/**
 * Add each accepted proposal's relationship to the step of its source
 * entity, as a relationship-only step that merging folds into it.
 */
function applyAcceptedProposals(
  steps: readonly PlanStep[],
  proposals: readonly TraceabilityProposal[],
): PlanStep[] {
  const types = new Map(steps.map((step) => [text(step.id), step.type]));
  return mergeSteps([
    ...steps,
    // A proposal from an entity without a step has no type, and merging
    // drops it.
    ...proposals
      .filter((proposal) => proposal.decision === "accept")
      .map((proposal) => ({
        type: types.get(proposal.relationship.from),
        id: proposal.relationship.from,
        properties: {},
        relationships: [proposal.relationship],
      })),
  ]);
}

function draftId(prefix: string, title: string, index: number): string {
  return `${prefix}-${slug(title)}-${shortHash(`${title}\0${index}`).toUpperCase()}`;
}

function draftSteps(
  requirementId: string,
  scenarios: readonly ScenarioDraft[],
  tests: readonly TestDraft[],
): { steps: PlanStep[]; diagnostics: string[] } {
  const diagnostics: string[] = [];
  // verified_by runs scenario -> test, and an upsert step may only carry
  // relationships from its own entity, so each scenario step carries the
  // links to its tests and the tests are written before it.
  const scenarioTests = new Map<string, string[]>();
  const duplicateScenarioIds = new Set<string>();
  const testIds = new Set<string>();
  const scenarioIds = scenarios.map((scenario, index) => {
    const id = text(scenario.id) || draftId("SCEN", scenario.title, index);
    if (scenarioTests.has(id)) {
      duplicateScenarioIds.add(id);
      diagnostics.push(
        `unresolved duplicate scenario draft ID ${id}; scenario associations are ambiguous.`,
      );
    }
    scenarioTests.set(id, []);
    return id;
  });
  const testSteps: PlanStep[] = tests.map((test, index) => {
    const id = text(test.id) || draftId("TEST", test.title, index);
    if (testIds.has(id)) {
      diagnostics.push(
        `unresolved duplicate test draft ID ${id}; test associations are ambiguous.`,
      );
    }
    testIds.add(id);
    const requestedScenarioIds = test.scenarioIds?.map(text) ?? null;
    const associatedScenarioIds =
      requestedScenarioIds !== null
        ? Array.from(new Set(requestedScenarioIds.filter(Boolean)))
        : scenarioIds.length === 1
          ? scenarioIds
          : [];
    if (scenarioIds.length === 0) {
      diagnostics.push(
        `unresolved test draft ${id} has no scenario draft; proof-bearing tests require a scenario relationship.`,
      );
    } else if (requestedScenarioIds === null && scenarioIds.length > 1) {
      diagnostics.push(
        `unresolved test draft ${id} must declare scenarioIds when multiple scenario drafts exist; positional association is not supported.`,
      );
    } else if (associatedScenarioIds.length === 0) {
      diagnostics.push(
        `unresolved test draft ${id} must reference at least one scenario ID in scenarioIds.`,
      );
    }
    // A blank or repeated id leaves fewer associations than ids.
    if (
      requestedScenarioIds !== null &&
      requestedScenarioIds.length !== associatedScenarioIds.length
    ) {
      diagnostics.push(
        `unresolved test draft ${id} repeats or omits scenario IDs; associations must be unique and non-empty.`,
      );
    }
    for (const scenarioId of associatedScenarioIds) {
      const linked = scenarioTests.get(scenarioId);
      if (linked === undefined) {
        diagnostics.push(
          `unresolved test draft ${id} references unknown scenario ID ${scenarioId}.`,
        );
      } else if (!duplicateScenarioIds.has(scenarioId)) linked.push(id);
    }
    return {
      type: "test",
      id,
      properties: {
        title: test.title.trim(),
        status: "draft",
        source: "mcp://kibi/compile-intent",
        verification_scope: test.verificationScope ?? "integration",
        verification_perspective: test.verificationPerspective ?? "internal",
      },
      document: { body: test.body.trim() },
      // rationale: merging drops a placeholder relationship that is not a record.
      // Stryker disable next-line ArrayDeclaration
      relationships: [],
    };
  });
  // The draft prose is document body, not an entity property: the entity
  // schema has no `body`, so carrying it in properties made every staged
  // what-if check and every apply of a plan with drafts fail validation.
  const scenarioSteps: PlanStep[] = scenarios.map((scenario, index) => {
    const id = scenarioIds[index] as string;
    return {
      type: "scenario",
      id,
      properties: {
        title: scenario.title.trim(),
        status: "draft",
        source: "mcp://kibi/compile-intent",
      },
      document: { body: scenario.body.trim() },
      relationships: (scenarioTests.get(id) as string[]).map((to) => ({
        type: "verified_by",
        from: id,
        to,
      })),
    };
  });
  for (const scenarioId of scenarioIds) {
    if ((scenarioTests.get(scenarioId) as string[]).length === 0) {
      diagnostics.push(
        `unresolved scenario draft ${scenarioId} has no test draft; add a test with scenarioIds to establish executable coverage.`,
      );
    }
  }
  // Merging folds this relationship-only step into the requirement step.
  const requirementStep = {
    type: "req",
    id: requirementId,
    properties: {},
    relationships: scenarioIds.map((id) => ({
      type: "specified_by",
      from: requirementId,
      to: id,
    })),
  };
  return {
    steps: [...testSteps, ...scenarioSteps, requirementStep],
    diagnostics,
  };
}

export type GroundingPlanInput = Readonly<{
  requirementId: string;
  claimKey: string;
  text: string;
  /** The fact write(s), then the requirement upsert that links them. */
  steps: readonly PlanStep[];
}>;

/**
 * A hash-bound compile plan for a grounding kb_model planned: the predicate
 * fact and the requirement upsert that links it, validated and applied
 * together by kb_apply_plan. Its contradiction analysis is the what-if over
 * the current KB plus these steps, so a decision conflict with a fact that is
 * already stored is reported here, before any write, and blocks the plan.
 */
export async function compileGroundingPlan(
  context: OperationContext,
  prolog: NonNullable<OperationContext["prolog"]>,
  input: GroundingPlanInput,
): Promise<CompilePlanV1> {
  const now = context.clock();
  const statusResult = await executeStatus({}, context);
  const status = statusResult.structuredContent;
  if (!status)
    throw new Error("Grounding plan failed: status query returned no payload");
  const contradictions = await contradictionAnalysis(
    prolog,
    input.requirementId,
    input.steps,
    now,
  );
  const diagnostics: string[] = [];
  let statusValue: CompilePlanV1["status"] =
    contradictions.outcome === "conflict" ? "blocked" : "ready";
  let planSteps = [...input.steps];
  if (statusValue === "ready") {
    try {
      planSteps = await withDocumentTargets(
        context,
        prolog,
        input.steps,
        { id: input.requirementId },
        now,
      );
    } catch (error) {
      statusValue = "needs_resolution";
      diagnostics.push(
        `A plan step cannot be applied as written: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  // The hash binds the plan as it travels: a step field left undefined
  // (kb_model's optional source) is absent on the wire, so it is absent here.
  const planBody: Omit<CompilePlanV1, "planHash"> = JSON.parse(
    JSON.stringify({
      version: COMPILE_PLAN_VERSION,
      status: statusValue,
      expected: {
        branch: status.branch,
        kbSnapshotId: status.snapshotId,
        workspaceSnapshot: status.proofSnapshot ?? "unknown",
        sourceHashes: {},
      },
      target: {
        mode: "update" as const,
        requirementId: input.requirementId,
        selectionReason: `kb_model mode predicates grounds claim ${input.claimKey} of the supplied requirementId.`,
      },
      discovery: { candidates: [], abstained: true },
      propositions: [
        {
          claimKey: input.claimKey,
          text: input.text,
          span: { start: 0, end: Buffer.byteLength(input.text) },
          disposition: "predicate" as const,
          status: "modeled" as const,
          origin: "deterministic" as const,
        },
      ],
      contradictionAnalysis: contradictions,
      proposals: [],
      steps: planSteps,
      sourceWrites: [],
      diagnostics,
    }),
  );
  return { ...planBody, planHash: compilePlanHash(planBody) };
}

export async function executeCompileIntent(
  args: CompileIntentArgs,
  context: OperationContext,
): Promise<{
  content: Array<{ type: "text"; text: string }>;
  structuredContent: CompilePlanV1;
}> {
  // Before the plan is built, so it never stores or repeats a secret value.
  assertCallHoldsNoSecret(
    "kb_compile_intent",
    args as unknown as Record<string, unknown>,
  );
  const intent = requiredIntent(args);
  const prolog = context.prolog;
  if (!prolog) throw new Error("Compile intent requires a Prolog runtime");
  for (const location of args.sourceLocations ?? []) validateLocation(location);

  const statusResult = await executeStatus({}, context);
  const status = statusResult.structuredContent;
  if (!status)
    throw new Error("Compile intent failed: status query returned no payload");
  const workspaceSnapshot = status.proofSnapshot || "unknown";
  const search = await executeIntentSearch(
    {
      query: intent,
      type: "req",
      ...(args.semanticFacets ? { semanticFacets: args.semanticFacets } : {}),
      ...(args.sourceLocations
        ? { sourceLocations: args.sourceLocations }
        : {}),
      minScore: 0.05,
    },
    prolog,
    context.workspaceRoot,
  );
  const top = search.matches[0];
  const margin = search.analysis.topTwoMargin ?? 1;
  const explicitId = text(args.requirementId);
  let requirementId = explicitId;
  let selectionReason = explicitId
    ? "Caller supplied requirementId."
    : "Generated from intent content hash.";
  const diagnostics: string[] = [];
  if (args.mode === "update" && !explicitId) {
    if (top && top.score >= AUTO_UPDATE_SCORE && margin >= AUTO_UPDATE_MARGIN) {
      requirementId = text(top.entity.id);
      selectionReason = `Selected top requirement because score ${top.score.toFixed(3)} >= ${AUTO_UPDATE_SCORE.toFixed(2)} and margin ${margin.toFixed(3)} >= ${AUTO_UPDATE_MARGIN.toFixed(2)}.`;
    } else {
      requirementId = text(top?.entity.id) || "REQ-PENDING-RESOLUTION";
      diagnostics.push(
        "Update target is unresolved: supply requirementId or improve the top candidate score and margin.",
      );
    }
  }
  // A caller-chosen ID names the requirement by what it governs and wins;
  // the content-hash ID is only a fallback when none is supplied.
  if (args.mode === "create" && !explicitId)
    requirementId = generatedRequirementId(intent);

  const existing = await loadEntities(prolog, {
    id: requirementId,
    type: "req",
  });
  const existingEntity = existing[0] ?? {};
  if (args.mode === "create" && existing.length > 0) {
    const existingText =
      text(existingEntity.semantic_text) || text(existingEntity.title);
    if (existingText !== intent)
      diagnostics.push(
        `Generated requirement ID ${requirementId} already exists with different content; create is blocked.`,
      );
  }
  if (args.mode === "update" && !explicitId && diagnostics.length > 0) {
    diagnostics.push(
      "No mutation steps are emitted until the update target is explicitly resolved.",
    );
  }
  if (args.mode === "update" && explicitId && existing.length === 0)
    diagnostics.push(
      `Requirement ${requirementId} was not found in the current KB snapshot.`,
    );

  const title =
    text(args.title) ||
    text(existingEntity.title) ||
    firstSentence(intent) ||
    intent;
  const requirementDocument = requirementDocumentPath(args.sourceLocations);
  const source =
    requirementDocument ??
    (text(existingEntity.source) || "mcp://kibi/compile-intent");
  const orchestrated = await analyzeSemanticAdvisorInputWithPlugins(
    {
      payload: {
        type: "req",
        id: requirementId,
        properties: {
          title,
          status: text(existingEntity.status) || "open",
          source,
          semantic_text: intent,
          ...(Array.isArray(existingEntity.logic_claims)
            ? { logic_claims: existingEntity.logic_claims }
            : {}),
        },
      },
      ...(args.clauses ? { clauses: args.clauses } : {}),
      ...(args.interpretations
        ? { interpretations: args.interpretations }
        : {}),
    },
    {
      operationName: "kb_compile_intent",
      shadowLog: createShadowLog(context, "kb_compile_intent"),
      ...(context.ensurePlugins
        ? { ensurePlugins: context.ensurePlugins }
        : {}),
    },
  );
  const advisor = orchestrated.analysis;
  diagnostics.push(...advisor.warnings);
  if (orchestrated.stamps.length > 0) {
    diagnostics.push(
      `Capability plugins consulted: ${orchestrated.stamps
        .map((stamp) => `${stamp.pluginId}/${stamp.capability}`)
        .join(", ")}.`,
    );
  }
  const semanticShadowCount =
    orchestrated.classification?.shadowComparisons.length ?? 0;
  if (semanticShadowCount > 0) {
    diagnostics.push(
      `Semantic classifier shadow comparisons observed (${semanticShadowCount}); canonical compile plan unchanged.`,
    );
  }
  if (orchestrated.ontologyShadowMatches.length > 0) {
    diagnostics.push(
      `Ontology pack shadow matches observed (${orchestrated.ontologyShadowMatches.length}); canonical compile plan unchanged.`,
    );
  }
  // Outside the plan body: diagnostics are part of the plan hash.
  const notConsulted = orchestrated.notConsulted ?? [];
  const capabilityPlugins =
    orchestrated.stamps.length > 0 ||
    semanticShadowCount > 0 ||
    orchestrated.ontologyShadowMatches.length > 0
      ? {
          stamps: orchestrated.stamps.map((stamp) =>
            publicCapabilityStamp(stamp),
          ),
          ...(notConsulted.length > 0 ? { notConsulted } : {}),
          classification: orchestrated.classification
            ? {
                fallbackUsed: orchestrated.classification.fallbackUsed,
                decisions: orchestrated.classification.decisions.map(
                  (decision) => ({
                    claimKey: decision.claimKey,
                    lane: decision.lane,
                    confidence: decision.confidence,
                  }),
                ),
                shadowComparisons:
                  orchestrated.classification.shadowComparisons.map(
                    (comparison) => ({
                      ...publicCapabilityStamp(comparison.stamp),
                      decisions: comparison.decisions.map((decision) => ({
                        claimKey: decision.claimKey,
                        lane: decision.lane,
                        confidence: decision.confidence,
                      })),
                    }),
                  ),
              }
            : null,
          ontology: {
            replaced: orchestrated.ontologyCatalog?.replaced ?? false,
            matchCount: orchestrated.ontologyMatches.length,
            shadowMatchCount: orchestrated.ontologyShadowMatches.length,
            shadowMatches: orchestrated.ontologyShadowMatches.map(
              (candidate) => ({
                packId: candidate.packId,
                schemaId: candidate.schemaId,
                predicateName: candidate.predicateName,
                confidence: candidate.confidence,
              }),
            ),
          },
        }
      : undefined;
  const suggestionByClaim = new Map(
    advisor.receipt.suggestions.map((suggestion) => [
      suggestion.claim_key,
      suggestion,
    ]),
  );
  const propositions: CompilePlanV1["propositions"] =
    advisor.receipt.propositions.map((proposition) => {
      const suggestion = suggestionByClaim.get(proposition.claim_key);
      return {
        claimKey: proposition.claim_key,
        text: proposition.claim_text,
        span: proposition.span,
        disposition: propositionDisposition(proposition, suggestion),
        status: propositionStatus(proposition, suggestion),
        origin: args.interpretations?.some(
          (interpretation) =>
            interpretation.claim_key === proposition.claim_key,
        )
          ? ("host" as const)
          : ("deterministic" as const),
      };
    });
  const executableSuggestions = advisor.receipt.suggestions.filter(
    (suggestion) =>
      ["strict_property", "predicate", "rule"].includes(suggestion.kind),
  );
  const steps = mergeSteps([
    {
      type: "req",
      id: requirementId,
      properties: {
        title,
        status: text(existingEntity.status) || "open",
        source,
        semantic_text: intent,
      },
      // rationale: merging drops a placeholder relationship that is not a record.
      // Stryker disable next-line ArrayDeclaration
      relationships: [],
    },
    ...executableSuggestions.flatMap((suggestion) => {
      // A strict property has no relationship plan; a predicate or rule
      // may have none.
      const relationship = (
        suggestion as { relationshipPlan?: Readonly<Record<string, unknown>> }
      ).relationshipPlan?.relationship;
      return relationship
        ? [
            ...suggestion.applyPlan,
            {
              type: "req",
              id: requirementId,
              properties: {},
              relationships: [relationship],
            },
          ]
        : suggestion.applyPlan;
    }),
  ]);
  const stepsWithInventory = withRequirementInventory(
    steps,
    requirementId,
    advisor.receipt,
    propositions,
  );
  const drafts = draftSteps(
    requirementId,
    args.scenarioDrafts ?? [],
    args.testDrafts ?? [],
  );
  diagnostics.push(...drafts.diagnostics);
  const proposals: TraceabilityProposal[] = search.matches
    .slice(0, 10)
    .flatMap((match) => {
      const proposal = proposalFor(requirementId, match);
      if (!proposal) return [];
      const decision = args.proposalDecisions?.find(
        (candidate) => candidate.proposalId === proposal.proposalId,
      )?.decision;
      return [
        {
          ...proposal,
          decision:
            decision === "accept" || decision === "reject"
              ? decision
              : "pending",
        },
      ];
    });
  // Merging folds the drafts' relationship-only requirement step (its
  // specified_by links) into the requirement step, which an upsert needs:
  // a step without properties fails entity validation.
  const stepsWithAcceptedProposals = applyAcceptedProposals(
    mergeSteps([...stepsWithInventory, ...drafts.steps]),
    proposals,
  );
  const checked = await contradictionAnalysis(
    prolog,
    requirementId,
    stepsWithAcceptedProposals,
    context.clock(),
  );
  if (checked.outcome === "conflict")
    diagnostics.push(
      checked.witnesses.some(
        (witness) => witness.kind === "scenario_feasibility",
      )
        ? "The plan leaves a success scenario infeasible or conflicts with a current requirement: set expects: rejection, correct the assumption, record an approved exception, or supersede the conflicting requirement before applying this plan."
        : "Current requirement conflicts must be resolved with an explicit supersedes relationship before applying this plan.",
    );
  if (checked.outcome === "unresolved")
    diagnostics.push(
      checked.witnesses.length > 0
        ? "Contradiction analysis is unresolved: the planned rules may overlap with current requirements and the checker can neither prove nor exclude a conflict."
        : "Contradiction analysis could not run against the attached KB snapshot with this plan staged.",
    );
  const reviewed = await withConflictReview(prolog, checked, {
    intent,
    requirementId,
    propositions,
    matches: search.matches,
    // rationale: a placeholder verdict names no requirement, so it is skipped.
    // Stryker disable next-line ArrayDeclaration
    decisions: args.conflictReviews ?? [],
  });
  const contradictions = reviewed.analysis;
  diagnostics.push(...reviewed.diagnostics);
  // Only a create over an existing id says so.
  if (
    diagnostics.some((entry) =>
      entry.includes("already exists with different content"),
    )
  )
    diagnostics.push(
      "Change mode to update and supply requirementId to revise an existing requirement.",
    );

  const unresolved =
    propositions.some(
      (proposition) =>
        proposition.status === "ambiguous" ||
        proposition.status === "ontology_gap",
    ) ||
    diagnostics.some(
      (entry) =>
        entry.includes("unresolved") ||
        entry.includes("not found") ||
        entry.includes("different content"),
    );
  let statusValue: CompilePlanV1["status"] =
    contradictions.outcome === "conflict"
      ? "blocked"
      : unresolved
        ? "needs_resolution"
        : "ready";
  const sourceHashMap = await sourceHashes(context, args.sourceLocations);
  // Only a ready plan can be applied, so only a ready plan carries documents.
  // A step whose entity or document cannot be rendered would fail the apply,
  // so it makes the plan need resolution instead of reporting it ready.
  let planSteps = stepsWithAcceptedProposals;
  // A create always carries context. An update replaces the non-context part
  // of the existing body with the new intent and keeps its context sections
  // byte for byte; supplied context or source replaces those sections too.
  const sourceInput = {
    excerpt: args.sourceExcerpt,
    reference: args.sourceReference,
  };
  const existingBody =
    args.mode === "update"
      ? await existingRequirementBody(
          context,
          requirementDocument ?? text(existingEntity.source),
        )
      : undefined;
  const requirementBody =
    existingBody !== undefined
      ? reviseRequirementBody({
          existingBody,
          statement: intent,
          context: args.context,
          source: sourceInput,
        })
      : text(args.context) !== ""
        ? renderRequirementBody({
            statement: intent,
            context: args.context,
            source: sourceInput,
          })
        : undefined;
  // A firm requirement is the person's rule: a plan that rewrites its
  // statement is a decision for them, so it is returned for review and never
  // as a ready plan, whatever the contradiction check found.
  let contradictionsOut = contradictions;
  const restatedFirm =
    args.mode === "update"
      ? await firmStatementChange(
          context,
          existingEntity,
          requirementId,
          intent,
        )
      : undefined;
  if (restatedFirm !== undefined) {
    // A plan that is not ready already cannot be applied; a ready one must
    // not be.
    if (statusValue === "ready") statusValue = "needs_review";
    const ask = `${restatedFirm} is a firm requirement, a rule the person set, and this plan would change its statement. Do not apply it. Show the person the current statement and the new one and ask whether they agree. With their agreement, supersede ${restatedFirm} with kb_upsert (a new requirement with a supersedes link and a "Why this changed" section quoting their words); without it, keep the statement and change the intent.`;
    diagnostics.push(ask);
    contradictionsOut = {
      ...contradictions,
      outcome:
        contradictions.outcome === "conflict" ? "conflict" : "unresolved",
      reasons: [
        ...contradictions.reasons,
        { reason: "firm_requirement_change", ids: [restatedFirm] },
      ],
      nextAction: ask,
    };
  }
  if (statusValue === "ready") {
    try {
      planSteps = await withDocumentTargets(
        context,
        prolog,
        stepsWithAcceptedProposals,
        { id: requirementId, body: requirementBody, path: requirementDocument },
        context.clock(),
      );
    } catch (error) {
      statusValue = "needs_resolution";
      diagnostics.push(
        `A plan step cannot be applied as written: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
  const planBody = {
    version: COMPILE_PLAN_VERSION,
    status: statusValue,
    expected: {
      branch: status.branch,
      kbSnapshotId: status.snapshotId,
      workspaceSnapshot,
      sourceHashes: sourceHashMap,
    },
    target: { mode: args.mode, requirementId, selectionReason },
    discovery: {
      candidates: search.matches,
      abstained: search.analysis.abstained,
    },
    propositions,
    contradictionAnalysis: contradictionsOut,
    proposals,
    steps: planSteps,
    sourceWrites: [],
    diagnostics,
  };
  // Shadow/provenance metadata is returned for observation but must not enter
  // planHash — shadow providers never affect canonical apply identity.
  const hashed: CompilePlanV1 = {
    ...planBody,
    planHash: compilePlanHash(planBody),
  };
  // The plan is kept by hash so the person's approval applies it as it was
  // compiled, without the agent echoing it back.
  const stored = storeCompilePlan(context, hashed);
  const plan: CompilePlanV1 = {
    ...hashed,
    ...(capabilityPlugins ? { capabilityPlugins } : {}),
    ...(statusValue === "ready"
      ? {
          nextActions: [
            {
              operation: "kb_apply_plan",
              input: stored
                ? { approvedPlanHash: hashed.planHash }
                : { plan: hashed, approvedPlanHash: hashed.planHash },
              reason: `Apply this ready plan once its steps are reviewed${stored ? "; the plan is kept by hash, so the hash alone applies it" : ""}.`,
              required: false,
            },
          ],
        }
      : {}),
  };
  return {
    content: [
      {
        type: "text",
        text: [
          `Compiled ${intent.length} characters into ${statusValue} plan ${plan.planHash.slice(0, 12)} with ${planSteps.length} step(s).`,
          ...notConsulted.map((item) => item.message),
        ].join("\n"),
      },
    ],
    structuredContent: plan,
  };
}
