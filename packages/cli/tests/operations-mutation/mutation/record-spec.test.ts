import { describe, expect, test } from "bun:test";
import { prepareOperationInput } from "../../../src/cli-validate.js";
import { advertisedInputSchema } from "../../../src/public/operations/advertised-schema.js";
import { recordSpec } from "../../../src/public/operations/specs/record.js";

const prepare = (input: unknown) =>
  prepareOperationInput(
    input,
    recordSpec.businessInputSchema,
    recordSpec.inputRecovery,
  );

const CANONICAL = {
  statement: "Keys rotate.",
  why: "Audit.",
  saidBy: "user",
  quote: "their words",
  code: [{ file: "src/a.ts", symbol: "make" }],
};

describe("kb_record's input contract", () => {
  test("the shapes kb_record reads as canonical pass the schema, and the operation gets what was sent", () => {
    for (const input of [
      { ...CANONICAL, code: "src/a.ts#make" },
      { ...CANONICAL, code: "src/a.ts:make" },
      { ...CANONICAL, code: "src/a.ts" },
      { ...CANONICAL, code: ["src/a.ts", "src/b.ts#x"] },
      { ...CANONICAL, code: { file: "src/a.ts", symbol: "make" } },
      { ...CANONICAL, code: [{ sourceFile: "src/a.ts", symbol: "make" }] },
      {
        statement: CANONICAL.statement,
        rationale: CANONICAL.why,
        type: "req",
        title: "Keys",
        tags: ["keys"],
        origin: { kind: "human", ref: "their words" },
        code: CANONICAL.code,
      },
      { ...CANONICAL, firmness: "firm", origin: { kind: "human" } },
    ])
      expect(prepare(input)).toEqual({ valid: true, businessInput: input });
  });

  test("an alias that disagrees with the canonical field is refused as before", () => {
    for (const [extra, field] of [
      [{ firmness: "default" }, "firmness"],
      [{ type: "fact" }, "type"],
    ] as const) {
      const result = prepare({ ...CANONICAL, ...extra });
      expect(result.valid).toBe(false);
      if (result.valid) throw new Error("expected a refusal");
      expect(result.errors.join(" ")).toContain(
        `additional properties: ${field}`,
      );
    }
  });

  test("another name with a different value is refused, naming both", () => {
    for (const [extra, names] of [
      [{ rationale: "Other." }, "why and rationale"],
      [{ origin: { ref: "other words" } }, "quote and origin.ref"],
      [{ origin: { kind: "agent" } }, "saidBy and origin.kind"],
    ] as const) {
      const result = prepare({ ...CANONICAL, quote: "words", ...extra });
      expect(result.valid).toBe(false);
      if (result.valid) throw new Error("expected a refusal");
      expect(result.errors.join(" ")).toContain(
        `${names} name the same field with different values`,
      );
      expect(result.retryLossy).toBe(true);
    }
  });

  test("a refusal lists every failing field and carries the input with the fixes applied", () => {
    const result = prepare({
      statement: "Keys rotate.",
      type: "req",
      tags: ["keys"],
      code: [{ file: "src/a.ts", symbol: "make", line: 3 }],
    });
    expect(result).toMatchObject({
      valid: false,
      errors: [
        "/ must have required property 'why': why",
        "/ must have required property 'saidBy': saidBy",
        "/code/0 must NOT have additional properties: line",
        "Read as the canonical input: type, tags ignored: Kibi derives it.",
        'Kibi does not take these as sent (give each a field and value the call takes, or leave it out): code[0].line = 3; type = "req"; tags[0] = "keys".',
      ],
      retryInput: {
        statement: "Keys rotate.",
        why: "<why it exists, in their words>",
        saidBy:
          "<user, maintainer or agent: who stated the rule; a person's rule also needs quote, their words>",
        code: [{ file: "src/a.ts", symbol: "make" }],
      },
    });
    const value = prepare({ ...CANONICAL, saidBy: "human" });
    expect(value).toMatchObject({
      valid: false,
      retryInput: {
        saidBy: "<one of user, maintainer, agent>",
      },
    });
  });

  test("the advertised schema is the canonical one: no alias is offered", () => {
    const advertised = JSON.stringify(
      advertisedInputSchema(recordSpec.businessInputSchema),
    );
    for (const alias of ["rationale", "firmness", "sourceFile"])
      expect(advertised).not.toContain(alias);
    // A code entry may arrive without a symbol, to be refused with the
    // file's declarations listed rather than by the schema.
    expect(advertised).toContain('"required":["file"]');
  });
});
