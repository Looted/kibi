import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  codeContradictionPath,
  parseCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import type { CodeContradiction } from "@getkibi/agent-core/code-contradictions";
import type { CodeHistory } from "@getkibi/agent-core/code-drift";
import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  type FirmEditReceipt,
  firmEditCodeHash,
  firmEditFileHash,
  firmEditLegacyReceiptPath,
  firmEditReceiptMismatch,
  firmEditReceiptPath,
  firmEditStatementHash,
  firmEditStatementVersion,
} from "@getkibi/agent-core/firm-edit-review";
import * as repositoryFiles from "@getkibi/agent-core/git-repository-files";
import type { IndexedSymbol } from "@getkibi/agent-core/knowledge-index";
import { KbRejection } from "../../../src/cli-errors.js";
import type { ExtractionResult } from "../../../src/extractors/markdown.js";
import { createFirmEditGateDiagnostics } from "../../../src/public/impact/firm-edit-gate.js";
import { symbolImportsHash } from "../../../src/public/impact/import-bindings.js";
import {
  type FirmEditReviewEntry,
  type ReviewFirmEditDeps,
  conflictHistories,
  executeReviewFirmEdit,
  headLines,
  inDoubtMessage,
  missingReasonSteps,
  privateDeclarationLines,
  refuseUnansweredConflict,
  unattestedKeepsMessage,
} from "../../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../../src/public/operations/types.js";
import type { ExtractedSymbol } from "../../../src/traceability/symbol-extract.js";

const roots: string[] = [];
const spies: Array<{ mockRestore(): void }> = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
  for (const root of roots.splice(0))
    fs.rmSync(root, { recursive: true, force: true });
});

const STATEMENT = "API keys must expire ninety days after they are created.";
const VERSION = firmEditStatementVersion(STATEMENT);
const SOURCE = [
  "export function expireKey(at: number, now: number): boolean {",
  "  return now - at > 90;",
  "}",
  "",
].join("\n");

function write(root: string, file: string, content: string): void {
  fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  fs.writeFileSync(path.join(root, file), content);
}

function requirementText(id: string, statement = STATEMENT): string {
  return `---\nid: ${id}\ntitle: API keys expire\nstatus: open\nsemantic_text: ${statement}\n---\n\n${statement}\n\n## Context\n\nKeys that never expire stay valid after their holder leaves.\n`;
}

function workspace(source = SOURCE): string {
  const root = fs.mkdtempSync(path.join(tmpdir(), "kibi-firm-edit-spans-"));
  roots.push(root);
  write(
    root,
    ".kb/requirements/REQ-key-expiry.md",
    requirementText("REQ-key-expiry"),
  );
  write(root, ".kb/requirements/REQ-other.md", requirementText("REQ-other"));
  write(root, "src/keys.ts", source);
  return root;
}

function symbol(
  name: string,
  startLine: number,
  endLine: number,
  reqLinks: string[],
  file = "src/keys.ts",
): ExtractedSymbol {
  return {
    id: `SYM-${name}`,
    name,
    kind: "function",
    role: "behavioral",
    location: { file, startLine, endLine },
    hunkRanges: [],
    reqLinks,
  };
}

const baseDeps: ReviewFirmEditDeps = {
  symbolsOf: async () => [symbol("expireKey", 1, 3, ["REQ-key-expiry"])],
  readStaged: () => undefined,
  indexedSymbols: () => [],
  headKnowledge: () => [],
  readHead: () => undefined,
  changedGate: async () => ({
    exitCode: 0,
    stdout: JSON.stringify({ structuredContent: { messages: [] } }),
  }),
  now: () => new Date("2026-11-16T10:00:00.000Z"),
};

const context = (root: string) => ({ workspaceRoot: root }) as OperationContext;

function entry(extra: Partial<FirmEditReviewEntry> = {}): FirmEditReviewEntry {
  return {
    requirementId: "REQ-key-expiry",
    sourceFile: "src/keys.ts",
    symbol: "expireKey",
    verdict: "keeps",
    note: "Still ninety days.",
    statementVersion: VERSION,
    ...extra,
  };
}

type Receipt = Record<string, unknown>;

async function receipts(
  root: string,
  reviews: FirmEditReviewEntry[],
  deps: ReviewFirmEditDeps = baseDeps,
): Promise<Receipt[]> {
  const result = await executeReviewFirmEdit({ reviews }, context(root), deps);
  return (result.structuredContent as { receipts: Receipt[] }).receipts;
}

async function refusal(
  root: string,
  reviews: FirmEditReviewEntry[],
  deps: ReviewFirmEditDeps = baseDeps,
): Promise<string> {
  try {
    await executeReviewFirmEdit({ reviews }, context(root), deps);
  } catch (error) {
    expect(error).toBeInstanceOf(KbRejection);
    return (error as KbRejection).message;
  }
  throw new Error("expected a refusal");
}

describe("privateDeclarationLines", () => {
  test("a declaration ends at the closing bracket at the start of a line", () => {
    expect(
      privateDeclarationLines(
        ["function f() {", "  call(1);", "}", "const next = 1;"].join("\n"),
        "f",
      ),
    ).toEqual({ startLine: 1, endLine: 3 });
    expect(
      privateDeclarationLines(
        ["const a = 0;", "const xs = [", "  1,", "];", "const b = 1;"].join(
          "\n",
        ),
        "xs",
      ),
    ).toEqual({ startLine: 2, endLine: 4 });
    expect(
      privateDeclarationLines(
        ["const f = g(", "  1,", ")", "const b = 1;"].join("\n"),
        "f",
      ),
    ).toEqual({ startLine: 1, endLine: 3 });
  });

  test("a body line that merely holds a bracket does not end it", () => {
    expect(
      privateDeclarationLines(
        ["function f() {", "  call(1);", "  return [1];", "}"].join("\n"),
        "f",
      ),
    ).toEqual({ startLine: 1, endLine: 4 });
  });

  test("an unindented line that is no closing bracket ends it before itself", () => {
    expect(
      privateDeclarationLines("const a = 1;\nconst b = 2;\n", "a"),
    ).toEqual({ startLine: 1, endLine: 1 });
    expect(
      privateDeclarationLines(
        ["class K {", "  a = 1;", "", "  b = 2;", "", "const z = 1;"].join(
          "\n",
        ),
        "K",
      ),
    ).toEqual({ startLine: 1, endLine: 4 });
  });

  test("blank lines inside a declaration count, trailing ones do not", () => {
    expect(
      privateDeclarationLines(
        ["function f() {", "  a;", "", "  b;", "}"].join("\n"),
        "f",
      ),
    ).toEqual({ startLine: 1, endLine: 5 });
    expect(
      privateDeclarationLines(
        ["function f() {", "  a;", "", "   ", "const next = 1;"].join("\n"),
        "f",
      ),
    ).toEqual({ startLine: 1, endLine: 2 });
  });

  test("a declaration on the last line ends there", () => {
    expect(privateDeclarationLines("const a = 1;", "a")).toEqual({
      startLine: 1,
      endLine: 1,
    });
    expect(
      privateDeclarationLines("let n = 0;\nfunction f() {\n  a;", "f"),
    ).toEqual({ startLine: 2, endLine: 3 });
  });

  test("reads Windows line ends", () => {
    expect(
      privateDeclarationLines(
        "const a = 1;\r\nfunction f() {\r\n  a;\r\n}\r\n",
        "f",
      ),
    ).toEqual({ startLine: 2, endLine: 4 });
  });

  test("finds functions, generators, classes, const and let, and only those", () => {
    for (const [line, name] of [
      ["function plain() {", "plain"],
      ["async function later() {", "later"],
      ["function* gen() {", "gen"],
      ["async  function  *  spaced() {", "spaced"],
      ["class Box {", "Box"],
      ["abstract class Base {", "Base"],
      ["const value = 1;", "value"],
      ["let counter = 1;", "counter"],
    ] as const)
      expect(privateDeclarationLines(`${line}\n`, name)).toEqual({
        startLine: 1,
        endLine: 1,
      });
    for (const line of [
      "export function plain() {",
      "var plain = 1;",
      "  function plain() {",
      "// function plain",
      "type plain = 1;",
    ])
      expect(privateDeclarationLines(`${line}\n`, "plain")).toBeUndefined();
  });

  test("a name is matched whole, with its special characters taken literally", () => {
    expect(privateDeclarationLines("const keyed = 1;", "key")).toBeUndefined();
    expect(privateDeclarationLines("const key$ = 1;", "key")).toBeUndefined();
    expect(privateDeclarationLines("const key_2 = 1;", "key")).toBeUndefined();
    expect(privateDeclarationLines("const $cost = 1;", "$cost")).toEqual({
      startLine: 1,
      endLine: 1,
    });
    expect(privateDeclarationLines("const aXb = 1;", "a.b")).toBeUndefined();
    expect(privateDeclarationLines("const a.b = 1;", "a.b")).toEqual({
      startLine: 1,
      endLine: 1,
    });
    expect(privateDeclarationLines("const x = 1;", "")).toBeUndefined();
  });
});

describe("headLines", () => {
  const HEAD = ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j"].join("\n");
  const code = { startLine: 20, endLine: 30 };

  function lines(
    options: {
      head?: string | undefined;
      declared?: ExtractedSymbol[];
      indexed?: Array<Partial<IndexedSymbol>>;
      code?: { startLine: number; endLine: number };
      content?: string | undefined;
    } = {},
  ) {
    return headLines({
      workspaceRoot: "/ws",
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      name: "expireKey",
      content: "content" in options ? options.content : "x\ny\nz",
      code: { codeHash: "h", ...(options.code ?? code) },
      deps: {
        ...baseDeps,
        readHead: () => ("head" in options ? options.head : HEAD),
        symbolsOf: async () => options.declared ?? [],
        indexedSymbols: () =>
          (options.indexed ?? []).map((row) => ({
            id: "SYM-x",
            title: "expireKey",
            implements: ["REQ-key-expiry"],
            coveredBy: [],
            executableFor: [],
            ...row,
          })),
      },
    });
  }

  test("is the code's own lines when HEAD cannot be read", async () => {
    expect(await lines({ head: undefined })).toEqual(code);
  });

  test("is the lines of the declaration of that name at HEAD", async () => {
    const other = symbol("other", 1, 2, ["REQ-key-expiry"]);
    const named = symbol("expireKey", 4, 8, []);
    expect(await lines({ declared: [other, named] })).toEqual({
      startLine: 4,
      endLine: 8,
    });
  });

  test("prefers the declaration of that name that implements the requirement", async () => {
    const first = symbol("expireKey", 1, 2, []);
    const second = symbol("expireKey", 5, 9, ["REQ-key-expiry"]);
    expect(await lines({ declared: [first, second] })).toEqual({
      startLine: 5,
      endLine: 9,
    });
    expect(
      await lines({
        declared: [first, symbol("expireKey", 5, 9, ["REQ-other"])],
      }),
    ).toEqual({ startLine: 1, endLine: 2 });
  });

  test("finds a module-private declaration in HEAD's text", async () => {
    const head = [
      "const a = 1;",
      "function expireKey() {",
      "  go();",
      "}",
      "",
    ].join("\n");
    expect(await lines({ head })).toEqual({ startLine: 2, endLine: 4 });
  });

  test("falls back on the span the knowledge index stores", async () => {
    const stored = async (row: Partial<IndexedSymbol>) =>
      lines({ indexed: [row] });
    const none = { startLine: 0, endLine: 0 };
    expect(await stored({ line: 3, endLine: 5 })).toEqual({
      startLine: 3,
      endLine: 5,
    });
    expect(await stored({ line: 1, endLine: 1 })).toEqual({
      startLine: 1,
      endLine: 1,
    });
    expect(await stored({ line: 7, endLine: 10 })).toEqual({
      startLine: 7,
      endLine: 10,
    });
    expect(await stored({ title: "other", line: 3, endLine: 5 })).toEqual(none);
    expect(
      await stored({ implements: ["REQ-other"], line: 3, endLine: 5 }),
    ).toEqual(none);
    expect(await stored({ endLine: 5 })).toEqual(none);
    expect(await stored({ line: 3 })).toEqual(none);
    expect(await stored({ line: 0, endLine: 5 })).toEqual(none);
    expect(await stored({ line: 5, endLine: 4 })).toEqual(none);
    expect(await stored({ line: 3, endLine: 11 })).toEqual(none);
  });

  test("takes the first stored span that fits", async () => {
    expect(
      await lines({
        indexed: [
          { title: "other", line: 1, endLine: 2 },
          { line: 3, endLine: 5 },
          { line: 6, endLine: 8 },
        ],
      }),
    ).toEqual({ startLine: 3, endLine: 5 });
  });

  test("a record no declaration matches stands for the whole file at HEAD", async () => {
    expect(
      await lines({ code: { startLine: 1, endLine: 3 }, content: "x\ny\nz" }),
    ).toEqual({ startLine: 1, endLine: 10 });
    expect(
      await lines({
        code: { startLine: 1, endLine: 3 },
        content: "x\r\ny\r\nz",
        head: "a\nb\nc\nd",
      }),
    ).toEqual({ startLine: 1, endLine: 4 });
  });

  test("a span that is not the whole file has no lines at HEAD", async () => {
    const none = { startLine: 0, endLine: 0 };
    expect(
      await lines({ code: { startLine: 2, endLine: 3 }, content: "x\ny\nz" }),
    ).toEqual(none);
    expect(
      await lines({ code: { startLine: 1, endLine: 2 }, content: "x\ny\nz" }),
    ).toEqual(none);
    expect(
      await lines({
        code: { startLine: 2, endLine: 3 },
        content: "x\ny\nz\nw",
      }),
    ).toEqual(none);
    expect(
      await lines({ code: { startLine: 1, endLine: 5 }, content: undefined }),
    ).toEqual(none);
  });
});

describe("refuseUnansweredConflict", () => {
  const history = (extra: Partial<CodeHistory> = {}): CodeHistory => ({
    file: "src/keys.ts",
    span: true,
    commit: "abc1234",
    subject: "feat: ninety days",
    date: "2026-01-02",
    recordedDate: "2026-02-03",
    ...extra,
  });
  const messageOf = (
    histories: CodeHistory[],
    question: string | undefined,
    quote: string | undefined,
  ): string | undefined => {
    try {
      refuseUnansweredConflict(
        histories,
        "REQ-key-expiry",
        "expireKey",
        question,
        quote,
      );
    } catch (error) {
      expect(error).toBeInstanceOf(KbRejection);
      return (error as KbRejection).message;
    }
    return undefined;
  };

  test("a reply that is the question's words is the agent's own, whatever the letter case", () => {
    const question = "abc1234 expires keys in 90 ms; is \u212A fine?";
    // U+212A is the Kelvin sign: it folds to a plain k only in lower case.
    expect(messageOf([history()], question, "is k fine")).toContain(
      "requestQuote is your own question or part of it",
    );
    expect(messageOf([history()], question, "IS \u212A FINE")).toContain(
      "requestQuote is your own question or part of it",
    );
  });

  test("a reply without words is compared as text, whatever its case", () => {
    const question = "abc1234 expires keys in 90 ms; is \u24D0 fine?";
    // U+24B6 and U+24D0 are the circled capital and small A: symbols, no words.
    expect(messageOf([history()], question, "\u24B6")).toContain(
      "requestQuote is your own question or part of it",
    );
    expect(messageOf([history()], question, "\u24D0")).toContain(
      "requestQuote is your own question or part of it",
    );
    expect(messageOf([history()], question, "\u24B7")).toBeUndefined();
  });

  test("a question must name a commit, and says which when it does not", () => {
    const two = [
      history(),
      history({ commit: "def5678", lastCommit: "0a1b2c3" }),
    ];
    const message = messageOf(two, "should ninety days win?", "Yes.") as string;
    expect(message).toContain(
      "conflictQuestion does not name abc1234 or def5678 or 0a1b2c3. ",
    );
    expect(
      messageOf(two, "0A1B2C3 did it, should ninety days win?", "Yes."),
    ).toBe(undefined);
    expect(messageOf(two, "def5678: should ninety days win?", "Yes.")).toBe(
      undefined,
    );
  });

  test("states what the first history says", () => {
    const message = messageOf(
      [history({ lastCommit: "0a1b2c3", lastSubject: "style: format" })],
      undefined,
      undefined,
    ) as string;
    expect(message).toStartWith(
      "A holds review of expireKey for REQ-key-expiry needs the person's answer to the conflict, and conflictQuestion is missing. src/keys.ts last changed in abc1234",
    );
    expect(message).toContain(
      '"feat: ninety days" (2026-01-02) (last touched by 0a1b2c3 "style: format", formatting or another change), before REQ-key-expiry was recorded',
    );
  });
});

describe("inDoubtMessage", () => {
  const record = (extra: Partial<CodeContradiction>): CodeContradiction =>
    ({
      version: 1,
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      note: "expires after\n 90   milliseconds",
      statementHash: "h",
      codeHash: "c",
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-11-16T10:00:00.000Z",
      ...extra,
    }) as CodeContradiction;

  test("lists every record with its day and its note on one line", () => {
    const message = inDoubtMessage("/nonexistent", "REQ-key-expiry", [
      record({}),
      record({
        symbol: "renderKey",
        sourceFile: "src/render.ts",
        note: "  shows the\tkey  ",
        recordedAt: "2026-12-01T00:00:00.000Z",
      }),
    ]);
    expect(message).toStartWith(
      "REQ-key-expiry is in doubt: the code was recorded as contradicting it (expireKey in src/keys.ts (2026-11-16): expires after 90 milliseconds; renderKey in src/render.ts (2026-12-01): shows the key). A keeps receipt",
    );
  });
});

describe("unattestedKeepsMessage", () => {
  const planned = (
    symbolName: string,
    unattested?: { statement: string; version: string; given?: string },
  ) =>
    ({
      receipt: {
        requirementId: "REQ-key-expiry",
        sourceFile: "src/keys.ts",
        symbol: symbolName,
      },
      unattested,
    }) as never;

  test("shows the statement on one line and skips reviews that carry no version", () => {
    const statement = {
      statement: "Keys expire\n  after   ninety days.\n",
      version: "v1",
    };
    const message = unattestedKeepsMessage([
      planned("a", statement),
      planned("b"),
      planned("c", { ...statement, given: "old" }),
    ]);
    expect(message).toContain(
      "- REQ-key-expiry [statement version v1] (review of a in src/keys.ts, b in src/keys.ts, c in src/keys.ts has statementVersion old, which is not the current statement's): Keys expire after ninety days.\nIf the code does all of it",
    );
  });
});

describe("missingReasonSteps", () => {
  test("an id that is no entity records no missing reason", () => {
    const root = workspace();
    expect(missingReasonSteps(root, ["REQ-unknown"])).toBeUndefined();
    expect(missingReasonSteps(root, ["REQ-key-expiry"])).toBeUndefined();
  });

  test("a requirement without a reason is asked for once", () => {
    const root = workspace();
    write(
      root,
      ".kb/requirements/REQ-bare.md",
      `---\nid: REQ-bare\ntitle: Bare\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    const steps = missingReasonSteps(root, [
      "REQ-bare",
      "REQ-key-expiry",
      "REQ-bare",
    ]);
    expect(steps?.actions.map((action) => action.input)).toEqual([
      expect.objectContaining({ type: "req", id: "REQ-bare" }),
    ]);
  });
});

describe("what a receipt says about how its code was read", () => {
  test("a plain comment inside the symbol is left out, and the receipt says so", async () => {
    const source = [
      "export function expireKey(at: number, now: number): boolean {",
      "  // ninety days, in milliseconds",
      "  return now - at > 90;",
      "}",
      "",
    ].join("\n");
    const root = workspace(source);
    const deps = {
      ...baseDeps,
      symbolsOf: async () => [symbol("expireKey", 1, 4, ["REQ-key-expiry"])],
    };
    const [receipt] = await receipts(root, [entry()], deps);
    expect(receipt).toMatchObject({ startLine: 1, endLine: 4, codeLines: 3 });
    expect(receipt?.stripFrom).toBeUndefined();
    const [plain] = await receipts(workspace(), [entry()]);
    expect(plain?.codeLines).toBeUndefined();
    expect(plain?.stripFrom).toBeUndefined();
  });

  test("lines of another declaration are left out, and each run is recorded", async () => {
    const source = "count(1).\nother(a).\ncount(9).\n";
    const root = workspace(source);
    const deps = {
      ...baseDeps,
      symbolsOf: async () => [
        {
          ...symbol("expireKey", 1, 3, ["REQ-key-expiry"]),
          otherLines: () => new Set([2]),
        },
      ],
    };
    const [receipt] = await receipts(root, [entry()], deps);
    expect(receipt).toMatchObject({ startLine: 1, endLine: 3, codeLines: 2 });
    expect(receipt?.codeBlocks).toEqual([
      { lines: 1, hash: expect.stringMatching(/^sha256:/) },
      { lines: 1, hash: expect.stringMatching(/^sha256:/) },
    ]);
    const [whole] = await receipts(workspace(), [entry()]);
    expect(whole).not.toHaveProperty("codeBlocks");
  });

  test("each part of a declaration written in two places is a block", async () => {
    const declaration = "int limit(void);";
    const definition = "int limit(void) { return 90; }";
    const source = `${declaration}\nint other;\n${definition}\n`;
    const part = (line: number) => ({
      file: "src/keys.ts",
      startLine: line,
      endLine: line,
    });
    const deps = {
      ...baseDeps,
      symbolsOf: async () => [
        {
          ...symbol("expireKey", 1, 3, ["REQ-key-expiry"]),
          spans: [part(1), part(3)],
        },
      ],
    };
    const [receipt] = await receipts(workspace(source), [entry()], deps);
    expect(receipt?.codeBlocks).toEqual([
      { lines: 1, hash: expect.stringMatching(/^sha256:/) },
      { lines: 1, hash: expect.stringMatching(/^sha256:/) },
    ]);
    const found = (content: string) =>
      firmEditReceiptMismatch(receipt as FirmEditReceipt, {
        statement: STATEMENT,
        content,
      });
    expect(found(source)).toBeUndefined();
    // Lines between the two parts are not the declaration's.
    expect(found(`${declaration}\nint a;\nint b;\n${definition}\n`)).toBe(
      undefined,
    );
    // The parts are kept in file order, so swapping them is a change.
    expect(found(`${definition}\n${declaration}\n`)).toBe("code-changed");
  });

  test("a whole-file record says from which line its comments are left out", async () => {
    const source = [
      "// header",
      "const first = 1;",
      "// a note",
      "export const keep = first;",
      "",
    ].join("\n");
    const root = workspace(source);
    const coarse: ReviewFirmEditDeps = {
      ...baseDeps,
      symbolsOf: async () => [symbol("first", 2, 2, [])],
      indexedSymbols: () => [
        {
          id: "SYM-keys",
          title: "keys module",
          implements: ["REQ-key-expiry"],
          coveredBy: [],
          executableFor: [],
        },
      ],
    };
    const [receipt] = await receipts(
      root,
      [entry({ symbol: "keys module" })],
      coarse,
    );
    expect(receipt).toMatchObject({
      symbol: "keys module",
      startLine: 1,
      endLine: 5,
      stripFrom: 1,
      codeLines: 4,
    });
  });
});

describe("a symbol HEAD linked to the rule that the file no longer links", () => {
  const head = "export function oldKey() {}\n";
  const record = (
    title: string,
    relationships: Array<{ type: string; to: string }>,
    type = "symbol",
  ): ExtractionResult =>
    ({
      entity: { id: `SYM-${title}`, type, title, source: ".kb/symbols.yaml" },
      relationships: relationships.map((link) => ({
        ...link,
        from: `SYM-${title}`,
      })),
      sourceFile: "src/keys.ts",
    }) as ExtractionResult;
  const left = (known: ExtractionResult[]): ReviewFirmEditDeps => ({
    ...baseDeps,
    symbolsOf: async (_root, _file, content) =>
      content === head
        ? [symbol("oldKey", 1, 1, [])]
        : [symbol("oldKey", 1, 3, [])],
    readHead: () => head,
    headKnowledge: () => known,
  });
  const rule = { type: "implements", to: "REQ-key-expiry" };

  test("is reviewed as removed when any of the record's links implements the rule", async () => {
    const root = workspace();
    for (const links of [
      [rule],
      [{ type: "covered_by", to: "TEST-x" }, rule],
      [rule, { type: "covered_by", to: "TEST-x" }],
    ]) {
      const [receipt] = await receipts(
        root,
        [entry({ symbol: "oldKey" })],
        left([record("oldKey", links)]),
      );
      expect(receipt?.codeHash).toBe(FIRM_EDIT_REMOVED_CODE_HASH);
    }
  });

  test("is refused when the record is no symbol or links the rule some other way", async () => {
    const root = workspace();
    for (const known of [
      record("oldKey", [rule], "scenario"),
      record("oldKey", [{ type: "relates_to", to: "REQ-key-expiry" }]),
      record("oldKey", [{ type: "implements", to: "REQ-other" }]),
      record("oldKey", []),
    ])
      expect(
        await refusal(root, [entry({ symbol: "oldKey" })], left([known])),
      ).toContain("oldKey in src/keys.ts does not implement REQ-key-expiry.");
  });
});

describe("a coarse record", () => {
  const indexed = (row: Partial<IndexedSymbol>): IndexedSymbol => ({
    id: "SYM-keys",
    title: "keys module",
    implements: ["REQ-key-expiry"],
    coveredBy: [],
    executableFor: [],
    ...row,
  });

  test("is found among the index's records that implement the rule only", async () => {
    const root = workspace();
    const deps = (rows: IndexedSymbol[]): ReviewFirmEditDeps => ({
      ...baseDeps,
      indexedSymbols: () => rows,
    });
    expect(
      await refusal(
        root,
        [entry({ symbol: "keys module" })],
        deps([indexed({ implements: ["REQ-other"] })]),
      ),
    ).toBe(
      'keys module in src/keys.ts does not implement REQ-key-expiry. Symbols there that implement it: expireKey.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].symbol = "keys module".',
    );
    const [receipt] = await receipts(
      root,
      [entry({ symbol: "keys module" })],
      deps([indexed({ implements: ["REQ-other"] }), indexed({})]),
    );
    expect(receipt).toMatchObject({ codeHash: expect.any(String) });
  });

  test("a file that cannot be read is not judged removed on the strength of a granularity reason", async () => {
    const root = workspace();
    const helper = {
      entity: {
        id: "SYM-keys",
        type: "symbol",
        title: "keys module",
        source: ".kb/symbols.yaml",
        granularity_reason: "extractor-limitation",
      },
      relationships: [
        { type: "implements", from: "SYM-keys", to: "REQ-key-expiry" },
      ],
      sourceFile: "src/gone.ts",
    } as ExtractionResult;
    // The same record, still implementing the rule, now names another file.
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-keys",
        "    title: keys module",
        "    sourceFile: src/keys.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-key-expiry",
        "",
      ].join("\n"),
    );
    expect(
      await refusal(
        root,
        [entry({ symbol: "keys module", sourceFile: "src/gone.ts" })],
        {
          ...baseDeps,
          indexedSymbols: () => [indexed({})],
          headKnowledge: () => [helper],
        },
      ),
    ).toBe("src/gone.ts cannot be read.");
  });
});

describe("contradictions and legacy receipts of another pair", () => {
  const contradictionPath = (name: string) =>
    codeContradictionPath("REQ-key-expiry", "src/keys.ts", name) as string;
  const holds = (extra: Partial<FirmEditReviewEntry> = {}) =>
    entry({
      verdict: "holds",
      note: "The person says ninety days stands.",
      requestQuote: "Ninety days stands.",
      statementVersion: undefined,
      ...extra,
    });
  const twoSymbols: ReviewFirmEditDeps = {
    ...baseDeps,
    symbolsOf: async () => [
      symbol("expireKey", 1, 3, ["REQ-key-expiry"]),
      symbol("renderKey", 1, 3, ["REQ-key-expiry"]),
    ],
  };

  test("a recorded contradiction answers a holds review of its own pair only", async () => {
    const root = workspace();
    await receipts(
      root,
      [
        entry({
          verdict: "contradicted",
          note: "The code expires keys after 90 ms.",
        }),
      ],
      twoSymbols,
    );
    const recorded = fs.readFileSync(
      path.join(root, contradictionPath("expireKey")),
      "utf8",
    );
    const parsed = parseCodeContradiction(recorded);
    expect(parsed?.symbol).toBe("expireKey");
    const refused = "No open contradiction of REQ-key-expiry is recorded for";
    // Another symbol's record at the path of this pair.
    write(root, contradictionPath("renderKey"), recorded);
    expect(
      await refusal(root, [holds({ symbol: "renderKey" })], twoSymbols),
    ).toStartWith(refused);
    // Another file's record at the path of this pair.
    write(
      root,
      contradictionPath("expireKey"),
      recorded.replace("src/keys.ts", "src/other.ts"),
    );
    expect(
      await refusal(root, [holds({ sourceFile: "src/keys.ts" })], twoSymbols),
    ).toStartWith(refused);
    write(root, contradictionPath("expireKey"), recorded);
    await receipts(root, [holds()], twoSymbols);
    expect(
      parseCodeContradiction(
        fs.readFileSync(
          path.join(root, contradictionPath("expireKey")),
          "utf8",
        ),
      )?.confirmed?.quote,
    ).toBe("Ninety days stands.");
  });

  const legacyReceipt = (symbolName: string) =>
    JSON.stringify({
      version: 1,
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: symbolName,
      verdict: "keeps",
      note: "Earlier.",
      statementHash: firmEditStatementHash(STATEMENT),
      codeHash: firmEditCodeHash(SOURCE, 1, 3),
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-01-01T00:00:00.000Z",
    });

  test("a legacy receipt of another symbol is left where it is", async () => {
    const root = workspace();
    const legacy = firmEditLegacyReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "expireKey",
    ) as string;
    write(root, legacy, legacyReceipt("renderKey"));
    await receipts(root, [entry()]);
    expect(fs.existsSync(path.join(root, legacy))).toBe(true);
    write(root, legacy, legacyReceipt("expireKey"));
    await receipts(root, [entry()]);
    expect(fs.existsSync(path.join(root, legacy))).toBe(false);
  });

  test("a legacy receipt that vanished meanwhile does not fail the review", async () => {
    const root = workspace();
    const legacy = firmEditLegacyReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "expireKey",
    ) as string;
    write(root, legacy, legacyReceipt("expireKey"));
    const rename = fs.renameSync;
    spies.push(
      spyOn(fs, "renameSync").mockImplementation(((from, to) => {
        rename(from, to);
        fs.rmSync(path.join(root, legacy));
      }) as typeof fs.renameSync),
    );
    const [receipt] = await receipts(root, [entry()]);
    expect(receipt?.path).toBe(
      firmEditReceiptPath("REQ-key-expiry", "src/keys.ts", "expireKey"),
    );
    expect(fs.existsSync(path.join(root, legacy))).toBe(false);
  });
});

describe("the result beside other requirements", () => {
  function shared(): string {
    const root = workspace();
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-expireKey",
        "    title: expireKey",
        "    sourceFile: src/keys.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-key-expiry",
        "  - id: SYM-renderKey",
        "    title: renderKey",
        "    sourceFile: src/keys.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-other",
        "",
      ].join("\n"),
    );
    return root;
  }
  const run = (root: string, dryRun = true) =>
    executeReviewFirmEdit(
      { reviews: [entry()], dryRun },
      context(root),
      baseDeps,
    );

  test("lists the other requirements and asks one question that names them all", async () => {
    const result = await run(shared());
    const data = result.structuredContent as {
      otherRules: Array<{ id: string }>;
      nextActions: Array<{
        operation: string;
        input: { requirementIds: string[] };
      }>;
    };
    expect(data.otherRules.map((rule) => rule.id)).toEqual(["REQ-other"]);
    expect(data.nextActions).toHaveLength(1);
    expect(data.nextActions[0]).toMatchObject({
      operation: "ask_person",
      input: { requirementIds: ["REQ-key-expiry", "REQ-other"] },
    });
    const text = (result.content[0] as { text: string }).text;
    expect(text).toContain("REQ-other");
    expect(text.split("\n")).toHaveLength(5);
  });

  test("adds nothing when no other requirement shares the code", async () => {
    const result = await run(workspace());
    expect(result.structuredContent).toEqual({
      dryRun: true,
      receipts: [expect.anything()],
    });
    expect(result.content[0]?.text?.split("\n")).toHaveLength(2);
  });

  test("asks for a missing reason before the question, and names both", async () => {
    const root = shared();
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    const result = await run(root);
    const data = result.structuredContent as {
      nextActions: Array<{ operation: string }>;
    };
    expect(data.nextActions.map((action) => action.operation)).toEqual([
      "kb_upsert",
      "ask_person",
    ]);
  });

  test("a missing reason alone adds the ask and no question", async () => {
    const root = workspace();
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    const result = await run(root);
    const data = result.structuredContent as {
      nextActions: Array<{ operation: string }>;
      otherRules?: unknown;
    };
    expect(data.nextActions.map((action) => action.operation)).toEqual([
      "kb_upsert",
    ]);
    expect(data.otherRules).toBeUndefined();
  });
});

describe("confirming several requirements at once", () => {
  test("names every requirement and speaks in the plural", async () => {
    const root = workspace();
    const deps: ReviewFirmEditDeps = {
      ...baseDeps,
      symbolsOf: async () => [
        symbol("expireKey", 1, 3, ["REQ-key-expiry"]),
        symbol("renderKey", 1, 3, ["REQ-other"]),
      ],
    };
    const contradicted = (id: string, name: string) =>
      entry({
        requirementId: id,
        symbol: name,
        verdict: "contradicted",
        note: "Contradicts.",
      });
    await executeReviewFirmEdit(
      {
        reviews: [
          contradicted("REQ-key-expiry", "expireKey"),
          contradicted("REQ-other", "renderKey"),
        ],
      },
      context(root),
      deps,
    );
    const holds = (id: string, name: string) =>
      entry({
        requirementId: id,
        symbol: name,
        verdict: "holds",
        note: "Stands.",
        requestQuote: "It stands.",
        statementVersion: undefined,
      });
    const result = await executeReviewFirmEdit(
      {
        reviews: [
          holds("REQ-key-expiry", "expireKey"),
          holds("REQ-other", "renderKey"),
        ],
      },
      context(root),
      deps,
    );
    expect((result.content[0] as { text: string }).text).toContain(
      "The person's words confirm REQ-key-expiry, REQ-other as stated; they are no longer in doubt, and code that contradicts them is now what changes.",
    );
  });
});

describe("a refused keeps while two records contradict the rule", () => {
  test("every open record is named, separated by semicolons", async () => {
    const root = workspace();
    const deps: ReviewFirmEditDeps = {
      ...baseDeps,
      symbolsOf: async () => [
        symbol("expireKey", 1, 3, ["REQ-key-expiry"]),
        symbol("renderKey", 1, 3, ["REQ-key-expiry"]),
      ],
    };
    await executeReviewFirmEdit(
      {
        reviews: ["expireKey", "renderKey"].map((name) =>
          entry({
            symbol: name,
            verdict: "contradicted",
            note: `${name}\n  is wrong`,
          }),
        ),
      },
      context(root),
      deps,
    );
    const message = await refusal(root, [entry()], deps);
    expect(message).toContain(
      "(expireKey in src/keys.ts (2026-11-16): expireKey is wrong; renderKey in src/keys.ts (2026-11-16): renderKey is wrong)",
    );
  });
});

describe("conflictHistories", () => {
  function git(root: string, ...args: string[]): string {
    return execFileSync(
      "git",
      [
        "-c",
        "user.name=Test",
        "-c",
        "user.email=test@example.com",
        "-c",
        "commit.gpgsign=false",
        ...args,
      ],
      { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
    ).trim();
  }
  const commit = (root: string, message: string): string => {
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", message);
    return git(root, "rev-parse", "--short", "HEAD");
  };

  const KEYS = [
    "export const unit = 1;",
    "",
    "export function expireKey(at: number, now: number): boolean {",
    "  return now - at > 90;",
    "}",
    "",
  ].join("\n");

  /** Keys written by one commit, a unit line changed by another, then the rule. */
  function repository(): { root: string; spanSha: string; fileSha: string } {
    const root = fs.mkdtempSync(path.join(tmpdir(), "kibi-firm-edit-git-"));
    roots.push(root);
    git(root, "init", "-q");
    write(root, "src/keys.ts", KEYS);
    write(root, "src/other.ts", "export const other = 1;\n");
    const spanSha = commit(root, "feat(keys): expire after 90 ms");
    write(root, "src/keys.ts", KEYS.replace("unit = 1", "unit = 2"));
    const fileSha = commit(root, "chore(keys): change the unit");
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      requirementText("REQ-key-expiry"),
    );
    commit(root, "kb: record key expiry");
    return { root, spanSha, fileSha };
  }

  test("the history of the reviewed lines, else of the file", () => {
    const { root, spanSha, fileSha } = repository();
    const lines = { startLine: 3, endLine: 5 };
    expect(
      conflictHistories(root, "REQ-key-expiry", "src/keys.ts", lines).map(
        (found) => [found.span, found.commit],
      ),
    ).toEqual([[true, spanSha]]);
    expect(
      conflictHistories(root, "REQ-key-expiry", "src/keys.ts", {
        startLine: 0,
        endLine: 0,
      }).map((found) => [found.span, found.commit]),
    ).toEqual([[false, spanSha]]);
    expect(
      conflictHistories(root, "REQ-key-expiry", "src/keys.ts", {
        startLine: 1,
        endLine: 1,
      }).map((found) => [found.span, found.commit]),
    ).toEqual([[true, fileSha]]);
  });

  test("none without the requirement's document", () => {
    const { root } = repository();
    expect(
      conflictHistories(root, "REQ-nothing", "src/keys.ts", {
        startLine: 3,
        endLine: 5,
      }),
    ).toEqual([]);
  });

  test("none for a file the requirement's linked code left behind", () => {
    const { root } = repository();
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-other",
        "    title: other",
        "    sourceFile: src/other.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-key-expiry",
        "",
      ].join("\n"),
    );
    commit(root, "kb: link the other file");
    write(
      root,
      "src/other.ts",
      'export const other = ["expire", "ninety", "days"];\n',
    );
    commit(root, "fix(other): expire keys after ninety days");
    expect(
      conflictHistories(root, "REQ-key-expiry", "src/keys.ts", {
        startLine: 3,
        endLine: 5,
      }),
    ).toEqual([]);
  });
});

describe("the imports a review records", () => {
  const WITH_IMPORT = [
    'import { days } from "./limits";',
    "",
    "export function expireKey(at: number, now: number): boolean {",
    "  return now - at > days;",
    "}",
    "",
  ].join("\n");
  const declared = symbol("expireKey", 3, 5, ["REQ-key-expiry"]);
  const deps: ReviewFirmEditDeps = {
    ...baseDeps,
    symbolsOf: async () => [declared],
  };

  test("a TS declaration's receipt carries them and clears the gate", async () => {
    const root = workspace(WITH_IMPORT);
    await receipts(root, [entry()], deps);
    const readReceipt = (name: string) => {
      const file = path.join(root, name);
      return fs.existsSync(file) ? fs.readFileSync(file, "utf8") : undefined;
    };
    const written = JSON.parse(
      readReceipt(
        firmEditReceiptPath(
          "REQ-key-expiry",
          "src/keys.ts",
          "expireKey",
        ) as string,
      ) as string,
    ) as FirmEditReceipt;
    expect(written.importsHash).toBe(
      symbolImportsHash(WITH_IMPORT, "src/keys.ts", declared) as string,
    );
    const gate = (content: string) =>
      createFirmEditGateDiagnostics({
        symbolsByFile: new Map([["src/keys.ts", [declared]]]),
        importChanged: new Map([[declared, ["days"]]]),
        readContent: () => content,
        readRequirement: () => ({
          id: "REQ-key-expiry",
          type: "req",
          title: "API keys expire",
          status: "open",
          firmness: "firm",
          semantic_text: STATEMENT,
          source: ".kb/requirements/REQ-key-expiry.md",
          created_at: "2026-11-16T10:00:00.000Z",
          updated_at: "2026-11-16T10:00:00.000Z",
        }),
        requirementChanged: () => false,
        readReceipt,
      }).filter((found) => found.blocking);
    expect(gate(WITH_IMPORT)).toEqual([]);
    expect(
      gate(WITH_IMPORT.replace("./limits", "./other"))[0]?.message,
    ).toContain("an import it uses changed after the review");
  });

  test("a file of another language records none", async () => {
    const root = workspace();
    write(root, "src/keys.py", "def expireKey():\n  return 90\n");
    const [recorded] = await receipts(
      root,
      [entry({ sourceFile: "src/keys.py" })],
      {
        ...baseDeps,
        symbolsOf: async () => [
          symbol("expireKey", 1, 2, ["REQ-key-expiry"], "src/keys.py"),
        ],
      },
    );
    const file = firmEditReceiptPath(
      "REQ-key-expiry",
      "src/keys.py",
      "expireKey",
    ) as string;
    expect(fs.existsSync(path.join(root, file))).toBe(true);
    expect(Object.keys(recorded as Receipt)).not.toContain("importsHash");
  });
});

// Keep the imports the helpers above rely on in use.
void firmEditFileHash;

describe("a review where no Git executable can be found", () => {
  test("is refused by name, before anything is recorded", async () => {
    const missing = spyOn(repositoryFiles, "gitMissingIn").mockReturnValue(
      true,
    );
    try {
      await expect(
        executeReviewFirmEdit(
          { reviews: [entry()] },
          context(workspace()),
          {} as never,
        ),
      ).rejects.toMatchObject({
        code: "GIT_NOT_AVAILABLE",
        message: expect.stringContaining("kb_review_firm_edit"),
      });
    } finally {
      missing.mockRestore();
    }
  });
});
