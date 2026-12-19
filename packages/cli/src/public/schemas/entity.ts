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

import { ENTITY_ORIGIN_SCHEMA } from "../entity-origin.js";
import { EVIDENCE_LEVELS } from "../evidence-levels.js";
import {
  PROOF_BINDINGS_SCHEMA,
  PROOF_CONTRACT_SCHEMA,
} from "../proof-protocol.js";
import { PROOF_RECEIPT_SCHEMA } from "../proof-receipt.js";
// Typed fact field enums per proposal
import { SYMBOL_ROLES, type SymbolRole } from "../symbol-granularity.js";

type FactKind =
  | "subject"
  | "property_value"
  | "observation"
  | "meta"
  | "predicate_schema"
  | "predicate"
  | "rule_schema"
  | "rule";
type Operator =
  | "eq"
  | "neq"
  | "lt"
  | "lte"
  | "gt"
  | "gte"
  | "matches"
  | "includes"
  | "subset_of"
  | "excludes";
type ValueType = "string" | "int" | "number" | "bool";
type Polarity = "require" | "forbid" | "assert" | "deny";
type VerificationScope = "unit" | "integration" | "end_to_end";
type VerificationPerspective = "internal" | "consumer";

const factConditionals = JSON.parse(`[
  {
    "if": { "required": ["claim_key"] },
    "then": { "required": ["claim_text"] }
  },
  {
    "if": {
      "properties": {
        "type": { "const": "fact" },
        "fact_kind": { "const": "predicate_schema" }
      },
      "required": ["type", "fact_kind"]
    },
    "then": {
      "required": [
        "predicate_name",
        "predicate_arity",
        "argument_names",
        "argument_types"
      ]
    }
  },
  {
    "if": {
      "properties": {
        "type": { "const": "fact" },
        "fact_kind": { "const": "predicate" }
      },
      "required": ["type", "fact_kind"]
    },
    "then": {
      "required": ["predicate_name", "predicate_args", "canonical_key"],
      "properties": {
        "polarity": { "enum": ["assert", "deny"] }
      }
    }
  },
  {
    "if": {
      "properties": {
        "type": { "const": "fact" },
        "fact_kind": { "const": "rule_schema" }
      },
      "required": ["type", "fact_kind"]
    },
    "then": {
      "required": ["rule_name", "argument_names", "argument_types"]
    }
  },
  {
    "if": {
      "properties": {
        "type": { "const": "fact" },
        "fact_kind": { "const": "rule" }
      },
      "required": ["type", "fact_kind"]
    },
    "then": {
      "required": ["rule_ir", "rule_hash", "rule_schema_id", "rule_name", "semantic_key"]
    }
  },
  {
    "if": {
      "properties": {
        "type": { "const": "fact" },
        "fact_kind": { "const": "property_value" }
      },
      "required": ["type", "fact_kind"]
    },
    "then": {
      "properties": {
        "polarity": { "enum": ["require", "forbid"] }
      }
    }
  }
]`) as Array<Record<string, unknown>>;

// The persisted rule payload is still data, but its shape is constrained at
// the JSON boundary as well as by validateLogicIr.  Keeping this vocabulary
// closed prevents a raw_goal/raw Prolog field from entering an upsert payload.
const logicTermSchema = {
  oneOf: [
    {
      type: "object",
      required: ["kind", "name", "type"],
      properties: {
        kind: { const: "var" },
        name: { type: "string", pattern: "^[A-Z][A-Za-z0-9_]*$" },
        type: { type: "string", pattern: "^[a-z][a-z0-9_:.\\/-]*$" },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "value"],
      properties: {
        kind: { const: "const" },
        value: { type: "string", minLength: 1 },
        type: { type: "string", pattern: "^[a-z][a-z0-9_:.\\/-]*$" },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "value"],
      properties: {
        kind: { const: "number" },
        value: { type: "number" },
        unit: { type: "string", pattern: "^[a-z][a-z0-9_:.\\/-]*$" },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "value", "unit"],
      properties: {
        kind: { const: "duration" },
        value: { type: "number", minimum: 0 },
        unit: { type: "string", enum: ["ms", "s", "m", "h", "d", "w"] },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "value"],
      properties: {
        kind: { const: "timestamp" },
        value: { type: "string" },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "start", "end"],
      properties: {
        kind: { const: "interval" },
        start: { type: "string" },
        end: { type: "string" },
      },
      additionalProperties: false,
    },
  ],
};

const logicAtomSchema = {
  type: "object",
  required: ["kind", "name", "args"],
  properties: {
    kind: { const: "atom" },
    namespace: { type: "string", pattern: "^[a-z][a-z0-9_:.\\/-]*$" },
    name: { type: "string", pattern: "^[a-z][a-z0-9_:.\\/-]*$" },
    args: {
      type: "array",
      maxItems: 8,
      items: { $ref: "#/$defs/logicTerm" },
    },
    polarity: { enum: ["positive", "negative"] },
    closedWorld: { type: "boolean" },
  },
  additionalProperties: false,
};

const logicExpressionSchema = {
  oneOf: [
    { $ref: "#/$defs/logicAtom" },
    {
      type: "object",
      required: ["kind", "items"],
      properties: {
        kind: { enum: ["all", "any"] },
        items: {
          type: "array",
          minItems: 1,
          maxItems: 32,
          items: { $ref: "#/$defs/logicExpression" },
        },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "item"],
      properties: {
        kind: { const: "not" },
        item: { $ref: "#/$defs/logicAtom" },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "operator", "left", "right"],
      properties: {
        kind: { const: "compare" },
        operator: { enum: ["eq", "neq", "lt", "lte", "gt", "gte"] },
        left: { $ref: "#/$defs/logicTerm" },
        right: { $ref: "#/$defs/logicTerm" },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "atom", "operator", "value"],
      properties: {
        kind: { const: "count" },
        atom: { $ref: "#/$defs/logicAtom" },
        operator: { enum: ["eq", "neq", "lt", "lte", "gt", "gte"] },
        value: { type: "integer", minimum: 0 },
      },
      additionalProperties: false,
    },
    {
      type: "object",
      required: ["kind", "relation", "left", "right"],
      properties: {
        kind: { const: "temporal" },
        relation: {
          enum: ["before", "after", "during", "overlaps", "starts", "finishes"],
        },
        left: { $ref: "#/$defs/logicTerm" },
        right: { $ref: "#/$defs/logicTerm" },
      },
      additionalProperties: false,
    },
  ],
};

const logicRuleSchema = {
  type: "object",
  required: ["version", "kind", "modality"],
  properties: {
    version: { const: "kibi.logic.v1" },
    kind: { enum: ["atom", "rule", "constraint"] },
    modality: { enum: ["assert", "deny", "oblige", "permit", "forbid"] },
    head: { $ref: "#/$defs/logicAtom" },
    body: { $ref: "#/$defs/logicExpression" },
    variables: {
      type: "array",
      maxItems: 32,
      items: {
        type: "object",
        required: ["name", "type"],
        properties: {
          name: { type: "string", pattern: "^[A-Z][A-Za-z0-9_]*$" },
          type: { type: "string", pattern: "^[a-z][a-z0-9_:.\\/-]*$" },
          quantifier: { enum: ["forall", "exists"] },
        },
        additionalProperties: false,
      },
    },
    exceptions: {
      type: "array",
      maxItems: 16,
      items: { $ref: "#/$defs/logicExpression" },
    },
    scope: {
      type: "object",
      properties: {
        authority: { type: "string" },
        name: { type: "string" },
        tags: { type: "array", items: { type: "string" } },
      },
      additionalProperties: false,
    },
    validFrom: { type: "string" },
    validTo: { type: "string" },
    ruleSchemaId: { type: "string", minLength: 1 },
  },
  additionalProperties: false,
};

const entitySchema: Record<string, unknown> = {
  $id: "entity.schema.json",
  title: "Entity",
  type: "object",
  $defs: {
    logicTerm: logicTermSchema,
    logicAtom: logicAtomSchema,
    logicExpression: logicExpressionSchema,
    logicRule: logicRuleSchema,
  },
  properties: {
    id: { type: "string" },
    title: { type: "string" },
    status: {
      type: "string",
      enum: [
        "active",
        "inactive",
        "draft",
        "archived",
        "deleted",
        "approved",
        "rejected",
        "pending",
        "in_progress",
        "superseded",
        "open",
        "closed",
        "deprecated",
        "passing",
        "failing",
        "skipped",
        "proposed",
        "accepted",
        "removed",
        "retired",
      ],
    },
    created_at: { type: "string" },
    updated_at: { type: "string" },
    source: { type: "string" },
    tags: { type: "array", items: { type: "string" } },
    owner: { type: "string" },
    priority: { type: "string" },
    severity: { type: "string" },
    links: { type: "array", items: { type: "string" } },
    text_ref: { type: "string" },
    // Provenance of any authored entity: who wrote it and on what authority.
    origin: ENTITY_ORIGIN_SCHEMA,
    firmness: {
      type: "string",
      enum: ["firm", "default", "exploratory"],
      description:
        "Requirement and ADR only. How firmly the decision was made. firm: a human stated it as a rule; it needs a ref (origin.ref, or approval_ref on a requirement) to their words, and only a human may change it. default: a delegated or agent choice; a later agent may supersede it with evidence. exploratory: a flagged guess, expected to be revisited. When absent, it reads as default if an agent wrote the entity (origin.kind agent) and as firm otherwise (a person's, imported or migrated decision); set it explicitly when recording a decision.",
    },
    required_evidence: {
      type: "string",
      enum: [...EVIDENCE_LEVELS],
      description:
        "Requirement-only. The weakest evidence level this current requirement accepts; the evidence-floor check rule fails while its computed evidence level is lower. proved: a re-checkable certificate covers every case. tested: fresh passing E2E receipts cover every linked scenario. asserted: a person stands behind it. unverified: no floor. When absent, it is tested for a firm requirement and unverified otherwise.",
    },
    expects: {
      type: "string",
      enum: ["success", "rejection", "error"],
      description:
        "Scenario-only. The scenario's intended outcome. A scenario that expects success and assumes (via `assumes` facts) a value a current requirement forbids fails the scenario-feasibility check.",
    },
    proof_exempt: {
      type: "boolean",
      description:
        "Requirement-only. Marks a current requirement as intentionally outside E2E-proof scope; requires proof_exempt_reason.",
    },
    proof_exempt_reason: {
      type: "string",
      minLength: 1,
      description:
        "Requirement-only. Required when proof_exempt is true; surfaces as the applicability reason in coverage rows.",
    },
    retired_reason: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Requirement-only. Required when status is retired: why the behavior no longer exists, with the date or change that retired it. A retired requirement no longer governs, and nothing current may be owned only by it.",
    },
    approved_by: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Requirement-only. The human who approved this exception requirement. An exception (a requirement that exempts another and is specified_by a scenario) makes that success scenario feasible only when approved_by is set.",
    },
    approval_ref: {
      type: "string",
      minLength: 1,
      description:
        "Requirement-only. Optional reference to the approval decision record (ticket, ADR or review link) for an exception requirement.",
    },
    failure_side_waiver: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Requirement-only. Why the requirement has no failure side to test: its claims state a capability or an output shape, so there is no input or attempt for Kibi to refuse. Waives the happy_path_only gap once failure_side_waiver_approved_by is set.",
    },
    failure_side_waiver_approved_by: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Requirement-only. The person who accepted failure_side_waiver. Without it the waiver is reported as awaiting approval and the gap stays open.",
    },
    rationale: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Requirement-only. Why the requirement exists, in one or two sentences from whoever stated the intent. Explanation only: it is not part of the checked meaning.",
    },
    rests_on: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", minLength: 1, pattern: "\\S" },
      description:
        "Requirement-only. What the decision rests on, one entry per assumption in the words of whoever stated it, the condition itself, not the cue words, for example 'only one warehouse ships orders'. Explanation only: it is not part of the checked meaning. A requirement that supersedes this one keeps these unless its own write sets rests_on; drop one only when the person says it no longer holds, and send [] when they say none of them holds any more.",
    },
    exempts_claims: {
      type: "array",
      minItems: 1,
      uniqueItems: true,
      items: { type: "string", pattern: "^CLAIM-[A-F0-9]{16}$" },
      description:
        "Requirement-only. Narrows an exception requirement to individual clauses: the claim keys (from logic_claims) of the requirement it exempts whose constraints it waives. Without it the exception waives the whole exempted requirement.",
    },
    semantic_text: {
      type: "string",
      description:
        "Requirement-only authored prose whose exact UTF-8 bytes anchor the semantic inventory without replacing text_ref evidence.",
    },
    logic_claims: {
      type: "array",
      minItems: 1,
      uniqueItems: true,
      items: { type: "string", pattern: "^CLAIM-[A-F0-9]{16}$" },
    },
    semantic_clauses: {
      type: "array",
      minItems: 1,
      items: { type: "string", minLength: 1 },
    },
    semantic_inventory_version: {
      type: "string",
      const: "kibi.semantic-inventory.v1",
    },
    semantic_source_field: {
      type: "string",
      enum: ["semantic_text", "text_ref", "title"],
    },
    semantic_source_hash: {
      type: "string",
      pattern: "^[a-f0-9]{64}$",
    },
    semantic_inventory: {
      type: "array",
      items: {
        type: "object",
        required: ["claim_key", "claim_text", "role", "status", "span"],
        properties: {
          claim_key: { type: "string", pattern: "^CLAIM-[A-F0-9]{16}$" },
          claim_text: { type: "string", minLength: 1 },
          role: {
            type: "string",
            enum: [
              "normative",
              "definition",
              "descriptive",
              "condition",
              "exception",
              "rationale",
              "example",
              "subjective",
            ],
          },
          status: {
            type: "string",
            enum: [
              "modeled",
              "ambiguous",
              "ontology_gap",
              "nonlogical",
              "missing",
            ],
          },
          span: {
            type: "object",
            required: ["start", "end"],
            properties: {
              start: { type: "integer", minimum: 0 },
              end: { type: "integer", minimum: 0 },
            },
            additionalProperties: false,
          },
          semantic_key: { type: "string" },
          payload_hash: { type: "string" },
          reason: { type: "string" },
          // The subject facts an unmodeled claim is about (its anchors), so
          // Kibi can pair it with the other requirements on those subjects.
          subjects: {
            type: "array",
            uniqueItems: true,
            items: { type: "string", minLength: 1 },
          },
          // The advisor's hint for a quantified clause, kept so its receipt
          // propositions can be copied into the inventory unchanged.
          dimension: {
            type: "object",
            required: ["quantifier", "rewrites"],
            properties: {
              quantifier: { type: "string", minLength: 1 },
              rewrites: {
                type: "array",
                items: {
                  type: "string",
                  enum: ["bound", "rule", "count", "set"],
                },
              },
            },
            additionalProperties: false,
          },
        },
        additionalProperties: false,
      },
    },
    // Verdicts on stored pairs (a relates_to edge or a shared subject) whose
    // unmodeled claims cannot be modeled; related-requirement-unmodeled reads
    // them only while a relates_to edge links the pair.
    pair_reviews: {
      type: "array",
      items: {
        type: "object",
        required: ["with", "verdict"],
        properties: {
          with: { type: "string", minLength: 1 },
          verdict: {
            type: "string",
            enum: ["no_conflict", "interacts", "conflict"],
          },
          separated_by: { type: "string" },
          resolved_by: {
            type: "array",
            items: { type: "string", minLength: 1 },
          },
          claims: {
            type: "array",
            items: {
              anyOf: [
                { type: "string", minLength: 1 },
                {
                  type: "object",
                  required: ["claim_key"],
                  properties: {
                    claim_key: { type: "string", minLength: 1 },
                    // Accepted and ignored: the claim_key already names
                    // the claim the verdict covers.
                    payload_hash: { type: "string" },
                  },
                  additionalProperties: false,
                },
              ],
            },
          },
          note: { type: "string" },
          origin: {
            type: "object",
            properties: {
              kind: { type: "string", enum: ["human", "agent"] },
              ref: { type: "string" },
              approved_by: { type: "string" },
            },
            additionalProperties: false,
          },
        },
        additionalProperties: false,
      },
    },
    sourceFile: { type: "string" },
    granularity_reason: {
      type: "string",
      enum: [
        "config-artifact",
        "module-level-behavior",
        "extractor-miss",
        "legacy-link",
        "test-suite",
      ],
    },
    symbol_role: {
      type: "string",
      enum: [...SYMBOL_ROLES] satisfies SymbolRole[],
    },
    verification_scope: {
      type: "string",
      enum: ["unit", "integration", "end_to_end"] satisfies VerificationScope[],
    },
    verification_perspective: {
      type: "string",
      enum: ["internal", "consumer"] satisfies VerificationPerspective[],
    },
    proof_contract: PROOF_CONTRACT_SCHEMA,
    proof_bindings: PROOF_BINDINGS_SCHEMA,
    proof_receipts: {
      type: "array",
      items: PROOF_RECEIPT_SCHEMA,
    },
    type: {
      type: "string",
      enum: [
        "req",
        "scenario",
        "test",
        "adr",
        "flag",
        "event",
        "symbol",
        "fact",
      ],
    },
    // Typed fact fields - only valid when type === "fact"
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
      ] satisfies FactKind[],
    },
    subject_key: { type: "string" },
    property_key: { type: "string" },
    // matches: value_string is a JavaScript regular expression (u flag) the
    // property's values match as a whole; only string facts use it.
    // includes: every member of value_set has the property (the members
    // that have it include the set); subset_of: every member that has the
    // property is in value_set; excludes: no member of value_set has it.
    // Only set facts use these three.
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
    },
    value_type: {
      type: "string",
      enum: ["string", "int", "number", "bool", "set"],
    },
    value_string: { type: "string" },
    value_set: {
      type: "array",
      items: { type: "string", minLength: 1 },
      minItems: 1,
      uniqueItems: true,
    },
    value_int: { type: "integer" },
    value_number: { type: "number" },
    value_bool: { type: "boolean" },
    unit: { type: "string" },
    scope: { type: "string" },
    polarity: {
      type: "string",
      enum: ["require", "forbid", "assert", "deny"] satisfies Polarity[],
    },
    closed_world: { type: "boolean" },
    valid_from: { type: "string" },
    valid_to: { type: "string" },
    canonical_key: { type: "string" },
    claim_key: { type: "string", pattern: "^CLAIM-[A-F0-9]{16}$" },
    claim_text: { type: "string" },
    dimension_waiver: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Fact-only. Why the quantifier word in claim_text (each, every, all, or a cardinality bound) ranges over nothing, so the claim needs no count, set or rule. Waives dimension_unrepresented for the claim once dimension_waiver_approved_by is set.",
    },
    dimension_waiver_approved_by: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Fact-only. The person who accepted dimension_waiver. Without it the waiver is reported as awaiting approval and the gap stays open.",
    },
    case_waiver: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Fact-only. Why the edge cases Kibi derives from this fact (the value past a bound, a value outside a set) are covered some other way or cannot occur. Waives uncovered_case for the fact once case_waiver_approved_by is set.",
    },
    case_waiver_approved_by: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Fact-only. The person who accepted case_waiver. Without it the waiver is reported as awaiting approval and the gap stays open.",
    },
    domain_source: {
      type: "string",
      minLength: 1,
      pattern: "^SYM-\\S+$",
      description:
        "Fact-only, on a set fact (value_type set). The symbol (SYM-...) whose export is the domain the value_set names the members of, as the code defines it (hosts, operations, routes, statuses). kb_check reports domain-member-uncovered while a member of that export is missing from value_set or no passing test of the requirement records a case witness for it. The export is the symbol's title.",
    },
    domain_field: {
      type: "string",
      minLength: 1,
      pattern: "\\S",
      description:
        "Fact-only. With domain_source, the field of each record of a catalog export that names its member.",
    },
    predicate_name: { type: "string" },
    predicate_namespace: { type: "string" },
    predicate_arity: { type: "integer", minimum: 1 },
    argument_names: { type: "array", items: { type: "string" } },
    argument_types: { type: "array", items: { type: "string" } },
    argument_descriptions: { type: "array", items: { type: "string" } },
    // predicate_schema only: the argument names that determine the remaining
    // arguments. Rule comparison identifies two atoms of the predicate only
    // when their key arguments are identical.
    key_arguments: {
      type: "array",
      minItems: 1,
      uniqueItems: true,
      items: { type: "string", minLength: 1 },
    },
    aliases: { type: "array", items: { type: "string" } },
    examples: { type: "array", items: { type: "string" } },
    // subject only: defined subjects this subject is a part of or a kind of
    // (broader subjects), and defined subjects it was checked to differ from.
    part_of: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", minLength: 1 },
    },
    kind_of: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", minLength: 1 },
    },
    distinct_from: {
      type: "array",
      uniqueItems: true,
      items: { type: "string", minLength: 1 },
    },
    predicate_args: { type: "array", items: { type: "string" } },
    // predicate_schema only: allowed constants per argument name. Arguments
    // without an entry stay open; predicate facts must use a listed constant.
    argument_constants: {
      type: "object",
      additionalProperties: {
        type: "array",
        minItems: 1,
        uniqueItems: true,
        items: { type: "string", minLength: 1 },
      },
    },
    // predicate_schema only: legacy spellings per argument name, each mapped
    // to one declared constant. kibi migrate rewrites facts that use them.
    argument_aliases: {
      type: "object",
      additionalProperties: {
        type: "object",
        additionalProperties: { type: "string", minLength: 1 },
      },
    },
    rule_ir: { $ref: "#/$defs/logicRule" },
    rule_hash: { type: "string", pattern: "^[a-f0-9]{64}$" },
    rule_schema_id: { type: "string", minLength: 1 },
    rule_name: { type: "string", minLength: 1 },
    semantic_key: { type: "string", pattern: "^SEM-[A-F0-9]{24}$" },
    claim_span_start: { type: "integer", minimum: 0 },
    claim_span_end: { type: "integer", minimum: 0 },
  },
  required: [
    "id",
    "title",
    "status",
    "created_at",
    "updated_at",
    "source",
    "type",
  ],
  allOf: [
    {
      if: {
        properties: { type: { const: "req" } },
      },
      else: {
        not: { required: ["logic_claims"] },
      },
    },
    // Forbid fact-only fields on non-fact entities
    {
      if: {
        properties: { type: { const: "fact" } },
      },
      // Fact entities can have fact fields (no restriction)
      // Non-fact entities cannot have fact fields
      else: {
        not: {
          anyOf: [
            { required: ["fact_kind"] },
            { required: ["subject_key"] },
            { required: ["property_key"] },
            { required: ["operator"] },
            { required: ["value_type"] },
            { required: ["value_string"] },
            { required: ["value_int"] },
            { required: ["value_number"] },
            { required: ["value_bool"] },
            { required: ["value_set"] },
            { required: ["unit"] },
            { required: ["scope"] },
            { required: ["polarity"] },
            { required: ["closed_world"] },
            { required: ["valid_from"] },
            { required: ["valid_to"] },
            { required: ["canonical_key"] },
            { required: ["claim_key"] },
            { required: ["claim_text"] },
            { required: ["dimension_waiver"] },
            { required: ["dimension_waiver_approved_by"] },
            { required: ["case_waiver"] },
            { required: ["case_waiver_approved_by"] },
            { required: ["domain_source"] },
            { required: ["domain_field"] },
            { required: ["predicate_name"] },
            { required: ["predicate_namespace"] },
            { required: ["predicate_arity"] },
            { required: ["argument_names"] },
            { required: ["argument_types"] },
            { required: ["argument_descriptions"] },
            { required: ["key_arguments"] },
            { required: ["aliases"] },
            { required: ["examples"] },
            { required: ["part_of"] },
            { required: ["kind_of"] },
            { required: ["distinct_from"] },
            { required: ["predicate_args"] },
            { required: ["argument_constants"] },
            { required: ["argument_aliases"] },
            { required: ["rule_ir"] },
            { required: ["rule_hash"] },
            { required: ["rule_schema_id"] },
            { required: ["rule_name"] },
            { required: ["semantic_key"] },
            { required: ["claim_span_start"] },
            { required: ["claim_span_end"] },
          ],
        },
      },
    },
    {
      if: {
        properties: { type: { const: "test" } },
      },
      else: {
        not: {
          anyOf: [
            { required: ["verification_scope"] },
            { required: ["verification_perspective"] },
            { required: ["proof_contract"] },
            { required: ["proof_bindings"] },
            { required: ["proof_receipts"] },
          ],
        },
      },
    },
    {
      if: { required: ["proof_receipts"] },
      // biome-ignore lint/suspicious/noThenProperty: JSON Schema conditional keyword.
      then: { required: ["verification_scope"] },
    },
    {
      if: {
        properties: { type: { const: "req" } },
      },
      else: {
        not: {
          anyOf: [
            { required: ["semantic_inventory"] },
            { required: ["pair_reviews"] },
            { required: ["semantic_clauses"] },
            { required: ["semantic_text"] },
            { required: ["semantic_inventory_version"] },
            { required: ["semantic_source_field"] },
            { required: ["semantic_source_hash"] },
            { required: ["proof_exempt"] },
            { required: ["proof_exempt_reason"] },
            { required: ["retired_reason"] },
            { required: ["approved_by"] },
            { required: ["approval_ref"] },
            { required: ["failure_side_waiver"] },
            { required: ["failure_side_waiver_approved_by"] },
            { required: ["rationale"] },
            { required: ["rests_on"] },
            { required: ["exempts_claims"] },
            { required: ["required_evidence"] },
          ],
        },
      },
    },
    {
      if: {
        properties: { type: { enum: ["req", "adr"] } },
      },
      else: { not: { required: ["firmness"] } },
    },
    {
      if: {
        properties: { type: { const: "scenario" } },
      },
      else: { not: { required: ["expects"] } },
    },
    ...factConditionals,
  ],
  additionalProperties: false,
};

export default entitySchema;
