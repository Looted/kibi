import { ENTITY_ORIGIN_SCHEMA } from "../../entity-origin.js";
import { EVIDENCE_LEVELS } from "../../evidence-levels.js";
import {
  PROOF_BINDINGS_SCHEMA,
  PROOF_CONTRACT_SCHEMA,
} from "../../proof-protocol.js";
import {
  MAX_PROOF_RECEIPTS,
  PROOF_RECEIPT_SCHEMA,
} from "../../proof-receipt.js";
import {
  ADVERTISED_DESCRIPTION,
  ADVERTISED_FIELDS,
  ADVERTISED_SUMMARY,
} from "../advertised-schema.js";

export const ENTITY_TYPES = [
  "req",
  "scenario",
  "test",
  "adr",
  "flag",
  "event",
  "symbol",
  "fact",
] as const;

// A claim_key names the clause in claim_text, so it never travels alone. The
// reverse is open: Kibi derives a missing claim_key from claim_text on a
// grounding fact, and an observation or meta fact quotes a claim without one.
const CLAIM_PROVENANCE_CONDITIONAL = JSON.parse(`{
  "if": { "required": ["claim_key"] },
  "then": { "required": ["claim_text"] }
}`) as Record<string, unknown>;

export const ENTITY_PROPERTIES_SCHEMA = {
  type: "object",
  description:
    "Entity fields to persist. Must include title and status, except an update keeps the stored ones. If created_at, updated_at, or source are omitted, server fills defaults.",
  [ADVERTISED_DESCRIPTION]:
    "Entity fields; title, status (kept on update). Fact, symbol, test, proof fields: kibi-usage resource operation-fields.",
  // The fields that capture a decision or requirement and its reason; the
  // specialist ones stay valid and are listed in operation-fields.
  [ADVERTISED_FIELDS]: [
    "title",
    "status",
    "priority",
    "tags",
    "links",
    "text_ref",
    "origin",
    "semantic_text",
    "rationale",
    "firmness",
    "approved_by",
    "approval_ref",
    "required_evidence",
    "sourceFile",
    "symbol_role",
  ],
  properties: {
    title: {
      type: "string",
      description:
        "Required short title. Example: 'Protect account settings endpoint'.",
    },
    status: {
      type: "string",
      description:
        "Required lifecycle state. Allowed values depend on entity type; backward-compatible legacy statuses are also accepted. Examples: 'open', 'passing', 'accepted', 'active'.",
      [ADVERTISED_DESCRIPTION]:
        "Lifecycle state; allowed values depend on the entity type (open, passing, accepted).",
    },
    source: {
      type: "string",
      description:
        "Optional provenance string. Example: '.kb/requirements/REQ-cli-gc.md'. Defaults to 'mcp://kibi/upsert'.",
    },
    tags: {
      type: "array",
      items: { type: "string" },
      description: "Optional categorization tags. Example: ['security','api'].",
      [ADVERTISED_DESCRIPTION]: "Optional categorization tags.",
    },
    owner: {
      type: "string",
      description: "Optional owner name/team. Example: 'platform-team'.",
    },
    priority: {
      type: "string",
      description: "Optional priority label. Example: 'high'.",
      [ADVERTISED_DESCRIPTION]: "Optional priority label.",
    },
    severity: {
      type: "string",
      description: "Optional severity label. Example: 'critical'.",
    },
    links: {
      type: "array",
      items: { type: "string" },
      description:
        "Optional references. Example: ['REQ-cli-gc','https://example.com/spec'].",
      [ADVERTISED_DESCRIPTION]: "Optional references (entity ids, URLs).",
    },
    text_ref: {
      type: "string",
      description:
        "Optional text anchor/reference. Example: 'requirements.md#L40'.",
      [ADVERTISED_DESCRIPTION]:
        "Optional text anchor, e.g. requirements.md#L40.",
    },
    origin: {
      ...ENTITY_ORIGIN_SCHEMA,
      description:
        "Optional provenance: who authored the entity (kind: human, agent, migration, import) and on what authority (ref, approved_by, recorded_at). Omit it to keep an existing entity's origin; a new entity written without one is recorded as {kind: agent, recorded_at: <write time>}. A supplied origin without recorded_at gets the write time.",
      [ADVERTISED_DESCRIPTION]:
        "Optional provenance: kind (human, agent, migration, import) and authority (ref, approved_by, recorded_at).",
    },
    semantic_text: {
      type: "string",
      description:
        "req/adr only. Authored prose used for semantic inventory hashes and UTF-8 spans. Keep text_ref available for independent document or code evidence.",
      [ADVERTISED_DESCRIPTION]:
        "req/adr only: prose for inventory hashes and UTF-8 spans.",
    },
    logic_claims: {
      type: "array",
      items: { type: "string" },
      description:
        "The claim keys of the prose's assertive claims, which kb_model mode analyze lists. Leave it out: Kibi derives them for a req, and for an adr that carries a ledger (stored, or begun by sending semantic_inventory). A value sent is replaced on a req and checked as sent on an adr. Each key must still be grounded by a linked property_value or predicate fact with the same claim_key, or marked in semantic_inventory.",
      [ADVERTISED_DESCRIPTION]:
        "Kibi derives it from the prose (for an adr, once it has a ledger): leave it out.",
    },
    semantic_clauses: {
      type: "array",
      minItems: 1,
      items: { type: "string", minLength: 1 },
      description:
        "Optional complete atomic decomposition used by kb_model mode analyze and proposition-complete ingestion. Preserve it when automatic sentence splitting needs a reviewed override.",
      [ADVERTISED_DESCRIPTION]:
        "Optional reviewed atomic decomposition of the prose, used when automatic sentence splitting needs an override.",
    },
    semantic_inventory_version: {
      type: "string",
      description:
        "kibi.semantic-inventory.v1. Leave it out: Kibi derives it for a req, and for an adr that carries a ledger (stored, or begun by sending semantic_inventory). A value sent is replaced on a req and checked as sent on an adr.",
    },
    semantic_source_field: {
      type: "string",
      description:
        "Which prose was analyzed (semantic_text, text_ref or title). Leave it out: Kibi derives it for a req, and for an adr that carries a ledger (stored, or begun by sending semantic_inventory). A value sent is replaced on a req and checked as sent on an adr.",
    },
    approved_by: {
      type: "string",
      minLength: 1,
      description:
        "Requirement-only. The human who approved this exception requirement. An exception that exempts a requirement and is specified_by a success scenario makes that scenario feasible only when approved_by is set.",
      [ADVERTISED_DESCRIPTION]:
        "Requirement-only: the human who approved this exception requirement.",
    },
    approval_ref: {
      type: "string",
      minLength: 1,
      description:
        "Requirement-only. Optional reference to the exception's approval decision record.",
    },
    failure_side_waiver: {
      type: "string",
      minLength: 1,
      description:
        "Requirement-only. Why the requirement has no failure side to test (its claims state a capability or output shape). Waives happy_path_only once failure_side_waiver_approved_by is set.",
      [ADVERTISED_DESCRIPTION]:
        "Requirement-only: why the requirement has no failure side to test; counts once failure_side_waiver_approved_by is set.",
    },
    failure_side_waiver_approved_by: {
      type: "string",
      minLength: 1,
      description:
        "Requirement-only. The person who accepted failure_side_waiver.",
    },
    firmness: {
      type: "string",
      enum: ["firm", "default", "exploratory"],
      description:
        "req/adr only. firm = a human stated it as a rule (needs origin.ref to their words); its title, meaning or firmness changes only with new human words (a new origin.ref) or by supersede. default = delegated or agent choice; exploratory = flagged guess. Absent = default if an agent wrote it, else firm.",
      [ADVERTISED_DESCRIPTION]:
        "req/adr only: firm (a human's rule, needs origin.ref), default or exploratory. Absent = default if an agent wrote it.",
    },
    required_evidence: {
      type: "string",
      enum: [...EVIDENCE_LEVELS],
      description:
        "req/adr only. Weakest evidence level it accepts; for a requirement the evidence-floor rule fails below it, for an adr nothing checks it. Absent = tested if firm, else unverified.",
      [ADVERTISED_DESCRIPTION]:
        "req/adr only: weakest evidence level it accepts. Absent = tested if firm, else unverified.",
    },
    rationale: {
      type: "string",
      minLength: 1,
      description:
        "Requirement-only. Why the requirement exists, in one or two sentences in the words of whoever stated the intent. Send it in the same write whenever they gave a reason, and never write one of your own; not part of the checked meaning.",
      [ADVERTISED_DESCRIPTION]:
        "Requirement-only: why it exists, in their words; never invent one.",
    },
    rests_on: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", minLength: 1 },
      description:
        "Requirement-only. What the decision rests on, one entry per assumption in the words of whoever stated it (the condition itself, not a cue like for now; for example 'only one warehouse ships orders'). Search and the hooks show it beside the requirement. A requirement that supersedes this one keeps its assumptions (and the stopgap sentences of its reason) unless that write sets rests_on; a write that leaves one out gets it back unless origin.ref quotes the person saying it no longer holds. Not part of the checked meaning.",
    },
    exempts_claims: {
      type: "array",
      minItems: 1,
      uniqueItems: true,
      items: { type: "string", pattern: "^CLAIM-[A-F0-9]{16}$" },
      description:
        "Requirement-only. Claim keys of the exempted requirement whose constraints this exception waives; omit to waive the whole requirement.",
      [ADVERTISED_DESCRIPTION]:
        "Requirement-only: claim keys of the exempted requirement this exception waives; omit to waive all of it.",
    },
    semantic_source_hash: {
      type: "string",
      description:
        "SHA-256 of the semantic source text. Leave it out: Kibi derives it for a req, and for an adr that carries a ledger (stored, or begun by sending semantic_inventory). A value sent is replaced on a req and checked as sent on an adr.",
    },
    sourceFile: {
      type: "string",
      description:
        "Optional code source file for symbol entities. Example: 'src/auth/login.ts'.",
    },
    granularity_reason: {
      type: "string",
      enum: [
        "config-artifact",
        "module-level-behavior",
        "extractor-miss",
        "legacy-link",
        "test-suite",
      ],
      description:
        "Optional justification for a coarse file/module-level symbol traceability relationship when narrower function/class/type symbols exist.",
      [ADVERTISED_DESCRIPTION]:
        "Optional justification for a coarse file or module-level traceability link when narrower symbols exist.",
    },
    symbol_role: {
      type: "string",
      enum: [
        "behavioral",
        "structural",
        "type-shape",
        "config",
        "module",
        "unknown",
      ],
      description:
        "Optional role classification for symbol entities. Example: 'behavioral'.",
      [ADVERTISED_DESCRIPTION]: "Optional role of a symbol entity.",
    },
    verification_scope: {
      type: "string",
      enum: ["unit", "integration", "end_to_end"],
      description:
        "Optional typed verification scope for test entities. Example: 'end_to_end'.",
    },
    verification_perspective: {
      type: "string",
      enum: ["internal", "consumer"],
      description:
        "Optional typed verification perspective for test entities. Example: 'consumer'.",
    },
    proof_contract: {
      ...PROOF_CONTRACT_SCHEMA,
      description:
        "Semantic proof contract binding this test to explicit proof obligations executed by one configured integration.",
      [ADVERTISED_SUMMARY]:
        "test only: kibi.proof-contract.v1 for this test; load the kibi-usage resource `proof` first. Rejections give the schema.",
    },
    proof_bindings: {
      ...PROOF_BINDINGS_SCHEMA,
      description:
        "Optional native-runner bindings (native ids, aliases, source coordinates) for proof obligations. Bindings are provenance metadata and never replace the semantic contract.",
      [ADVERTISED_SUMMARY]:
        "test only: native-runner bindings (symbol_id, target) for proof obligations; a rejection returns the full schema.",
    },
    proof_receipts: {
      type: "array",
      maxItems: MAX_PROOF_RECEIPTS,
      items: PROOF_RECEIPT_SCHEMA,
      description:
        "Append-only proof evidence. Proof accepts only the newest valid passed receipt bound to the current code snapshot, current contract hash, and effective execution fingerprint within the seven-day freshness window. Ingest rotates the oldest entries at the cap.",
      [ADVERTISED_SUMMARY]:
        "test only: proof receipts kb_ingest_proof derives; never hand-write them. Send the stored list unchanged or omit it.",
    },
    fact_kind: {
      type: "string",
      enum: [
        "subject",
        "property_value",
        "observation",
        "meta",
        "predicate_schema",
        "predicate",
        "rule_schema",
        "rule",
      ],
      description:
        "Optional fact lane kind for fact entities. Strict lane uses 'subject' and 'property_value'; context lane uses 'observation' or 'meta'; ontology lane uses 'predicate_schema' or 'predicate'. Use kb_model (mode requirement or predicates) when starting from prose.",
      [ADVERTISED_DESCRIPTION]:
        "Optional fact lane: subject, property_value, observation, meta, predicate_schema or predicate.",
    },
    subject_key: {
      type: "string",
      description:
        "Snake_case only. Optional canonical subject key for strict fact entities. Example: 'user.session'. Do not use subjectKey in kb_upsert.properties.",
      [ADVERTISED_DESCRIPTION]:
        "Optional snake_case subject key for strict fact entities. Example: 'user.session'.",
    },
    property_key: {
      type: "string",
      description:
        "Snake_case only. Optional canonical property key for property_value facts. Example: 'session.timeout_minutes'. Do not use propertyKey in kb_upsert.properties.",
      [ADVERTISED_DESCRIPTION]:
        "Optional snake_case property key for property_value facts. Example: 'session.timeout_minutes'.",
    },
    operator: {
      type: "string",
      enum: [
        "eq",
        "neq",
        "lt",
        "lte",
        "gt",
        "gte",
        "matches",
        "includes",
        "subset_of",
        "excludes",
      ],
      description:
        "Optional comparison operator for property_value facts. Example: 'eq'. 'matches' (string facts only): value_string is a JavaScript regular expression (u flag) every value must match as a whole. Set facts only: 'includes' means every member of value_set has the property and other members may have it too; 'subset_of' means every member that has the property is in value_set ('every env var the server reads is one of ...'); 'excludes' means no member of value_set has it ('never imports md5'); 'eq' on a set means exactly those members.",
      [ADVERTISED_DESCRIPTION]:
        "Optional comparison operator for property_value facts, e.g. eq, gt, matches (regex), includes, subset_of, excludes.",
    },
    value_type: {
      type: "string",
      enum: ["string", "int", "number", "bool", "set"],
      description:
        "Optional typed value discriminator for property_value facts. Pair with exactly one value_string, value_int, value_number, value_bool, or value_set (set: a list of members, with operator eq, includes, subset_of or excludes); do not use generic value.",
      [ADVERTISED_DESCRIPTION]:
        "Optional value type for property_value facts; pair with exactly one value_string, _int, _number, _bool or _set.",
    },
    value_string: {
      type: "string",
      description: "Optional string value for property_value facts.",
    },
    value_int: {
      type: "integer",
      description: "Optional integer value for property_value facts.",
    },
    value_number: {
      type: "number",
      description: "Optional number value for property_value facts.",
    },
    value_bool: {
      type: "boolean",
      description: "Optional boolean value for property_value facts.",
    },
    value_set: {
      type: "array",
      items: { type: "string", minLength: 1 },
      minItems: 1,
      uniqueItems: true,
      description:
        "Optional exact set of values for property_value facts with value_type set, such as the members a domain must have.",
    },
    unit: {
      type: "string",
      description: "Optional unit for numeric property_value facts.",
    },
    scope: {
      type: "string",
      description: "Optional scope qualifier for fact entities.",
    },
    polarity: {
      type: "string",
      enum: ["require", "forbid", "assert", "deny"],
      description: "Optional polarity for property_value or predicate facts.",
    },
    closed_world: {
      type: "boolean",
      description:
        "Optional closed-world marker for strict fact interpretation.",
    },
    canonical_key: {
      type: "string",
      description:
        "Optional canonical identity key for predicate or strict fact claims.",
    },
    claim_key: {
      type: "string",
      pattern: "^CLAIM-[A-F0-9]{16}$",
      description:
        "Stable key of the atomic prose clause grounded by this fact, derived from claim_text. Optional: when omitted, Kibi derives it; when sent, it must equal the derived key.",
      [ADVERTISED_DESCRIPTION]:
        "Optional key of the clause this fact grounds; Kibi derives it from claim_text, and a sent key must match.",
    },
    claim_text: {
      type: "string",
      description:
        "Exact atomic requirement clause represented by this fact, retained for human audit. On a grounding fact Kibi derives claim_key from it; an observation or meta fact quotes the clause it is about without a key.",
      [ADVERTISED_DESCRIPTION]:
        "Exact atomic requirement clause this fact represents; Kibi derives claim_key from it on a grounding fact.",
    },
    dimension_waiver: {
      type: "string",
      minLength: 1,
      description:
        "Fact-only. Why the quantifier word in claim_text ranges over nothing, so the claim needs no count, set or rule. Waives dimension_unrepresented once dimension_waiver_approved_by is set.",
      [ADVERTISED_DESCRIPTION]:
        "Fact-only: why the quantifier in claim_text ranges over nothing; counts once dimension_waiver_approved_by is set.",
    },
    dimension_waiver_approved_by: {
      type: "string",
      minLength: 1,
      description: "Fact-only. The person who accepted dimension_waiver.",
    },
    case_waiver: {
      type: "string",
      minLength: 1,
      description:
        "Fact-only. Why the edge cases derived from this fact are covered some other way or cannot occur. Waives uncovered_case once case_waiver_approved_by is set.",
      [ADVERTISED_DESCRIPTION]:
        "Fact-only: why the edge cases derived from this fact are covered elsewhere or cannot occur.",
    },
    case_waiver_approved_by: {
      type: "string",
      minLength: 1,
      description: "Fact-only. The person who accepted case_waiver.",
    },
    domain_source: {
      type: "string",
      minLength: 1,
      description:
        "Fact-only, on a set fact. The symbol (SYM-...) whose export is the domain value_set names the members of. kb_check reports domain-member-uncovered while a member is missing from value_set or no passing test of the requirement records a case witness for it.",
      [ADVERTISED_DESCRIPTION]:
        "Fact-only: symbol whose export is the domain value_set names.",
    },
    domain_field: {
      type: "string",
      minLength: 1,
      description:
        "Fact-only. With domain_source, the field of each catalog record that names its member.",
    },
    predicate_name: {
      type: "string",
      description:
        "Optional predicate name for ontology predicate facts. Prefer kb_model mode predicates before hand-writing predicate_name.",
      [ADVERTISED_DESCRIPTION]:
        "Optional predicate name for ontology predicate facts; prefer kb_model mode predicates.",
    },
    predicate_args: {
      type: "array",
      items: { type: "string" },
      description:
        "Optional ordered predicate arguments for ontology predicate facts. Prefer kb_model mode predicates before hand-writing predicate_args.",
      [ADVERTISED_DESCRIPTION]:
        "Optional ordered predicate arguments for ontology predicate facts; prefer kb_model mode predicates.",
    },
    predicate_namespace: {
      type: "string",
      description: "Optional namespace for a project-local predicate schema.",
    },
    predicate_arity: {
      type: "integer",
      minimum: 1,
      description: "Required arity for predicate_schema facts.",
    },
    argument_names: {
      type: "array",
      items: { type: "string" },
      description: "Ordered argument role names for predicate_schema facts.",
    },
    argument_types: {
      type: "array",
      items: { type: "string" },
      description: "Ordered argument types for predicate_schema facts.",
    },
    argument_descriptions: {
      type: "array",
      items: { type: "string" },
      description: "Optional ordered argument explanations.",
    },
    key_arguments: {
      type: "array",
      items: { type: "string", minLength: 1 },
      minItems: 1,
      uniqueItems: true,
      description:
        'predicate_schema only: argument names that determine the remaining arguments (a functional dependency), e.g. ["sensor"] for reading(sensor, value). Rule contradiction analysis treats two atoms with identical keys as the same fact; without it the predicate is multivalued and opposing rules stay unresolved instead of disjoint.',
      [ADVERTISED_DESCRIPTION]:
        "predicate_schema only: argument names that determine the remaining arguments (a functional dependency).",
    },
    argument_constants: {
      type: "object",
      additionalProperties: {
        type: "array",
        items: { type: "string", minLength: 1 },
        minItems: 1,
      },
      description:
        'predicate_schema only: allowed constants keyed by argument name, e.g. {"severity": ["warning", "info"]}. Predicate facts must use a listed constant for those arguments; unlisted arguments stay open.',
      [ADVERTISED_DESCRIPTION]:
        "predicate_schema only: allowed constants keyed by argument name; unlisted arguments stay open.",
    },
    argument_aliases: {
      type: "object",
      additionalProperties: {
        type: "object",
        additionalProperties: { type: "string", minLength: 1 },
      },
      description:
        'predicate_schema only: legacy spellings keyed by argument name, each mapped to a declared constant, e.g. {"severity": {"warn": "warning"}}. kibi migrate rewrites facts that still use an alias.',
      [ADVERTISED_DESCRIPTION]:
        "predicate_schema only: legacy spellings keyed by argument name, each mapped to a declared constant.",
    },
    aliases: {
      type: "array",
      items: { type: "string" },
      description: "Optional vocabulary aliases for predicate discovery.",
    },
    examples: {
      type: "array",
      items: { type: "string" },
      description: "Optional ground-term examples for a predicate schema.",
    },
    part_of: {
      type: "array",
      items: { type: "string" },
      description:
        "subject only: defined subject keys this subject is a part of. A dotted key prefix that is itself a defined subject is broader already.",
      [ADVERTISED_DESCRIPTION]:
        "subject only: defined subject keys this subject is a part of.",
    },
    kind_of: {
      type: "array",
      items: { type: "string" },
      description:
        "subject only: defined subject keys this subject is a kind of (a read-only review is a kind of review view).",
    },
    distinct_from: {
      type: "array",
      items: { type: "string" },
      description:
        "subject facts: similar defined subject keys this subject was checked to differ from; property_value facts: subject_key.property_key of value facts that state a different quantity. The body says how. Silences subject-duplicate or quantity-duplicate for those pairs.",
      [ADVERTISED_DESCRIPTION]:
        "Keys this subject or value fact was checked to differ from; silences subject-duplicate and quantity-duplicate.",
    },
    semantic_inventory: {
      type: "array",
      description:
        "Requirement or ADR proposition ledger returned by kb_model mode analyze (CLI: kibi model); preserve entries while modeling each assertive span. An unmodeled normative, condition, exception or definition entry must carry `subjects`: the defined subject keys it is about.",
      [ADVERTISED_DESCRIPTION]:
        "Requirement or ADR proposition ledger from kb_model mode analyze; preserve entries while modeling each span.",
      items: { type: "object" },
    },
    pair_reviews: {
      type: "array",
      description:
        "Requirement only: verdicts on stored pairs (a relates_to edge or a shared subject) whose unmodeled claims cannot be modeled. Each entry: with (the other requirement, which a relates_to edge must link), verdict (no_conflict with separated_by naming the condition or term that separates them; interacts with resolved_by naming what resolves it: a scenario either requirement is specified_by, a fact either links, a third current requirement, or a condition or exception claim_key of either, never the two requirements themselves; conflict, which stays blocking until a person decides), claims (the claim_key of each unmodeled claim; a payload_hash is accepted and ignored) and origin (kind human or agent; on a must or firm pair, a verdict whose origin is missing or agent, or that sits on a requirement an agent wrote, counts only with approved_by from a person). Model the claims first; a verdict is the fallback.",
      [ADVERTISED_DESCRIPTION]:
        "Requirement only: verdicts on related pairs whose unmodeled claims cannot be modeled. Model the claims first.",
      items: { type: "object" },
    },
    rule_ir: {
      type: "object",
      description:
        "Schema-validated kibi.logic.v1 rule IR. It is persisted as data and never executed as caller-supplied Prolog.",
    },
    rule_hash: {
      type: "string",
      description: "Deterministic hash of canonical rule_ir.",
    },
    rule_schema_id: {
      type: "string",
      description: "Rule schema fact ID used to validate this rule.",
    },
    rule_name: { type: "string", description: "Stable rule schema name." },
    semantic_key: {
      type: "string",
      description:
        "Canonical semantic identity of the normalized logical model.",
    },
    claim_span_start: { type: "integer", minimum: 0 },
    claim_span_end: { type: "integer", minimum: 0 },
  },
  allOf: [
    CLAIM_PROVENANCE_CONDITIONAL,
    {
      if: { required: ["proof_receipts"] },
      // biome-ignore lint/suspicious/noThenProperty: JSON Schema conditional keyword.
      then: { required: ["verification_scope"] },
    },
  ],
  // title and status are required of a new entity, which validateUpsertInput
  // checks against the stored entity; an update inherits them.
} as const;

export const RELATIONSHIPS_SCHEMA = {
  type: "array",
  description:
    "Optional relationship rows to create in the same call. For requirement encoding, prefer `constrains` + `requires_property` for strict property facts or `requires_predicate` for ontology predicate facts. Side effect: asserts edges in KB.",
  [ADVERTISED_DESCRIPTION]: "Relationship rows to create in this call.",
  items: {
    type: "object",
    required: ["type", "from", "to"],
    properties: {
      type: {
        type: "string",
        enum: [
          "depends_on",
          "specified_by",
          "verified_by",
          "validates",
          "implements",
          "covered_by",
          "executable_for",
          "constrained_by",
          "constrains",
          "requires_property",
          "requires_predicate",
          "requires_rule",
          "guards",
          "publishes",
          "consumes",
          "supersedes",
          "restates",
          "assumes",
          "exempts",
          "relates_to",
        ],
        description:
          "Relationship type enum. Use only supported values. Direction semantics follow KB model (e.g., implements symbol->req, verified_by req/scenario->test, executable_for symbol->test).",
        [ADVERTISED_DESCRIPTION]:
          "Relationship type, e.g. implements (symbol->req), verified_by (req->test).",
      },
      from: {
        type: "string",
        description:
          "Source entity ID (must exist). Example: 'SYM-login-handler'.",
        [ADVERTISED_DESCRIPTION]: "Source entity ID (must exist).",
      },
      to: {
        type: "string",
        description: "Target entity ID (must exist). Example: 'REQ-cli-gc'.",
        [ADVERTISED_DESCRIPTION]: "Target entity ID (must exist).",
      },
    },
  },
} as const;
