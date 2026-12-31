import { VALID_RELATIONSHIP_DIRECTIONS } from "../../extractors/manifest.js";
import {
  type Reading,
  differingForms,
  leaveOutDerivedRowFields,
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
import {
  fixTypedValueProperties,
  typedValueCorrection,
} from "./strict-fact.js";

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

/** The text of a `properties.document` that holds only prose: it, or its body. */
function proseOf(value: unknown): unknown {
  return isRecord(value) ? value.body : value;
}

/** What a file name ends in: a dot and an extension that starts with a letter. */
const FILE_EXTENSION = /\.[A-Za-z][A-Za-z0-9]{0,9}$/;
const SEPARATOR = /[/\\]/;
const SENTENCE_START = /^\p{Lu}/u;

/**
 * Whether a document string may name a file rather than be its text: one line
 * that is a single word holding a path separator or ending in a file
 * extension, or up to four words ending in a file extension that hold a
 * separator or do not start with a capital letter ("my folder/rules.md",
 * "my rules.md"). "Follow the rules in README.md" is prose.
 */
function namesFile(value: string): boolean {
  const line = value.trim();
  if (line.includes("\n")) return false;
  const words = line.split(/\s+/);
  return words.length === 1
    ? SEPARATOR.test(line) || FILE_EXTENSION.test(line)
    : words.length <= 4 &&
        FILE_EXTENSION.test(line) &&
        (SEPARATOR.test(line) || !SENTENCE_START.test(line));
}

/** Whether `value` is a document given as text rather than as an object. */
function isText(value: unknown): value is string {
  return typeof value === "string" && !namesFile(value);
}

/** Whether `value` is a document given as properties.document may give it. */
function isProse(value: unknown): boolean {
  return (
    isText(value) || (isRecord(value) && Object.keys(value).join() === "body")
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

/**
 * Every entity field a caller may put beside `properties`: each field of the
 * properties schema, which holds none of the call's own type, id and why.
 */
export const BESIDE_PROPERTIES: readonly string[] = Object.keys(
  ENTITY_PROPERTIES_SCHEMA.properties,
);

type Entity = Record<string, unknown>;

/** The entity payload at `at`: the input itself or one of its plannedFacts. */
function entityAt(reading: Reading, at: readonly string[]): Entity | undefined {
  let node: unknown = reading.input;
  for (const segment of at) node = (node as Entity)[segment];
  return isRecord(node) ? node : undefined;
}

/**
 * The names only one type's fields also go by. A requirement's `statement`, as
 * kb_record and kb_supersede take it and Kibi's results list it, is its
 * semantic_text.
 */
const TYPE_SPELLINGS: Readonly<
  Record<string, Iterable<readonly [string, string]>>
> = {
  fact: FACT_FIELD_SPELLINGS,
  req: [["statement", "semantic_text"]],
  // The names a code location's file goes by in the other writes.
  symbol: [
    ["file", "sourceFile"],
    ["path", "sourceFile"],
  ],
};

/** Who a write lets a caller name as saidBy, as kb_record does. */
const SAID_BY = ["user", "maintainer", "agent"];

/** The origin kind kb_record stores for `saidBy`. */
function kindOf(saidBy: unknown): string {
  return saidBy === "agent" ? "agent" : "human";
}

/**
 * kb_record's saidBy and quote, under `from`, read as origin.kind and
 * origin.ref of the origin at `origin`. Nothing about the origin is read from
 * anything the caller did not say, and never an approval.
 */
function readStatedBy(
  reading: Reading,
  from: readonly (readonly string[])[],
  origin: readonly string[],
): void {
  for (const at of from) {
    const holder = entityAt(reading, at);
    if (SAID_BY.includes(holder?.saidBy as string))
      readForms(
        reading,
        [...origin, "kind"],
        [{ path: [...at, "saidBy"], as: kindOf }],
      );
    if (typeof holder?.quote === "string" && holder.quote !== "")
      readForms(reading, [...origin, "ref"], [{ path: [...at, "quote"] }]);
  }
}

/** The other names of an entity field, by the field. */
function spellingsOf(type: string, field: string): string[] {
  return [["restsOn", "rests_on"], ...new Map(TYPE_SPELLINGS[type])]
    .filter(([, canonical]) => canonical === field)
    .map(([spelling]) => spelling as string);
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
  if (entity === undefined) return;
  const { type } = entity;
  if (
    typeof type !== "string" ||
    !(ENTITY_TYPES as readonly string[]).includes(type)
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
  readStatedBy(
    reading,
    [at, [...at, "properties"]],
    [...at, "properties", "origin"],
  );
  const properties = entityAt(reading, at)?.properties as Entity | undefined;
  // A document given as its text is that document's body.
  const holder = entityAt(reading, at) as Entity;
  if (isText(holder.document)) {
    holder.document = { body: holder.document };
    const name = pathName(beside("document"));
    reading.applied.push(`${name} read as ${name}.body`);
  }
  const asBody = [beside("body"), inside("body")].map((path) => ({ path }));
  // Prose is read into document.body only: document keeps its path.
  readForms(
    reading,
    [...beside("document"), "body"],
    [
      ...asBody,
      ...(isProse(properties?.document)
        ? [{ path: inside("document"), as: proseOf }]
        : []),
    ],
  );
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
  // A null from or to is a value sent: it stays, and the row is refused for it.
  const read = {
    ...rest,
    from: from === undefined ? entity.id : from,
    to: to === undefined ? target : to,
    type,
  };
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
  if (payload === undefined) return;
  leaveOutDerivedRowFields(reading, [...at, key], true);
  const rows = payload[key];
  const entity = entityOf(payload);
  if (entity === undefined || !Array.isArray(rows)) return;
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
  // kb_record reads this spelling of the call's dropsReason too.
  readForms(reading, ["dropsReason"], [{ path: ["drops_reason"] }]);
  readRelationshipRows(reading, [], "relationships");
  readRelationshipRows(reading, [], "removeRelationships");
  readPlannedFacts(reading);
  // kb_record's code is this call's implementedBy. Each list's files are read
  // first, so one location given in both compares equal.
  for (const key of ["implementedBy", "code"]) {
    const list = reading.input[key];
    if (!Array.isArray(list)) continue;
    for (const index of list.keys())
      readCodeFile(reading, [key, String(index)], "sourceFile");
  }
  readForms(reading, ["implementedBy"], [{ path: ["code"] }]);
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
  const reasons: string[] = [];
  if (entity !== undefined && Array.isArray(input.relationships))
    for (const [index, row] of input.relationships.entries()) {
      const shape = manifestShape(row);
      if (shape !== undefined)
        reasons.push(
          `relationships[${index}] ${reasonFor(entity.type, shape)}`,
        );
    }
  for (const [index, fact] of plannedOf(input).entries())
    for (const reason of unsourcedRelationships(fact))
      reasons.push(`plannedFacts[${index}].${reason}`);
  return reasons;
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

/** What the facts of a refused upsert still hold that the caller corrects. */
function correction(
  input: Readonly<Record<string, unknown>>,
): string | undefined {
  const lines = [
    input,
    ...(Array.isArray(input.plannedFacts) ? input.plannedFacts : []),
  ]
    .filter(isRecord)
    .flatMap((payload) =>
      entityOf(payload)?.type === "fact" && isRecord(payload.properties)
        ? (typedValueCorrection(payload.properties) ?? [])
        : [],
    );
  return lines.length === 0 ? undefined : lines.join(" ");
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
  let planned = withPlanned(retry, refineRetry);
  if (entity?.type === "fact" && isRecord(planned.properties)) {
    const fixed = fixTypedValueProperties(planned.properties);
    if (fixed !== undefined) {
      planned = { ...planned, properties: fixed };
    }
  }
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
  correction,
  placeholders: UPSERT_PLACEHOLDERS,
};
