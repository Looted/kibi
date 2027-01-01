import type { RejectionIssue } from "@getkibi/agent-core/usage-telemetry";

import { KbRejection } from "../../cli-errors.js";
import { escapeAtom } from "../../prolog/codec.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import { semanticClaimKey } from "./clauses.js";
import { legacyPropositionRoles } from "./proposition-role.js";
import {
  type Payload,
  SEMANTIC_INVENTORY_VERSION,
  claimEntityNoun,
  isHoldingAdrStatus,
  isRecord,
  propertiesOf,
  semanticSourceHash,
  semanticSourceOf,
  statesClaims,
  stringValue,
  underInventoryBoundary,
} from "./shared.js";
import type { SemanticAdvisorReceipt, SemanticProposition } from "./types.js";

const CURRENT_REQUIREMENT_STATUSES = new Set([
  "open",
  "in_progress",
  "closed",
  "active",
  "approved",
]);
const CONTEXT_ROLES = new Set(["rationale", "example", "subjective"]);
const LOGICAL_RELATIONSHIPS = new Set([
  "requires_property",
  "requires_predicate",
  "requires_rule",
]);

export interface SemanticInventoryBoundaryResult {
  readonly applicable: boolean;
  readonly errors: readonly string[];
  readonly sourceHash: string;
}

export type SemanticRelationship = Readonly<{
  type?: unknown;
  from?: unknown;
  to?: unknown;
}>;

// A stored role matches when it is the advisor's current role or, for an
// assertive proposition, a role an earlier advisor assigned to the same text.
function roleMatchesAdvisor(
  role: string,
  expected: SemanticProposition,
): boolean {
  if (role === expected.role) return true;
  return (
    !CONTEXT_ROLES.has(expected.role) &&
    (legacyPropositionRoles(expected.claim_text) as readonly string[]).includes(
      role,
    )
  );
}

function inventoryOf(payload: Payload): readonly Record<string, unknown>[] {
  const raw = propertiesOf(payload).semantic_inventory;
  return Array.isArray(raw) ? raw.filter(isRecord) : [];
}

function exactSpanText(
  source: string,
  span: Readonly<Record<string, unknown>>,
): string | null {
  // Number.isInteger also refuses anything that is not a number.
  if (!Number.isInteger(span.start) || !Number.isInteger(span.end)) return null;
  const start = span.start as number;
  const end = span.end as number;
  if (start < 0 || end <= start) return null;
  const bytes = Buffer.from(source, "utf8");
  if (end > bytes.length) return null;
  return bytes.subarray(start, end).toString("utf8");
}

/**
 * Why Kibi reads the requirement or ADR prose from `field`, so a payload that
 * declared no (or an unknown) `semantic_source_field` can be fixed in one
 * try: the rule is `semantic_text` when set, else `text_ref`, else `title`,
 * and a declared field among those three is honored as given.
 */
function semanticSourceDerivation(
  properties: Readonly<Record<string, unknown>>,
  field: string,
): string {
  const declared = stringValue(properties.semantic_source_field);
  const declaredNote = declared
    ? `'${declared}' is not a semantic source field; `
    : "no semantic_source_field was sent; ";
  const derived =
    field === "semantic_text"
      ? "the prose comes from semantic_text (its front matter value, or the body statement a document without one states)"
      : field === "text_ref"
        ? "the prose comes from text_ref because semantic_text is unset"
        : "the prose comes from title because semantic_text and text_ref are unset";
  return `${declaredNote}${derived}. Set semantic_source_field to '${field}' and hash that field's text, or declare one of semantic_text, text_ref or title explicitly`;
}

function propositionIsAssertive(proposition: SemanticProposition): boolean {
  return !CONTEXT_ROLES.has(proposition.role);
}

export function validateSemanticInventoryBoundary(
  payload: Payload,
  relationships: readonly SemanticRelationship[],
  receipt: SemanticAdvisorReceipt,
): SemanticInventoryBoundaryResult {
  const properties = propertiesOf(payload);
  const semanticSource = semanticSourceOf(payload);
  const sourceHash = semanticSourceHash(semanticSource.text);
  const assertive = receipt.propositions.filter(propositionIsAssertive);
  // A requirement is checked while it is current and states prose. An ADR is
  // checked while it holds and carries a ledger, whatever that ledger reads:
  // an emptied or retitled statement must not keep the old claims.
  const applicable =
    stringValue(payload.type) === "adr"
      ? underInventoryBoundary(payload.type, properties) &&
        isHoldingAdrStatus(stringValue(properties.status))
      : stringValue(payload.type) === "req" &&
        CURRENT_REQUIREMENT_STATUSES.has(stringValue(properties.status)) &&
        semanticSource.text.length > 0 &&
        (semanticSource.field !== "title" ||
          assertive.some(({ role }) => role === "normative"));
  if (!applicable) return { applicable, errors: [], sourceHash };

  const errors: string[] = [];
  if (properties.semantic_inventory_version !== SEMANTIC_INVENTORY_VERSION) {
    errors.push(
      `semantic_inventory_version must be '${SEMANTIC_INVENTORY_VERSION}'`,
    );
  }
  if (properties.semantic_source_field !== semanticSource.field) {
    errors.push(
      `semantic_source_field must be '${semanticSource.field}' for the current ${claimEntityNoun(payload.type)} prose (${semanticSourceDerivation(properties, semanticSource.field)})`,
    );
  }
  if (properties.semantic_source_hash !== sourceHash) {
    errors.push(
      `semantic_source_hash must equal the SHA-256 hash of ${semanticSource.field} (expected '${sourceHash}')`,
    );
  }

  const inventory = inventoryOf(payload);
  if (!Array.isArray(properties.semantic_inventory)) {
    errors.push(
      "semantic_inventory must contain one entry for every advisor proposition",
    );
  }
  if (inventory.length !== receipt.propositions.length) {
    errors.push(
      `semantic_inventory must contain exactly ${receipt.propositions.length} proposition(s); received ${inventory.length}`,
    );
  }

  const seenKeys = new Set<string>();
  const seenSpans = new Set<string>();
  for (const [index, entry] of inventory.entries()) {
    const expected = receipt.propositions[index];
    const claimKey = stringValue(entry.claim_key);
    const claimText = stringValue(entry.claim_text);
    const role = stringValue(entry.role);
    const status = stringValue(entry.status);
    const span = isRecord(entry.span) ? entry.span : {};
    const start = span.start;
    const end = span.end;
    const spanKey = `${String(start)}:${String(end)}`;

    if (seenKeys.has(claimKey))
      errors.push(`semantic_inventory has duplicate claim_key '${claimKey}'`);
    seenKeys.add(claimKey);
    if (seenSpans.has(spanKey))
      errors.push(`semantic_inventory has duplicate span '${spanKey}'`);
    seenSpans.add(spanKey);

    const derivedKey = semanticClaimKey(claimText);
    if (claimKey !== derivedKey) {
      errors.push(
        `semantic_inventory[${index}].claim_key must match claim_text (expected '${derivedKey}')`,
      );
    }
    const sliced = exactSpanText(semanticSource.text, span);
    if (sliced !== claimText) {
      errors.push(
        `semantic_inventory[${index}].span must select its exact claim_text from ${semanticSource.field}`,
      );
    }
    if (
      expected &&
      (claimKey !== expected.claim_key ||
        claimText !== expected.claim_text ||
        !roleMatchesAdvisor(role, expected) ||
        start !== expected.span.start ||
        end !== expected.span.end)
    ) {
      errors.push(
        `semantic_inventory[${index}] does not match advisor proposition '${expected.claim_key}'`,
      );
    }
    const contextRole = CONTEXT_ROLES.has(role);
    if (contextRole && status !== "nonlogical") {
      errors.push(
        `semantic_inventory[${index}] role '${role}' must use status 'nonlogical'`,
      );
    }
    if (!contextRole && status === "nonlogical") {
      errors.push(
        `semantic_inventory[${index}] assertive role '${role}' cannot use status 'nonlogical'`,
      );
    }
  }

  const declaredClaims = Array.isArray(properties.logic_claims)
    ? properties.logic_claims.filter(
        (value): value is string => typeof value === "string",
      )
    : [];
  const expectedClaims = assertive.map(({ claim_key }) => claim_key);
  if (
    declaredClaims.length !== expectedClaims.length ||
    expectedClaims.some((claimKey) => !declaredClaims.includes(claimKey))
  ) {
    errors.push(
      "logic_claims must contain exactly every assertive semantic_inventory claim_key",
    );
  }

  const modeledCount = inventory.filter(
    ({ status }) => status === "modeled",
  ).length;
  const groundingRelationships = relationships.filter(
    (relationship) =>
      relationship.from === payload.id &&
      LOGICAL_RELATIONSHIPS.has(stringValue(relationship.type)),
  );
  const groundingCount = groundingRelationships.length;
  if (modeledCount !== groundingCount) {
    const groundingTargets = groundingRelationships
      .map(
        (relationship) =>
          `${stringValue(relationship.type)}->${stringValue(relationship.to)}`,
      )
      .join(", ");
    errors.push(
      `modeled semantic_inventory entries (${modeledCount}) must equal logical grounding relationships (${groundingCount})${groundingTargets ? ` [${groundingTargets}]` : ""}`,
    );
  }

  return { applicable, errors, sourceHash };
}

/**
 * The inventory contract the advisor derives for this payload's prose, as
 * the properties to resend: the version, source field and hash, one ledger
 * entry per proposition and the assertive claim keys. An entry keeps the
 * status the payload already gave the same claim key; otherwise it carries
 * the advisor's status (an ambiguity or ontology gap stays explicit).
 */
export function semanticInventoryContract(
  payload: Payload,
  receipt: SemanticAdvisorReceipt,
): Record<string, unknown> {
  const semanticSource = semanticSourceOf(payload);
  const sent = new Map(
    inventoryOf(payload).map((entry) => [
      stringValue(entry.claim_key),
      stringValue(entry.status),
    ]),
  );
  const sentSubjects = new Map(
    inventoryOf(payload).map((entry) => [
      stringValue(entry.claim_key),
      Array.isArray(entry.subjects)
        ? entry.subjects.filter(
            (subject): subject is string => typeof subject === "string",
          )
        : [],
    ]),
  );
  return {
    semantic_inventory_version: SEMANTIC_INVENTORY_VERSION,
    semantic_source_field: semanticSource.field,
    semantic_source_hash: semanticSourceHash(semanticSource.text),
    semantic_inventory: receipt.propositions.map((proposition) => ({
      claim_key: proposition.claim_key,
      claim_text: proposition.claim_text,
      role: proposition.role,
      status: sent.get(proposition.claim_key) || proposition.status,
      span: { start: proposition.span.start, end: proposition.span.end },
      // The subjects the caller anchored this claim to stay with it.
      ...((sentSubjects.get(proposition.claim_key) ?? []).length > 0
        ? { subjects: sentSubjects.get(proposition.claim_key) }
        : {}),
    })),
    logic_claims: receipt.propositions
      .filter(propositionIsAssertive)
      .map(({ claim_key }) => claim_key),
  };
}

export function assertSemanticInventoryBoundary(
  payload: Payload,
  relationships: readonly SemanticRelationship[],
  receipt: SemanticAdvisorReceipt,
): void {
  const result = validateSemanticInventoryBoundary(
    payload,
    relationships,
    receipt,
  );
  if (result.errors.length > 0) {
    const splitGuidance = result.errors.some((error) => {
      const match =
        /modeled semantic_inventory entries \((\d+)\) must equal logical grounding relationships \((\d+)\)/.exec(
          error,
        );
      // rationale: the error is raised only when the counts differ, so >= and >
      // judge every input that reaches here alike.
      // Stryker disable next-line EqualityOperator
      return match !== null && Number(match[2]) > Number(match[1]);
    })
      ? " To ground multiple facts, split the prose into one atomic clause per fact via properties.semantic_clauses (or kb_model mode analyze with clauses), or remove redundant links via removeRelationships."
      : "";
    throw new KbRejection(
      "INCOMPLETE_PROPOSITIONS",
      `Proposition-complete ingestion failed: ${result.errors.join("; ")}.${splitGuidance} The contract kb_model mode analyze returns for this prose, to merge into properties and resend (a claim marked modeled needs one requires_property, requires_predicate or requires_rule link to a fact with its claim_key; otherwise keep the advisor's status). A kb_upsert can instead leave semantic_inventory_version, semantic_source_field, semantic_source_hash and logic_claims out, and Kibi derives them: ${JSON.stringify(semanticInventoryContract(payload, receipt))}`,
      inventoryIssues(payload, result.errors),
    );
  }
}

function modeledClaimKeysOf(payload: Payload): readonly string[] | null {
  if (!statesClaims(stringValue(payload.type))) return null;
  if (
    propertiesOf(payload).semantic_inventory_version !==
    SEMANTIC_INVENTORY_VERSION
  )
    return null;
  return inventoryOf(payload)
    .filter(({ status }) => status === "modeled")
    .map(({ claim_key }) => stringValue(claim_key));
}

function groundingTargets(
  payload: Payload,
  relationships: readonly SemanticRelationship[],
): readonly string[] {
  return relationships
    .filter(
      (relationship) =>
        relationship.from === payload.id &&
        LOGICAL_RELATIONSHIPS.has(stringValue(relationship.type)),
    )
    .map((relationship) => stringValue(relationship.to));
}

function plannedClaimKey(planned: Readonly<Record<string, unknown>>): string {
  return planned.type === "fact" ? stringValue(planned.claim_key) : "";
}

function missingGroundingFactError(target: string): string {
  return `Proposition-complete ingestion failed: logical grounding target '${target}' does not exist yet. Write the fact first: the kb_compile_intent plan has an earlier fact step for '${target}' that carries its claim_key; run that step before this one, or apply the whole plan with kb_apply_plan.`;
}

function groundingClaimKeyError(
  modeledClaimKeys: readonly string[],
  grounded: readonly (readonly [target: string, claimKey: string])[],
  claimTextsByKey: ReadonlyMap<string, string> = new Map(),
): string | null {
  const missing = grounded.find(([, claimKey]) => !claimKey);
  if (missing)
    return `Proposition-complete ingestion failed: logical grounding target '${missing[0]}' must declare a claim_key: it is a fact without the claim_key of the claim it grounds. Set the claim_key the kb_compile_intent plan's fact step gives it.`;
  const groundedClaimKeys = grounded.map(([, claimKey]) => claimKey);
  const duplicate = groundedClaimKeys.find(
    (claimKey, index) => groundedClaimKeys.indexOf(claimKey) !== index,
  );
  if (duplicate)
    return `Proposition-complete ingestion failed: claim '${duplicate}' has more than one logical grounding relationship.`;
  if (
    groundedClaimKeys.length !== modeledClaimKeys.length ||
    modeledClaimKeys.some((claimKey) => !groundedClaimKeys.includes(claimKey))
  )
    return `Proposition-complete ingestion failed: modeled proposition claim_keys must match logical grounding target claim_keys exactly. ${claimKeyMismatchDetail(modeledClaimKeys, grounded, claimTextsByKey)}`;
  return null;
}

/**
 * Why the mismatch names both sides: a claim_key is derived from the clause
 * text, so a requirement whose prose was reworded (or analyzed from another
 * field than the stored semantic_text) carries keys none of its grounding
 * facts declare. Listing the unmatched modeled keys and the facts with the
 * keys they still declare lets the agent see the drift and pick the remedy
 * without diffing the KB by hand.
 */
function claimKeyMismatchDetail(
  modeledClaimKeys: readonly string[],
  grounded: readonly (readonly [target: string, claimKey: string])[],
  claimTextsByKey: ReadonlyMap<string, string> = new Map(),
): string {
  const groundedClaimKeys = grounded.map(([, claimKey]) => claimKey);
  const ungrounded = modeledClaimKeys.filter(
    (claimKey) => !groundedClaimKeys.includes(claimKey),
  );
  const stale = grounded.filter(
    ([, claimKey]) => !modeledClaimKeys.includes(claimKey),
  );
  const clauseTexts = ungrounded
    .map((claimKey) => {
      const text = claimTextsByKey.get(claimKey);
      return text ? `'${claimKey}' = "${text}"` : "";
    })
    .filter(Boolean);
  const parts = [
    ungrounded.length > 0
      ? `Modeled claims with no grounding fact declaring their claim_key: ${ungrounded.map((claimKey) => `'${claimKey}'`).join(", ")}.`
      : "",
    clauseTexts.length > 0
      ? `Expected clause text: ${clauseTexts.join("; ")}.`
      : "",
    stale.length > 0
      ? `Grounding facts whose claim_key the inventory no longer models: ${stale.map(([target, claimKey]) => `${target} ('${claimKey}')`).join(", ")}.`
      : "",
    "A claim_key is derived from the clause text, so reworded prose (or prose analyzed from a field other than the stored semantic_text) yields new keys. Keep the stored semantic_text wording, or kb_upsert each grounding fact with the new claim_key and claim_text (same fact id) before this write; for a change of meaning, supersede the requirement instead.",
  ];
  return parts.filter(Boolean).join(" ");
}

/**
 * The write-time claim_key check, run against planned writes only. Returns
 * null when it passes or when a target is outside the plan (the write-time
 * check reads that target from the KB).
 */
export function stagedLogicalGroundingError(
  payload: Payload,
  relationships: readonly SemanticRelationship[],
  planned: ReadonlyMap<string, Readonly<Record<string, unknown>>>,
): string | null {
  const modeledClaimKeys = modeledClaimKeysOf(payload);
  if (!modeledClaimKeys) return null;
  const grounded: (readonly [string, string])[] = [];
  for (const target of groundingTargets(payload, relationships)) {
    const entity = planned.get(target);
    if (entity === undefined) return null;
    grounded.push([target, plannedClaimKey(entity)]);
  }
  return groundingClaimKeyError(modeledClaimKeys, grounded);
}

export async function storedClaimKey(
  prolog: PrologPort,
  target: string,
): Promise<string> {
  const result = await prolog.query(
    `once((kb_entity('${escapeAtom(target)}', fact, _SemanticGroundProps), memberchk(claim_key=_SemanticGroundRaw, _SemanticGroundProps), normalize_term_atom(_SemanticGroundRaw, ClaimKey)))`,
  );
  const claimKey = result.success
    ? stringValue(result.bindings.ClaimKey).replace(/^['"]|['"]$/g, "")
    : "";
  // A target that is not stored yet is a skipped plan step, not a fact
  // missing its key: say which step to run first.
  if (
    !claimKey &&
    !(await prolog.query(`once(kb_entity('${escapeAtom(target)}', _, _))`))
      .success
  )
    throw new KbRejection(
      "INCOMPLETE_PROPOSITIONS",
      missingGroundingFactError(target),
      [{ rule: "grounding_fact_missing", field: "relationships.*.to" }],
    );
  return claimKey;
}

export async function assertLogicalGroundingClaimKeys(
  prolog: PrologPort,
  payload: Payload,
  relationships: readonly SemanticRelationship[],
  staged?: Readonly<{
    entities: ReadonlyMap<string, Readonly<Record<string, unknown>>>;
  }>,
): Promise<void> {
  const modeledClaimKeys = modeledClaimKeysOf(payload);
  if (!modeledClaimKeys) return;
  const grounded: (readonly [string, string])[] = [];
  for (const target of groundingTargets(payload, relationships)) {
    // A grounding fact an earlier plan step writes is read from that write.
    const planned = staged?.entities.get(target);
    const claimKey =
      planned === undefined
        ? await storedClaimKey(prolog, target)
        : plannedClaimKey(planned);
    grounded.push([target, claimKey]);
    // The first target without a claim_key is reported; later reads are moot.
    if (!claimKey) break;
  }
  const claimTextsByKey = new Map(
    inventoryOf(payload).map(
      (entry) =>
        [stringValue(entry.claim_key), stringValue(entry.claim_text)] as const,
    ),
  );
  const error = groundingClaimKeyError(
    modeledClaimKeys,
    grounded,
    claimTextsByKey,
  );
  if (error)
    throw new KbRejection("INCOMPLETE_PROPOSITIONS", error, [
      groundingIssue(error),
    ]);
}

/** Fixed rule ids for the inventory errors above, by their fixed wording. */
const INVENTORY_ERROR_RULES: readonly (readonly [RegExp, string, string])[] = [
  [
    /^semantic_inventory_version must/,
    "inventory_version",
    "semantic_inventory_version",
  ],
  [/^semantic_source_field must/, "source_field", "semantic_source_field"],
  [/^semantic_source_hash must/, "source_hash", "semantic_source_hash"],
  [
    /^semantic_inventory must contain exactly/,
    "inventory_count",
    "semantic_inventory",
  ],
  [
    /^semantic_inventory has duplicate claim_key/,
    "duplicate_claim_key",
    "semantic_inventory.*.claim_key",
  ],
  [
    /^semantic_inventory has duplicate span/,
    "duplicate_span",
    "semantic_inventory.*.span",
  ],
  [
    /^semantic_inventory\[\d+\]\.claim_key must/,
    "claim_key_mismatch",
    "semantic_inventory.*.claim_key",
  ],
  [
    /^semantic_inventory\[\d+\]\.span must/,
    "span_mismatch",
    "semantic_inventory.*.span",
  ],
  [
    /^semantic_inventory\[\d+\] does not match/,
    "proposition_mismatch",
    "semantic_inventory",
  ],
  [
    /^semantic_inventory\[\d+\] (?:role|assertive role)/,
    "context_role_status",
    "semantic_inventory.*.status",
  ],
  [/^logic_claims must/, "logic_claims_mismatch", "logic_claims"],
  [/^modeled semantic_inventory entries/, "grounding_count", "relationships"],
];

/**
 * The inventory errors as rejection issues for anonymous telemetry. A
 * payload that sent no inventory at all is one issue, `inventory_missing`:
 * the other errors follow from it. A message no rule names is
 * `inventory_other`, so a new check still reports as a refusal.
 */
export function inventoryIssues(
  payload: Payload,
  errors: readonly string[],
): RejectionIssue[] {
  if (!Array.isArray(propertiesOf(payload).semantic_inventory)) {
    return [{ rule: "inventory_missing", field: "semantic_inventory" }];
  }
  return errors.map((error) => {
    const match = INVENTORY_ERROR_RULES.find(([pattern]) =>
      pattern.test(error),
    );
    return match
      ? { rule: match[1], field: match[2] }
      : { rule: "inventory_other" };
  });
}

function groundingIssue(error: string): RejectionIssue {
  if (error.includes("must declare a claim_key"))
    return { rule: "grounding_claim_key_missing", field: "claim_key" };
  if (error.includes("more than one logical grounding"))
    return { rule: "duplicate_grounding", field: "relationships" };
  return { rule: "grounding_claim_key_mismatch", field: "claim_key" };
}
