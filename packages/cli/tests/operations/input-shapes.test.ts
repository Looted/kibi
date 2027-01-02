import { describe, expect, test } from "bun:test";
import { operationInputShapeLines } from "../../src/public/operations/input-shapes.js";
import { recordSpec } from "../../src/public/operations/specs/record.js";
import { upsertSpec } from "../../src/public/operations/specs/upsert.js";

describe("operationInputShapeLines", () => {
  test("states kb_record's fields, required ones first, as the schema has them", () => {
    const [record] = operationInputShapeLines();
    expect(record).toBe(
      "kb_record {statement, why, saidBy: user|maintainer|agent, code: [{file, symbol}], title?, restsOn?: [string], supersedes?: [string], dropsReason?, quote?, test?: TEST-id}",
    );
  });

  test("takes the gloss of test from the schema's x-kibi-shape", () => {
    const properties = recordSpec.businessInputSchema.properties as Record<
      string,
      Record<string, unknown>
    >;
    const { test: testField } = properties;
    const testGloss = testField["x-kibi-shape"];
    try {
      expect(operationInputShapeLines()[0]).toContain(`test?: ${testGloss}`);
      testField["x-kibi-shape"] = "TEST-x";
      expect(operationInputShapeLines()[0]).toContain("test?: TEST-x");
      // biome-ignore lint/performance/noDelete: restored below
      delete testField["x-kibi-shape"];
      expect(operationInputShapeLines()[0]).toContain("quote?, test?}");
    } finally {
      testField["x-kibi-shape"] = testGloss;
    }
  });

  test("names every kb_record field but dryRun, and marks exactly the optional ones", () => {
    const [record] = operationInputShapeLines();
    const schema = recordSpec.businessInputSchema;
    for (const name of Object.keys(schema.properties)) {
      if (name === "dryRun") {
        expect(record).not.toContain("dryRun");
        continue;
      }
      const optional = !(schema.required as readonly string[]).includes(name);
      expect(record).toMatch(
        new RegExp(`[{ ]${name}${optional ? "\\?" : "[:,}]"}`),
      );
    }
    expect(record).toContain(
      `saidBy: ${schema.properties.saidBy.enum.join("|")}`,
    );
  });

  test("states the input of a new requirement for kb_upsert, naming the fields the schema holds", () => {
    const [, upsert] = operationInputShapeLines();
    expect(upsert).toBe(
      'kb_upsert a requirement {type: "req", id, properties: {title, status}, document: {body}, why, implementedBy: [{sourceFile, symbol}]}',
    );
    const schema = upsertSpec.businessInputSchema;
    for (const name of [
      "type",
      "id",
      "properties",
      "document",
      "why",
      "implementedBy",
    ])
      expect(Object.keys(schema.properties)).toContain(name);
    for (const name of schema.required) expect(upsert).toContain(name);
  });

  test("states a kb_upsert relationship's fields and the types the schema allows", () => {
    const lines = operationInputShapeLines();
    expect(lines).toHaveLength(3);
    const relationship = lines[2];
    const items = upsertSpec.businessInputSchema.properties.relationships.items;
    expect(relationship).toBe(
      `kb_upsert {type, id, properties, relationships: [{from, to, type: ${items.properties.type.enum.join("|")}}]}`,
    );
    expect(Object.keys(items.properties)).toEqual(["type", "from", "to"]);
    // The line is one entity write that carries the relationships, so it
    // names every field the schema requires of such a call.
    for (const name of upsertSpec.businessInputSchema.required)
      expect(relationship).toContain(name);
  });

  test("refuses to print a relationship line for a field the schema no longer has", () => {
    const items = upsertSpec.businessInputSchema.properties.relationships
      .items as { properties: Record<string, unknown> };
    const original = items.properties;
    // Replaced as a whole, so the key order the generated docs read is kept.
    const { from: _from, ...withoutFrom } = original;
    items.properties = withoutFrom;
    try {
      expect(() => operationInputShapeLines()).toThrow(
        "input shape names from, which the schema lacks",
      );
    } finally {
      items.properties = original;
    }
  });

  test("refuses to print a line for a field the schema no longer has", () => {
    const schema = upsertSpec.businessInputSchema as {
      properties: Record<string, unknown>;
    };
    const { why } = schema.properties;
    // biome-ignore lint/performance/noDelete: restored below
    delete schema.properties.why;
    try {
      expect(() => operationInputShapeLines()).toThrow(
        "input shape names why, which the schema lacks",
      );
    } finally {
      schema.properties.why = why;
    }
  });
});
