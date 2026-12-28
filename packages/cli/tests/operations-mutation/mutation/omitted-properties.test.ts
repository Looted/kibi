import { describe, expect, test } from "bun:test";
import {
  withReplacedValueType,
  withStoredOmittedProperties,
} from "../../../src/operations/mutation/omitted-properties.js";
import type {
  StoredEntity,
  StoredEntityLookup,
} from "../../../src/operations/mutation/stored-entity.js";
import type { UpsertInput } from "../../../src/operations/mutation/types.js";

function lookupOf(stored: StoredEntity): StoredEntityLookup & {
  calls: number;
} {
  const lookup = {
    calls: 0,
    exists: async () => stored !== undefined,
    entity: async () => {
      lookup.calls += 1;
      return stored;
    },
  };
  return lookup;
}

const NOT_INHERITED = [
  "id",
  "type",
  "created_at",
  "updated_at",
  "source",
  "origin",
  "firmness",
  "approval_ref",
  "proof_receipts",
  "claim_key",
  "text_ref",
  "semantic_text",
  "semantic_clauses",
  "semantic_inventory",
  "semantic_inventory_version",
  "semantic_source_field",
  "semantic_source_hash",
  "logic_claims",
];

const input = (properties?: Record<string, unknown>): UpsertInput =>
  ({ type: "req", id: "REQ-1", properties }) as UpsertInput;

describe("withStoredOmittedProperties", () => {
  test("inherits omitted schema properties and keeps supplied ones", async () => {
    const stored: Record<string, unknown> = {
      type: "req",
      status: "open",
      priority: "must",
      owner: "team",
      tags: ["a"],
      not_a_schema_key: "x",
      title: null,
      summary: undefined,
      severity: null,
      rationale: undefined,
    };
    for (const key of NOT_INHERITED) stored[key] ??= `stored-${key}`;
    const result = await withStoredOmittedProperties(
      input({ title: "New", status: "closed", owner: undefined }),
      lookupOf(stored),
    );
    expect(result).toStrictEqual({
      type: "req",
      id: "REQ-1",
      properties: {
        priority: "must",
        tags: ["a"],
        title: "New",
        status: "closed",
        owner: undefined,
      },
    });
  });

  test("inherits an ADR's authored claim ledger, which Kibi does not derive", async () => {
    const stored = {
      type: "adr",
      semantic_text: "Ids must stay unique.",
      semantic_inventory: ["clause"],
      logic_claims: ["ids.unique"],
    };
    const result = await withStoredOmittedProperties(
      { type: "adr", id: "ADR-1", properties: {} } as unknown as UpsertInput,
      lookupOf(stored),
    );
    expect(result.properties).toStrictEqual({
      semantic_text: "Ids must stay unique.",
      semantic_inventory: ["clause"],
      logic_claims: ["ids.unique"],
    });
  });

  test("treats missing input properties as empty", async () => {
    expect(
      await withStoredOmittedProperties(
        input(undefined),
        lookupOf({ type: "req", status: "open" }),
      ),
    ).toStrictEqual({
      type: "req",
      id: "REQ-1",
      properties: { status: "open" },
    });
  });

  test("inherits from a stored entity without a type", async () => {
    expect(
      (
        await withStoredOmittedProperties(
          input({}),
          lookupOf({ status: "open" }),
        )
      ).properties,
    ).toStrictEqual({ status: "open" });
  });

  test("prefers the staged entity over the store", async () => {
    const lookup = lookupOf({ type: "req", status: "stored" });
    const result = await withStoredOmittedProperties(input({}), lookup, {
      entities: new Map([["REQ-1", { type: "req", status: "staged" }]]),
      relationships: [],
    });
    expect(result.properties).toStrictEqual({ status: "staged" });
    expect(lookup.calls).toBe(0);
    const other = await withStoredOmittedProperties(input({}), lookup, {
      entities: new Map([["REQ-2", { type: "req", status: "staged" }]]),
      relationships: [],
    });
    expect(other.properties).toStrictEqual({ status: "stored" });
  });

  test("returns the same input when there is nothing to inherit", async () => {
    for (const stored of [
      undefined,
      null,
      { type: "fact", status: "open" },
      { type: "req", id: "REQ-1" },
      { type: "req", title: "stored" },
    ] as StoredEntity[]) {
      const original = input({ title: "x" });
      expect(
        await withStoredOmittedProperties(original, lookupOf(stored)),
      ).toBe(original);
    }
  });
});

describe("a typed value of another type", () => {
  const fact = (properties?: Record<string, unknown>, type = "fact") =>
    ({ type, id: "F-1", properties }) as UpsertInput;
  const stored = { type: "fact", value_type: "bool", value_bool: false };
  const fields = {
    value_string: ["string", "a"],
    value_int: ["int", 0],
    value_number: ["number", 1.5],
    value_bool: ["bool", true],
    value_set: ["set", ["a"]],
  } as const;

  test("brings the value_type of the value sent", async () => {
    for (const [field, [type, value]] of Object.entries(fields)) {
      const sent = fact({ [field]: value });
      const other =
        field === "value_int" ? { value_bool: false } : { value_int: 1 };
      expect(await withReplacedValueType(sent, lookupOf(other))).toStrictEqual({
        input: fact({ [field]: value, value_type: type }),
        filled: ["value_type"],
      });
    }
  });

  test("is read from the plan before the store", async () => {
    const lookup = lookupOf({ value_int: 1 });
    const result = await withReplacedValueType(fact({ value_int: 2 }), lookup, {
      entities: new Map([["F-1", stored]]),
      relationships: [],
    });
    expect(result.filled).toEqual(["value_type"]);
    expect(lookup.calls).toBe(0);
  });

  test("changes nothing else", async () => {
    for (const [input, held] of [
      [fact({ value_int: 0 }, "req"), stored],
      [fact({ title: "t" }), stored],
      [fact(), stored],
      [fact({ value_int: 0, value_set: ["a"] }), stored],
      [fact({ value_int: 0, value_type: "bool" }), stored],
      [fact({ value_int: 0 }), { value_int: 1, value_bool: null }],
      [fact({ value_int: 0 }), undefined],
    ] as const) {
      const result = await withReplacedValueType(
        input,
        lookupOf(held as never),
      );
      expect(result.input).toBe(input);
      expect(result.filled).toEqual([]);
    }
  });

  test("the stored value is not inherited beside the one sent", async () => {
    const held = { ...stored, unit: "days" };
    expect(
      (
        await withStoredOmittedProperties(
          fact({ value_int: 0 }),
          lookupOf(held),
        )
      ).properties,
    ).toEqual({ value_type: "bool", unit: "days", value_int: 0 });
    expect(
      (await withStoredOmittedProperties(fact({ title: "t" }), lookupOf(held)))
        .properties,
    ).toEqual({
      ...stored,
      type: undefined,
      unit: "days",
      title: "t",
    } as never);
  });
});
