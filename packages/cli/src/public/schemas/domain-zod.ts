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
import {
  escapeAtom,
  toPrologAtom,
  toPrologNumber,
  toPrologString,
} from "../../prolog/codec.js";
import { EVIDENCE_LEVELS } from "../evidence-levels.js";
import { SYMBOL_ROLES } from "../symbol-granularity.js";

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
  readonly [DomainRelationshipType, RelationshipEndpoint, RelationshipEndpoint]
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
  ["guards", "flag", "symbol"],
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
  ["assumes", "scenario", "fact"],
  ["exempts", "req", "req"],
  ["supersedes", "adr", "adr"],
  ["supersedes", "req", "req"],
  ["restates", "req", "req"],
  ["relates_to", "_", "_"],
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

type PrologPropertyType =
  | "atom"
  | "string"
  | "datetime"
  | "uri"
  | "list"
  | "workspace_relpath"
  | "list_or_json"
  | "boolean"
  | "integer"
  | "number"
  | "atom_or_string";

type FieldCodecKind =
  | "id"
  | "atom"
  | "string"
  | "integer"
  | "number"
  | "boolean"
  | "string_list"
  | "json";

interface DomainFieldMeta {
  readonly prologType: PrologPropertyType;
  readonly codec: FieldCodecKind;
  readonly scope: "all" | readonly DomainEntityType[];
  readonly required?: boolean;
  readonly prologOptional?: boolean;
  readonly factField?: boolean;
}

function field<T extends z.ZodType>(schema: T, meta: DomainFieldMeta): T {
  return schema.meta(meta as unknown as Record<string, unknown>);
}

const stringList = (): z.ZodArray<z.ZodString> => z.array(z.string());
const jsonRecord = (): z.ZodType => z.unknown();

/**
 * Canonical Zod v4 registry of every entity property in Kibi.
 *
 * Drives:
 * 1. `ENTITY_FIELD_CODEC` (shared by `serialization.ts`, `persistence.ts`, `temp-kb.ts`)
 * 2. `packages/core/schema/entities.pl` (via `scripts/generate-entity-schema.mjs`)
 * 3. `packages/cli/src/public/schemas/entity.ts` & `entity.schema.json`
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
    prologType: "workspace_relpath",
    codec: "string",
    scope: "all",
  }),
  origin: field(jsonRecord(), {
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
    prologType: "string",
    codec: "string",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  approved_by: field(z.string(), {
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
    prologType: "string",
    codec: "string",
    scope: ["req"],
    prologOptional: true,
  }),
  rests_on: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["req"],
    prologOptional: true,
  }),
  exempts_claims: field(stringList(), {
    prologType: "list",
    codec: "string_list",
    scope: ["req"],
    prologOptional: true,
  }),
  firmness: field(firmnessSchema, {
    prologType: "atom",
    codec: "atom",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  required_evidence: field(z.enum(EVIDENCE_LEVELS), {
    prologType: "atom",
    codec: "atom",
    scope: ["req", "adr"],
    prologOptional: true,
  }),
  expects: field(scenarioExpectsSchema, {
    prologType: "atom",
    codec: "atom",
    scope: ["scenario"],
  }),

  // Typed fact fields
  fact_kind: field(factKindSchema, {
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
    prologType: "list",
    codec: "string_list",
    scope: ["fact"],
    factField: true,
  }),
  argument_constants: field(jsonRecord(), {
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

function readFieldMeta(schema: z.ZodType): DomainFieldMeta {
  const meta = z.globalRegistry.get(schema) as DomainFieldMeta | undefined;
  if (!meta) {
    throw new Error("Entity field schema is missing DomainFieldMeta");
  }
  return meta;
}

/**
 * Exhaustive, schema-derived field metadata table.
 * Single source of truth for Prolog serialization across mutation, sync, and temp-kb.
 */
export const ENTITY_FIELD_CODEC: Readonly<
  Record<EntityFieldName, DomainFieldMeta>
> = Object.fromEntries(
  Object.entries(ENTITY_FIELD_SCHEMAS).map(([name, schema]) => [
    name,
    readFieldMeta(schema),
  ]),
) as Readonly<Record<EntityFieldName, DomainFieldMeta>>;

const CODEC_GROUP_ORDER: Readonly<Record<FieldCodecKind, number>> = {
  id: 0,
  string: 1,
  json: 2,
  atom: 3,
  integer: 4,
  number: 4,
  boolean: 5,
  string_list: 6,
};

function factFieldOrder(name: EntityFieldName, meta: DomainFieldMeta): number {
  if (name === "rule_ir") return 20;
  if (meta.codec === "json") return 21;
  if (name === "value_set") return 61;
  if (name === "part_of" || name === "kind_of" || name === "distinct_from") {
    return 62;
  }
  return CODEC_GROUP_ORDER[meta.codec] * 10;
}

const FACT_FIELD_ENTRIES: ReadonlyArray<
  readonly [EntityFieldName, DomainFieldMeta]
> = (
  Object.entries(ENTITY_FIELD_CODEC) as Array<
    [EntityFieldName, DomainFieldMeta]
  >
)
  .filter(([, meta]) => meta.factField === true)
  .sort(
    ([nameA, metaA], [nameB, metaB]) =>
      factFieldOrder(nameA, metaA) - factFieldOrder(nameB, metaB),
  );

/**
 * Serializes a single entity property value to a Prolog term using the
 * schema-derived `ENTITY_FIELD_CODEC`.
 */
export function serializeEntityFieldValue(key: string, value: unknown): string {
  const meta = (
    ENTITY_FIELD_CODEC as Record<string, DomainFieldMeta | undefined>
  )[key];
  if (meta?.codec === "id" && typeof value === "string") {
    return `'${escapeAtom(value)}'`;
  }
  if (meta?.codec === "json") {
    return toPrologString(JSON.stringify(value));
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => toPrologString(String(item))).join(",")}]`;
  }
  if (typeof value === "string") {
    return meta?.codec === "atom" ? toPrologAtom(value) : toPrologString(value);
  }
  if (typeof value === "number") {
    return toPrologNumber(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  return toPrologString(String(value));
}

/**
 * Serializes all typed fact fields present on an extracted entity into
 * `key=PrologTerm` entries for sync persistence and scratch KB projection.
 */
export function serializeTypedFactFields(
  entity: Readonly<Record<string, unknown>>,
): string[] {
  const pairs: string[] = [];
  for (const [fieldName, meta] of FACT_FIELD_ENTRIES) {
    const value = entity[fieldName];
    if (value === undefined || value === null) {
      continue;
    }
    switch (meta.codec) {
      case "string":
        pairs.push(`${fieldName}=${toPrologString(String(value))}`);
        break;
      case "json":
        pairs.push(`${fieldName}=${toPrologString(JSON.stringify(value))}`);
        break;
      case "atom":
        pairs.push(`${fieldName}=${toPrologAtom(String(value))}`);
        break;
      case "integer":
        if (typeof value === "number" && Number.isInteger(value)) {
          pairs.push(`${fieldName}=${toPrologNumber(value)}`);
        }
        break;
      case "number":
        if (typeof value === "number") {
          pairs.push(`${fieldName}=${toPrologNumber(value)}`);
        }
        break;
      case "boolean":
        if (typeof value === "boolean") {
          pairs.push(`${fieldName}=${value ? "true" : "false"}`);
        }
        break;
      case "string_list":
        if (Array.isArray(value)) {
          pairs.push(
            `${fieldName}=[${value.map((item) => toPrologString(String(item))).join(",")}]`,
          );
        }
        break;
      default:
        break;
    }
  }
  return pairs;
}

/**
 * Generates `packages/core/schema/entities.pl` from `ENTITY_TYPES` and
 * `ENTITY_FIELD_CODEC`.
 */
export function generateEntitiesProlog(): string {
  const lines: string[] = [
    "% GENERATED FROM packages/cli/src/public/schemas/domain-zod.ts — DO NOT EDIT.",
    "% Run `bun --filter @getkibi/cli run schema:generate` to regenerate.",
    "% Module: kibi_entities",
    ":- module(kibi_entities, [entity_type/1, entity_property/3, required_property/2, optional_property/2]).",
    "",
    "% Entity types",
  ];
  for (const entityType of ENTITY_TYPES) {
    lines.push(`entity_type(${entityType}).`);
  }
  lines.push("", "% entity_property(EntityType, Property, Type).");
  for (const [name, meta] of Object.entries(ENTITY_FIELD_CODEC)) {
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
  for (const [name, meta] of Object.entries(ENTITY_FIELD_CODEC)) {
    if (meta.required) {
      lines.push(`required_property(Type, ${name}) :- entity_type(Type).`);
    }
  }
  lines.push("", "% Optional properties");
  for (const [name, meta] of Object.entries(ENTITY_FIELD_CODEC)) {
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
    "% GENERATED FROM packages/cli/src/public/schemas/domain-zod.ts — DO NOT EDIT.",
    "% Run `bun --filter @getkibi/cli run schema:generate` to regenerate.",
    "% Module: kibi_relationships",
    ":- module(kibi_relationships, [relationship_type/1, valid_relationship/3, relationship_metadata/1]).",
    "",
    "% Relationship types",
  ];
  for (const relType of RELATIONSHIP_TYPES) {
    lines.push(`relationship_type(${relType}).`);
  }
  lines.push("", "% valid_relationship(RelType, FromType, ToType).");
  for (const [relType, fromType, toType] of VALID_RELATIONSHIP_RULES) {
    lines.push(`valid_relationship(${relType}, ${fromType}, ${toType}).`);
  }
  lines.push(
    "",
    "% Relationship metadata fields (some optional)",
    `relationship_metadata([${RELATIONSHIP_METADATA_FIELDS.join(", ")}]).`,
  );
  return `${lines.join("\n")}\n`;
}
