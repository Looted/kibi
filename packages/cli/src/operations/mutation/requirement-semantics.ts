import { KbRejection } from "../../cli-errors.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import { analyzeSemanticAdvisorInput } from "../semantic-advisor/analyze-prose.js";
import {
  type SemanticInventoryBoundaryResult,
  type SemanticRelationship,
  semanticInventoryContract,
  storedClaimKey,
  validateSemanticInventoryBoundary,
} from "../semantic-advisor/ingestion-boundary.js";
import {
  carriesSemanticLedger,
  claimEntityNoun,
  isRecord,
  semanticSourceOf,
  statesClaims,
  stringValue,
} from "../semantic-advisor/shared.js";
import {
  type StoredEntityLookup,
  storedEntityLookup,
} from "./stored-entity.js";
import type { StagedUpsertState, UpsertInput } from "./types.js";
import { isPartialSemanticInventory } from "./validation.js";

/** The fields that make up a requirement's proposition ledger. */
const SEMANTIC_CONTRACT_FIELDS = [
  "semantic_text",
  "semantic_clauses",
  "semantic_inventory",
  "semantic_inventory_version",
  "semantic_source_field",
  "semantic_source_hash",
  "logic_claims",
] as const;

/** Prose a requirement's semantic source can be read from besides semantic_text. */
const PROSE_FIELDS = ["title", "text_ref"] as const;

/** Stored prose a relationship-only update may leave out. */
const PRESERVED_PROSE_FIELDS = ["text_ref"] as const;

function suppliesSemanticContract(
  properties: Readonly<Record<string, unknown>>,
): boolean {
  return Object.keys(properties).some(
    (key) => key.startsWith("semantic_") || key === "logic_claims",
  );
}

async function storedRequirement(
  input: UpsertInput,
  lookup: StoredEntityLookup,
  staged: StagedUpsertState | undefined,
): Promise<Readonly<Record<string, unknown>> | undefined> {
  // An earlier step of the same plan that writes this entity is its history.
  const planned = staged?.entities.get(input.id);
  if (planned !== undefined)
    return planned.type === input.type ? planned : undefined;
  return (await lookup.entity()) ?? undefined;
}

/**
 * kb_upsert on an existing requirement that changes neither its prose nor its
 * proposition ledger keeps the stored ledger. A payload that adds a
 * relationship (for example `specified_by`) and carries no `semantic_*` or
 * `logic_claims` field, and no `title` or `text_ref` that differs from the
 * stored value, is merged over the stored semantic contract (and the stored
 * `text_ref` it omits) before validation. When the stored ledger reads its
 * prose from `semantic_text`, a changed `title` or `text_ref` is merged the
 * same way, since neither is the prose: the authored file keeps its ledger,
 * and the store must not lose the claims and subjects it records. The
 * proposition-complete check then runs against the merged requirement, which
 * is also what the write records. A payload that supplies any ledger field or
 * changes the prose is validated exactly as given.
 */
export async function withStoredRequirementSemantics(
  input: UpsertInput,
  prolog: Pick<PrologPort, "query">,
  staged?: StagedUpsertState,
  lookup: StoredEntityLookup = storedEntityLookup(prolog, input.id, input.type),
): Promise<UpsertInput> {
  if (!statesClaims(input.type)) return input;
  const properties = input.properties ?? {};
  if (suppliesSemanticContract(properties)) return input;
  const stored = await storedRequirement(input, lookup, staged);
  if (stored === undefined) return input;
  // Title and text_ref are prose only while they are the semantic source.
  // Once the stored ledger reads semantic_text, changing either (renaming the
  // requirement, or clearing a text_ref whose file is gone) changes no
  // proposition: the authored file keeps its ledger, so the store must too.
  const readsSemanticText =
    stored.semantic_source_field === "semantic_text" &&
    stringValue(stored.semantic_text).length > 0;
  if (
    !readsSemanticText &&
    PROSE_FIELDS.some(
      (field) =>
        properties[field] !== undefined && properties[field] !== stored[field],
    )
  )
    return input;
  const preserved: Record<string, unknown> = {};
  for (const field of [
    ...SEMANTIC_CONTRACT_FIELDS,
    ...PRESERVED_PROSE_FIELDS,
  ]) {
    if (stored[field] !== undefined) preserved[field] = stored[field];
  }
  // Only a recorded ledger is kept. A stored `semantic_text` alone (derived
  // from the body at sync) is not one, and merging it would turn a payload
  // that is valid as sent into one the ingestion boundary rejects.
  if (
    stored.semantic_inventory_version === undefined ||
    !Array.isArray(stored.semantic_inventory)
  )
    return input;
  return { ...input, properties: { ...preserved, ...properties } };
}

/** Stored fields that decide how sync reads a requirement's propositions. */
const BOUNDARY_FIELDS = [
  "status",
  "title",
  "text_ref",
  ...SEMANTIC_CONTRACT_FIELDS,
] as const;

function boundaryOf(
  input: UpsertInput,
  properties: Readonly<Record<string, unknown>>,
  relationships: readonly SemanticRelationship[],
): SemanticInventoryBoundaryResult {
  const payload = { type: input.type, id: input.id, properties };
  const { receipt } = analyzeSemanticAdvisorInput({
    payload: { ...payload, relationships },
  });
  return validateSemanticInventoryBoundary(payload, relationships, receipt);
}

/**
 * An update to a stored requirement is judged as its authored file will read
 * afterwards: the stored status, prose and proposition ledger with the
 * payload's fields on top (the source writer keeps every front matter key the
 * payload leaves out and states the stored `semantic_text`). A payload such
 * as `{status: "closed"}` passes the check on its own fields, yet the file it
 * leaves is a current requirement whose prose has no inventory, which sync
 * then refuses. Such a write is refused here with the error sync would give.
 *
 * A requirement that was already current with the same prose and no complete
 * inventory is legacy content sync keeps accepting, so a write that changes
 * neither keeps working. A write that makes the requirement current, or
 * changes the prose sync checks, must carry the complete inventory.
 *
 * A requirement the store does not hold (its file failed the last sync, or
 * was written since) is judged by the rule sync applies to that file: it
 * keeps the legacy treatment only when the last sync recorded the file as
 * legacy content or as having compiled with the same prose.
 */
export async function assertStoredRequirementBoundary(
  input: UpsertInput,
  relationships: readonly SemanticRelationship[],
  prolog: Pick<PrologPort, "query">,
  staged?: StagedUpsertState,
  lookup: StoredEntityLookup = storedEntityLookup(prolog, input.id, input.type),
): Promise<void> {
  if (!statesClaims(input.type)) return;
  const stored = await storedRequirement(input, lookup, staged);
  if (stored === undefined) return;
  const before: Record<string, unknown> = {};
  for (const field of BOUNDARY_FIELDS) {
    // Leaving an absent field out keeps the analyzed payload as authored.
    // rationale: an undefined field changes no boundary decision; only the
    // advisor's internal receipt hash sees the extra key.
    // Stryker disable next-line ConditionalExpression
    if (stored[field] !== undefined) before[field] = stored[field];
  }
  const written = { ...before, ...(input.properties ?? {}) };
  const after = boundaryOf(input, written, relationships);
  if (after.errors.length === 0) return;
  if (lookup.keepsSemanticBaseline !== undefined) {
    if (
      !carriesSemanticLedger(written) &&
      lookup.keepsSemanticBaseline(after.sourceHash)
    )
      return;
  } else {
    const previous = boundaryOf(input, before, relationships);
    if (previous.applicable && previous.sourceHash === after.sourceHash) return;
  }
  throw new KbRejection(
    "INCOMPLETE_PROPOSITIONS",
    `Proposition-complete ingestion failed: ${input.id} would be written as a current ${claimEntityNoun(input.type)} without a complete proposition inventory (${after.errors.join("; ")}). Leave semantic_inventory_version, semantic_source_field, semantic_source_hash and logic_claims out of this kb_upsert so Kibi derives them from the prose, sending semantic_inventory entries ({claim_key, status, subjects}) only for the claims you classify, or retire the ${claimEntityNoun(input.type)} through a superseding one instead.`,
  );
}

/**
 * The fields of the inventory contract that follow from the prose alone. A
 * write that sends one of them is judged exactly as sent; the entries of
 * semantic_inventory also carry the writer's judgment, so sending them alone
 * still lets Kibi derive the rest.
 */
export const CONTRACT_FIELDS = [
  "semantic_inventory_version",
  "semantic_source_field",
  "semantic_source_hash",
  "logic_claims",
] as const;

/** One claim of an inventory the server filled in, as the result reports it. */
export type ServerInventoryEntry = Readonly<{
  claim_key: string;
  role: string;
  status: string;
  claim_text: string;
  /**
   * For a claim recorded `missing`: the advisor's reading (ambiguous or
   * ontology_gap), for the writer to confirm in a later write.
   */
  advisor_status?: string;
}>;

/** Proposition roles that carry context, not a checkable claim. */
const CONTEXT_ROLES = new Set(["rationale", "example", "subjective"]);

const GROUNDING_RELATIONSHIPS = new Set([
  "requires_property",
  "requires_predicate",
  "requires_rule",
]);

/** How often `claim` occurs in `prose`, overlaps counted, and the first place. */
/** Spans a refusal names rather than leaving the writer to count them. */
const MAX_NAMED_SPANS = 4;

function occurrences(prose: string, claim: string): number[] {
  const places: number[] = [];
  let at = prose.indexOf(claim);
  while (at !== -1) {
    places.push(at);
    at = prose.indexOf(claim, at + 1);
  }
  return places;
}

/**
 * An inventory entry that quotes its claim_text and gives no span gets the
 * UTF-8 span of that text in the prose the inventory describes, the write's
 * over the stored one. Text the prose states another number of times than
 * once names no one span, so the write is refused. The span is then judged
 * like a sent one.
 */
export async function withClaimSpans(
  input: UpsertInput,
  stored: () => Promise<Readonly<Record<string, unknown>> | null | undefined>,
): Promise<Readonly<{ input: UpsertInput; filled: readonly string[] }>> {
  const entries: unknown = input.properties?.semantic_inventory;
  const unplaced = (entry: unknown): entry is { claim_text: string } =>
    isRecord(entry) &&
    entry.span === undefined &&
    stringValue(entry.claim_text) !== "";
  if (
    // The two types whose schema takes an inventory.
    (input.type !== "req" && input.type !== "adr") ||
    !Array.isArray(entries) ||
    !entries.some(unplaced)
  )
    return { input, filled: [] };
  const source = semanticSourceOf({
    properties: { ...(await stored()), ...input.properties },
  });
  const filled: string[] = [];
  const problems: string[] = [];
  const placed = entries.map((entry, index) => {
    if (!unplaced(entry)) return entry;
    const places = occurrences(source.text, entry.claim_text);
    const spans = places.map((at) => {
      const start = Buffer.byteLength(source.text.slice(0, at));
      return { start, end: start + Buffer.byteLength(entry.claim_text) };
    });
    const [span, second] = spans;
    if (span === undefined || second !== undefined) {
      // A few places can be named; more are the writer's to count.
      const named =
        // rationale: one place is a span, so here the count is never 1.
        // Stryker disable next-line EqualityOperator
        spans.length > 1 && spans.length <= MAX_NAMED_SPANS
          ? ` (${spans.map((one) => JSON.stringify(one)).join(" or ")})`
          : "";
      problems.push(
        `semantic_inventory[${index}] has no span, and its claim_text occurs ${spans.length} times in ${source.field}${named}`,
      );
      return entry;
    }
    filled.push(`semantic_inventory[${index}].span`);
    return { ...entry, span };
  });
  if (problems.length > 0)
    throw new KbRejection(
      "VALIDATION_FAILED",
      `${problems.join("; ")}: Kibi derives a span only from text the prose states once. Send the span {start, end} in UTF-8 bytes of the place the claim means; where you choose the claim_text yourself, quoting text the prose states once also works.`,
      [{ rule: "required", field: "semantic_inventory.*.span" }],
    );
  return {
    input: {
      ...input,
      properties: { ...input.properties, semantic_inventory: placed },
    } as UpsertInput,
    filled,
  };
}

/** The record entries of an inventory, by claim key. */
function entriesByClaimKey(
  inventory: unknown,
): Map<string, Record<string, unknown>> {
  const entries = new Map<string, Record<string, unknown>>();
  if (!Array.isArray(inventory)) return entries;
  for (const entry of inventory) {
    if (isRecord(entry)) entries.set(stringValue(entry.claim_key), entry);
  }
  return entries;
}

/** The claim keys the requirement's grounding links name, as far as known. */
async function groundedClaimKeys(
  id: string,
  relationships: readonly SemanticRelationship[],
  prolog: Pick<PrologPort, "query">,
  staged: StagedUpsertState | undefined,
): Promise<Set<string>> {
  const keys = new Set<string>();
  for (const relationship of relationships) {
    if (
      relationship.from !== id ||
      !GROUNDING_RELATIONSHIPS.has(stringValue(relationship.type))
    )
      continue;
    const target = stringValue(relationship.to);
    const planned = staged?.entities.get(target);
    // An empty key names no claim, so it is kept like any other.
    if (planned !== undefined) {
      if (planned.type === "fact") keys.add(stringValue(planned.claim_key));
      continue;
    }
    try {
      keys.add(await storedClaimKey(prolog as PrologPort, target));
    } catch {
      // A target that does not exist yet is reported by the grounding
      // check; it grounds no claim here.
    }
  }
  return keys;
}

/**
 * A write whose entries are valid only over the stored ledger (full entries
 * sent without the semantic_text they were read from, as a step built from
 * the stored inventory sends them) is written with the stored ledger fields
 * it leaves out, which is how its authored file reads afterwards.
 */
function withStoredLedger(
  input: UpsertInput,
  recorded: Readonly<Record<string, unknown>>,
): { input: UpsertInput; applied: readonly ServerInventoryEntry[] } {
  const own = input.properties ?? {};
  const kept: Record<string, unknown> = {};
  for (const field of SEMANTIC_CONTRACT_FIELDS)
    if (own[field] === undefined && recorded[field] !== undefined)
      kept[field] = recorded[field];
  const properties = { ...kept, ...own };
  const inventory = [properties.semantic_inventory].flat().filter(isRecord);
  return {
    input: { ...input, properties },
    applied: inventory.map((entry) => ({
      claim_key: stringValue(entry.claim_key),
      role: stringValue(entry.role),
      status: stringValue(entry.status),
      claim_text: stringValue(entry.claim_text),
    })),
  };
}

/**
 * A requirement write that sends none of the inventory fields gets the
 * contract the semantic advisor derives for its prose, instead of a
 * rejection that prints that contract for the caller to send back. Each
 * claim is `modeled` when one of the write's grounding links names its
 * claim_key, else it keeps the status (and subjects) the stored ledger gave
 * it, else the advisor's own status (an ambiguity or ontology gap stays
 * explicit; an advisor `modeled` without a grounding link becomes
 * `missing`). Every check then runs on the filled write as on a sent one, so
 * a link that grounds no claim is still refused. A write that sends any
 * inventory field is judged exactly as sent.
 */
export async function withServerSemanticInventory(
  sent: UpsertInput,
  input: UpsertInput,
  relationships: readonly SemanticRelationship[],
  prolog: Pick<PrologPort, "query">,
  staged?: StagedUpsertState,
  lookup: StoredEntityLookup = storedEntityLookup(prolog, input.id, input.type),
): Promise<{ input: UpsertInput; applied?: readonly ServerInventoryEntry[] }> {
  if (!statesClaims(input.type)) return { input };
  const sentProperties = sent.properties ?? {};
  if (
    CONTRACT_FIELDS.some((field) => sentProperties[field] !== undefined) ||
    (sentProperties.semantic_inventory !== undefined &&
      !Array.isArray(sentProperties.semantic_inventory))
  )
    return { input };
  // The payload's own entries carry the writer's judgment about a claim (its
  // status and subjects), keyed by claim_key.
  const sentEntries = entriesByClaimKey(sentProperties.semantic_inventory);
  const own = input.properties ?? {};
  const partial = isPartialSemanticInventory(sentProperties.semantic_inventory);
  const alone = boundaryOf(input, own, relationships);
  if (!partial && alone.applicable && alone.errors.length === 0)
    return { input };
  const stored = await storedRequirement(input, lookup, staged);
  const recorded: Record<string, unknown> = {};
  for (const field of BOUNDARY_FIELDS) {
    if (stored?.[field] !== undefined) recorded[field] = stored[field];
  }
  const written = boundaryOf(input, { ...recorded, ...own }, relationships);
  if (!written.applicable) return { input };
  // Partial entries are completed below from the prose; full ones that are
  // valid over the stored ledger are written with it.
  if (written.errors.length === 0 && !partial)
    return withStoredLedger(input, recorded);
  // The ledger is derived from the prose the write leaves on record: the
  // stored prose under the payload's own fields, without any ledger field,
  // since the derived contract replaces them all.
  const prose: Record<string, unknown> = {};
  for (const field of ["status", ...PROSE_FIELDS, "semantic_text"] as const) {
    if (stored?.[field] !== undefined) prose[field] = stored[field];
  }
  Object.assign(prose, own);
  // Stored clauses still split the prose only while that prose is unchanged.
  if (
    prose.semantic_clauses === undefined &&
    stored?.semantic_clauses !== undefined &&
    prose.semantic_text === stored.semantic_text
  )
    prose.semantic_clauses = stored.semantic_clauses;
  // The payload can send no other ledger field here (it would be judged as
  // sent), and its own inventory entries are read through sentEntries.
  const { semantic_inventory: _ownEntries, ...properties } = prose;
  const payload = { type: input.type, id: input.id, properties };
  const { receipt } = analyzeSemanticAdvisorInput({
    payload: { ...payload, relationships },
  });

  const grounded = await groundedClaimKeys(
    input.id,
    relationships,
    prolog,
    staged,
  );
  const storedEntries = entriesByClaimKey(stored?.semantic_inventory);
  const stated = new Set(receipt.propositions.map((p) => p.claim_key));
  const unstated = [...sentEntries.keys()].filter((key) => !stated.has(key));
  if (unstated.length > 0)
    throw new KbRejection(
      "INCOMPLETE_PROPOSITIONS",
      `Proposition-complete ingestion failed: semantic_inventory names claim key(s) ${unstated.join(", ")} that the prose of ${input.id} does not state, so the entries were written for other prose. Send semantic_inventory entries only for the claim keys kb_model mode analyze returns for the current prose, or omit semantic_inventory to have Kibi derive it.`,
      [
        {
          rule: "semantic_inventory_unstated_claim",
          field: "semantic_inventory",
        },
      ],
    );
  const seed = receipt.propositions.map((proposition) => {
    const own = sentEntries.get(proposition.claim_key);
    const previous = storedEntries.get(proposition.claim_key);
    const ownStatus = stringValue(own?.status);
    const previousStatus = stringValue(previous?.status);
    // The writer's own status stands as sent, so a `modeled` without a
    // grounding link is refused below instead of silently downgraded.
    const status = ownStatus
      ? ownStatus
      : grounded.has(proposition.claim_key)
        ? "modeled"
        : previousStatus && previousStatus !== "modeled"
          ? previousStatus
          : CONTEXT_ROLES.has(proposition.role)
            ? proposition.status
            : // Nobody classified this claim: `missing` says so. The
              // advisor's ambiguity or ontology-gap guess is a hint the
              // result reports, never a judgment recorded for the writer.
              "missing";
    const subjects = Array.isArray(own?.subjects)
      ? own.subjects
      : Array.isArray(previous?.subjects)
        ? previous.subjects
        : undefined;
    // The contract keeps subjects only when there are some.
    return { claim_key: proposition.claim_key, status, subjects };
  });
  const contract = semanticInventoryContract(
    { ...payload, properties: { ...properties, semantic_inventory: seed } },
    receipt,
  );
  const filled: UpsertInput = {
    ...input,
    properties: { ...properties, ...contract },
  };
  const advised = new Map(
    receipt.propositions.map((p) => [p.claim_key, p.status] as const),
  );
  const applied = (
    contract.semantic_inventory as readonly Record<string, unknown>[]
  ).map((entry) => {
    const key = stringValue(entry.claim_key);
    const status = stringValue(entry.status);
    const hint = stringValue(advised.get(key));
    return {
      claim_key: key,
      role: stringValue(entry.role),
      status,
      claim_text: stringValue(entry.claim_text),
      ...(status === "missing" &&
      (hint === "ambiguous" || hint === "ontology_gap")
        ? { advisor_status: hint }
        : {}),
    };
  });
  return { input: filled, applied };
}
