import { describe, expect, test } from "bun:test";
import { normalizeDeleteInput } from "../../src/operations/mutation/delete-input.js";
import { normalizeUpsertInput } from "../../src/operations/mutation/upsert-input.js";
import { normalizeSupersedeInput } from "../../src/operations/supersede/input.js";
import {
  leaveOutDerived,
  readingOf,
  retryLine,
} from "../../src/public/operations/input-forms.js";
import {
  type RetryAction,
  retryAction,
} from "../../src/public/operations/input-recovery.js";
import { normalizeReviewInput } from "../../src/public/operations/review-input.js";

type Json = Record<string, unknown>;

const ROW = { type: "implements", from: "SYM-a", to: "REQ-a" };
const SENT_BACK = {
  created_at: "2026-01-01T00:00:00Z",
  created_by: "kibi",
  source: "src/a.ts",
  id: "rel-1",
};
const IGNORED = (at: string) =>
  Object.keys(SENT_BACK).map(
    (field) => `${at}.${field} ignored: Kibi derives it`,
  );

describe("fields Kibi derives, sent back", () => {
  test("only the named fields of the object at the path are left out", () => {
    const reading = readingOf({ properties: { sourceLine: 3, title: "t" } });
    leaveOutDerived(reading, ["properties"], ["sourceLine", "sourceColumn"]);
    expect(reading.input).toEqual({ properties: { title: "t" } });
    expect(reading.applied).toEqual([
      "properties.sourceLine ignored: Kibi derives it",
    ]);
    leaveOutDerived(reading, ["absent"], ["title"]);
    expect(reading.applied).toHaveLength(1);
  });

  test("every relationship list leaves them out of rows naming both ends", () => {
    const rows = [{ ...ROW, ...SENT_BACK }];
    const input = {
      type: "symbol",
      id: "SYM-a",
      relationships: rows,
      removeRelationships: structuredClone(rows),
    };
    const upsert = normalizeUpsertInput(input);
    expect(upsert.input.relationships).toEqual([ROW]);
    expect(upsert.input.removeRelationships).toEqual([ROW]);
    // kb_upsert records these three itself, so a row without the id Kibi
    // returned it with keeps them.
    const { id: _id, ...stated } = SENT_BACK;
    const kept = normalizeUpsertInput({
      ...input,
      relationships: [{ ...ROW, ...stated }],
      removeRelationships: [],
    });
    expect(kept.input.relationships).toEqual([{ ...ROW, ...stated }]);
    expect(kept.applied).toEqual([]);
    expect(upsert.applied).toEqual([
      ...IGNORED("relationships[0]"),
      ...IGNORED("removeRelationships[0]"),
    ]);
    // The caller's input is left as sent.
    expect(input.relationships[0]).toEqual({ ...ROW, ...SENT_BACK });

    const deleted = normalizeDeleteInput({
      relationships: structuredClone(rows),
    });
    expect(deleted.input.relationships).toEqual([ROW]);
    expect(deleted.applied).toEqual(IGNORED("relationships[0]"));

    const superseded = normalizeSupersedeInput({ keep: structuredClone(rows) });
    expect(superseded.input.keep).toEqual([ROW]);
    expect(superseded.applied).toEqual(IGNORED("keep[0]"));
  });

  test("a row's source never stands in for an end it leaves out", () => {
    for (const row of [
      { type: "implements", to: "REQ-a", source: "SYM-b" },
      { type: "implements", from: "SYM-b", source: "SYM-b" },
      { type: "implements", from: 1, to: "REQ-a", source: "SYM-b" },
      null,
    ]) {
      const result = normalizeUpsertInput({
        type: "symbol",
        id: "SYM-a",
        relationships: [row],
      });
      expect(result.input.relationships).toEqual([row]);
      expect(result.applied).toEqual([]);
    }
  });

  test("symbol coordinates are left out of a symbol, and of nothing else", () => {
    const properties = {
      title: "a",
      sourceLine: 1,
      sourceColumn: 0,
      sourceEndLine: 2,
      sourceEndColumn: 1,
    };
    const symbol = normalizeUpsertInput({
      type: "symbol",
      id: "SYM-a",
      properties,
    });
    expect(symbol.input.properties).toEqual({ title: "a" });
    expect(symbol.applied).toHaveLength(4);
    const fact = normalizeUpsertInput({ type: "fact", id: "F-a", properties });
    expect(fact.input.properties).toEqual(properties);
  });
});

describe("staged inside each review", () => {
  const review = { requirementId: "REQ-a", verdict: "keeps" };

  test("reviews that all agree give the call its staged", () => {
    const result = normalizeReviewInput({
      reviews: [
        { ...review, staged: true },
        { ...review, staged: true },
      ],
    });
    expect(result.conflicts).toBeUndefined();
    expect(result.input).toEqual({ reviews: [review, review], staged: true });
  });

  test("reviews that disagree, or a call that does, are refused", () => {
    for (const input of [
      {
        reviews: [
          { ...review, staged: true },
          { ...review, staged: false },
        ],
      },
      { staged: false, reviews: [{ ...review, staged: true }] },
    ])
      expect(normalizeReviewInput(input).conflicts).toHaveLength(1);
  });

  test("a staged only some reviews carry, or that is no boolean, is left as sent", () => {
    for (const reviews of [
      [{ ...review, staged: true }, review],
      [{ ...review, staged: "true" }],
      [null],
      "REQ-a",
    ]) {
      const result = normalizeReviewInput({ reviews });
      expect(result.input.staged).toBeUndefined();
      expect(result.input.reviews).toEqual(reviews);
    }
  });
});

describe("the retry line of a refusal", () => {
  const retry = (input: Json, partial = false) =>
    retryAction("kb_x", input, "why", partial) as RetryAction;
  const line = (sent: Json, input: Json) =>
    retryLine("kb_x", sent, retry(input));

  test("says what to set and what to leave out", () => {
    expect(
      line(
        { a: 1, extra: true, rows: [{ b: "x", c: 2 }] },
        { a: 2, rows: [{ b: "x" }] },
      ),
    ).toBe(
      "Retry: send the same input with a = 2 and without extra, rows[0].c.",
    );
    expect(line({ a: 1 }, { a: 1, b: "y" })).toBe(
      'Retry: send the same input with b = "y".',
    );
    expect(line({ a: 1, b: 2 }, { a: 1 })).toBe(
      "Retry: send the same input without b.",
    );
  });

  test("a list of another length is said whole", () => {
    expect(line({ rows: [1, 2] }, { rows: [1] })).toBe(
      "Retry: send the same input with rows = [1].",
    );
    expect(line({ rows: { a: 1 } }, { rows: [1] })).toBe(
      "Retry: send the same input with rows = [1].",
    );
  });

  test("says nothing unless sending it is all there is to do", () => {
    expect(retryLine("kb_x", {}, undefined)).toBeUndefined();
    expect(retryLine("kb_y", {}, retry({ a: 1 }))).toBeUndefined();
    expect(retryLine("kb_x", {}, retry({ a: 1 }, true))).toBeUndefined();
    expect(line({ a: 1 }, { a: 1 })).toBeUndefined();
    expect(line({}, { why: "<why>" })).toBeUndefined();
    expect(line({}, { rows: [{ why: "<why>" }] })).toBeUndefined();
  });

  test("never repeats long text", () => {
    const value = "v".repeat(198);
    expect(line({}, { a: value })).toBe(
      `Retry: send the same input with a = "${value}".`,
    );
    expect(line({}, { a: `${value}v` })).toBeUndefined();
    const most = "v".repeat(180);
    expect(line({}, { a: most, b: most, c: most })).toBeDefined();
    expect(line({}, { a: most, b: most, c: most, d: most })).toBeUndefined();
  });

  test("a retry carries partial only when it is", () => {
    expect(retry({})).toEqual({ operation: "kb_x", input: {}, reason: "why" });
    expect(retry({}, true).partial).toBe(true);
  });
});
