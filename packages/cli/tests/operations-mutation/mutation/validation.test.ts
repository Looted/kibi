import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { KbRejection } from "../../../src/cli-errors.js";
import type { UpsertInput } from "../../../src/operations/mutation/types.js";
import {
  MAX_ID_BYTES,
  isAllowedGranularityReason,
  isUpsertEntityProperty,
  validateUpsertInput,
} from "../../../src/operations/mutation/validation.js";

const NOW = new Date("2026-03-04T05:06:07.000Z");

function outcome(input: UpsertInput): unknown {
  try {
    return validateUpsertInput(structuredClone(input), NOW);
  } catch (error) {
    if (!(error instanceof KbRejection)) throw error;
    return { code: error.code, message: error.message, issues: error.issues };
  }
}

// Golden upsert validations: every accepted entity and every rejection
// (code, message and telemetry issues) for inputs chosen so each schema
// error formatter, alias hint and guard decides at least one of them.
const { cases } = JSON.parse(
  readFileSync(
    path.join(import.meta.dir, "fixtures", "validation.golden.json"),
    "utf8",
  ),
) as { cases: { input: UpsertInput; expected: string }[] };

describe("validateUpsertInput golden cases", () => {
  for (const [index, { input, expected }] of cases.entries()) {
    test(`case ${index}: ${input.type} ${input.id} ${JSON.stringify(input.properties).slice(0, 80)}`, () => {
      expect(JSON.parse(JSON.stringify(outcome(input)))).toStrictEqual(
        JSON.parse(expected),
      );
    });
  }
});

describe("an entity id", () => {
  test("must be a file-name-safe token", () => {
    for (const id of [
      "bad id with spaces",
      "REQ-a/b",
      "REQ-a\\b",
      "REQ-\tx",
      "REQ-\u0007",
      ".",
      "..",
      "...",
    ]) {
      expect(
        outcome({ type: "req", id, properties: { title: "T" } } as UpsertInput),
      ).toStrictEqual({
        code: "VALIDATION_FAILED",
        message: `'id' must not contain whitespace, control characters or path separators, or be only dots: ${JSON.stringify(id)}`,
        issues: [{ rule: "id_format", field: "id" }],
      });
    }
  });

  test("must fit a file name", () => {
    const id = `REQ-${"é".repeat(99)}`;
    expect(MAX_ID_BYTES).toBe(200);
    expect(
      outcome({ type: "req", id, properties: { title: "T" } } as UpsertInput),
    ).toStrictEqual({
      code: "VALIDATION_FAILED",
      message: `'id' must be at most 200 bytes, since it names the entity's file: ${JSON.stringify(id.slice(0, 40))}...`,
      issues: [{ rule: "id_length", field: "id" }],
    });
    expect(
      JSON.stringify(
        outcome({
          type: "req",
          id: `REQ-${"e".repeat(196)}`,
          properties: { title: "T" },
        } as UpsertInput),
      ),
    ).not.toContain("id_length");
  });
});

describe("a retired requirement", () => {
  const upsert = (type: string, properties: Record<string, unknown>) =>
    outcome({
      type,
      id: type === "req" ? "REQ-old" : "ADR-old",
      properties: { title: "Old", ...properties },
    } as UpsertInput);

  test("needs the reason its behavior is gone", () => {
    expect(upsert("req", { status: "retired" })).toStrictEqual({
      code: "ENTITY_VALIDATION_FAILED",
      message:
        "Entity validation failed: status retired requires retired_reason saying why the behavior no longer exists (with the date or change that retired it)",
      issues: [{ rule: "required", field: "retired_reason" }],
    });
    for (const accepted of [
      upsert("req", { status: "retired", retired_reason: "Gone in v2." }),
      upsert("req", { status: "closed" }),
      upsert("adr", { status: "retired" }),
    ])
      expect(accepted).not.toHaveProperty("code");
  });
});

describe("upsert schema helpers", () => {
  test("knows the added and the schema's own properties", () => {
    expect(isUpsertEntityProperty("granularity_reason")).toBe(true);
    expect(isUpsertEntityProperty("symbol_role")).toBe(true);
    expect(isUpsertEntityProperty("title")).toBe(true);
    expect(isUpsertEntityProperty("value")).toBe(false);
    expect(isUpsertEntityProperty("toString")).toBe(false);
  });

  test("re-exports the granularity reason check", () => {
    expect(isAllowedGranularityReason("test-suite")).toBe(true);
  });

  test("keeps the validators between calls", () => {
    const input = {
      type: "req",
      id: "R-1",
      properties: { title: "R", status: "open" },
    } as UpsertInput;
    expect(outcome(input)).toStrictEqual(outcome(input));
  });

  test("rejects placeholder subject keys in semantic_inventory.subjects", () => {
    const result = outcome({
      type: "req",
      id: "REQ-placeholder-subject",
      properties: {
        title: "Limit retries",
        status: "open",
        semantic_inventory: [
          {
            claim_key: "CLAIM-0123456789ABCDEF",
            claim_text: "Retries must stop after 3 attempts",
            role: "normative",
            span: { start: 0, end: 34 },
            status: "missing",
            subjects: ["<subject_key>"],
          },
        ],
      },
    } as UpsertInput);
    expect(result).toStrictEqual({
      code: "ENTITY_VALIDATION_FAILED",
      message:
        "Entity validation failed: semantic_inventory[0].subjects contains placeholder '<subject_key>'. Replace it with a defined subject key (e.g. 'component.aspect'), or define the subject fact first.",
      issues: [{ rule: "subject_placeholder", field: "semantic_inventory" }],
    });
  });
});
