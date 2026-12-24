import { describe, expect, test } from "bun:test";
import { KbRejection } from "../../../src/cli-errors.js";
import { prepareOperationInput } from "../../../src/cli-validate.js";
import { VALID_RELATIONSHIP_DIRECTIONS } from "../../../src/extractors/manifest.js";
import {
  type ImplementedByDeps,
  executeUpsertRequest,
} from "../../../src/operations/mutation/implemented-by.js";
import type {
  UpsertInput,
  UpsertPayload,
} from "../../../src/operations/mutation/types.js";
import {
  RELATIONSHIP_SHAPE_ISSUE,
  normalizeUpsertInput,
  unsourcedRelationships,
  upsertInputRecovery,
  withRetryRelationships,
} from "../../../src/operations/mutation/upsert-input.js";
import { RETRY_REASON } from "../../../src/public/operations/input-recovery.js";
import type { OperationContext } from "../../../src/public/operations/runtime-types.js";
import { validateUpsertSpec } from "../../../src/public/operations/specs/mutation.js";
import { upsertSpec } from "../../../src/public/operations/specs/upsert.js";
import type { OperationResult } from "../../../src/public/operations/types.js";

const symbol = (relationships: unknown, extra = {}) => ({
  type: "symbol",
  id: "SYM-a",
  properties: { title: "a", status: "active" },
  relationships,
  ...extra,
});

describe("normalizeUpsertInput", () => {
  test("reads {type, target} as {from, to, type} with the entity as the source", () => {
    const result = normalizeUpsertInput(
      symbol([{ type: "implements", target: "REQ-x" }]),
    );
    expect(result.input.relationships).toEqual([
      { from: "SYM-a", to: "REQ-x", type: "implements" },
    ]);
    expect(result.applied).toEqual([
      "relationships[0]: {type: implements, target: REQ-x} read as {from: SYM-a, to: REQ-x, type: implements}",
    ]);
  });

  test("keeps the other fields of the row and the rows already canonical", () => {
    const canonical = { from: "SYM-a", to: "TEST-t", type: "covered_by" };
    const result = normalizeUpsertInput(
      symbol([
        canonical,
        { type: "covered_by", target: "TEST-u", confidence: 0.5 },
      ]),
    );
    expect(result.input.relationships).toEqual([
      canonical,
      { from: "SYM-a", to: "TEST-u", type: "covered_by", confidence: 0.5 },
    ]);
    expect(result.applied).toHaveLength(1);
    expect(result.applied[0]).toStartWith("relationships[1]:");
  });

  test("reads relates_to from any entity type", () => {
    const result = normalizeUpsertInput(
      symbol([{ type: "relates_to", target: "ADR-x" }], { type: "adr" }),
    );
    expect(result.input.relationships).toEqual([
      { from: "SYM-a", to: "ADR-x", type: "relates_to" },
    ]);
  });

  test("leaves a row the entity cannot start as written", () => {
    const row = { type: "verified_by", target: "TEST-t" };
    const input = symbol([row]);
    const result = normalizeUpsertInput(input);
    expect(result.input).toEqual(input);
    expect(result.applied).toEqual([]);
  });

  test("leaves rows that are not {type, target} alone", () => {
    const rows = [
      { type: "implements", target: "" },
      { type: "implements" },
      { target: "REQ-x" },
      { type: 3, target: "REQ-x" },
      "implements",
      null,
    ];
    const result = normalizeUpsertInput(symbol(rows));
    expect(result.input.relationships).toEqual(rows);
    expect(result.applied).toEqual([]);
  });

  test("a from or to that says what {type, target} says is read once", () => {
    const row = { type: "implements", target: "REQ-x" };
    const read = { type: "implements", from: "SYM-a", to: "REQ-x" };
    const result = normalizeUpsertInput(
      symbol([
        { ...row, from: "SYM-a", note: "n" },
        { ...row, to: "REQ-x" },
        { ...row, from: "SYM-a", to: "REQ-x" },
      ]),
    );
    expect(result.input.relationships).toEqual([
      { ...read, note: "n" },
      read,
      read,
    ]);
    expect(result.applied).toEqual([
      "relationships[0].target read as relationships[0].to",
      "relationships[1]: {type: implements, target: REQ-x} read as {from: SYM-a, to: REQ-x, type: implements}",
      "relationships[1].target dropped: relationships[1].to says it",
      "relationships[2].target dropped: relationships[2].to says it",
    ]);
    expect(result.conflicts).toBeUndefined();
  });

  test("a to that says otherwise is refused, naming both forms; another from is kept", () => {
    const row = { type: "implements", target: "REQ-x" };
    const result = normalizeUpsertInput(
      symbol([
        { ...row, from: "SYM-b" },
        { ...row, to: "REQ-y" },
        { ...row, from: "REQ-x", to: "SYM-a" },
      ]),
    );
    expect(result.applied).toEqual([
      "relationships[0].target read as relationships[0].to",
    ]);
    // The write is refused for that source, as the canonical row would be.
    expect(result.input.relationships).toMatchObject([
      { from: "SYM-b", to: "REQ-x" },
      {},
      {},
    ]);
    expect(result.conflicts?.map((conflict) => conflict.path)).toEqual([
      ["relationships", "1", "to"],
      ["relationships", "2", "to"],
    ]);
    expect(result.conflicts?.[0]?.message).toBe(
      'relationships[1].to and relationships[1].target name the same field with different values: send relationships[1].to once. Given: relationships[1].to = "REQ-y"; relationships[1].target = "REQ-x".',
    );
    expect(result.input.relationships).toEqual([
      { type: "implements", from: "SYM-b", to: "REQ-x" },
      { type: "implements", from: "SYM-a", to: "REQ-y" },
      { type: "implements", from: "REQ-x", to: "SYM-a" },
    ]);
  });

  test("a row whose type the entity cannot start stays as written", () => {
    const row = {
      type: "verified_by",
      target: "TEST-t",
      from: "SYM-a",
      to: "TEST-t",
    };
    const result = normalizeUpsertInput(symbol([row]));
    expect(result.input.relationships).toEqual([row]);
    expect(result.applied).toEqual([]);
    expect(result.conflicts).toBeUndefined();
  });

  test("changes nothing without an entity or a relationship list", () => {
    for (const input of [
      symbol([{ type: "implements", target: "REQ-x" }], { id: "" }),
      symbol([{ type: "implements", target: "REQ-x" }], { type: undefined }),
      symbol("implements"),
      symbol(undefined),
    ]) {
      const result = normalizeUpsertInput(input);
      expect(result.input).toEqual(input);
      expect(result.applied).toEqual([]);
    }
  });
});

describe("an update that only adds a link", () => {
  const linkOnly = {
    type: "req",
    id: "REQ-a",
    relationships: [{ from: "REQ-a", to: "SCEN-a", type: "specified_by" }],
  };

  test("is sent with empty properties, which keep what is stored", () => {
    const result = normalizeUpsertInput(linkOnly);
    expect(result.input).toEqual({ ...linkOnly, properties: {} });
    expect(result.applied).toEqual([]);
    // Without relationships too, and a {type, target} row is read as well.
    expect(normalizeUpsertInput({ type: "req", id: "REQ-a" }).input).toEqual({
      type: "req",
      id: "REQ-a",
      properties: {},
    });
    expect(
      normalizeUpsertInput({
        ...linkOnly,
        relationships: [{ type: "specified_by", target: "SCEN-a" }],
      }).input,
    ).toEqual({ ...linkOnly, properties: {} });
    // Properties that are sent stay as sent, whatever they hold.
    expect(
      normalizeUpsertInput({ ...linkOnly, properties: "x" }).input.properties,
    ).toBe("x");
  });

  test("passes the schema of kb_upsert and kb_validate_upsert without a retry", () => {
    for (const spec of [upsertSpec, validateUpsertSpec])
      expect(
        prepareOperationInput(
          linkOnly,
          spec.businessInputSchema,
          spec.inputRecovery,
        ),
      ).toMatchObject({ valid: true });
  });
});

describe("unsourcedRelationships", () => {
  test("names each {type, target} row the entity cannot start, and why", () => {
    expect(
      unsourcedRelationships(
        symbol([
          { type: "verified_by", target: "TEST-t" },
          { from: "SYM-a", to: "REQ-x", type: "implements" },
          { type: "nonsense", target: "REQ-x" },
        ]),
      ),
    ).toEqual([
      "relationships[0] {type: verified_by, target: TEST-t} cannot start from a symbol: verified_by runs req/adr/scenario -> test",
      "relationships[2] {type: nonsense, target: REQ-x} cannot start from a symbol: nonsense is not a relationship type",
    ]);
  });

  test("names nothing without an entity or a relationship list", () => {
    expect(unsourcedRelationships(symbol(undefined))).toEqual([]);
    expect(
      unsourcedRelationships(
        symbol([{ type: "verified_by", target: "T" }], { id: undefined }),
      ),
    ).toEqual([]);
  });
});

describe("withRetryRelationships", () => {
  test("turns the target into the source when the type can only end at the entity", () => {
    const retry = withRetryRelationships(
      symbol([{ type: "verified_by", target: "REQ-x", note: "n" }], {
        type: "test",
        id: "TEST-t",
      }),
    );
    expect(retry.relationships).toEqual([
      { from: "REQ-x", to: "TEST-t", type: "verified_by", note: "n" },
    ]);
  });

  test("names the source as a placeholder when the entity is neither end", () => {
    const retry = withRetryRelationships(
      symbol([
        { type: "verified_by", target: "TEST-t" },
        { type: "nonsense", target: "REQ-x" },
        { from: "SYM-a", to: "REQ-x", type: "implements" },
      ]),
    );
    expect(retry.relationships).toEqual([
      {
        from: "<the source entity id, a req or adr or scenario>",
        to: "TEST-t",
        type: "verified_by",
      },
      { from: "<the source entity id>", to: "REQ-x", type: "nonsense" },
      { from: "SYM-a", to: "REQ-x", type: "implements" },
    ]);
  });

  test("changes nothing without an entity or a relationship list", () => {
    const input = symbol(undefined);
    expect(withRetryRelationships(input)).toEqual(input);
    const nameless = symbol([{ type: "verified_by", target: "T" }], {
      id: undefined,
    });
    expect(withRetryRelationships(nameless)).toEqual(nameless);
  });
});

describe("the relationship table", () => {
  test("agrees with the Prolog valid_relationship facts", async () => {
    const source = await Bun.file(
      new URL("../../../schema/relationships.pl", import.meta.url),
    ).text();
    const facts = [
      ...source.matchAll(/^valid_relationship\((\w+), (\w+), (\w+)\)\./gm),
    ]
      .filter((match) => match[1] !== "relates_to")
      .map((match) => `${match[1]} ${match[2]} ${match[3]}`)
      .sort();
    const table = VALID_RELATIONSHIP_DIRECTIONS.map(
      (rule) => `${rule.type} ${rule.from} ${rule.to}`,
    ).sort();
    expect(table).toEqual(facts);
  });
});

describe("the schema refusal's retry", () => {
  const prepare = (input: Record<string, unknown>) =>
    prepareOperationInput(
      input,
      upsertSpec.businessInputSchema,
      upsertSpec.inputRecovery,
    );

  test("accepts a {type, target} row the entity can start", () => {
    expect(
      prepare(symbol([{ type: "implements", target: "REQ-x" }])),
    ).toMatchObject({ valid: true });
  });

  test("offers {from, to, type} for a row it cannot start, the target as the source when the direction is clear", () => {
    const result = prepare(
      symbol([{ type: "verified_by", target: "REQ-x" }], {
        type: "test",
        id: "TEST-t",
      }),
    );
    expect(result).toMatchObject({
      valid: false,
      retryInput: {
        relationships: [{ from: "REQ-x", to: "TEST-t", type: "verified_by" }],
      },
    });
    const retry = (
      result as unknown as { retryInput: { relationships: object[] } }
    ).retryInput;
    expect(retry.relationships[0]).not.toHaveProperty("target");
  });

  test("names a placeholder for the source the entity cannot be", () => {
    expect(
      prepare(symbol([{ type: "verified_by", target: "TEST-t" }])),
    ).toMatchObject({
      valid: false,
      retryInput: {
        relationships: [
          {
            from: "<the source entity id, a req or adr or scenario>",
            to: "TEST-t",
            type: "verified_by",
          },
        ],
      },
    });
  });

  test("a row that gives another source passes the schema, to be refused for that source", () => {
    const row = { type: "implements", target: "REQ-x", from: "SYM-b" };
    expect(prepare(symbol([row]))).toMatchObject({ valid: true });
    expect(normalizeUpsertInput(symbol([row])).input.relationships).toEqual([
      { type: "implements", from: "SYM-b", to: "REQ-x" },
    ]);
  });

  test("leaves the retry as it is without an entity", () => {
    const refine = upsertInputRecovery.refineRetry;
    const retry = { relationships: [{ type: "implements", target: "R" }] };
    expect(refine?.(retry)).toEqual(retry);
    expect(refine?.({ type: "symbol", id: "S", relationships: "x" })).toEqual({
      type: "symbol",
      id: "S",
      relationships: "x",
    });
  });
});

const CONTEXT: OperationContext = {
  workspaceRoot: "/kibi-upsert-input-root-none",
  signal: new AbortController().signal,
  clock: () => new Date(0),
} as unknown as OperationContext;

function deps(): ImplementedByDeps & { executed: UpsertInput[] } {
  const executed: UpsertInput[] = [];
  return {
    executed,
    execute: async (input: UpsertInput) => {
      executed.push(input);
      return {
        content: [{ type: "text", text: "written" }],
        structuredContent: {
          created: 1,
          updated: 0,
          relationships_created: 1,
          warnings: [],
        },
      } as unknown as OperationResult<UpsertPayload>;
    },
    captureReads: () => undefined,
  } as unknown as ImplementedByDeps & { executed: UpsertInput[] };
}

async function rejectionOf(attempt: Promise<unknown>): Promise<KbRejection> {
  try {
    await attempt;
  } catch (error) {
    if (error instanceof KbRejection) return error;
    throw error;
  }
  throw new Error("expected a refusal");
}

describe("executeUpsertRequest with a {type, target} relationship", () => {
  test("writes the canonical row and reports the rewrite in the result", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      symbol([
        { type: "implements", target: "REQ-x" },
      ]) as unknown as UpsertInput,
      CONTEXT,
      using,
    );
    expect(using.executed[0]?.relationships).toEqual([
      { from: "SYM-a", to: "REQ-x", type: "implements" },
    ]);
    const line =
      "relationships[0]: {type: implements, target: REQ-x} read as {from: SYM-a, to: REQ-x, type: implements}";
    expect(result.structuredContent).toMatchObject({
      created: 1,
      aliasesApplied: [line],
    });
    expect(result.content.map((part) => part.text)).toEqual([
      "written",
      `Read as the canonical input: ${line}.`,
    ]);
  });

  test("a canonical call reports nothing and is sent as it was", async () => {
    const using = deps();
    const input = symbol([
      { from: "SYM-a", to: "REQ-x", type: "implements" },
    ]) as unknown as UpsertInput;
    const result = await executeUpsertRequest(input, CONTEXT, using);
    expect(using.executed).toEqual([input]);
    expect(result.structuredContent).not.toHaveProperty("aliasesApplied");
    expect(result.content).toHaveLength(1);
  });

  test("refuses a row the entity cannot start, with the {from, to, type} retry", async () => {
    const using = deps();
    const error = await rejectionOf(
      executeUpsertRequest(
        symbol([{ type: "verified_by", target: "REQ-x" }], {
          type: "test",
          id: "TEST-t",
        }) as unknown as UpsertInput,
        CONTEXT,
        using,
      ),
    );
    expect(using.executed).toEqual([]);
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.issues).toEqual([RELATIONSHIP_SHAPE_ISSUE]);
    expect(error.message).toContain(
      "relationships[0] {type: verified_by, target: REQ-x} cannot start from a test: verified_by runs req/adr/scenario -> test",
    );
    expect(error.retry).toMatchObject({
      operation: "kb_upsert",
      reason: RETRY_REASON,
      input: {
        id: "TEST-t",
        relationships: [{ from: "REQ-x", to: "TEST-t", type: "verified_by" }],
      },
    });
  });

  test("the dry run refuses the same way and lists the retry as its next action", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      symbol([{ type: "verified_by", target: "TEST-t" }], {
        dryRun: true,
      }) as unknown as UpsertInput,
      CONTEXT,
      using,
    );
    expect(using.executed).toEqual([]);
    expect(result.structuredContent).toMatchObject({
      valid: false,
      dryRun: true,
      errorCode: "VALIDATION_FAILED",
      rejection: { issues: [RELATIONSHIP_SHAPE_ISSUE] },
      nextActions: [
        {
          operation: "kb_upsert",
          reason: RETRY_REASON,
          required: true,
          input: {
            relationships: [
              {
                from: "<the source entity id, a req or adr or scenario>",
                to: "TEST-t",
                type: "verified_by",
              },
            ],
          },
        },
      ],
    });
  });

  test("a dry run of a row the entity can start reports the rewrite", async () => {
    const result = await executeUpsertRequest(
      symbol([{ type: "implements", target: "REQ-x" }], {
        dryRun: true,
      }) as unknown as UpsertInput,
      CONTEXT,
      deps(),
    );
    expect(result.structuredContent).toHaveProperty("aliasesApplied");
  });
});

describe("executeUpsertRequest with a reason inside properties", () => {
  const misplaced = (extra = {}) =>
    ({
      type: "req",
      id: "REQ-a",
      properties: { title: "A", why: "Because the audit asked.", tag: "x" },
      document: { body: "A must hold.\n" },
      ...extra,
    }) as unknown as UpsertInput;

  test("refuses the input as sent, with that input corrected as the retry", async () => {
    const using = deps();
    const error = await rejectionOf(
      executeUpsertRequest(misplaced(), CONTEXT, using),
    );
    expect(using.executed).toEqual([]);
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.issues).toEqual([
      { rule: "reason_field_misplaced", field: "properties.why" },
    ]);
    const corrected = {
      type: "req",
      id: "REQ-a",
      properties: { title: "A", tag: "x" },
      document: { body: "A must hold.\n" },
      why: "Because the audit asked.",
    };
    // Nothing the write would add (rationale, sections of the body) is in it.
    expect(error.message).toContain(
      `Corrected input: ${JSON.stringify(corrected)}`,
    );
    expect(error.retry).toMatchObject({
      operation: "kb_upsert",
      reason: RETRY_REASON,
      input: corrected,
    });
  });

  test("the dry run refuses the same way and lists the retry as its next action", async () => {
    const using = deps();
    const result = await executeUpsertRequest(
      misplaced({ dryRun: true }),
      CONTEXT,
      using,
    );
    expect(using.executed).toEqual([]);
    expect(result.structuredContent).toMatchObject({
      valid: false,
      errorCode: "VALIDATION_FAILED",
      nextActions: [
        {
          operation: "kb_upsert",
          required: true,
          input: { why: "Because the audit asked.", dryRun: true },
        },
      ],
    });
  });
});
