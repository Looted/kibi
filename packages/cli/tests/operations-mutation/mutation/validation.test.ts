import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { ErrorObject } from "ajv";
import { KbRejection } from "../../../src/cli-errors.js";
import type { UpsertInput } from "../../../src/operations/mutation/types.js";
import {
  MAX_ID_BYTES,
  assertKeyShapes,
  isAllowedGranularityReason,
  isPartialSemanticInventory,
  isUpsertEntityProperty,
  malformedKeyFields,
  reportedEntityErrors,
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

describe("a proof exemption", () => {
  test.each([
    ["req", "requirement"],
    ["adr", "ADR"],
  ])("without a reason names the %s it is on", (type, noun) => {
    expect(
      outcome({
        type,
        id: "X-1",
        properties: { title: "T", status: "open", proof_exempt: true },
      } as UpsertInput),
    ).toMatchObject({
      message: `Entity validation failed: proof_exempt requires a non-empty proof_exempt_reason explaining why the ${noun} is outside E2E-proof scope`,
    });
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

describe("an id that only contains dots in part", () => {
  test("is a file-name-safe token", () => {
    for (const id of ["REQ-1.", "REQ..x", ".hidden", "a.b", "..x", "x.."]) {
      expect(
        JSON.stringify(
          outcome({
            type: "req",
            id,
            properties: { title: "T" },
          } as UpsertInput),
        ),
      ).not.toContain("id_format");
    }
  });
});

describe("reason fields sent inside properties", () => {
  test.each(["why", "dropsReason", "drops_reason"])(
    "refuses %s as a field of the call",
    (field) => {
      expect(
        outcome({
          type: "req",
          id: "REQ-misplaced",
          properties: { title: "T", [field]: "because" },
        } as UpsertInput),
      ).toMatchObject({
        code: "VALIDATION_FAILED",
        issues: [
          { rule: "reason_field_misplaced", field: `properties.${field}` },
        ],
      });
    },
  );
});

describe("semantic_inventory subjects", () => {
  const requirement = (inventory: Record<string, unknown>[]) =>
    outcome({
      type: "req",
      id: "REQ-subjects",
      properties: {
        title: "Limit retries",
        status: "open",
        semantic_inventory: inventory,
      },
    } as UpsertInput);
  const claim = (extra: Record<string, unknown>) => ({
    claim_key: "CLAIM-0123456789ABCDEF",
    claim_text: "Retries must stop after 3 attempts",
    role: "normative",
    span: { start: 0, end: 34 },
    status: "missing",
    ...extra,
  });

  test("accept defined subject keys and entries without subjects", () => {
    expect(
      requirement([
        claim({ subjects: ["retry.limit", "component.aspect"] }),
        claim({ claim_key: "CLAIM-FEDCBA9876543210" }),
      ]),
    ).not.toHaveProperty("code");
  });

  test("refuse a placeholder in a later entry, naming its index", () => {
    expect(
      requirement([
        claim({ subjects: ["retry.limit"] }),
        claim({
          claim_key: "CLAIM-FEDCBA9876543210",
          subjects: ["retry.limit", "<subject_key>"],
        }),
      ]),
    ).toMatchObject({
      code: "ENTITY_VALIDATION_FAILED",
      message: expect.stringContaining(
        "semantic_inventory[1].subjects contains placeholder '<subject_key>'",
      ),
    });
  });

  test("refuse a placeholder closed with a single angle bracket", () => {
    for (const subject of ["a>", "<a"]) {
      expect(requirement([claim({ subjects: [subject] })])).toMatchObject({
        code: "ENTITY_VALIDATION_FAILED",
      });
    }
  });
});

describe("a partial semantic inventory", () => {
  const entry = {
    claim_key: "CLAIM-0123456789ABCDEF",
    status: "missing",
    subjects: ["retry.limit"],
  };

  test("holds only entries with a claim key and a status", () => {
    expect(isPartialSemanticInventory([entry])).toBe(true);
    expect(
      isPartialSemanticInventory([{ ...entry, status: "modeled" }, entry]),
    ).toBe(true);
    const { subjects: _subjects, ...withoutSubjects } = entry;
    expect(isPartialSemanticInventory([withoutSubjects])).toBe(true);
  });

  test.each([
    ["no entries", []],
    ["not a list", entry],
    ["a text", "CLAIM-0123456789ABCDEF"],
    ["a missing value", undefined],
    ["an entry without a claim key", [{ status: "missing" }]],
    ["an entry without a status", [{ claim_key: entry.claim_key }]],
    ["an entry with a foreign claim key", [{ ...entry, claim_key: "x" }]],
    ["an entry with an unknown status", [{ ...entry, status: "done" }]],
    ["an entry with a derived field", [{ ...entry, claim_text: "text" }]],
    ["an entry that is not an object", [entry, "CLAIM"]],
    ["one entry that is not partial", [entry, { ...entry, role: "normative" }]],
  ])("is not one with %s", (_name, value) => {
    expect(isPartialSemanticInventory(value)).toBe(false);
  });
});

describe("the schema errors worth reporting", () => {
  const error = (extra: Partial<ErrorObject>): ErrorObject => ({
    keyword: "required",
    instancePath: "",
    schemaPath: "#/required",
    params: {},
    ...extra,
  });

  test("keep every root error that is not an unknown property", () => {
    const errors = [
      error({ message: "first" }),
      error({ message: "second" }),
      error({ keyword: "type", message: "third" }),
    ];
    expect(reportedEntityErrors(errors)).toEqual(errors);
  });

  test("keep only the first unknown-property error and drop `if` errors", () => {
    const first = error({ keyword: "additionalProperties", message: "a" });
    const later = error({ keyword: "additionalProperties", message: "b" });
    const branch = error({ keyword: "if", message: "branch" });
    const field = error({
      instancePath: "/title",
      keyword: "type",
      schemaPath: "#/properties/title/type",
    });
    expect(reportedEntityErrors([branch, first, later, field])).toEqual([
      first,
      field,
    ]);
  });
});

describe("an approval field on a pair review", () => {
  const refusal = (review: unknown) =>
    (
      outcome({
        type: "req",
        id: "REQ-a",
        properties: {
          title: "A",
          status: "open",
          pair_reviews: [review],
        },
      } as unknown as UpsertInput) as { message: string }
    ).message;
  const review = {
    with: "REQ-b",
    verdict: "no_conflict",
    claims: ["CLAIM-0000000000000000"],
    origin: { kind: "agent" },
  };
  const WORDS = "The person's words go in that entry's origin.ref.";
  const APPROVAL =
    "A person's approval goes in that entry's origin.approved_by, set only when they confirmed the verdict; never approve it yourself.";

  test("is pointed to the entry's origin, on the entry or inside its origin", () => {
    for (const nested of [false, true]) {
      const at = (field: Record<string, unknown>) =>
        nested
          ? { ...review, origin: { ...review.origin, ...field } }
          : { ...review, ...field };
      const words = refusal(at({ approval_ref: "r" }));
      expect(words).toContain(`. ${WORDS}`);
      expect(words).not.toContain(APPROVAL);
    }
    const approval = refusal({ ...review, approved_by: "Jo" });
    expect(approval).toContain(`. ${APPROVAL}`);
    expect(approval).not.toContain(WORDS);
    const other = refusal({ ...review, surplus: "x" });
    expect(other).toContain("unknown property 'surplus'");
    expect(other).toEndWith(").");
  });

  test("says nothing of pair reviews for the same field elsewhere", () => {
    const elsewhere = [
      outcome({
        type: "req",
        id: "REQ-a",
        properties: {
          title: "A",
          status: "open",
          origin: { kind: "agent", approval_ref: "r" },
        },
      } as unknown as UpsertInput),
    ];
    expect(JSON.stringify(elsewhere)).not.toContain("that entry's origin");
  });

  test("a string origin says what origin takes", () => {
    expect(refusal({ ...review, origin: "the maintainer" })).toContain(
      "origin is {kind, ref, approved_by}: the person's words go in ref, and approved_by is set only when a person confirmed the verdict.",
    );
    const other = refusal({ ...review, verdict: 4 });
    expect(other).not.toContain("origin is {kind, ref, approved_by}");
  });
});

describe("an error inside a pair review's origin", () => {
  test("is explained only where the origin itself is no object", () => {
    const message = (origin: unknown) =>
      JSON.stringify(
        outcome({
          type: "req",
          id: "REQ-a",
          properties: {
            title: "A",
            status: "open",
            pair_reviews: [
              {
                with: "REQ-b",
                verdict: "no_conflict",
                claims: ["CLAIM-0000000000000000"],
                origin,
              },
            ],
          },
        } as unknown as UpsertInput),
      );
    for (const origin of [{}, { kind: 4 }])
      expect(message(origin)).not.toContain("origin is {kind");
  });
});

describe("a pair review past the ninth", () => {
  test("is pointed to its origin like the first", () => {
    const review = (index: number) => ({
      with: `REQ-b${index}`,
      verdict: "no_conflict",
      claims: ["CLAIM-0000000000000000"],
      origin: { kind: "agent" },
    });
    const refused = outcome({
      type: "req",
      id: "REQ-a",
      properties: {
        title: "A",
        status: "open",
        pair_reviews: [
          ...Array.from({ length: 10 }, (_, index) => review(index)),
          { ...review(10), approval_ref: "r" },
        ],
      },
    } as unknown as UpsertInput) as { message: string };
    expect(refused.message).toContain(
      "/pair_reviews/10: unknown property 'approval_ref' (must NOT have additional properties). The person's words go in that entry's origin.ref.",
    );
  });
});

describe("the files an entity names", () => {
  const symbol = (sourceFile: string): UpsertInput =>
    ({
      type: "symbol",
      id: "SYM-a",
      properties: { title: "a", status: "active", sourceFile },
    }) as UpsertInput;
  const sourceFileOf = (input: UpsertInput) =>
    (validateUpsertInput(structuredClone(input), NOW).entity as Row).sourceFile;
  type Row = Record<string, unknown>;

  test.each([
    ["./src/a.ts", "src/a.ts"],
    ["src\\a.ts", "src/a.ts"],
    [".\\src\\a.ts", "src/a.ts"],
    ["src//a.ts", "src/a.ts"],
    ["src/./a.ts", "src/a.ts"],
    ["src/a.ts", "src/a.ts"],
  ])("a symbol's sourceFile %j is recorded as %j", (spelled, plain) => {
    expect(sourceFileOf(symbol(spelled))).toBe(plain);
  });

  test("a path the call did not send is carried as stored: not judged, not rewritten", () => {
    const stored = {
      type: "test",
      id: "TEST-a",
      properties: {
        title: "a",
        status: "failing",
        verification_scope: "unit",
        proof_bindings: [
          {
            symbol_id: "SYM-a",
            target: "default",
            source_file: "../a.test.ts",
          },
          { symbol_id: "SYM-b", target: "default", source_file: "./b.test.ts" },
        ],
        proof_contract: {
          version: "kibi.proof-contract.v1",
          integration: "self-proof",
          required_proofs: [{ symbol_id: "SYM-a", target: "default" }],
          success_policy: "all_required_first_attempt",
          witness: { path: "/abs/w.ts" },
        },
      },
    } as unknown as UpsertInput;
    const carried = new Set(["proof_bindings", "proof_contract"]);
    const entity = validateUpsertInput(structuredClone(stored), NOW, carried)
      .entity as Row;
    expect(entity.proof_bindings).toEqual(
      (stored.properties as Row).proof_bindings,
    );
    expect(entity.proof_contract).toEqual(
      (stored.properties as Row).proof_contract,
    );
    // The same properties sent by the call are judged.
    expect(outcome(stored)).toMatchObject({
      issues: [{ rule: "proof_path_outside_workspace" }],
    });
    const symbolStored = symbol("/abs/a.ts");
    expect(
      (
        validateUpsertInput(
          structuredClone(symbolStored),
          NOW,
          new Set(["sourceFile"]),
        ).entity as Row
      ).sourceFile,
    ).toBe("/abs/a.ts");
  });

  test("a symbol's sourceFile that is blank is left as written", () => {
    expect(sourceFileOf(symbol(" "))).toBe(" ");
  });

  test.each(["./.kb/x.md", ".kb//x.md", "./.kb", ".\\.kb\\x.md"])(
    "a symbol's sourceFile %j is the knowledge base, however it is spelled",
    (spelled) => {
      expect(outcome(symbol(spelled))).toMatchObject({
        issues: [{ rule: "symbol_source_in_kb", field: "sourceFile" }],
      });
    },
  );

  const test_ = (extra: Row): UpsertInput =>
    ({
      type: "test",
      id: "TEST-a",
      properties: { title: "a", status: "passing", ...extra },
    }) as UpsertInput;
  const contract = (witness: unknown) => ({
    version: "kibi.proof-contract.v1",
    integration: "seed-proof",
    required_proofs: [{ symbol_id: "SYM-a", target: "default" }],
    success_policy: "all_required_first_attempt",
    witness,
  });

  test("a proof witness and a binding's source file are recorded as the plain path, without editing the input", () => {
    const input = test_({
      proof_contract: contract({ path: "  .\\src\\a.ts  " }),
      proof_bindings: [
        { symbol_id: "SYM-a", target: "default", source_file: "./src/a.ts" },
        { symbol_id: "SYM-b", target: "default" },
        { symbol_id: "SYM-c", target: "default", source_file: "foo/C:/a.ts" },
        { symbol_id: "SYM-d", target: "default", source_file: "  " },
      ],
    });
    const before = structuredClone(input);
    const entity = validateUpsertInput(input, NOW).entity as Row;
    expect((entity.proof_contract as Row).witness).toStrictEqual({
      path: "src/a.ts",
    });
    expect(entity.proof_bindings).toStrictEqual([
      { symbol_id: "SYM-a", target: "default", source_file: "src/a.ts" },
      { symbol_id: "SYM-b", target: "default" },
      { symbol_id: "SYM-c", target: "default", source_file: "foo/C:/a.ts" },
      { symbol_id: "SYM-d", target: "default", source_file: "" },
    ]);
    expect(input).toStrictEqual(before);
  });

  test("a proof contract without a witness, and a test without bindings, are left alone", () => {
    const entity = validateUpsertInput(
      test_({ proof_contract: contract(undefined) }),
      NOW,
    ).entity as Row;
    expect(entity.proof_bindings).toBeUndefined();
    expect((entity.proof_contract as Row).witness).toBeUndefined();
  });

  test.each(["/tmp/a.ts", "C:\\a.ts", "../a.ts", "src/../../a.ts"])(
    "a proof witness %j outside the workspace is refused",
    (witness) => {
      expect(
        outcome(test_({ proof_contract: contract({ path: witness }) })),
      ).toMatchObject({
        code: "ENTITY_VALIDATION_FAILED",
        message: expect.stringContaining(
          `proof_contract.witness.path must be a workspace-relative path ('${witness}')`,
        ),
        issues: [
          {
            rule: "proof_path_outside_workspace",
            field: "proof_contract.witness.path",
          },
        ],
      });
    },
  );

  test("a binding's source file outside the workspace is refused, naming the binding", () => {
    const refused = outcome(
      test_({
        proof_bindings: [
          { symbol_id: "SYM-a", target: "default" },
          { symbol_id: "SYM-b", target: "default", source_file: "/etc/a.ts" },
        ],
      }),
    ) as { code: string; message: string; issues: unknown[] };
    expect(refused.code).toBe("ENTITY_VALIDATION_FAILED");
    expect(refused.message).toContain(
      "proof_bindings[1].source_file must be a workspace-relative path ('/etc/a.ts')",
    );
    expect(refused.issues).toStrictEqual([
      {
        rule: "proof_path_outside_workspace",
        field: "proof_bindings.source_file",
      },
    ]);
  });
});

describe("sent timestamps", () => {
  const sent = "2026-10-07T13:40:00+02:00";
  const fact = {
    type: "fact",
    id: "FACT-window",
    properties: {
      title: "Window",
      status: "active",
      fact_kind: "observation",
      valid_from: sent,
    },
  } as unknown as UpsertInput;

  test("are written in UTC unless the store carried them", () => {
    const from = (carried?: Set<string>) =>
      (
        validateUpsertInput(structuredClone(fact), NOW, carried)
          .entity as Record<string, unknown>
      ).valid_from;
    expect(from()).toBe("2026-10-07T11:40:00.000Z");
    expect(from(new Set(["valid_from"]))).toBe(sent);
  });
});

describe("a number the store cannot hold", () => {
  const fact = (field: string, type: string, value: number) =>
    ({
      type: "fact",
      id: "FACT-n",
      properties: {
        title: "n",
        status: "active",
        fact_kind: "property_value",
        subject_key: "a.b",
        property_key: "c",
        operator: "eq",
        value_type: type,
        [field]: value,
      },
    }) as unknown as UpsertInput;

  test.each([
    ["value_number", "number", Number.NaN, "a finite number"],
    ["value_number", "number", Number.POSITIVE_INFINITY, "a finite number"],
    ["value_number", "number", Number.NEGATIVE_INFINITY, "a finite number"],
    ["value_int", "int", Number.POSITIVE_INFINITY, "a finite number"],
    ["value_int", "int", 1e21, "a safe integer"],
    ["value_int", "int", -(2 ** 53), "a safe integer"],
  ])("%s (%s) %p is refused by field", (field, type, value, required) => {
    let refusal: unknown;
    try {
      validateUpsertInput(fact(field, type, value), NOW);
    } catch (error) {
      refusal = error;
    }
    expect(refusal).toBeInstanceOf(KbRejection);
    const rejection = refusal as KbRejection;
    expect(rejection.code).toBe("ENTITY_VALIDATION_FAILED");
    expect(rejection.message).toBe(
      `Entity validation failed: ${field} must be ${required}, not ${value}`,
    );
    expect(rejection.issues).toStrictEqual([
      { rule: "unstorable_number", field },
    ]);
  });

  test.each([
    ["value_number", "number", 1e21],
    ["value_number", "number", 2.5],
    ["value_int", "int", 2 ** 53 - 1],
    ["value_int", "int", -1],
  ])("%s (%s) %p is accepted", (field, type, value) => {
    const { entity } = validateUpsertInput(fact(field, type, value), NOW);
    expect((entity as Record<string, unknown>)[field]).toBe(value);
  });

  test("a refused long id keeps its words and drops a secret among them", () => {
    const token = `ghp_${"a1B2c3D4".repeat(5).slice(0, 36)}`;
    const id = `REQ-long,${token},${"e".repeat(200)}`;
    expect(
      outcome({ type: "req", id, properties: { title: "T" } } as UpsertInput),
    ).toMatchObject({
      message: `'id' must be at most 200 bytes, since it names the entity's file: ${JSON.stringify(
        `REQ-long,<redacted>,${"e".repeat(200)}`.slice(0, 40),
      )}...`,
    });
  });
});

describe("fact keys", () => {
  test("only a blank, control character, assignment or nothing is no key", () => {
    for (const key of ["", "a b", "a\nb", "a\u0001b", "a=b", "a\u00a0b"]) {
      expect(malformedKeyFields({ subject_key: key })).toEqual(["subject_key"]);
    }
    expect(
      malformedKeyFields({
        subject_key: "billing.invoice_retention",
        property_key: "Retention-Days:max/2",
      }),
    ).toEqual([]);
    expect(malformedKeyFields({ subject_key: 1, title: "a b" })).toEqual([]);
    // A value that is no text is the schema's to refuse.
    expect(malformedKeyFields({ subject_key: ["a b"] })).toEqual([]);
  });

  test("a refusal names each field and never the value", () => {
    let thrown: unknown;
    try {
      assertKeyShapes(
        { subject_key: "private words", property_key: "a=b" },
        null,
      );
    } catch (error) {
      thrown = error;
    }
    const refused = thrown as KbRejection;
    expect(refused).toBeInstanceOf(KbRejection);
    expect(refused.code).toBe("VALIDATION_FAILED");
    expect(refused.message).toStartWith(
      "'properties.subject_key' and 'properties.property_key' must be a key",
    );
    expect(refused.message).not.toContain("private");
    expect(refused.issues).toEqual([
      { rule: "key_format", field: "properties.subject_key" },
      { rule: "key_format", field: "properties.property_key" },
    ]);
  });

  test("a key sent as it is stored is not judged again", () => {
    const stored = { subject_key: "old words" };
    expect(() => assertKeyShapes({ ...stored }, stored)).not.toThrow();
    expect(() => assertKeyShapes({ subject_key: "new words" }, stored)).toThrow(
      KbRejection,
    );
    expect(() =>
      assertKeyShapes({ subject_key: "a.b" }, undefined),
    ).not.toThrow();
  });

  test("a link-only upsert sends no key to judge", () => {
    expect(malformedKeyFields()).toEqual([]);
  });
});
