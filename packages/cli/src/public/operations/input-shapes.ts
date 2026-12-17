import { SHAPE_GLOSS } from "./advertised-schema.js";
import { recordSpec } from "./specs/record.js";
import { upsertSpec } from "./specs/upsert.js";

/**
 * The one-line input shapes the first message of a session carries: an agent
 * that sees only a tool's name (a host that lists MCP tools by name, a
 * CLI-only agent) still needs the fields of the two writes it makes first.
 * Each line is generated from the operation spec's `businessInputSchema`, so
 * the line and the schema the call is validated against cannot drift apart.
 */

type Node = Readonly<Record<string, unknown>>;

const isNode = (value: unknown): value is Node =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/** What to show of one object: its fields, nested picks and constants. */
type ShapePick = Readonly<{
  /** Field names in the order shown. */
  fields: readonly string[];
  /**
   * The fields shown as optional (`?`); without it, those the schema does
   * not list as required.
   */
  optional?: readonly string[];
  /** Fields shown as a nested object, with what to show of it. */
  nested?: Readonly<Record<string, ShapePick>>;
  /** Fields shown as a fixed value instead of their type. */
  constants?: Readonly<Record<string, string>>;
}>;

function isOptional(schema: Node, name: string, pick?: ShapePick): boolean {
  if (pick?.optional !== undefined) return pick.optional.includes(name);
  return !(Array.isArray(schema.required) && schema.required.includes(name));
}

/** The value part of one field: a choice, a list, a nested object or nothing. */
function valueTextOf(schema: Node, pick: ShapePick | undefined): string {
  // A gloss the schema carries for a field replaces its bare type.
  const gloss = schema[SHAPE_GLOSS];
  if (typeof gloss === "string") return gloss;
  if (Array.isArray(schema.enum))
    return schema.enum.map((value) => String(value)).join("|");
  if (schema.type === "array") {
    const items = schema.items;
    if (isNode(items) && items.type === "object")
      return `[${shapeOf(items, pick)}]`;
    return "[string]";
  }
  if (schema.type === "object" && pick !== undefined)
    return shapeOf(schema, pick);
  return "";
}

/** `{a, b: x|y, c?, d: [{e, f}]}` for the fields `pick` names of `schema`. */
function shapeOf(schema: Node, pick: ShapePick | undefined): string {
  const properties = isNode(schema.properties) ? schema.properties : {};
  const names = pick?.fields ?? Object.keys(properties);
  const parts = names.map((name) => {
    const field = properties[name];
    if (!isNode(field))
      throw new Error(`input shape names ${name}, which the schema lacks`);
    const constant = pick?.constants?.[name];
    const value =
      constant !== undefined
        ? constant
        : valueTextOf(field, pick?.nested?.[name]);
    const optional = isOptional(schema, name, pick) ? "?" : "";
    return value === "" ? `${name}${optional}` : `${name}${optional}: ${value}`;
  });
  return `{${parts.join(", ")}}`;
}

/**
 * kb_record's fields: every one the schema has but `dryRun`, so a field added
 * to the schema shows up here.
 */
function recordShape(): string {
  const schema = recordSpec.businessInputSchema as Node;
  const properties = schema.properties as Node;
  const names = Object.keys(properties).filter((name) => name !== "dryRun");
  // Required fields first, then the optional ones, each in schema order.
  const fields = [
    ...names.filter((name) => !isOptional(schema, name)),
    ...names.filter((name) => isOptional(schema, name)),
  ];
  // The schema leaves a code entry's symbol optional so a file-only entry
  // reaches the refusal that says what to add; the call needs both.
  return `kb_record ${shapeOf(schema, {
    fields,
    nested: { code: { fields: ["file", "symbol"], optional: [] } },
  })}`;
}

/**
 * The input a new requirement needs in kb_upsert: its type, id, the title and
 * status the entity requires, the statement as document.body, the reason and
 * the code that implements it. Kibi derives the rest of the semantic fields
 * from the statement.
 */
const REQUIREMENT_UPSERT: ShapePick = {
  fields: ["type", "id", "properties", "document", "why", "implementedBy"],
  optional: [],
  constants: { type: '"req"' },
  nested: {
    properties: { fields: ["title", "status"], optional: [] },
    document: { fields: ["body"], optional: [] },
    implementedBy: { fields: ["sourceFile", "symbol"], optional: [] },
  },
};

function upsertShape(): string {
  const schema = upsertSpec.businessInputSchema as Node;
  return `kb_upsert a requirement ${shapeOf(schema, REQUIREMENT_UPSERT)}`;
}

/**
 * kb_upsert's relationships: the source, the target and the type of each
 * row, as the schema's relationships item has them.
 */
const RELATIONSHIP_UPSERT: ShapePick = {
  fields: ["from", "to", "type"],
  optional: [],
};

function relationshipShape(): string {
  const { properties } = upsertSpec.businessInputSchema;
  // A relationship rides on an entity write: the call needs the entity's
  // type, id and properties, which the schema requires.
  return `kb_upsert {type, id, properties, relationships: ${valueTextOf(properties.relationships as Node, RELATIONSHIP_UPSERT)}}`;
}

/**
 * The input-shape lines for kb_record, a requirement's kb_upsert and a
 * kb_upsert call that links entities.
 */
export function operationInputShapeLines(): readonly string[] {
  return [recordShape(), upsertShape(), relationshipShape()];
}
