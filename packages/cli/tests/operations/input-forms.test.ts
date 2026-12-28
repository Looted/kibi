import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { loadOperationSpec } from "../../src/cli-operation-loader.js";
import { prepareOperationInput } from "../../src/cli-validate.js";
import { normalizeDeleteInput } from "../../src/operations/mutation/delete-input.js";
import { withDryRunRetry } from "../../src/operations/mutation/implemented-by.js";
import { RECORD_DEPS } from "../../src/operations/mutation/record-execute.js";
import { normalizeRecordInput } from "../../src/operations/mutation/record-input.js";
import {
  FACT_FIELD_SPELLINGS,
  normalizeUpsertInput,
  unsourcedRelationships,
  upsertInputRecovery,
  withRetryRelationships,
} from "../../src/operations/mutation/upsert-input.js";
import { FIRM_REF_ISSUE } from "../../src/operations/mutation/upsert.js";
import { validateUpsertInput } from "../../src/operations/mutation/validation.js";
import { normalizeSupersedeInput } from "../../src/operations/supersede/input.js";
import { OPERATION_DATA_SCHEMAS } from "../../src/public/operations/contracts.js";
import * as discovery from "../../src/public/operations/discovery-entities.js";
import {
  differingForms,
  leftOutLine,
  leftOutOfRetry,
  pathName,
  setConflictPlaceholders,
  settledInput,
  shownValue,
  textsOf,
  withReadings,
} from "../../src/public/operations/input-forms.js";
import {
  LOSSY_RETRY_REASON,
  RETRY_MAX_CHARS,
  RETRY_REASON,
  retryAction,
} from "../../src/public/operations/input-recovery.js";
import { normalizeReviewInput } from "../../src/public/operations/review-input.js";
import { ENTITY_PROPERTIES_SCHEMA } from "../../src/public/operations/specs/mutation-schemas.js";
import { ENTITY_TYPES } from "../../src/public/operations/specs/mutation-schemas.js";
import { upsertSpec } from "../../src/public/operations/specs/upsert.js";
import type { OperationName } from "../../src/public/operations/types.js";

type Json = Record<string, unknown>;

const req = { type: "req", id: "REQ-a" };

/** The canonical input and the applied lines of an accepted rewrite. */
function reads(input: Json) {
  const result = normalizeUpsertInput(input);
  expect(result.conflicts).toBeUndefined();
  return result;
}

function conflictsOf(input: Json): string[] {
  return (normalizeUpsertInput(input).conflicts ?? []).map(
    (conflict) => conflict.message,
  );
}

describe("kb_upsert fields in other places", () => {
  test("origin moves into properties for every entity type", () => {
    const origin = { kind: "agent" };
    for (const type of ["req", "adr", "fact", "test"]) {
      const result = reads({ type, id: "X", origin });
      expect(result.input).toEqual({ type, id: "X", properties: { origin } });
      expect(result.applied).toEqual(["origin read as properties.origin"]);
    }
  });

  test("requirement lists move into properties, where each type is judged", () => {
    const fields = {
      semantic_inventory: [{ claim_key: "CLAIM-0000000000000000" }],
      pair_reviews: [{ with: "REQ-b", verdict: "conflict" }],
      rests_on: ["one warehouse"],
    };
    for (const entity of [req, { type: "adr", id: "ADR-a" }])
      expect(reads({ ...entity, ...fields }).input).toEqual({
        ...entity,
        properties: fields,
      });
  });

  test("restsOn is rests_on, beside or inside properties", () => {
    for (const input of [
      { ...req, restsOn: ["a"] },
      { ...req, properties: { restsOn: ["a"] } },
    ])
      expect(reads(input).input).toEqual({
        ...req,
        properties: { rests_on: ["a"] },
      });
  });

  test("copies of one value are read once, whatever the order of their keys", () => {
    const origin = { kind: "human", ref: "r" };
    const reordered = { ref: "r", kind: "human" };
    const result = reads({ ...req, origin: reordered, properties: { origin } });
    expect(result.input).toEqual({ ...req, properties: { origin } });
    expect(result.applied).toEqual([
      "origin dropped: properties.origin says it",
    ]);
    const aliases = reads({
      ...req,
      restsOn: ["a"],
      properties: { restsOn: ["a"] },
    });
    expect(aliases.input).toEqual({ ...req, properties: { rests_on: ["a"] } });
    expect(aliases.applied).toEqual([
      "restsOn read as properties.rests_on",
      "properties.restsOn dropped: restsOn says it",
    ]);
    const prose = reads({
      type: "adr",
      id: "ADR-a",
      document: { body: "Why." },
      properties: { body: "Why.", document: "Why." },
    });
    expect(prose.applied).toEqual([
      "properties.body dropped: document.body says it",
      "properties.document dropped: document.body says it",
    ]);
    expect(prose.input).toMatchObject({ document: { body: "Why." } });
  });

  test("forms with different values are refused, naming each", () => {
    expect(
      conflictsOf({
        ...req,
        origin: { kind: "human" },
        properties: { origin: { kind: "agent" } },
      }),
    ).toEqual([
      'properties.origin and origin name the same field with different values: send properties.origin once. Given: properties.origin = {"kind":"agent"}; origin = {"kind":"human"}.',
    ]);
    // Two copies that agree do not outvote a third that differs; order counts
    // in a list.
    for (const input of [
      { ...req, restsOn: ["a"], rests_on: ["a"], properties: { rests_on: [] } },
      { ...req, restsOn: ["a", "b"], rests_on: ["b", "a"] },
      {
        type: "adr",
        id: "ADR-a",
        document: { body: "Why.", path: "a.md" },
        properties: { body: "Not why." },
      },
    ])
      expect(conflictsOf(input)).toHaveLength(1);
  });

  test("a type that is no entity type, or properties that are no object, are left as sent", () => {
    for (const input of [
      { type: "nothing", id: "X", origin: {} },
      { type: "req", id: "REQ-a", properties: "x", origin: {} },
      { id: "X", origin: {} },
    ])
      expect(reads(input).input).toMatchObject(input);
    expect(reads({ type: "nothing", origin: {} }).applied).toEqual([]);
  });

  test("prose in properties is the document body", () => {
    const adr = { type: "adr", id: "ADR-a" };
    for (const [properties, from] of [
      [{ body: "Why." }, "properties.body"],
      [{ document: "Why." }, "properties.document"],
      [{ document: { body: "Why." } }, "properties.document"],
    ] as const) {
      const result = reads({ ...adr, properties });
      expect(result.input).toEqual({
        ...adr,
        properties: {},
        document: { body: "Why." },
      });
      expect(result.applied).toEqual([`${from} read as document.body`]);
    }
    // A document that says more than its body is not guessed at.
    const other = { ...adr, properties: { document: { path: "a.md" } } };
    expect(reads(other).input).toEqual(other);
    for (const input of [
      { ...adr, document: { body: "A." }, properties: { body: "B." } },
      { ...adr, properties: { body: "A.", document: "B." } },
    ])
      expect(conflictsOf(input)).toHaveLength(1);
  });

  test("camelCase of a fact field is that field, from the entity schema", () => {
    for (const spelling of [
      "factKind",
      "subjectKey",
      "propertyKey",
      "valueType",
      "predicateName",
      "closedWorld",
    ])
      expect(FACT_FIELD_SPELLINGS.has(spelling)).toBe(true);
    // Fields another type alone holds are not fact fields.
    for (const spelling of ["semanticInventory", "restsOn", "approvalRef"])
      expect(FACT_FIELD_SPELLINGS.has(spelling)).toBe(false);
    const fact = { type: "fact", id: "FACT-a" };
    expect(reads({ ...fact, properties: { valueInt: 2 } }).input).toEqual({
      ...fact,
      properties: { value_int: 2 },
    });
    // Exact camelCase only, and facts only.
    for (const input of [
      { ...fact, properties: { ValueInt: 2, value_Int: 2 } },
      { ...req, properties: { valueInt: 2 } },
    ])
      expect(reads(input).applied).toEqual([]);
    expect(
      conflictsOf({ ...fact, properties: { valueInt: 2, value_int: 3 } }),
    ).toHaveLength(1);
  });

  test("pair_reviews entries take partner, requirementId and separatedBy", () => {
    const properties = {
      pair_reviews: [
        { partner: "REQ-b", separatedBy: "night" },
        { requirementId: "REQ-c" },
        "text",
      ],
    };
    expect(reads({ ...req, properties }).input).toEqual({
      ...req,
      properties: {
        pair_reviews: [
          { with: "REQ-b", separated_by: "night" },
          { with: "REQ-c" },
          "text",
        ],
      },
    });
    for (const entry of [
      { with: "REQ-b", partner: "REQ-c" },
      { partner: "REQ-b", requirementId: "REQ-c" },
      { separated_by: "a", separatedBy: "b" },
    ])
      expect(
        conflictsOf({ ...req, properties: { pair_reviews: [entry] } }),
      ).toHaveLength(1);
    // Names that say something else are left for the refusal.
    const left = {
      ...req,
      properties: { pair_reviews: [{ relation: "x", approval_ref: "y" }] },
    };
    expect(reads(left).input).toEqual(left);
    expect(
      reads({ ...req, properties: { pair_reviews: "x" } }).applied,
    ).toEqual([]);
  });

  test("the caller's input is not changed", () => {
    const input = { ...req, origin: { kind: "agent" } };
    reads(input);
    expect(input).toEqual({ ...req, origin: { kind: "agent" } });
  });
});

describe("the other operations' forms", () => {
  test("kb_delete: an empty list beside a filled one is absent", () => {
    const edge = { type: "relates_to", from: "A", to: "B" };
    expect(
      normalizeDeleteInput({ ids: [], relationships: [edge] }),
    ).toMatchObject({
      input: { relationships: [edge] },
      applied: ["empty ids read as absent"],
    });
    expect(
      normalizeDeleteInput({ ids: ["A"], relationships: [] }).input,
    ).toEqual({ ids: ["A"] });
    for (const input of [
      { ids: [], relationships: [] },
      { ids: [] },
      { id: "A" },
    ])
      expect(normalizeDeleteInput(input).input).toEqual(input);
  });

  test("kb_supersede: restsOn is rests_on", () => {
    expect(normalizeSupersedeInput({ restsOn: ["a"] }).input).toEqual({
      rests_on: ["a"],
    });
    expect(
      normalizeSupersedeInput({ restsOn: ["a"], rests_on: [] }).conflicts,
    ).toHaveLength(1);
    const kept = { implementedBy: [] };
    expect(normalizeSupersedeInput(kept).input).toEqual(kept);
  });

  test("kb_review_firm_edit: one flat review is a list of one", () => {
    const review = {
      requirementId: "REQ-a",
      sourceFile: "a.ts",
      symbol: "f",
      verdict: "keeps",
      note: "n",
      statementVersion: "v",
    };
    expect(normalizeReviewInput({ ...review, dryRun: true }).input).toEqual({
      reviews: [review],
      dryRun: true,
    });
    const assumption = {
      requirementId: "REQ-a",
      sourceFile: "a.ts",
      symbol: "f",
      verdict: "assumption",
      note: "Keep attachments.",
      conflictQuestion: "Keep attachments?",
      statementVersion: "v",
      side: "keep_code",
      rollback: ["abc1234"],
    };
    expect(
      normalizeReviewInput({ ...assumption, dryRun: true }).input,
    ).toEqual({
      reviews: [assumption],
      dryRun: true,
    });
    expect(
      normalizeReviewInput({ reviews: [review], verdict: "breaks" })
        .conflicts?.[0]?.message,
    ).toContain("reviews[0].verdict and verdict name the same field");
    const copy = normalizeReviewInput({ reviews: [review], ...review });
    expect(copy.conflicts).toBeUndefined();
    expect(copy.input).toEqual({ reviews: [review] });
    expect(copy.applied).toEqual(
      Object.keys(review).map(
        (name) => `${name} dropped: reviews[0].${name} says it`,
      ),
    );
    for (const input of [{ reviews: [review] }, { note: "n" }, {}])
      expect(normalizeReviewInput(input).input).toEqual(input);
  });

  test("an operation never picks a form that validation was skipped for", () => {
    expect(() =>
      settledInput(normalizeSupersedeInput({ restsOn: ["a"], rests_on: [] })),
    ).toThrow("rests_on and restsOn name the same field");
    expect(settledInput(normalizeSupersedeInput({ restsOn: [] }))).toEqual({
      rests_on: [],
    });
  });

  test("a result lists what was read in another form, in its text too", () => {
    const result = { content: [], structuredContent: { a: 1 } };
    expect(withReadings(result, [])).toBe(result);
    expect(withReadings(result, ["x read as y"])).toEqual({
      content: [
        { type: "text", text: "Read as the canonical input: x read as y." },
      ],
      structuredContent: { a: 1, aliasesApplied: ["x read as y"] },
    } as never);
    for (const name of [
      "kb_delete",
      "kb_supersede",
      "kb_review_firm_edit",
      "kb_validate_upsert",
    ] as const)
      expect(JSON.stringify(OPERATION_DATA_SCHEMAS[name])).toContain(
        "aliasesApplied",
      );
  });

  test("kb_record keeps the values it leaves out for the refusal", () => {
    expect(
      normalizeRecordInput({ type: "req", saidBy: "agent" }).discarded,
    ).toEqual({ type: "req" });
    expect(
      normalizeRecordInput({ saidBy: "agent", firmness: "default" }).discarded,
    ).toEqual({ firmness: "default" });
    expect(normalizeRecordInput({ saidBy: "agent" }).discarded).toBeUndefined();
  });
});

function prepare(name: OperationName, input: Json) {
  return loadOperationSpec(name).then((spec) => ({
    spec,
    result: prepareOperationInput(
      input,
      spec.businessInputSchema,
      spec.inputRecovery,
    ),
  }));
}

/** Every value of `input`, as text. */
function valuesOf(input: unknown, into: string[] = []): string[] {
  if (input !== null && typeof input === "object") {
    for (const entry of Object.values(input)) valuesOf(entry, into);
  } else into.push(String(input));
  return into;
}

// Each operation with a recovery contract, given input it refuses that
// carries values its schema does not take.
const REFUSED: Readonly<Record<string, readonly Json[]>> = {
  kb_upsert: [
    {
      type: "req",
      origin: { kind: "human", ref: "their-words" },
      extraTop: "extra-top",
      properties: { status: "open" },
    },
    { type: "nothing-at-all", origin: { ref: "kept-words" } },
    {
      type: "adr",
      id: 7,
      rests_on: ["an-assumption"],
      approval_ref: "their-approval",
      surplus: "kept-surplus",
    },
    {
      type: "req",
      origin: { ref: "first-words" },
      properties: { origin: { ref: "second-words" } },
    },
  ],
  kb_validate_upsert: [{ type: "req", surplus: "surplus-value" }],
  kb_record: [
    {
      statement: "S.",
      type: "req",
      title: "a-title",
      tags: ["a-tag"],
      surplus: "surplus-value",
      code: [{ file: "a.ts", symbol: "f", line: 3141 }],
    },
    {
      statement: "S.",
      saidBy: "somebody-else",
      why: "",
      code: "a.ts#f",
      origin: { kind: "robot" },
    },
  ],
  kb_review_firm_edit: [
    {
      reviews: [
        {
          requirementId: "bad-id",
          symbol: "f",
          verdict: "approved-it",
          approved_by: "a-person",
        },
      ],
    },
    {
      requirementId: "REQ-a",
      symbol: "f",
      verdict: "keeps",
      approval_ref: "their-approval",
    },
  ],
  kb_delete: [{ type: "req", id: "REQ-a" }],
  kb_supersede: [{ from: "REQ-a", implementedBy: ["some-code"] }],
  kb_apply_plan: [{ plan: "a-plan-string" }],
};

describe("no value is lost in a retry", () => {
  test("every operation with a recovery contract is in the table", async () => {
    const names: string[] = [];
    for (const name of Object.keys(OPERATION_DATA_SCHEMAS) as OperationName[]) {
      const spec = await loadOperationSpec(name).catch(() => undefined);
      if (spec?.inputRecovery !== undefined) names.push(name);
    }
    expect(names.sort()).toEqual(Object.keys(REFUSED).sort());
  });

  for (const [name, inputs] of Object.entries(REFUSED)) {
    test(`${name}: each value is in the retry or named in the refusal`, async () => {
      for (const input of inputs) {
        const { spec, result } = await prepare(name as OperationName, input);
        if (result.valid) throw new Error(`${name} accepted the input`);
        // A refusal without a retry leaves nothing out of one.
        if (spec.inputRecovery?.noRetry === true) {
          expect(result.retryInput).toBeUndefined();
          continue;
        }
        const retry = result.retryInput as Json;
        expect(retry).toBeDefined();
        expect(retryAction(name, retry, "r")).toBeDefined();
        const said = `${JSON.stringify(retry)} ${result.errors.join(" ")}`;
        for (const value of valuesOf(input)) expect(said).toContain(value);
      }
    });
  }
});

type Node = {
  type?: string;
  enum?: unknown[];
  properties?: Record<string, Node>;
  items?: Node;
};

/** The shapes an input schema takes that go by more than one of Kibi's names. */
function shapesOf(node: Node | undefined, at = ""): string[] {
  const fields = Object.keys(node?.properties ?? {});
  const has = (...names: string[]) => names.every((n) => fields.includes(n));
  const found = [
    ...(has("symbol", "file") || has("symbol", "sourceFile")
      ? [`${at}: code location`]
      : []),
    ...(has("type", "from", "to") ? [`${at}: relationship row`] : []),
    ...(has("type", "id", "properties") ? [`${at}: entity`] : []),
    ...fields
      .filter((n) => ["restsOn", "rests_on", "plannedFacts"].includes(n))
      .map((n) => `${at}: ${n}`),
  ];
  for (const [name, child] of Object.entries(node?.properties ?? {}))
    found.push(...shapesOf(child, at === "" ? name : `${at}.${name}`));
  if (node?.items !== undefined) found.push(...shapesOf(node.items, `${at}[]`));
  return found;
}

const fact = { type: "fact", id: "FACT-a" };
const typed = { type: "constrains", from: "REQ-a", target: "FACT-a" };
const row = { type: "constrains", from: "REQ-a", to: "FACT-a" };
const bare = { type: "constrains", target: "FACT-a" };

/**
 * Every shape a writing operation takes, with how an input using another name
 * is read; a string says why that shape has no other name to read.
 */
const READINGS: Record<string, Record<string, [Json, Json] | string> | string> =
  {
    kb_upsert: {
      ": entity": [
        { ...req, title: "t" },
        { ...req, properties: { title: "t" } },
      ],
      ": plannedFacts": [
        { ...req, plannedFacts: [{ ...fact, factKind: "subject" }] },
        {
          ...req,
          properties: {},
          plannedFacts: [{ ...fact, properties: { fact_kind: "subject" } }],
        },
      ],
      "plannedFacts[]: entity": [
        {
          ...req,
          plannedFacts: [{ ...fact, properties: { subjectKey: "a.b" } }],
        },
        {
          ...req,
          properties: {},
          plannedFacts: [{ ...fact, properties: { subject_key: "a.b" } }],
        },
      ],
      "plannedFacts[].relationships[]: relationship row": [
        {
          ...req,
          plannedFacts: [
            {
              ...fact,
              relationships: [{ type: "relates_to", target: "REQ-a" }],
            },
          ],
        },
        {
          ...req,
          properties: {},
          plannedFacts: [
            {
              ...fact,
              relationships: [
                { type: "relates_to", from: "FACT-a", to: "REQ-a" },
              ],
            },
          ],
        },
      ],
      "relationships[]: relationship row": [
        { ...req, relationships: [bare] },
        { ...req, properties: {}, relationships: [row] },
      ],
      "properties: rests_on": [
        { ...req, properties: { restsOn: ["a"] } },
        { ...req, properties: { rests_on: ["a"] } },
      ],
      "removeRelationships[]: relationship row": [
        { ...req, removeRelationships: [bare] },
        { ...req, properties: {}, removeRelationships: [row] },
      ],
      "implementedBy[]: code location": [
        { ...req, implementedBy: [{ file: "a.ts", symbol: "f" }] },
        {
          ...req,
          properties: {},
          implementedBy: [{ sourceFile: "a.ts", symbol: "f" }],
        },
      ],
    },
    kb_record: {
      "code[]: code location": [
        { code: [{ sourceFile: "a.ts", symbol: "f" }] },
        { code: [{ file: "a.ts", symbol: "f" }] },
      ],
      ": restsOn": [{ rests_on: ["a"] }, { restsOn: ["a"] }],
    },
    kb_supersede: {
      ": rests_on": [{ restsOn: ["a"] }, { rests_on: ["a"] }],
      ": plannedFacts": [
        { plannedFacts: [{ ...fact, factKind: "subject" }] },
        { plannedFacts: [{ ...fact, properties: { fact_kind: "subject" } }] },
      ],
      "plannedFacts[]: entity": [
        { plannedFacts: [{ ...fact, title: "t" }] },
        { plannedFacts: [{ ...fact, properties: { title: "t" } }] },
      ],
      "plannedFacts[].relationships[]: relationship row": [
        {
          plannedFacts: [
            {
              ...fact,
              relationships: [{ type: "relates_to", target: "REQ-a" }],
            },
          ],
        },
        {
          plannedFacts: [
            {
              ...fact,
              relationships: [
                { type: "relates_to", from: "FACT-a", to: "REQ-a" },
              ],
            },
          ],
        },
      ],
      "keep[]: relationship row": [{ keep: [typed] }, { keep: [row] }],
    },
    kb_delete: {
      "relationships[]: relationship row": [
        { relationships: [typed] },
        { relationships: [row] },
      ],
    },
    kb_review_firm_edit: {
      "reviews[]: code location": [
        { reviews: [{ file: "a.ts", symbol: "f" }] },
        { reviews: [{ sourceFile: "a.ts", symbol: "f" }] },
      ],
    },
    kb_apply_plan: "applies a hash-bound plan exactly as approved",
    kb_ingest_proof: "takes a runner's artifact exactly as produced",
    kb_author_impact_review: "no other Kibi call takes these decisions",
  };

/** Each writing operation, and the dry run that previews one. */
async function writers(): Promise<[OperationName, Node][]> {
  const found: [OperationName, Node][] = [];
  for (const name of Object.keys(OPERATION_DATA_SCHEMAS) as OperationName[]) {
    const spec = await loadOperationSpec(name).catch(() => undefined);
    if (spec === undefined || name === "kb_validate_upsert") continue;
    if (spec.effects.some((e) => e === "kb-write" || e === "workspace-write"))
      found.push([name, spec.businessInputSchema as Node]);
  }
  return found;
}

describe("a planned fact's row the fact cannot start", () => {
  const input = {
    type: "req",
    id: "REQ-a",
    plannedFacts: [
      {
        type: "fact",
        id: "FACT-a",
        relationships: [{ type: "verified_by", target: "TEST-a" }],
      },
    ],
  };
  const retried = {
    type: "verified_by",
    from: "<the source entity id, a req or adr or scenario>",
    to: "TEST-a",
  };

  test("its target, moved in the retry, is not said to be left out", () => {
    const refused = prepareOperationInput(
      input,
      upsertSpec.businessInputSchema,
      upsertSpec.inputRecovery,
    );
    expect(refused.valid).toBe(false);
    if (refused.valid) return;
    expect(refused.errors.join("\n")).not.toContain(
      "relationships[0].target =",
    );
  });

  test("is named, and retried as {from, to, type}", () => {
    const { input: read } = normalizeUpsertInput(input);
    expect(unsourcedRelationships(read)[0]).toStartWith(
      "plannedFacts[0].relationships[0] {type: verified_by, target: TEST-a}",
    );
    for (const retry of [
      withRetryRelationships(read),
      upsertInputRecovery.refineRetry?.(read) ?? {},
    ])
      expect(retry.plannedFacts).toEqual([
        {
          ...input.plannedFacts[0],
          properties: undefined,
          relationships: [retried],
        },
      ]);
  });
});

describe("a row of a delete or a keep list", () => {
  const rows = [
    [normalizeDeleteInput, "relationships"],
    [normalizeSupersedeInput, "keep"],
  ] as const;

  test("that names no source is left as written: none is inferred", () => {
    for (const [normalize, key] of rows) {
      const read = normalize({ [key]: [bare, null] });
      expect(read.input[key]).toEqual([bare, null]);
      expect(read.applied).toEqual([]);
    }
  });

  test("with a to and a target that differ is refused, naming both", () => {
    for (const [normalize, key] of rows) {
      const read = normalize({ [key]: [{ ...row, target: "FACT-b" }] });
      expect(read.conflicts?.[0]?.message).toContain("FACT-b");
      expect(read.conflicts?.[0]?.message).toContain("FACT-a");
    }
  });
});

describe("every field and operation has a reading", () => {
  const sample: Record<string, unknown> = { boolean: true, array: ["x"] };

  test("each entity field is read from beside properties", () => {
    for (const [field, schema] of Object.entries(
      ENTITY_PROPERTIES_SCHEMA.properties as unknown as Record<string, Node>,
    )) {
      const value = sample[schema.type ?? ""] ?? "x";
      const entity = { type: "req", id: "REQ-a", [field]: value };
      const read = normalizeUpsertInput(entity).input;
      expect(read).toEqual({ ...req, properties: { [field]: value } });
      const planned = normalizeUpsertInput({
        ...req,
        plannedFacts: [{ ...fact, [field]: value }],
      }).input.plannedFacts;
      expect(planned).toEqual([{ ...fact, properties: { [field]: value } }]);
    }
  });

  test("each shape of each writing operation is read or says why not", async () => {
    const operations = await writers();
    expect(operations.map(([name]) => String(name)).sort()).toEqual(
      Object.keys(READINGS).sort(),
    );
    for (const [name, schema] of operations) {
      const readings = READINGS[name] as Exclude<
        (typeof READINGS)[string],
        void
      >;
      if (typeof readings === "string") continue;
      expect([name, shapesOf(schema).sort()]).toEqual([
        name,
        Object.keys(readings).sort(),
      ]);
      const spec = await loadOperationSpec(name);
      for (const reading of Object.values(readings)) {
        if (typeof reading === "string") continue;
        const [given, canonical] = reading;
        const read = spec.inputRecovery?.normalize?.({ ...given });
        expect(read?.input).toEqual(canonical);
        expect(read?.conflicts).toBeUndefined();
      }
    }
  });
});

const upsert = {
  type: "req",
  id: "REQ-b",
  properties: { title: "B", status: "open" },
};

/** Refused inputs that offer a retry, by operation. */
const RETRIED: Partial<Record<OperationName, Json[]>> = {
  kb_upsert: [
    { id: "REQ-b" },
    { ...upsert, surplus: 1 },
    {
      ...upsert,
      properties: { title: "B", status: "open", body: "two" },
      document: { body: "one" },
    },
    { ...upsert, title: "other" },
    { ...upsert, tags: ["a"], properties: { tags: ["b"] } },
    {
      ...upsert,
      origin: { kind: "human" },
      properties: { origin: { kind: "agent" } },
    },
    {
      ...upsert,
      relationships: [
        { type: "relates_to", from: "REQ-a", to: "REQ-b", target: "REQ-c" },
      ],
    },
    { ...upsert, relationships: [{ type: "covered_by", target: "TEST-a" }] },
    { ...upsert, relationships: [{ type: "implements", target: "REQ-a" }] },
    { ...upsert, implementedBy: [{ symbol: "f" }] },
    {
      ...upsert,
      implementedBy: [{ symbol: "f", file: "a.ts", sourceFile: "b.ts" }],
    },
  ],
  kb_validate_upsert: [{ type: "req" }],
  kb_record: [
    {},
    { statement: "S.", saidBy: "nobody", why: "", code: "a.ts#f" },
    {
      statement: "S.",
      saidBy: "agent",
      why: "w",
      code: [{ file: "a.ts", sourceFile: "b.ts" }],
    },
    {
      statement: "S.",
      saidBy: "agent",
      why: "w",
      code: ["a.ts"],
      restsOn: ["a"],
      rests_on: ["b"],
    },
  ],
  kb_review_firm_edit: [
    { reviews: [{ requirementId: "REQ-a" }] },
    { requirementId: "REQ-a", symbol: "f", verdict: "nope" },
    {
      reviews: [
        {
          requirementId: "REQ-a",
          sourceFile: "a.ts",
          symbol: "f",
          verdict: "keeps",
          note: "n",
        },
      ],
      note: "other",
    },
    {
      reviews: [],
      requirementId: "REQ-a",
      sourceFile: "a.ts",
      symbol: "f",
      verdict: "keeps",
      note: "n",
    },
  ],
};

/** `retry` with each placeholder filled by a value of the schema's type. */
function filled(value: unknown, node: Node | undefined): unknown {
  if (Array.isArray(value)) return value.map((v) => filled(v, node?.items));
  if (value !== null && typeof value === "object")
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [
        k,
        filled(v, node?.properties?.[k]),
      ]),
    );
  if (typeof value !== "string" || !/^<.*>$/s.test(value)) return value;
  if (node?.enum !== undefined) return node.enum[0];
  if (node?.type === "integer" || node?.type === "number") return 1;
  if (node?.type === "boolean") return true;
  return /^<one of ([^,>]+)/.exec(value)?.[1] ?? "REQ-filled";
}

describe("a retry can be sent once its placeholders are filled", () => {
  for (const [name, inputs] of Object.entries(RETRIED)) {
    test(`${name}: it passes the schema and writes no self-link`, async () => {
      for (const input of inputs as Json[]) {
        const { spec, result } = await prepare(name as OperationName, input);
        if (result.valid) throw new Error(`accepted ${JSON.stringify(input)}`);
        const retry = result.retryInput as Json;
        expect(retry).toBeDefined();
        for (const link of (retry.relationships ?? []) as Json[]) {
          // An end still to fill, beside the upserted entity as target,
          // could only be filled with the entity itself.
          if (link.to === retry.id)
            expect(String(link.from)).not.toStartWith("<");
          expect(link.from).not.toEqual(link.to);
        }
        const again = await prepare(
          name as OperationName,
          filled(retry, spec.businessInputSchema as Node) as Json,
        );
        expect([input, again.result.valid ? [] : again.result.errors]).toEqual([
          input,
          [],
        ]);
      }
    });
  }
});

describe("what a review of the change found", () => {
  test("another from beside a target stays the row's source", () => {
    for (const to of [undefined, "REQ-b"]) {
      const read = reads({
        ...upsert,
        relationships: [
          {
            type: "relates_to",
            from: "REQ-a",
            target: "REQ-b",
            ...(to ? { to } : {}),
          },
        ],
      });
      expect(read.conflicts).toBeUndefined();
      expect(read.input.relationships).toEqual([
        { type: "relates_to", from: "REQ-a", to: "REQ-b" },
      ]);
    }
  });

  test("a conflict's retry keeps the shape of the value", async () => {
    const { result } = await prepare("kb_upsert", {
      ...upsert,
      properties: { title: "B", status: "open", body: "two" },
      document: { body: "one" },
    });
    if (result.valid) throw new Error("accepted");
    expect(result.retryInput?.document).toEqual({
      body: "<the one document.body you mean>",
    });
  });

  test("a flat value that differs is asked for in the one review", async () => {
    const review = {
      requirementId: "REQ-a",
      sourceFile: "a.ts",
      symbol: "f",
      verdict: "keeps",
      note: "n",
    };
    const { result } = await prepare("kb_review_firm_edit", {
      reviews: [review],
      note: "other",
      dryRun: true,
    });
    if (result.valid) throw new Error("accepted");
    expect(result.retryInput).toEqual({
      reviews: [{ ...review, note: "<the one reviews[0].note you mean>" }],
      dryRun: true,
    });
    expect(result.errors.join(" ")).toContain('note = "other"');
  });

  test("a why the retry moved is not said to be left out", async () => {
    expect(
      leftOutLine({ properties: { why: "w" } }, { why: "w" }, ""),
    ).toBeUndefined();
  });
});

describe("a very large input", () => {
  const long = "x".repeat(100_000);

  test("a long code string is listed by its start and length", () => {
    const code = `src/${"a".repeat(100_000)}.ts#limit`;
    const result = withReadings(
      { content: [], structuredContent: { ok: true } },
      normalizeRecordInput({ code: [code] }).applied,
    );
    expect(JSON.stringify(result.structuredContent).length).toBeLessThanOrEqual(
      24_000,
    );
    expect(JSON.stringify(result.structuredContent)).toContain(
      "characters of JSON) read as {file, symbol}",
    );
  });

  test("a long value left out of the retry is named by its start and length", () => {
    const line = leftOutLine({ notes: long }, {}, "") as string;
    expect(line.length).toBeLessThan(600);
    expect(line).toContain(
      `notes = "${"x".repeat(199)}... (100002 characters of JSON)`,
    );
    // A message that already names it that way does not name it again.
    expect(leftOutLine({ notes: long }, {}, line)).toBeUndefined();
  });

  test("a long value in two forms is named by its start and length", () => {
    const { message } = differingForms(
      ["document"],
      [
        [["document"], { body: long }],
        [["properties", "body"], { body: `${long}y` }],
      ],
    );
    expect(message.length).toBeLessThan(900);
    expect(message).toContain("(100011 characters of JSON)");
    const review = { requirementId: "REQ-a", note: long };
    const flat = normalizeReviewInput({ reviews: [review], note: `${long}y` });
    expect(flat.conflicts?.[0]?.message.length).toBeLessThan(900);
  });

  test("many values left out are named by their places, without the values", () => {
    const sent = {
      rows: Array.from({ length: 2000 }, (_, i) => ({ extra: `value ${i}` })),
    };
    const line = leftOutLine(sent, {}, "") as string;
    expect(line).toBe(
      "Kibi does not take these as sent (give each a field and value the call takes, or leave it out): rows[*].extra (2000 values, at 0-1999).",
    );
  });

  test("a long quoted text in such a list is cut and its length named", () => {
    const filler = Array.from(
      { length: 2000 },
      (_, i) => `row[${i}] read as x`,
    );
    const listed = (line: string) =>
      (
        withReadings({ content: [], structuredContent: {} }, [line, ...filler])
          .structuredContent as unknown as { aliasesApplied: string[] }
      ).aliasesApplied[0];
    expect(listed('note "plain" dropped')).toBe('note "plain" dropped');
    expect(listed(`note "${long}" dropped`)).toBe(
      `note "${"x".repeat(199)}... (100002 characters of JSON) dropped`,
    );
  });

  test("many readings are listed by kind and row once they pass the result budget", () => {
    const applied = [
      "tags read as properties.tags",
      ...Array.from(
        { length: 600 },
        (_, i) =>
          `relationships[${i}]: {type: relates_to, target: REQ-${i}} read as {from: REQ-a, to: REQ-${i}, type: relates_to}`,
      ),
      "relationships[601].target read as relationships[601].to",
      "relationships[603].target read as relationships[603].to",
    ];
    const result = { content: [], structuredContent: { a: 1 } };
    const listed = (
      withReadings(result, applied).structuredContent as unknown as {
        aliasesApplied: string[];
      }
    ).aliasesApplied;
    expect(listed).toEqual([
      "tags read as properties.tags",
      "relationships[*]: {type, target} read as {from, to, type} (600 rows: 0-599)",
      "relationships[*].target read as relationships[601].to (1 row: 601)",
      "relationships[*].target read as relationships[603].to (1 row: 603)",
    ]);
    const few = applied.slice(0, 3);
    expect(
      (
        withReadings(result, few).structuredContent as unknown as {
          aliasesApplied: string[];
        }
      ).aliasesApplied,
    ).toEqual(few);
  });
});

describe("what counts as the same place or text", () => {
  const lost = (sent: Json, retry: Json) => leftOutLine(sent, retry, "");

  test("an empty object is not kept by a list, nor a list by an object", () => {
    expect(lost({ a: {} }, { a: [] })).toContain("a = {}");
    expect(lost({ a: [] }, { a: {} })).toContain("a = []");
    expect(lost({ a: {} }, { a: "x" })).toContain("a = {}");
    expect(lost({ a: {}, b: [] }, { a: { x: 1 }, b: [1] })).toBeUndefined();
  });

  test("only a relationships row's target moves to from or to", () => {
    expect(
      lost({ relationships: { target: "A" } }, { relationships: { to: "A" } }),
    ).toContain('relationships.target = "A"');
    expect(
      lost(
        { relationships: [{ other: "A" }] },
        { relationships: [{ to: "A" }] },
      ),
    ).toContain('relationships[0].other = "A"');
  });

  test("a carried reason is the sent one, trimmed and whole", () => {
    expect(lost({ why: " old " }, { why: "old" })).toBeUndefined();
    expect(lost({ why: " old " }, { why: "old new" })).toBeUndefined();
    expect(lost({ why: "old" }, { why: "older" })).toContain('why = "old"');
    expect(lost({ why: "  " }, { why: " new" })).toContain('why = "  "');
    expect(lost({ why: 7 }, { why: "7 new" })).toContain("why = 7");
  });

  test("the texts of a result are its strings, one to a line", () => {
    expect(textsOf({ a: ["x", 1, { b: "y" }], c: null, d: true })).toBe("x\ny");
    expect(textsOf("z")).toBe("z");
    expect(textsOf(3)).toBe("");
  });

  test("a flat review beside reviews says which fields and what differs", () => {
    const review = { requirementId: "REQ-a", symbol: "f" };
    expect(normalizeReviewInput(review).applied).toEqual([
      "requirementId, symbol read as reviews: [{...}]",
    ]);
    expect(
      normalizeReviewInput({ ...review, reviews: [review] }).applied,
    ).toEqual([
      "requirementId dropped: reviews[0].requirementId says it",
      "symbol dropped: reviews[0].symbol says it",
    ]);
    expect(
      normalizeReviewInput({ ...review, reviews: [] }).conflicts?.[0]?.message,
    ).toBe(
      'reviews and a flat review (requirementId, symbol) do not say the same: send reviews once. Given: reviews = []; requirementId = "REQ-a"; symbol = "f".',
    );
  });

  test("any one field that names a review makes a call one flat review", () => {
    for (const field of ["requirementId", "sourceFile", "symbol", "verdict"])
      expect(normalizeReviewInput({ [field]: "x" }).input).toEqual({
        reviews: [{ [field]: "x" }],
      });
    // reviews with nothing flat beside it is read as written.
    for (const reviews of [[], [{ symbol: "f" }]]) {
      const read = normalizeReviewInput({ reviews });
      expect(read.applied).toEqual([]);
      expect(read.conflicts).toBeUndefined();
    }
    expect(
      normalizeReviewInput({ reviews: [], symbol: "f" }).conflicts?.[0]?.path,
    ).toEqual(["reviews"]);
  });

  test("flat fields that repeat part of the one review are read once", () => {
    const review = { requirementId: "REQ-a", symbol: "f", note: "n" };
    for (const [part, names] of [
      [{ requirementId: "REQ-a", symbol: "f" }, ["requirementId", "symbol"]],
      [{ symbol: "f" }, ["symbol"]],
      [{ note: "n" }, ["note"]],
    ] as const) {
      const read = normalizeReviewInput({ reviews: [review], ...part });
      expect(read.conflicts).toBeUndefined();
      expect(read.input).toEqual({ reviews: [review] });
      expect(read.applied).toEqual(
        names.map((name) => `${name} dropped: reviews[0].${name} says it`),
      );
    }
  });

  test("a flat field the one review lacks is read into it", () => {
    const review = { requirementId: "REQ-a", symbol: "f" };
    const read = normalizeReviewInput({
      reviews: [review],
      symbol: "f",
      note: "n",
    });
    expect(read.conflicts).toBeUndefined();
    expect(read.input).toEqual({ reviews: [{ ...review, note: "n" }] });
    expect(read.applied).toEqual([
      "symbol dropped: reviews[0].symbol says it",
      "note read as reviews[0].note",
    ]);
  });

  test("a flat field that differs or has no one review is refused, naming both", () => {
    const review = { requirementId: "REQ-a", symbol: "f" };
    const refused = (input: Json) =>
      normalizeReviewInput(input).conflicts?.[0]?.message;
    expect(refused({ reviews: [review], symbol: "g" })).toBe(
      'reviews[0].symbol and symbol name the same field with different values: send reviews[0].symbol once. Given: reviews[0].symbol = "f"; symbol = "g".',
    );
    // One of several reviews, and reviews that hold no review at all.
    for (const [reviews, flat] of [
      [[review, review], { symbol: "f" }],
      [[review, { requirementId: "REQ-b" }], review],
      [[null], { symbol: "f" }],
      [["f"], { symbol: "f" }],
      [[[]], { symbol: "f" }],
      [review, { symbol: "f" }],
    ] as const) {
      const message = refused({ reviews, ...flat });
      expect(message).toContain(
        `reviews and a flat review (${Object.keys(flat).join(", ")}) do not say the same`,
      );
      expect(message).toContain(`reviews = ${JSON.stringify(reviews)}`);
      for (const [field, value] of Object.entries(flat))
        expect(message).toContain(`${field} = ${JSON.stringify(value)}`);
    }
  });
});

describe("refusals say what to pass", () => {
  async function errorsOf(name: OperationName, input: Json): Promise<string> {
    const { result } = await prepare(name, input);
    if (result.valid) throw new Error("accepted");
    return result.errors.join(" ");
  }

  test("kb_delete takes one of its two lists", async () => {
    for (const input of [{ id: "REQ-a" }, { type: "req", id: "REQ-a" }]) {
      const errors = await errorsOf("kb_delete", input);
      expect(errors).toContain('ids: ["..."]');
      expect(errors).toContain("id is not read");
      expect(errors).not.toContain("required property");
    }
    const neither = await errorsOf("kb_delete", {});
    expect(neither).toContain("exactly one of ids");
    expect(neither).not.toContain("id is not read");
    expect(await errorsOf("kb_delete", { ids: "A" })).not.toContain(
      "exactly one of ids",
    );
  });

  test("kb_apply_plan says which value to pass", async () => {
    const unhashed = await errorsOf("kb_apply_plan", {});
    expect(unhashed).toContain("Pass approvedPlanHash: the planHash");
    expect(unhashed).toContain("required property 'approvedPlanHash'");
    expect(unhashed).not.toContain("recoveryJournalId': ");
    const text = await errorsOf("kb_apply_plan", {
      plan: "p",
      approvedPlanHash: "a".repeat(64),
    });
    expect(text).toContain("plan takes the plan object itself");
    expect(text).not.toContain("Pass approvedPlanHash:");
    expect(
      await errorsOf("kb_apply_plan", { recoveryJournalId: "not ok" }),
    ).not.toContain("Pass approvedPlanHash:");
  });

  test("a review takes no approval field and says where words go", async () => {
    const errors = await errorsOf("kb_review_firm_edit", {
      reviews: [{ approved_by: "x", approval_ref: "y" }],
    });
    expect(errors).toContain(
      "A review takes no approved_by or approval_ref: a receipt is your judgment",
    );
    expect(errors).toContain("requestQuote");
  });

  test("a pair review's approval field is pointed to origin", () => {
    const refused = (entry: Json) => () =>
      validateUpsertInput(
        {
          type: "req",
          id: "REQ-a",
          properties: {
            title: "t",
            status: "open",
            pair_reviews: [{ with: "REQ-b", verdict: "conflict", ...entry }],
          },
        },
        new Date(0),
      );
    expect(refused({ approval_ref: "w" })).toThrow(
      "The person's words go in that entry's origin.ref.",
    );
    expect(refused({ origin: { approval_ref: "w" } })).toThrow(
      "go in that entry's origin.ref.",
    );
    expect(refused({ approved_by: "p" })).toThrow("origin.approved_by");
    expect(refused({ origin: "they said so" })).toThrow(
      "the person's words go in ref",
    );
    expect(refused({ relation: "x" })).not.toThrow("origin.ref");
  });
});

describe("more of Kibi's names for a value", () => {
  const req = { type: "req", id: "REQ-a" };

  test("a pair review's requirement is its with", () => {
    const at = (entry: Json) => ({
      ...req,
      properties: { pair_reviews: [entry] },
    });
    expect(reads(at({ requirement: "REQ-b" })).input).toEqual(
      at({ with: "REQ-b" }),
    );
    expect(
      conflictsOf(at({ with: "REQ-b", requirement: "REQ-c" })),
    ).toHaveLength(1);
    expect(
      reads(at({ with: "REQ-b", requirement: "REQ-b" })).applied,
    ).toContain(
      "properties.pair_reviews[0].requirement dropped: properties.pair_reviews[0].with says it",
    );
  });

  test("top-level tags are properties.tags for every entity type", () => {
    for (const type of ENTITY_TYPES) {
      const read = reads({ type, id: "X-a", tags: ["a"] });
      expect(read.input).toEqual({
        type,
        id: "X-a",
        properties: { tags: ["a"] },
      });
      expect(read.applied).toEqual(["tags read as properties.tags"]);
    }
    expect(
      conflictsOf({ ...req, tags: ["a"], properties: { tags: ["b"] } }),
    ).toHaveLength(1);
  });

  test("a top-level originRef whose words are also in the body is listed", async () => {
    const { result } = await prepare("kb_upsert", {
      ...req,
      originRef: "they said so",
      document: { body: "## Context\n\nthey said so" },
      properties: { title: "t", status: "open" },
    });
    if (result.valid) throw new Error("accepted");
    expect(result.errors.join(" ")).toContain(
      'or leave it out): originRef = "they said so"',
    );
  });

  test("a top-level approval_ref is read into properties, where it is judged", () => {
    const read = reads({
      ...req,
      approval_ref: "yes, make it so",
      properties: { title: "t", status: "open" },
    });
    expect(read.input.properties).toEqual({
      title: "t",
      status: "open",
      approval_ref: "yes, make it so",
    });
    expect(read.applied).toEqual([
      "approval_ref read as properties.approval_ref",
    ]);
  });
});

describe("the line for what a retry leaves out", () => {
  test("names each value once, with where it belongs when known", () => {
    expect(
      leftOutLine(
        { approval_ref: "words", n: 1, pad: " ", a: [{ b: "x y z w" }] },
        { a: [{ b: "<b>" }] },
        "nothing",
      ),
    ).toBe(
      'Kibi does not take these as sent (give each a field and value the call takes, or leave it out): approval_ref = "words" (not read there: it is for the person\'s own words approving that change); n = 1; pad = " "; a[0].b = "x y z w".',
    );
  });

  test("a word of unrelated prose does not name a left-out value", () => {
    for (const value of ["must", "open", "id", "test", ""])
      expect(
        leftOutLine(
          { status: value },
          {},
          `the ${value} file must stay open: id of a test`,
        ),
      ).toContain(`status = "${value}"`);
  });

  test("a value inside a longer text of the retry is not kept by it", () => {
    expect(
      leftOutLine(
        { note: "must" },
        { statement: "Keys must rotate.", note: "must rotate" },
        "",
      ),
    ).toContain('note = "must"');
  });

  test("an equal value of another field does not keep a left-out one", () => {
    expect(leftOutLine({ id: "test" }, { type: "test" }, "")).toContain(
      'id = "test"',
    );
    expect(
      leftOutLine({ rows: [{ a: 1 }] }, { rows: [{ b: 1 }] }, ""),
    ).toContain("rows[0].a = 1");
  });

  test("a value is named where the message writes its field with it", () => {
    const sent = { a: { status: "open" } };
    for (const message of [
      'Given: a.status = "open"; b = 1.',
      'a.status = "open".',
      'a.status = "open"',
    ])
      expect(leftOutLine(sent, {}, message)).toBeUndefined();
    for (const message of [
      'x.a.status = "open".',
      'status = "open".',
      'a.status = "open ended".',
      'a.status = "open"er',
    ])
      expect(leftOutLine(sent, {}, message)).toBeDefined();
  });

  test("a reason carried after the one it replaces is kept", () => {
    for (const field of ["why", "rationale"])
      expect(
        leftOutLine(
          { properties: { [field]: "Audit." } },
          { properties: { [field]: "Audit. Earlier: leaks." } },
          "",
        ),
      ).toBeUndefined();
    expect(
      leftOutLine({ why: "Audit." }, { why: "No Audit. Earlier." }, ""),
    ).toBeDefined();
    expect(leftOutLine({ why: 4 }, { why: "4 reasons" }, "")).toBeDefined();
  });

  test("a relationship target moved to from or to in its row is kept", () => {
    const sent = { relationships: [{ type: "t", target: "A" }] };
    for (const end of ["from", "to"])
      expect(
        leftOutLine(sent, { relationships: [{ type: "t", [end]: "A" }] }, ""),
      ).toBeUndefined();
    expect(
      leftOutLine(
        sent,
        { relationships: [{ type: "t" }, { type: "t", to: "A" }] },
        "",
      ),
    ).toContain('relationships[0].target = "A"');
    expect(
      leftOutLine({ x: [{ target: "A" }] }, { x: [{ to: "A" }] }, ""),
    ).toBeDefined();
  });

  test("a key without a value, or a container the retry filled, is not lost", () => {
    expect(leftOutLine({ a: undefined }, {}, "")).toBeUndefined();
    expect(
      leftOutLine({ a: {}, b: [] }, { a: { title: "t" }, b: ["x"] }, ""),
    ).toBeUndefined();
    expect(leftOutLine({ a: [] }, {}, "")).toContain("a = []");
    expect(leftOutLine({ a: {} }, { a: [] }, "")).toContain("a = {}");
    expect(leftOutLine({ a: [] }, { a: {} }, "")).toContain("a = []");
  });

  test("a refused kb_record names a short value its own message also uses", async () => {
    const { result } = await prepare("kb_record", {
      statement: "Keys must rotate.",
      surplus: "must",
    });
    expect(result.valid).toBe(false);
    if (!result.valid)
      expect(result.errors.join(" ")).toContain('surplus = "must"');
  });

  test("a retry is judged against all that was sent", () => {
    const sent = { a: "v" };
    expect(leftOutOfRetry(sent, undefined, "")).toEqual({
      retry: undefined,
      line: undefined,
      lossy: false,
    });
    // Too large to be offered: no line, and still not all that was sent.
    const large = { b: "x".repeat(RETRY_MAX_CHARS) };
    expect(leftOutOfRetry(sent, large, "")).toEqual({
      retry: large,
      line: undefined,
      lossy: true,
    });
    const action = (reason: string, input: object = {}) => ({
      operation: "kb_upsert" as const,
      input: input as Record<string, unknown>,
      reason,
      required: true as const,
    });
    const judged = leftOutOfRetry(sent, action(RETRY_REASON), 'a = "v"');
    expect(judged.line).toBeUndefined();
    expect(judged.retry.reason).toBe(LOSSY_RETRY_REASON);
    expect(leftOutOfRetry(sent, action("Why."), "").retry.reason).toBe(
      `${LOSSY_RETRY_REASON} Why.`,
    );
    // Said once, and not at all for a retry that carries everything.
    for (const retry of [
      action(`${LOSSY_RETRY_REASON} Why.`),
      action(RETRY_REASON, { a: "v" }),
    ])
      expect(leftOutOfRetry(sent, retry, "").retry).toBe(retry);
    expect(leftOutOfRetry(sent, action(RETRY_REASON), "").line).toContain(
      'a = "v"',
    );
    expect(pathName(["a", "0", "b"])).toBe("a[0].b");
  });
});

describe("kb_record's test lookup", () => {
  afterEach(() => {
    (
      discovery.loadEntitiesPaged as { mockRestore?: () => void }
    ).mockRestore?.();
  });

  const input = { code: [{ file: "src/a.ts", symbol: "f" }] } as never;

  function contextFor(testExists: boolean, linked: Record<string, string>) {
    return {
      prolog: {
        query: async (goal: string) => {
          if (goal.startsWith("once(kb_entity"))
            return { success: testExists, bindings: {} };
          const type = /kb_relationship\((\w+),/.exec(goal)?.[1] as string;
          const found = linked[type];
          return {
            success: true,
            bindings: found === undefined ? {} : { Ts: found },
          };
        },
      },
    } as never;
  }

  test("an existing TEST entity is found without reading symbols", async () => {
    await expect(
      RECORD_DEPS.tests?.("TEST-a", input, contextFor(true, {})),
    ).resolves.toEqual({ exists: true, files: [], tests: [] });
  });

  test("lists the tests of the named file, or else of the code's files", async () => {
    spyOn(discovery, "loadEntitiesPaged").mockResolvedValue([
      { id: "SYM-t", sourceFile: "test/a.test.ts" },
      { id: "SYM-f", sourceFile: "src/a.ts" },
    ]);
    const context = contextFor(false, {
      executable_for: "['TEST-b']",
      covered_by: "['TEST-a','TEST-b']",
    });
    await expect(
      RECORD_DEPS.tests?.("./test/a.test.ts:12", input, context),
    ).resolves.toEqual({
      exists: false,
      files: ["test/a.test.ts"],
      tests: ["TEST-a", "TEST-b"],
    });
    await expect(
      RECORD_DEPS.tests?.("TEST-none", input, contextFor(false, {})),
    ).resolves.toEqual({ exists: false, files: ["src/a.ts"], tests: [] });
  });
});

describe("a dry run's corrected call", () => {
  test("names the value it replaces", async () => {
    const result = await withDryRunRetry(
      {
        content: [],
        structuredContent: {
          valid: false,
          rejection: { issues: [FIRM_REF_ISSUE] },
        } as never,
      },
      {
        type: "req",
        id: "REQ-a",
        properties: { origin: { kind: "human", ref: "older-words" } },
      } as never,
      {} as never,
      {} as never,
    );
    const [action] = (
      result.structuredContent as unknown as {
        nextActions: { reason: string }[];
      }
    ).nextActions;
    expect(action?.reason).toContain('properties.origin.ref = "older-words"');
  });
});

describe("the edges of each reading", () => {
  const listed = (data: Json, applied: string[]) =>
    withReadings({ content: [], structuredContent: data }, applied);
  const aliases = (result: { structuredContent?: unknown }) =>
    (result.structuredContent as Json).aliasesApplied;

  test("pair reviews and prose beside or inside the wrong object are read", () => {
    const pair_reviews = [{ with: "REQ-b" }];
    expect(reads({ ...req, pair_reviews }).input.properties).toEqual({
      pair_reviews,
    });
    for (const input of [
      { ...req, body: "text" },
      { ...req, properties: { body: "text" } },
    ])
      expect(reads(input).input.document).toEqual({ body: "text" });
  });

  test("a payload that is no entity is left as sent", () => {
    for (const input of [
      { ...req, plannedFacts: [null], properties: {} },
      { ...req, properties: "text", title: "t" },
    ])
      expect(reads(input).input).toEqual(input);
  });

  test("a row from another entity is read though it cannot start the type", () => {
    const rows = [{ type: "verified_by", from: "REQ-a", target: "TEST-a" }];
    expect(
      reads({ type: "symbol", id: "SYM-a", relationships: rows }).input
        .relationships,
    ).toEqual([{ type: "verified_by", from: "REQ-a", to: "TEST-a" }]);
  });

  test("an input without planned facts names no planned row", () => {
    expect(unsourcedRelationships({ ...req, relationships: [] })).toEqual([]);
  });

  test("a value of 300 characters of JSON is shown whole", () => {
    const whole = "a".repeat(298);
    expect(shownValue(whole)).toBe(JSON.stringify(whole));
    expect(shownValue(`${whole}a`)).toEndWith("(301 characters of JSON)");
  });

  test("a conflicting list gets one typed placeholder", () => {
    const retry: Json = { list: [{ name: "a" }, { name: "b" }] };
    setConflictPlaceholders(retry, [{ path: ["list"], message: "m" }]);
    expect(retry.list).toEqual([{ name: "<the one list[0].name you mean>" }]);
  });

  test("readings are grouped only past the budget, rows told apart", () => {
    const applied = [0, 1, 3].map((row) => `rows[${row}].a read as b`);
    const size = (pad: string) =>
      JSON.stringify({ pad, aliasesApplied: applied }).length;
    const pad = "p".repeat(24_000 - size(""));
    const exact = listed({ pad }, applied);
    expect(aliases(exact)).toEqual(applied);
    expect(exact.content.at(-1)).toEqual({
      type: "text",
      text: `Read as the canonical input: ${applied.join("; ")}.`,
    });
    expect(aliases(listed({ pad: `${pad}p` }, applied))).toEqual([
      "rows[*].a read as b (3 rows: 0-1, 3)",
    ]);
    expect(
      aliases(listed({ pad: `${pad}p` }, ["rows[4].a read as b"])),
    ).toEqual(["rows[4].a read as b"]);
  });

  test("a reason or a drop reason moved to the call is kept", () => {
    for (const [field, moved] of [
      ["why", "why"],
      ["dropsReason", "dropsReason"],
      ["drops_reason", "dropsReason"],
    ] as const)
      expect(
        leftOutLine({ properties: { [field]: "r" } }, { [moved]: "r" }, ""),
      ).toBeUndefined();
  });

  test("only a reason directly inside properties counts as moved", () => {
    for (const [sent, retry, named] of [
      [{ properties: { title: "r" } }, { undefined: "r" }, "properties.title"],
      [{ properties: { a: { why: "s" } } }, { why: "s" }, "properties.a.why"],
      [{ other: { why: "s" } }, { why: "s" }, "other.why"],
    ] as const)
      expect(leftOutLine(sent, retry, "")).toContain(`${named} = `);
  });

  test("a value the message only starts to give is not named", () => {
    expect(leftOutLine({ a: 1 }, {}, "a = 1.5")).toContain("a = 1.");
    expect(leftOutLine({ a: 1 }, {}, "a = 1.")).toBeUndefined();
  });

  test("a left-out approval says where it belongs, at any depth", () => {
    expect(leftOutLine({ approval_ref: { by: "x" } }, {}, "")).toContain(
      'approval_ref.by = "x" (not read there',
    );
  });

  test("places are named without values only past 6,000 characters", () => {
    const line = (length: number) =>
      leftOutLine({ a: "x".repeat(200), ...many(length) }, {}, "") as string;
    function many(length: number) {
      const sent: Json = {};
      const head = `a = ${JSON.stringify("x".repeat(200))}`.length;
      let used = head;
      let index = 0;
      while (length - used > 300) {
        sent[`k${index}`] = "y".repeat(200);
        used += `; k${index} = ${JSON.stringify(sent[`k${index}`])}`.length;
        index += 1;
      }
      // One last entry of exactly what is left: `; z = "..."`.
      sent.z = "y".repeat(length - used - '; z = ""'.length);
      return sent;
    }
    expect(line(6_000)).toContain("k0 = ");
    expect(line(6_001)).not.toContain("k0 = ");
    expect(line(6_001)).toContain("a; k0; k1; ");
  });

  test("flat review fields beside several reviews are all named", () => {
    const review = { requirementId: "REQ-a", verdict: "keeps" };
    const [conflict] =
      normalizeReviewInput({
        reviews: [review, review],
        note: "n",
        verdict: "keeps",
      }).conflicts ?? [];
    expect(conflict?.message).toContain("a flat review (verdict, note)");
    expect(conflict?.message).toContain("leaves out the flat verdict, note.");
  });
});

describe("the last edges of each reading", () => {
  test("a flat review's file is read as its sourceFile", () => {
    const review = {
      requirementId: "REQ-a",
      file: "a.ts",
      symbol: "f",
      verdict: "keeps",
    };
    const reviews = normalizeReviewInput(review).input.reviews as Json[];
    expect(reviews[0]?.sourceFile).toBe("a.ts");
  });

  test("one grouped row value is one value", () => {
    const sent = Object.fromEntries(
      Array.from({ length: 40 }, (_, index) => [`k${index}`, "y".repeat(200)]),
    );
    expect(leftOutLine({ ...sent, rows: [{ a: 1 }] }, {}, "")).toContain(
      "rows[*].a (1 value, at 0)",
    );
  });

  test("the innermost known field says where a value belongs", () => {
    expect(
      leftOutLine({ approval_ref: { approved_by: "x" } }, {}, ""),
    ).toContain("a person's approval belongs in origin.approved_by");
  });
});

/** The objects `path` runs through, with `value` at its end. */
function putAt(root: Json, path: string, value: unknown): Json {
  const out = structuredClone(root);
  const parts = path.split(".");
  let node = out as Record<string, unknown>;
  for (const [index, part] of parts.slice(0, -1).entries()) {
    node[part] ??= /^\d+$/.test(parts[index + 1] as string) ? [] : {};
    node = node[part] as Record<string, unknown>;
  }
  node[parts.at(-1) as string] = structuredClone(value);
  return out;
}

function getAt(root: unknown, path: string): unknown {
  return path
    .split(".")
    .reduce((node, part) => (node as Json | undefined)?.[part], root);
}

/** Every value of `value` that holds nothing further, with its path. */
function leaves(value: unknown, path: string[] = []): [string[], unknown][] {
  if (value === null || typeof value !== "object") return [[path, value]];
  return Object.entries(value).flatMap(([key, entry]) =>
    leaves(entry, [...path, key]),
  );
}

/**
 * One field of a write operation and another form of it. `base` holds a
 * sibling of the field in the same object.
 */
type Pair = Readonly<{
  base: Json;
  field: string;
  form: string;
  value: unknown;
  /** `value` as the other form writes it, where that differs. */
  written?: unknown;
  /** A different value, as the other form writes it. */
  other: unknown;
}>;

const entity = { type: "req", id: "REQ-a", properties: { priority: "must" } };
const planned = {
  ...req,
  plannedFacts: [
    { type: "fact", id: "FACT-a", properties: { status: "active" } },
  ],
};
const pathOnly = { ...entity, document: { path: "docs/kept.md" } };
const code = { code: [{ symbol: "keptSymbol" }] };

const pair = (
  base: Json,
  field: string,
  form: string,
  value: unknown,
  other: unknown,
  written?: unknown,
): Pair => ({ base, field, form, value, other, written });

const prose = (form: string, base: Json = pathOnly): Pair =>
  pair(base, "document.body", form, "one prose", "two prose");

const review = {
  reviews: [{ requirementId: "REQ-kept", verdict: "keeps" }],
};

const PAIRS: Partial<Record<OperationName, Pair[]>> = {
  kb_upsert: [
    pair(entity, "properties.title", "title", "one title", "two title"),
    pair(
      entity,
      "properties.origin",
      "origin",
      { kind: "agent" },
      { kind: "human", ref: "their words" },
    ),
    pair(entity, "properties.tags", "tags", ["one"], ["two", "three"]),
    ...["restsOn", "rests_on", "properties.restsOn"].map((form) =>
      pair(entity, "properties.rests_on", form, ["one"], ["two"]),
    ),
    ...["statement", "semantic_text", "properties.statement"].map((form) =>
      pair(entity, "properties.semantic_text", form, "one rule", "two rule"),
    ),
    pair(entity, "dropsReason", "drops_reason", "one word", "two word"),
    prose("body"),
    prose("properties.body"),
    prose("properties.document"),
    pair(
      pathOnly,
      "document.body",
      "properties.document",
      "one prose",
      { body: "two prose" },
      { body: "one prose" },
    ),
    pair(
      planned,
      "plannedFacts.0.properties.subject_key",
      "plannedFacts.0.subjectKey",
      "one.key",
      "two.key",
    ),
    pair(
      { ...planned, plannedFacts: [{ type: "fact", id: "FACT-a" }] },
      "plannedFacts.0.document.body",
      "plannedFacts.0.body",
      "one prose",
      "two prose",
    ),
    pair(
      { ...entity, properties: { pair_reviews: [{ verdict: "conflict" }] } },
      "properties.pair_reviews.0.with",
      "properties.pair_reviews.0.partner",
      "REQ-one",
      "REQ-two",
    ),
    pair(
      { ...entity, relationships: [{ type: "relates_to", from: "REQ-a" }] },
      "relationships.0.to",
      "relationships.0.target",
      "REQ-one",
      "REQ-two",
    ),
    pair(
      { ...entity, implementedBy: [{ symbol: "keptSymbol" }] },
      "implementedBy.0.sourceFile",
      "implementedBy.0.file",
      "one.ts",
      "two.ts",
    ),
  ],
  kb_record: [
    pair({ why: "kept why" }, "restsOn", "rests_on", ["one"], ["two"]),
    pair(code, "code.0.file", "code.0.sourceFile", "one.ts", "two.ts"),
    pair(code, "code.0.file", "code.0.path", "one.ts", "two.ts"),
    pair(code, "why", "rationale", "one why", "two why"),
    pair(code, "why", "properties.why", "one why", "two why"),
    pair(code, "dropsReason", "properties.drops_reason", "one word", "two"),
    pair(code, "quote", "origin.ref", "one quote", "two quote"),
    pair(code, "saidBy", "origin.kind", "user", "agent", "human"),
  ],
  kb_supersede: [
    pair({ why: "kept why" }, "rests_on", "restsOn", ["one"], ["two"]),
    pair(
      { origin: { approved_by: "kept" } },
      "origin.kind",
      "saidBy",
      "human",
      "agent",
      "user",
    ),
    pair(
      { origin: { kind: "human" } },
      "origin.ref",
      "quote",
      "one quote",
      "two quote",
    ),
    pair(
      { plannedFacts: [{ type: "fact", id: "FACT-a" }] },
      "plannedFacts.0.properties.title",
      "plannedFacts.0.title",
      "one title",
      "two title",
    ),
    pair(
      { keep: [{ type: "relates_to", from: "REQ-a" }] },
      "keep.0.to",
      "keep.0.target",
      "REQ-one",
      "REQ-two",
    ),
  ],
  kb_delete: [
    pair(
      { relationships: [{ type: "relates_to", from: "REQ-a" }] },
      "relationships.0.to",
      "relationships.0.target",
      "REQ-one",
      "REQ-two",
    ),
  ],
  kb_review_firm_edit: [
    ...["file", "path"].map((form) =>
      pair(
        review,
        "reviews.0.sourceFile",
        `reviews.0.${form}`,
        "one.ts",
        "two.ts",
      ),
    ),
    pair(review, "reviews.0.note", "note", "one note", "two note"),
    pair(review, "reviews.0.testId", "testId", "TEST-one", "TEST-two"),
    pair(review, "reviews.0.sourceFile", "file", "one.ts", "two.ts"),
  ],
};

describe("each field with each other form, beside a sibling", () => {
  test("every writing operation that reads a form has its pairs", async () => {
    const reading: string[] = (await writers())
      .map(([name]) => name)
      .filter((name) => typeof READINGS[name] !== "string");
    expect(Object.keys(PAIRS).sort()).toEqual(reading.sort());
  });

  for (const [name, pairs] of Object.entries(PAIRS))
    test.each(pairs.map((each) => [`${each.field} <- ${each.form}`, each]))(
      `${name}: %s`,
      async (_label, each) => {
        const { base, field, form, value, other } = each as Pair;
        const written = (each as Pair).written ?? value;
        const spec = await loadOperationSpec(name as OperationName);
        const read = (input: Json) => {
          const result = spec.inputRecovery?.normalize?.(input);
          if (result === undefined) throw new Error("no normalizer");
          return result;
        };
        const kept = leaves(base);
        const inBoth = putAt(putAt(base, field, value), form, written);
        for (const [input, copies] of [
          [inBoth, 1],
          [putAt(base, form, written), 0],
          [putAt(base, field, value), 0],
        ] as const) {
          const result = read(input);
          expect(result.conflicts).toBeUndefined();
          expect(getAt(result.input, field)).toEqual(value);
          if (form !== field) expect(getAt(result.input, form)).toBeUndefined();
          // The sibling stays where it was sent.
          for (const [path, leaf] of kept)
            expect(getAt(result.input, path.join("."))).toEqual(leaf);
          expect(
            result.applied.filter((line) => line.includes(" dropped: ")),
          ).toHaveLength(copies);
        }
        const differing = putAt(putAt(base, field, value), form, other);
        const refused = prepareOperationInput(
          differing,
          spec.businessInputSchema,
          spec.inputRecovery,
        );
        if (refused.valid) throw new Error("accepted two values");
        const message = refused.errors.join("\n");
        const retry = refused.retryInput;
        for (const [path, leaf] of leaves(differing)) {
          const at = path.join(".");
          const inRetry =
            JSON.stringify(getAt(retry, at)) === JSON.stringify(leaf);
          const said = message.includes(JSON.stringify(leaf));
          // With no retry offered, nothing is dropped by following one.
          const unnamed = retry !== undefined && !inRetry && !said;
          expect([at, unnamed]).toEqual([at, false]);
        }
        if (retry === undefined)
          for (const sent of [value, other])
            for (const [, leaf] of leaves(sent))
              expect(message).toContain(String(leaf));
      },
    );
});

describe("what the second review of the change found", () => {
  const adr = { type: "adr", id: "ADR-a" };

  test("prose is read into document.body and document keeps its path", () => {
    for (const given of [
      { body: "the text" },
      { properties: { body: "the text" } },
      { properties: { document: "the text" } },
      { properties: { document: { body: "the text" } } },
    ])
      for (const document of [
        { path: "docs/a.md" },
        { path: "docs/a.md", body: "the text" },
      ]) {
        const result = reads({ ...adr, document, ...given });
        expect(result.input.document).toEqual({
          path: "docs/a.md",
          body: "the text",
        });
      }
  });

  test("a retry asks for a part only one form gave", () => {
    for (const [first, other] of [
      [{ kind: "agent" }, { kind: "human", ref: "words" }],
      [{ kind: "human", ref: "words" }, { kind: "agent" }],
    ]) {
      const refused = prepareOperationInput(
        { ...adr, properties: { origin: first }, origin: other },
        upsertSpec.businessInputSchema,
        upsertSpec.inputRecovery,
      );
      if (refused.valid) throw new Error("accepted");
      expect(
        (refused.retryInput?.properties as Json | undefined)?.origin,
      ).toEqual({
        kind: "<the one properties.origin.kind you mean>",
        ref: "<the one properties.origin.ref you mean>",
      });
    }
    // Lists give the parts of all their entries; empty ones stay empty.
    const listed = normalizeUpsertInput({
      ...adr,
      properties: { proof_contract: { required_proofs: [{ a: 1 }] } },
      proof_contract: { required_proofs: [{ b: 2 }] },
      tags: [],
      semantic_clauses: [],
    }).conflicts?.[0]?.shape;
    expect(listed).toEqual({ required_proofs: [{ a: 1, b: 2 }] });
    const [empty] =
      normalizeUpsertInput({
        ...adr,
        properties: { proof_contract: { required_proofs: [], a: 1 } },
        proof_contract: { required_proofs: [], a: 2 },
      }).conflicts ?? [];
    expect(empty?.shape).toEqual({ required_proofs: [], a: 1 });
    // Values of different kinds: the retry takes the shape of the first.
    for (const [first, other] of [
      [["a"], 5],
      [5, ["a"]],
      [{ kind: "agent" }, "human"],
      ["human", { kind: "agent" }],
    ]) {
      const [conflict] =
        normalizeUpsertInput({
          ...adr,
          properties: { origin: first },
          origin: other,
        }).conflicts ?? [];
      expect(conflict?.shape).toEqual(first);
    }
    expect(
      normalizeUpsertInput({ ...adr, tags: [], properties: { tags: [] } })
        .conflicts,
    ).toBeUndefined();
  });

  test("a requirement's statement is its semantic_text, and no other type's", () => {
    const result = reads({ ...req, statement: "A call must fail." });
    expect(result.input.properties).toEqual({
      semantic_text: "A call must fail.",
    });
    expect(result.input.document).toBeUndefined();
    expect(reads({ ...adr, statement: "x" }).input).toMatchObject({
      statement: "x",
    });
  });

  test("kb_supersede reads saidBy and quote as kb_record stores them", () => {
    for (const [saidBy, kind] of [
      ["user", "human"],
      ["maintainer", "human"],
      ["agent", "agent"],
    ]) {
      const read = normalizeSupersedeInput({ saidBy, quote: "words" });
      expect(read.input).toEqual({ origin: { kind, ref: "words" } });
    }
    // Nothing is inferred: no name Kibi does not know, no empty quote, and
    // no kind from a quote alone.
    for (const input of [{ saidBy: "bob" }, { quote: "" }, { quote: 1 }]) {
      const read = normalizeSupersedeInput(input);
      expect(read.input).toEqual(input);
      expect(read.applied).toEqual([]);
    }
    expect(normalizeSupersedeInput({ quote: "words" }).input).toEqual({
      origin: { ref: "words" },
    });
    expect(
      normalizeSupersedeInput({ saidBy: "user", origin: { kind: "agent" } })
        .conflicts?.[0]?.path,
    ).toEqual(["origin", "kind"]);
  });

  test("a name every object inherits is not a place a value belongs", () => {
    const line = leftOutLine(
      {
        constructor: "a",
        toString: "b",
        hasOwnProperty: "c",
        restsOn: ["d"],
        origin: { kind: "e" },
      },
      {},
      "",
    );
    expect(line).toBe(
      'Kibi does not take these as sent (give each a field and value the call takes, or leave it out): constructor = "a"; toString = "b"; hasOwnProperty = "c"; restsOn[0] = "d"; origin.kind = "e".',
    );
  });
});

describe("values a write would not record", () => {
  test("a flat review's differing file is asked for where the review is", () => {
    const review = {
      requirementId: "REQ-a",
      symbol: "limit",
      verdict: "keeps",
      note: "kept",
    };
    const file = { sourceFile: "src/a.ts", file: "src/b.ts" };
    for (const input of [
      { ...review, ...file },
      { reviews: [review], ...file },
    ])
      expect(
        normalizeReviewInput(input).conflicts?.map((conflict) => conflict.path),
      ).toEqual([["reviews", "0", "sourceFile"]]);
    // Beside several reviews the flat fields are left out, so nothing is asked.
    const several = normalizeReviewInput({
      reviews: [review, review],
      ...file,
    });
    expect(
      several.conflicts?.map((conflict) => [conflict.path, conflict.keep]),
    ).toEqual([
      [["sourceFile"], true],
      [["reviews"], true],
    ]);
  });

  test("a string document is the document body, unless it names a file", () => {
    expect(reads({ ...req, document: "Why." }).input.document).toEqual({
      body: "Why.",
    });
    for (const document of ["docs/a.md", " notes.MDX "]) {
      const result = reads({ ...req, document });
      expect(result.input.document).toBe(document);
      expect(result.applied).toEqual([]);
    }
    const retry = { document: { body: "Why." } };
    expect(leftOutLine({ document: "Why." }, retry, "")).toBeUndefined();
    expect(leftOutLine({ document: "Other." }, retry, "")).toContain("Other.");
  });

  test("a document string that names a file is left as written", () => {
    for (const document of [
      "facts.md",
      "docs/rules.md",
      "docs/my rules.md",
      "docs/rules.txt",
      "rules.markdown",
      "a.md.bak",
      "docs/rules",
      "docs/my very old rules.md",
      "C:\\My Docs\\rules.md",
      "my folder/rules.md",
      "my rules.md",
      "my Rules.md",
      "my  old  rules.md",
      "see rules.md",
      "see docs/a.md",
      "See docs/a.md",
      "v2 release notes.txt",
      " notes.TXT ",
    ]) {
      const result = reads({ ...req, document });
      expect(result.input.document).toBe(document);
      expect(result.applied).toEqual([]);
    }
  });

  test("prose that mentions or ends in a file name is the body", () => {
    for (const document of [
      "Follow the rules in README.md",
      "See rules.md",
      "see the rules in README.md",
      "See docs/a.md for the limits",
      "a.mdx is stale",
      "The limits are listed in rules.md",
      "Read/write access is described in access.md",
      "Keep every limit in docs/limits.json",
      "The limit is 3.",
      "Version 1.2",
      "Seen.",
      "docs/a.md\nsays so",
      "docs/a.md\nb.md",
      "rules.md,",
    ]) {
      const result = reads({ ...req, document });
      expect(result.input.document).toEqual({ body: document });
      expect(result.applied).toEqual(["document read as document.body"]);
    }
    const other = leftOutLine({ other: "x" }, { other: { body: "x" } }, "");
    expect(other).toContain('other = "x"');
  });

  test("an entry past the ninth of a list is read like the first", () => {
    const fact = { type: "fact", id: "FACT-a", title: "T" };
    const result = reads({
      ...req,
      plannedFacts: Array.from({ length: 11 }, () => ({ ...fact })),
    });
    expect((result.input.plannedFacts as Json[])[10]?.properties).toEqual({
      title: "T",
    });
  });

  test("a dropsReason is listed unless a note says it or nothing is written", () => {
    const listed = (sent: Json, text: string) =>
      (
        withReadings(
          { content: [], structuredContent: { warnings: [text] } },
          [],
          sent,
        ).structuredContent as Json
      ).aliasesApplied;
    const line = "dropsReason ignored: the write drops no earlier reason";
    const sent = { dropsReason: " it ended " };
    expect(listed(sent, "it ended")).toEqual([line]);
    expect(listed(sent, 'on the words it cites: "it ended"')).toBeUndefined();
    expect(listed({ ...sent, dryRun: true }, "")).toBeUndefined();
    expect(listed({}, "")).toBeUndefined();
  });

  test("the text says the new readings, grouped when the list is too long", () => {
    const said = (data: Json, applied: string[]) =>
      withReadings({ content: [], structuredContent: data }, applied);
    const added = said({ aliasesApplied: ["a read as b"] }, ["c read as d"]);
    expect(added.content).toEqual([
      { type: "text", text: "Read as the canonical input: c read as d." },
    ]);
    expect(added.structuredContent).toEqual({
      aliasesApplied: ["a read as b", "c read as d"],
    });
    const many = Array.from(
      { length: 900 },
      (_, row) =>
        `rows[${row}].title read as the title of that row in properties`,
    );
    const grouped = said({}, many);
    expect(grouped.content[0]).toEqual({
      type: "text",
      text: "Read as the canonical input: rows[*].title read as the title of that row in properties (900 rows: 0-899).",
    });
  });

  test("an entry's own conflict stays in its entry beside a flat field", () => {
    const review = { requirementId: "REQ-a", verdict: "keeps", note: "kept" };
    const result = normalizeReviewInput({
      reviews: [{ ...review, sourceFile: "a.ts", file: "b.ts" }],
      symbol: "limit",
    });
    expect(result.conflicts?.map((conflict) => conflict.path)).toEqual([
      ["reviews", "0", "sourceFile"],
    ]);
  });

  test("a null end of a row is kept, so the row is refused for it", () => {
    for (const [end, row] of [
      ["from", { type: "relates_to", from: null, target: "REQ-b" }],
      ["to", { type: "relates_to", to: null, target: "REQ-b" }],
    ] as const) {
      const result = normalizeUpsertInput({ ...req, relationships: [row] });
      expect((result.input.relationships as Json[])[0]?.[end]).toBeNull();
    }
  });

  test("a named key is never put on a list", () => {
    for (const container of ["properties", "document"]) {
      const result = reads({ ...req, [container]: [], title: "T", body: "B" });
      expect(result.input[container]).toEqual([]);
      expect(JSON.stringify(result.input)).toContain(
        container === "properties" ? '"title":"T"' : '"body":"B"',
      );
    }
  });
});

describe("one code location sent in both lists", () => {
  const code = [{ file: "src/a.ts", symbol: "f" }];
  const implementedBy = [{ sourceFile: "src/a.ts", symbol: "f" }];

  test("is read once by kb_upsert and kb_record, whatever names it uses", () => {
    const upserted = normalizeUpsertInput({ ...req, code, implementedBy });
    expect(upserted.conflicts).toBeUndefined();
    expect(upserted.input.implementedBy).toEqual(implementedBy);
    const recorded = normalizeRecordInput({ code, implementedBy });
    expect(recorded.conflicts).toBeUndefined();
    expect(recorded.input.code).toEqual(code);
  });

  test("leaves the caller's lists as sent", () => {
    const given = { code: structuredClone(code), implementedBy };
    normalizeRecordInput(given);
    normalizeUpsertInput({ ...req, ...given });
    expect(given.code).toEqual(code);
    expect(given.implementedBy).toEqual(implementedBy);
    normalizeRecordInput({ implementedBy });
    expect(implementedBy).toEqual([{ sourceFile: "src/a.ts", symbol: "f" }]);
  });

  test("with another file is still two values", () => {
    const other = [{ file: "src/b.ts", symbol: "f" }];
    for (const read of [
      normalizeUpsertInput({ ...req, code: other, implementedBy }),
      normalizeRecordInput({ code: other, implementedBy }),
    ])
      expect(read.conflicts).toHaveLength(1);
  });
});

describe("the names other writes give a field", () => {
  const symbol = { type: "symbol", id: "SYM-a" };

  test("a saidBy that names nobody and an empty quote are left as sent", () => {
    for (const extra of [{ saidBy: "someone" }, { quote: "" }, { quote: 3 }]) {
      const result = reads({ ...req, ...extra });
      expect(result.input).toMatchObject(extra);
      expect(result.applied).toEqual([]);
    }
  });

  test("a user's or a maintainer's saidBy is a person's origin", () => {
    for (const saidBy of ["user", "maintainer"])
      expect(reads({ ...req, saidBy }).input.properties).toEqual({
        origin: { kind: "human" },
      });
  });

  test("an agent's saidBy is an agent origin, inside properties too", () => {
    const result = reads({ ...req, properties: { saidBy: "agent" } });
    expect(result.input.properties).toEqual({ origin: { kind: "agent" } });
  });

  test("a property no authored file keeps has its own line", () => {
    const properties = {
      source: "https://a.example",
      links: ["https://b.example"],
      updated_at: "2001-02-03T04:05:06.000Z",
    };
    const listed = (sent: object, written: string[] = []) => {
      const data = { sourceWrites: written.map((path) => ({ path })) };
      const result = withReadings(
        { content: [], structuredContent: data },
        [],
        sent,
      );
      const lines = (result.structuredContent as { aliasesApplied?: string[] })
        .aliasesApplied;
      return (lines ?? []).map((line) => line.split(" ")[0]);
    };
    expect(listed({ type: "req", properties })).toEqual([
      "properties.source",
      "properties.links",
      "properties.updated_at",
    ]);
    expect(listed({ type: "symbol", properties })).toEqual([
      "properties.source",
      "properties.updated_at",
    ]);
    // The path the write wrote is what the record says anyway.
    expect(
      listed({ type: "symbol", properties }, ["https://a.example"]),
    ).toEqual(["properties.updated_at"]);
    expect(listed({ type: "req", properties: { links: [] } })).toEqual([]);
    expect(listed(symbol)).toEqual([]);
    expect(listed({ type: "req", properties, dryRun: true })).toEqual([]);

    // Planned facts: kb_upsert writes them at once, kb_supersede on apply.
    const plannedFacts = [
      "fact",
      { type: "fact", properties: { links: ["x"] } },
    ];
    const planned = ["plannedFacts[1].properties.links"];
    expect(listed({ type: "req", plannedFacts })).toEqual(planned);
    expect(listed({ from: "REQ-a", plannedFacts })).toEqual([]);
    expect(
      listed({ from: "REQ-a", plannedFacts, approvedPlanHash: "h" }),
    ).toEqual(planned);
  });
});

describe("a flat review field beside several reviews", () => {
  // The retry keeps the reviews as sent, so it carries all that is left of the
  // input once the flat field is out of it: the conflict alone says it is not
  // ready.
  test("gives a retry that is not ready to send", async () => {
    const review = {
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      verdict: "changes",
      note: "the change keeps it",
    };
    const { result } = await prepare("kb_review_firm_edit", {
      reviews: [review, { ...review, symbol: "other" }],
      path: "src/a.ts",
    });
    expect(result.valid).toBe(false);
    if (!result.valid) expect(result.retryLossy).toBe(true);
  });
});

describe("a refusal never repeats a secret value", () => {
  test("names by its field a value secret only under that name", () => {
    const value = ["Zx9v", "Q2wE77"].join("");
    const json = JSON.stringify(value);
    expect(shownValue(value)).toBe(json);
    expect(shownValue(value, ["title"])).toBe(json);
    expect(shownValue(value, ["password", "value"])).toBe("<redacted>");
    expect(shownValue([{ password: value }])).toBe(
      '[{"password":"<redacted>"}]',
    );
    // JSON's escapes would hide a quoted value: the value itself is judged.
    expect(shownValue(`password: "${value}"`)).toBe(
      JSON.stringify('password: "<redacted>"'),
    );
    const line = leftOutLine({ properties: { password: value } }, {}, "");
    expect(line).toContain("properties.password = <redacted>");
    // A message that names it so already says it.
    expect(
      leftOutLine(
        { properties: { password: value } },
        {},
        "properties.password = <redacted>",
      ),
    ).toBeUndefined();
  });

  // Only the start of a long value is printed, so only its head is read.
  test("never prints a long value that starts with a secret", () => {
    const long = ["Zx9v", "Q2wE77"].join("").repeat(2000);
    expect(shownValue(long, ["password"])).toBe("<redacted>");
    const issued = ["ghp", "_", "a1B2c3D4".repeat(4)].join("");
    // Only the secret goes; the words beside it stay.
    expect(shownValue(`the key ${issued} of the pool`)).toBe(
      '"the key <redacted> of the pool"',
    );
    const past = `${"a ".repeat(10_000)}${issued}`;
    expect(shownValue(past)).toStartWith('"a a ');
    expect(shownValue(past)).not.toContain("ghp");
  });

  // Made here, so the file itself holds no key.
  const secret = `ghp_${"a1B2c3D4".repeat(4)}`;

  test("a value left out or given twice is named by its field alone", async () => {
    for (const input of [
      { statement: "Keys rotate.", surplus: secret },
      { statement: "Keys rotate.", why: "Audit.", rationale: secret },
    ]) {
      const { result } = await prepare("kb_record", input);
      expect(result.valid).toBe(false);
      if (result.valid) continue;
      expect(result.errors.join(" ")).not.toContain(secret);
      expect(result.errors.join(" ")).toContain("<redacted>");
    }
  });
});

describe("staged in some reviews beside the call's", () => {
  const one = { requirementId: "REQ-a", symbol: "one" };
  const two = { requirementId: "REQ-a", symbol: "two" };

  test("is a conflict when a review says otherwise", () => {
    const read = normalizeReviewInput({
      reviews: [{ ...one, staged: true }, two],
      staged: false,
    });
    expect(read.conflicts?.map((conflict) => conflict.path)).toEqual([
      ["staged"],
    ]);
  });

  test("is read once when it agrees", () => {
    const read = normalizeReviewInput({
      reviews: [{ ...one, staged: true }, two],
      staged: true,
    });
    expect(read.conflicts).toBeUndefined();
    expect(read.input).toEqual({ reviews: [one, two], staged: true });
  });

  test("says nothing about the others without the call's", () => {
    const sent = { reviews: [{ ...one, staged: true }, two] };
    const read = normalizeReviewInput(sent);
    expect(read.input).toEqual(sent);
  });
});
