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
 * The plan that replaces one requirement with another. It is a compile plan
 * (steps, byte-exact source writes and the store edges it retracts) plus a
 * report of what moved and what is left to the person. Building it reads the
 * workspace and the store and writes nothing; applying it is kb_apply_plan's
 * all-or-nothing journaled commit.
 */

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { KbRejection } from "../../cli-errors.js";
import {
  MIN_WHY_CHANGED_WORDS,
  effectiveFirmness,
  wordCount,
} from "../../decision-firmness.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import { executeStatus } from "../../public/operations/discovery-executors.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import { readWorkspaceSnapshot } from "../../public/operations/workspace-snapshot.js";
import { planRelationshipShardRemovals } from "../../relationships/shards.js";
import { deriveTitle } from "../../utils/derive-title.js";
import { carrySupersededAssumptions } from "../mutation/assumptions.js";
import { withRequirementCapture } from "../mutation/capture.js";
import { preflightRelationshipRemovals } from "../mutation/delete.js";
import { titleLongWarning } from "../mutation/quality-warnings.js";
import { resolveContainedSourcePath } from "../mutation/source-authoring.js";
import {
  carriedReason,
  droppedReasonNote,
  supersedeReasons,
  whyTooShortRefusal,
} from "../mutation/supersede-reason.js";
import type { UpsertInput } from "../mutation/types.js";
import { validatePlanSteps } from "../planning/apply-plan.js";
import {
  type CompilePlanV1,
  type PlanStep,
  type SourceWritePlan,
  compilePlanHash,
  isBlockingWitness,
  parseWhatIfAnalysis,
  planWhatIfGoal,
} from "../planning/compile-intent.js";
import { extractSemanticClauses } from "../semantic-advisor/clauses.js";
import {
  type InventoryEdge,
  type ReferenceInventory,
  entityTypeOfId,
  inventoryRequirementReferences,
} from "./inventory.js";
import {
  type ManifestRetarget,
  retargetManifestRelationships,
} from "./manifest-retarget.js";

type Entity = Readonly<Record<string, unknown>>;
type Edge = Readonly<{ type: string; from: string; to: string }>;

export const SUPERSEDE_PLAN_NOTE = "kibi.supersede-plan.v1" as const;

/** One fact the caller plans for the new requirement. */
export type SupersedePlannedFact = Readonly<{
  type: "fact";
  id: string;
  properties: Readonly<Record<string, unknown>>;
  relationships?: readonly Readonly<Record<string, unknown>>[];
  document?: UpsertInput["document"];
}>;

export type SupersedeInput = Readonly<{
  from: string;
  to: string;
  statement: string;
  /** The new requirement's title; left out, derived from the statement. */
  title?: string;
  why: string;
  origin: Readonly<{
    kind: "human" | "agent";
    ref?: string;
    approved_by?: string;
  }>;
  firmness?: "firm" | "default" | "exploratory";
  rests_on?: readonly string[];
  dropsReason?: string;
  keep?: readonly Edge[];
  plannedFacts?: readonly SupersedePlannedFact[];
  approvedPlanHash?: string;
  dryRun?: boolean;
}>;

/** A link the plan moves from the old requirement to the new one. */
export type MovedLink = Readonly<{
  type: string;
  from: string;
  to: string;
  movedTo: Edge;
}>;

export type SupersedeReport = Readonly<{
  version: typeof SUPERSEDE_PLAN_NOTE;
  from: string;
  to: string;
  firmness: string;
  movedLinks: readonly MovedLink[];
  keptLinks: readonly Edge[];
  /** Links to the old requirement the plan neither moves nor keeps. */
  unresolvedReferences: readonly Edge[];
  /** Moved links and scenarios to confirm against the new statement. */
  reviewRequired: readonly Readonly<{
    id: string;
    kind: string;
    reason: string;
  }>[];
  factsCloned: readonly Readonly<{
    from: string;
    to: string;
    claimKey: string;
  }>[];
  /** Clauses of the new statement no fact grounds yet. */
  openSlots: readonly Readonly<{ claimKey: string; clause: string }>[];
  /** Old facts whose clause the new statement no longer holds. */
  factsNotCarried: readonly Readonly<{ id: string; claimKey: string }>[];
  testsToReprove: readonly Readonly<{
    testId: string;
    receipts: number;
    unboundClaims: readonly string[];
  }>[];
  proofSymbolsNamedAfter: readonly string[];
  sourceTags: ReferenceInventory["sourceTags"];
  documentMentions: ReferenceInventory["documentMentions"];
  notes: readonly string[];
}>;

export type SupersedePlan = CompilePlanV1 &
  Readonly<{ supersede: SupersedeReport }>;

const MOVABLE_IN = new Set(["implements", "validates", "guards"]);
const FACT_LINKS = new Set([
  "requires_property",
  "requires_predicate",
  "requires_rule",
  "constrains",
]);
const COPIED_OUT = new Set(["depends_on"]);
const MOVED_OUT = new Set(["specified_by", "verified_by"]);
const RETIRED = new Set(["closed", "retired", "deprecated", "archived"]);

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function sha(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

function key(edge: Edge): string {
  return `${edge.type}\0${edge.from}\0${edge.to}`;
}

function refuse(message: string, rule: string): KbRejection {
  return new KbRejection("VALIDATION_FAILED", message, [
    { rule, field: "supersede" },
  ]);
}

function readIfExists(absolute: string): string | undefined {
  try {
    return readFileSync(absolute).toString();
  } catch {
    return undefined;
  }
}

async function entityOf(
  context: OperationContext,
  id: string,
): Promise<Entity | undefined> {
  const prolog = context.prolog ?? (await context.ensureProlog?.());
  if (prolog === undefined)
    throw new Error("Supersede needs a KB store; run it in a Kibi workspace");
  const type = entityTypeOfId(id);
  const found = (
    await loadEntities(prolog, {
      id,
      ...(type === "symbol" ? {} : { type: type as never }),
    })
  )[0];
  return found;
}

/** Facts and tests are named by the old requirement's edges; load each once. */
async function loadAll(
  context: OperationContext,
  ids: Iterable<string>,
): Promise<Map<string, Entity>> {
  const loaded = new Map<string, Entity>();
  for (const id of [...new Set(ids)].sort()) {
    const entity = await entityOf(context, id);
    if (entity !== undefined) loaded.set(id, entity);
  }
  return loaded;
}

function tagsOf(entity: Entity): string[] {
  return Array.isArray(entity.tags)
    ? entity.tags.filter((tag): tag is string => typeof tag === "string")
    : [];
}

/** Where a fact kind links from the requirement. */
function factLinkType(fact: Entity): string | undefined {
  switch (fact.fact_kind) {
    case "property_value":
      return "requires_property";
    case "predicate":
      return "requires_predicate";
    case "rule":
      return "requires_rule";
    case "subject":
      return "constrains";
    default:
      return undefined;
  }
}

const CLONE_OMITTED = new Set([
  "id",
  "type",
  "source",
  "origin",
  "created_at",
  "updated_at",
  "recorded_at",
]);

function cloneFactId(factId: string, to: string): string {
  return `${factId}-${sha(`${factId}\0${to}`).slice(0, 8)}`;
}

function cloneFactProperties(
  fact: Entity,
  to: string,
): Record<string, unknown> {
  const properties: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(fact)) {
    if (!CLONE_OMITTED.has(name)) properties[name] = value;
  }
  properties.text_ref = to;
  properties.status = "active";
  return properties;
}

function allEdgesOf(inventory: ReferenceInventory): InventoryEdge[] {
  return [...inventory.edges];
}

type TestStep = {
  id: string;
  properties: Record<string, unknown>;
  relationships: Edge[];
};

/**
 * A firm rule is the person's: replacing it, or giving its replacement firm
 * firmness, needs the person's words as a human origin with a ref, whatever
 * firmness the call sends. Throws the refusal when they are missing.
 */
export function refuseFirmWithoutHumanWords(input: {
  from: string;
  to: string;
  oldFirmness: string | undefined;
  firmness: string;
  origin: { kind: string; ref?: string };
}): void {
  const { from, to, oldFirmness, firmness, origin } = input;
  if (
    (oldFirmness === "firm" || firmness === "firm") &&
    (origin.kind !== "human" || !origin.ref)
  )
    throw refuse(
      oldFirmness === "firm"
        ? `kb_supersede: ${from} is firm, a rule the person set, so replacing it needs the person's words: send origin {"kind":"human","ref":"<their words>"}. Only the person can change a firm rule.`
        : `kb_supersede: ${to} is firm, a rule the person set, so it needs the person's words: send origin {"kind":"human","ref":"<their words>"}. Only the person can change a firm rule.`,
      "firm_without_human_words",
    );
}

/**
 * The reason the replacement records: the caller's own, with the reason of
 * the requirement it replaces carried after it, unless the person's words
 * drop it (`dropsReason`). Says which in `notes`; refuses a reason that
 * neither carries nor drops what was recorded.
 */
export async function carryReplacedReason(args: {
  input: SupersedeInput;
  origin: Record<string, unknown>;
  notes: string[];
  prolog: NonNullable<OperationContext["prolog"]>;
  workspaceRoot: string;
}): Promise<string> {
  const { input, origin, notes, prolog, workspaceRoot: root } = args;
  const { from, to } = input;
  const reasons = await supersedeReasons(
    {
      type: "req",
      id: to,
      properties: { origin },
      why: input.why,
      relationships: [{ type: "supersedes", from: to, to: from }],
      ...(input.dropsReason === undefined
        ? {}
        : { dropsReason: input.dropsReason }),
    } as UpsertInput,
    { prolog, workspaceRoot: root },
  );
  const why =
    reasons.gaps.length > 0
      ? carriedReason(input.why, reasons.gaps)
      : input.why;
  if (reasons.gaps.length > 0)
    notes.push(
      `The reason of ${reasons.gaps.map((gap) => gap.id).join(", ")} is carried onto ${to}'s reason: a replaced decision does not end why it was made.`,
    );
  if (reasons.dropped.length > 0)
    notes.push(droppedReasonNote(to, reasons.dropped, text(input.dropsReason)));
  return why;
}

/**
 * Build the supersede plan for `input` against the workspace and the store.
 * Throws a refusal for an input no plan can honour (the old requirement is
 * closed or superseded, the new id exists, a firm rule has no human words);
 * everything else comes back as a plan whose status says whether it applies.
 */
export async function buildSupersedePlan(
  input: SupersedeInput,
  context: OperationContext,
): Promise<SupersedePlan> {
  const prolog = context.prolog ?? (await context.ensureProlog?.());
  if (prolog === undefined)
    throw new Error("Supersede needs a KB store; run it in a Kibi workspace");
  const root = context.workspaceRoot;
  const { from, to } = input;
  if (from === to)
    throw refuse(`kb_supersede: ${to} cannot supersede itself.`, "same_id");
  const old = (await loadEntities(prolog, { id: from, type: "req" }))[0];
  if (old === undefined)
    throw refuse(
      `kb_supersede: ${from} is not a requirement in this KB; nothing to supersede.`,
      "from_missing",
    );
  if (RETIRED.has(text(old.status)))
    throw refuse(
      `kb_supersede: ${from} is already ${text(old.status)}; supersede the requirement that is current instead.`,
      "from_closed",
    );
  const superseders = await prolog.query(
    `findall(F, kb_relationship(supersedes, F, '${from.replace(/'/g, "\\'")}'), Fs)`,
  );
  if (
    superseders.success &&
    /\[\s*[^\]\s]/.test(String(superseders.bindings.Fs ?? ""))
  )
    throw refuse(
      `kb_supersede: ${from} is already superseded (${String(superseders.bindings.Fs)}); supersede the requirement that replaced it instead.`,
      "from_superseded",
    );
  const existing = await entityOf(context, to);
  if (
    existing !== undefined ||
    readIfExists(path.join(root, ".kb", "requirements", `${to}.md`)) !==
      undefined
  )
    throw refuse(
      `kb_supersede: ${to} already exists; pick a fresh id for the new requirement.`,
      "to_exists",
    );
  // A firm rule is the person's: replacing it, or lowering its firmness in
  // the replacement, needs their words whatever firmness the call sends.
  const oldFirmness = effectiveFirmness("req", old.firmness, old.origin);
  const firmness = input.firmness ?? oldFirmness ?? "default";
  const origin = {
    kind: input.origin.kind,
    ...(text(input.origin.ref) !== "" ? { ref: text(input.origin.ref) } : {}),
    ...(input.origin.approved_by !== undefined
      ? { approved_by: input.origin.approved_by }
      : {}),
  };
  refuseFirmWithoutHumanWords({ from, to, oldFirmness, firmness, origin });

  const inventory = inventoryRequirementReferences(root, from);
  const edges = allEdgesOf(inventory);
  const keep = new Set((input.keep ?? []).map(key));
  const notes: string[] = [];
  const diagnostics: string[] = [];

  // The new requirement's own clauses decide which facts carry over.
  const clauses = extractSemanticClauses(input.statement);
  const clauseKeys = new Set(clauses.map((clause) => clause.claim_key));

  const outgoing = edges.filter((edge) => edge.direction === "out");
  const incoming = edges.filter((edge) => edge.direction === "in");

  // Facts: clone those whose clause is unchanged; list the rest as slots.
  const factEdges = outgoing.filter((edge) => FACT_LINKS.has(edge.type));
  const facts = await loadAll(
    context,
    factEdges.map((edge) => edge.to),
  );
  const steps: PlanStep[] = [];
  const factSteps: PlanStep[] = [];
  const newLinks: Edge[] = [];
  const factsCloned: { from: string; to: string; claimKey: string }[] = [];
  const factsNotCarried: { id: string; claimKey: string }[] = [];
  const grounded = new Set<string>();
  for (const edge of factEdges) {
    const fact = facts.get(edge.to);
    if (fact === undefined) continue;
    const linkType = edge.type;
    if (fact.fact_kind === "subject") {
      newLinks.push({ type: linkType, from: to, to: fact.id as string });
      continue;
    }
    const claimKey = text(fact.claim_key);
    if (claimKey !== "" && clauseKeys.has(claimKey)) {
      const clone = cloneFactId(fact.id as string, to);
      factSteps.push({
        type: "fact",
        id: clone,
        properties: cloneFactProperties(fact, to),
        relationships: [],
      });
      newLinks.push({ type: linkType, from: to, to: clone });
      factsCloned.push({ from: fact.id as string, to: clone, claimKey });
      grounded.add(claimKey);
    } else {
      factsNotCarried.push({ id: fact.id as string, claimKey });
    }
  }
  for (const planned of input.plannedFacts ?? []) {
    factSteps.push({
      type: "fact",
      id: planned.id,
      properties: planned.properties,
      relationships: planned.relationships ?? [],
      ...(planned.document === undefined
        ? {}
        : {
            document: inWorkspace(context.workspaceRoot, planned.document),
          }),
    });
    const linkType = factLinkType(planned.properties as Entity);
    if (linkType !== undefined)
      newLinks.push({ type: linkType, from: to, to: planned.id });
    const claim = text((planned.properties as Entity).claim_key);
    if (claim !== "") grounded.add(claim);
  }
  const openSlots = clauses
    .filter((clause) => !grounded.has(clause.claim_key))
    .map((clause) => ({ claimKey: clause.claim_key, clause: clause.text }));
  if (openSlots.length > 0)
    notes.push(
      `${openSlots.length} clause(s) of the new statement have no fact yet; ground them with kb_model (mode requirement) after applying, or send plannedFacts and plan again.`,
    );

  // Links to the old requirement: moved, kept, or unresolved.
  const moved: MovedLink[] = [];
  const kept: Edge[] = [];
  const unresolved: Edge[] = [];
  const retractions: Edge[] = [];
  const stepRelations = new Map<string, Edge[]>();
  const addRelation = (owner: string, edge: Edge): void => {
    stepRelations.set(owner, [...(stepRelations.get(owner) ?? []), edge]);
  };
  const manifestMoves: ManifestRetarget[] = [];
  const unreachable: string[] = [];
  const documentEdges: Edge[] = [];
  const reviewRequired: { id: string; kind: string; reason: string }[] = [];
  const retarget = (edge: InventoryEdge, movedTo: Edge): void => {
    moved.push({ type: edge.type, from: edge.from, to: edge.to, movedTo });
    retractions.push({ type: edge.type, from: edge.from, to: edge.to });
    addRelation(movedTo.from, movedTo);
    for (const place of edge.declaredIn) {
      if (/^\.kb\/relationships\//.test(place.path)) continue;
      if (/^\.kb\/symbols\.ya?ml$/.test(place.path))
        manifestMoves.push({
          symbolId: edge.from,
          type: edge.type,
          from: edge.to,
          to: movedTo.to,
        });
      else if (/\.mdx?$/i.test(place.path))
        documentEdges.push({ type: edge.type, from: edge.from, to: edge.to });
      else
        unreachable.push(
          `${edge.type} ${edge.from} -> ${edge.to} is declared in ${place.path}${place.line === undefined ? "" : `:${place.line}`}, which kb_supersede does not rewrite; remove it there (kibi delete with the relationship) and plan again`,
        );
    }
  };
  for (const edge of incoming) {
    if (keep.has(key(edge))) {
      kept.push({ type: edge.type, from: edge.from, to: edge.to });
      continue;
    }
    if (edge.type === "supersedes") continue;
    if (MOVABLE_IN.has(edge.type)) {
      retarget(edge, { type: edge.type, from: edge.from, to });
      reviewRequired.push({
        id: edge.from,
        kind: edge.type,
        reason: `${edge.type} link moved from ${from} to ${to}: confirm the ${entityTypeOfId(edge.from)} still does what ${to} says`,
      });
      continue;
    }
    unresolved.push({ type: edge.type, from: edge.from, to: edge.to });
  }
  for (const edge of outgoing) {
    if (FACT_LINKS.has(edge.type) || edge.type === "supersedes") continue;
    if (keep.has(key(edge))) {
      kept.push({ type: edge.type, from: edge.from, to: edge.to });
      continue;
    }
    if (MOVED_OUT.has(edge.type)) {
      retarget(edge, { type: edge.type, from: to, to: edge.to });
      if (edge.type === "specified_by")
        reviewRequired.push({
          id: edge.to,
          kind: "scenario",
          reason: `scenario re-pointed from ${from} to ${to}: confirm it still specifies what ${to} says`,
        });
      continue;
    }
    if (COPIED_OUT.has(edge.type)) {
      newLinks.push({ type: edge.type, from: to, to: edge.to });
      continue;
    }
    notes.push(
      `${edge.type} ${from} -> ${edge.to} stays on ${from} and is not carried to ${to}; add it with kb_upsert if ${to} needs it.`,
    );
  }
  for (const edge of unresolved)
    diagnostics.push(
      `${edge.type} ${edge.from} -> ${from} is still current and kb_supersede does not know where to move it: name it in keep, or remove or re-point it, then plan again.`,
    );
  for (const message of unreachable) diagnostics.push(message);

  // Tests: re-pointed links, and the proof fields that name the old claims.
  const newClaimKeys = new Set(clauses.map((clause) => clause.claim_key));
  const testSteps: TestStep[] = [];
  const testsToReprove: {
    testId: string;
    receipts: number;
    unboundClaims: string[];
  }[] = [];
  const movedTests = new Set(
    moved
      .filter(
        (link) =>
          entityTypeOfId(
            link.movedTo.from === to ? link.movedTo.to : link.movedTo.from,
          ) === "test",
      )
      .map((link) =>
        link.movedTo.from === to ? link.movedTo.to : link.movedTo.from,
      ),
  );
  const storedTests = await loadAll(context, movedTests);
  for (const evidence of inventory.tests) {
    if (!movedTests.has(evidence.testId)) continue;
    const stored = storedTests.get(evidence.testId);
    const unbound = evidence.claimBindings.filter(
      (claim) => !newClaimKeys.has(claim),
    );
    const properties: Record<string, unknown> = {};
    if (unbound.length > 0 && stored !== undefined) {
      const contract = (stored.proof_contract ?? {}) as Record<string, unknown>;
      const proves = (
        Array.isArray(contract.proves) ? contract.proves : []
      ).filter((claim) => !unbound.includes(String(claim)));
      if (proves.length === 0)
        diagnostics.push(
          `${evidence.testId} proves only claims that ${to} changes (${unbound.join(", ")}); give it proves for the new claims with kb_upsert, or name its link in keep.`,
        );
      else properties.proof_contract = { ...contract, proves };
    }
    testSteps.push({
      id: evidence.testId,
      properties,
      relationships: [],
    });
    testsToReprove.push({
      testId: evidence.testId,
      receipts: evidence.receipts,
      unboundClaims: unbound,
    });
  }
  for (const testId of movedTests) {
    if (!testsToReprove.some((row) => row.testId === testId))
      testsToReprove.push({ testId, receipts: 0, unboundClaims: [] });
  }

  // The new requirement, with the reason, the origin and what it rests on.
  const why = await carryReplacedReason({
    input,
    origin,
    notes,
    prolog,
    workspaceRoot: root,
  });
  if (wordCount(why) < MIN_WHY_CHANGED_WORDS)
    throw whyTooShortRefusal({
      replaced: from,
      replacement: to,
      why,
      dropped: input.dropsReason !== undefined,
    });
  const statementBody = `${input.statement.trim()}\n\n## Why this changed\n\n${why.trim()}\n`;
  const derived = deriveTitle(input.statement);
  const title = input.title?.trim() ?? derived.title;
  const long = titleLongWarning(to, title);
  if (long !== undefined) notes.push(long);
  else if (input.title === undefined && derived.shortened)
    notes.push(
      `The title of ${to} is the statement shortened to "${derived.title}". If that does not name the rule, send title with this call.`,
    );
  let newRequirement: UpsertInput = {
    type: "req",
    id: to,
    properties: {
      title,
      status: "open",
      firmness,
      ...(text(old.priority) !== "" ? { priority: old.priority } : {}),
      ...(text(old.required_evidence) !== ""
        ? { required_evidence: old.required_evidence }
        : {}),
      ...(input.rests_on !== undefined
        ? { rests_on: [...input.rests_on] }
        : {}),
      origin,
      tags: tagsOf(old).filter((tag) => !tag.startsWith("historical-status:")),
    },
    why,
    document: { body: statementBody },
    relationships: [{ type: "supersedes", from: to, to: from }],
    ...(input.dropsReason === undefined
      ? {}
      : { dropsReason: input.dropsReason }),
  };
  newRequirement = await withRequirementCapture(newRequirement, context);
  const carried = await carrySupersededAssumptions(newRequirement, prolog);
  newRequirement = carried.input;
  notes.push(...carried.notes);
  const newRequirementRelations = [
    ...(newRequirement.relationships ?? []),
    ...newLinks,
    ...(stepRelations.get(to) ?? []),
  ];
  steps.push(...factSteps);
  steps.push({
    type: "req",
    id: to,
    properties: newRequirement.properties,
    relationships: dedupe(newRequirementRelations),
    ...(newRequirement.document === undefined
      ? {}
      : { document: newRequirement.document }),
  });
  steps.push({
    type: "req",
    id: from,
    properties: {
      title: text(old.title),
      status: "closed",
      tags: [
        ...new Set([...tagsOf(old), "historical-status:superseded"]),
      ].sort(),
    },
    relationships: [],
  });
  const ownerIds = [
    ...new Set([...stepRelations.keys()].filter((id) => id !== to)),
  ].sort();
  const owners = await loadAll(context, ownerIds);
  for (const id of ownerIds) {
    const test = testSteps.find((row) => row.id === id);
    const stored = owners.get(id);
    steps.push({
      type: entityTypeOfId(id),
      id,
      properties: test?.properties ?? {},
      relationships: dedupe(stepRelations.get(id) ?? []),
    });
    if (stored === undefined)
      diagnostics.push(
        `${id} is named by a link to ${from} but is not in the store; sync the KB and plan again.`,
      );
  }

  // Byte-exact source writes: relationship shards and the symbol manifest.
  const sourceWrites: SourceWritePlan[] = [];
  const sourceHashes: Record<string, string | null> = {};
  const kbRoot = path.join(root, ".kb");
  const shardPlan = planRelationshipShardRemovals(kbRoot, retractions);
  const writes = new Map<string, { before: string; after: string }>();
  for (const [shardPath, after] of shardPlan.bodies) {
    const before = readFileSync(shardPath).toString();
    if (before !== after)
      writes.set(path.relative(root, shardPath).split(path.sep).join("/"), {
        before,
        after,
      });
  }
  if (manifestMoves.length > 0) {
    const manifest = ".kb/symbols.yaml";
    const before = readIfExists(path.join(root, manifest));
    if (before !== undefined) {
      const result = retargetManifestRelationships(before, manifestMoves);
      if (result.moved.length > 0)
        writes.set(manifest, { before, after: result.body });
    }
  }
  // Edges an authored document declares itself leave that document too; the
  // document still takes its own step (a closed status, a moved link).
  const documentPaths = new Set<string>();
  if (documentEdges.length > 0) {
    const preflight = await preflightRelationshipRemovals(
      documentEdges,
      context,
    );
    for (const message of preflight.errors) diagnostics.push(message);
    for (const [relative, patch] of preflight.sourcePatches) {
      writes.set(relative, { before: patch.before, after: patch.after });
      documentPaths.add(relative);
    }
  }
  for (const [relative, change] of [...writes].sort(([a], [b]) =>
    a.localeCompare(b),
  )) {
    sourceWrites.push({
      path: relative,
      mode: "write",
      beforeHash: sha(change.before),
      afterHash: sha(change.after),
      body: change.after,
      ...(documentPaths.has(relative) ? { renderSteps: true } : {}),
    });
  }
  for (const file of [
    inventory.entityFile,
    ...inventory.tests
      .filter((row) => movedTests.has(row.testId))
      .map((row) => row.path),
  ]) {
    if (file === null) continue;
    const bytes = readIfExists(path.join(root, file));
    sourceHashes[file] = bytes === undefined ? null : sha(bytes);
  }

  // Validate every step together, then stage the whole plan once.
  const statusResult = await executeStatus({}, context);
  const status = statusResult.structuredContent;
  if (!status)
    throw new Error("kb_supersede: status query returned no payload");
  const workspace = await readWorkspaceSnapshot(context);
  if (!workspace.available) throw new Error(workspace.error);
  const now = context.clock();
  const previewContext: OperationContext = {
    ...context,
    prolog,
    sourceFirst: false as const,
    clock: () => now,
  };
  let contradictionAnalysis: CompilePlanV1["contradictionAnalysis"] = {
    outcome: "no_conflict",
    witnesses: [],
  };
  if (diagnostics.length === 0) {
    try {
      await validatePlanSteps(
        steps.map((step) => step as unknown as UpsertInput),
        previewContext,
      );
      const staged = parseWhatIfAnalysis(
        (await prolog.query(planWhatIfGoal(steps, now, retractions))).bindings
          .JsonString,
      );
      if (staged === null) {
        diagnostics.push(
          "the staged plan's contradiction analysis could not be read",
        );
      } else {
        const blocking = staged.introduced.filter(isBlockingWitness);
        contradictionAnalysis = {
          outcome: blocking.length > 0 ? "conflict" : "no_conflict",
          witnesses: staged.introduced,
          introduced: staged.introduced,
          removed: staged.removed,
          unchanged: staged.unchanged,
        };
        for (const witness of blocking)
          diagnostics.push(
            `the plan would introduce a contradiction: ${witness.reason || witness.requirements.join("/")}`,
          );
      }
    } catch (error) {
      diagnostics.push(error instanceof Error ? error.message : String(error));
    }
  }

  const report: SupersedeReport = {
    version: SUPERSEDE_PLAN_NOTE,
    from,
    to,
    firmness,
    movedLinks: moved,
    keptLinks: kept,
    unresolvedReferences: unresolved,
    reviewRequired,
    factsCloned,
    openSlots,
    factsNotCarried,
    testsToReprove: testsToReprove.sort((a, b) =>
      a.testId.localeCompare(b.testId),
    ),
    proofSymbolsNamedAfter: [
      ...new Set(inventory.tests.flatMap((row) => row.proofSymbolsNamedAfter)),
    ].sort(),
    sourceTags: inventory.sourceTags,
    documentMentions: inventory.documentMentions,
    notes,
  };
  const body = {
    version: "kibi.compile-plan.v1" as const,
    status:
      diagnostics.length === 0 ? ("ready" as const) : ("blocked" as const),
    expected: {
      branch: status.branch,
      kbSnapshotId: status.snapshotId,
      workspaceSnapshot: workspace.snapshot.hash,
      sourceHashes,
    },
    target: {
      mode: "create" as const,
      requirementId: to,
      selectionReason: `supersedes ${from}`,
    },
    discovery: { candidates: [], abstained: true },
    propositions: [],
    contradictionAnalysis,
    proposals: [],
    steps,
    sourceWrites,
    retractions: retractions.sort((a, b) => key(a).localeCompare(key(b))),
    diagnostics,
    supersede: report,
  };
  return {
    ...body,
    planHash: compilePlanHash(body as unknown as Record<string, unknown>),
  } as unknown as SupersedePlan;
}

/**
 * The planned document with its path as the workspace names it. The plan hash
 * covers the path, so one file written with backslashes, `./` or as an absolute
 * path must give one plan, and a path outside the workspace is refused before a
 * plan offers to write it.
 */
function inWorkspace(
  workspaceRoot: string,
  document: NonNullable<UpsertInput["document"]>,
): NonNullable<UpsertInput["document"]> {
  if (document.path === undefined) return document;
  const root = path.resolve(workspaceRoot);
  const sent = path.isAbsolute(document.path)
    ? document.path
    : document.path.replaceAll("\\", "/");
  // An absolute path outside the workspace stays one that climbs out of it.
  const inside = path.isAbsolute(sent) ? path.relative(root, sent) : sent;
  return {
    ...document,
    path: path
      .relative(root, resolveContainedSourcePath(root, inside))
      .replaceAll(path.sep, "/"),
  };
}

function dedupe(edges: readonly Readonly<Record<string, unknown>>[]): Edge[] {
  const seen = new Set<string>();
  const rows: Edge[] = [];
  for (const edge of edges) {
    const row = {
      type: String(edge.type),
      from: String(edge.from),
      to: String(edge.to),
    };
    if (seen.has(key(row))) continue;
    seen.add(key(row));
    rows.push(row);
  }
  return rows.sort((a, b) => key(a).localeCompare(key(b)));
}
