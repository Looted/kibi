import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { firmRequirementsTouched } from "../src/decision-guard";
import {
  FIRM_EDIT_RECEIPT_VERSION,
  FIRM_EDIT_REMOVED_CODE_HASH,
  FIRM_EDIT_REVIEWS_DIR,
  type FirmEditReceipt,
  firmEditCode,
  firmEditCodeHash,
  firmEditFile,
  firmEditFileHash,
  firmEditLegacyReceiptPath,
  firmEditReceiptMismatch,
  firmEditReceiptPath,
  firmEditReviewed,
  firmEditStatementHash,
  firmEditStatementVersion,
  parseFirmEditReceipt,
  readFirmEditReceipt,
  readRequirementStatement,
  requirementStatementFromDocument,
  serializeFirmEditReceipt,
} from "../src/firm-edit-review";
import type { EntitySummary, IndexedSymbol } from "../src/knowledge-index";

const dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

function sha(text: string): string {
  return `sha256:${createHash("sha256").update(text).digest("hex")}`;
}

const SOURCE = [
  "export function expireKey(at: number, now: number): boolean {",
  "  return now - at > 90;   ",
  "}",
  "",
  "export function renderKey(key: string): string {",
  "  return key;",
  "}",
].join("\n");

const STATEMENT = "API keys must expire  ninety days\nafter they are created.";

function receipt(overrides: Partial<FirmEditReceipt> = {}): FirmEditReceipt {
  return {
    version: FIRM_EDIT_RECEIPT_VERSION,
    requirementId: "REQ-key-expiry",
    sourceFile: "src/keys.ts",
    symbol: "expireKey",
    verdict: "keeps",
    note: "Still ninety days.",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: firmEditCodeHash(SOURCE, 1, 3) as string,
    startLine: 1,
    endLine: 3,
    recordedAt: "2026-11-16T00:00:00.000Z",
    ...overrides,
  };
}

describe("hashes", () => {
  test("a statement hashes with its whitespace collapsed", () => {
    expect(firmEditStatementHash(STATEMENT)).toBe(
      sha("API keys must expire ninety days after they are created."),
    );
    expect(firmEditStatementHash(" a\n\tb ")).toBe(
      firmEditStatementHash("a b"),
    );
  });

  test("a statement version is the first eight hex digits of its hash", () => {
    expect(firmEditStatementVersion(STATEMENT)).toBe(
      firmEditStatementHash(STATEMENT).slice(7, 15),
    );
    expect(firmEditStatementVersion(STATEMENT)).toMatch(/^[0-9a-f]{8}$/);
    expect(firmEditStatementVersion(" a\n\tb ")).toBe(
      firmEditStatementVersion("a b"),
    );
  });

  test("code hashes the span's lines without line endings or trailing blanks", () => {
    expect(firmEditCodeHash(SOURCE, 1, 3)).toBe(
      sha(
        [
          "export function expireKey(at: number, now: number): boolean {",
          "  return now - at > 90;",
          "}",
        ].join("\n"),
      ),
    );
    expect(firmEditCodeHash(SOURCE.replaceAll("\n", "\r\n"), 1, 3)).toBe(
      firmEditCodeHash(SOURCE, 1, 3) as string,
    );
    expect(firmEditCodeHash(SOURCE, 5, 5)).toBe(
      sha("export function renderKey(key: string): string {"),
    );
    expect(firmEditCodeHash(SOURCE, 7, 7)).toBe(sha("}"));
  });

  test("a file hash covers every line of the file", () => {
    expect(firmEditFileHash(SOURCE)).toBe(
      firmEditCodeHash(SOURCE, 1, SOURCE.split("\n").length) as string,
    );
    expect(firmEditFileHash("")).toBe(sha(""));
  });

  test("a span outside the text has no hash", () => {
    for (const [start, end] of [
      [0, 2],
      [3, 2],
      [1, 8],
      [1.5, 2],
      [1, 2.5],
    ] as const)
      expect(firmEditCodeHash(SOURCE, start, end)).toBeUndefined();
  });
});

describe("lines that are another declaration's code", () => {
  test("are left out of the hash and of its line count", () => {
    const content = "count(1).\nother(a).\ncount(9).";
    const code = firmEditCode(content, 1, 3, { except: new Set([2]) });
    expect({ ...code, blocks: undefined }).toStrictEqual({
      ...(firmEditCode("count(1).\ncount(9).", 1, 2) as object),
      blocks: undefined,
    } as never);
    expect(code?.lines).toBe(2);
    expect(firmEditCode(content, 1, 3, { except: new Set() })).toStrictEqual(
      firmEditCode(content, 1, 3) as never,
    );
  });
});

describe("a receipt for a declaration with others' lines inside its span", () => {
  const source = "count(1).\nother(a).\ncount(9).";
  const code = firmEditCode(source, 1, 3, { except: new Set([2]) });
  const recorded = receipt({
    sourceFile: "rules.pl",
    codeHash: code?.hash as string,
    codeLines: 2,
    startLine: 1,
    endLine: 3,
    codeBlocks: code?.blocks,
  });
  const found = (content: string) =>
    firmEditReceiptMismatch(recorded, { statement: STATEMENT, content });

  test("records each run of its own lines", () => {
    expect(code?.blocks).toStrictEqual([
      { lines: 1, hash: sha("count(1).") },
      { lines: 1, hash: sha("count(9).") },
    ]);
    expect(
      firmEditCode("a.\nb.\nx.\nc.\ny.", 1, 5, { except: new Set([3, 5]) })
        ?.blocks,
    ).toStrictEqual([
      { lines: 2, hash: sha("a.\nb.") },
      { lines: 1, hash: sha("c.") },
    ]);
    expect(
      firmEditCode("x.\na.", 1, 2, { except: new Set([1]) })?.blocks,
    ).toStrictEqual([{ lines: 1, hash: sha("a.") }]);
  });

  test("records no runs when no line of the span was left out", () => {
    for (const outside of [1, 4])
      expect(
        firmEditCode("x.\na.\nb.\ny.", 2, 3, { except: new Set([outside]) }),
      ).not.toHaveProperty("blocks");
    for (const except of [undefined, new Set<number>(), new Set([4])])
      expect(
        firmEditCode(`${source}\nx.`, 1, 3, { except }),
      ).not.toHaveProperty("blocks");
    expect(serializeFirmEditReceipt(receipt())).not.toContain("codeBlocks");
  });

  test("is found however far apart its lines now stand", () => {
    expect(found(source)).toBeUndefined();
    expect(found("count(1).\nother(b).\ncount(9).")).toBeUndefined();
    expect(
      found("% n\r\ncount(1).  \r\nother(a).\r\nother(b).\r\ncount(9)."),
    ).toBeUndefined();
    expect(found("count(1).\ncount(9).")).toBeUndefined();
  });

  test("is stale once a line of its own changes, or their order", () => {
    for (const content of [
      "count(2).\nother(a).\ncount(9).",
      "count(1).\nother(a).\ncount(8).",
      "count(9).\nother(a).\ncount(1).",
      "count(1).",
    ])
      expect(found(content)).toBe("code-changed");
  });

  test("is not the review of the whole span an earlier release recorded", () => {
    expect(
      firmEditReceiptMismatch(
        receipt({ codeHash: firmEditCodeHash(source, 1, 3) as string }),
        { statement: STATEMENT, codeHash: code?.hash },
      ),
    ).toBe("code-changed");
  });

  test("finds a run of several lines", () => {
    const code = firmEditCode("a.\nb.\nx.\nc.", 1, 4, { except: new Set([3]) });
    const two = receipt({ sourceFile: "rules.pl", codeBlocks: code?.blocks });
    expect(
      firmEditReceiptMismatch(two, {
        statement: STATEMENT,
        content: "a.\nb.\ny.\ny.\nc.",
      }),
    ).toBeUndefined();
    expect(
      firmEditReceiptMismatch(two, {
        statement: STATEMENT,
        content: "a.\ny.\nb.\nc.",
      }),
    ).toBe("code-changed");
  });

  test("looks for no run past the end of the file", () => {
    const blank = receipt({
      sourceFile: "rules.pl",
      codeBlocks: [{ lines: 1, hash: sha("") }],
    });
    expect(
      firmEditReceiptMismatch(blank, { statement: STATEMENT, content: "a." }),
    ).toBe("code-changed");
  });

  test("does not use one place for two runs", () => {
    const twice = firmEditCode("a.\nx.\na.", 1, 3, { except: new Set([2]) });
    const two = receipt({ codeBlocks: twice?.blocks });
    const at = (content: string) =>
      firmEditReceiptMismatch(two, { statement: STATEMENT, content });
    expect(at("a.\ny.\na.")).toBeUndefined();
    expect(at("a.\ny.")).toBe("code-changed");
  });

  test("reads lines of JavaScript without their plain comments", () => {
    const script = "const a = 1;\nconst other = 2;\nconst b = 3;";
    const blocks = firmEditCode(script, 1, 3, {
      path: "a.ts",
      except: new Set([2]),
    })?.blocks;
    expect(
      firmEditReceiptMismatch(
        receipt({ sourceFile: "a.ts", codeBlocks: blocks }),
        {
          statement: STATEMENT,
          content: "const a = 1;\n// why\nconst c = 2;\nconst b = 3; // end",
        },
      ),
    ).toBeUndefined();
  });

  test("keeps the runs in the file, and refuses ones that are not runs", () => {
    const written = serializeFirmEditReceipt(recorded);
    expect(parseFirmEditReceipt(written)?.codeBlocks).toStrictEqual(
      code?.blocks as never,
    );
    const hash = sha("a.");
    for (const codeBlocks of [
      [],
      "a.",
      {},
      [null],
      [{ lines: 0, hash }],
      [{ lines: 1.5, hash }],
      [{ lines: 1 }],
      [{ lines: 1, hash: "" }],
      [{ lines: 1, hash }, { hash }],
    ])
      expect(
        parseFirmEditReceipt(JSON.stringify({ ...recorded, codeBlocks })),
      ).toBeUndefined();
  });
});

describe("receipt paths", () => {
  const digest = (text: string) =>
    createHash("sha256").update(text).digest("hex").slice(0, 32);

  test("one file per requirement and symbol, named by a hash of both", () => {
    expect(firmEditReceiptPath("REQ-a", "src/keys.ts", "expireKey")).toBe(
      `${FIRM_EDIT_REVIEWS_DIR}/REQ-a/expireKey--${digest("src/keys.ts\0expireKey")}.json`,
    );
    expect(
      firmEditReceiptPath("REQ-a.b_c", "a b/c$d.ts", "Key Store/rotate"),
    ).toBe(
      `.kb/firm-edit-reviews/REQ-a.b_c/Key_Store__rotate--${digest("a b/c$d.ts\0Key Store/rotate")}.json`,
    );
  });

  test("paths that one file-safe name would merge get their own files", () => {
    expect(firmEditReceiptPath("REQ-a", "src/a b.ts", "f")).not.toBe(
      firmEditReceiptPath("REQ-a", "src/a_b.ts", "f"),
    );
    expect(firmEditLegacyReceiptPath("REQ-a", "src/a b.ts", "f")).toBe(
      firmEditLegacyReceiptPath("REQ-a", "src/a_b.ts", "f") as string,
    );
  });

  test("a long path or symbol name keeps the file name short", () => {
    const long = `src/${"a".repeat(300)}.ts`;
    const name = (firmEditReceiptPath("REQ-a", long, "s".repeat(300)) as string)
      .split("/")
      .at(-1) as string;
    expect(name).toBe(
      `${"s".repeat(48)}--${digest(`${long}\0${"s".repeat(300)}`)}.json`,
    );
    expect(firmEditLegacyReceiptPath("REQ-a", long, "f")).toBeUndefined();
  });

  test("the name earlier releases wrote", () => {
    expect(firmEditLegacyReceiptPath("REQ-a", "src/keys.ts", "expireKey")).toBe(
      `${FIRM_EDIT_REVIEWS_DIR}/REQ-a/src__keys.ts--expireKey.json`,
    );
    expect(
      firmEditLegacyReceiptPath("REQ-a.b_c", "a b/c$d.ts", "KeyStore.rotate"),
    ).toBe(".kb/firm-edit-reviews/REQ-a.b_c/a_b__c_d.ts--KeyStore.rotate.json");
  });

  test("an id that is not a requirement id has none", () => {
    for (const id of ["SYM-a", "REQ-", "REQ-a/b", "../REQ-a", "xREQ-a"]) {
      expect(firmEditReceiptPath(id, "a.ts", "f")).toBeUndefined();
      expect(firmEditLegacyReceiptPath(id, "a.ts", "f")).toBeUndefined();
    }
  });

  test("a receipt reads from its file, else from the earlier name, when it names the pair", () => {
    const files = new Map<string, string>();
    const read = () =>
      readFirmEditReceipt(
        "REQ-key-expiry",
        "src/keys.ts",
        "expireKey",
        (file) => files.get(file),
      );
    const legacy = firmEditLegacyReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "expireKey",
    ) as string;
    const current = firmEditReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "expireKey",
    ) as string;
    expect(read()).toBeUndefined();
    files.set(legacy, serializeFirmEditReceipt(receipt({ note: "old" })));
    expect(read()?.note).toBe("old");
    files.set(current, serializeFirmEditReceipt(receipt({ note: "new" })));
    expect(read()?.note).toBe("new");
    // A file holding another pair's receipt (a merged legacy name) is not it.
    for (const other of [
      receipt({ requirementId: "REQ-other" }),
      receipt({ sourceFile: "src/key_s.ts" }),
      receipt({ symbol: "renderKey" }),
    ]) {
      files.delete(current);
      files.set(legacy, serializeFirmEditReceipt(other));
      expect(read()).toBeUndefined();
    }
    expect(
      readFirmEditReceipt("SYM-a", "src/keys.ts", "expireKey", () => {
        throw new Error("not read");
      }),
    ).toBeUndefined();
  });
});

describe("requirement statements", () => {
  const doc = (front: string, body = "") =>
    `---\nid: REQ-a\n${front}---\n${body}`;

  test("semantic_text in every scalar form", () => {
    expect(
      requirementStatementFromDocument(doc("semantic_text: Keys expire.\n")),
    ).toBe("Keys expire.");
    expect(
      requirementStatementFromDocument(
        doc(
          "semantic_text: >-\n  Keys must\n  expire soon.\n\n  Second para.\ntitle: T\n",
        ),
      ),
    ).toBe("Keys must expire soon. Second para.");
    expect(
      requirementStatementFromDocument(
        doc("semantic_text: |\n  One.\n\n  Two.\n"),
      ),
    ).toBe("One. Two.");
    expect(
      requirementStatementFromDocument(
        doc('semantic_text: "Say \\"no\\" to\\told keys:\\n always\\\\."\n'),
      ),
    ).toBe('Say "no" to\told keys:\n always\\.');
    expect(
      requirementStatementFromDocument(doc('semantic_text: "open quote\n')),
    ).toBe("open quote");
    expect(
      requirementStatementFromDocument(
        doc("semantic_text: 'It''s ninety\n  days.'\n"),
      ),
    ).toBe("It's ninety days.");
    expect(
      requirementStatementFromDocument(doc("semantic_text: 'open\n")),
    ).toBe("open");
    expect(
      requirementStatementFromDocument(
        doc("semantic_text: Keys expire\n  after ninety days. # a comment\n"),
      ),
    ).toBe("Keys expire after ninety days.");
    expect(
      requirementStatementFromDocument(
        doc("semantic_text:\n  Indented plain.\n"),
      ),
    ).toBe("Indented plain.");
  });

  test("without semantic_text: the body without headings and context, else the title", () => {
    expect(
      requirementStatementFromDocument(
        doc(
          "title: T\n",
          "\n# Heading\n\n- First rule.\n\n> Quoted.\n\n## Context\n\nWhy.\n\n### Detail\n\nStill context.\n\n## Scope\n\n1. Back in.\n",
        ),
      ),
    ).toBe("First rule. Quoted. Back in.");
    expect(
      requirementStatementFromDocument(
        doc(
          "title: Keys expire\nsemantic_text: ''\n",
          "\n## **Notes**\n\nOnly context.\n",
        ),
      ),
    ).toBe("Keys expire");
    expect(
      requirementStatementFromDocument(doc("status: open\n")),
    ).toBeUndefined();
    expect(requirementStatementFromDocument(doc("title:\n"))).toBeUndefined();
    expect(requirementStatementFromDocument("no front matter")).toBeUndefined();
    expect(requirementStatementFromDocument("---\ntitle: T\n")).toBeUndefined();
    expect(requirementStatementFromDocument("---\r\ntitle: T\r\n---\r\n")).toBe(
      "T",
    );
  });

  test("read from the workspace's requirement document", () => {
    const root = workspace();
    fs.mkdirSync(path.join(root, ".kb/requirements"), { recursive: true });
    fs.writeFileSync(
      path.join(root, ".kb/requirements/REQ-a.md"),
      doc("semantic_text: Keys expire.\n"),
    );
    expect(readRequirementStatement(root, "REQ-a")).toBe("Keys expire.");
    expect(readRequirementStatement(root, "REQ-missing")).toBeUndefined();
    expect(readRequirementStatement(root, "../REQ-a")).toBeUndefined();
  });
});

describe("parse and serialize", () => {
  test("a written receipt reads back the same, with a stable key order", () => {
    const quoted = receipt({ requestQuote: "fix the expiry" });
    const { recordedAt, ...rest } = quoted;
    const text = serializeFirmEditReceipt({ recordedAt, ...rest });
    expect(text.endsWith("}\n")).toBe(true);
    expect(Object.keys(JSON.parse(text))).toEqual([
      "version",
      "requirementId",
      "sourceFile",
      "symbol",
      "verdict",
      "note",
      "requestQuote",
      "statementHash",
      "codeHash",
      "startLine",
      "endLine",
      "recordedAt",
    ]);
    expect(parseFirmEditReceipt(text)).toEqual(quoted);
    const plain = serializeFirmEditReceipt(receipt());
    expect(plain).not.toContain("requestQuote");
    expect(plain).toBe(`${JSON.stringify(receipt(), null, 2)}\n`);
    expect(parseFirmEditReceipt(plain)).toEqual(receipt());
    expect(
      parseFirmEditReceipt(JSON.stringify(receipt({ verdict: "changes" }))),
    ).toEqual(receipt({ verdict: "changes" }));
    expect(
      parseFirmEditReceipt(JSON.stringify(receipt({ note: "" })))?.note,
    ).toBe("");
  });

  test("anything else is not a receipt", () => {
    const valid = receipt() as unknown as Record<string, unknown>;
    const broken: Record<string, unknown>[] = [
      { ...valid, version: 2 },
      { ...valid, requirementId: "" },
      { ...valid, requirementId: 1 },
      { ...valid, requirementId: "SYM-a" },
      { ...valid, sourceFile: "" },
      { ...valid, sourceFile: ["src/keys.ts"] },
      { ...valid, symbol: "" },
      { ...valid, verdict: "maybe" },
      { ...valid, note: 1 },
      { ...valid, requestQuote: 1 },
      { ...valid, statementHash: "" },
      { ...valid, codeHash: "" },
      { ...valid, startLine: 1.5 },
      { ...valid, endLine: "3" },
      { ...valid, recordedAt: 0 },
    ];
    for (const value of broken)
      expect(parseFirmEditReceipt(JSON.stringify(value))).toBeUndefined();
    for (const text of ["{", "null", "3", '"x"'])
      expect(parseFirmEditReceipt(text)).toBeUndefined();
  });
});

describe("firmEditReceiptMismatch", () => {
  test("matches the same statement and code, by hash or by the receipt's span", () => {
    expect(
      firmEditReceiptMismatch(receipt(), {
        statement: "API keys must expire ninety days after they are created.",
        content: SOURCE,
      }),
    ).toBeUndefined();
    expect(
      firmEditReceiptMismatch(receipt(), {
        statement: STATEMENT,
        codeHash: receipt().codeHash,
      }),
    ).toBeUndefined();
  });

  test("the receipt's code matches wherever it now sits in the file", () => {
    expect(
      firmEditReceiptMismatch(receipt(), {
        statement: STATEMENT,
        content: `// header\n\n${SOURCE}`,
      }),
    ).toBeUndefined();
    expect(
      firmEditReceiptMismatch(
        receipt({
          codeHash: FIRM_EDIT_REMOVED_CODE_HASH,
          startLine: 0,
          endLine: 0,
        }),
        { statement: STATEMENT, content: SOURCE },
      ),
    ).toBe("code-changed");
    expect(
      firmEditReceiptMismatch(receipt({ startLine: 3, endLine: 1 }), {
        statement: STATEMENT,
        content: SOURCE,
      }),
    ).toBe("code-changed");
  });

  test("names what changed since the receipt", () => {
    expect(
      firmEditReceiptMismatch(receipt(), {
        statement: "API keys must expire after thirty days.",
        content: SOURCE,
      }),
    ).toBe("statement-changed");
    expect(
      firmEditReceiptMismatch(receipt(), {
        statement: STATEMENT,
        content: SOURCE.replace("90", "91"),
      }),
    ).toBe("code-changed");
    expect(
      firmEditReceiptMismatch(receipt(), {
        statement: STATEMENT,
        codeHash: "sha256:other",
        content: SOURCE,
      }),
    ).toBe("code-changed");
    expect(firmEditReceiptMismatch(receipt(), { statement: STATEMENT })).toBe(
      "code-changed",
    );
  });
});

function workspace(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-firm-review-"));
  dirs.push(root);
  fs.mkdirSync(path.join(root, "src"));
  fs.writeFileSync(path.join(root, "src/keys.ts"), SOURCE);
  return root;
}

function store(root: string, value: FirmEditReceipt | string): void {
  const file = path.join(
    root,
    firmEditReceiptPath("REQ-key-expiry", "src/keys.ts", "expireKey") as string,
  );
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(
    file,
    typeof value === "string" ? value : serializeFirmEditReceipt(value),
  );
}

function requirement(root: string, front: string): void {
  fs.mkdirSync(path.join(root, ".kb/requirements"), { recursive: true });
  fs.writeFileSync(
    path.join(root, ".kb/requirements/REQ-key-expiry.md"),
    `---\nid: REQ-key-expiry\n${front}---\n`,
  );
}

describe("firmEditReviewed", () => {
  const expire = { title: "expireKey" };
  const askedAt = Date.parse("2026-11-15T00:00:00.000Z");
  const asked = (id: string) => (id === "REQ-key-expiry" ? askedAt : undefined);

  test("a keeps receipt recorded after this session asked reviews the symbol", () => {
    const root = workspace();
    requirement(
      root,
      "semantic_text: >-\n  API keys must expire  ninety days\n\n  after they are created.\n",
    );
    store(root, receipt());
    const reviewed = firmEditReviewed(root, "src/keys.ts", asked);
    expect(reviewed("REQ-key-expiry", expire)).toBe(true);
    // The file is read once, so a second answer reuses it.
    fs.rmSync(path.join(root, "src/keys.ts"));
    expect(reviewed("REQ-key-expiry", expire)).toBe(true);
  });

  test("a receipt from before the question, or with no question asked, does not", () => {
    const root = workspace();
    requirement(root, `semantic_text: ${STATEMENT.replace("\n", " ")}\n`);
    store(root, receipt());
    expect(
      firmEditReviewed(
        root,
        "src/keys.ts",
        () => undefined,
      )("REQ-key-expiry", expire),
    ).toBe(false);
    expect(
      firmEditReviewed(
        root,
        "src/keys.ts",
        () => Date.parse(receipt().recordedAt) + 1,
      )("REQ-key-expiry", expire),
    ).toBe(false);
    expect(
      firmEditReviewed(root, "src/keys.ts", () =>
        Date.parse(receipt().recordedAt),
      )("REQ-key-expiry", expire),
    ).toBe(true);
    store(root, receipt({ recordedAt: "not a time" }));
    expect(
      firmEditReviewed(root, "src/keys.ts", asked)("REQ-key-expiry", expire),
    ).toBe(false);
  });

  test("no receipt, a stale one, a changes verdict or another symbol's does not", () => {
    const root = workspace();
    const reviewed = () => firmEditReviewed(root, "src/keys.ts", asked);
    requirement(root, `semantic_text: ${STATEMENT.replace("\n", " ")}\n`);
    expect(reviewed()("REQ-key-expiry", expire)).toBe(false);
    for (const value of [
      receipt({ verdict: "changes" }),
      receipt({ requirementId: "REQ-other" }),
      receipt({ sourceFile: "src/other.ts" }),
      receipt({ symbol: "renderKey" }),
      receipt({ codeHash: "sha256:old" }),
      receipt({ statementHash: "sha256:old" }),
      "not json",
    ]) {
      store(root, value);
      expect(reviewed()("REQ-key-expiry", expire)).toBe(false);
    }
    store(root, receipt());
    expect(reviewed()("REQ-key-expiry", expire)).toBe(true);
    // Without prose the title is the statement.
    requirement(root, `title: ${STATEMENT.replace("\n", " ")}\n`);
    expect(reviewed()("REQ-key-expiry", expire)).toBe(true);
    // Without the requirement's document nothing can match.
    fs.rmSync(path.join(root, ".kb/requirements/REQ-key-expiry.md"));
    expect(reviewed()("REQ-key-expiry", expire)).toBe(false);
    requirement(root, `semantic_text: ${STATEMENT.replace("\n", " ")}\n`);
    fs.rmSync(path.join(root, "src/keys.ts"));
    expect(reviewed()("REQ-key-expiry", expire)).toBe(false);
  });
});

describe("firmRequirementsTouched with receipts", () => {
  const summaries: Record<string, EntitySummary> = {
    "REQ-a": { id: "REQ-a", firmness: "firm" },
    "REQ-b": { id: "REQ-b", firmness: "firm" },
  };
  const summarize = (id: string): EntitySummary => summaries[id] ?? { id };
  const symbol = (
    title: string,
    line: number,
    implementsIds: string[],
  ): IndexedSymbol => ({
    id: `SYM-${title}`,
    title,
    line,
    endLine: line + 1,
    implements: implementsIds,
    coveredBy: [],
    executableFor: [],
  });
  const symbols = [
    symbol("f", 1, ["REQ-a", "REQ-b"]),
    symbol("g", 5, ["REQ-a"]),
  ];

  test("a requirement every touched symbol has a receipt for is not counted", () => {
    const reviewedPairs = new Set(["REQ-a f", "REQ-a g"]);
    const reviewed = (id: string, target: IndexedSymbol) =>
      reviewedPairs.has(`${id} ${target.title}`);
    expect(
      firmRequirementsTouched({
        symbols,
        focus: undefined,
        wholeFile: true,
        summarize,
        reviewed,
      }).ids,
    ).toEqual(["REQ-b"]);
    reviewedPairs.delete("REQ-a g");
    expect(
      firmRequirementsTouched({
        symbols,
        focus: undefined,
        wholeFile: true,
        summarize,
        reviewed,
      }).ids,
    ).toEqual(["REQ-a", "REQ-b"]);
    // Only the touched symbols need one: g is outside the edit.
    expect(
      firmRequirementsTouched({
        symbols,
        focus: [{ start: 1, end: 1 }],
        wholeFile: false,
        summarize,
        reviewed,
      }).ids,
    ).toEqual(["REQ-b"]);
    // A symbol that does not implement the requirement needs no receipt.
    expect(
      firmRequirementsTouched({
        symbols,
        focus: undefined,
        wholeFile: true,
        summarize,
        reviewed: (id, target) => id === "REQ-b" && target.title === "f",
      }).ids,
    ).toEqual(["REQ-a"]);
  });
});

describe("receipts for JS and TS code without plain comments", () => {
  const COMMENTED = [
    "// header",
    "export function expireKey(at: number, now: number): boolean {",
    "  // ninety days, see REQ-a",
    "  return now - at > 90; // days",
    "}",
  ].join("\n");
  const recorded = firmEditCode(COMMENTED, 2, 5, { path: "src/keys.ts" });
  const commented = (overrides: Partial<FirmEditReceipt> = {}) =>
    receipt({
      codeHash: recorded?.hash as string,
      startLine: 2,
      endLine: 5,
      codeLines: recorded?.lines as number,
      ...overrides,
    });

  test("the optional counts round-trip and are checked", () => {
    const text = serializeFirmEditReceipt(commented({ stripFrom: 1 }));
    expect(parseFirmEditReceipt(text)).toEqual(commented({ stripFrom: 1 }));
    expect(Object.keys(JSON.parse(text)).slice(-4)).toEqual([
      "endLine",
      "codeLines",
      "stripFrom",
      "recordedAt",
    ]);
    for (const bad of [
      { codeLines: -1 },
      { stripFrom: 1.5 },
      { codeLines: "3" },
    ])
      expect(
        parseFirmEditReceipt(JSON.stringify({ ...commented(), ...bad })),
      ).toBeUndefined();
  });

  test("a receipt still matches after a plain comment is edited, added or removed", () => {
    const edits = [
      COMMENTED.replace("see REQ-a", "see REQ-b"),
      COMMENTED.replace("  // ninety days, see REQ-a\n", ""),
      `// other header\n\n${COMMENTED}`,
      COMMENTED.replace("  return", "  // extra\n  return"),
    ];
    for (const content of edits)
      expect(
        firmEditReceiptMismatch(commented(), { statement: STATEMENT, content }),
      ).toBeUndefined();
  });

  test("a receipt stops matching when code, a guarded comment or a decorator changes", () => {
    const edits = [
      COMMENTED.replace("90", "91"),
      COMMENTED.replace("// days", "// days: x"),
      COMMENTED.replace("  // ninety", "  /* ninety */ // ninety"),
      COMMENTED.replace("  return", "  // @ts-ignore\n  return"),
    ];
    for (const content of edits)
      expect(
        firmEditReceiptMismatch(commented(), { statement: STATEMENT, content }),
      ).toBe("code-changed");
  });

  test("a receipt for a whole file counts comments above the first declaration", () => {
    const whole = firmEditFile(COMMENTED, {
      path: "src/keys.ts",
      stripFrom: 2,
    });
    const wholeReceipt = receipt({
      codeHash: whole.hash,
      startLine: 1,
      endLine: 5,
      codeLines: whole.lines,
      stripFrom: whole.stripFrom,
    });
    expect(
      firmEditReceiptMismatch(wholeReceipt, {
        statement: STATEMENT,
        content: COMMENTED.replace("see REQ-a", "see REQ-b"),
      }),
    ).toBeUndefined();
    expect(
      firmEditReceiptMismatch(wholeReceipt, {
        statement: STATEMENT,
        content: COMMENTED.replace("// header", "// other"),
      }),
    ).toBe("code-changed");
  });

  test("a receipt recorded before comments were left out is read the new way, and one for another language as written", () => {
    // Its hash covered the comments, so it asks for one more review of code
    // that has plain comments, and still matches code that has none.
    const bare = "export function f() {\n  return 1;\n}";
    const legacy = receipt({
      codeHash: firmEditCodeHash(bare, 1, 3) as string,
      startLine: 1,
      endLine: 3,
    });
    expect(
      firmEditReceiptMismatch(legacy, { statement: STATEMENT, content: bare }),
    ).toBeUndefined();
    expect(
      firmEditReceiptMismatch(
        receipt({
          codeHash: firmEditCodeHash(COMMENTED, 2, 5) as string,
          startLine: 2,
          endLine: 5,
        }),
        { statement: STATEMENT, content: COMMENTED },
      ),
    ).toBe("code-changed");
    const python = receipt({
      sourceFile: "src/keys.py",
      codeHash: firmEditCodeHash(COMMENTED, 2, 5) as string,
      startLine: 2,
      endLine: 5,
    });
    expect(
      firmEditReceiptMismatch(python, {
        statement: STATEMENT,
        content: COMMENTED,
      }),
    ).toBeUndefined();
    expect(
      firmEditReceiptMismatch(python, {
        statement: STATEMENT,
        content: COMMENTED.replace("see REQ-a", "see REQ-b"),
      }),
    ).toBe("code-changed");
    // A removal matches no text, in any language.
    expect(
      firmEditReceiptMismatch(
        commented({ codeHash: FIRM_EDIT_REMOVED_CODE_HASH, codeLines: 1 }),
        { statement: STATEMENT, content: COMMENTED },
      ),
    ).toBe("code-changed");
  });
});
