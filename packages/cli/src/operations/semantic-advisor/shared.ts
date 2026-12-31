import { createHash } from "node:crypto";

import { notStatedDefinition } from "../../utils/subject-definition.js";
import { previewCases } from "./case-preview.js";
import { canonicalPredicateKey, semanticClaimKey } from "./clauses.js";
import type {
  SemanticModelingSuggestion,
  SemanticPredicateClaim,
  SemanticStrictPropertyClaim,
} from "./types.js";

export type Payload = Readonly<Record<string, unknown>>;
export type MatchGroups = Readonly<Record<string, string | undefined>>;
export const SEMANTIC_INVENTORY_VERSION = "kibi.semantic-inventory.v1";
export type SemanticSourceField = "semantic_text" | "text_ref" | "title";

/**
 * ADR statuses of a decision that no longer holds; adr_proof.pl reports such
 * an ADR as retired, so its ledger is history.
 */
const RETIRED_ADR_STATUSES = new Set([
  "superseded",
  "deprecated",
  "retired",
  "rejected",
  "archived",
  "removed",
  "deleted",
]);

/** The fields that show a document or write states a proposition ledger. */
type LedgerFields = Readonly<{
  semantic_inventory_version?: unknown;
  semantic_source_hash?: unknown;
  semantic_inventory?: unknown;
}>;

/** Whether properties state any part of a proposition ledger. */
export function carriesSemanticLedger(properties: LedgerFields): boolean {
  return (
    properties.semantic_inventory_version !== undefined ||
    properties.semantic_source_hash !== undefined ||
    properties.semantic_inventory !== undefined
  );
}

/** Entity types whose prose can carry a proposition ledger. */
export function statesClaims(type: unknown): boolean {
  return type === "req" || type === "adr";
}

/**
 * The entities whose ledger ingestion checks: every requirement, and an ADR
 * that carries one. An ADR without a ledger states no checked claim.
 */
export function underInventoryBoundary(
  type: unknown,
  properties: LedgerFields,
): boolean {
  return (
    type === "req" || (type === "adr" && carriesSemanticLedger(properties))
  );
}

/** Whether an ADR with this status still states a decision that holds. */
export function isHoldingAdrStatus(status: string): boolean {
  return !RETIRED_ADR_STATUSES.has(status);
}

/** What refusals call an entity that states claims. */
export function claimEntityNoun(type: unknown): "requirement" | "ADR" {
  return type === "adr" ? "ADR" : "requirement";
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function stringValue(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function canonicalize(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

export function payloadHash(payload: Payload): string {
  const stable = Object.fromEntries(
    Object.entries(payload).filter(([key]) => !key.startsWith("_")),
  );
  return createHash("sha256").update(canonicalize(stable)).digest("hex");
}

export function semanticSourceOf(payload: Payload): {
  readonly field: SemanticSourceField;
  readonly text: string;
} {
  const properties = propertiesOf(payload);
  const declaredField = stringValue(properties.semantic_source_field);
  if (
    declaredField === "semantic_text" ||
    declaredField === "text_ref" ||
    declaredField === "title"
  ) {
    return {
      field: declaredField,
      text: stringValue(properties[declaredField]),
    };
  }
  const semanticText = stringValue(properties.semantic_text);
  if (semanticText) return { field: "semantic_text", text: semanticText };
  const textRef = stringValue(properties.text_ref);
  return textRef
    ? { field: "text_ref", text: textRef }
    : { field: "title", text: stringValue(properties.title) };
}

export function semanticSourceHash(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

export function semanticClausesOf(
  payload: Payload,
): readonly string[] | undefined {
  const value = propertiesOf(payload).semantic_clauses;
  if (!Array.isArray(value)) return undefined;
  return value.filter(
    (clause): clause is string =>
      typeof clause === "string" && clause.trim().length > 0,
  );
}

export function shortHash(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 12);
}

export function propertiesOf(payload: Payload): Record<string, unknown> {
  return isRecord(payload.properties) ? payload.properties : {};
}

export function statementOf(payload: Payload): string {
  return semanticSourceOf(payload).text;
}

export function sourceOf(payload: Payload): string {
  return (
    stringValue(propertiesOf(payload).source) || "mcp://kibi/semantic-advisor"
  );
}

export function normalizeKey(value: string): string {
  // Runs of anything else, spaces at either end too, collapse to one "_".
  return value
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");
}

export function normalizePredicateToken(value: string): string {
  // Spaces at either end become a "_" and are stripped with it.
  return value
    .replace(/\b(?:a|an|the)\b\s*/gi, "")
    .replace(/['’]/g, "")
    .replace(/\s+/g, "_")
    .replace(/[^A-Za-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

const ES_PLURAL_SUFFIXES = ["ches", "shes", "sses", "xes"] as const;

/**
 * Singularize one lowercase key token: `-ches`/`-shes`/`-sses`/`-xes` drop
 * "es", `-ies` becomes "y", and any other trailing "s" is dropped unless the
 * token ends in "ss", "us" or "is" ("access", "status", "analysis"). Tokens of
 * three letters or fewer and the `keep` exceptions are returned unchanged.
 */
export function singularizeToken(
  value: string,
  keep: readonly string[],
): string {
  if (value.length <= 3 || keep.includes(value)) return value;
  if (value.endsWith("ies") && value.length > 4) {
    return `${value.slice(0, -3)}y`;
  }
  if (ES_PLURAL_SUFFIXES.some((suffix) => value.endsWith(suffix))) {
    return value.slice(0, -2);
  }
  if (!value.endsWith("s") || /(?:ss|us|is)$/.test(value)) return value;
  return value.slice(0, -1);
}

export function singularize(value: string): string {
  // "status" already keeps its "us" ending.
  return singularizeToken(value, ["results"]);
}

export function normalizeSubjectKey(value: string): string {
  return normalizeKey(value).split("_").map(singularize).join(".");
}

export function relationship(
  from: string,
  to: string,
  type: string,
): Record<string, unknown> {
  return { type, from, to };
}

export function strictSuggestion(
  payload: Payload,
  evidence: string,
  claim: SemanticStrictPropertyClaim,
  rationale: string,
  confidence = 0.9,
): SemanticModelingSuggestion {
  const claimText = statementOf(payload);
  const semanticSource = semanticSourceOf(payload);
  const reqId =
    stringValue(payload.id) || `REQ-SEMANTIC-${shortHash(claim.subject_key)}`;
  const subjectId = `FACT-SUBJECT-${shortHash(claim.subject_key)}`;
  const propertyId = `FACT-PROP-${shortHash(`${claim.subject_key}.${claim.property_key}.${claim.operator}.${canonicalize(claim)}`)}`;
  const source = sourceOf(payload);
  const value =
    claim.value_string ??
    claim.value_set?.join("|") ??
    claim.value_int ??
    claim.value_number ??
    claim.value_bool;
  const casesPreview = previewCases(claim);
  const propertyFields = {
    ...(claim.value_string !== undefined
      ? { value_string: claim.value_string }
      : {}),
    ...(claim.value_set !== undefined
      ? { value_set: [...claim.value_set] }
      : {}),
    ...(claim.value_int !== undefined ? { value_int: claim.value_int } : {}),
    ...(claim.value_number !== undefined
      ? { value_number: claim.value_number }
      : {}),
    ...(claim.value_bool !== undefined ? { value_bool: claim.value_bool } : {}),
    ...(claim.unit ? { unit: claim.unit } : {}),
  };
  return {
    kind: "strict_property",
    claim_key: semanticClaimKey(claimText),
    claim_text: claimText,
    confidence,
    evidence,
    rationale,
    suggested_next_tool: "kb_model_requirement",
    claim,
    ...(casesPreview.cases.length > 0 ? { casesPreview } : {}),
    rejected_alternatives: ["predicate", "observation_review"],
    applyPlan: [
      {
        type: "fact",
        id: subjectId,
        properties: {
          title: `${claim.subject_key} subject`,
          status: "active",
          source,
          fact_kind: "subject",
          subject_key: claim.subject_key,
          canonical_key: claim.subject_key,
          tags: ["lane:strict", "semantic-advisor-suggestion"],
        },
        relationships: [],
        document: {
          body: notStatedDefinition(
            claim.subject_key,
            // statementOf already trims the text.
            claimText === ""
              ? `requirement ${reqId}`
              : `requirement ${reqId} ("${claimText}")`,
          ),
        },
      },
      {
        type: "fact",
        id: propertyId,
        properties: {
          title: `${claim.subject_key} ${claim.property_key}`,
          status: "active",
          source,
          fact_kind: "property_value",
          subject_key: claim.subject_key,
          property_key: claim.property_key,
          operator: claim.operator,
          value_type: claim.value_type,
          ...propertyFields,
          canonical_key: `${claim.subject_key}.${claim.property_key}.${claim.operator}.${value}`,
          tags: ["lane:strict", "semantic-advisor-suggestion"],
        },
        relationships: [],
      },
      {
        type: "req",
        id: reqId,
        properties: {
          title:
            stringValue(propertiesOf(payload).title) ||
            "Semantic advisor requirement suggestion",
          status: "open",
          source,
          ...(semanticSource.field === "semantic_text"
            ? { semantic_text: statementOf(payload) }
            : semanticSource.field === "text_ref"
              ? { text_ref: statementOf(payload) }
              : {}),
          tags: ["semantic-advisor-suggestion"],
        },
        relationships: [
          relationship(reqId, subjectId, "constrains"),
          relationship(reqId, propertyId, "requires_property"),
        ],
      },
    ],
  };
}

export function predicateSuggestion(
  payload: Payload,
  evidence: string,
  name: string,
  args: readonly string[],
  rationale: string,
  polarity: "assert" | "deny" = "assert",
): SemanticModelingSuggestion {
  const claimText = statementOf(payload);
  const canonicalKey = canonicalPredicateKey(name, args);
  const predicate: SemanticPredicateClaim = {
    predicate_name: name,
    predicate_args: args,
    canonical_key: canonicalKey,
    polarity,
  };
  const factId = `FACT-PRED-${shortHash(canonicalKey)}`;
  const reqId = stringValue(payload.id);
  return {
    kind: "predicate",
    claim_key: semanticClaimKey(claimText),
    claim_text: claimText,
    confidence: 0.84,
    evidence,
    rationale,
    suggested_next_tool: "kb_suggest_predicates",
    predicate,
    rejected_alternatives: ["strict_property"],
    applyPlan: [
      {
        type: "fact",
        id: factId,
        properties: {
          title: `${name} suggestion`,
          status: "active",
          source: sourceOf(payload),
          fact_kind: "predicate",
          predicate_name: name,
          predicate_args: args,
          canonical_key: canonicalKey,
          polarity,
          tags: ["lane:ontology", "semantic-advisor-suggestion"],
        },
        relationships: [],
      },
    ],
    relationshipPlan: reqId
      ? {
          applyAfter: factId,
          requiresExistingReq: reqId,
          relationship: relationship(reqId, factId, "requires_predicate"),
        }
      : null,
  };
}
