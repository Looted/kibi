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

import { z } from "zod";
import { EVIDENCE_LEVELS } from "../evidence-levels.js";
import { SYMBOL_ROLES } from "../symbol-granularity.js";
import type { DomainFieldMeta } from "./domain-codec.js";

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

export type DomainEntityType = (typeof ENTITY_TYPES)[number];
const entityTypeSchema = z.enum(ENTITY_TYPES);

const FACT_KINDS = [
  "subject",
  "property_value",
  "observation",
  "meta",
  "predicate_schema",
  "predicate",
  "rule_schema",
  "rule",
] as const;
export type DomainFactKind = (typeof FACT_KINDS)[number];
const factKindSchema = z.enum(FACT_KINDS);

const FACT_OPERATORS = [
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
] as const;
export type DomainOperator = (typeof FACT_OPERATORS)[number];
const operatorSchema = z.enum(FACT_OPERATORS);

const FACT_VALUE_TYPES = ["string", "int", "number", "bool"] as const;
export type DomainValueType = (typeof FACT_VALUE_TYPES)[number];
const valueTypeSchema = z.enum(FACT_VALUE_TYPES);

const FACT_POLARITIES = ["require", "forbid", "assert", "deny"] as const;
export type DomainPolarity = (typeof FACT_POLARITIES)[number];
const polaritySchema = z.enum(FACT_POLARITIES);

const VERIFICATION_SCOPES = ["unit", "integration", "end_to_end"] as const;
export type DomainVerificationScope = (typeof VERIFICATION_SCOPES)[number];
const verificationScopeSchema = z.enum(VERIFICATION_SCOPES);

const VERIFICATION_PERSPECTIVES = ["internal", "consumer"] as const;
export type DomainVerificationPerspective =
  (typeof VERIFICATION_PERSPECTIVES)[number];
const verificationPerspectiveSchema = z.enum(VERIFICATION_PERSPECTIVES);

const FIRMNESS_LEVELS = ["firm", "default", "exploratory"] as const;
const firmnessSchema = z.enum(FIRMNESS_LEVELS);

const SCENARIO_EXPECTS = ["success", "rejection", "error"] as const;
const scenarioExpectsSchema = z.enum(SCENARIO_EXPECTS);

export const RELATIONSHIP_TYPES = [
  "depends_on",
  "executable_for",
  "specified_by",
  "verified_by",
  "validates",
  "implements",
  "covered_by",
  "constrained_by",
  "guards",
  "publishes",
  "consumes",
  "relates_to",
  "supersedes",
  "restates",
  "constrains",
  "requires_property",
  "requires_predicate",
  "requires_rule",
  "assumes",
  "exempts",
] as const;
export type DomainRelationshipType = (typeof RELATIONSHIP_TYPES)[number];

/**
 * The order `relationship.schema.json` publishes; `relationships.pl` keeps the
 * order above.
 */
const PUBLISHED_RELATIONSHIP_TYPES = [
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
] as const satisfies readonly DomainRelationshipType[];
const relationshipTypeSchema = z.enum(RELATIONSHIP_TYPES);

const RELATIONSHIP_METADATA_FIELDS = [
  "created_at",
  "created_by",
  "source",
  "confidence",
] as const;

type RelationshipEndpoint = DomainEntityType | "_";

/**
 * The endpoint types each relationship accepts; `_` is any entity type. The
 * Prolog schema is generated from this table and the Markdown and symbol
 * manifest extractors check link directions against it.
 */
export const VALID_RELATIONSHIP_RULES: ReadonlyArray<
  readonly [
    DomainRelationshipType,
    RelationshipEndpoint,
    RelationshipEndpoint,
    /** Lines written above the rule in `relationships.pl`. */
    comment?: readonly string[],
  ]
> = [
  ["depends_on", "req", "req"],
  ["executable_for", "symbol", "test"],
  ["specified_by", "req", "scenario"],
  ["specified_by", "adr", "scenario"],
  ["verified_by", "req", "test"],
  ["verified_by", "adr", "test"],
  ["verified_by", "scenario", "test"],
  ["validates", "test", "req"],
  ["validates", "test", "adr"],
  ["validates", "test", "scenario"],
  ["implements", "symbol", "req"],
  ["covered_by", "symbol", "test"],
  ["constrained_by", "symbol", "adr"],
  ["guards", "flag", "symbol", ["% guards can target symbol, event, or req"]],
  ["guards", "flag", "event"],
  ["guards", "flag", "req"],
  ["publishes", "symbol", "event"],
  ["consumes", "symbol", "event"],
  ["constrains", "req", "fact"],
  ["constrains", "adr", "fact"],
  ["requires_property", "req", "fact"],
  ["requires_property", "adr", "fact"],
  ["requires_predicate", "req", "fact"],
  ["requires_predicate", "adr", "fact"],
  ["requires_rule", "req", "fact"],
  ["requires_rule", "adr", "fact"],
  [
    "assumes",
    "scenario",
    "fact",
    [
      "",
      "%% assumes(+ScenarioId, +FactId)",
      "%% The scenario's outcome depends on the property_value fact holding (for",
      '%% example "the order total is 0"). Checked against current requirements by',
      "%% the scenario-feasibility rule.",
    ],
  ],
  [
    "exempts",
    "req",
    "req",
    [
      "",
      "%% exempts(+ExceptionReqId, +BaseReqId)",
      "%% An approved exception requirement exempts the scenarios it specifies from",
      "%% BaseReqId's property constraints. BaseReqId stays current and unchanged.",
    ],
  ],
  [
    "supersedes",
    "adr",
    "adr",
    [
      "",
      "%% supersedes(+NewAdrId, +OldAdrId)",
      "%% NewAdrId is the decision that replaces OldAdrId.",
      "%% OldAdrId's status should be archived or deprecated as a consequence.",
    ],
  ],
  ["supersedes", "req", "req"],
  [
    "restates",
    "req",
    "req",
    [
      "",
      "%% restates(+ReqId, +OtherReqId)",
      "%% ReqId intentionally restates OtherReqId (for example a product requirement",
      "%% echoed in a platform requirement). Both stay current; the pair is exempt",
      "%% from domain-redundancy. Use supersedes when one replaces the other.",
    ],
  ],
  ["relates_to", "_", "_", ["% escape hatch - allow any to any"]],
];

export const relationshipZodSchema = z
  .object({
    type: relationshipTypeSchema,
    from: z.string(),
    to: z.string(),
    created_at: z.string().optional(),
    created_by: z.string().optional(),
    source: z.string().optional(),
    confidence: z.number().min(0).max(1).optional(),
  })
  .strict();

/** Field metadata plus the comment written above it in `entities.pl`. */
interface DomainFieldDeclaration extends DomainFieldMeta {
  readonly comment?: readonly string[];
}

function field<T extends z.ZodType>(
  schema: T,
  meta: DomainFieldDeclaration,
): T {
  return schema.meta(meta as unknown as Record<string, unknown>);
}

const stringList = (): z.ZodArray<z.ZodString> => z.array(z.string());
const jsonRecord = (): z.ZodType => z.unknown();

/**
 * Canonical Zod v4 registry of every entity property in Kibi.
 *
 * `scripts/generate-entity-schema.mjs` writes from it:
 * 1. `domain.generated.ts`, the field table that `domain-codec.ts` serializes with
 * 2. `packages/core/schema/entities.pl`
 *
 * The entity JSON Schema (`entity.ts`) is written by hand; a test holds its
 * property names and types to this registry.
 */
export const ENTITY_FIELD_SCHEMAS = {
  // Base required properties (all entity types)
  id: field(z.string(), {
    prologType: "atom",
    codec: "id",
    scope: "all",
    required: true,
  }),
  title: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: "all",
    required: true,
  }),
  status: field(z.string(), {
    prologType: "atom",
    codec: "atom",
    scope: "all",
    required: true,
  }),
  created_at: field(z.string(), {
    prologType: "datetime",
    codec: "string",
    scope: "all",
    required: true,
  }),
  updated_at: field(z.string(), {
    prologType: "datetime",
    codec: "string",
    scope: "all",
    required: true,
  }),
  source: field(z.string(), {
    prologType: "uri",
    codec: "string",
    scope: "all",
    required: true,
  }),

  // Base optional properties (all entity types)
  tags: field(stringList(), {
    comment: ["", "% Optional properties"],
    prologType: "list",
    codec: "string_list",
    scope: "all",
    prologOptional: true,
  }),
  owner: field(z.string(), {
    prologType: "atom",
    codec: "atom",
    scope: "all",
    prologOptional: true,
  }),
  priority: field(z.string(), {
    prologType: "atom",
    codec: "atom",
    scope: "all",
    prologOptional: true,
  }),
  severity: field(z.string(), {
    prologType: "atom",
    codec: "atom",
    scope: "all",
    prologOptional: true,
  }),
  links: field(z.array(z.unknown()), {
    prologType: "list",
    codec: "string_list",
    scope: "all",
    prologOptional: true,
  }),
  text_ref: field(z.string(), {
    prologType: "uri",
    codec: "string",
    scope: "all",
    prologOptional: true,
  }),
  sourceFile: field(z.string(), {
    comment: [
      "% Workspace-relative source paths only (no absolute / .. escapes).",
    ],
    prologType: "workspace_relpath",
    codec: "string",
    scope: "all",
  }),
  origin: field(jsonRecord(), {
    comment: [
      "% Provenance of any authored entity: a JSON object (kind, ref, approved_by,",
      "% recorded_at) naming who authored it and on what authority.",
    ],
    prologType: "list_or_json",
    codec: "json",
    scope: "all",
    prologOptional: true,
  }),

  // Requirement / ADR / Scenario properties
  semantic_text: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  logic_claims: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  semantic_clauses: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  semantic_inventory_version: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  semantic_source_field: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  semantic_source_hash: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  semantic_inventory: field(jsonRecord(), {
    prologType: "list_or_json",
    codec: "json",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  pair_reviews: field(jsonRecord(), {
    comment: [
      "% Verdicts on stored pairs whose unmodeled claims cannot be modeled",
      "% (related-requirement-unmodeled): with, verdict, separated_by or",
      "% resolved_by, claims and origin.",
    ],
    prologType: "list_or_json",
    codec: "json",
    scope: ["req"],
    prologOptional: true,
  }),
  proof_exempt: field(z.boolean(), {
    prologType: "boolean",
    codec: "boolean",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  proof_exempt_reason: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  retired_reason: field(z.string(), {
    comment: [
      "% Why a retired requirement no longer governs (required with status retired).",
    ],
    prologType: "string",
    codec: "string",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  approved_by: field(z.string(), {
    comment: [
      "% Human approval of an exception requirement (one that `exempts` another).",
      "% Only an approved exception makes a success scenario feasible.",
    ],
    prologType: "string",
    codec: "string",
    scope: ["req"],
    prologOptional: true,
  }),
  approval_ref: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["req"],
    prologOptional: true,
  }),
  failure_side_waiver: field(z.string(), {
    comment: [
      "% Why a requirement has no failure side to test (its claims state a",
      "% capability or output shape), and the human who accepted that.",
    ],
    prologType: "string",
    codec: "string",
    scope: ["req"],
    prologOptional: true,
  }),
  failure_side_waiver_approved_by: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["req"],
    prologOptional: true,
  }),
  rationale: field(z.string(), {
    comment: [
      "% Why the requirement exists, in the words of whoever stated the intent.",
      "% Explanation only: it is never part of the checked meaning.",
    ],
    prologType: "string",
    codec: "string",
    scope: ["req"],
    prologOptional: true,
  }),
  rests_on: field(stringList(), {
    comment: [
      "% What the decision rests on, in the words of whoever stated it (a stopgap",
      '% such as "only one warehouse ships orders for now"). Explanation',
      "% only, like rationale; carried to a requirement that supersedes it.",
    ],
    prologType: "list",
    codec: "string_list",
    scope: ["req"],
    prologOptional: true,
  }),
  exempts_claims: field(stringList(), {
    comment: [
      "% Claim keys of the exempted requirement an exception waives (all when absent).",
    ],
    prologType: "list",
    codec: "string_list",
    scope: ["req"],
    prologOptional: true,
  }),
  firmness: field(firmnessSchema, {
    comment: [
      "% How firmly a requirement or ADR was decided: firm, default or exploratory.",
      "% Absent reads as default when an agent wrote the entity, otherwise as firm.",
    ],
    prologType: "atom",
    codec: "atom",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  required_evidence: field(z.enum(EVIDENCE_LEVELS), {
    comment: [
      "% The weakest evidence level a current requirement accepts: proved, tested,",
      "% asserted or unverified. Absent: tested when firm, otherwise unverified.",
    ],
    prologType: "atom",
    codec: "atom",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  expects: field(scenarioExpectsSchema, {
    comment: ["% Intended outcome of a scenario: success, rejection or error."],
    prologType: "atom",
    codec: "atom",
    scope: ["scenario"],
  }),

  // Typed fact fields
  fact_kind: field(factKindSchema, {
    comment: ["", "% Typed fact fields - only valid for fact entities"],
    prologType: "atom",
    codec: "atom",
    scope: ["fact"],
    factField: true,
  }),
  subject_key: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  property_key: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  operator: field(operatorSchema, {
    prologType: "atom",
    codec: "atom",
    scope: ["fact"],
    factField: true,
  }),
  value_type: field(valueTypeSchema, {
    prologType: "atom",
    codec: "atom",
    scope: ["fact"],
    factField: true,
  }),
  value_string: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  value_int: field(z.number().int(), {
    prologType: "integer",
    codec: "integer",
    scope: ["fact"],
    factField: true,
  }),
  value_number: field(z.number(), {
    prologType: "number",
    codec: "number",
    scope: ["fact"],
    factField: true,
  }),
  value_bool: field(z.boolean(), {
    prologType: "boolean",
    codec: "boolean",
    scope: ["fact"],
    factField: true,
  }),
  value_set: field(stringList(), {
    comment: ["% The exact members of a set fact (value_type set)."],
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  unit: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  scope: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  polarity: field(polaritySchema, {
    prologType: "atom",
    codec: "atom",
    scope: ["fact"],
    factField: true,
  }),
  closed_world: field(z.boolean(), {
    prologType: "boolean",
    codec: "boolean",
    scope: ["fact"],
    factField: true,
  }),
  valid_from: field(z.string(), {
    prologType: "datetime",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  valid_to: field(z.string(), {
    prologType: "datetime",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  canonical_key: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  claim_key: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  claim_text: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  dimension_waiver: field(z.string(), {
    comment: [
      "% Why a quantifier word in claim_text ranges over nothing, so the claim",
      "% needs no dimension, and the human who accepted that.",
    ],
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  dimension_waiver_approved_by: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  case_waiver: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  case_waiver_approved_by: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  domain_source: field(z.string(), {
    comment: [
      "% The code-read domain (a symbol's export, optionally a field of its records)",
      "% whose members the fact's value_set names.",
    ],
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  domain_field: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  predicate_name: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  predicate_namespace: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  predicate_arity: field(z.number().int(), {
    prologType: "integer",
    codec: "number",
    scope: ["fact"],
    factField: true,
  }),
  argument_names: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  argument_types: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  argument_descriptions: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  key_arguments: field(stringList(), {
    comment: [
      "% Predicate-schema functional dependency: the named arguments determine the",
      "% remaining ones, so two atoms with equal keys describe the same fact.",
    ],
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  argument_constants: field(jsonRecord(), {
    comment: [
      "% Predicate-schema vocabularies are JSON objects serialized as strings.",
    ],
    prologType: "string",
    codec: "json",
    scope: ["fact"],
    factField: true,
  }),
  argument_aliases: field(jsonRecord(), {
    prologType: "string",
    codec: "json",
    scope: ["fact"],
    factField: true,
  }),
  aliases: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  examples: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  predicate_args: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  part_of: field(stringList(), {
    comment: [
      "% Subject facts: broader subjects (part_of, kind_of) and similar subjects",
      "% checked to differ (distinct_from), each a list of subject keys.",
    ],
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  kind_of: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  distinct_from: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  rule_ir: field(jsonRecord(), {
    prologType: "string",
    codec: "json",
    scope: ["fact"],
    factField: true,
  }),
  rule_hash: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  rule_schema_id: field(z.string(), {
    comment: [
      "% Rule schema references are JSON strings at the public boundary, but the",
      "% Prolog peer represents entity identifiers as atoms.  Accept both forms so",
      "% decoded rule facts validate without losing the typed reference.",
    ],
    prologType: "atom_or_string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  rule_name: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  semantic_key: field(z.string(), {
    prologType: "string",
    codec: "string",
    scope: ["fact"],
    factField: true,
  }),
  claim_span_start: field(z.number().int(), {
    prologType: "integer",
    codec: "number",
    scope: ["fact"],
    factField: true,
  }),
  claim_span_end: field(z.number().int(), {
    prologType: "integer",
    codec: "number",
    scope: ["fact"],
    factField: true,
  }),

  // Typed symbol metadata fields
  symbol_role: field(z.enum(SYMBOL_ROLES), {
    comment: [
      "",
      "% Typed symbol metadata fields - only valid for symbol entities",
    ],
    prologType: "atom",
    codec: "atom",
    scope: ["symbol"],
  }),
  granularity_reason: field(z.string(), {
    prologType: "atom",
    codec: "atom",
    scope: ["symbol"],
  }),
  sourceLine: field(z.number().int(), {
    prologType: "integer",
    codec: "number",
    scope: ["symbol"],
  }),
  sourceColumn: field(z.number().int(), {
    prologType: "integer",
    codec: "number",
    scope: ["symbol"],
  }),
  sourceEndLine: field(z.number().int(), {
    prologType: "integer",
    codec: "number",
    scope: ["symbol"],
  }),
  sourceEndColumn: field(z.number().int(), {
    prologType: "integer",
    codec: "number",
    scope: ["symbol"],
  }),

  // Typed test verification fields
  verification_scope: field(verificationScopeSchema, {
    comment: [
      "",
      "% Typed test verification fields - only valid for test entities",
    ],
    prologType: "atom",
    codec: "atom",
    scope: ["test"],
    prologOptional: true,
  }),
  verification_perspective: field(verificationPerspectiveSchema, {
    prologType: "atom",
    codec: "atom",
    scope: ["test"],
    prologOptional: true,
  }),
  proof_contract: field(jsonRecord(), {
    prologType: "list_or_json",
    codec: "json",
    scope: ["test"],
    prologOptional: true,
  }),
  proof_bindings: field(jsonRecord(), {
    prologType: "string",
    codec: "json",
    scope: ["test"],
    prologOptional: true,
  }),
  proof_receipts: field(jsonRecord(), {
    prologType: "string",
    codec: "json",
    scope: ["test"],
    prologOptional: true,
  }),
} as const;

export type EntityFieldName = keyof typeof ENTITY_FIELD_SCHEMAS;

// `field()` registers a declaration for every entity field schema.
function readDeclaration(schema: z.ZodType): DomainFieldDeclaration {
  return z.globalRegistry.get(schema) as unknown as DomainFieldDeclaration;
}

const FIELD_DECLARATIONS = Object.entries(ENTITY_FIELD_SCHEMAS).map(
  ([name, schema]) => [name, readDeclaration(schema)] as const,
);

/**
 * The field table derived from the schemas. Runtime code reads the copy of it
 * in `domain.generated.ts`.
 */
export function deriveEntityFieldCodec(): Record<
  EntityFieldName,
  DomainFieldMeta
> {
  return Object.fromEntries(
    FIELD_DECLARATIONS.map(([name, { comment: _comment, ...meta }]) => [
      name,
      meta,
    ]),
  ) as Record<EntityFieldName, DomainFieldMeta>;
}

/** The JSON Schema of a relationship, derived from `relationshipZodSchema`. */
export function deriveRelationshipJsonSchema(): Record<string, unknown> {
  const { $schema: _schema, ...generated } = z.toJSONSchema(
    relationshipZodSchema,
  ) as Record<string, unknown>;
  return {
    ...generated,
    $id: "relationship.schema.json",
    title: "Relationship",
    properties: {
      ...(generated["properties"] as Record<string, unknown>),
      type: { type: "string", enum: [...PUBLISHED_RELATIONSHIP_TYPES] },
    },
  };
}

/** A value as the TypeScript literal Biome would format it. */
function literal(value: unknown, indent: string, used: number): string {
  if (Array.isArray(value)) {
    const items = value.map((item) =>
      Array.isArray(item)
        ? literal(item, `${indent}  `, indent.length + 2)
        : literal(item, indent, 0),
    );
    const flat = `[${items.join(", ")}]`;
    if (used + flat.length + 1 <= 80 && !flat.includes("\n")) return flat;
    return `[\n${items.map((item) => `${indent}  ${item},`).join("\n")}\n${indent}]`;
  }
  if (value !== null && typeof value === "object") {
    const lines = Object.entries(value).map(([key, item]) => {
      const name = /^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key);
      const prefix = `${indent}  ${name}: `;
      return `${prefix}${literal(item, `${indent}  `, prefix.length)},`;
    });
    return `{\n${lines.join("\n")}\n${indent}}`;
  }
  if (
    typeof value === "string" &&
    value.includes('"') &&
    !value.includes("'")
  ) {
    return `'${JSON.stringify(value).slice(1, -1).replaceAll('\\"', '"')}'`;
  }
  return JSON.stringify(value);
}

/** Generates `domain.generated.ts`, the Zod-free form of this module. */
export function generateDomainTables(): string {
  const declare = (name: string, type: string, value: unknown): string => {
    const prefix = `export const ${name}: ${type} =`;
    return `${prefix} ${literal(value, "", prefix.length + 1)};`;
  };
  return [
    "// GENERATED FROM domain-zod.ts — DO NOT EDIT.",
    "// Run `bun --filter @getkibi/cli run schema:generate` to regenerate.",
    'import type { DomainFieldMeta } from "./domain-codec.js";',
    'import type { DomainRelationshipType } from "./domain-zod.js";',
    "",
    declare(
      "ENTITY_FIELD_CODEC",
      "Readonly<Record<string, DomainFieldMeta>>",
      deriveEntityFieldCodec(),
    ),
    "",
    declare(
      "RELATIONSHIP_JSON_SCHEMA",
      "Readonly<Record<string, unknown>>",
      deriveRelationshipJsonSchema(),
    ),
    "",
    declare(
      "VALID_RELATIONSHIP_RULES",
      "ReadonlyArray<\n  readonly [DomainRelationshipType, string, string, (readonly string[])?]\n>",
      VALID_RELATIONSHIP_RULES,
    ),
    "",
  ].join("\n");
}

/**
 * Generates `packages/core/schema/entities.pl` from `ENTITY_TYPES` and
 * `ENTITY_FIELD_SCHEMAS`.
 */
export function generateEntitiesProlog(): string {
  const lines: string[] = [
    "% GENERATED FROM packages/cli/src/public/schemas/domain-zod.ts - DO NOT EDIT.",
    "% Run `bun --filter @getkibi/cli run schema:generate` to regenerate.",
    "% Module: kibi_entities",
    "% Entity type and property definitions for Kibi knowledge base",
    ":- module(kibi_entities, [entity_type/1, entity_property/3, required_property/2, optional_property/2]).",
    "",
    "% Entity types",
  ];
  for (const entityType of ENTITY_TYPES) {
    lines.push(`entity_type(${entityType}).`);
  }
  lines.push(
    "",
    "% entity_property(EntityType, Property, Type).",
    "% Basic typing hints (atom, string, datetime, list, uri)",
  );
  for (const [name, meta] of FIELD_DECLARATIONS) {
    lines.push(...(meta.comment ?? []));
    if (meta.scope === "all") {
      lines.push(`entity_property(_, ${name}, ${meta.prologType}).`);
    } else {
      for (const entityType of meta.scope) {
        lines.push(
          `entity_property(${entityType}, ${name}, ${meta.prologType}).`,
        );
      }
    }
  }
  lines.push("", "% Required properties for all entity types");
  for (const [name, meta] of FIELD_DECLARATIONS) {
    if (meta.required) {
      lines.push(`required_property(Type, ${name}) :- entity_type(Type).`);
    }
  }
  lines.push("", "% Optional properties for all entity types");
  for (const [name, meta] of FIELD_DECLARATIONS) {
    if (!meta.prologOptional) continue;
    if (meta.scope === "all") {
      lines.push(`optional_property(Type, ${name}) :- entity_type(Type).`);
    } else {
      for (const entityType of meta.scope) {
        lines.push(`optional_property(${entityType}, ${name}).`);
      }
    }
  }
  return `${lines.join("\n")}\n`;
}

/**
 * Generates `packages/core/schema/relationships.pl` from `RELATIONSHIP_TYPES`,
 * `VALID_RELATIONSHIP_RULES`, and `RELATIONSHIP_METADATA_FIELDS`.
 */
export function generateRelationshipsProlog(): string {
  const lines: string[] = [
    "% GENERATED FROM packages/cli/src/public/schemas/domain-zod.ts - DO NOT EDIT.",
    "% Run `bun --filter @getkibi/cli run schema:generate` to regenerate.",
    "% Module: kibi_relationships",
    "% Relationship type definitions and valid entity combinations",
    ":- module(kibi_relationships, [relationship_type/1, valid_relationship/3, relationship_metadata/1]).",
    "",
    "% Relationship types",
  ];
  for (const relType of RELATIONSHIP_TYPES) {
    lines.push(`relationship_type(${relType}).`);
  }
  lines.push("", "% valid_relationship(RelType, FromType, ToType).");
  for (const [relType, fromType, toType, comment] of VALID_RELATIONSHIP_RULES) {
    lines.push(...(comment ?? []));
    lines.push(`valid_relationship(${relType}, ${fromType}, ${toType}).`);
  }
  lines.push(
    "",
    "% Relationship metadata fields (some optional)",
    `relationship_metadata([${RELATIONSHIP_METADATA_FIELDS.join(", ")}]).`,
  );
  return `${lines.join("\n")}\n`;
}
