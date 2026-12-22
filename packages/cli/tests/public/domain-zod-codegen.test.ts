import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ENTITY_FIELD_CODEC,
  ENTITY_FIELD_SCHEMAS,
  ENTITY_TYPES,
  RELATIONSHIP_TYPES,
  generateEntitiesProlog,
  generateRelationshipsProlog,
  relationshipZodSchema,
  serializeEntityFieldValue,
  serializeTypedFactFields,
} from "../../src/public/schemas/domain-zod.js";
import relationshipSchema from "../../src/public/schemas/relationship.js";
import {
  parseFrontmatter,
  parseYaml,
  stringifyYaml,
} from "../../src/utils/yaml-frontmatter.js";

const REPO_ROOT = path.resolve(import.meta.dir, "../../../..");

describe("Zod v4 canonical domain schema and Prolog codegen", () => {
  test("ENTITY_FIELD_CODEC covers every declared entity field exhaustively", () => {
    expect(Object.keys(ENTITY_FIELD_CODEC).sort()).toEqual(
      Object.keys(ENTITY_FIELD_SCHEMAS).sort(),
    );
    expect(ENTITY_TYPES).toHaveLength(8);
    expect(RELATIONSHIP_TYPES).toHaveLength(20);
  });

  test("generated entities.pl and relationships.pl match committed core Prolog schema files", () => {
    const entitiesPl = readFileSync(
      path.join(REPO_ROOT, "packages/core/schema/entities.pl"),
      "utf8",
    );
    const relationshipsPl = readFileSync(
      path.join(REPO_ROOT, "packages/core/schema/relationships.pl"),
      "utf8",
    );
    expect(generateEntitiesProlog()).toBe(entitiesPl);
    expect(generateRelationshipsProlog()).toBe(relationshipsPl);
  });

  test("relationshipSchema derives its enum and bounds from relationshipZodSchema", () => {
    expect(relationshipSchema.properties.type.enum).toEqual(RELATIONSHIP_TYPES);
    expect(
      relationshipZodSchema.safeParse({
        type: "implements",
        from: "SYM-1",
        to: "REQ-1",
        confidence: 0.9,
      }).success,
    ).toBe(true);
    expect(
      relationshipZodSchema.safeParse({
        type: "implements",
        from: "SYM-1",
        to: "REQ-1",
        confidence: 1.5,
      }).success,
    ).toBe(false);
    expect(
      relationshipZodSchema.safeParse({
        type: "unknown_rel",
        from: "SYM-1",
        to: "REQ-1",
      }).success,
    ).toBe(false);
  });

  test("ENTITY_FIELD_CODEC serializes id, atom, string, json, boolean, integer, number, and string_list fields", () => {
    expect(serializeEntityFieldValue("id", "REQ-foo")).toBe("'REQ-foo'");
    expect(serializeEntityFieldValue("status", "open")).toBe("open");
    expect(serializeEntityFieldValue("title", "Hello")).toBe('"Hello"');
    expect(serializeEntityFieldValue("origin", { kind: "user" })).toBe(
      '"{\\"kind\\":\\"user\\"}"',
    );
    expect(serializeEntityFieldValue("tags", ["a", "b"])).toBe('["a","b"]');
    expect(serializeEntityFieldValue("proof_exempt", true)).toBe("true");
    expect(serializeEntityFieldValue("proof_exempt", false)).toBe("false");
    expect(serializeEntityFieldValue("sourceLine", 42)).toBe("42");

    const factFields = serializeTypedFactFields({
      fact_kind: "property_value",
      subject_key: "checkout.total",
      operator: "lte",
      value_type: "int",
      value_int: 100,
      value_number: 12.5,
      value_bool: true,
      closed_world: false,
      value_set: ["usd", "eur"],
      rule_ir: { kind: "atom", name: "p", args: [] },
    });
    expect(factFields).toContain("fact_kind=property_value");
    expect(factFields).toContain('subject_key="checkout.total"');
    expect(factFields).toContain("value_int=100");
    expect(factFields).toContain("value_number=12.5");
    expect(factFields).toContain("value_bool=true");
    expect(factFields).toContain("closed_world=false");
    expect(factFields).toContain('value_set=["usd","eur"]');
    expect(factFields.some((entry) => entry.startsWith("rule_ir="))).toBe(true);

    // Non-integer value_int is skipped by the integer codec
    const nonInt = serializeTypedFactFields({ value_int: 3.14 });
    expect(nonInt).toEqual([]);
  });

  test("canonical yaml-frontmatter handles YAML 1.2 scalars, timestamps, flowLevel, BOM, and empty blocks", () => {
    expect(parseYaml("")).toBeUndefined();
    expect(parseYaml("   \n")).toBeUndefined();
    const parsed = parseYaml(
      "flag: yes\ncreated_at: 2026-09-30T08:00:00Z\n",
    ) as Record<string, unknown>;
    expect(parsed["flag"]).toBe("yes");
    expect(parsed["created_at"]).toBeInstanceOf(Date);

    expect(
      stringifyYaml({ tags: ["a", "b", "c"] }, { flowLevel: 1 }).trim(),
    ).toBe("tags: [a, b, c]");
    expect(
      stringifyYaml({ b: 1, a: 2 }, { sortKeys: true, lineWidth: -1 }).trim(),
    ).toBe("a: 2\nb: 1");

    const fm = parseFrontmatter("\uFEFF---\nid: REQ-1\ntitle: Test\n---\n\nBody.\n");
    expect(fm.hasFrontmatter).toBe(true);
    expect(fm.data).toEqual({ id: "REQ-1", title: "Test" });
    expect(fm.content).toBe("\nBody.\n");

    const emptyFm = parseFrontmatter("---\n---\nHello");
    expect(emptyFm.hasFrontmatter).toBe(true);
    expect(emptyFm.data).toEqual({});
    expect(emptyFm.content).toBe("Hello");

    const noFm = parseFrontmatter("# Plain markdown");
    expect(noFm.hasFrontmatter).toBe(false);
    expect(noFm.content).toBe("# Plain markdown");
  });
});
