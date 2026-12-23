import { VALID_RELATIONSHIP_DIRECTIONS } from "../../extractors/manifest.js";
import {
  type Reading,
  differingForms,
  normalizedOf,
  pathName,
  readCodeFile,
  readForms,
  readingOf,
} from "../../public/operations/input-forms.js";
import {
  type InputRecovery,
  type NormalizedInput,
  placeholder,
} from "../../public/operations/input-recovery.js";
import {
  ENTITY_PROPERTIES_SCHEMA,
  ENTITY_TYPES,
} from "../../public/operations/specs/mutation-schemas.js";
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
function readPairReviews(reading: Reading, at: readonly string[]): void {
  const reviews = (entityAt(reading, at)?.properties as Entity | undefined)
    ?.pair_reviews;
  if (!Array.isArray(reviews)) return;
  for (const [index, review] of reviews.entries()) {
    if (!isRecord(review)) continue;
    const entry = [...at, "properties", "pair_reviews", String(index)];
    readForms(
      reading,
      [...entry, "with"],
      ["partner", "requirementId", "requirement"].map((name) => ({
        path: [...entry, name],
      })),
    );
    readForms(
      reading,
      [...entry, "separated_by"],
      [{ path: [...entry, "separatedBy"] }],
    );
  }
}

/** The fields a write keeps for the call itself, never read into properties. */
const CALL_FIELDS = ["type", "id", "why"];

/**
 * Every entity field a caller may put beside `properties`: each field of the
 * properties schema, and the two requirement lists it leaves open.
 */
export const BESIDE_PROPERTIES: readonly string[] = [
  // The schema leaves pair_reviews open, so it is named beside its keys.
  ...new Set([
    ...Object.keys(ENTITY_PROPERTIES_SCHEMA.properties),
    "pair_reviews",
  ]),
].filter((field) => !CALL_FIELDS.includes(field));

type Entity = Record<string, unknown>;

/** The entity payload at `at`: the input itself or one of its plannedFacts. */
function entityAt(reading: Reading, at: readonly string[]): Entity | undefined {
  let node: unknown = reading.input;
  for (const segment of at) node = (node as Entity | undefined)?.[segment];
  return isRecord(node) ? node : undefined;
}

/** The other names of an entity field, by the field. */
function spellingsOf(type: string, field: string): string[] {
  if (field === "rests_on") return ["restsOn"];
  if (type !== "fact") return [];
  return [...FACT_FIELD_SPELLINGS]
    .filter(([, canonical]) => canonical === field)
    .map(([spelling]) => spelling);
}

/**
 * The fields an entity payload takes inside `properties` or `document`, read
 * from beside them and from their other names.
 */
export function readEntityForms(
  reading: Reading,
  at: readonly string[] = [],
): void {
  const entity = entityAt(reading, at);
  const type = entity?.type;
  if (
    entity === undefined ||
    typeof type !== "string" ||
    !(ENTITY_TYPES as readonly string[]).includes(type) ||
    (entity.properties !== undefined && !isRecord(entity.properties))
  )
    return;
  const beside = (field: string) => [...at, field];
  const inside = (field: string) => [...at, "properties", field];
  for (const field of BESIDE_PROPERTIES) {
    const spellings = spellingsOf(type, field);
    readForms(reading, inside(field), [
      { path: beside(field) },
      ...spellings.map((name) => ({ path: beside(name) })),
      ...spellings.map((name) => ({ path: inside(name) })),
    ]);
  }
  readPairReviews(reading, at);
  const properties = entityAt(reading, at)?.properties as Entity | undefined;
  const has = (field: string) => Object.hasOwn(properties ?? {}, field);
  readForms(reading, beside("document"), [
    { path: beside("body"), as: (body: unknown) => ({ body }) },
    ...(has("body")
      ? [{ path: inside("body"), as: (body: unknown) => ({ body }) }]
      : []),
    ...(isProse(properties?.document)
      ? [{ path: inside("document"), as: documentOf }]
      : []),
  ]);
}

/**
 * One row written as {type, target} read as {from, to, type}. Without a from
 * of its own the upserted entity is the source, when it can start that type.
 * A from that names another entity is kept as written, so the write is
 * refused for it as a canonical row would be. A to beside the target that
 * says the same is read once; one that says otherwise is a conflict.
 */
function readRelationship(
  reading: Reading,
  entity: { type: string; id: string },
  row: unknown,
  where: (field?: string) => string[],
): unknown {
  if (!isRecord(row)) return row;
  const { type, target, from, to, ...rest } = row;
  const own = from === undefined || from === entity.id;
  if (!text(type) || !text(target) || (own && !canStartFrom(type, entity.type)))
    return row;
  const read = { ...rest, from: from ?? entity.id, to: to ?? target, type };
  const name = pathName(where());
  if (to !== undefined && to !== target)
    reading.conflicts.push(
      differingForms(where("to"), [
        [where("to"), to],
        [where("target"), target],
      ]),
    );
  else {
    if (from === undefined)
      reading.applied.push(
        `${name}: {type: ${type}, target: ${target}} read as {from: ${entity.id}, to: ${target}, type: ${type}}`,
      );
    if (to !== undefined)
      reading.applied.push(`${name}.target dropped: ${name}.to says it`);
    else if (from !== undefined)
      reading.applied.push(`${name}.target read as ${name}.to`);
  }
  return read;
}

/** Read the {type, target} rows of the list `key` of the payload at `at`. */
function readRelationshipRows(
  reading: Reading,
  at: readonly string[],
  key: "relationships" | "removeRelationships",
): void {
  const payload = entityAt(reading, at);
  const rows = payload?.[key];
  const entity = payload === undefined ? undefined : entityOf(payload);
  if (payload === undefined || entity === undefined || !Array.isArray(rows))
    return;
  payload[key] = rows.map((row: unknown, index) =>
    readRelationship(reading, entity, row, (field) => [
      ...at,
      key,
      String(index),
      ...(field === undefined ? [] : [field]),
    ]),
  );
}

/** Read each plannedFacts payload as the entity payload it is. */
export function readPlannedFacts(reading: Reading): void {
  const facts = reading.input.plannedFacts;
  if (!Array.isArray(facts)) return;
  for (const index of facts.keys()) {
    const at = ["plannedFacts", String(index)];
    readEntityForms(reading, at);
    readRelationshipRows(reading, at, "relationships");
  }
}

/**
 * The canonical kb_upsert input: entity fields read from their other places
 * and names, `plannedFacts` likewise, `implementedBy` files by any of their
 * names, and rows written as {type, target} as {from, to, type}. A row the
 * upserted entity cannot start is left as written for
 * {@link unsourcedRelationships}.
 */
export function normalizeUpsertInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  readEntityForms(reading);
  const entity = entityOf(reading.input);
  // An update that only adds links sends no properties: the stored ones stay.
  if (entity !== undefined && reading.input.properties === undefined)
    reading.input.properties = {};
  readRelationshipRows(reading, [], "relationships");
  readRelationshipRows(reading, [], "removeRelationships");
  readPlannedFacts(reading);
  const { implementedBy } = reading.input;
  if (Array.isArray(implementedBy))
    for (const index of implementedBy.keys())
      readCodeFile(reading, ["implementedBy", String(index)], "sourceFile");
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
  const rows = Array.isArray(input.relationships) ? input.relationships : [];
  return [
    ...rows.flatMap((row: unknown, index) => {
      const shape = manifestShape(row);
      return entity === undefined || shape === undefined
        ? []
        : [`relationships[${index}] ${reasonFor(entity.type, shape)}`];
    }),
    ...plannedOf(input).flatMap((fact, index) =>
      unsourcedRelationships(fact).map(
        (reason) => `plannedFacts[${index}].${reason}`,
      ),
    ),
  ];
}

/** The plannedFacts payloads, each an entity with rows of its own. */
function plannedOf(
  input: Readonly<Record<string, unknown>>,
): Record<string, unknown>[] {
  const facts = input.plannedFacts;
  return Array.isArray(facts)
    ? facts.map((fact: unknown) => (isRecord(fact) ? fact : {}))
    : [];
}

/** `input` with each plannedFacts payload passed through `rewrite`. */
function withPlanned(
  input: Readonly<Record<string, unknown>>,
  rewrite: (fact: Readonly<Record<string, unknown>>) => Record<string, unknown>,
): Record<string, unknown> {
  const facts = input.plannedFacts;
  return Array.isArray(facts)
    ? {
        ...input,
        plannedFacts: facts.map((fact: unknown) =>
          isRecord(fact) ? rewrite(fact) : fact,
        ),
      }
    : { ...input };
}

/**
 * The input with every {type, target} row the entity cannot start written as
 * the {from, to, type} row to send.
 */
export function withRetryRelationships(
  input: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const entity = entityOf(input);
  const planned = withPlanned(input, withRetryRelationships);
  if (entity === undefined || !Array.isArray(input.relationships))
    return planned;
  return {
    ...planned,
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
  const planned = withPlanned(retry, refineRetry);
  if (entity === undefined || !Array.isArray(retry.relationships))
    return planned;
  // The schema's plain placeholders for a from and to the row lacked.
  const unset = (value: unknown) =>
    value === undefined ||
    value === placeholder("from") ||
    value === placeholder("to");
  return {
    ...planned,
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
