import { describe, expect, test } from "bun:test";
import Ajv from "ajv";
import { prepareOperationInput } from "../../src/cli-validate.js";
import {
  RETRY_MAX_CHARS,
  RETRY_REASON,
  placeholder,
  retryAction,
  retryFromSchemaErrors,
} from "../../src/public/operations/input-recovery.js";
import { reviewFirmEditSpec } from "../../src/public/operations/specs/firm-edit-review.js";
import { upsertSpec } from "../../src/public/operations/specs/upsert.js";

const schema = {
  type: "object",
  required: ["name", "mode", "items"],
  additionalProperties: false,
  properties: {
    name: { type: "string" },
    mode: { enum: ["fast", "slow"] },
    count: { type: "integer" },
    items: {
      type: "array",
      items: {
        type: "object",
        required: ["file"],
        additionalProperties: false,
        properties: { file: { type: "string" }, kind: { enum: ["a", "b"] } },
      },
    },
  },
};

function failures(input: unknown) {
  const validate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  validate(input);
  return validate.errors ?? [];
}

function retry(
  input: Record<string, unknown>,
  placeholders?: Record<string, string>,
) {
  return retryFromSchemaErrors(input, failures(input), placeholders);
}

describe("placeholder and retryAction", () => {
  test("a placeholder is the name between angle brackets", () => {
    expect(placeholder("the person's words")).toBe("<the person's words>");
  });

  test("a retry is the operation, its input and the reason to send it", () => {
    expect(retryAction("kb_record", { a: 1 }, "why")).toEqual({
      operation: "kb_record",
      input: { a: 1 },
      reason: "why",
    });
    expect(RETRY_REASON).toContain("<placeholder>");
  });

  test("a retry larger than the cap is left out", () => {
    const fits = { text: "x".repeat(RETRY_MAX_CHARS - 20) };
    expect(retryAction("kb_record", fits, "r")).toBeDefined();
    const large = { text: "x".repeat(RETRY_MAX_CHARS) };
    expect(retryAction("kb_record", large, "r")).toBeUndefined();
  });
});

describe("retryFromSchemaErrors", () => {
  test("a missing required field is a placeholder named after it", () => {
    expect(retry({ mode: "fast", items: [] })).toEqual({
      mode: "fast",
      items: [],
      name: "<name>",
    });
  });

  test("a placeholder can say more than the field's name", () => {
    expect(
      retry({ mode: "fast", items: [] }, { name: "what to call it" }),
    ).toEqual({ mode: "fast", items: [], name: "<what to call it>" });
  });

  test("an unknown field is removed", () => {
    expect(retry({ name: "n", mode: "fast", items: [], extra: 1 })).toEqual({
      name: "n",
      mode: "fast",
      items: [],
    });
  });

  test("a value outside an allowed list is a placeholder naming the allowed values", () => {
    expect(retry({ name: "n", mode: "turbo", items: [] })).toEqual({
      name: "n",
      mode: "<one of fast, slow>",
      items: [],
    });
  });

  test("a nested entry is fixed where it is", () => {
    expect(
      retry({
        name: "n",
        mode: "fast",
        items: [{ file: "a", kind: "z", extra: true }, { kind: "a" }],
      }),
    ).toEqual({
      name: "n",
      mode: "fast",
      items: [
        { file: "a", kind: "<one of a, b>" },
        { kind: "a", file: "<file>" },
      ],
    });
  });

  test("every fix is made at once", () => {
    expect(retry({ mode: "x", extra: 1 })).toEqual({
      mode: "<one of fast, slow>",
      name: "<name>",
      items: "<items>",
    });
  });

  test("the caller's input is not changed", () => {
    const input = { mode: "fast", items: [], extra: 1 };
    retry(input);
    expect(input).toEqual({ mode: "fast", items: [], extra: 1 });
  });

  test("a failure that is not Kibi's to fix leaves nothing to retry", () => {
    expect(retry({ name: "n", mode: "fast", items: "x", count: "1" })).toBe(
      undefined,
    );
  });

  test("a failure whose place is gone is skipped", () => {
    const [missing] = failures({ mode: "fast", items: [] });
    const [extra] = failures({ name: "n", mode: "fast", items: [], x: 1 });
    const [wrong] = failures({ name: "n", mode: "z", items: [] });
    const elsewhere = (error: typeof missing, instancePath: string) =>
      ({ ...error, instancePath }) as typeof missing;
    for (const error of [
      elsewhere(missing, "/nowhere"),
      elsewhere(extra, "/nowhere"),
      elsewhere(wrong, "/nowhere/field"),
    ])
      expect(
        retryFromSchemaErrors({ name: "n", mode: "fast", items: [] }, [error]),
      ).toBeUndefined();
    // A field the input has already is never overwritten by a placeholder.
    expect(
      retryFromSchemaErrors({ name: "n", mode: "fast", items: [] }, [missing]),
    ).toBeUndefined();
    // A pointer into an escaped name finds it.
    expect(
      retryFromSchemaErrors({ "a/b": { c: 1 } }, [
        {
          keyword: "additionalProperties",
          instancePath: "/a~1b",
          params: { additionalProperty: "c" },
          schemaPath: "",
        },
      ]),
    ).toEqual({ "a/b": {} });
  });

  test("a value too short or of the wrong form is a placeholder named for its field", () => {
    const checked = new Ajv({ allErrors: true, strict: false }).compile({
      type: "object",
      properties: {
        id: { type: "string", pattern: "^REQ-" },
        note: { type: "string", minLength: 1 },
        reviews: {
          type: "array",
          items: {
            type: "object",
            properties: { note: { type: "string", minLength: 1 } },
          },
        },
      },
    });
    const input = {
      id: "x",
      note: "",
      reviews: [{ note: "" }, { note: "ok" }],
    };
    checked(input);
    expect(
      retryFromSchemaErrors(input, checked.errors ?? [], {
        note: "why it changes the rule",
      }),
    ).toEqual({
      id: "<id>",
      note: "<why it changes the rule>",
      reviews: [{ note: "<why it changes the rule>" }, { note: "ok" }],
    });
    // A root failure has no field to replace.
    expect(
      retryFromSchemaErrors({}, [
        {
          keyword: "minLength",
          instancePath: "",
          params: {},
          schemaPath: "",
        },
      ]),
    ).toBeUndefined();
  });

  test("a root enum failure has no field to replace", () => {
    expect(
      retryFromSchemaErrors({}, [
        {
          keyword: "enum",
          instancePath: "",
          params: { allowedValues: ["a"] },
          schemaPath: "",
        },
      ]),
    ).toBeUndefined();
  });
});

describe("the write operations that carry a retry", () => {
  test("kb_upsert names what the caller supplies and drops what it does not take", () => {
    const result = prepareOperationInput(
      { type: "req", extra: 1 },
      upsertSpec.businessInputSchema,
      upsertSpec.inputRecovery,
    );
    expect(result).toMatchObject({
      valid: false,
      retryInput: {
        type: "req",
        id: "<the entity id, <TYPE>-<area>-<behavior>>",
      },
    });
    // An update that only adds a link sends no properties.
    expect(result).not.toMatchObject({
      retryInput: { properties: expect.anything() },
    });
  });

  test("kb_review_firm_edit names the review fields the caller supplies", () => {
    const result = prepareOperationInput(
      {
        reviews: [{ requirementId: "REQ-a", symbol: "x", verdict: "keeps" }],
      },
      reviewFirmEditSpec.businessInputSchema,
      reviewFirmEditSpec.inputRecovery,
    );
    expect(result).toMatchObject({
      valid: false,
      retryInput: {
        reviews: [
          {
            requirementId: "REQ-a",
            symbol: "x",
            verdict: "keeps",
            sourceFile: "<the edited file>",
            note: "<why the change keeps or changes the rule, or what contradicts it>",
          },
        ],
      },
    });
  });
});

describe("a retry and a value secret only by its field's name", () => {
  // Built from parts, so no scanner reads this file as holding a secret.
  const value = ["Zx9v", "Q2wE77", "kLm4"].join("");

  test("holds <redacted> there and wherever it is copied", () => {
    const retry = retryAction(
      "kb_upsert",
      {
        properties: { title: "Keys", api_key: value },
        tags: [value, "other"],
      },
      "r",
    );
    expect(retry?.input).toEqual({
      properties: { title: "Keys", api_key: "<redacted>" },
      tags: ["<redacted>", "other"],
    });
  });

  test("keeps the same value under a name that says nothing", () => {
    const input = { properties: { title: value } };
    expect(retryAction("kb_upsert", input, "r")?.input).toEqual(input);
  });
});
