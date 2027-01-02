/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { createHash } from "node:crypto";
import { OperationError } from "../cli-errors.js";
import type { BaseEntity, FactFields } from "../types/entities.js";
import type { BaseRelationship } from "../types/relationships.js";
import { deriveTitle } from "./derive-title.js";
import { CANONICAL_ENTITY_PATHS } from "./kb-paths.js";
import { notStatedDefinition } from "./subject-definition.js";

const STRICT_CONFIDENCE_THRESHOLD = 0.7;

export interface SemanticClaim {
  source: string;
  subjectKey: string;
  propertyKey: string;
  operator:
    | "eq"
    | "gt"
    | "gte"
    | "lt"
    | "lte"
    | "neq"
    | "bool"
    | "polarity"
    | "matches"
    | "includes"
    | "subset_of"
    | "excludes";
  /** A list of strings is a set value (operator eq, includes, subset_of or excludes). */
  value: string | number | boolean | readonly string[];
  confidence: number;
  provenance?: string;
}

export interface StrictModelInput {
  claim: SemanticClaim;
  statement: string;
  /**
   * The requirement the write set writes. When set it replaces the minted
   * REQ-AUTO-<hash> id; fact ids, subject_key and the claim stay derived from
   * the claim.
   */
  requirementId?: string;
  /** Reads a stored fact, so a claim already written keeps its ids. */
  heldFact?: HeldFact | undefined;
}

type EntityProperties = Partial<
  Omit<BaseEntity, "created_at" | "updated_at"> & FactFields
> & {
  id: string;
  title: string;
  status: string;
  source: string;
};

export interface EntitySpec<
  TType extends "req" | "fact" = "req" | "fact",
  TProperties extends EntityProperties = EntityProperties,
> {
  type: TType;
  id: string;
  properties: TProperties;
  /** Authored body of the entity's document, when the write set sets one. */
  body?: string;
}

export type RelationshipSpec = Pick<
  BaseRelationship,
  "type" | "from" | "to" | "source" | "confidence"
>;

export interface StableRequirementIds {
  stableKey: string;
  reqId: string;
  subjectFactId: string;
  propertyFactId: string;
  observationFactId: string;
  normalizedSource: string;
  normalizedSubjectKey: string;
  normalizedPropertyKey: string;
  normalizedValue: string;
}

interface StrictRequirementWriteSet {
  req: EntitySpec<"req">;
  subjectFact: EntitySpec<"fact">;
  propertyFact: EntitySpec<"fact">;
  relationships: RelationshipSpec[];
  isStrict: true;
  confidence: number;
}

interface ObservationWriteSet {
  observationFact: EntitySpec<"fact">;
  relationships: RelationshipSpec[];
  isStrict: false;
  confidence: number;
}

export type StrictWriteSet = StrictRequirementWriteSet | ObservationWriteSet;

// The normalizers below need no trim: edge whitespace turns into a separator,
// which the last replace strips. A run of characters outside the kept class
// (the separator itself included) collapses to one separator.
export function normalizeSubjectKey(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[\\/]/g, ".")
    .replace(/[^a-z0-9.]+/g, "_")
    .replace(/\.+/g, ".")
    .replace(/(^[._]+|[._]+$)/g, "");

  if (!normalized) {
    throw new OperationError(
      "VALIDATION_FAILED",
      "Semantic claim subjectKey must normalize to a non-empty value",
    );
  }

  return normalized;
}

/**
 * Subject-key convention checked by `subject-key-shape`: dotted
 * component.aspect[.sub] with lowercase snake segments. Mirrors
 * valid_subject_key/1 in packages/core/src/semantic_quality.pl.
 */
export const SUBJECT_KEY_CONVENTION =
  /^[a-z][a-z0-9]*(?:_[a-z0-9]+)*(?:\.[a-z][a-z0-9]*(?:_[a-z0-9]+)*)+$/;

export function isConventionalSubjectKey(value: string): boolean {
  return SUBJECT_KEY_CONVENTION.test(value);
}

export function normalizePropertyKey(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_|_$/g, "");

  if (!normalized) {
    throw new OperationError(
      "VALIDATION_FAILED",
      "Semantic claim propertyKey must normalize to a non-empty value",
    );
  }

  return normalized;
}

export function buildStableRequirementIds(
  claim: SemanticClaim,
): StableRequirementIds {
  return stableIds(claim, normalizeStableValue(claim.value));
}

function stableIds(
  claim: SemanticClaim,
  normalizedValue: string,
): StableRequirementIds {
  const normalizedSource = normalizeSourceKey(claim.source);
  const normalizedSubjectKey = normalizeSubjectKey(claim.subjectKey);
  const normalizedPropertyKey = normalizePropertyKey(claim.propertyKey);
  const stableKey = [
    normalizedSource,
    normalizedSubjectKey,
    normalizedPropertyKey,
    claim.operator,
    normalizedValue,
  ].join(":");

  return {
    stableKey,
    reqId: buildEntityId("REQ-AUTO", `req:${stableKey}`),
    subjectFactId: buildEntityId("FACT-SUBJECT", `subject:${stableKey}`),
    propertyFactId: buildEntityId("FACT-PROP", `property:${stableKey}`),
    observationFactId: buildEntityId("FACT-OBS", `observation:${stableKey}`),
    normalizedSource,
    normalizedSubjectKey,
    normalizedPropertyKey,
    normalizedValue,
  };
}

/** The stored front matter and body of a fact, by id; undefined when none. */
export type HeldFact = (
  factId: string,
) => Readonly<Record<string, unknown>> | undefined;

/**
 * The ids of a claim in a knowledge base that may already hold it. A fact
 * written when the id was made from the readable token alone keeps that id if
 * it holds the same value, so modeling the claim again updates it; another
 * value under that id gets the collision-safe one.
 */
export function claimIds(
  claim: SemanticClaim,
  statement: string,
  heldFact?: HeldFact,
): StableRequirementIds {
  const minted = buildStableRequirementIds(claim);
  if (heldFact === undefined) return minted;
  const earlier = stableIds(claim, readableToken(claim.value));
  if (earlier.stableKey === minted.stableKey) return minted;
  const property = heldFact(earlier.propertyFactId);
  if (property !== undefined) {
    const holds = Object.entries({
      subject_key: earlier.normalizedSubjectKey,
      property_key: earlier.normalizedPropertyKey,
      ...buildPropertyFactFields(claim),
    }).every(
      ([field, value]) =>
        JSON.stringify(property[field]) === JSON.stringify(value),
    );
    if (holds) return earlier;
  }
  // An observation stores no typed value: its words say what it held.
  const observation = heldFact(earlier.observationFactId);
  const words = statement.trim();
  return [observation?.title, observation?.body].some(
    (text) => typeof text === "string" && text.trim() === words,
  )
    ? earlier
    : minted;
}

export function buildStrictWriteSet(input: StrictModelInput): StrictWriteSet {
  const statement = normalizeStatement(input.statement);
  const confidence = normalizeConfidence(input.claim.confidence);
  const minted = claimIds(input.claim, statement, input.heldFact);
  const requirementId = input.requirementId?.trim();
  const ids = requirementId ? { ...minted, reqId: requirementId } : minted;
  const textRef = normalizeTextRef(input.claim.provenance, input.claim.source);
  const metadataTags = buildMetadataTags({
    confidence,
    provenance: textRef,
  });
  const sourcePaths = resolveEntitySourcePaths();

  if (confidence < STRICT_CONFIDENCE_THRESHOLD) {
    const title = deriveTitle(statement);
    return {
      observationFact: {
        type: "fact",
        id: ids.observationFactId,
        properties: {
          id: ids.observationFactId,
          title,
          status: "active",
          source: buildEntitySourcePath(
            sourcePaths.facts,
            ids.observationFactId,
          ),
          text_ref: textRef,
          tags: buildUniqueTags([
            ...metadataTags,
            "lane:observation",
            "review:required",
          ]),
          fact_kind: "observation",
          subject_key: ids.normalizedSubjectKey,
          property_key: ids.normalizedPropertyKey,
          canonical_key: ids.stableKey,
        },
        // A first sentence does not hold a longer observation; the body does.
        ...(title === statement.replace(/[.\s]+$/, "")
          ? {}
          : { body: `${statement}\n` }),
      },
      relationships: [],
      isStrict: false,
      confidence,
    };
  }

  const req: EntitySpec<"req"> = {
    type: "req",
    id: ids.reqId,
    properties: {
      id: ids.reqId,
      title: deriveTitle(statement),
      status: "open",
      source: buildEntitySourcePath(sourcePaths.requirements, ids.reqId),
      text_ref: textRef,
      tags: buildUniqueTags([...metadataTags, "lane:strict"]),
    },
  };

  const subjectFact: EntitySpec<"fact"> = {
    type: "fact",
    id: ids.subjectFactId,
    properties: {
      id: ids.subjectFactId,
      title: humanizeKey(ids.normalizedSubjectKey),
      status: "active",
      source: buildEntitySourcePath(sourcePaths.facts, ids.subjectFactId),
      text_ref: textRef,
      tags: buildUniqueTags([...metadataTags, "lane:strict", "fact:subject"]),
      fact_kind: "subject",
      subject_key: ids.normalizedSubjectKey,
      canonical_key: ids.normalizedSubjectKey,
    },
    // Kibi never invents a definition: the body records where the subject is
    // named until a person defines it.
    body: notStatedDefinition(
      ids.normalizedSubjectKey,
      `requirement ${ids.reqId} ("${statement}")`,
    ),
  };

  const propertyFact: EntitySpec<"fact"> = {
    type: "fact",
    id: ids.propertyFactId,
    properties: {
      id: ids.propertyFactId,
      // The claim's own words, never "<key> = <value>".
      title: deriveTitle(statement),
      status: "active",
      source: buildEntitySourcePath(sourcePaths.facts, ids.propertyFactId),
      text_ref: textRef,
      tags: buildUniqueTags([
        ...metadataTags,
        "lane:strict",
        "fact:property_value",
      ]),
      fact_kind: "property_value",
      subject_key: ids.normalizedSubjectKey,
      property_key: ids.normalizedPropertyKey,
      canonical_key: ids.stableKey,
      ...buildPropertyFactFields(input.claim),
    },
  };

  // The two relationships differ by type, so there is nothing to dedupe.
  const relationships: RelationshipSpec[] = [
    {
      type: "constrains",
      from: req.id,
      to: subjectFact.id,
      source: input.claim.source,
      confidence,
    },
    {
      type: "requires_property",
      from: req.id,
      to: propertyFact.id,
      source: input.claim.source,
      confidence,
    },
  ];

  return {
    req,
    subjectFact,
    propertyFact,
    relationships,
    isStrict: true,
    confidence,
  };
}

export function modelRequirementClaims(
  inputs: ReadonlyArray<StrictModelInput>,
): StrictWriteSet[] {
  const seen = new Set<string>();
  const modeled: StrictWriteSet[] = [];

  for (const input of inputs) {
    const writeSet = buildStrictWriteSet(input);
    const stableId = writeSet.isStrict
      ? writeSet.req.id
      : writeSet.observationFact.id;
    if (seen.has(stableId)) {
      continue;
    }

    seen.add(stableId);
    modeled.push(writeSet);
  }

  return modeled;
}

function buildEntityId(prefix: string, value: string): string {
  const hash = createHash("sha256");
  hash.update(value);
  return `${prefix}-${hash.digest("hex").substring(0, 16).toUpperCase()}`;
}

export function normalizeSourceKey(value: string): string {
  const normalized = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");

  if (!normalized) {
    throw new Error(
      "Semantic claim source must normalize to a non-empty value",
    );
  }

  return normalized;
}

/**
 * A value as the lowercase token ids are made from. It does not tell every
 * value apart: "a+b" and "a*b" both read "a_b", and "^^" reads empty.
 */
function readableToken(
  value: string | number | boolean | readonly string[],
): string {
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);

  const members =
    typeof value === "string" ? [value] : [...new Set(value)].sort();
  // "_" is kept by the class, so runs of it collapse in a separate step.
  const normalized = members
    .join("|")
    .toLowerCase()
    .replace(/[^a-z0-9._-]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "");
  return normalized || "empty";
}

/**
 * The value's part of a claim's stable key. Lowercasing and turning spaces and
 * underscores into one "_" is all an ordinary value needs. Any other character
 * is lost in that step ("a+b" and "a*b" both read "a_b", "^^" reads empty), so
 * such a value also carries a hash of what the token lost: the value with each
 * run of letters and digits written as "x". The letters stay out of the hash,
 * so a token never carries a hash of a password inside the value. "~" never
 * comes out of the normalization, so a hashed token cannot equal an ordinary one.
 */
function normalizeStableValue(
  value: string | number | boolean | readonly string[],
): string {
  const normalized = readableToken(value);
  if (typeof value === "number" || typeof value === "boolean")
    return normalized;

  const members =
    typeof value === "string" ? [value] : [...new Set(value)].sort();
  const lossless = members.every((member) => /^[A-Za-z0-9._ -]*$/.test(member));
  if (lossless && normalized !== "empty") return normalized;

  const lost = JSON.stringify(typeof value === "string" ? value : members)
    .replace(/[A-Za-z0-9]+/g, "x")
    .replace(/[ _]+/g, " ");
  const digest = createHash("sha256").update(lost).digest("hex");
  return `${normalized}~${digest.substring(0, 12)}`;
}

function normalizeStatement(statement: string): string {
  const normalized = statement.trim();
  if (!normalized) {
    throw new Error("Strict modeling requires a non-empty prose statement");
  }
  return normalized;
}

export function normalizeTextRef(
  provenance: string | undefined,
  source: string,
): string {
  const value = provenance?.trim() || source.trim();
  if (!value) {
    throw new Error("Strict modeling requires claim provenance or source");
  }
  return value;
}

function normalizeConfidence(value: number): number {
  if (!Number.isFinite(value)) {
    return 0;
  }

  return Math.round(Math.min(1, Math.max(0, value)) * 100) / 100;
}

function toConfidenceBand(confidence: number): string {
  if (confidence >= 0.9) return "high";
  if (confidence >= 0.8) return "medium";
  return "low";
}

function buildMetadataTags({
  confidence,
  provenance,
}: {
  confidence: number;
  provenance: string;
}): string[] {
  return buildUniqueTags([
    "strict-modeling",
    `confidence:${confidence.toFixed(2)}`,
    `confidence-band:${toConfidenceBand(confidence)}`,
    `provenance:${normalizeSourceKey(provenance)}`,
  ]);
}

function buildUniqueTags(tags: string[]): string[] {
  return Array.from(new Set(tags));
}

function buildPropertyFactFields(claim: SemanticClaim): Partial<FactFields> {
  // Before the set branch: a polarity is one word, so an array is refused.
  if (claim.operator === "polarity") {
    return {
      operator: "eq",
      value_type: "bool",
      value_bool: true,
      polarity: normalizePolarityValue(scalarValue(claim.value)),
    };
  }
  if (Array.isArray(claim.value))
    return {
      operator: claim.operator as FactFields["operator"],
      value_type: "set",
      value_set: [...new Set(claim.value as readonly string[])].sort(),
    } as Partial<FactFields>;
  // A "matches" pattern is a string value, typed by the last branch below.
  if (claim.operator === "bool") {
    return {
      operator: "eq",
      value_type: "bool",
      value_bool: normalizeBooleanValue(scalarValue(claim.value)),
    };
  }

  return {
    operator: claim.operator,
    ...buildTypedValueFields(numericClaimValue(claim)),
  };
}

const ORDERING_OPERATORS = new Set(["gt", "gte", "lt", "lte"]);

// An ordering comparison is numeric by definition, so a numeric string value
// ("0", "2.5") is stored as int/number. Stored as a string it would be
// invisible to numeric contradiction checks.
function numericClaimValue(claim: SemanticClaim): string | number | boolean {
  // A number value passes the test as itself; a boolean never does.
  if (
    ORDERING_OPERATORS.has(claim.operator) &&
    /^\s*-?\d+(?:\.\d+)?\s*$/.test(String(claim.value))
  ) {
    return Number(claim.value);
  }
  return scalarValue(claim.value);
}

function buildTypedValueFields(
  value: string | number | boolean,
): Partial<FactFields> {
  if (typeof value === "boolean") {
    return {
      value_type: "bool",
      value_bool: value,
    };
  }

  if (typeof value === "number") {
    if (Number.isInteger(value)) {
      return {
        value_type: "int",
        value_int: value,
      };
    }

    return {
      value_type: "number",
      value_number: value,
    };
  }

  return {
    value_type: "string",
    value_string: value,
  };
}

function normalizePolarityValue(
  value: string | number | boolean,
): "require" | "forbid" {
  if (typeof value === "boolean") {
    return value ? "require" : "forbid";
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "require" || normalized === "forbid") {
      return normalized;
    }
  }

  throw new Error(
    "Polarity claims must use a boolean or the string 'require'/'forbid'",
  );
}

function normalizeBooleanValue(value: string | number | boolean): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }

  throw new Error(
    "Boolean claims must use a boolean or the string 'true'/'false'",
  );
}

function humanizeKey(value: string): string {
  return value
    .split(/[._-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function resolveEntitySourcePaths(): {
  requirements: string;
  facts: string;
} {
  // The canonical lanes are POSIX paths without a trailing slash.
  return {
    requirements: CANONICAL_ENTITY_PATHS.requirements,
    facts: CANONICAL_ENTITY_PATHS.facts,
  };
}

function buildEntitySourcePath(directory: string, entityId: string): string {
  return `${directory}/${entityId}.md`;
}

/**
 * The file an authored fact lives in: `.kb/facts/<id>.md`. Kibi writes every
 * fact there (the filename stem equals the id), so a plan that points at an
 * existing fact names this path.
 */
export function factSourcePath(factId: string): string {
  return buildEntitySourcePath(resolveEntitySourcePaths().facts, factId);
}

/** A claim value as one scalar: a set value joins its members. */
function scalarValue(
  value: string | number | boolean | readonly string[],
): string | number | boolean {
  return Array.isArray(value)
    ? (value as readonly string[]).join("|")
    : (value as string | number | boolean);
}
