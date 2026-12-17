import { VALID_RELATIONSHIP_DIRECTIONS } from "../../extractors/manifest.js";
import {
  type InputRecovery,
  type NormalizedInput,
  placeholder,
} from "../../public/operations/input-recovery.js";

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

/**
 * `relationships` rows written as {type, target} become {from, to, type},
 * the upserted entity as `from`, when it can be the source of that type. A
 * row it cannot start is left as written for {@link unsourcedRelationships}.
 */
export function normalizeUpsertInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const entity = entityOf(raw);
  // An update that only adds links sends no properties: the stored ones stay.
  const base =
    entity !== undefined && raw.properties === undefined
      ? { ...raw, properties: {} }
      : { ...raw };
  if (entity === undefined || !Array.isArray(raw.relationships))
    return { input: base, applied: [] };
  const applied: string[] = [];
  const relationships = raw.relationships.map((row: unknown, index) => {
    const shape = manifestShape(row);
    if (shape === undefined || !canStartFrom(shape.type, entity.type))
      return row;
    applied.push(
      `relationships[${index}]: {type: ${shape.type}, target: ${shape.target}} read as {from: ${entity.id}, to: ${shape.target}, type: ${shape.type}}`,
    );
    return {
      ...shape.rest,
      from: entity.id,
      to: shape.target,
      type: shape.type,
    };
  });
  return applied.length === 0
    ? { input: base, applied }
    : { input: { ...base, relationships }, applied };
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
