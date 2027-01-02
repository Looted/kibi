import { describe, expect, test } from "bun:test";
import {
  RECORD_PLACEHOLDERS,
  codeEntryOfString,
  normalizeRecordInput,
  recordInputRecovery,
} from "../../../src/operations/mutation/record-input.js";

const BASE = { statement: "Keys rotate.", why: "Audit.", saidBy: "agent" };

function normalize(extra: Record<string, unknown>) {
  return normalizeRecordInput({ ...BASE, ...extra });
}

describe("codeEntryOfString", () => {
  test("a path is a file", () => {
    expect(codeEntryOfString("apps/x/y.ts")).toEqual({ file: "apps/x/y.ts" });
    expect(codeEntryOfString("  y.ts  ")).toEqual({ file: "y.ts" });
  });

  test("file#symbol and file:symbol name the declaration", () => {
    expect(codeEntryOfString("apps/x/y.ts#make")).toEqual({
      file: "apps/x/y.ts",
      symbol: "make",
    });
    expect(codeEntryOfString("apps/x/y.ts:Keys.rotate")).toEqual({
      file: "apps/x/y.ts",
      symbol: "Keys.rotate",
    });
    expect(codeEntryOfString("y.ts#$make_1")).toEqual({
      file: "y.ts",
      symbol: "$make_1",
    });
  });

  test("a line number after the separator is not a symbol, and is dropped", () => {
    for (const text of [
      "apps/y.ts:42",
      "apps/y.ts:42:7",
      "apps/y.ts:10-20",
      "apps/y.ts#L42",
      "apps/y.ts#L10-L20",
    ])
      expect(codeEntryOfString(text)).toEqual({ file: "apps/y.ts" });
  });

  test("a separator that does not follow a path leaves the text as the file", () => {
    expect(codeEntryOfString("note: make")).toEqual({ file: "note: make" });
    expect(codeEntryOfString("#make")).toEqual({ file: "#make" });
    expect(codeEntryOfString("a/b.ts#not a name")).toEqual({
      file: "a/b.ts#not a name",
    });
    // The last separator splits, and a path may hold an earlier one.
    expect(codeEntryOfString("a:b/c.ts#make")).toEqual({
      file: "a:b/c.ts",
      symbol: "make",
    });
  });
});

describe("normalizeRecordInput", () => {
  test("canonical input comes back unchanged with nothing applied", () => {
    const raw = {
      ...BASE,
      saidBy: "user",
      quote: "words",
      code: [{ file: "a.ts", symbol: "x" }],
      restsOn: ["a"],
      test: "TEST-x",
      dryRun: true,
    };
    const result = normalizeRecordInput(raw);
    expect(result.input).toEqual(raw);
    expect(result.input).not.toBe(raw);
    expect(result.applied).toEqual([]);
  });

  test("the caller's input is never changed", () => {
    const raw = { ...BASE, type: "req", code: "a.ts#x" };
    normalizeRecordInput(raw);
    expect(raw).toEqual({ ...BASE, type: "req", code: "a.ts#x" });
  });

  test("type and tags are ignored: Kibi derives them", () => {
    const result = normalize({ type: "req", tags: ["a"] });
    expect(result.input).toEqual(BASE);
    expect(result.applied).toEqual(["type, tags ignored: Kibi derives it"]);
    expect(normalize({ type: "requirement" }).input).toEqual(BASE);
    expect(normalize({ tags: ["a"] }).applied).toEqual([
      "tags ignored: Kibi derives it",
    ]);
    // Another type is a different record, which kb_record does not take.
    expect(normalize({ type: "fact" }).input).toEqual({
      ...BASE,
      type: "fact",
    });
  });

  test("a title is kept, and a blank one is left out", () => {
    const named = normalize({ title: "Keys rotate" });
    expect(named.input).toEqual({ ...BASE, title: "Keys rotate" });
    expect(named.applied).toEqual([]);
    const blank = normalize({ title: "  " });
    expect(blank.input).toEqual(BASE);
    expect(blank.applied).toEqual(["title ignored: it is blank"]);
  });

  test("rationale is why when why is not given", () => {
    const raw = { statement: "S.", rationale: "Because.", saidBy: "agent" };
    const result = normalizeRecordInput(raw);
    expect(result.input).toEqual({
      statement: "S.",
      why: "Because.",
      saidBy: "agent",
    });
    expect(result.applied).toEqual(["rationale read as why"]);
  });

  test("rationale beside the same why is dropped, beside another why both are named", () => {
    const same = normalize({ rationale: "Audit." });
    expect(same.input).toEqual(BASE);
    expect(same.applied).toEqual(["rationale dropped: why says it"]);
    const conflict = normalize({ rationale: "Other." });
    expect(conflict.conflicts?.[0]?.message).toBe(
      'why and rationale name the same field with different values: send why once. Given: why = "Audit."; rationale = "Other.".',
    );
    expect(conflict.applied).toEqual([]);
    // A key holding undefined is not sent.
    expect(
      normalizeRecordInput({
        statement: "S.",
        why: undefined,
        rationale: "Because.",
        saidBy: "agent",
      }).input,
    ).toEqual({ statement: "S.", why: "Because.", saidBy: "agent" });
  });

  test("a reason sent inside properties is read from the top level", () => {
    const moved = normalizeRecordInput({
      statement: "S.",
      properties: { why: "Warehouse boxes fit three items." },
      saidBy: "agent",
    });
    expect(moved.input).toEqual({
      statement: "S.",
      why: "Warehouse boxes fit three items.",
      saidBy: "agent",
    });
    expect(moved.applied).toEqual(["properties.why read as why"]);
    // Other properties stay for the refusal that names them.
    const mixed = normalizeRecordInput({
      statement: "S.",
      properties: {
        dropsReason: "it is gone",
        drops_reason: "it is gone",
        tag: 1,
      },
      why: "Audit.",
      saidBy: "agent",
    });
    expect(mixed.input).toEqual({
      statement: "S.",
      properties: { tag: 1 },
      why: "Audit.",
      dropsReason: "it is gone",
      saidBy: "agent",
    });
    expect(mixed.applied).toEqual([
      "properties.dropsReason read as dropsReason",
      "properties.drops_reason dropped: properties.dropsReason says it",
    ]);
  });

  test("a reason in properties beside another at the top level is named with it", () => {
    const raw = {
      statement: "S.",
      properties: { why: "Other." },
      why: "Audit.",
      saidBy: "agent",
    };
    const result = normalizeRecordInput(raw);
    expect(result.conflicts?.[0]?.message).toBe(
      'why and properties.why name the same field with different values: send why once. Given: why = "Audit."; properties.why = "Other.".',
    );
    // The caller's own object is not changed.
    expect(raw.properties).toEqual({ why: "Other." });
    // The same reason in both places is said once.
    expect(
      normalizeRecordInput({ ...raw, properties: { why: "Audit." } }).input,
    ).toEqual({ statement: "S.", why: "Audit.", saidBy: "agent" });
    // An empty properties object is left for the schema.
    expect(
      normalizeRecordInput({ ...raw, properties: {} }).input,
    ).toHaveProperty("properties");
    // properties that is no object is the schema's to refuse.
    expect(normalizeRecordInput({ ...raw, properties: "why" }).input).toEqual({
      ...raw,
      properties: "why",
    });
  });

  test("code given as a string or an object is a list of one", () => {
    const text = normalize({ code: "src/a.ts#make" });
    expect(text.input.code).toEqual([{ file: "src/a.ts", symbol: "make" }]);
    expect(text.applied).toEqual([
      "code: one entry read as a list of one",
      'code[0]: "src/a.ts#make" read as {file, symbol}',
    ]);
    const path = normalize({ code: "src/a.ts" });
    expect(path.input.code).toEqual([{ file: "src/a.ts" }]);
    expect(path.applied).toContain('code[0]: "src/a.ts" read as {file}');
    const object = normalize({ code: { file: "a.ts", symbol: "x" } });
    expect(object.input.code).toEqual([{ file: "a.ts", symbol: "x" }]);
    expect(object.applied).toEqual(["code: one entry read as a list of one"]);
  });

  test("a list takes strings and objects together", () => {
    const result = normalize({
      code: ["a.ts#x", { file: "b.ts", symbol: "y" }, { file: "c.ts" }, 7],
    });
    expect(result.input.code).toEqual([
      { file: "a.ts", symbol: "x" },
      { file: "b.ts", symbol: "y" },
      { file: "c.ts" },
      7,
    ]);
    expect(result.applied).toEqual([
      'code[0]: "a.ts#x" read as {file, symbol}',
    ]);
  });

  test("a code value that is neither is left for the schema", () => {
    expect(normalize({ code: 7 }).input.code).toBe(7);
    expect(normalize({ code: null }).input.code).toBeNull();
    expect(normalize({ code: 7 }).applied).toEqual([]);
  });

  test("sourceFile or path is the file when the file is named once", () => {
    const result = normalize({
      code: [
        { sourceFile: "a.ts", symbol: "x" },
        { path: "b.ts", symbol: "y" },
      ],
    });
    expect(result.input.code).toEqual([
      { file: "a.ts", symbol: "x" },
      { file: "b.ts", symbol: "y" },
    ]);
    expect(result.applied).toEqual([
      "code[0]: sourceFile read as file",
      "code[1]: path read as file",
    ]);
  });

  test("copies of one path are the file, read once", () => {
    const result = normalize({
      code: [
        { file: "a.ts", sourceFile: "a.ts", path: "a.ts", symbol: "x" },
        { sourceFile: "b.ts", path: "b.ts" },
        { file: "c.ts", path: "c.ts" },
      ],
    });
    expect(result.input.code).toEqual([
      { file: "a.ts", symbol: "x" },
      { file: "b.ts" },
      { file: "c.ts" },
    ]);
    expect(result.applied).toEqual([
      "code[0].sourceFile dropped: code[0].file says it",
      "code[0].path dropped: code[0].file says it",
      "code[1]: sourceFile read as file",
      "code[1].path dropped: code[1].sourceFile says it",
      "code[2].path dropped: code[2].file says it",
    ]);
    expect(result.conflicts).toBeUndefined();
  });

  test("names that give different files are refused, naming each", () => {
    for (const [entry, message] of [
      [
        { file: "a.ts", sourceFile: "b.ts" },
        'code[0].file and code[0].sourceFile name the same field with different values: send code[0].file once. Given: code[0].file = "a.ts"; code[0].sourceFile = "b.ts".',
      ],
      [
        { sourceFile: "a.ts", path: "b.ts" },
        'code[0].sourceFile and code[0].path name the same field with different values: send code[0].file once. Given: code[0].sourceFile = "a.ts"; code[0].path = "b.ts".',
      ],
      [
        { file: "a.ts", sourceFile: "a.ts", path: 7 },
        'code[0].file and code[0].sourceFile and code[0].path name the same field with different values: send code[0].file once. Given: code[0].file = "a.ts"; code[0].sourceFile = "a.ts"; code[0].path = 7.',
      ],
    ] as const) {
      const result = normalize({ code: [entry] });
      expect(result.conflicts).toEqual([
        { path: ["code", "0", "file"], message, given: expect.any(Array) },
      ]);
      expect(result.applied).toEqual([]);
    }
  });

  test("an empty or misshapen file is left for the schema", () => {
    for (const entry of [
      { sourceFile: "", symbol: "x" },
      { file: 7, sourceFile: 7 },
      { file: "a.ts", symbol: "x" },
      { sourceFile: 7, symbol: "x" },
      { symbol: "x" },
    ]) {
      const result = normalize({ code: [entry] });
      expect(result.input.code).toEqual([entry]);
      expect(result.applied).toEqual([]);
    }
  });

  test("origin.ref is the quote, and origin.kind human a user", () => {
    const result = normalize({
      saidBy: undefined,
      origin: { kind: "human", ref: "their words" },
    });
    expect(result.input).toEqual({
      statement: BASE.statement,
      why: BASE.why,
      saidBy: "user",
      quote: "their words",
    });
    expect(result.input).not.toHaveProperty("origin");
    expect(result.applied).toEqual([
      "origin.kind human read as saidBy user (a maintainer records the same requirement)",
      "origin.ref read as quote",
    ]);
  });

  test("origin.kind agent is the agent, and origin.ref alone is the quote", () => {
    const agent = normalize({ saidBy: undefined, origin: { kind: "agent" } });
    expect(agent.input.saidBy).toBe("agent");
    expect(agent.applied).toEqual(["origin.kind agent read as saidBy agent"]);
    const ref = normalize({ saidBy: "user", origin: { ref: "words" } });
    expect(ref.input).toMatchObject({ saidBy: "user", quote: "words" });
    expect(ref.applied).toEqual(["origin.ref read as quote"]);
  });

  test("origin that repeats saidBy and quote is dropped", () => {
    const result = normalize({
      saidBy: "maintainer",
      quote: "words",
      origin: { kind: "human", ref: "words" },
    });
    expect(result.input).toEqual({
      ...BASE,
      saidBy: "maintainer",
      quote: "words",
    });
    expect(result.applied).toEqual([
      "origin.kind dropped: saidBy says it",
      "origin.ref dropped: quote says it",
    ]);
    expect(normalize({ origin: { kind: "agent" } }).applied).toEqual([
      "origin.kind dropped: saidBy says it",
    ]);
  });

  test("an origin that disagrees with the canonical fields is named with them", () => {
    for (const [extra, names] of [
      [{ origin: { kind: "human" } }, "saidBy and origin.kind"],
      [{ saidBy: "user", origin: { kind: "agent" } }, "saidBy and origin.kind"],
      [
        { saidBy: "user", quote: "a", origin: { ref: "b" } },
        "quote and origin.ref",
      ],
    ] as const) {
      expect(normalize(extra).conflicts?.[0]?.message).toStartWith(
        `${names} name the same field with different values`,
      );
    }
  });

  test("an origin Kibi cannot read is left for the schema", () => {
    for (const extra of [
      { saidBy: "user", origin: { kind: "human", approved_by: "x" } },
      { saidBy: "user", origin: { ref: " " } },
      { saidBy: "user", origin: { kind: "robot" } },
      { saidBy: 7, origin: { kind: "human" } },
      { origin: "human" },
    ]) {
      const result = normalize(extra);
      expect(result.input.origin).toEqual(extra.origin);
      expect(result.applied).toEqual([]);
      expect(result.conflicts).toBeUndefined();
    }
  });

  test("firmness is dropped only when saidBy already says it", () => {
    const firm = normalize({ saidBy: "user", quote: "w", firmness: "firm" });
    expect(firm.input).not.toHaveProperty("firmness");
    expect(firm.applied).toEqual([
      "firmness firm dropped: saidBy user records it",
    ]);
    expect(normalize({ firmness: "default" }).input).not.toHaveProperty(
      "firmness",
    );
    for (const extra of [
      { firmness: "firm" },
      { saidBy: "user", firmness: "default" },
      { firmness: "exploratory" },
      { saidBy: undefined, firmness: "firm" },
    ]) {
      const result = normalize(extra);
      expect(result.input.firmness).toBe(extra.firmness);
      expect(result.applied).toEqual([]);
    }
  });

  test("origin.kind and firmness together settle saidBy once", () => {
    const result = normalize({
      saidBy: undefined,
      quote: "w",
      firmness: "firm",
      origin: { kind: "human" },
    });
    expect(result.input).toMatchObject({ saidBy: "user", quote: "w" });
    expect(result.input).not.toHaveProperty("firmness");
    expect(result.input).not.toHaveProperty("origin");
  });
});

describe("recordInputRecovery", () => {
  test("it normalizes and names what the caller supplies", () => {
    expect(recordInputRecovery.normalize).toBe(normalizeRecordInput);
    expect(recordInputRecovery.placeholders).toBe(RECORD_PLACEHOLDERS);
    expect(Object.keys(RECORD_PLACEHOLDERS).sort()).toEqual([
      "code",
      "file",
      "quote",
      "saidBy",
      "statement",
      "symbol",
      "why",
    ]);
  });
});
