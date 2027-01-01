import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { firmEditCode } from "@getkibi/agent-core/firm-edit-review";
import type {
  ExtractedEntity,
  ExtractionResult,
} from "../../../src/extractors/markdown.js";
import {
  fileCode,
  mergeValueTypePairs,
  plainCommentOnlyChange,
  plainCommentOnlyFileChange,
  symbolCode,
} from "../../../src/public/impact/firm-edit-code.js";
import {
  createFirmEditGateDiagnostics,
  firmEditStatementLabel,
  firmSymbolEdited,
} from "../../../src/public/impact/firm-edit-gate.js";
import { stagedFirmEditGateOptions } from "../../../src/public/impact/firm-edit-staged.js";
import type { StagedFile } from "../../../src/traceability/git-staged.js";
import type { ExtractedSymbol } from "../../../src/traceability/symbol-extract.js";

const BASE = [
  "// header",
  "export function a() {",
  "  // see REQ-a",
  "  return 1; // one",
  "}",
  "export class B {",
  "  m() {",
  "    // inner note",
  "    return 2;",
  "  }",
  "}",
].join("\n");

function symbol(
  name: string,
  startLine: number,
  endLine: number,
  extra: Partial<ExtractedSymbol> = {},
): ExtractedSymbol {
  return {
    id: `SYM-${name}`,
    name,
    kind: "function",
    role: "behavioral",
    location: { file: "src/a.ts", startLine, endLine },
    hunkRanges: [{ start: startLine + 1, end: startLine + 1 }],
    reqLinks: ["REQ-a"],
    ...extra,
  };
}

const A = symbol("a", 2, 5);
const CLASS_B = symbol("B", 6, 11);
const METHOD_M = symbol("B.m", 7, 10, { partOfEnclosing: true });
const ALL = [A, CLASS_B, METHOD_M];

const change = (content: string, symbols = ALL) =>
  plainCommentOnlyChange({
    symbol: symbols.find((s) => s.name === "a") as ExtractedSymbol,
    content,
    symbols,
    baseContent: BASE,
    baseSymbols: ALL,
  });

describe("plainCommentOnlyChange", () => {
  test("a reworded, added or removed plain comment is no edit of the code", () => {
    expect(change(BASE.replace("see REQ-a", "see REQ-b"))).toBe(true);
    // One line fewer: the declarations after it move up.
    expect(
      change(BASE.replace("  // see REQ-a\n", ""), [
        symbol("a", 2, 4),
        symbol("B", 5, 10),
        symbol("B.m", 6, 9),
      ]),
    ).toBe(true);
    expect(change(BASE.replace("// one", "// uno"))).toBe(true);
  });

  test("anything else is", () => {
    expect(change(BASE)).toBe(false);
    expect(change(BASE.replace("return 1", "return 3"))).toBe(false);
    expect(change(BASE.replace("// one", "// one: x"))).toBe(false);
    expect(change(BASE.replace("  // see REQ-a", "  /** see REQ-a */"))).toBe(
      false,
    );
    expect(change(BASE.replace("  // see REQ-a", "  /* see REQ-a */"))).toBe(
      true,
    );
    expect(change(BASE.replace("  // see REQ-a", "  // eslint-disable"))).toBe(
      false,
    );
  });

  test("a doubt about which declaration is meant says no", () => {
    const edited = BASE.replace("see REQ-a", "see REQ-b");
    const twin = symbol("a", 6, 8);
    expect(change(edited, [A, twin])).toBe(false);
    expect(
      plainCommentOnlyChange({
        symbol: A,
        content: edited,
        symbols: ALL,
        baseContent: undefined,
        baseSymbols: ALL,
      }),
    ).toBe(false);
    expect(
      plainCommentOnlyChange({
        symbol: A,
        content: edited,
        symbols: ALL,
        baseContent: BASE,
        baseSymbols: [CLASS_B],
      }),
    ).toBe(false);
  });

  test("a class holds its linked members' code, not its unlinked members'", () => {
    const edited = BASE.replace("// inner note", "// inner words");
    const klass = (symbols = ALL) =>
      plainCommentOnlyChange({
        symbol: CLASS_B,
        content: edited,
        symbols,
        baseContent: BASE,
        baseSymbols: ALL,
      });
    // The method's own comment is the method's edit; the class has none.
    const unlinked = { ...METHOD_M, partOfEnclosing: undefined };
    expect(klass([A, CLASS_B, unlinked])).toBe(false);
    // A linked member's lines are the class's too, so it is comment-only.
    expect(klass()).toBe(true);
    const inMember = plainCommentOnlyChange({
      symbol: METHOD_M,
      content: edited,
      symbols: ALL,
      baseContent: BASE,
      baseSymbols: ALL,
    });
    expect(inMember).toBe(true);
  });

  test("a file Kibi reads whole says no", () => {
    const sheet = (text: string) =>
      plainCommentOnlyChange({
        symbol: symbol("a", 1, 2, {
          location: { file: "src/a.css", startLine: 1, endLine: 2 },
        }),
        content: text,
        symbols: [],
        baseContent: "a()\n# x",
        baseSymbols: [
          symbol("a", 1, 2, {
            location: { file: "src/a.css", startLine: 1, endLine: 2 },
          }),
        ],
      });
    expect(sheet("a()\n# y")).toBe(false);
  });
});

describe("whole-file records", () => {
  const FILE = [
    "// header",
    "setup(); // boot",
    "export function f() {",
    "  return 1; // one",
    "}",
  ].join("\n");
  const decl = (startLine: number) => [
    { location: { file: "src/s.ts", startLine, endLine: startLine + 2 } },
  ];
  const fileChange = (content: string, base = FILE) =>
    plainCommentOnlyFileChange({
      filePath: "src/s.ts",
      content,
      declarations: decl(3),
      baseContent: base,
      baseDeclarations: decl(3),
    });

  test("only a plain comment below the first declaration is skipped", () => {
    expect(fileChange(FILE.replace("// one", "// uno"))).toBe(true);
    expect(fileChange(FILE.replace("// header", "// head"))).toBe(false);
    expect(fileChange(FILE.replace("// boot", "// start"))).toBe(false);
    expect(fileChange(FILE.replace("return 1", "return 2"))).toBe(false);
  });

  test("a change of layout alone is still an edit", () => {
    expect(
      fileChange(FILE.replace("export function", "export  function")),
    ).toBe(false);
    expect(fileChange(FILE.replace(/\n/g, "\r\n"))).toBe(false);
    expect(fileChange(FILE.replace("// boot", "// boot  "))).toBe(false);
    expect(fileChange(FILE.replace("return", "  return"))).toBe(false);
  });

  test("a file with no declaration keeps every comment", () => {
    const none = (content: string) =>
      plainCommentOnlyFileChange({
        filePath: "src/s.ts",
        content,
        declarations: [],
        baseContent: FILE,
        baseDeclarations: [],
      });
    expect(none(FILE.replace("// one", "// uno"))).toBe(false);
  });

  test("a file Kibi reads whole is read as written", () => {
    expect(
      plainCommentOnlyFileChange({
        filePath: "src/s.css",
        content: "a  # x",
        declarations: [],
        baseContent: "a  # y",
        baseDeclarations: [],
      }),
    ).toBe(false);
  });
});

describe("one code for the gate and the review", () => {
  test("a symbol and a file hash the same lines the receipt will carry", () => {
    const viaSymbol = symbolCode(BASE, A);
    expect(viaSymbol).toEqual(firmEditCode(BASE, 2, 5, { path: "src/a.ts" }));
    expect(viaSymbol?.lines).toBe(3);
    const file = fileCode(BASE, "src/a.ts", ALL);
    expect(file.stripFrom).toBe(1);
    expect(fileCode(BASE, "src/a.ts", []).stripFrom).toBe(
      BASE.split("\n").length,
    );
    expect(symbolCode(BASE, symbol("x", 0, 0))).toBeUndefined();
  });
});

describe("the gate and its note", () => {
  const requirement = (extra: Partial<ExtractedEntity> = {}) =>
    ({
      id: "REQ-a",
      type: "req",
      title: "A",
      status: "open",
      firmness: "firm",
      semantic_text: "Keys expire.",
      source: ".kb/requirements/REQ-a.md",
      ...extra,
    }) as ExtractedEntity;

  const gate = (
    options: Partial<Parameters<typeof createFirmEditGateDiagnostics>[0]>,
    req = requirement(),
  ) =>
    createFirmEditGateDiagnostics({
      symbolsByFile: new Map([["src/a.ts", [A]]]),
      readContent: () => BASE,
      readRequirement: () => req,
      requirementChanged: () => false,
      readReceipt: () => undefined,
      ...options,
    });

  test("a plain-comment-only symbol is noted, not blocked", () => {
    const found = gate({ plainCommentOnly: new Set([A]) });
    expect(found.map((d) => [d.id, d.blocking, d.severity])).toEqual([
      ["firm_edit_comment_only_skipped", false, "info"],
    ]);
    expect(found[0]).toMatchObject({ files: ["src/a.ts"] });
    expect(found[0]?.message).toContain("a in src/a.ts (REQ-a)");
    expect(gate({}).map((d) => d.id)).toEqual(["firm_edit_unreviewed"]);
    expect(
      gate({
        plainCommentOnly: new Set([A]),
        symbolsByFile: new Map([["src/a.ts", [A, CLASS_B]]]),
      }).map((d) => d.id),
    ).toEqual(["firm_edit_unreviewed", "firm_edit_comment_only_skipped"]);
  });

  test("whole-file records are noted too, sorted with the rest", () => {
    const found = gate({
      symbolsByFile: new Map(),
      plainCommentOnlyRecords: [
        { sourceFile: "src/z.ts", symbol: "z", requirementIds: ["REQ-a"] },
        { sourceFile: "src/b.ts", symbol: "b", requirementIds: ["REQ-a"] },
      ],
    });
    expect(found[0]?.files).toEqual(["src/b.ts", "src/z.ts"]);
    expect(found[0]?.message).toContain(
      "b in src/b.ts (REQ-a); z in src/z.ts (REQ-a)",
    );
  });

  test("nothing is noted for a requirement that is not firm, or that the change restates", () => {
    const skipped = { plainCommentOnly: new Set([A]) };
    expect(
      gate(skipped, requirement({ firmness: "default", origin: undefined })),
    ).toEqual([]);
    expect(gate({ ...skipped, requirementChanged: () => true })).toEqual([]);
    expect(gate({ ...skipped, readRequirement: () => undefined })).toEqual([]);
    expect(firmEditStatementLabel("Keys expire.")).toContain("Keys expire.");
  });
});

describe("stagedFirmEditGateOptions finds plain-comment-only edits", () => {
  const knowledge: ExtractionResult[] = [
    {
      entity: requirementEntity(),
      relationships: [],
    },
  ];
  function requirementEntity() {
    return {
      id: "REQ-a",
      type: "req",
      title: "A",
      status: "open",
      source: ".kb/requirements/REQ-a.md",
    } as ExtractedEntity;
  }
  const options = (
    content: string,
    base: string | undefined,
    file: string,
    extra: Partial<Parameters<typeof stagedFirmEditGateOptions>[0]> = {},
  ) =>
    stagedFirmEditGateOptions({
      sourceFiles: [
        { path: file, status: "M", hunkRanges: [], content, diffText: "" },
      ] as StagedFile[],
      extractAll: async () => ALL.map((s) => ({ ...s })),
      extractBase: async () => ALL.map((s) => ({ ...s })),
      changedPaths: new Set([file]),
      knowledge,
      readBaseKnowledge: () => knowledge,
      readChanged: (path) => (path === file ? content : undefined),
      readBase: (path) => (path === file ? base : undefined),
      readContent: () => content,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
      ...extra,
    });

  test("an edited symbol with the same code without plain comments is listed", async () => {
    const gate = await options(
      BASE.replace("see REQ-a", "see REQ-b"),
      BASE,
      "src/a.ts",
    );
    expect([...(gate.plainCommentOnly ?? [])].map((s) => s.name)).toEqual([
      "a",
    ]);
    const code = await options(
      BASE.replace("return 1", "return 3"),
      BASE,
      "src/a.ts",
    );
    expect([...(code.plainCommentOnly ?? [])]).toEqual([]);
    const other = await options(
      BASE.replace("see REQ-a", "see REQ-b"),
      BASE,
      "src/a.css",
    );
    expect([...(other.plainCommentOnly ?? [])]).toEqual([]);
  });

  test("a file-level record that changed only in plain comments is listed apart", async () => {
    const record = {
      entity: {
        id: "SYM-setup",
        type: "symbol",
        title: "setup",
        granularity_reason: "module-level-behavior",
      } as unknown as ExtractedEntity,
      relationships: [
        { type: "implements", from: "SYM-setup", to: "REQ-a" },
      ] as ExtractionResult["relationships"],
      sourceFile: "src/a.ts",
    };
    const edited = BASE.replace("// one", "// uno");
    const quiet = await options(edited, BASE, "src/a.ts", {
      knowledge: [...knowledge, record],
    });
    expect(quiet.removedSymbols).toEqual([]);
    expect(quiet.plainCommentOnlyRecords).toEqual([
      {
        sourceFile: "src/a.ts",
        symbol: "setup",
        requirementIds: ["REQ-a"],
        codeHash: fileCode(edited, "src/a.ts", ALL).hash,
      },
    ]);
    const loud = await options(
      BASE.replace("return 1", "return 3"),
      BASE,
      "src/a.ts",
      {
        knowledge: [...knowledge, record],
      },
    );
    expect(loud.plainCommentOnlyRecords).toEqual([]);
    expect(loud.removedSymbols).toHaveLength(1);
  });
});

describe("stagedFirmEditGateOptions counts a removed decorator or documentation comment", () => {
  const before = [
    "export class C {",
    "  @Roles('admin')",
    "  remove() {",
    "    return 1;",
    "  }",
    "}",
  ].join("\n");
  const after = before.replace("  @Roles('admin')\n", "");
  const member = (startLine: number, endLine: number): ExtractedSymbol => ({
    ...symbol("C.remove", startLine, endLine),
    hunkRanges: [],
  });
  const points = async (diffText: string, baseStart: number) =>
    (
      await stagedFirmEditGateOptions({
        sourceFiles: [
          {
            path: "src/c.ts",
            status: "M",
            hunkRanges: [],
            content: after,
            diffText,
          },
        ] as StagedFile[],
        // The declaration now starts at line 2; before it started at line 2
        // with the decorator, so `remove()` was line 3.
        extractAll: async () => [member(2, 4)],
        extractBase: async () => [
          { ...member(baseStart, 5), name: "C.remove" },
        ],
        changedPaths: new Set(["src/c.ts"]),
        knowledge: [],
        readBaseKnowledge: () => [],
        readChanged: () => after,
        readBase: () => before,
        readContent: () => after,
        readReceipt: () => undefined,
        hasUnstagedChanges: () => false,
      })
    ).deletedAfterByFile?.get("src/c.ts");

  test("lines removed from the top of a declaration count as inside it", async () => {
    // The decorator (old line 2) was removed after new line 1.
    expect(await points("@@ -2 +1,0 @@", 2)).toEqual([1, 2]);
    // Deleting the leading JSDoc/decorator together with a blank/comment line
    // above it (old lines 1..2, overlapping base 2..5) still counts.
    expect(await points("@@ -1,2 +1,0 @@", 2)).toEqual([1, 2]);
  });

  test("deleting a leading JSDoc on a 1-line declaration emits a synthetic hunk", async () => {
    const before = "/** Expires in 90 days. */\nexport const MAX_DAYS = 90;\n";
    const after = "export const MAX_DAYS = 90;\n";
    const single = (startLine: number, endLine: number): ExtractedSymbol =>
      symbol("MAX_DAYS", startLine, endLine, {
        kind: "variable",
        reqLinks: ["REQ-a"],
        hunkRanges: [],
      });
    const gate = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/c.ts",
          status: "M",
          hunkRanges: [],
          content: after,
          diffText: "@@ -1 +0,0 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [single(1, 1)],
      extractBase: async () => [single(1, 2)],
      changedPaths: new Set(["src/c.ts"]),
      knowledge: [],
      readBaseKnowledge: () => [],
      readChanged: () => after,
      readBase: () => before,
      readContent: () => after,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    const [extracted] = gate.symbolsByFile.get("src/c.ts") ?? [];
    expect(extracted?.hunkRanges).toEqual([{ start: 1, end: 1 }]);
    expect(
      firmSymbolEdited(
        gate.symbolsByFile.get("src/c.ts") ?? [],
        gate.deletedAfterByFile?.get("src/c.ts"),
      )(extracted as ExtractedSymbol),
    ).toBe(true);
  });

  test("lines removed above a declaration, outside its old span, do not", async () => {
    expect(await points("@@ -1 +1,0 @@", 2)).toEqual([1]);
    // No declaration starts right after the removal.
    expect(await points("@@ -4 +3,0 @@", 2)).toEqual([3]);
  });
});

describe("a value and a type of one name are one symbol", () => {
  const value = (extra: Partial<ExtractedSymbol> = {}) =>
    symbol("Key", 3, 6, { kind: "variable", hunkRanges: [], ...extra });
  const type = (extra: Partial<ExtractedSymbol> = {}) =>
    symbol("Key", 7, 7, { kind: "type", hunkRanges: [], ...extra });

  test("the pair spans from its first declaration to its last, with both halves' hunks", () => {
    const other = symbol("other", 9, 12);
    const merged = mergeValueTypePairs([
      type({ hunkRanges: [{ start: 7, end: 7 }] }),
      other,
      value({ hunkRanges: [{ start: 4, end: 4 }] }),
    ]);
    expect(merged).toHaveLength(2);
    // The type was listed first but the value starts first: it leads.
    expect(merged.map((entry) => entry.name)).toEqual(["other", "Key"]);
    const key = merged.find((entry) => entry.name === "Key") as ExtractedSymbol;
    expect(key.kind).toBe("variable");
    expect(key.location).toEqual({
      file: "src/a.ts",
      startLine: 3,
      endLine: 7,
    });
    expect(key.hunkRanges).toEqual([
      { start: 4, end: 4 },
      { start: 7, end: 7 },
    ]);
  });

  test("anything but one value and one type of a name is left as it is", () => {
    const same = [
      value(),
      value({ location: { file: "src/a.ts", startLine: 8, endLine: 9 } }),
    ];
    expect(mergeValueTypePairs(same)).toEqual(same);
    const otherFile = [
      value(),
      type({ location: { file: "src/b.ts", startLine: 7, endLine: 7 } }),
    ];
    expect(mergeValueTypePairs(otherFile)).toEqual(otherFile);
    expect(mergeValueTypePairs([value()])).toEqual([value()]);
  });

  test("a plain comment in one half is no edit of the code", () => {
    const base = [
      "export const Key = z.object({",
      "  id: z.string(),",
      "});",
      "export type Key = z.infer<typeof Key>;",
    ].join("\n");
    const content = base.replace("  id", "  // the id\n  id");
    const before = mergeValueTypePairs([
      symbol("Key", 1, 3, { kind: "variable" }),
      symbol("Key", 4, 4, { kind: "type" }),
    ]);
    const after = mergeValueTypePairs([
      symbol("Key", 1, 4, { kind: "variable" }),
      symbol("Key", 5, 5, { kind: "type" }),
    ]);
    expect(
      plainCommentOnlyChange({
        symbol: after[0] as ExtractedSymbol,
        content,
        symbols: after,
        baseContent: base,
        baseSymbols: before,
      }),
    ).toBe(true);
  });

  const cutOff = async (
    diffText: string,
    hunks = [] as ExtractedSymbol["hunkRanges"],
  ) =>
    (
      await stagedFirmEditGateOptions({
        sourceFiles: [
          {
            path: "src/a.ts",
            status: "M",
            hunkRanges: [],
            content: "x",
            diffText,
          },
        ] as StagedFile[],
        extractAll: async () => [value({ hunkRanges: hunks })],
        extractBase: async () => [value(), type()],
        changedPaths: new Set(["src/a.ts"]),
        knowledge: [],
        readBaseKnowledge: () => [],
        readChanged: () => "x",
        readBase: () => "x",
        readContent: () => "x",
        readReceipt: () => undefined,
        hasUnstagedChanges: () => false,
      })
    ).symbolsByFile.get("src/a.ts")?.[0]?.hunkRanges;

  test("lines removed from the end of a declaration count as an edit of it", async () => {
    // The type (old line 7) was removed after the value's last line (6).
    expect(await cutOff("@@ -7 +6,0 @@")).toEqual([{ start: 6, end: 6 }]);
    // Deleting the paired type line together with an adjacent blank/comment
    // line below it (old lines 7..8, straddling base endLine 7) still counts.
    expect(await cutOff("@@ -7,2 +6,0 @@")).toEqual([{ start: 6, end: 6 }]);
  });

  test("an unrelated function between const X and type X does not trigger or invalidate X's firm-edit review", () => {
    const render = (helperBody: string) =>
      [
        "export const X = { days: 90 };",
        "",
        "export function unrelated(): number {",
        `  return ${helperBody};`,
        "}",
        "",
        "export type X = typeof X;",
      ].join("\n");
    const symbols = mergeValueTypePairs([
      symbol("X", 1, 1, { kind: "variable", hunkRanges: [] }),
      symbol("unrelated", 3, 5, { kind: "function", hunkRanges: [] }),
      symbol("X", 7, 7, { kind: "type", hunkRanges: [] }),
    ]);
    const x = symbols.find((entry) => entry.name === "X") as ExtractedSymbol;
    expect(x).toBeDefined();
    // Editing `unrelated` between `const X` and `type X` must not change X's
    // code hash (its firm-edit receipt stays valid).
    const hashBefore = symbolCode(render("1"), x)?.hash;
    const hashAfter = symbolCode(render("2"), x)?.hash;
    expect(hashBefore).toBeDefined();
    expect(hashAfter).toBe(hashBefore);
    // Changing either half of X changes X's code hash.
    const hashTypeChanged = symbolCode(
      render("1").replace("typeof X", "Readonly<typeof X>"),
      x,
    )?.hash;
    expect(hashTypeChanged).not.toBe(hashBefore);
    // A deletion inside `unrelated` or on blank lines between `const X` and
    // `type X` does not mark X as edited.
    expect(firmSymbolEdited(symbols, [2, 3, 4, 6])(x)).toBe(false);

    // An enclosing container around both halves is not an intervening symbol.
    const enclosed = mergeValueTypePairs([
      symbol("NS", 1, 10, { kind: "class", hunkRanges: [] }),
      symbol("X", 2, 3, { kind: "variable", hunkRanges: [] }),
      symbol("X", 4, 5, { kind: "type", hunkRanges: [] }),
    ]);
    const enclosedX = enclosed.find((entry) => entry.name === "X");
    expect(enclosedX?.location).toEqual({
      file: "src/a.ts",
      startLine: 2,
      endLine: 5,
    });
    expect(enclosedX?.spans).toBeUndefined();
  });

  test("deleting the first half of a non-adjacent value+type pair flags the symbol", async () => {
    const baseText = [
      "export const Retention = { days: 90 };",
      "",
      "export function unrelated(): number {",
      "  return 1;",
      "}",
      "",
      "export type Retention = { days: number };",
    ].join("\n");
    const afterText = [
      "",
      "export function unrelated(): number {",
      "  return 1;",
      "}",
      "",
      "export type Retention = { days: number };",
    ].join("\n");
    const req: ExtractedEntity = {
      id: "REQ-a",
      type: "req",
      title: "A",
      status: "open",
      firmness: "firm",
      semantic_text: "Retention is 90 days.",
      source: ".kb/requirements/REQ-a.md",
    } as ExtractedEntity;
    const gateOptions = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/a.ts",
          status: "M",
          hunkRanges: [],
          content: afterText,
          diffText: "@@ -1 +0,0 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [
        symbol("unrelated", 2, 4, {
          kind: "function",
          hunkRanges: [],
          reqLinks: [],
        }),
        symbol("Retention", 6, 6, {
          kind: "type",
          hunkRanges: [],
          reqLinks: ["REQ-a"],
        }),
      ],
      extractBase: async () => [
        symbol("Retention", 1, 1, {
          kind: "variable",
          hunkRanges: [],
          reqLinks: ["REQ-a"],
        }),
        symbol("unrelated", 3, 5, {
          kind: "function",
          hunkRanges: [],
          reqLinks: [],
        }),
        symbol("Retention", 7, 7, {
          kind: "type",
          hunkRanges: [],
          reqLinks: ["REQ-a"],
        }),
      ],
      changedPaths: new Set(["src/a.ts"]),
      knowledge: [{ entity: req, relationships: [] }],
      readBaseKnowledge: () => [{ entity: req, relationships: [] }],
      readChanged: (path) =>
        path === "src/a.ts"
          ? afterText
          : "---\nid: REQ-a\n---\n# A\n\nRetention is 90 days.\n\n## Why\n\nCompliance.\n",
      readBase: (path) =>
        path === "src/a.ts"
          ? baseText
          : "---\nid: REQ-a\n---\n# A\n\nRetention is 90 days.\n\n## Why\n\nCompliance.\n",
      readContent: () => afterText,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    const diagnostics = createFirmEditGateDiagnostics(gateOptions);
    expect(diagnostics.map((d) => d.id)).toEqual(["firm_edit_unreviewed"]);
    expect(diagnostics[0]?.message).toContain("Retention in src/a.ts");
  });

  test("deleting an unrelated function between a non-adjacent value+type pair does not flag or rehash the pair", async () => {
    const baseText = [
      "export const Retention = { days: 90 };",
      "",
      "export function unrelated(): number {",
      "  return 1;",
      "}",
      "",
      "export type Retention = { days: number };",
    ].join("\n");
    const afterText = [
      "export const Retention = { days: 90 };",
      "",
      "",
      "export type Retention = { days: number };",
    ].join("\n");
    const baseRaw = [
      symbol("Retention", 1, 1, {
        kind: "variable",
        hunkRanges: [],
        reqLinks: ["REQ-a"],
      }),
      symbol("unrelated", 3, 5, {
        kind: "function",
        hunkRanges: [],
        reqLinks: [],
      }),
      symbol("Retention", 7, 7, {
        kind: "type",
        hunkRanges: [],
        reqLinks: ["REQ-a"],
      }),
    ];
    const afterRaw = [
      symbol("Retention", 1, 1, {
        kind: "variable",
        hunkRanges: [],
        reqLinks: ["REQ-a"],
      }),
      symbol("Retention", 4, 4, {
        kind: "type",
        hunkRanges: [],
        reqLinks: ["REQ-a"],
      }),
    ];
    const basePaired = mergeValueTypePairs(baseRaw).find(
      (entry) => entry.name === "Retention",
    );
    const afterPaired = mergeValueTypePairs(afterRaw).find(
      (entry) => entry.name === "Retention",
    );
    expect(basePaired?.spans).toEqual([
      { file: "src/a.ts", startLine: 1, endLine: 1 },
      { file: "src/a.ts", startLine: 7, endLine: 7 },
    ]);
    expect(afterPaired?.spans).toEqual([
      { file: "src/a.ts", startLine: 1, endLine: 1 },
      { file: "src/a.ts", startLine: 4, endLine: 4 },
    ]);
    expect(symbolCode(afterText, afterPaired as ExtractedSymbol)?.hash).toBe(
      symbolCode(baseText, basePaired as ExtractedSymbol)?.hash,
    );

    const req: ExtractedEntity = {
      id: "REQ-a",
      type: "req",
      title: "A",
      status: "open",
      firmness: "firm",
      semantic_text: "Retention is 90 days.",
      source: ".kb/requirements/REQ-a.md",
    } as ExtractedEntity;
    const gateOptions = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/a.ts",
          status: "M",
          hunkRanges: [],
          content: afterText,
          diffText: "@@ -3,3 +2,0 @@",
        },
      ] as StagedFile[],
      extractAll: async () => afterRaw,
      extractBase: async () => baseRaw,
      changedPaths: new Set(["src/a.ts"]),
      knowledge: [{ entity: req, relationships: [] }],
      readBaseKnowledge: () => [{ entity: req, relationships: [] }],
      readChanged: (path) =>
        path === "src/a.ts"
          ? afterText
          : "---\nid: REQ-a\n---\n# A\n\nRetention is 90 days.\n\n## Why\n\nCompliance.\n",
      readBase: (path) =>
        path === "src/a.ts"
          ? baseText
          : "---\nid: REQ-a\n---\n# A\n\nRetention is 90 days.\n\n## Why\n\nCompliance.\n",
      readContent: () => afterText,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    expect(createFirmEditGateDiagnostics(gateOptions)).toEqual([]);
  });

  test("deleting a paired type in a replacement hunk that also edits an adjacent line flags the pair, while editing only the adjacent line does not", async () => {
    const baseText = [
      "export const Retention = { days: 90 };",
      "export type Retention = typeof Retention;",
      "export const other = 1;",
    ].join("\n");
    const req: ExtractedEntity = {
      id: "REQ-a",
      type: "req",
      title: "A",
      status: "open",
      firmness: "firm",
      semantic_text: "Retention is 90 days.",
      source: ".kb/requirements/REQ-a.md",
    } as ExtractedEntity;
    const reqDoc =
      "---\nid: REQ-a\n---\n# A\n\nRetention is 90 days.\n\n## Why\n\nCompliance.\n";
    const baseSymbols = [
      symbol("Retention", 1, 1, {
        kind: "variable",
        hunkRanges: [],
        reqLinks: ["REQ-a"],
      }),
      symbol("Retention", 2, 2, {
        kind: "type",
        hunkRanges: [],
        reqLinks: ["REQ-a"],
      }),
      symbol("other", 3, 3, {
        kind: "variable",
        hunkRanges: [],
        reqLinks: [],
      }),
    ];

    // Deleting `export type Retention` together with editing `other` emits a
    // replacement hunk (`@@ -2,2 +2 @@`), whose new-file range lands only on
    // `other`.
    const deletedTypeText = [
      "export const Retention = { days: 90 };",
      "export const other = 2;",
    ].join("\n");
    const deletedTypeGate = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/a.ts",
          status: "M",
          hunkRanges: [{ start: 2, end: 2 }],
          content: deletedTypeText,
          diffText: "@@ -2,2 +2 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [
        symbol("Retention", 1, 1, {
          kind: "variable",
          hunkRanges: [],
          reqLinks: ["REQ-a"],
        }),
        symbol("other", 2, 2, {
          kind: "variable",
          hunkRanges: [{ start: 2, end: 2 }],
          reqLinks: [],
        }),
      ],
      extractBase: async () => baseSymbols,
      changedPaths: new Set(["src/a.ts"]),
      knowledge: [{ entity: req, relationships: [] }],
      readBaseKnowledge: () => [{ entity: req, relationships: [] }],
      readChanged: (path) => (path === "src/a.ts" ? deletedTypeText : reqDoc),
      readBase: (path) => (path === "src/a.ts" ? baseText : reqDoc),
      readContent: () => deletedTypeText,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    const deletedTypeDiagnostics =
      createFirmEditGateDiagnostics(deletedTypeGate);
    expect(deletedTypeDiagnostics.map((d) => d.id)).toEqual([
      "firm_edit_unreviewed",
    ]);
    expect(deletedTypeDiagnostics[0]?.message).toContain(
      "Retention in src/a.ts",
    );

    // Editing `other` alone (`@@ -3 +3 @@`) or inserting lines (`@@ -3,0 +4,2 @@`)
    // without touching `Retention` must not flag `Retention`.
    const onlyOtherText = [
      "export const Retention = { days: 90 };",
      "export type Retention = typeof Retention;",
      "export const other = 2;",
    ].join("\n");
    const onlyOtherGate = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/a.ts",
          status: "M",
          hunkRanges: [{ start: 3, end: 3 }],
          content: onlyOtherText,
          diffText: "@@ -3 +3 @@\n@@ -3,0 +4,2 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [
        symbol("Retention", 1, 1, {
          kind: "variable",
          hunkRanges: [],
          reqLinks: ["REQ-a"],
        }),
        symbol("Retention", 2, 2, {
          kind: "type",
          hunkRanges: [],
          reqLinks: ["REQ-a"],
        }),
        symbol("other", 3, 3, {
          kind: "variable",
          hunkRanges: [{ start: 3, end: 3 }],
          reqLinks: [],
        }),
      ],
      extractBase: async () => baseSymbols,
      changedPaths: new Set(["src/a.ts"]),
      knowledge: [{ entity: req, relationships: [] }],
      readBaseKnowledge: () => [{ entity: req, relationships: [] }],
      readChanged: (path) => (path === "src/a.ts" ? onlyOtherText : reqDoc),
      readBase: (path) => (path === "src/a.ts" ? baseText : reqDoc),
      readContent: () => onlyOtherText,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    expect(createFirmEditGateDiagnostics(onlyOtherGate)).toEqual([]);
  });

  test("replacement hunks respect nested symbols when attributing old-file lines", async () => {
    const baseText = [
      "export class C {",
      "  m() {",
      "    const x = 1;",
      "    return x;",
      "  }",
      "}",
    ].join("\n");
    const afterText = [
      "export class C {",
      "  m() {",
      "    return 2;",
      "  }",
      "}",
    ].join("\n");
    const baseClass = symbol("C", 1, 6, {
      kind: "class",
      hunkRanges: [],
      reqLinks: ["REQ-a"],
    });
    const baseMethod = symbol("C.m", 2, 5, {
      kind: "method",
      hunkRanges: [],
      reqLinks: [],
    });
    const afterClass = symbol("C", 1, 5, {
      kind: "class",
      hunkRanges: [],
      reqLinks: ["REQ-a"],
    });
    const afterMethod = symbol("C.m", 2, 4, {
      kind: "method",
      hunkRanges: [{ start: 3, end: 3 }],
      reqLinks: [],
    });

    // Editing lines 3..4 inside C.m does not flag enclosing class C.
    const nestedOnly = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/a.ts",
          status: "M",
          hunkRanges: [{ start: 3, end: 3 }],
          content: afterText,
          diffText: "@@ -3,2 +3 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [afterClass, afterMethod],
      extractBase: async () => [baseClass, baseMethod],
      changedPaths: new Set(["src/a.ts"]),
      knowledge: [],
      readBaseKnowledge: () => [],
      readChanged: () => afterText,
      readBase: () => baseText,
      readContent: () => afterText,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    expect(nestedOnly.symbolsByFile.get("src/a.ts")?.[0]?.hunkRanges).toEqual(
      [],
    );

    // Editing class C's own line 1 together with C.m's line 2 DOES flag class C.
    const touchesClass = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/a.ts",
          status: "M",
          hunkRanges: [{ start: 2, end: 2 }],
          content: afterText,
          diffText: "@@ -1,2 +2 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [afterClass, afterMethod],
      extractBase: async () => [baseClass, baseMethod],
      changedPaths: new Set(["src/a.ts"]),
      knowledge: [],
      readBaseKnowledge: () => [],
      readChanged: () => afterText,
      readBase: () => baseText,
      readContent: () => afterText,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    expect(touchesClass.symbolsByFile.get("src/a.ts")?.[0]?.hunkRanges).toEqual(
      [{ start: 5, end: 5 }],
    );

    // Pure deletions inside a nested unlinked method do not mark the enclosing
    // class as edited, inside a linked one they do, as does a deletion on the
    // class's own line.
    expect(firmSymbolEdited([afterClass, afterMethod], [3])(afterClass)).toBe(
      false,
    );
    const linkedMethod = { ...afterMethod, partOfEnclosing: true as const };
    expect(firmSymbolEdited([afterClass, linkedMethod], [3])(afterClass)).toBe(
      true,
    );
    expect(firmSymbolEdited([afterClass, afterMethod], [1])(afterClass)).toBe(
      true,
    );

    // A nested method starting on the same line as the enclosing class still
    // counts as nested (startLine equal, endLine strictly inside), so editing
    // only within that method does not flag the enclosing class.
    const sameStartMethod = symbol("C.m", 1, 4, {
      kind: "method",
      hunkRanges: [],
      reqLinks: [],
    });
    const sameStartOnly = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/a.ts",
          status: "M",
          hunkRanges: [{ start: 2, end: 2 }],
          content: afterText,
          diffText: "@@ -2,2 +2 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [afterClass, afterMethod],
      extractBase: async () => [baseClass, sameStartMethod],
      changedPaths: new Set(["src/a.ts"]),
      knowledge: [],
      readBaseKnowledge: () => [],
      readChanged: () => afterText,
      readBase: () => baseText,
      readContent: () => afterText,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    expect(
      sameStartOnly.symbolsByFile.get("src/a.ts")?.[0]?.hunkRanges,
    ).toEqual([]);
  });

  test("the base is not read for code that implements no requirement", async () => {
    let asked = 0;
    const gate = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/a.ts",
          status: "M",
          hunkRanges: [],
          content: "x",
          diffText: "@@ -7 +6,0 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [value({ reqLinks: [] })],
      extractBase: async () => {
        asked += 1;
        return [value(), type()];
      },
      changedPaths: new Set(["src/a.ts"]),
      knowledge: [],
      readBaseKnowledge: () => [],
      readChanged: () => "x",
      readBase: () => "x",
      readContent: () => "x",
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    expect(gate.symbolsByFile.get("src/a.ts")?.[0]?.hunkRanges).toEqual([]);
    expect(asked).toBe(0);
  });

  test("a removal elsewhere, or a symbol the change already edits, is left as it is", async () => {
    // Old line 2 lies inside the value, which the removal edits in place.
    expect(await cutOff("@@ -2 +1,0 @@")).toEqual([]);
    // Old line 9 was outside every declaration.
    expect(await cutOff("@@ -9 +8,0 @@")).toEqual([]);
    expect(await cutOff("@@ -7 +6,0 @@", [{ start: 4, end: 4 }])).toEqual([
      { start: 4, end: 4 },
    ]);
  });
});

describe("lines removed from a declaration made of several clauses", () => {
  // p/1 has a clause on each side of q/1; the last one is removed.
  const before = "p(a).\nq(a).\np(b).\n";
  const after = "p(a).\nq(a).\n";
  const predicate = (name: string, lines: number[]): ExtractedSymbol =>
    symbol(name, lines[0] as number, lines.at(-1) as number, {
      hunkRanges: [],
      ...(lines.length > 1
        ? { clauses: lines.map((line) => ({ startLine: line, endLine: line })) }
        : {}),
    });

  test("are judged by the lines its clauses held before the change", async () => {
    const gate = await stagedFirmEditGateOptions({
      sourceFiles: [
        {
          path: "src/p.pl",
          status: "M",
          hunkRanges: [],
          content: after,
          diffText: "@@ -3 +2,0 @@",
        },
      ] as StagedFile[],
      extractAll: async () => [predicate("p/1", [1]), predicate("q/1", [2])],
      extractBase: async () => [
        predicate("p/1", [1, 3]),
        predicate("q/1", [2]),
      ],
      changedPaths: new Set(["src/p.pl"]),
      knowledge: [],
      readBaseKnowledge: () => [],
      readChanged: () => after,
      readBase: () => before,
      readContent: () => after,
      readReceipt: () => undefined,
      hasUnstagedChanges: () => false,
    });
    const symbols = gate.symbolsByFile.get("src/p.pl") ?? [];
    expect(
      symbols.map((item) => [
        item.name,
        firmSymbolEdited(
          symbols,
          gate.deletedAfterByFile?.get("src/p.pl"),
        )(item),
      ]),
    ).toEqual([
      ["p/1", true],
      ["q/1", false],
    ]);
  });

  test("one removal inside a declaration is enough, wherever the others were", () => {
    const outer = symbol("outer", 1, 5, { hunkRanges: [] });
    const inner = symbol("inner", 2, 4, {
      hunkRanges: [],
      partOfEnclosing: true,
    });
    const edited = firmSymbolEdited([outer, inner], [3, 9]);
    expect(edited(inner)).toBe(true);
    expect(edited(outer)).toBe(true);
    const unlinked = { ...inner, partOfEnclosing: undefined };
    expect(firmSymbolEdited([outer, unlinked], [3, 9])(outer)).toBe(false);
    expect(firmSymbolEdited([outer, inner], [5])(inner)).toBe(false);
  });
});

describe("the code of a declaration with others' clauses inside its span", () => {
  const spanning = (others?: number[]) =>
    symbol("count/1", 1, 3, {
      location: { file: "src/p.pl", startLine: 1, endLine: 3 },
      ...(others === undefined ? {} : { otherLines: () => new Set(others) }),
    });
  const hash = (content: string, others?: number[]) =>
    symbolCode(content, spanning(others))?.hash;
  const content = "count(1).\nother(a).\ncount(9).";

  test("leaves their lines out, so editing them keeps the hash", () => {
    const edited = content.replace("other(a).", "other(b).");
    expect(hash(edited, [2])).toBe(hash(content, [2]) as string);
    expect(hash(content.replace("(9)", "(8)"), [2])).not.toBe(
      hash(content, [2]),
    );
    expect(symbolCode(content, spanning([2]))?.lines).toBe(2);
  });

  test("is the whole span when nobody else's lines are in it", () => {
    // The hash every receipt recorded before clause lines were known.
    expect(hash(content, [])).toBe(hash(content) as string);
    expect(hash(content)).toBe(
      `sha256:${createHash("sha256").update(content).digest("hex")}`,
    );
  });
});
