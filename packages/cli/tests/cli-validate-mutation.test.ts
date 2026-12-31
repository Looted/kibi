import { describe, expect, test } from "bun:test";
import {
  prepareOperationInput,
  validateAgainstSchema,
} from "../src/cli-validate.js";

// Each test builds its own schema object: validators are cached per object.
function querySchema(): Record<string, unknown> {
  return {
    type: "object",
    properties: {
      query: { type: "string" },
      limit: { type: "integer", minimum: 1 },
      nested: {
        type: "object",
        properties: { depth: { type: "integer" } },
      },
    },
    required: ["query"],
  };
}

describe("prepareOperationInput", () => {
  test("rejects non-objects and arrays", () => {
    for (const input of [null, "x", 1, [{ query: "a" }]]) {
      expect(prepareOperationInput(input, querySchema())).toStrictEqual({
        valid: false,
        errors: ["input must be an object"],
      });
    }
  });

  test("rejects telemetry that is not a plain object", () => {
    for (const telemetry of [null, 1, [1]]) {
      expect(
        prepareOperationInput(
          { query: "a", _diagnostic_telemetry: telemetry },
          querySchema(),
        ),
      ).toStrictEqual({
        valid: false,
        errors: ["_diagnostic_telemetry must be an object when provided"],
      });
    }
  });

  test("valid input without telemetry has no telemetry key", () => {
    expect(prepareOperationInput({ query: "a" }, querySchema())).toStrictEqual({
      valid: true,
      businessInput: { query: "a" },
    });
  });

  test("valid input with telemetry strips it from the business input", () => {
    expect(
      prepareOperationInput(
        { query: "a", _diagnostic_telemetry: { attempt: 2 } },
        querySchema(),
      ),
    ).toStrictEqual({
      valid: true,
      businessInput: { query: "a" },
      telemetry: { attempt: 2 },
    });
  });

  test("reports every error with its location and parameters", () => {
    expect(
      prepareOperationInput(
        { limit: 0, nested: { depth: "deep" }, extra: true },
        querySchema(),
      ),
    ).toStrictEqual({
      valid: false,
      errors: [
        "/ must have required property 'query': query",
        "/ must NOT have additional properties: extra",
        "/limit must be >= 1: >=, 1",
        "/nested/depth must be integer: integer",
      ],
      issues: [
        { field: "other", rule: "required" },
        { field: "other", rule: "additionalProperties" },
        { field: "other", rule: "minimum" },
        { field: "other", rule: "type" },
      ],
    });
  });

  test("an error without parameters has no trailing colon", () => {
    expect(
      prepareOperationInput(
        { query: "a", banned: 1 },
        { type: "object", properties: { query: {}, banned: false } },
      ),
    ).toStrictEqual({
      valid: false,
      errors: ["/banned boolean schema is false"],
      issues: [{ field: "other", rule: "false schema" }],
    });
  });

  test("schemas may use keywords Ajv does not know", () => {
    expect(
      prepareOperationInput(
        { query: "a" },
        { type: "object", "x-kibi-note": "n", properties: { query: {} } },
      ),
    ).toStrictEqual({ valid: true, businessInput: { query: "a" } });
  });

  test("validators are compiled once per schema object", () => {
    const properties: Record<string, unknown> = { query: { type: "string" } };
    const schema = { type: "object", properties };
    expect(prepareOperationInput({ query: "a" }, schema).valid).toBe(true);
    properties.query = { type: "number" };
    expect(prepareOperationInput({ query: "a" }, schema).valid).toBe(true);
    expect(prepareOperationInput({ query: "a" }, { ...schema }).valid).toBe(
      false,
    );
  });

  test("two schema objects with one $id each validate on their own", () => {
    const first = {
      $id: "kibi-test-shared-id",
      type: "object",
      properties: { a: { type: "string" } },
    };
    const second = {
      $id: "kibi-test-shared-id",
      type: "object",
      properties: { b: { type: "string" }, c: { "x-kibi": 1 } },
    };
    expect(prepareOperationInput({ a: "x" }, first).valid).toBe(true);
    expect(prepareOperationInput({ b: "x" }, second)).toStrictEqual({
      valid: true,
      businessInput: { b: "x" },
    });
    expect(prepareOperationInput({ b: 1, c: 1, d: 1 }, second)).toStrictEqual({
      valid: false,
      errors: [
        "/ must NOT have additional properties: d",
        "/b must be string: string",
      ],
      issues: [
        { field: "other", rule: "additionalProperties" },
        { field: "other", rule: "type" },
      ],
    });
  });
});

describe("validateAgainstSchema", () => {
  test("drops the business input of a valid result", () => {
    expect(validateAgainstSchema({ query: "a" }, querySchema())).toStrictEqual({
      valid: true,
    });
  });

  test("keeps the errors of an invalid result", () => {
    expect(validateAgainstSchema({}, querySchema())).toStrictEqual({
      valid: false,
      errors: ["/ must have required property 'query': query"],
    });
  });
});

describe("prepareOperationInput with a recovery contract", () => {
  const schema = () => ({
    type: "object",
    required: ["why", "code"],
    additionalProperties: false,
    properties: {
      why: { type: "string" },
      code: { type: "array", items: { type: "string" } },
    },
  });
  // A caller's `reason` is another name for `why`, and `code` may be one string.
  const normalize = (input: Record<string, unknown>) => {
    const { reason, ...rest } = input;
    const code = typeof rest.code === "string" ? [rest.code] : rest.code;
    return {
      input: {
        ...rest,
        ...(reason === undefined ? {} : { why: reason }),
        code,
      },
      applied: [],
    };
  };

  test("input is validated in its canonical form and the operation gets what was sent", () => {
    const sent = { reason: "because", code: "a.ts" };
    expect(prepareOperationInput(sent, schema(), { normalize })).toStrictEqual({
      valid: true,
      businessInput: sent,
    });
    expect(prepareOperationInput(sent, schema()).valid).toBe(false);
  });

  test("a refusal carries the input with what Kibi can fix applied", () => {
    const result = prepareOperationInput(
      { code: ["a.ts"], extra: 1 },
      schema(),
      { normalize, placeholders: { why: "why it exists" } },
    );
    expect(result).toMatchObject({
      valid: false,
      retryInput: { code: ["a.ts"], why: "<why it exists>" },
    });
  });

  test("a recovery without a normalizer still offers the retry", () => {
    const result = prepareOperationInput({ code: [] }, schema(), {});
    expect(result).toMatchObject({
      valid: false,
      retryInput: { code: [], why: "<why>" },
    });
  });

  test("the contract may refine the retry, or offer one of its own", () => {
    const refineRetry = (retry: Record<string, unknown>) => ({
      ...retry,
      refined: true,
    });
    expect(
      prepareOperationInput({ code: [] }, schema(), { refineRetry }),
    ).toMatchObject({
      valid: false,
      retryInput: { code: [], why: "<why>", refined: true },
    });
    // With nothing else to fix, a refinement that changes the input is offered.
    const wrongType = { why: "w", code: "a.ts" };
    expect(
      prepareOperationInput(wrongType, schema(), { refineRetry }),
    ).toMatchObject({
      valid: false,
      retryInput: { ...wrongType, refined: true },
    });
    expect(
      prepareOperationInput(wrongType, schema(), {
        refineRetry: (retry) => retry,
      }),
    ).not.toHaveProperty("retryInput");
  });

  test("nothing to fix, or no recovery contract, offers no retry", () => {
    const wrongType = { why: "w", code: "a.ts" };
    expect(prepareOperationInput(wrongType, schema(), {})).not.toHaveProperty(
      "retryInput",
    );
    expect(prepareOperationInput({ code: [] }, schema())).not.toHaveProperty(
      "retryInput",
    );
  });
});

/** A closed object schema, one per call: validators are cached per object. */
function formSchema(): Record<string, unknown> {
  return {
    type: "object",
    additionalProperties: false,
    properties: {
      name: { type: "string" },
      size: { type: "integer" },
      rows: { type: "array", items: { type: "object" } },
    },
    required: ["name"],
  };
}

const EXTRA_ERROR = "/ must NOT have additional properties: extra";

describe("a refusal of input with a recovery contract", () => {
  test("offers no retry where the operation says none", () => {
    expect(
      prepareOperationInput({ name: "a", extra: "x" }, formSchema(), {
        noRetry: true,
      }),
    ).toStrictEqual({
      valid: false,
      errors: [EXTRA_ERROR],
      issues: [{ field: "other", rule: "additionalProperties" }],
    });
  });

  test("names what the retry leaves out", () => {
    const result = prepareOperationInput(
      { name: "a", extra: "x" },
      formSchema(),
      {},
    );
    expect(result).toMatchObject({
      retryInput: { name: "a" },
      errors: [
        EXTRA_ERROR,
        'Kibi does not take these as sent (give each a field and value the call takes, or leave it out): extra = "x".',
      ],
    });
  });

  test("offers no retry when nothing can be fixed", () => {
    const result = prepareOperationInput(
      { name: "a", size: "big" },
      formSchema(),
      {},
    );
    expect(result).not.toHaveProperty("retryInput");
    expect(result).toMatchObject({
      errors: ["/size must be integer: integer"],
    });
  });

  test("shows the operation's lines in place of the errors it hides", () => {
    const seen: unknown[] = [];
    const result = prepareOperationInput(
      { name: "a", extra: "x", size: "big" },
      formSchema(),
      {
        noRetry: true,
        explain: (input, errors) => {
          seen.push(input);
          return {
            lines: ["Say it this way."],
            hidden: errors.filter(
              (error) => error.keyword === "additionalProperties",
            ),
          };
        },
      },
    );
    expect(seen).toStrictEqual([{ name: "a", extra: "x", size: "big" }]);
    expect(result).toMatchObject({
      errors: ["Say it this way.", "/size must be integer: integer"],
    });
    const unhidden = prepareOperationInput(
      { name: "a", extra: "x" },
      formSchema(),
      { noRetry: true, explain: () => ({ lines: ["Also."] }) },
    );
    expect(unhidden).toMatchObject({ errors: ["Also.", EXTRA_ERROR] });
  });

  test("lists the readings beside a retry, and values the reading dropped", () => {
    const normalize = (input: Record<string, unknown>) => ({
      input,
      applied: ["a read as b", "c read as d"],
      discarded: { gone: "dropped-value" },
    });
    expect(
      prepareOperationInput({ name: "a", extra: "x" }, formSchema(), {
        normalize,
      }),
    ).toMatchObject({
      errors: [
        EXTRA_ERROR,
        "Read as the canonical input: a read as b; c read as d.",
        'Kibi does not take these as sent (give each a field and value the call takes, or leave it out): extra = "x"; gone = "dropped-value".',
      ],
    });
    expect(
      prepareOperationInput({ name: "a", size: "big" }, formSchema(), {
        normalize,
      }),
    ).toMatchObject({ errors: ["/size must be integer: integer"] });
  });

  test("leaves a field given twice for the caller to settle", () => {
    const recovery = {
      normalize: (input: Record<string, unknown>) => ({
        input,
        applied: [],
        conflicts: [
          { path: ["rows", "0", "label"], message: "label is given twice." },
        ],
      }),
    };
    const input = { name: "a", rows: [{ label: "one" }] };
    expect(prepareOperationInput(input, formSchema(), recovery)).toStrictEqual({
      retryLossy: true,
      valid: false,
      errors: [
        "label is given twice.",
        'Kibi does not take these as sent (give each a field and value the call takes, or leave it out): rows[0].label = "one".',
      ],
      issues: [{ rule: "input_given_twice", field: "rows.label" }],
      retryInput: {
        name: "a",
        rows: [{ label: "<the one rows[0].label you mean>" }],
      },
    });
  });

  test("gives a retry reason only where a kept value needs correcting", () => {
    const reasonOf = (input: object, correction: string | undefined) => {
      const result = prepareOperationInput(input, formSchema(), {
        refineRetry: (retry) => ({ ...retry, size: 1 }),
        correction: () => correction,
      });
      return result.valid ? undefined : result.retryReason;
    };
    expect(reasonOf({ name: "a", extra: "x" }, "Correct size.")).toBe(
      "Not ready to send: this input leaves out or replaces values you sent. Put each where it belongs and replace each <placeholder> first. Correct size.",
    );
    expect(reasonOf({ name: "a", size: "one" }, "Correct size.")).toBe(
      "Not ready to send: this input leaves out or replaces values you sent. Put each where it belongs and replace each <placeholder> first. Correct size.",
    );
    expect(reasonOf({ size: 1 }, "Correct size.")).toBe(
      "Not ready to send: Correct size.",
    );
    const none = prepareOperationInput({ size: 1 }, formSchema(), {
      refineRetry: (retry) => ({ ...retry, size: 1 }),
      correction: () => undefined,
    });
    expect(none).not.toHaveProperty("retryReason");
  });

  test("keeps the operation's own correction of the retry", () => {
    const result = prepareOperationInput(
      { name: "a", extra: "x" },
      formSchema(),
      { refineRetry: (retry) => ({ ...retry, size: 1 }) },
    );
    expect(result).toMatchObject({ retryInput: { name: "a", size: 1 } });
  });
});

describe("a refused field that resembles a declared one", () => {
  test("is named beside the declared field", () => {
    const result = prepareOperationInput(
      { name: "a", sizes: 1 },
      formSchema(),
      {},
    );
    expect(result).toMatchObject({
      errors: expect.arrayContaining([
        "sizes is not a field; the declared field is size",
      ]),
    });
  });

  test("leaves a retry that keeps every value ready to send", () => {
    const schema = {
      type: "object",
      additionalProperties: false,
      properties: { dryRun: { type: "boolean" } },
    };
    const result = prepareOperationInput({ dry_run: true }, schema, {});
    expect(result).toMatchObject({ retryInput: { dryRun: true } });
    expect(result).not.toHaveProperty("retryLossy");
  });

  test("marks a retry that loses a value", () => {
    const result = prepareOperationInput(
      { name: "a", extra: "x" },
      formSchema(),
      {},
    );
    expect(result).toMatchObject({ retryLossy: true });
  });
});

describe("the parts of a refusal", () => {
  test("are read one by one when looking for a value already shown", () => {
    const result = prepareOperationInput(
      { name: "a", extra: "zed" },
      formSchema(),
      {
        explain: () => ({ lines: ['Not taken: extra = "zed"', "Also this."] }),
      },
    );
    expect(result).toMatchObject({
      errors: ['Not taken: extra = "zed"', "Also this.", EXTRA_ERROR],
    });
  });

  test("count a field by its names, leaving out only whole list indices", () => {
    const result = prepareOperationInput({ name: "a" }, formSchema(), {
      normalize: (input) => ({
        input,
        applied: [],
        conflicts: [
          { path: ["rows", "10", "a1", "2b"], message: "given twice" },
        ],
      }),
    });
    expect(result).toMatchObject({
      issues: [{ rule: "input_given_twice", field: "rows.a1.2b" }],
    });
  });

  // Such a retry holds everything left of the input, so only the conflict says
  // one of its values is missing.
  test("never call a retry for a field given twice ready", () => {
    const result = prepareOperationInput({ name: "a" }, formSchema(), {
      normalize: (input) => ({
        input,
        applied: [],
        conflicts: [{ path: ["name"], keep: true, message: "given twice" }],
      }),
    });
    expect(result).toMatchObject({
      retryInput: { name: "a" },
      retryLossy: true,
    });
  });
});
