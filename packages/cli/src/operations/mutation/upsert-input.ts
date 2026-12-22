import { VALID_RELATIONSHIP_DIRECTIONS } from "../../extractors/manifest.js";
import {
  type Reading,
  differingForms,
  normalizedOf,
  readForms,
  readingOf,
} from "../../public/operations/input-forms.js";
import {
  type InputRecovery,
  type NormalizedInput,
  placeholder,
} from "../../public/operations/input-recovery.js";
import { ENTITY_TYPES } from "../../public/operations/specs/mutation-schemas.js";
import entitySchema from "../../public/schemas/entity.js";

/**
 * The shapes kb_upsert reads as the canonical input it advertises. The `.kb`
 * manifests write a relationship as `{type, target}`, the entity that holds
 * it being the source; kb_upsert's `relationships` take `{from, to, type}`.
 * An agent that copies the manifest shape is understood when the upserted
 * entity can be the source of that type, and is otherwise refused with the
 * input it should send.
 */

/** The issue of a refusal that a retry with the {from, to, type} rows fixes. */
export const RELATIONSHIP_SHAPE_ISSUE = {
  rule: "relationship_source_unreachable",
  field: "relationships.*.from",
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** The entity types `type` may start from, and those it may end at. */
function endpointsOf(type: string): { from: string[]; to: string[] } {
  const rules = VALID_RELATIONSHIP_DIRECTIONS.filter(
    (rule) => rule.type === type,
  );
  return {
    from: [...new Set(rules.map((rule) => rule.from))],
    to: [...new Set(rules.map((rule) => rule.to))],
  };
}

/** Whether a relationship of `type` may start from an entity of `entityType`. */
function canStartFrom(type: string, entityType: string): boolean {
  // relates_to is the escape hatch between any two entities.
  return type === "relates_to" || endpointsOf(type).from.includes(entityType);
}

/** A relationship written as {type, target}: the manifest shape. */
type ManifestRelationship = Readonly<{
  type: string;
  target: string;
  rest: Readonly<Record<string, unknown>>;
}>;

/**
 * The {type, target} reading of one relationship row, or undefined. `open`
 * says whether a from or to the row carries still counts as unset.
 */
function manifestShape(
  row: unknown,
  open: (value: unknown) => boolean = (value) => value === undefined,
): ManifestRelationship | undefined {
  if (!isRecord(row)) return undefined;
  const { type, target, from, to, ...rest } = row;
  // A row that also names from or to is the caller's to settle.
  return text(type) && text(target) && open(from) && open(to)
    ? { type, target, rest }
    : undefined;
}

/** The entity being upserted, when both its type and id are given. */
function entityOf(
  input: Readonly<Record<string, unknown>>,
): { type: string; id: string } | undefined {
  return text(input.type) && text(input.id)
    ? { type: input.type, id: input.id }
    : undefined;
}

/** The properties only a requirement takes that a caller may send beside them. */
const REQUIREMENT_LISTS = ["semantic_inventory", "pair_reviews"] as const;

type TypeBranch = {
  if?: { properties?: { type?: { const?: string; enum?: string[] } } };
  else?: { not?: Restriction };
};
type Restriction = { required?: string[]; anyOf?: Restriction[] };

/**
 * The camelCase spelling of each snake_case field a fact can carry, read from
 * the entity schema: its properties less those another type alone may hold.
 */
function factSpellings(): ReadonlyMap<string, string> {
  const { properties, allOf } = entitySchema as unknown as {
    properties: Record<string, unknown>;
    allOf: TypeBranch[];
  };
  const elsewhere = new Set(
    allOf.flatMap((branch) => {
      const type = branch.if?.properties?.type;
      const types = type?.enum ?? (type?.const ? [type.const] : []);
      const not = branch.else?.not;
      if (not === undefined || types.length === 0 || types.includes("fact"))
        return [];
      return (not.anyOf ?? [not]).flatMap((entry) => entry.required ?? []);
    }),
  );
  return new Map(
    Object.keys(properties)
      .filter((field) => field.includes("_") && !elsewhere.has(field))
      .map((field) => [
        field.replace(/_(\w)/g, (_match, letter: string) =>
          letter.toUpperCase(),
        ),
        field,
      ]),
  );
}

export const FACT_FIELD_SPELLINGS = factSpellings();

/** The prose of `properties.document`: a string, or {body}. */
function documentOf(value: unknown): unknown {
  return typeof value === "string" ? { body: value } : value;
}

/** Whether `value` is a document given as properties.document may give it. */
function isProse(value: unknown): boolean {
  return (
    typeof value === "string" ||
    (isRecord(value) && Object.keys(value).every((key) => key === "body"))
  );
}

/** Read `pair_reviews` entries written with another name for a field. */
function readPairReviews(reading: Reading): void {
  const { properties } = reading.input;
  const reviews = isRecord(properties) ? properties.pair_reviews : undefined;
  if (!Array.isArray(reviews)) return;
  for (const [index, review] of reviews.entries()) {
    if (!isRecord(review)) continue;
    const at = ["properties", "pair_reviews", String(index)];
    readForms(
      reading,
      [...at, "with"],
      ["partner", "requirementId", "requirement"].map((name) => ({
        path: [...at, name],
      })),
    );
    readForms(
      reading,
      [...at, "separated_by"],
      [{ path: [...at, "separatedBy"] }],
    );
  }
}

/**
 * The fields kb_upsert takes inside `properties` or `document`, read from
 * where else a caller puts them, and the other names of those fields.
 */
function readFieldForms(reading: Reading): void {
  const { input } = reading;
  const type = input.type;
  if (
    typeof type !== "string" ||
    !(ENTITY_TYPES as readonly string[]).includes(type) ||
    (input.properties !== undefined && !isRecord(input.properties))
  )
    return;
  const inside = (field: string) => ["properties", field];
  for (const field of ["origin", "tags"])
    readForms(reading, inside(field), [{ path: [field] }]);
  if (type === "req") {
    for (const field of REQUIREMENT_LISTS)
      readForms(reading, inside(field), [{ path: [field] }]);
    readForms(reading, inside("rests_on"), [
      { path: ["rests_on"] },
      { path: ["restsOn"] },
      { path: inside("restsOn") },
    ]);
    readPairReviews(reading);
  }
  if (type === "fact")
    for (const [spelling, field] of FACT_FIELD_SPELLINGS)
      readForms(reading, inside(field), [{ path: inside(spelling) }]);
  const properties = input.properties as Record<string, unknown> | undefined;
  readForms(
    reading,
    ["document"],
    [
      ...(properties !== undefined && Object.hasOwn(properties, "body")
        ? [{ path: inside("body"), as: (body: unknown) => ({ body }) }]
        : []),
      ...(isProse(properties?.document)
        ? [{ path: inside("document"), as: documentOf }]
        : []),
    ],
  );
}

/**
 * One row written as {type, target}, alone or beside from or to, read as
 * {from, to, type} with the upserted entity as `from`, when it can be the
 * source of that type. A from or to beside it that says the same is read
 * once; one that says otherwise is a conflict.
 */
function readRelationship(
  reading: Reading,
  entity: { type: string; id: string },
  row: unknown,
  index: number,
): unknown {
  if (!isRecord(row)) return row;
  const { type, target, from, to, ...rest } = row;
  if (!text(type) || !text(target) || !canStartFrom(type, entity.type))
    return row;
  const where = (field: string) => ["relationships", String(index), field];
  const read = {
    ...rest,
    from: from ?? entity.id,
    to: to ?? target,
    type,
  };
  const differing = (
    [
      ["from", from, entity.id],
      ["to", to, target],
    ] as const
  ).filter(([, given, said]) => given !== undefined && given !== said);
  for (const [end, given] of differing)
    reading.conflicts.push(
      differingForms(where(end), [
        [where(end), given],
        [where("target"), target],
      ]),
    );
  if (differing.length > 0) return read;
  if (from === undefined)
    reading.applied.push(
      `relationships[${index}]: {type: ${type}, target: ${target}} read as {from: ${entity.id}, to: ${target}, type: ${type}}`,
    );
  if (to !== undefined)
    reading.applied.push(
      `relationships[${index}].target dropped: relationships[${index}].to says it`,
    );
  else if (from !== undefined)
    reading.applied.push(
      `relationships[${index}].target read as relationships[${index}].to`,
    );
  return read;
}

/**
 * The canonical kb_upsert input: fields read from their other places and
 * names (readFieldForms), and `relationships` rows written as {type, target}
 * become {from, to, type}, the upserted entity as `from`, when it can be the
 * source of that type. A row it cannot start is left as written for
 * {@link unsourcedRelationships}.
 */
export function normalizeUpsertInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  readFieldForms(reading);
  const entity = entityOf(reading.input);
  // An update that only adds links sends no properties: the stored ones stay.
  if (entity !== undefined && reading.input.properties === undefined)
    reading.input.properties = {};
  const { relationships } = reading.input;
  if (entity !== undefined && Array.isArray(relationships))
    reading.input.relationships = relationships.map((row: unknown, index) =>
      readRelationship(reading, entity, row, index),
    );
  return normalizedOf(reading);
}

/** Why one {type, target} row cannot start from the upserted entity. */
function reasonFor(entityType: string, shape: ManifestRelationship): string {
  const { from, to } = endpointsOf(shape.type);
  const route =
    from.length === 0
      ? `${shape.type} is not a relationship type`
      : `${shape.type} runs ${from.join("/")} -> ${to.join("/")}`;
  return `{type: ${shape.type}, target: ${shape.target}} cannot start from a ${entityType}: ${route}`;
}

/**
 * The {from, to, type} row to send instead of a {type, target} row the
 * entity cannot start. When the type can only end at the entity's type, the
 * direction is the other way: the target is the source. Otherwise the source
 * is a named placeholder.
 */
function retryRow(
  entity: { type: string; id: string },
  shape: ManifestRelationship,
): Record<string, unknown> {
  const { from, to } = endpointsOf(shape.type);
  const reversed = to.includes(entity.type);
  return {
    ...shape.rest,
    from: reversed
      ? shape.target
      : placeholder(
          `the source entity id${from.length > 0 ? `, a ${from.join(" or ")}` : ""}`,
        ),
    to: reversed ? entity.id : shape.target,
    type: shape.type,
  };
}

/** What a refused {type, target} row names, for the refusal message. */
export function unsourcedRelationships(
  input: Readonly<Record<string, unknown>>,
): string[] {
  const entity = entityOf(input);
  if (entity === undefined || !Array.isArray(input.relationships)) return [];
  return input.relationships.flatMap((row: unknown, index) => {
    const shape = manifestShape(row);
    return shape === undefined
      ? []
      : [`relationships[${index}] ${reasonFor(entity.type, shape)}`];
  });
}

/**
 * The input with every {type, target} row the entity cannot start written as
 * the {from, to, type} row to send.
 */
export function withRetryRelationships(
  input: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const entity = entityOf(input);
  if (entity === undefined || !Array.isArray(input.relationships))
    return { ...input };
  return {
    ...input,
    relationships: input.relationships.map((row: unknown) => {
      const shape = manifestShape(row);
      return shape === undefined ? row : retryRow(entity, shape);
    }),
  };
}

/**
 * A schema refusal's retry input, where the missing from and to of a
 * {type, target} row are filled by {@link retryRow} instead of by the plain
 * placeholders of the schema.
 */
function refineRetry(
  retry: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const entity = entityOf(retry);
  if (entity === undefined || !Array.isArray(retry.relationships))
    return { ...retry };
  // The schema's plain placeholders for a from and to the row lacked.
  const unset = (value: unknown) =>
    value === undefined ||
    value === placeholder("from") ||
    value === placeholder("to");
  return {
    ...retry,
    relationships: retry.relationships.map((row: unknown) => {
      const shape = manifestShape(row, unset);
      return shape === undefined ? row : retryRow(entity, shape);
    }),
  };
}

const UPSERT_PLACEHOLDERS = {
  type: "the entity type",
  id: "the entity id, <TYPE>-<area>-<behavior>",
  why: "why it exists, in their words",
} as const;

export const upsertInputRecovery: InputRecovery = {
  normalize: normalizeUpsertInput,
  refineRetry,
  placeholders: UPSERT_PLACEHOLDERS,
};
