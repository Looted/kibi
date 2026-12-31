/*
 * The retries of refused kb_upsert writes, through the real CLI: each one keeps
 * what was sent, and a retry offered as ready is accepted when sent back.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

let ws: ConsumerWorkspace;
beforeAll(() => {
  ws = createConsumerWorkspace("kibi-upsert-retry-planned-");
  ws.write(
    "src/cart.ts",
    [
      "export function listCarts() {",
      "  return 1;",
      "}",
      "export function expireCart() {",
      "  return 2;",
      "}",
      "export interface ListcartOptions {",
      "  size: number;",
      "}",
      "export type Listcart = string;",
      "",
    ].join("\n"),
  );
  ws.git("add", "src");
}, 180_000);
afterAll(() => ws?.cleanup());

const CLAIM = "A cart must expire after 30 days";

const predicate = (id: string, extra: Json = {}): Json => ({
  type: "fact",
  id,
  properties: {
    title: "Ann is authenticated",
    status: "active",
    fact_kind: "predicate",
    predicate_name: "authenticated",
    predicate_args: ["ann"],
    ...extra,
  },
});

const ttlFact = (id: string): Json => ({
  type: "fact",
  id,
  properties: {
    title: "cart ttl",
    status: "active",
    fact_kind: "property_value",
    subject_key: "shop.cart",
    property_key: "ttl_days",
    operator: "eq",
    value_type: "int",
    value_int: 30,
    claim_text: CLAIM,
  },
});

type Retry = { input: Json; reason: string };
const retryOf = (result: Json): Retry => {
  const data = (result.data ?? {}) as Json;
  const listed = [result.nextActions, data.nextActions].find(
    (actions) => Array.isArray(actions) && actions.length > 0,
  ) as Retry[] | undefined;
  if (!listed?.[0]) throw new Error(`no retry: ${JSON.stringify(result)}`);
  return listed[0];
};
const messageOf = (result: Json): string =>
  String((result.error as { message?: string } | undefined)?.message);
const derivedOf = (result: Json): unknown =>
  ((result.data ?? result) as Json).derivedFields ?? result.derivedFields;

describe("retries of refused upserts through the real CLI", () => {
  test("a mismatched key inside plannedFacts gets the derived key, in the dry run and the write", () => {
    const cases = [
      {
        rule: "canonical_key_mismatch",
        field: "canonical_key",
        derived: "authenticated(ann)",
        fact: predicate("FACT-AUTH-WRONG", {
          canonical_key: "authenticated(bob)",
        }),
      },
      {
        rule: "claim_key_mismatch",
        field: "claim_key",
        derived: undefined,
        fact: {
          ...ttlFact("FACT-TTL-WRONG"),
          properties: {
            ...(ttlFact("FACT-TTL-WRONG").properties as Json),
            claim_key: "CLAIM-0000000000000000",
          },
        },
      },
    ];
    for (const { rule, field, derived, fact } of cases) {
      const input = {
        type: "req",
        id: "REQ-KEYS",
        properties: { title: "Keys", status: "open" },
        plannedFacts: [fact],
      };
      const preview = ws.json(["upsert"], { ...input, dryRun: true });
      expect(preview.data).toMatchObject({
        valid: false,
        rejection: {
          issues: [{ rule, field: `plannedFacts[0].${field}` }],
        },
      });
      const refused = ws.json(["upsert"], input);
      expect(refused.status).toBe("error");
      const sentKey = String((fact.properties as Json)[field]);
      expect(messageOf(refused)).toContain(sentKey);
      for (const result of [preview, refused]) {
        const [planned] = retryOf(result).input.plannedFacts as Json[];
        const key = (planned?.properties as Json)[field];
        expect(key).not.toBe(sentKey);
        if (derived !== undefined) expect(key).toBe(derived);
      }
    }
  }, 180_000);

  test("a refused planned fact never gets a ready retry that keeps its problem, in the dry run and the write", () => {
    const input = {
      type: "fact",
      id: "FACT-HOST",
      properties: {
        title: "host",
        status: "active",
        fact_kind: "property_value",
        subject_key: "shop.cart",
        property_key: "max_items",
        operator: "lte",
        value_int: 30,
      },
      plannedFacts: [
        {
          ...ttlFact("FACT-BAD-OPERATOR"),
          properties: {
            ...(ttlFact("FACT-BAD-OPERATOR").properties as Json),
            operator: "matches",
          },
        },
      ],
    };
    const preview = ws.json(["upsert"], { ...input, dryRun: true });
    expect(preview.data).toMatchObject({
      valid: false,
      rejection: { issues: [{ field: "plannedFacts[0].fact_kind" }] },
    });
    const refused = ws.json(["upsert"], input);
    expect(refused.status).toBe("error");
    expect(messageOf(refused)).toContain("FACT-BAD-OPERATOR");
    for (const result of [preview, refused]) {
      const retry = retryOf(result);
      // The payload's own typed value is not "fixed" in place of the fact.
      expect(retry.input.properties).toEqual(input.properties);
      // The failing field holds a placeholder, not the value that was sent.
      const [planned] = retry.input.plannedFacts as Json[];
      expect(planned?.properties).toEqual({
        ...(input.plannedFacts[0]?.properties as Json),
        operator: "<one of eq, neq, lt, lte, gt, gte>",
      });
      expect(retry.reason).toStartWith("Not ready to send");
      expect(retry.reason).toContain("Not carried: plannedFacts[0].operator.");
    }
  }, 180_000);

  test("every failing field of a planned fact is filled at once, and the filled retry is accepted", () => {
    const input = {
      type: "req",
      id: "REQ-MANY",
      properties: { title: "Many", status: "open" },
      plannedFacts: [
        {
          type: "fact",
          id: "FACT-MANY",
          properties: {
            ...(ttlFact("FACT-MANY").properties as Json),
            status: "bogus",
            value_int: "three",
            colour: "red",
          },
        },
      ],
    };
    const preview = ws.json(["upsert"], { ...input, dryRun: true });
    const refused = ws.json(["upsert"], input);
    for (const result of [preview, refused]) {
      const retry = retryOf(result);
      const [planned] = retry.input.plannedFacts as Json[];
      const properties = planned?.properties as Json;
      expect(properties.status).toStartWith("<one of ");
      expect(properties.value_int).toBe("<value_int>");
      expect(properties).not.toHaveProperty("colour");
      for (const name of ["status", "value_int", "colour"])
        expect(retry.reason).toContain(`plannedFacts[0].${name}`);
      expect(retry.reason.split("Not ready to send")).toHaveLength(2);
    }
    const retry = retryOf(refused);
    const filled = JSON.parse(JSON.stringify(retry.input)) as Json;
    const [fact] = filled.plannedFacts as Json[];
    Object.assign(fact?.properties as Json, {
      status: "active",
      value_int: 30,
    });
    const written = ws.json(["upsert"], filled);
    expect(written.status, JSON.stringify(written)).toBe("success");
  }, 180_000);

  test("keys filled on planned facts are listed in derivedFields, in the dry run and the write", () => {
    const input = {
      type: "req",
      id: "REQ-FILLED",
      properties: { title: "Filled keys", status: "open" },
      plannedFacts: [predicate("FACT-AUTH"), ttlFact("FACT-TTL")],
    };
    const expected = [
      { field: "plannedFacts[0].canonical_key", action: "filled" },
      { field: "plannedFacts[1].claim_key", action: "filled" },
    ];
    for (const dryRun of [true, false]) {
      const result = ws.json(["upsert"], { ...input, dryRun });
      expect(derivedOf(result), JSON.stringify(result)).toEqual(
        expect.arrayContaining(expected),
      );
    }
  }, 180_000);

  test("an implements link sent from a stored symbol comes back ready as implementedBy", () => {
    const symbol = ws.json(["upsert"], {
      type: "symbol",
      id: "SYM-expireCart",
      properties: {
        title: "expireCart",
        status: "active",
        sourceFile: "src/cart.ts",
      },
    });
    expect(symbol.status, JSON.stringify(symbol)).toBe("success");

    const refused = ws.json(["upsert"], {
      type: "req",
      id: "REQ-EXPIRE",
      properties: { title: "Carts expire", status: "open" },
      relationships: [
        { type: "implements", from: "SYM-expireCart", to: "REQ-EXPIRE" },
      ],
    });
    const retry = retryOf(refused);
    expect(retry.input.implementedBy).toEqual([
      { sourceFile: "src/cart.ts", symbol: "expireCart" },
    ]);
    expect(retry.reason).not.toStartWith("Not ready");
    expect(messageOf(refused)).not.toContain("Kibi does not take these");
    expect(ws.json(["upsert"], retry.input).status).toBe("success");
  }, 180_000);

  test("an ungrounded claim keeps the sent planned facts and adds one to fill in", () => {
    const subject = {
      type: "fact",
      id: "FACT-SHOP-CART",
      properties: {
        title: "shop cart",
        status: "active",
        fact_kind: "subject",
        subject_key: "shop.cart",
      },
    };
    const refused = ws.json(["upsert"], {
      type: "req",
      id: "REQ-GROUND",
      properties: {
        title: "Carts expire",
        status: "open",
        semantic_inventory: [
          {
            claim_key: "CLAIM-44FFC96496A1FC92",
            status: "modeled",
            claim_text: CLAIM,
            role: "normative",
            subjects: ["shop.cart"],
          },
        ],
      },
      document: { body: `${CLAIM}.` },
      why: "Old carts hold stock and block the sale of items to other buyers.",
      plannedFacts: [subject],
    });
    const retry = retryOf(refused);
    const planned = retry.input.plannedFacts as Json[];
    expect(planned.map((fact) => fact.id)).toEqual([
      "FACT-SHOP-CART",
      "<FACT-area-claim>",
    ]);
    expect(planned[0]).toEqual(subject);
    expect(messageOf(refused)).not.toContain("Kibi does not take these");
    expect(retry.reason).not.toStartWith("Not ready");

    const filled = JSON.stringify(retry.input)
      .replaceAll("<FACT-area-claim>", "FACT-GROUND-TTL")
      .replaceAll("<fact title>", "cart ttl")
      .replaceAll("<component.aspect>", "shop.cart")
      .replaceAll("<property_name>", "ttl_days")
      .replaceAll("<string | int | number | bool | set>", "int")
      .replaceAll('"value_string":"<value>"', '"value_int":30')
      .replaceAll("<exact atomic clause from semantic_text>", CLAIM);
    const written = ws.json(["upsert"], JSON.parse(filled) as Json);
    expect(written.status, JSON.stringify(written)).toBe("success");
  }, 180_000);

  test("a reversed link from a requirement that is not stored asks for its title and status", () => {
    const refused = ws.json(["upsert"], {
      ...ttlFact("FACT-REVERSED-TTL"),
      relationships: [
        {
          type: "requires_property",
          from: "REQ-NOT-YET",
          to: "FACT-REVERSED-TTL",
        },
      ],
    });
    const retry = retryOf(refused);
    expect(retry.input.properties).toEqual({
      title: "<req title>",
      status: "<req status>",
    });
    expect(retry.reason).toContain("REQ-NOT-YET is not stored yet");

    const filled = JSON.stringify(retry.input)
      .replaceAll("<req title>", "Carts expire")
      .replaceAll("<req status>", "open");
    const written = ws.json(["upsert"], JSON.parse(filled) as Json);
    expect(written.status, JSON.stringify(written)).toBe("success");
  }, 180_000);

  test("messages and retries rank a file's declarations the same way", () => {
    const order = "listCarts, expireCart, Listcart, ListcartOptions";
    const upsert = ws.json(["upsert"], {
      type: "req",
      id: "REQ-RANK",
      properties: { title: "Carts can be listed", status: "open" },
      implementedBy: [{ sourceFile: "src/cart.ts", symbol: "listcart" }],
    });
    const recorded = ws.json(["record"], {
      statement: "A cart must be listable on the account page.",
      why: "Buyers look for their carts on the account page before paying.",
      saidBy: "agent",
      code: [{ file: "src/cart.ts", symbol: "listcart" }],
      dryRun: true,
    });
    for (const result of [upsert, recorded]) {
      expect(messageOf(result)).toContain(`Candidates: ${order}.`);
      expect(JSON.stringify(retryOf(result).input)).toContain(
        `<one of ${order}>`,
      );
    }
  }, 180_000);

  test("a typed value without a valid value_type keeps its field and is marked not ready", () => {
    const workspace = createConsumerWorkspace("kibi-typed-retry-");
    ws = workspace;
    const base = {
      title: "Limit",
      status: "active",
      fact_kind: "property_value",
      subject_key: "api.key",
      property_key: "max_count",
      operator: "lte",
    };
    const retried = (properties: Json) =>
      retryOf(
        workspace.json(["upsert"], {
          type: "fact",
          id: "FACT-limit",
          dryRun: true,
          properties: { ...base, ...properties },
        }),
      );
    for (const [sent, kept, correction] of [
      [
        { value_int: "365" },
        { value_type: "int", value_int: "365" },
        "Correct value_int: it must be an integer.",
      ],
      [
        { value_type: "integer", value_int: "365" },
        { value_type: "int", value_int: "365" },
        "Correct value_int: it must be an integer.",
      ],
      [
        { value_bool: "yes" },
        { value_type: "bool", value_bool: "yes" },
        "Correct value_bool: it must be true or false.",
      ],
      [
        { value_int: "365", value_string: "x" },
        {
          value_type: "<one of string, int, for the one value field you keep>",
          value_int: "365",
          value_string: "x",
        },
        "Several value fields were sent (value_string, value_int)",
      ],
    ] as const) {
      const retry = retried(sent);
      expect(retry.input.properties).toEqual({ ...base, ...kept });
      expect(retry.reason).toStartWith("Not ready to send");
      expect(retry.reason).toContain(correction);
    }
    // A fitting value only lacks its type: that retry is ready.
    const ready = retried({ value_int: 365 });
    expect(ready.input.properties).toEqual({
      ...base,
      value_type: "int",
      value_int: 365,
    });
    expect(ready.reason).not.toContain("Not ready");
  }, 180_000);
});
