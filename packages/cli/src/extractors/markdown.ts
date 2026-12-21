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
import { readFileSync } from "node:fs";
import Ajv, { type ErrorObject, type ValidateFunction } from "ajv";
import {
  FIRMNESS_VALUES,
  type Firmness,
  carriesFirmness,
  isFirmness,
} from "../decision-firmness.js";
import { withoutContextSections } from "../entity-body-context.js";
import {
  deriveFactClaimKey,
  semanticClaimKey,
} from "../operations/semantic-advisor/clauses.js";
import {
  type EntityOrigin,
  normalizeEntityOrigin,
} from "../public/entity-origin.js";
import { EVIDENCE_LEVELS } from "../public/evidence-levels.js";
import {
  PROOF_BINDINGS_SCHEMA,
  PROOF_CONTRACT_SCHEMA,
  type ProofBinding,
  type ProofContract,
} from "../public/proof-protocol.js";
import {
  type ProofReceipt,
  proofReceiptHistoryErrors,
} from "../public/proof-receipt.js";
import entitySchema from "../schemas/entity.schema.json" with { type: "json" };
import { loadYamlMemo as yamlLoad } from "../utils/yaml-memo.js";

// Typed fact field constants for extraction
const FACT_STRING_FIELDS = [
  "fact_kind",
  "subject_key",
  "property_key",
  "operator",
  "value_type",
  "value_string",
  "unit",
  "scope",
  "polarity",
  "valid_from",
  "valid_to",
  "canonical_key",
  "claim_key",
  "claim_text",
  "dimension_waiver",
  "dimension_waiver_approved_by",
  "case_waiver",
  "case_waiver_approved_by",
  "predicate_name",
  "predicate_namespace",
  "rule_ir",
  "argument_constants",
  "argument_aliases",
  "rule_hash",
  "rule_schema_id",
  "rule_name",
  "semantic_key",
] as const;

const FACT_NUMBER_FIELDS = [
  "value_int",
  "value_number",
  "predicate_arity",
  "claim_span_start",
  "claim_span_end",
] as const;
const FACT_BOOLEAN_FIELDS = ["value_bool", "closed_world"] as const;
const FACT_STRING_ARRAY_FIELDS = [
  "argument_names",
  "argument_types",
  "argument_descriptions",
  "key_arguments",
  "aliases",
  "examples",
  "predicate_args",
  "value_set",
  "part_of",
  "kind_of",
  "distinct_from",
] as const;
const FACT_ONLY_FIELDS = [
  ...FACT_STRING_FIELDS,
  ...FACT_NUMBER_FIELDS,
  ...FACT_BOOLEAN_FIELDS,
  ...FACT_STRING_ARRAY_FIELDS,
] as const;

const TEST_ENUM_FIELDS = [
  "verification_scope",
  "verification_perspective",
  "proof_contract",
  "proof_bindings",
  "proof_receipts",
] as const;

const ajv = new Ajv({ strict: false, allErrors: true });
// Compiled on first extraction: every CLI command imports this module, and
// most never extract Markdown entities.
let extractedEntityValidator: ValidateFunction | undefined;
function validateExtractedEntity(): ValidateFunction {
  extractedEntityValidator ??= ajv.compile(entitySchema);
  return extractedEntityValidator;
}

export interface ExtractedEntity {
  id: string;
  type: string;
  title: string;
  status: string;
  created_at: string;
  updated_at: string;
  source: string;
  tags?: string[];
  owner?: string;
  priority?: string;
  severity?: string;
  text_ref?: string;
  origin?: EntityOrigin;
  firmness?: Firmness;
  required_evidence?: "proved" | "tested" | "asserted" | "unverified";
  semantic_text?: string;
  logic_claims?: string[];
  semantic_clauses?: string[];
  semantic_inventory_version?: "kibi.semantic-inventory.v1";
  semantic_source_field?: "semantic_text" | "text_ref" | "title";
  semantic_source_hash?: string;
  granularity_reason?: string;
  symbol_kind?: string;
  symbol_role?: string;
  sourceLine?: number;
  sourceColumn?: number;
  sourceEndLine?: number;
  sourceEndColumn?: number;
  verification_scope?: "unit" | "integration" | "end_to_end";
  verification_perspective?: "internal" | "consumer";
  proof_exempt?: boolean;
  proof_exempt_reason?: string;
  retired_reason?: string;
  approved_by?: string;
  approval_ref?: string;
  failure_side_waiver?: string;
  failure_side_waiver_approved_by?: string;
  rationale?: string;
  rests_on?: string[];
  exempts_claims?: string[];
  expects?: "success" | "rejection" | "error";
  proof_contract?: ProofContract;
  proof_bindings?: readonly ProofBinding[];
  proof_receipts?: readonly ProofReceipt[];
  // Typed fact fields - only present when type === 'fact'
  fact_kind?:
    | "subject"
    | "property_value"
    | "observation"
    | "meta"
    | "predicate_schema"
    | "predicate"
    | "rule_schema"
    | "rule";
  subject_key?: string;
  property_key?: string;
  operator?:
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
  value_type?: "string" | "int" | "number" | "bool" | "set";
  value_string?: string;
  value_set?: string[];
  value_int?: number;
  value_number?: number;
  value_bool?: boolean;
  unit?: string;
  scope?: string;
  polarity?: "require" | "forbid" | "assert" | "deny";
  closed_world?: boolean;
  valid_from?: string;
  valid_to?: string;
  canonical_key?: string;
  claim_key?: string;
  claim_text?: string;
  dimension_waiver?: string;
  dimension_waiver_approved_by?: string;
  case_waiver?: string;
  case_waiver_approved_by?: string;
  predicate_name?: string;
  predicate_namespace?: string;
  predicate_arity?: number;
  argument_names?: string[];
  argument_types?: string[];
  argument_descriptions?: string[];
  key_arguments?: string[];
  aliases?: string[];
  examples?: string[];
  predicate_args?: string[];
  part_of?: string[];
  kind_of?: string[];
  distinct_from?: string[];
  rule_ir?: Record<string, unknown>;
  argument_constants?: Record<string, string[]>;
  argument_aliases?: Record<string, Record<string, string>>;
  rule_hash?: string;
  rule_schema_id?: string;
  rule_name?: string;
  semantic_key?: string;
  claim_span_start?: number;
  claim_span_end?: number;
  semantic_inventory?: readonly Record<string, unknown>[];
  pair_reviews?: readonly Record<string, unknown>[];
}

export interface ExtractedRelationship {
  type: string;
  from: string;
  to: string;
}

export interface ExtractionResult {
  entity: ExtractedEntity;
  relationships: ExtractedRelationship[];
  sourceFile?: string;
  /**
   * Space-separated normalized Markdown body tokens indexed into Prolog during
   * sync so lexical and candidate searches can filter `.md` entities in memory.
   */
  searchTokens?: string;
  /**
   * Set when the front matter states created_at. Without it the entity's
   * created_at is the extraction time, which sync must not read as an edit.
   */
  createdAtAuthored?: true;
}

export interface MarkdownExtractionOptions {
  readonly includeSearchTokens?: boolean;
}

/**
 * Extract deduplicated lowercase tokens from a Markdown body using both
 * kb.pl's delimiter set (`\s` and `-_./:#`) and alphanumeric word runs
 * (including camelCase splits) so punctuation-adjacent words remain searchable.
 */
export function extractMarkdownSearchTokens(body: string): string {
  const expanded = body.replace(
    /([a-z0-9])([A-Z])/g,
    (_whole, left: string, right: string) => `${left} ${right}`,
  );
  const lowered = `${body.toLowerCase()} ${expanded.toLowerCase()}`;
  const tokens = new Set<string>();
  for (const part of lowered.split(/\s+|[-_./:#]+/u)) {
    if (part.length > 0) tokens.add(part);
  }
  for (const match of lowered.matchAll(/[a-z0-9]+/g)) {
    if (match[0].length > 0) tokens.add(match[0]);
  }
  const compact = Array.from(
    body.toLowerCase().matchAll(/[a-z0-9]+/g),
    (match) => match[0],
  );
  for (let index = 0; index + 1 < compact.length; index += 1) {
    const pair = `${compact[index]}${compact[index + 1]}`;
    if (pair.length <= 48) tokens.add(pair);
  }
  return [...tokens].sort().join(" ");
}

type FrontmatterData = Record<string, unknown> &
  Partial<
    Omit<
      ExtractedEntity,
      "created_at" | "updated_at" | "valid_from" | "valid_to"
    >
  > & {
    created_at?: string | Date;
    updated_at?: string | Date;
    valid_from?: string | Date;
    valid_to?: string | Date;
    links?: Array<string | { type: string; target: string }>;
  };

const DEFAULT_STATUS_BY_TYPE: Record<string, string> = {
  // Every other type defaults to "active".
  req: "open",
  scenario: "draft",
  test: "pending",
  adr: "proposed",
};

type RelationshipType =
  | "depends_on"
  | "executable_for"
  | "specified_by"
  | "verified_by"
  | "validates"
  | "implements"
  | "covered_by"
  | "constrained_by"
  | "constrains"
  | "requires_property"
  | "requires_predicate"
  | "requires_rule"
  | "guards"
  | "publishes"
  | "consumes"
  | "supersedes"
  | "restates"
  | "assumes"
  | "exempts"
  | "relates_to";

const VALID_RELATIONSHIP_TYPES = new Set<RelationshipType>([
  "depends_on",
  "executable_for",
  "specified_by",
  "verified_by",
  "validates",
  "implements",
  "covered_by",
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
]);

const VALID_RELATIONSHIP_DIRECTIONS: ReadonlyArray<{
  type: RelationshipType;
  from:
    | "req"
    | "scenario"
    | "test"
    | "adr"
    | "flag"
    | "event"
    | "symbol"
    | "fact";
  to:
    | "req"
    | "scenario"
    | "test"
    | "adr"
    | "flag"
    | "event"
    | "symbol"
    | "fact";
}> = [
  { type: "depends_on", from: "req", to: "req" },
  { type: "executable_for", from: "symbol", to: "test" },
  { type: "specified_by", from: "req", to: "scenario" },
  { type: "verified_by", from: "req", to: "test" },
  { type: "verified_by", from: "scenario", to: "test" },
  { type: "validates", from: "test", to: "req" },
  { type: "validates", from: "test", to: "scenario" },
  { type: "implements", from: "symbol", to: "req" },
  { type: "covered_by", from: "symbol", to: "test" },
  { type: "constrained_by", from: "symbol", to: "adr" },
  { type: "constrains", from: "req", to: "fact" },
  { type: "requires_property", from: "req", to: "fact" },
  { type: "requires_predicate", from: "req", to: "fact" },
  { type: "requires_rule", from: "req", to: "fact" },
  { type: "guards", from: "flag", to: "symbol" },
  { type: "guards", from: "flag", to: "event" },
  { type: "guards", from: "flag", to: "req" },
  { type: "publishes", from: "symbol", to: "event" },
  { type: "consumes", from: "symbol", to: "event" },
  { type: "supersedes", from: "adr", to: "adr" },
  { type: "supersedes", from: "req", to: "req" },
  { type: "restates", from: "req", to: "req" },
  { type: "assumes", from: "scenario", to: "fact" },
  { type: "exempts", from: "req", to: "req" },
];

const RELATIONSHIP_TYPE_DISPLAY_LIST = Array.from(VALID_RELATIONSHIP_TYPES)
  .sort()
  .join(", ");

function inferEntityTypeFromId(
  id: string,
):
  | "req"
  | "scenario"
  | "test"
  | "adr"
  | "flag"
  | "event"
  | "symbol"
  | "fact"
  | null {
  const upper = id.toUpperCase();
  if (upper.startsWith("REQ-")) return "req";
  if (upper.startsWith("SCEN-")) return "scenario";
  if (upper.startsWith("TEST-")) return "test";
  if (upper.startsWith("ADR-")) return "adr";
  if (upper.startsWith("FLAG-")) return "flag";
  if (upper.startsWith("EVENT-")) return "event";
  if (upper.startsWith("SYM-")) return "symbol";
  if (upper.startsWith("FACT-")) return "fact";
  return null;
}

function validateRelationshipType(
  type: string,
  filePath: string,
): asserts type is RelationshipType {
  if (!VALID_RELATIONSHIP_TYPES.has(type as RelationshipType)) {
    throw new FrontmatterError(
      `Invalid relationship type \"${type}\". Allowed types: ${RELATIONSHIP_TYPE_DISPLAY_LIST}`,
      filePath,
      {
        classification: "Invalid Relationship Type",
        hint: "Use one of the supported relationship types from relationship.schema.json.",
      },
    );
  }
}

function validateRelationshipDirection(
  type: RelationshipType,
  fromType: ExtractedEntity["type"],
  toId: string,
  filePath: string,
): void {
  if (type === "relates_to") {
    return;
  }

  const toType = inferEntityTypeFromId(toId);
  if (!toType) {
    return;
  }

  const valid = VALID_RELATIONSHIP_DIRECTIONS.some(
    (rule) =>
      rule.type === type && rule.from === fromType && rule.to === toType,
  );
  if (!valid) {
    const allowed = VALID_RELATIONSHIP_DIRECTIONS.filter(
      (rule) => rule.type === type,
    )
      .map((rule) => `${rule.from} -> ${rule.to}`)
      .join(", ");
    throw new FrontmatterError(
      `Invalid relationship direction for \"${type}\": ${fromType} -> ${toType}. Allowed: ${allowed}`,
      filePath,
      {
        classification: "Invalid Relationship Direction",
        hint: "Reverse the link direction or use the correct relationship type for these entity kinds.",
      },
    );
  }
}

export class FrontmatterError extends Error {
  public classification: string;
  public hint: string;
  public originalError: string | undefined;

  constructor(
    message: string,
    public filePath: string,
    options?: {
      classification?: string;
      hint?: string;
      originalError?: string;
    },
  ) {
    super(message);
    this.name = "FrontmatterError";
    this.classification = options?.classification || "Generic Error";
    this.hint = options?.hint || "Check the file for syntax errors.";
    this.originalError = options?.originalError;
  }

  override toString() {
    // The constructor always gives the error a non-empty hint.
    let msg = `${this.filePath}: [${this.classification}] ${this.message}\nHow to fix:\n- ${this.hint}`;
    if (this.originalError) {
      msg += `\n\nOriginal error: ${this.originalError}`;
    }
    return msg;
  }
}

function isObjectRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isVerificationScope(
  value: unknown,
): value is ExtractedEntity["verification_scope"] {
  return value === "unit" || value === "integration" || value === "end_to_end";
}

function isVerificationPerspective(
  value: unknown,
): value is ExtractedEntity["verification_perspective"] {
  return value === "internal" || value === "consumer";
}

/**
 * Splits a document into its front matter block and body. Delimiters are
 * whole lines of `---`; a `---` glued onto a value (`priority: must---`) or
 * inside a value does not close the block.
 */
function splitFrontmatter(
  content: string,
): { frontmatter: string; body: string } | "unclosed" | null {
  const trimmedStart = content.trimStart();
  const opening = /^---[^\S\r\n]*(?:\r?\n|$)/.exec(trimmedStart);
  if (!opening) {
    return null;
  }
  const rest = trimmedStart.slice(opening[0].length);
  // The newline after the closing delimiter stays at the start of the body,
  // which is only ever read trimmed.
  const closing = /^---[^\S\r\n]*$/m.exec(rest);
  if (!closing) {
    return "unclosed";
  }
  return {
    frontmatter: rest.slice(0, closing.index),
    body: rest.slice(closing.index + closing[0].length),
  };
}

/** The front matter mapping and body of a document with a closed block or none. */
function parseFrontmatter(
  content: string,
  split: { frontmatter: string; body: string } | null,
): {
  data: FrontmatterData;
  content: string;
} {
  if (split === null) {
    return { data: {}, content };
  }

  const parsed = yamlLoad(split.frontmatter);

  return {
    data: isObjectRecord(parsed) ? (parsed as FrontmatterData) : {},
    content: split.body,
  };
}

/**
 * The checked meaning derived from a requirement body before schema 8: every
 * line except headings, with list and quote markers removed. Context
 * sections were part of it. Schema 8 pins this value as `semantic_text` for
 * requirements that never stated one, so claim spans and hashes do not move.
 */
export function legacyRequirementSemanticText(body: string): string {
  return body
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .filter((line) => !/^\s{0,3}#{1,6}(?:\s|$)/.test(line))
    .map((line) => line.replace(/^\s*(?:(?:[-*+]|\d+[.)])\s+|>\s*)/, ""))
    .join("\n")
    .trim();
}

/**
 * The checked meaning derived from a requirement body: the legacy derivation
 * over the body with its context sections (Context, Rationale, Why,
 * Background, Source, Notes, Evidence) removed, so context never changes
 * what a requirement means.
 */
export function requirementSemanticText(body: string): string {
  return legacyRequirementSemanticText(withoutContextSections(body));
}

// The lookahead also refuses whitespace so the blanks after `title:` cannot
// backtrack and hide an opening quote or block indicator.
function hasLikelyUnquotedColonInTitle(frontmatter: string): boolean {
  return /^\s*title:\s*(?![\s"'>|])[^#\n]*:\s+\S/m.test(frontmatter);
}

export function detectEmbeddedEntities(
  data: Record<string, unknown>,
  entityType: string,
): string[] {
  if (entityType !== "req") {
    return [];
  }

  const detected: string[] = [];
  // Arrays are objects; undefined and other primitives are not embedded.
  const hasEmbeddedValue = (value: unknown): boolean =>
    value !== null && (typeof value === "object" || typeof value === "string");

  const scenarioFields = [
    "scenario",
    "scenarios",
    "given",
    "when",
    "then",
    "steps",
  ];
  for (const field of scenarioFields) {
    if (hasEmbeddedValue(data[field])) {
      detected.push("scenario");
      break;
    }
  }

  const testFields = [
    "test",
    "tests",
    "testCase",
    "testCases",
    "assertion",
    "assertions",
    "testStep",
    "testSteps",
  ];
  for (const field of testFields) {
    if (hasEmbeddedValue(data[field])) {
      detected.push("test");
      break;
    }
  }

  return detected;
}

function extractFromMarkdownContent(
  content: string,
  filePath: string,
  options: MarkdownExtractionOptions = {},
): ExtractionResult {
  const split = splitFrontmatter(content);
  try {
    if (split === "unclosed") {
      throw new FrontmatterError("Missing closing --- delimiter", filePath, {
        classification: "Missing closing ---",
        hint: "Ensure the frontmatter is enclosed between two '---' delimiter lines; a '---' appended to the last value does not close it.",
      });
    }

    const { data, content: body } = parseFrontmatter(content, split);

    const type = data.type || inferTypeFromPath(filePath);

    if (!type) {
      throw new FrontmatterError(
        "Could not determine entity type from path or frontmatter",
        filePath,
        {
          classification: "Missing Type",
          hint: "Add 'type: <type>' to frontmatter or place file in a typed directory (e.g., /requirements/).",
        },
      );
    }

    if (!data.title) {
      throw new FrontmatterError("Missing required field: title", filePath, {
        classification: "Missing Field",
        hint: "Add a 'title: ...' field to the YAML frontmatter.",
      });
    }

    const embeddedEntities = detectEmbeddedEntities(data, type);
    if (embeddedEntities.length > 0) {
      const entityTypes = embeddedEntities.join(" and ");
      throw new FrontmatterError(
        `Invalid embedded entity: requirement contains ${entityTypes} fields`,
        filePath,
        {
          classification: "Embedded Entity Violation",
          hint: `Move ${entityTypes} to separate entity files and declare typed relationship links there; Kibi owns the compiled relationship shards.`,
        },
      );
    }

    const id = data.id || generateId(filePath, data.title);

    const relationships: ExtractedRelationship[] = [];

    if (Array.isArray(data.links)) {
      for (const link of data.links) {
        if (typeof link === "string") {
          relationships.push({
            type: "relates_to",
            from: id,
            to: link,
          });
          continue;
        }

        // Strings were handled above; any other truthy value is read as a
        // typed link, and a primitive has no string type or target.
        if (
          link &&
          typeof link.type === "string" &&
          typeof link.target === "string"
        ) {
          validateRelationshipType(link.type, filePath);
          validateRelationshipDirection(
            link.type,
            type as ExtractedEntity["type"],
            link.target,
            filePath,
          );
          relationships.push({
            type: link.type,
            from: id,
            to: link.target,
          });
        }
      }
    }

    // Build base entity with explicit field list
    const authoredCreatedAt = normalizeDateLike(data.created_at);
    const entity: ExtractedEntity = {
      id,
      type,
      title: data.title,
      status: data.status || DEFAULT_STATUS_BY_TYPE[String(type)] || "active",
      created_at: authoredCreatedAt || new Date().toISOString(),
      updated_at:
        normalizeDateLike(data.updated_at) || new Date().toISOString(),
      source: filePath,
    };

    // Add optional base fields only if present
    if (data.tags !== undefined) entity.tags = data.tags;
    if (data.owner !== undefined) entity.owner = data.owner;
    if (data.priority !== undefined) entity.priority = data.priority;
    if (data.severity !== undefined) entity.severity = data.severity;
    if (data.text_ref !== undefined) {
      entity.text_ref = data.text_ref;
    }
    if (data.origin !== undefined) {
      const normalized = normalizeEntityOrigin(data.origin);
      if ("error" in normalized) {
        throw new FrontmatterError(
          `Invalid origin: ${normalized.error}`,
          filePath,
          {
            classification: "Invalid Entity Origin",
            hint: "Use origin: {kind: human|agent|migration|import, ref, approved_by, recorded_at}; only kind is required.",
          },
        );
      }
      entity.origin = normalized.origin;
    }
    if (type === "req" && data.semantic_text !== undefined) {
      entity.semantic_text = data.semantic_text;
    } else if (type === "req") {
      const semanticText = requirementSemanticText(body);
      if (semanticText) entity.semantic_text = semanticText;
    }
    if (type === "req" && Array.isArray(data.logic_claims)) {
      entity.logic_claims = data.logic_claims.filter(
        (value): value is string => typeof value === "string",
      );
    }
    if (type === "req" && Array.isArray(data.semantic_clauses)) {
      entity.semantic_clauses = data.semantic_clauses.filter(
        (value): value is string => typeof value === "string",
      );
    }
    if (type === "req" && data.semantic_inventory_version !== undefined) {
      entity.semantic_inventory_version = data.semantic_inventory_version;
    }
    if (type === "req" && data.semantic_source_field !== undefined) {
      entity.semantic_source_field = data.semantic_source_field;
    }
    if (type === "req" && data.semantic_source_hash !== undefined) {
      entity.semantic_source_hash = data.semantic_source_hash;
    }
    if (type === "scenario" && data.expects !== undefined) {
      if (
        data.expects !== "success" &&
        data.expects !== "rejection" &&
        data.expects !== "error"
      ) {
        throw new FrontmatterError(
          "Invalid expects; expected success, rejection or error",
          filePath,
          {
            classification: "Invalid Scenario Outcome",
            hint: "Set expects: success, expects: rejection or expects: error on the scenario.",
          },
        );
      }
      entity.expects = data.expects;
    }
    if (type === "req" && data.proof_exempt !== undefined) {
      if (typeof data.proof_exempt !== "boolean") {
        throw new FrontmatterError(
          "Invalid proof_exempt; expected true or false",
          filePath,
          {
            classification: "Invalid Proof Exemption Flag",
            hint: "Set proof_exempt: true with a non-empty proof_exempt_reason.",
          },
        );
      }
      entity.proof_exempt = data.proof_exempt;
    }
    if (type === "req" && data.proof_exempt_reason !== undefined) {
      if (
        typeof data.proof_exempt_reason !== "string" ||
        data.proof_exempt_reason.trim() === ""
      ) {
        throw new FrontmatterError(
          "Invalid proof_exempt_reason; expected a non-empty string",
          filePath,
          {
            classification: "Invalid Proof Exemption Reason",
            hint: "proof_exempt requires a non-empty proof_exempt_reason explaining why the requirement is outside E2E-proof scope.",
          },
        );
      }
      entity.proof_exempt_reason = data.proof_exempt_reason;
    }
    // Why a retired requirement no longer governs; retired-reason-missing
    // reads it.
    if (type === "req" && data.retired_reason !== undefined) {
      if (
        typeof data.retired_reason !== "string" ||
        data.retired_reason.trim() === ""
      ) {
        throw new FrontmatterError(
          "Invalid retired_reason; expected a non-empty string",
          filePath,
          {
            classification: "Invalid Retired Reason",
            hint: "Set retired_reason to why the behavior no longer exists, with the date or change that retired it, or remove the field.",
          },
        );
      }
      entity.retired_reason = data.retired_reason;
    }
    // Human approval of an exception requirement; only an approved exception
    // makes a success scenario feasible.
    for (const field of ["approved_by", "approval_ref"] as const) {
      if (type !== "req" || data[field] === undefined) continue;
      if (typeof data[field] !== "string" || data[field].trim() === "") {
        throw new FrontmatterError(
          `Invalid ${field}; expected a non-empty string`,
          filePath,
          {
            classification: "Invalid Exception Approval",
            hint: "Set approved_by to the approving person or role (and optionally approval_ref to the decision record) on the exception requirement.",
          },
        );
      }
      entity[field] = data[field];
    }
    // A requirement with no failure side to test records why, and who
    // accepted it; the waiver counts only once approved.
    for (const field of [
      "failure_side_waiver",
      "failure_side_waiver_approved_by",
    ] as const) {
      if (type !== "req" || data[field] === undefined) continue;
      if (typeof data[field] !== "string" || data[field].trim() === "") {
        throw new FrontmatterError(
          `Invalid ${field}; expected a non-empty string`,
          filePath,
          {
            classification: "Invalid Failure Side Waiver",
            hint: "Set failure_side_waiver to why the requirement has no input or attempt to refuse, and failure_side_waiver_approved_by to the person who accepted it.",
          },
        );
      }
      entity[field] = data[field];
    }
    // Why the requirement exists; requirement-rationale-missing reads it.
    if (type === "req" && data.rationale !== undefined) {
      if (typeof data.rationale !== "string" || data.rationale.trim() === "") {
        throw new FrontmatterError(
          "Invalid rationale; expected a non-empty string",
          filePath,
          {
            classification: "Invalid Rationale",
            hint: "Set rationale to one or two sentences saying why the requirement exists, or remove the field.",
          },
        );
      }
      entity.rationale = data.rationale;
    }
    // What the decision rests on, in the stater's words; search and the hooks
    // show it beside the requirement, and a superseding write carries it.
    if (type === "req" && data.rests_on !== undefined) {
      if (
        !Array.isArray(data.rests_on) ||
        data.rests_on.length === 0 ||
        data.rests_on.some(
          (value: unknown) => typeof value !== "string" || value.trim() === "",
        )
      ) {
        throw new FrontmatterError(
          "Invalid rests_on; expected a non-empty list of non-empty strings",
          filePath,
          {
            classification: "Invalid Rests On",
            hint: "List each assumption the decision rests on as one string in the words of whoever stated it, or remove the field.",
          },
        );
      }
      entity.rests_on = data.rests_on as string[];
    }
    // How firmly a requirement or ADR was decided; when absent, readers derive
    // it from the origin (default for an agent's write, else firm).
    if (data.firmness !== undefined) {
      if (!carriesFirmness(type) || !isFirmness(data.firmness)) {
        throw new FrontmatterError(
          carriesFirmness(type)
            ? `Invalid firmness; expected one of ${FIRMNESS_VALUES.join(", ")}`
            : "firmness is only allowed on type: req or adr",
          filePath,
          {
            classification: "Invalid Firmness",
            hint: "Use firm only for a rule a human stated (with origin.ref to their words), default for a delegated or agent choice, exploratory for a flagged guess; remove the field from other entity types.",
          },
        );
      }
      entity.firmness = data.firmness;
    }
    // The weakest evidence level the requirement accepts; the evidence-floor
    // rule reads it, and derives it from firmness when absent.
    if (data.required_evidence !== undefined) {
      if (
        type !== "req" ||
        !(EVIDENCE_LEVELS as readonly unknown[]).includes(
          data.required_evidence,
        )
      ) {
        throw new FrontmatterError(
          type === "req"
            ? "Invalid required_evidence; expected one of proved, tested, asserted, unverified"
            : "required_evidence is only allowed on type: req",
          filePath,
          {
            classification: "Invalid Required Evidence",
            hint: "Set required_evidence to the weakest evidence level the requirement accepts (proved, tested, asserted or unverified), or remove the field to derive it from firmness.",
          },
        );
      }
      entity.required_evidence = data.required_evidence as NonNullable<
        ExtractedEntity["required_evidence"]
      >;
    }
    if (type === "req" && Array.isArray(data.exempts_claims)) {
      entity.exempts_claims = data.exempts_claims.filter(
        (value): value is string => typeof value === "string",
      );
    }

    if (type !== "fact") {
      const invalidFactField = FACT_ONLY_FIELDS.find(
        (field) => data[field] !== undefined,
      );
      if (invalidFactField) {
        throw new FrontmatterError(
          `Fact-only fields are only allowed on type: fact (found ${invalidFactField})`,
          filePath,
          {
            classification: "Fact Field on Non-Fact Entity",
            hint: "Remove fact-only fields or change the entity type to fact.",
          },
        );
      }
    } else {
      // Typed fact fields, copied only onto facts.
      //
      // INTENTIONAL DYNAMIC CAST: The casts below assign parsed markdown frontmatter
      // values to ExtractedEntity fields. TypeScript cannot verify that a runtime string
      // from a const array (e.g., FACT_STRING_FIELDS) is a valid key of ExtractedEntity,
      // even though all fields are declared as optional properties on the interface.
      // Fields are validated against the JSON Schema (via validateExtractedEntity) below,
      // so any invalid field will be caught at runtime before the entity is returned.

      // String fields
      for (const field of FACT_STRING_FIELDS) {
        if (data[field] !== undefined) {
          // Normalize date fields
          if (field === "valid_from" || field === "valid_to") {
            (entity as unknown as Record<string, unknown>)[field] =
              normalizeDateLike(data[field]);
          } else {
            (entity as unknown as Record<string, unknown>)[field] = data[field];
          }
        }
      }

      // Number fields
      for (const field of FACT_NUMBER_FIELDS) {
        if (data[field] !== undefined) {
          (entity as unknown as Record<string, unknown>)[field] = data[field];
        }
      }

      // Boolean fields
      for (const field of FACT_BOOLEAN_FIELDS) {
        if (data[field] !== undefined) {
          (entity as unknown as Record<string, unknown>)[field] = data[field];
        }
      }

      for (const field of FACT_STRING_ARRAY_FIELDS) {
        if (Array.isArray(data[field])) {
          (entity as unknown as Record<string, unknown>)[field] = data[
            field
          ].filter((value): value is string => typeof value === "string");
        }
      }
    }

    if (type !== "test") {
      const invalidTestField = TEST_ENUM_FIELDS.find(
        (field) => data[field] !== undefined,
      );
      if (invalidTestField) {
        throw new FrontmatterError(
          `Test-only fields are only allowed on type: test (found ${invalidTestField})`,
          filePath,
          {
            classification: "Test Field on Non-Test Entity",
            hint: "Remove test-only fields or change the entity type to test.",
          },
        );
      }
    } else {
      if (data.verification_scope !== undefined) {
        if (!isVerificationScope(data.verification_scope)) {
          throw new FrontmatterError(
            "Invalid verification_scope; expected one of: unit, integration, end_to_end",
            filePath,
            {
              classification: "Invalid Test Verification Scope",
              hint: "Use one of: unit, integration, end_to_end.",
            },
          );
        }
        entity.verification_scope = data.verification_scope;
      }

      if (data.verification_perspective !== undefined) {
        if (!isVerificationPerspective(data.verification_perspective)) {
          throw new FrontmatterError(
            "Invalid verification_perspective; expected one of: internal, consumer",
            filePath,
            {
              classification: "Invalid Test Verification Perspective",
              hint: "Use one of: internal, consumer.",
            },
          );
        }
        entity.verification_perspective = data.verification_perspective;
      }

      if (data.proof_contract !== undefined) {
        if (!isObjectRecord(data.proof_contract)) {
          throw new FrontmatterError(
            "Invalid proof_contract; expected an object",
            filePath,
            {
              classification: "Invalid Test Proof Contract",
              hint: "Use the kibi.proof-contract.v1 object shape.",
            },
          );
        }
        const validateContract = ajv.compile(PROOF_CONTRACT_SCHEMA);
        if (!validateContract(data.proof_contract)) {
          throw new FrontmatterError(
            `Invalid proof_contract: ${ajv.errorsText(validateContract.errors)}`,
            filePath,
            {
              classification: "Invalid Test Proof Contract",
              hint: "Use the kibi.proof-contract.v1 object shape with explicit required_proofs obligations.",
            },
          );
        }
        entity.proof_contract = data.proof_contract as ProofContract;
      }

      if (data.proof_bindings !== undefined) {
        if (!Array.isArray(data.proof_bindings)) {
          throw new FrontmatterError(
            "Invalid proof_bindings; expected an array",
            filePath,
            {
              classification: "Invalid Test Proof Bindings",
              hint: "Each binding requires symbol_id and target; native_id, aliases, source_file, and line are optional.",
            },
          );
        }
        const validateBindings = ajv.compile(PROOF_BINDINGS_SCHEMA);
        if (!validateBindings(data.proof_bindings)) {
          throw new FrontmatterError(
            `Invalid proof_bindings: ${ajv.errorsText(validateBindings.errors)}`,
            filePath,
            {
              classification: "Invalid Test Proof Bindings",
              hint: "Each binding requires symbol_id and target; native_id, aliases, source_file, and line are optional.",
            },
          );
        }
        entity.proof_bindings = data.proof_bindings as ProofBinding[];
      }

      if (data.proof_receipts !== undefined) {
        if (!Array.isArray(data.proof_receipts)) {
          throw new FrontmatterError(
            "Invalid proof_receipts; expected an array",
            filePath,
            {
              classification: "Invalid Test Proof Receipts",
              hint: "Use kibi prove to append kibi.proof-receipt.v1 objects; receipts are engine-derived, never hand-authored.",
            },
          );
        }
        const normalizedReceipts = data.proof_receipts.map((value) => {
          if (
            typeof value !== "object" ||
            value === null ||
            Array.isArray(value)
          ) {
            return value;
          }
          // A receipt without date-like timestamps is rejected below, so only
          // YAML dates need rewriting.
          return {
            ...value,
            started_at: normalizeDateLike(value.started_at) ?? value.started_at,
            finished_at:
              normalizeDateLike(value.finished_at) ?? value.finished_at,
          };
        });
        entity.proof_receipts = normalizedReceipts;
        const errors = proofReceiptHistoryErrors(
          entity.id,
          entity.verification_scope,
          normalizedReceipts.filter(
            (value): value is Record<string, unknown> =>
              typeof value === "object" &&
              value !== null &&
              !Array.isArray(value),
          ),
        );
        if (errors.length > 0) {
          throw new FrontmatterError(errors.join("; "), filePath, {
            classification: "Invalid Test Proof Receipts",
            hint: "Bind every receipt to this test and its typed verification_scope, with unique IDs and ordered ISO-8601 timestamps.",
          });
        }
      }
    }

    if (type === "req" && Array.isArray(data.semantic_inventory)) {
      entity.semantic_inventory = data.semantic_inventory.filter(
        (value): value is Record<string, unknown> => isObjectRecord(value),
      );
    }
    if (type === "req" && Array.isArray(data.pair_reviews)) {
      entity.pair_reviews = data.pair_reviews.filter(
        (value): value is Record<string, unknown> => isObjectRecord(value),
      );
    }

    const validateEntity = validateExtractedEntity();
    if (!validateEntity(entity)) {
      // Ajv always sets errors when validation fails.
      const messages = (validateEntity.errors as ErrorObject[])
        .map((e) => `${e.instancePath || "root"}: ${e.message}`)
        .join("; ");
      throw new FrontmatterError(
        `Entity validation failed: ${messages}`,
        filePath,
        {
          classification: "Entity Validation Error",
          hint: "Fix the entity fields so they match the public schema.",
        },
      );
    }

    deriveFactClaimKey(entity as unknown as Record<string, unknown>);
    // claim_key is a fact-only field, and the schema requires claim_text
    // beside it.
    if (entity.claim_key !== undefined) {
      const expectedClaimKey = semanticClaimKey(entity.claim_text as string);
      if (entity.claim_key !== expectedClaimKey) {
        throw new FrontmatterError(
          `Entity validation failed: claim_key must equal the stable key derived from claim_text (expected '${expectedClaimKey}')`,
          filePath,
          {
            classification: "Logical Claim Provenance Mismatch",
            hint: "Use the claim_key returned by kb_semantic_advisor for this exact atomic clause.",
          },
        );
      }
    }

    return {
      entity,
      relationships,
      ...(options.includeSearchTokens === true
        ? { searchTokens: extractMarkdownSearchTokens(body) }
        : {}),
      ...(authoredCreatedAt ? { createdAtAuthored: true as const } : {}),
    };
  } catch (error) {
    if (error instanceof FrontmatterError) {
      throw error;
    }

    // Only js-yaml throws anything else, so a closed front matter block was
    // being parsed: an unclosed one was rejected above, and without one
    // nothing is parsed.
    const message = (error as Error).message;
    let classification = "Frontmatter YAML syntax error";
    let hint = "Check the YAML syntax in your frontmatter.";

    if (
      message.includes("incomplete explicit mapping pair") ||
      hasLikelyUnquotedColonInTitle(
        (split as { frontmatter: string }).frontmatter,
      )
    ) {
      classification = "Unquoted colon likely in title";
      hint =
        'Wrap values containing colons in quotes (e.g., title: "Foo: Bar").';
    } else if (
      message.includes("flow collection") ||
      message.includes("end of the stream")
    ) {
      classification = "Generic YAML mapping error";
      hint = "Check for unclosed brackets, braces, or quotes in your YAML.";
    }

    throw new FrontmatterError(
      `Failed to parse frontmatter: ${message}`,
      filePath,
      {
        classification,
        hint,
        originalError: message,
      },
    );
  }
}

export function extractFromMarkdownString(
  content: string,
  filePath: string,
  options?: MarkdownExtractionOptions,
): ExtractionResult {
  return extractFromMarkdownContent(content, filePath, options);
}

export function extractFromMarkdown(
  filePath: string,
  options?: MarkdownExtractionOptions,
): ExtractionResult {
  let content: string;
  try {
    content = readFileSync(filePath, "utf8");
  } catch (error) {
    throw new FrontmatterError(
      `Failed to read file: ${(error as Error).message}`,
      filePath,
      { classification: "File Read Error" },
    );
  }

  return extractFromMarkdownContent(content, filePath, options);
}

export function inferTypeFromPath(filePath: string): string | null {
  if (filePath.includes("/requirements/")) return "req";
  if (filePath.includes("/scenarios/")) return "scenario";
  if (filePath.includes("/tests/")) return "test";
  if (filePath.includes("/adr/")) return "adr";
  if (filePath.includes("/flags/")) return "flag";
  if (filePath.includes("/events/")) return "event";
  if (filePath.includes("/facts/")) return "fact";
  return null;
}

function generateId(filePath: string, title: string): string {
  const hash = createHash("sha256");
  hash.update(`${filePath}:${title}`);
  return hash.digest("hex").substring(0, 16);
}

export function normalizeDateLike(value: unknown): string | undefined {
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === "string") {
    return value;
  }
  return undefined;
}
