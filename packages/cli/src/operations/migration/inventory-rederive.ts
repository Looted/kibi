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

import { createHash } from "node:crypto";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";
import { type YAMLMap, type YAMLSeq, parseDocument } from "yaml";
import { commitInventoryDemand } from "../../commands/sync/inventory-demand.js";
import {
  type ExtractedEntity,
  type ExtractedRelationship,
  extractFromMarkdown,
  extractFromMarkdownString,
} from "../../extractors/markdown.js";
import { readAllShards } from "../../relationships/shards.js";
import { KB_PATHS } from "../../utils/kb-paths.js";
import { parseYaml as loadYaml } from "../../utils/yaml-frontmatter.js";
import { analyzeSemanticAdvisorInput } from "../semantic-advisor/analyze-prose.js";
import { validateSemanticInventoryBoundary } from "../semantic-advisor/ingestion-boundary.js";
import {
  SEMANTIC_INVENTORY_VERSION,
  carriesSemanticLedger,
  claimEntityNoun,
  semanticSourceOf,
  underInventoryBoundary,
} from "../semantic-advisor/shared.js";
import type { SemanticProposition } from "../semantic-advisor/types.js";
import {
  listLaneMarkdownFiles,
  readText,
  sliceFrontmatter,
  writeFileAtomically,
} from "./kb-sources.js";

/**
 * Re-derive a requirement's stored semantic inventory with the current
 * semantic advisor.
 *
 * An advisor upgrade can split or classify prose differently than the
 * version that wrote a requirement's inventory, and proposition-complete
 * ingestion then rejects the requirement on sync. Re-derivation keeps what
 * the author established and never invents logic:
 *
 * - a claim whose claim_key and claim_text still match keeps its status, so
 *   a `modeled` claim stays modeled and its grounding links still apply;
 * - a new or changed claim is unresolved (the advisor's own non-modeled
 *   status, `missing` when the advisor would call it modeled), never
 *   `modeled`;
 * - roles and spans follow the current advisor; logic_claims lists exactly
 *   the assertive claims; semantic_source_hash is recomputed from the prose.
 *
 * Re-derivation is unsafe, and left to a person, when a modeled claim would
 * disappear or turn into context while a logical grounding link still points
 * at it, or when the result would still fail ingestion.
 */

const CONTEXT_ROLES = new Set(["rationale", "example", "subjective"]);
const GROUNDING_RELATIONSHIPS = new Set([
  "requires_property",
  "requires_predicate",
  "requires_rule",
]);
const UNRESOLVED_STATUSES = new Set(["ambiguous", "ontology_gap"]);

type InventoryEntry = {
  claim_key: string;
  claim_text: string;
  role: string;
  status: string;
  span: { start: number; end: number };
  semantic_key?: string;
  reason?: string;
  subjects?: string[];
};

/** What re-derivation changed for one claim. */
export type InventoryClaimChange = Readonly<{
  claim_key: string;
  change:
    | "kept"
    | "role_changed"
    | "span_changed"
    | "new_unresolved"
    | "new_modeled"
    | "new_context"
    | "now_unresolved"
    | "now_context"
    | "dropped";
  before?: Readonly<{ role: string; status: string }>;
  after?: Readonly<{ role: string; status: string }>;
}>;

export type InventoryRederivationSummary = Readonly<{
  keptModeled: number;
  roleChanges: number;
  newlyUnresolved: number;
  droppedClaims: number;
  downgradedModeled: number;
}>;

/** The re-derived inventory contract written to the requirement. */
export type InventoryContract = Readonly<{
  semantic_inventory_version: string;
  semantic_source_field: string;
  semantic_source_hash: string;
  semantic_inventory: readonly InventoryEntry[];
  logic_claims: readonly string[];
}>;

export type InventoryRederivation = Readonly<{
  requirementId: string;
  /** The type of that entity: `req`, or `adr` for an ADR with a ledger. */
  entityType: string;
  path: string;
  /** Ingestion errors the stored inventory produces today. */
  errors: readonly string[];
  /**
   * True when the requirement states no inventory contract at all: the
   * ledger is derived from its prose (as kb_upsert derives it) instead of
   * re-derived from a stored one.
   */
  derived: boolean;
  safe: boolean;
  /** Why re-derivation is left to a person (empty when safe). */
  reasons: readonly string[];
  summary: InventoryRederivationSummary;
  changes: readonly InventoryClaimChange[];
  contract: InventoryContract;
  /** SHA-256 of the canonical re-derived contract; the apply step re-checks it. */
  contractHash: string;
  /**
   * Grounding links (requires_*) whose target no longer grounds a modeled
   * claim of the re-derived inventory. Empty for a safe re-derivation.
   */
  orphanedGrounding: readonly OrphanedGroundingLink[];
  /**
   * True when an unsafe re-derivation passes ingestion once exactly the
   * orphaned grounding links are removed from the requirement's front
   * matter. A person approves that explicitly; it is never automatic.
   */
  rederivableByDroppingGrounding: boolean;
}>;

/** A grounding link the re-derived inventory no longer supports. */
export type OrphanedGroundingLink = Readonly<{
  type: string;
  target: string;
  /** The target fact's claim_key; null when it declares none. */
  claimKey: string | null;
  /** Declared in the requirement's front matter `links` (not a shard). */
  inFrontMatter: boolean;
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function storedInventory(entity: ExtractedEntity): InventoryEntry[] {
  const raw = entity.semantic_inventory;
  if (!Array.isArray(raw)) return [];
  return raw.filter(isRecord).map((entry) => {
    const span = isRecord(entry.span) ? entry.span : {};
    return {
      claim_key: text(entry.claim_key),
      claim_text: text(entry.claim_text),
      role: text(entry.role),
      status: text(entry.status),
      span: {
        start: typeof span.start === "number" ? span.start : -1,
        end: typeof span.end === "number" ? span.end : -1,
      },
      ...(typeof entry.semantic_key === "string"
        ? { semantic_key: entry.semantic_key }
        : {}),
      ...(typeof entry.reason === "string" ? { reason: entry.reason } : {}),
      ...(Array.isArray(entry.subjects)
        ? {
            subjects: entry.subjects.filter(
              (subject): subject is string => typeof subject === "string",
            ),
          }
        : {}),
    };
  });
}

/** Lazily resolves grounding fact ids to their claim_key. */
class FactClaimIndex {
  private byId: Map<string, string | undefined> | undefined;
  constructor(private readonly workspaceRoot: string) {}

  claimKey(factId: string): string | undefined {
    const direct = path.join(
      this.workspaceRoot,
      KB_PATHS.lanes.facts,
      `${factId}.md`,
    );
    try {
      const result = extractFromMarkdown(direct);
      if (result.entity.id === factId) return result.entity.claim_key;
    } catch {
      // Fall back to the full index: the file stem may differ from the id.
    }
    if (this.byId === undefined) {
      this.byId = new Map();
      for (const file of listLaneMarkdownFiles(this.workspaceRoot, ["facts"])) {
        try {
          const { entity } = extractFromMarkdown(file.absolutePath);
          this.byId.set(entity.id, entity.claim_key);
        } catch {
          // Unreadable facts are reported by sync, not here.
        }
      }
    }
    return this.byId.get(factId);
  }
}

function relationshipsFor(
  id: string,
  extracted: readonly ExtractedRelationship[],
  shards: readonly ExtractedRelationship[],
): ExtractedRelationship[] {
  const unique = new Map<string, ExtractedRelationship>();
  for (const relationship of [...extracted, ...shards]) {
    if (relationship.from !== id) continue;
    unique.set(relationshipKey(relationship), relationship);
  }
  return [...unique.values()];
}

function unresolvedStatus(proposition: SemanticProposition): string {
  return UNRESOLVED_STATUSES.has(proposition.status)
    ? proposition.status
    : "missing";
}

function rederive(
  stored: readonly InventoryEntry[],
  propositions: readonly SemanticProposition[],
  grounded: ReadonlySet<string | undefined> | null,
): {
  inventory: InventoryEntry[];
  changes: InventoryClaimChange[];
  contextReasons: string[];
} {
  const storedByKey = new Map(stored.map((entry) => [entry.claim_key, entry]));
  const carried = new Set<string>();
  const inventory: InventoryEntry[] = [];
  const changes: InventoryClaimChange[] = [];
  const contextReasons: string[] = [];
  for (const proposition of propositions) {
    const candidate = storedByKey.get(proposition.claim_key);
    const previous =
      candidate !== undefined && candidate.claim_text === proposition.claim_text
        ? candidate
        : undefined;
    const context = CONTEXT_ROLES.has(proposition.role);
    let status: string;
    let change: InventoryClaimChange["change"];
    let semanticKey: string | undefined;
    if (previous === undefined) {
      // A requirement that states no ledger gets the one kb_upsert derives:
      // a claim a grounding link already names is modeled, any other
      // assertive claim nobody classified is `missing`.
      const groundedClaim = grounded?.has(proposition.claim_key) === true;
      status = context
        ? "nonlogical"
        : groundedClaim
          ? "modeled"
          : grounded === null
            ? unresolvedStatus(proposition)
            : "missing";
      change = context
        ? "new_context"
        : groundedClaim
          ? "new_modeled"
          : "new_unresolved";
    } else {
      carried.add(previous.claim_key);
      if (context) {
        status = "nonlogical";
        if (previous.status === "modeled") {
          contextReasons.push(
            `modeled claim ${previous.claim_key} is now classified as context (${proposition.role}); its grounding cannot stay`,
          );
        }
        change = previous.status === "nonlogical" ? "kept" : "now_context";
      } else if (previous.status === "nonlogical") {
        status = unresolvedStatus(proposition);
        change = "now_unresolved";
      } else {
        status = previous.status;
        change = "kept";
        if (status === "modeled") semanticKey = previous.semantic_key;
      }
      if (change === "kept" && previous.role !== proposition.role) {
        change = "role_changed";
      } else if (
        change === "kept" &&
        (previous.span.start !== proposition.span.start ||
          previous.span.end !== proposition.span.end)
      ) {
        change = "span_changed";
      }
    }
    const reason =
      previous !== undefined && previous.status === status
        ? previous.reason
        : proposition.reason;
    inventory.push({
      claim_key: proposition.claim_key,
      claim_text: proposition.claim_text,
      role: proposition.role,
      status,
      span: { start: proposition.span.start, end: proposition.span.end },
      ...(semanticKey !== undefined ? { semantic_key: semanticKey } : {}),
      ...(status !== "modeled" && reason !== undefined ? { reason } : {}),
      // A claim keeps the subjects it was anchored to while it stays
      // unmodeled; a modeled claim takes them from its grounding fact.
      ...(status !== "modeled" &&
      previous?.subjects !== undefined &&
      previous.subjects.length > 0
        ? { subjects: previous.subjects }
        : {}),
    });
    changes.push({
      claim_key: proposition.claim_key,
      change,
      ...(previous !== undefined
        ? { before: { role: previous.role, status: previous.status } }
        : {}),
      after: { role: proposition.role, status },
    });
  }
  for (const entry of stored) {
    if (carried.has(entry.claim_key)) continue;
    changes.push({
      claim_key: entry.claim_key,
      change: "dropped",
      before: { role: entry.role, status: entry.status },
    });
  }
  return { inventory, changes, contextReasons };
}

function summarize(
  changes: readonly InventoryClaimChange[],
  inventory: readonly InventoryEntry[],
): InventoryRederivationSummary {
  return {
    keptModeled: inventory.filter((entry) => entry.status === "modeled").length,
    roleChanges: changes.filter(
      (change) =>
        change.before !== undefined &&
        change.after !== undefined &&
        change.before.role !== change.after.role,
    ).length,
    newlyUnresolved: changes.filter(
      (change) =>
        change.change === "new_unresolved" ||
        change.change === "now_unresolved",
    ).length,
    droppedClaims: changes.filter((change) => change.change === "dropped")
      .length,
    downgradedModeled: changes.filter(
      (change) =>
        change.before?.status === "modeled" &&
        change.after?.status !== "modeled",
    ).length,
  };
}

/** How an apply refusal names the planned entity: `Requirement X` or `ADR X`. */
function entityLabel(plan: InventoryRederivation): string {
  const noun = claimEntityNoun(plan.entityType);
  return `${noun === "ADR" ? "ADR" : "Requirement"} ${plan.requirementId}`;
}

function planOne(
  workspaceRoot: string,
  relativePath: string,
  entity: ExtractedEntity,
  extracted: readonly ExtractedRelationship[],
  shards: readonly ExtractedRelationship[],
  facts: FactClaimIndex,
  demand: (relativePath: string, sourceHash: string) => boolean,
): InventoryRederivation | null {
  if (!underInventoryBoundary(entity.type, entity)) return null;
  const derived = !carriesSemanticLedger(entity);
  const relationships = relationshipsFor(entity.id, extracted, shards);
  const payload = {
    type: entity.type,
    id: entity.id,
    properties: entity as unknown as Record<string, unknown>,
    relationships,
  };
  const receipt = analyzeSemanticAdvisorInput({ payload }).receipt;
  const before = validateSemanticInventoryBoundary(
    payload,
    relationships,
    receipt,
  );
  if (!before.applicable || before.errors.length === 0) return null;
  // A requirement that states no contract is derived only when kibi sync
  // would refuse it; one sync already accepts keeps its legacy treatment.
  if (derived && !demand(relativePath, before.sourceHash)) return null;

  const stored = storedInventory(entity);
  const grounded = derived
    ? new Set(
        relationships
          .filter((relationship) =>
            GROUNDING_RELATIONSHIPS.has(relationship.type),
          )
          .map((relationship) => facts.claimKey(relationship.to)),
      )
    : null;
  const { inventory, changes, contextReasons } = rederive(
    stored,
    receipt.propositions,
    grounded,
  );
  const contract: InventoryContract = {
    semantic_inventory_version: SEMANTIC_INVENTORY_VERSION,
    semantic_source_field: semanticSourceOf(payload).field,
    semantic_source_hash: before.sourceHash,
    semantic_inventory: inventory,
    logic_claims: inventory
      .filter((entry) => !CONTEXT_ROLES.has(entry.role))
      .map((entry) => entry.claim_key),
  };
  const reasons = contextReasons;

  const modeledKeys: (string | undefined)[] = inventory
    .filter((entry) => entry.status === "modeled")
    .map((entry) => entry.claim_key);
  const declared = new Set(extracted.map(relationshipKey));
  const orphanedGrounding: OrphanedGroundingLink[] = [];
  for (const relationship of relationships) {
    if (!GROUNDING_RELATIONSHIPS.has(relationship.type)) continue;
    const claimKey = facts.claimKey(relationship.to);
    if (modeledKeys.includes(claimKey)) continue;
    orphanedGrounding.push({
      type: relationship.type,
      target: relationship.to,
      claimKey: claimKey ?? null,
      inFrontMatter: declared.has(relationshipKey(relationship)),
    });
    reasons.push(
      claimKey === undefined
        ? `grounding target ${relationship.to} (${relationship.type}) declares no claim_key`
        : changes.some(
              (change) =>
                change.claim_key === claimKey && change.change === "dropped",
            )
          ? `grounded claim ${claimKey} no longer exists in the current advisor's inventory`
          : `grounded claim ${claimKey} is not a modeled claim of the re-derived inventory`,
    );
  }

  const nextProperties = {
    ...(entity as unknown as Record<string, unknown>),
    ...contract,
  };
  const nextPayload = { ...payload, properties: nextProperties };
  const after = validateSemanticInventoryBoundary(
    nextPayload,
    relationships,
    analyzeSemanticAdvisorInput({ payload: nextPayload }).receipt,
  );
  for (const error of after.errors) {
    reasons.push(`re-derived inventory would still fail ingestion: ${error}`);
  }
  const orphaned = new Set(
    orphanedGrounding.map((link) =>
      relationshipKey({ type: link.type, from: entity.id, to: link.target }),
    ),
  );
  const rederivableByDroppingGrounding =
    orphanedGrounding.length > 0 &&
    // A target without claim_key may ground something else (a property
    // value, for example); only links to a claim that is no longer modeled
    // are dropped, and only from the requirement's own front matter.
    orphanedGrounding.every(
      (link) => link.inFrontMatter && link.claimKey !== null,
    ) &&
    validateSemanticInventoryBoundary(
      nextPayload,
      relationships.filter(
        (relationship) => !orphaned.has(relationshipKey(relationship)),
      ),
      analyzeSemanticAdvisorInput({ payload: nextPayload }).receipt,
    ).errors.length === 0;

  return {
    requirementId: entity.id,
    entityType: entity.type,
    path: relativePath,
    errors: before.errors,
    derived,
    safe: reasons.length === 0,
    reasons: [...new Set(reasons)],
    summary: summarize(changes, inventory),
    changes,
    contract,
    contractHash: createHash("sha256")
      .update(canonicalJson(contract))
      .digest("hex"),
    orphanedGrounding,
    rederivableByDroppingGrounding,
  };
}

function relationshipKey(
  relationship: Pick<ExtractedRelationship, "type" | "from" | "to">,
): string {
  return `${relationship.type}\u0000${relationship.from}\u0000${relationship.to}`;
}

function readShardRelationships(
  workspaceRoot: string,
): ExtractedRelationship[] {
  try {
    return readAllShards(path.join(workspaceRoot, ".kb")).map(
      ({ type, from, to }) => ({ type, from, to }),
    );
  } catch {
    // Malformed shards fail sync with their own diagnostic.
    // rationale: relationshipsFor keeps only relationships from the requirement, so a placeholder entry here is filtered out unseen.
    // Stryker disable next-line ArrayDeclaration
    return [];
  }
}

/**
 * Every current requirement whose stored inventory contract no longer matches
 * the current semantic advisor, with its re-derived contract. Read-only;
 * reports all of them instead of stopping at the first. `onlyId` limits the
 * scan to one requirement.
 */
export function planInventoryRederivation(
  workspaceRoot: string,
  onlyId?: string,
  options: Readonly<{
    /**
     * Whether an inventory is demanded of a requirement that states none
     * (given its path and semantic source hash). Defaults to what kibi sync
     * demands by the current branch store's sync cache, plus any
     * requirement HEAD does not contain yet, which the staged gate judges.
     */
    demand?: (relativePath: string, sourceHash: string) => boolean;
    /**
     * Plan as if the requirement had this status: a requirement whose status
     * is outside the current vocabulary is not validated, so its drift only
     * shows once the status is mapped.
     */
    status?: string;
  }> = {},
): InventoryRederivation[] {
  const shards = readShardRelationships(workspaceRoot);
  const facts = new FactClaimIndex(workspaceRoot);
  const plans: InventoryRederivation[] = [];
  // Read the sync cache once, and only when a requirement states no contract.
  let cachedDemand: ReturnType<typeof commitInventoryDemand> | undefined;
  const demand =
    options.demand ??
    ((relativePath: string, sourceHash: string) => {
      cachedDemand ??= commitInventoryDemand(workspaceRoot);
      return cachedDemand(relativePath, sourceHash);
    });
  const files = listLaneMarkdownFiles(workspaceRoot, ["requirements", "adr"]);
  // The canonical file stem is the id; fall back to every file otherwise.
  const preferred = files.filter(
    (file) => path.basename(file.relativePath, ".md") === onlyId,
  );
  for (const file of preferred.length > 0 ? preferred : files) {
    let result: ReturnType<typeof extractFromMarkdown>;
    try {
      result = extractFromMarkdown(file.absolutePath);
    } catch {
      continue;
    }
    if (onlyId !== undefined && result.entity.id !== onlyId) continue;
    const plan = planOne(
      workspaceRoot,
      file.relativePath,
      options.status === undefined
        ? result.entity
        : { ...result.entity, status: options.status },
      result.relationships,
      shards,
      facts,
      demand,
    );
    if (plan !== null) plans.push(plan);
  }
  return plans;
}

/**
 * Rewrite the inventory contract keys of one requirement's frontmatter and
 * confirm every other frontmatter field reads back unchanged.
 */
function rewriteContract(
  content: string,
  contract: InventoryContract,
  dropLinks: readonly Readonly<{ type: string; target: string }>[] = [],
): string | null {
  const slice = sliceFrontmatter(content);
  if (slice === null) return null;
  const document = parseDocument(slice.text);
  if (document.errors.length > 0) return null;
  const current: unknown = document.toJS();
  if (!isRecord(current)) return null;
  const dropped = (link: unknown): boolean =>
    isRecord(link) &&
    dropLinks.some(
      (drop) => drop.type === link.type && drop.target === link.target,
    );
  // rationale: front matter without a links list has nothing to drop; a placeholder entry is never a dropped link, so only the count check below sees it.
  // Stryker disable next-line ArrayDeclaration
  const links: unknown[] = Array.isArray(current.links) ? current.links : [];
  const keptLinks = links.filter((link) => !dropped(link));
  if (links.length - keptLinks.length !== dropLinks.length) return null;
  // Delete from the end so the remaining indexes stay valid.
  for (const [index, link] of [...links.entries()].reverse()) {
    if (dropped(link)) document.deleteIn(["links", index]);
  }
  if (dropLinks.length > 0 && keptLinks.length === 0) document.delete("links");
  const flowSpan = (span: InventoryEntry["span"]) => {
    const node = document.createNode(span) as { flow?: boolean };
    node.flow = true;
    return node;
  };
  // The schema rejects an empty logic_claims list; a requirement with no
  // assertive claim omits it.
  const written: Record<string, unknown> = {
    ...contract,
    logic_claims:
      contract.logic_claims.length > 0 ? contract.logic_claims : undefined,
  };
  for (const [key, value] of Object.entries(written)) {
    if (isDeepStrictEqual(current[key], value)) continue;
    if (value === undefined) {
      document.delete(key);
      continue;
    }
    const previous = current[key];
    if (
      key === "semantic_inventory" &&
      Array.isArray(previous) &&
      previous.length === contract.semantic_inventory.length &&
      contract.semantic_inventory.every(
        (entry, index) =>
          isRecord(previous[index]) &&
          previous[index].claim_key === entry.claim_key,
      )
    ) {
      // Same claims in the same order: edit only the fields that changed so
      // untouched entries keep their exact formatting.
      contract.semantic_inventory.forEach((entry, index) => {
        const old = previous[index] as Record<string, unknown>;
        const fields = new Set([...Object.keys(old), ...Object.keys(entry)]);
        for (const field of fields) {
          const next = (entry as Record<string, unknown>)[field];
          if (isDeepStrictEqual(old[field], next)) continue;
          if (next === undefined) {
            document.deleteIn([key, index, field]);
          } else {
            document.setIn(
              [key, index, field],
              field === "span" ? flowSpan(entry.span) : next,
            );
          }
        }
      });
      continue;
    }
    const node = document.createNode(value);
    if (key === "semantic_inventory") {
      for (const item of (node as unknown as YAMLSeq<YAMLMap>).items) {
        (item.get("span", true) as unknown as YAMLMap).flow = true;
      }
    }
    document.set(key, node);
  }
  let rendered = document.toString({
    lineWidth: 0,
    flowCollectionPadding: false,
  });
  if (slice.eol === "\r\n") rendered = rendered.replace(/\r?\n/g, "\r\n");
  try {
    const before = loadYaml(slice.text) as Record<string, unknown>;
    const after = loadYaml(rendered) as Record<string, unknown>;
    for (const key of new Set([
      ...Object.keys(before),
      ...Object.keys(after),
    ])) {
      const expected =
        key in contract
          ? written[key]
          : key === "links" && dropLinks.length > 0
            ? keptLinks.length > 0
              ? keptLinks
              : undefined
            : before[key];
      if (!isDeepStrictEqual(after[key], expected)) return null;
    }
  } catch {
    return null;
  }
  return `${slice.prefix}${rendered}${slice.suffix}`;
}

export type InventoryRederivationOutcome = Readonly<{
  requirementId: string;
  path: string;
  outcome: "rederived" | "unchanged";
  summary?: InventoryRederivationSummary;
}>;

/**
 * Apply the safe re-derivation of one requirement. When `expectedContractHash`
 * is given (the migration plan's evidence), the current re-derivation must
 * still produce exactly that contract. A requirement that no longer drifts is
 * left unchanged, so repeated runs are no-ops.
 */
export function applyInventoryRederivation(
  workspaceRoot: string,
  requirementId: string,
  expectedContractHash?: string,
): InventoryRederivationOutcome {
  // The scan is limited to this id, so it yields at most this requirement.
  const [plan] = planInventoryRederivation(workspaceRoot, requirementId);
  if (plan === undefined) {
    return { requirementId, path: "", outcome: "unchanged" };
  }
  if (!plan.safe) {
    throw new Error(
      `${entityLabel(plan)} cannot be re-derived automatically: ${plan.reasons.join("; ")}`,
    );
  }
  if (
    expectedContractHash !== undefined &&
    plan.contractHash !== expectedContractHash
  ) {
    throw new Error(
      `${entityLabel(plan)} changed since planning; rerun kibi migrate and approve the new plan.`,
    );
  }
  const absolute = path.join(workspaceRoot, plan.path);
  const content = readText(absolute);
  const next =
    content === null ? null : rewriteContract(content, plan.contract);
  if (next === null) {
    throw new Error(
      `${entityLabel(plan)}: the re-derived inventory could not be written without changing other frontmatter fields.`,
    );
  }
  // The written requirement must now pass ingestion exactly as sync sees it.
  const reread = extractFromMarkdownString(next, absolute);
  if (reread.entity.semantic_source_hash !== plan.contract.semantic_source_hash)
    throw new Error(
      `${entityLabel(plan)}: re-derived inventory did not read back.`,
    );
  writeFileAtomically(absolute, next);
  return {
    requirementId,
    path: plan.path,
    outcome: "rederived",
    summary: plan.summary,
  };
}

function linkKeys(
  links: readonly Readonly<{ type: string; target: string }>[],
): string {
  return JSON.stringify(
    links.map((link) => `${link.type}\u0000${link.target}`).sort(),
  );
}

/**
 * Apply an unsafe re-derivation a person approved: write the re-derived
 * contract and remove exactly `expectedDrops`, the orphaned grounding links
 * the plan listed, from the requirement's front matter. The current plan must
 * still produce the approved contract hash and the same orphaned links, and
 * the rewritten requirement must pass ingestion before anything is written;
 * the grounding facts themselves are left alone.
 */
export function applyInventoryRederivationDroppingGrounding(
  workspaceRoot: string,
  requirementId: string,
  expectedContractHash: string,
  expectedDrops: readonly Readonly<{ type: string; target: string }>[],
): InventoryRederivationOutcome {
  // The scan is limited to this id, so it yields at most this requirement.
  const [plan] = planInventoryRederivation(workspaceRoot, requirementId);
  if (
    plan === undefined ||
    !plan.rederivableByDroppingGrounding ||
    plan.contractHash !== expectedContractHash ||
    linkKeys(plan.orphanedGrounding) !== linkKeys(expectedDrops)
  ) {
    throw new Error(
      `Requirement ${requirementId} changed since planning; rerun kibi migrate and approve the new plan.`,
    );
  }
  const absolute = path.join(workspaceRoot, plan.path);
  const content = readText(absolute);
  const next =
    content === null
      ? null
      : rewriteContract(content, plan.contract, plan.orphanedGrounding);
  if (next === null) {
    throw new Error(
      `${entityLabel(plan)}: the re-derived inventory and the dropped grounding links could not be written without changing other frontmatter fields.`,
    );
  }
  // Fail closed: the rewritten requirement must pass ingestion as sync sees it.
  const reread = extractFromMarkdownString(next, absolute);
  const remaining = planOne(
    workspaceRoot,
    plan.path,
    reread.entity,
    reread.relationships,
    readShardRelationships(workspaceRoot),
    new FactClaimIndex(workspaceRoot),
    // rationale: the rewrite always writes semantic_inventory_version, so the
    // rewritten requirement states a contract and planOne never asks whether
    // an inventory is demanded of it; any answer here is the same.
    // Stryker disable next-line ArrowFunction,BooleanLiteral
    () => false,
  );
  if (remaining !== null) {
    throw new Error(
      `${entityLabel(plan)}: the rewrite would still fail ingestion (${remaining.errors.join("; ")}); nothing was written.`,
    );
  }
  writeFileAtomically(absolute, next);
  return {
    requirementId,
    path: plan.path,
    outcome: "rederived",
    summary: plan.summary,
  };
}

/** Apply every safe re-derivation; unsafe ones are returned untouched. */
export function applySafeInventoryRederivations(workspaceRoot: string): {
  rederived: InventoryRederivationOutcome[];
  manual: InventoryRederivation[];
} {
  const plans = planInventoryRederivation(workspaceRoot);
  const rederived: InventoryRederivationOutcome[] = [];
  for (const plan of plans.filter((candidate) => candidate.safe)) {
    rederived.push(
      applyInventoryRederivation(
        workspaceRoot,
        plan.requirementId,
        plan.contractHash,
      ),
    );
  }
  return { rederived, manual: plans.filter((candidate) => !candidate.safe) };
}
