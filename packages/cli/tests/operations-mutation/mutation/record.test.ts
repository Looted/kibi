import { describe, expect, test } from "bun:test";
import { KbRejection } from "../../../src/cli-errors.js";
import {
  ID_CHARS,
  ID_WORDS,
  MAX_TITLE,
  RECORD_FIELDS,
  type RecordInput,
  type ResolvedRecordInput,
  SAID_BY,
  assertRecordFields,
  freeRecordId,
  recordIdBase,
  recordTitle,
  recordUpsertPayload,
  statementKey,
} from "../../../src/operations/mutation/record.js";

const STATEMENT = "The quota page must list at most twenty client calls.";
const BASE: ResolvedRecordInput = {
  statement: STATEMENT,
  why: "Slow links time out on long call lists.",
  saidBy: "maintainer",
  quote: "keep the quota page to twenty calls",
  code: [{ file: "src/quota.ts", symbol: "capCalls" }],
};

function refusal(run: () => unknown): KbRejection {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(KbRejection);
    return error as KbRejection;
  }
  throw new Error("expected a refusal");
}

describe("kb_record input fields", () => {
  test("its own fields are the ten inputs and dryRun", () => {
    expect(RECORD_FIELDS).toEqual([
      "statement",
      "title",
      "why",
      "restsOn",
      "supersedes",
      "dropsReason",
      "saidBy",
      "quote",
      "code",
      "test",
      "dryRun",
    ]);
    expect(SAID_BY).toEqual(["user", "maintainer", "agent"]);
    expect(() =>
      assertRecordFields({ ...BASE, test: "TEST-x", dryRun: true }),
    ).not.toThrow();
  });

  test("a field of its own is never refused, nor an input without code", () => {
    expect(() => assertRecordFields({ statement: "s" })).not.toThrow();
    expect(() => assertRecordFields({ code: "not a list" })).not.toThrow();
  });

  test("a top-level field it does not take is refused, naming kb_upsert", () => {
    const error = refusal(() =>
      assertRecordFields({ ...BASE, relationships: [], properties: {} }),
    );
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.message).toBe(
      "kb_record does not take relationships, properties: it records a rule from its statement, title, why, restsOn, supersedes, dropsReason, saidBy, quote, code and test. Facts, relationships, proof contracts and other modeling go through kb_upsert.",
    );
    expect(error.issues).toEqual([
      { rule: "record_field_unsupported", field: "relationships" },
      { rule: "record_field_unsupported", field: "properties" },
    ]);
  });

  test("a field a code entry does not take is refused with the entry's index", () => {
    const error = refusal(() =>
      assertRecordFields({
        ...BASE,
        code: [
          { file: "a.ts", symbol: "a" },
          { file: "b.ts", symbol: "b", coveredBy: ["TEST-b"] },
        ],
      }),
    );
    expect(error.message).toStartWith(
      "kb_record does not take coveredBy in code[1]: it records",
    );
    expect(error.issues).toEqual([
      { rule: "record_field_unsupported", field: "coveredBy" },
    ]);
  });

  test("a reason sent inside properties is refused as kb_record's own", () => {
    const error = refusal(() =>
      assertRecordFields({ ...BASE, properties: { why: "too deep" } }),
    );
    expect(error.message).toStartWith("kb_record rejected: 'why' sent inside");
  });

  test("a code entry that is not an object has no fields to refuse", () => {
    expect(() => assertRecordFields({ code: [null, 7] })).not.toThrow();
  });
});

describe("kb_record title and id", () => {
  test("the title is the first sentence without its final stop", () => {
    expect(recordTitle(`  ${STATEMENT} It never pages.`)).toBe(
      "The quota page must list at most twenty client calls",
    );
    expect(recordTitle("Keys rotate yearly! Old ones expire.")).toBe(
      "Keys rotate yearly",
    );
    expect(recordTitle("Does it page? Yes.")).toBe("Does it page");
    expect(recordTitle("No stop at all")).toBe("No stop at all");
    expect(recordTitle("v1.2 is the floor")).toBe("v1.2 is the floor");
  });

  test("a title over the limit is shortened before a break, never at a word", () => {
    const exact = "a".repeat(MAX_TITLE);
    expect(MAX_TITLE).toBe(100);
    expect(recordTitle(exact)).toBe(exact);
    const rule = "Every signing key must be rotated each year";
    expect(recordTitle(`${rule}; ${"word ".repeat(30)}end.`)).toBe(rule);
    const whole = `${"word ".repeat(30)}end`;
    expect(recordTitle(`${whole}.`)).toBe(whole);
    expect(recordTitle(` ${"y".repeat(150)}`)).toBe("y".repeat(150));
  });

  test("the id is REQ- and the first six words that are not filler", () => {
    expect(ID_WORDS).toBe(6);
    expect(recordIdBase(STATEMENT)).toBe(
      "REQ-quota-page-list-most-twenty-client",
    );
    expect(
      recordIdBase(
        "A an and are as at be by for from in is it its must of on or shall should that the this to with keys rotate",
      ),
    ).toBe("REQ-keys-rotate");
    expect(recordIdBase("API_Keys v2 expire!")).toBe("REQ-api-keys-v2-expire");
    expect(recordIdBase("The — of")).toBe("REQ-rule");
    expect(recordIdBase("— …")).toBe("REQ-rule");
    // Long words are cut to 80 characters, never ending on a dash.
    expect(ID_CHARS).toBe(80);
    expect(recordIdBase(`${"x".repeat(300)} keys`)).toBe(
      `REQ-${"x".repeat(80)}`,
    );
    expect(recordIdBase(`${"y".repeat(79)} keys`)).toBe(
      `REQ-${"y".repeat(79)}`,
    );
  });

  test("the first free id is the base, else the base numbered from 2", async () => {
    const taken = new Set([
      "REQ-quota-page-list-most-twenty-client",
      "REQ-quota-page-list-most-twenty-client-2",
    ]);
    const asked: string[] = [];
    const id = await freeRecordId(STATEMENT, async (candidate) => {
      asked.push(candidate);
      return taken.has(candidate);
    });
    expect(id).toBe("REQ-quota-page-list-most-twenty-client-3");
    expect(asked).toEqual([
      "REQ-quota-page-list-most-twenty-client",
      "REQ-quota-page-list-most-twenty-client-2",
      "REQ-quota-page-list-most-twenty-client-3",
    ]);
    expect(await freeRecordId(STATEMENT, async () => false)).toBe(
      "REQ-quota-page-list-most-twenty-client",
    );
  });
});

describe("kb_record translates to one kb_upsert payload", () => {
  test("a title the caller passes is used, trimmed, instead of the derived one", () => {
    const payload = recordUpsertPayload(
      { ...BASE, title: "  Quota page call cap " },
      "REQ-x",
    );
    expect(payload.properties.title).toBe("Quota page call cap");
    expect(payload.document).toEqual({ body: `${STATEMENT}\n` });
  });

  test("forwards planned: true only for a planned code entry", () => {
    const payload = recordUpsertPayload(
      {
        ...BASE,
        code: [
          { file: "src/a.ts", symbol: "later", planned: true },
          { file: "src/a.ts", symbol: "now", planned: false },
        ],
      },
      "REQ-x",
    );
    expect(payload.implementedBy).toStrictEqual([
      { sourceFile: "src/a.ts", symbol: "later", planned: true },
      { sourceFile: "src/a.ts", symbol: "now" },
    ]);
  });

  test("a rule a maintainer stated is a firm requirement of human origin", () => {
    expect(recordUpsertPayload(BASE, "REQ-x")).toEqual({
      type: "req",
      id: "REQ-x",
      properties: {
        title: "The quota page must list at most twenty client calls",
        status: "open",
        firmness: "firm",
        origin: { kind: "human", ref: "keep the quota page to twenty calls" },
      },
      document: { body: `${STATEMENT}\n` },
      why: "Slow links time out on long call lists.",
      implementedBy: [{ sourceFile: "src/quota.ts", symbol: "capCalls" }],
    });
  });

  test("a rule a user stated is firm too; without a quote it has no origin.ref", () => {
    const payload = recordUpsertPayload(
      { ...BASE, saidBy: "user", quote: undefined },
      "REQ-x",
    );
    expect(payload.properties.firmness).toBe("firm");
    expect(payload.properties.origin).toStrictEqual({ kind: "human" });
  });

  test("a rule the agent chose is default with agent origin", () => {
    const payload = recordUpsertPayload(
      { ...BASE, saidBy: "agent", statement: `  ${STATEMENT}  ` },
      "REQ-x",
    );
    expect(payload.properties.firmness).toBe("default");
    expect(payload.properties.origin).toEqual({
      kind: "agent",
      ref: "keep the quota page to twenty calls",
    });
    expect(payload.document).toEqual({ body: `${STATEMENT}\n` });
  });

  test("what the rule rests on is recorded as rests_on; an empty list records that it rests on nothing", () => {
    expect(
      recordUpsertPayload(
        { ...BASE, restsOn: ["Nobody is in two organizations for now"] },
        "REQ-x",
      ).properties.rests_on,
    ).toEqual(["Nobody is in two organizations for now"]);
    expect(
      recordUpsertPayload({ ...BASE, restsOn: [] }, "REQ-x").properties
        .rests_on,
    ).toEqual([]);
    expect(recordUpsertPayload(BASE, "REQ-x").properties).not.toHaveProperty(
      "rests_on",
    );
    expect(() =>
      assertRecordFields({ ...BASE, restsOn: ["for now"] }),
    ).not.toThrow();
  });

  test("a test is the verified_by link and every symbol's covered_by link", () => {
    const payload = recordUpsertPayload(
      {
        ...BASE,
        code: [
          { file: "src/quota.ts", symbol: "capCalls" },
          { file: "src/page.ts", symbol: "render" },
        ],
        test: "TEST-quota-cap",
      },
      "REQ-x",
    );
    expect(payload.implementedBy).toEqual([
      {
        sourceFile: "src/quota.ts",
        symbol: "capCalls",
        coveredBy: ["TEST-quota-cap"],
      },
      {
        sourceFile: "src/page.ts",
        symbol: "render",
        coveredBy: ["TEST-quota-cap"],
      },
    ]);
    expect(payload.relationships).toEqual([
      { type: "verified_by", from: "REQ-x", to: "TEST-quota-cap" },
    ]);
  });

  test("a dropped reason and replaced requirements are carried into the payload", () => {
    const dropped = recordUpsertPayload(
      { ...BASE, dropsReason: "The cap is gone." },
      "REQ-x",
    );
    expect(dropped.dropsReason).toBe("The cap is gone.");
    expect(dropped).not.toHaveProperty("relationships");
    expect(recordUpsertPayload(BASE, "REQ-x")).not.toHaveProperty(
      "dropsReason",
    );
    expect(recordUpsertPayload(BASE, "REQ-x")).not.toHaveProperty(
      "relationships",
    );
    expect(
      recordUpsertPayload({ ...BASE, supersedes: [] }, "REQ-x"),
    ).not.toHaveProperty("relationships");

    const replacing = recordUpsertPayload(
      { ...BASE, supersedes: ["REQ-old", "REQ-older"] },
      "REQ-x",
    );
    expect(replacing.relationships).toStrictEqual([
      { type: "supersedes", from: "REQ-x", to: "REQ-old" },
      { type: "supersedes", from: "REQ-x", to: "REQ-older" },
    ]);
    const both = recordUpsertPayload(
      { ...BASE, supersedes: ["REQ-old"], test: "TEST-t" },
      "REQ-x",
    );
    expect(both.relationships).toStrictEqual([
      { type: "verified_by", from: "REQ-x", to: "TEST-t" },
      { type: "supersedes", from: "REQ-x", to: "REQ-old" },
    ]);
  });

  test("it never sets approved_by, and dryRun is not part of the payload", () => {
    const payload = recordUpsertPayload(
      { ...BASE, test: "TEST-t", dryRun: true },
      "REQ-x",
    );
    expect(JSON.stringify(payload)).not.toContain("approved_by");
    expect(payload).not.toHaveProperty("dryRun");
  });
});

describe("statementKey", () => {
  test("two writings of one rule differ in case, whitespace and closing periods only", () => {
    const key = statementKey("Keys rotate yearly");
    for (const text of [
      "Keys rotate yearly.",
      "  keys   ROTATE\nyearly. ",
      "keys rotate yearly...",
      "KEYS ROTATE YEARLY . ",
    ])
      expect(statementKey(text)).toBe(key);
    expect(statementKey("Keys rotate. Twice.")).toBe("keys rotate. twice");
    expect(statementKey("Keys rotate monthly.")).not.toBe(key);
    expect(statementKey(" . ")).toBe("");
  });
});
