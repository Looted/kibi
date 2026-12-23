import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  serializeEntityFieldValue,
  serializeTypedFactFields,
} from "../../src/public/schemas/domain-codec.js";
import {
  ENTITY_FIELD_SCHEMAS,
  ENTITY_TYPES,
  RELATIONSHIP_TYPES,
  deriveEntityFieldCodec,
  deriveRelationshipJsonSchema,
  generateDomainTables,
  generateEntitiesProlog,
  generateRelationshipsProlog,
  relationshipZodSchema,
} from "../../src/public/schemas/domain-zod.js";
import { ENTITY_FIELD_CODEC } from "../../src/public/schemas/domain.generated.js";
import entitySchema from "../../src/public/schemas/entity.js";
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

  test("domain.generated.ts is what the Zod definitions generate", () => {
    expect(
      readFileSync(
        path.join(
          REPO_ROOT,
          "packages/cli/src/public/schemas/domain.generated.ts",
        ),
        "utf8",
      ),
    ).toBe(generateDomainTables());
    expect(ENTITY_FIELD_CODEC).toEqual(deriveEntityFieldCodec());
    expect(JSON.parse(JSON.stringify(relationshipSchema))).toEqual(
      JSON.parse(JSON.stringify(deriveRelationshipJsonSchema())),
    );
  });

  test("no module but domain-zod.ts loads zod", () => {
    const source = path.join(REPO_ROOT, "packages/cli/src");
    const importers = readdirSync(source, { recursive: true })
      .map(String)
      .filter((file) => file.endsWith(".ts"))
      .filter((file) =>
        /^import (?!type)[^;]*?from "zod"/m.test(
          readFileSync(path.join(source, file), "utf8"),
        ),
      );
    expect(importers).toEqual([
      path.join("public", "schemas", "domain-zod.ts"),
    ]);
    const runtimeImports = readdirSync(source, { recursive: true })
      .map(String)
      .filter((file) => file.endsWith(".ts"))
      .filter((file) =>
        /^import (?!type)[^;]*?from "[^"]*domain-zod\.js"/m.test(
          readFileSync(path.join(source, file), "utf8"),
        ),
      );
    expect(runtimeImports).toEqual([]);
  });

  test("entity.schema.json and the Zod fields name the same properties with the same types", () => {
    const properties = entitySchema["properties"] as Record<
      string,
      { type?: string }
    >;
    // `type` is the discriminator the Zod field table does not repeat; symbol
    // coordinates are derived fields that no authored entity may carry.
    const generatedOnly = [
      "sourceColumn",
      "sourceEndColumn",
      "sourceEndLine",
      "sourceLine",
    ];
    expect(Object.keys(properties).sort()).toEqual(
      [
        ...Object.keys(ENTITY_FIELD_SCHEMAS).filter(
          (name) => !generatedOnly.includes(name),
        ),
        "type",
      ].sort(),
    );

    const jsonTypes: Record<string, readonly string[]> = {
      id: ["string"],
      atom: ["string"],
      string: ["string"],
      integer: ["integer"],
      number: ["number", "integer"],
      boolean: ["boolean"],
      string_list: ["array"],
    };
    for (const [name, meta] of Object.entries(ENTITY_FIELD_CODEC)) {
      const allowed = jsonTypes[meta.codec];
      const declared = properties[name]?.type;
      if (!allowed || declared === undefined) continue;
      expect([name, allowed.includes(declared)]).toEqual([name, true]);
    }
  });

  test("relationshipSchema derives its enum and bounds from relationshipZodSchema", () => {
    expect([...relationshipSchema.properties.type.enum].sort()).toEqual(
      [...RELATIONSHIP_TYPES].sort(),
    );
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

    const fm = parseFrontmatter(
      "\uFEFF---\nid: REQ-1\ntitle: Test\n---\n\nBody.\n",
    );
    expect(fm.hasFrontmatter).toBe(true);
    expect(fm.data).toEqual({ id: "REQ-1", title: "Test" });
    expect(fm.content).toBe("\nBody.\n");

    const emptyFm = parseFrontmatter("---\n---\nHello");
    expect(emptyFm.hasFrontmatter).toBe(true);
    expect(emptyFm.data).toEqual({});
    expect(emptyFm.content).toBe("Hello");

    const emptyThenRule = "---\n---\n\nBody\n\n---\n\nkey: value\n";
    expect(parseFrontmatter(emptyThenRule)).toEqual({
      data: {},
      content: "\nBody\n\n---\n\nkey: value\n",
      hasFrontmatter: true,
      frontmatter: "",
    });
    expect(parseFrontmatter("---\r\n...\r\nA\r\n---\r\n").content).toBe(
      "A\r\n---\r\n",
    );

    const noFm = parseFrontmatter("# Plain markdown");
    expect(noFm.hasFrontmatter).toBe(false);
    expect(noFm.content).toBe("# Plain markdown");
  });

  test("stringifyYaml writes a Date as its full UTC form in block and flow style", () => {
    const when = new Date("2026-10-07T13:40:00.000Z");
    expect(stringifyYaml({ at: when })).toBe("at: 2026-10-07T13:40:00.000Z\n");
    expect(stringifyYaml({ o: { at: when } }, { flowLevel: 1 })).toBe(
      "o: {at: 2026-10-07T13:40:00.000Z}\n",
    );
    expect(
      stringifyYaml(parseYaml("a: 2026-10-07T13:40:00+02:00\nd: 2026-10-07\n")),
    ).toBe("a: 2026-10-07T11:40:00.000Z\nd: 2026-10-07T00:00:00.000Z\n");
    // Text that reads as a timestamp stays text.
    expect(parseYaml(stringifyYaml({ at: "2026-10-07T13:40:00Z" }))).toEqual({
      at: "2026-10-07T13:40:00Z",
    });
  });

  test("parseYaml refuses a mapping entry with a lost or null key", () => {
    for (const text of ["a: 1\n: b", "~: 1", "o:\n  null: 2", "- {: b}"]) {
      expect(() => parseYaml(text)).toThrow("incomplete explicit mapping pair");
    }
    expect(parseYaml("a: null\nb: ''")).toEqual({ a: null, b: "" });
    // A quoted empty key or "null" is an ordinary key.
    expect(parseYaml('"": 1')).toEqual({ "": 1 });
    expect(parseYaml("o:\n  '': none")).toEqual({ o: { "": "none" } });
    expect(parseYaml('"null": 1')).toEqual({ null: 1 });
  });

  test("writes a value of a type no codec handles as quoted text", () => {
    expect(serializeEntityFieldValue("owner", 5n)).toBe('"5"');
  });

  test("stringifyYaml wraps long text only at a positive line width", () => {
    const value = { note: "one two three four five six seven eight nine ten" };
    expect(
      stringifyYaml(value, { lineWidth: 20 }).split("\n").length,
    ).toBeGreaterThan(2);
    expect(stringifyYaml(value, { lineWidth: -1 })).toBe(
      "note: one two three four five six seven eight nine ten\n",
    );
  });

  test("parseFrontmatter reads front matter that is not a mapping as no fields", () => {
    expect(parseFrontmatter("---\n- a\n- b\n---\nBody\n")).toMatchObject({
      data: {},
      content: "Body\n",
      hasFrontmatter: true,
    });
  });
});
