import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type CodeContradiction,
  codeContradictionPath,
  parseCodeContradiction,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  firmEditCodeHash,
  firmEditFileHash,
  firmEditLegacyReceiptPath,
  firmEditReceiptPath,
  firmEditStatementHash,
  firmEditStatementVersion,
  parseFirmEditReceipt,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import type { IndexedSymbol } from "@getkibi/agent-core/knowledge-index";
import { KbRejection } from "../../../src/cli-errors.js";
import type { ExtractionResult } from "../../../src/extractors/markdown.js";
import * as maintenance from "../../../src/plugins/maintenance-source-analysis.js";
import { runChangedGate } from "../../../src/public/operations/changed-check.js";
import {
  type FirmEditReviewEntry,
  REVIEW_FIRM_EDIT_DEPS,
  type ReviewFirmEditDeps,
  executeReviewFirmEdit,
  nothingToConfirm,
  unattestedKeepsMessage,
} from "../../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../../src/public/operations/types.js";
import type { ExtractedSymbol } from "../../../src/traceability/symbol-extract.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const SOURCE = [
  "export function expireKey(at: number, now: number): boolean {",
  "  return now - at > 90;",
  "}",
  "",
  "export function renderKey(key: string): string {",
  "  return key;",
  "}",
  "",
].join("\n");

const STATEMENT = "API keys must expire ninety days after they are created.";
const VERSION = firmEditStatementVersion(STATEMENT);

function write(root: string, file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

const REASON = "Keys that never expire stay valid after their holder leaves.";

function requirement(id: string, frontmatter = "", reason = REASON): string {
  const context = reason === "" ? "" : `\n## Context\n\n${reason}\n`;
  return `---\nid: ${id}\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n${frontmatter}---\n\n${STATEMENT}\n${context}`;
}

function workspace(): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-firm-edit-review-"));
  roots.push(root);
  write(
    root,
    ".kb/requirements/REQ-key-expiry.md",
    requirement("REQ-key-expiry"),
  );
  write(
    root,
    ".kb/requirements/REQ-agent-pick.md",
    requirement("REQ-agent-pick", "origin:\n  kind: agent\n"),
  );
  write(
    root,
    ".kb/requirements/REQ-old.md",
    requirement("REQ-old").replace("status: open", "status: superseded"),
  );
  write(root, ".kb/requirements/REQ-other.md", requirement("REQ-other"));
  write(root, "src/keys.ts", SOURCE);
  return root;
}

function symbol(
  name: string,
  startLine: number,
  endLine: number,
  reqLinks: string[],
): ExtractedSymbol {
  return {
    id: `SYM-${name}`,
    name,
    kind: "function",
    role: "behavioral",
    location: { file: "src/keys.ts", startLine, endLine },
    hunkRanges: [],
    reqLinks,
  };
}

const SYMBOLS = [
  symbol("expireKey", 1, 3, ["REQ-key-expiry"]),
  symbol("renderKey", 5, 7, ["REQ-key-expiry", "REQ-other"]),
];

const calls: string[] = [];
const gateCalls: string[][] = [];
const deps: ReviewFirmEditDeps = {
  symbolsOf: async (_root, sourceFile, content) => {
    calls.push(`${sourceFile}:${content.length}`);
    return SYMBOLS;
  },
  readStaged: () => undefined,
  indexedSymbols: () => [],
  headKnowledge: () => [],
  readHead: () => undefined,
  changedGate: async (_root, sourceFiles) => {
    gateCalls.push([...(sourceFiles ?? [])]);
    return {
      exitCode: 0,
      stdout: JSON.stringify({ structuredContent: { messages: [] } }),
    };
  },
  now: () => new Date("2026-11-16T10:00:00.000Z"),
};

const receiptFile = (symbolName: string, requirementId = "REQ-key-expiry") =>
  firmEditReceiptPath(requirementId, "src/keys.ts", symbolName) as string;
const receiptName = (symbolName: string) =>
  path.basename(receiptFile(symbolName));

function context(root: string): OperationContext {
  return { workspaceRoot: root } as OperationContext;
}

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

async function refusal(
  root: string,
  reviews: FirmEditReviewEntry[],
  withDeps: ReviewFirmEditDeps = deps,
): Promise<string> {
  try {
    await executeReviewFirmEdit({ reviews }, context(root), withDeps);
  } catch (error) {
    expect(error).toBeInstanceOf(KbRejection);
    const rejection = error as KbRejection;
    expect(rejection.code).toBe("VALIDATION_FAILED");
    expect(rejection.issues).toEqual([
      { rule: "firm_edit_review_invalid", field: "reviews" },
    ]);
    return rejection.message;
  }
  throw new Error("expected a refusal");
}

describe("executeReviewFirmEdit", () => {
  test("writes one receipt per entry, bound to the statement and the code", async () => {
    const root = workspace();
    calls.length = 0;
    const result = await executeReviewFirmEdit(
      {
        reviews: [
          entry({
            requirementId: " REQ-key-expiry ",
            sourceFile: "./src/keys.ts",
            symbol: " expireKey ",
            note: "  Still ninety days. ",
            requestQuote: "  fix the off-by-one ",
          }),
          entry({ symbol: "renderKey", verdict: "changes", requestQuote: " " }),
        ],
      },
      context(root),
      deps,
    );
    // The file is analysed once however many of its symbols are reviewed.
    expect(calls).toEqual([`src/keys.ts:${SOURCE.length}`]);
    const expirePath = receiptFile("expireKey");
    const renderPath = receiptFile("renderKey");
    const expire = {
      version: 1,
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      verdict: "keeps",
      note: "Still ninety days.",
      requestQuote: "fix the off-by-one",
      statementHash: firmEditStatementHash(STATEMENT),
      codeHash: firmEditCodeHash(SOURCE, 1, 3),
      // The file imports nothing: the hash of an empty list.
      importsHash: `sha256:${createHash("sha256").update("").digest("hex")}`,
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-11-16T10:00:00.000Z",
    };
    expect(
      parseFirmEditReceipt(readFileSync(path.join(root, expirePath), "utf8")),
    ).toEqual(expire as never);
    const render = parseFirmEditReceipt(
      readFileSync(path.join(root, renderPath), "utf8"),
    );
    expect(render?.verdict).toBe("changes");
    expect(render?.requestQuote).toBeUndefined();
    expect(render?.codeHash).toBe(firmEditCodeHash(SOURCE, 5, 7) as string);
    expect(
      readdirSync(
        path.join(root, ".kb/firm-edit-reviews/REQ-key-expiry"),
      ).sort(),
    ).toEqual([receiptName("expireKey"), receiptName("renderKey")].sort());
    expect(result.structuredContent).toEqual({
      aliasesApplied: [
        "reviews[1].statementVersion ignored: a changes review does not record it",
      ],
      dryRun: false,
      receipts: [
        { path: expirePath, ...expire },
        { path: renderPath, ...(render as object) },
      ],
      check: {
        changed: true,
        commitAllowed: true,
        violations: [],
        count: 0,
        diagnostics: [],
        qualityDiagnostics: [],
        messages: [],
      },
    });
    expect(result.content).toEqual([
      {
        type: "text",
        text: [
          "Recorded 2 firm-edit reviews: REQ-key-expiry keeps (expireKey in src/keys.ts); REQ-key-expiry changes (renderKey in src/keys.ts).",
          "A receipt is the agent's judgment, not the person's approval; it stops matching when the requirement or the code changes.",
          'A "changes" verdict keeps kibi check --staged blocked. If you recommend keeping the change to REQ-key-expiry, send the review again with side "make_change" and conflictQuestion (your question to the person), which records it as an assumption they settle before the pull request; otherwise undo the edit. Do not stop to wait.',
          "kb_check {changed:true} on the reviewed files, with these receipts: ✓ A commit of these changes passes the commit gate.",
        ].join("\n"),
      },
      {
        type: "text",
        text: "Read as the canonical input: reviews[1].statementVersion ignored: a changes review does not record it.",
      },
    ]);
  });

  test("a value and a type of one name are reviewed as one symbol spanning both", async () => {
    const root = workspace();
    const result = await executeReviewFirmEdit(
      { reviews: [entry({ symbol: "expireKey" })] },
      context(root),
      {
        ...deps,
        symbolsOf: async () => [
          { ...symbol("expireKey", 3, 3, ["REQ-key-expiry"]), kind: "type" },
          symbol("expireKey", 1, 2, ["REQ-key-expiry"]),
        ],
      },
    );
    expect(result).toBeDefined();
    const receipt = parseFirmEditReceipt(
      readFileSync(path.join(root, receiptFile("expireKey")), "utf8"),
    );
    expect(receipt).toMatchObject({
      startLine: 1,
      endLine: 3,
      codeHash: firmEditCodeHash(SOURCE, 1, 3),
    });
  });

  test("gives the commit gate's verdict on the reviewed files once each", async () => {
    const root = workspace();
    gateCalls.length = 0;
    await executeReviewFirmEdit(
      { reviews: [entry(), entry({ symbol: "renderKey" })] },
      context(root),
      deps,
    );
    expect(gateCalls).toEqual([["src/keys.ts"]]);
    gateCalls.length = 0;
    await executeReviewFirmEdit(
      { dryRun: true, reviews: [entry()] },
      context(root),
      deps,
    );
    expect(gateCalls).toEqual([]);
    expect(REVIEW_FIRM_EDIT_DEPS.changedGate).toBe(runChangedGate);
  });

  test("a gate that cannot run is reported and the receipt stays written", async () => {
    const root = workspace();
    for (const thrown of [new Error("no git"), "plain"]) {
      const result = await executeReviewFirmEdit(
        { reviews: [entry()] },
        context(root),
        {
          ...deps,
          changedGate: async () => {
            throw thrown;
          },
        },
      );
      const reason = thrown instanceof Error ? thrown.message : thrown;
      expect(
        (result.structuredContent as Record<string, unknown>).checkError,
      ).toBe(reason);
      expect(
        (result.structuredContent as Record<string, unknown>).check,
      ).toBeUndefined();
      expect((result.content[0] as { text: string }).text).toEndWith(
        `kb_check {changed:true} on the reviewed files could not run: ${reason}`,
      );
      expect(existsSync(path.join(root, receiptFile("expireKey")))).toBe(true);
    }
  });

  test("names each requirement a changes verdict leaves blocked once", async () => {
    const root = workspace();
    const result = await executeReviewFirmEdit(
      {
        dryRun: true,
        reviews: [
          entry({ verdict: "changes" }),
          entry({ symbol: "renderKey", verdict: "changes" }),
          entry({
            requirementId: "REQ-other",
            symbol: "renderKey",
            verdict: "changes",
          }),
        ],
      },
      context(root),
      deps,
    );
    expect(result.content[0]?.text).toEndWith(
      'If you recommend keeping the change to REQ-key-expiry, REQ-other, send the review again with side "make_change" and conflictQuestion (your question to the person), which records it as an assumption they settle before the pull request; otherwise undo the edit. Do not stop to wait.',
    );
  });

  test("a second review of the same symbol replaces the first", async () => {
    const root = workspace();
    await executeReviewFirmEdit({ reviews: [entry()] }, context(root), deps);
    await executeReviewFirmEdit(
      { reviews: [entry({ note: "Rechecked." })] },
      context(root),
      deps,
    );
    const file = path.join(root, receiptFile("expireKey"));
    expect(parseFirmEditReceipt(readFileSync(file, "utf8"))?.note).toBe(
      "Rechecked.",
    );
    expect(readdirSync(path.dirname(file))).toEqual([receiptName("expireKey")]);
  });

  test("a review replaces the receipt an earlier release wrote for the pair", async () => {
    const root = workspace();
    const legacy = firmEditLegacyReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "expireKey",
    ) as string;
    const legacyRender = firmEditLegacyReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "renderKey",
    ) as string;
    const old = {
      version: 1 as const,
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      verdict: "keeps" as const,
      note: "old",
      statementHash: "sha256:old",
      codeHash: "sha256:old",
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-11-01T00:00:00.000Z",
    };
    write(root, legacy, serializeFirmEditReceipt(old));
    // A legacy file holding another pair's receipt is left alone.
    write(
      root,
      legacyRender,
      serializeFirmEditReceipt({ ...old, sourceFile: "src/key_s.ts" }),
    );
    await executeReviewFirmEdit(
      { reviews: [entry(), entry({ symbol: "renderKey" })] },
      context(root),
      deps,
    );
    expect(existsSync(path.join(root, legacy))).toBe(false);
    expect(existsSync(path.join(root, legacyRender))).toBe(true);
    expect(existsSync(path.join(root, receiptFile("expireKey")))).toBe(true);
  });

  test("a source path too long for one flat file name still gets a receipt", async () => {
    const root = workspace();
    const long = `src/${"a".repeat(120)}/${"b".repeat(140)}/keys.ts`;
    write(root, long, SOURCE);
    const result = await executeReviewFirmEdit(
      { reviews: [entry({ sourceFile: long })] },
      context(root),
      deps,
    );
    const written = (
      result.structuredContent as { receipts: { path: string }[] }
    ).receipts[0]?.path as string;
    expect(written).toBe(
      firmEditReceiptPath("REQ-key-expiry", long, "expireKey") as string,
    );
    expect(existsSync(path.join(root, written))).toBe(true);
  });

  test("a receipt says how many lines its hash covers when plain comments were left out", async () => {
    const root = workspace();
    const commented = [
      "export function expireKey(at: number, now: number): boolean {",
      "  // keys live ninety days",
      "  return now - at > 90;",
      "}",
      "",
    ].join("\n");
    write(root, "src/keys.ts", commented);
    const withComments: ReviewFirmEditDeps = {
      ...deps,
      symbolsOf: async () => [symbol("expireKey", 1, 4, ["REQ-key-expiry"])],
    };
    const result = await executeReviewFirmEdit(
      { reviews: [entry()] },
      context(root),
      withComments,
    );
    const [receipt] = (
      result.structuredContent as { receipts: Record<string, unknown>[] }
    ).receipts;
    // Four lines in the span, three in the hash, and the rule began at its top.
    expect(receipt).toMatchObject({
      startLine: 1,
      endLine: 4,
      codeLines: 3,
      codeHash: firmEditCodeHash(commented, 1, 4, { path: "src/keys.ts" }),
    });
    expect(receipt).not.toHaveProperty("stripFrom");
    expect(
      parseFirmEditReceipt(
        readFileSync(path.join(root, receiptFile("expireKey")), "utf8"),
      ),
    ).toMatchObject({ codeLines: 3 });

    // A span with no plain comment records no line count.
    write(root, "src/keys.ts", SOURCE);
    const plain = await executeReviewFirmEdit(
      { reviews: [entry()] },
      context(root),
      deps,
    );
    expect(
      (plain.structuredContent as { receipts: Record<string, unknown>[] })
        .receipts[0],
    ).not.toHaveProperty("codeLines");
  });

  test("a whole-file receipt records where plain comments began to be left out", async () => {
    const root = workspace();
    const file = `// header stays part of the code\n${[
      "export function expireKey(at: number, now: number): boolean {",
      "  // keys live ninety days",
      "  return now - at > 90;",
      "}",
      "",
    ].join("\n")}`;
    write(root, "src/keys.ts", file);
    const result = await executeReviewFirmEdit(
      { reviews: [entry({ symbol: "keys module" })] },
      context(root),
      {
        ...deps,
        symbolsOf: async () => [symbol("expireKey", 2, 5, [])],
        indexedSymbols: () => [
          {
            id: "SYM-keys-module",
            title: "keys module",
            implements: ["REQ-key-expiry"],
            coveredBy: [],
            executableFor: [],
          },
        ],
      },
    );
    const [receipt] = (
      result.structuredContent as { receipts: Record<string, unknown>[] }
    ).receipts;
    expect(receipt).toMatchObject({
      startLine: 1,
      endLine: 6,
      codeLines: 5,
      stripFrom: 1,
    });
  });

  test("a coarse symbol is bound to its whole file, as the commit gate judges it", async () => {
    const root = workspace();
    const coarse = (extra: Partial<IndexedSymbol>): ReviewFirmEditDeps => ({
      ...deps,
      indexedSymbols: (_root, sourceFile) =>
        sourceFile === "src/keys.ts" || sourceFile === "src/gone.ts"
          ? [
              {
                id: "SYM-keys-module",
                title: "keys module",
                implements: ["REQ-key-expiry"],
                coveredBy: [],
                executableFor: [],
                ...extra,
              },
            ]
          : [],
    });
    for (const extra of [{ line: 5, endLine: 7 }, { line: 5 }, {}]) {
      const result = await executeReviewFirmEdit(
        { reviews: [entry({ symbol: "keys module" })] },
        context(root),
        coarse(extra),
      );
      expect(
        (result.structuredContent as { receipts: Record<string, unknown>[] })
          .receipts[0],
      ).toMatchObject({
        symbol: "keys module",
        codeHash: firmEditFileHash(SOURCE),
        startLine: 1,
        endLine: SOURCE.split("\n").length,
      });
    }
    // A file the workspace removed is reviewed as removed when HEAD has it,
    // and cannot be read otherwise.
    const gone = (head: string | undefined) => ({
      ...coarse({}),
      readHead: (_root: string, file: string) =>
        file === "src/gone.ts" ? head : undefined,
    });
    const removed = await executeReviewFirmEdit(
      {
        reviews: [entry({ symbol: "keys module", sourceFile: "src/gone.ts" })],
      },
      context(root),
      gone("{}\n"),
    );
    expect(
      (removed.structuredContent as { receipts: Record<string, unknown>[] })
        .receipts[0],
    ).toMatchObject({
      codeHash: FIRM_EDIT_REMOVED_CODE_HASH,
      startLine: 0,
      endLine: 0,
    });
    expect(
      await refusal(
        root,
        [entry({ symbol: "keys module", sourceFile: "src/gone.ts" })],
        gone(undefined),
      ),
    ).toBe("src/gone.ts cannot be read.");
    expect(await refusal(root, [entry({ symbol: "other" })], coarse({}))).toBe(
      'other in src/keys.ts does not implement REQ-key-expiry. Symbols there that implement it: expireKey, renderKey, keys module.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].symbol = "other".',
    );
  });

  test("refuses a binary or non-UTF-8 source file", async () => {
    const root = workspace();
    for (const text of [`${SOURCE}// caf\uFFFD\n`, `${SOURCE}\u0000`]) {
      write(root, "src/keys.ts", text);
      expect(await refusal(root, [entry()])).toBe(
        "src/keys.ts is binary or not UTF-8 text, so Kibi cannot read the firm code in it; restore it as UTF-8 source before recording a review.",
      );
    }
  });

  test("a symbol the workspace removed since HEAD is reviewed as removed", async () => {
    const root = workspace();
    const record = (
      title: string,
      sourceFile: string,
      to = "REQ-key-expiry",
    ): ExtractionResult =>
      ({
        entity: {
          id: `SYM-${title}`,
          type: "symbol",
          title,
          source: ".kb/symbols.yaml",
        },
        relationships: [{ type: "implements", from: `SYM-${title}`, to }],
        sourceFile,
      }) as ExtractionResult;
    const removed: ReviewFirmEditDeps = {
      ...deps,
      headKnowledge: () => [
        record("dropKey", "src/keys.ts"),
        record("goneFile", "src/gone.ts"),
        record("otherRule", "src/keys.ts", "REQ-other"),
      ],
    };
    const result = await executeReviewFirmEdit(
      {
        reviews: [
          entry({ symbol: "dropKey" }),
          entry({ symbol: "goneFile", sourceFile: "src/gone.ts" }),
        ],
      },
      context(root),
      removed,
    );
    expect(
      (
        result.structuredContent as { receipts: Record<string, unknown>[] }
      ).receipts.map((receipt) => [
        receipt.symbol,
        receipt.codeHash,
        receipt.startLine,
        receipt.endLine,
      ]),
    ).toEqual([
      ["dropKey", FIRM_EDIT_REMOVED_CODE_HASH, 0, 0],
      ["goneFile", FIRM_EDIT_REMOVED_CODE_HASH, 0, 0],
    ]);
    // A record HEAD has for another requirement, or another file, is not it.
    expect(
      await refusal(root, [entry({ symbol: "otherRule" })], removed),
    ).toContain("otherRule in src/keys.ts does not implement REQ-key-expiry.");
    expect(
      await refusal(
        root,
        [entry({ symbol: "dropKey", sourceFile: "src/gone.ts" })],
        removed,
      ),
    ).toBe("src/gone.ts cannot be read.");
  });

  test("a declaration the file stops exporting is reviewed as removed", async () => {
    const root = workspace();
    const head = "export function expireKey() {}\n";
    const internal = {
      ...symbol("expireKey", 1, 3, ["REQ-key-expiry"]),
      exported: false as const,
    };
    const headRecord = {
      entity: {
        id: "SYM-expireKey",
        type: "symbol",
        title: "expireKey",
        source: ".kb/symbols.yaml",
      },
      relationships: [
        { type: "implements", from: "SYM-expireKey", to: "REQ-key-expiry" },
      ],
      sourceFile: "src/keys.ts",
    } as ExtractionResult;
    const codeHash = async (
      headSymbol: ExtractedSymbol,
      extra: Partial<ReviewFirmEditDeps> = {},
    ) => {
      const result = await executeReviewFirmEdit(
        { reviews: [entry()] },
        context(root),
        {
          ...deps,
          symbolsOf: async (_root, _file, content) =>
            content === SOURCE
              ? [internal]
              : [symbol("otherKey", 9, 9, []), headSymbol],
          headKnowledge: () => [headRecord],
          readHead: () => head,
          ...extra,
        },
      );
      return (
        result.structuredContent as { receipts: Record<string, unknown>[] }
      ).receipts[0]?.codeHash;
    };
    const exported = symbol("expireKey", 1, 1, []);
    const edited = firmEditCodeHash(SOURCE, 1, 3);
    expect(await codeHash(exported)).toBe(FIRM_EDIT_REMOVED_CODE_HASH);
    // Internal at HEAD too, another name exported there, no HEAD file or no
    // HEAD record: the code in the file is what is reviewed.
    expect(await codeHash({ ...exported, exported: false })).toBe(edited);
    expect(await codeHash(symbol("renderKey", 1, 1, []))).toBe(edited);
    expect(await codeHash(exported, { readHead: () => undefined })).toBe(
      edited,
    );
    expect(await codeHash(exported, { headKnowledge: () => [] })).toBe(edited);
  });

  test("a declaration the HEAD file has and the file no longer declares is reviewed as removed", async () => {
    const root = workspace();
    const head = "export function oldKey() {}\n";
    const asked: string[] = [];
    const moved: ReviewFirmEditDeps = {
      ...deps,
      symbolsOf: async (_root, _file, content) =>
        content === head ? [symbol("oldKey", 1, 1, [])] : SYMBOLS,
      readHead: (_root, file) => {
        asked.push(file);
        return head;
      },
    };
    const result = await executeReviewFirmEdit(
      { reviews: [entry({ symbol: "oldKey" })] },
      context(root),
      moved,
    );
    expect(
      (
        result.structuredContent as { receipts: Record<string, unknown>[] }
      ).receipts.map((receipt) => [
        receipt.symbol,
        receipt.codeHash,
        receipt.startLine,
        receipt.endLine,
      ]),
    ).toEqual([["oldKey", FIRM_EDIT_REMOVED_CODE_HASH, 0, 0]]);
    expect(asked).toEqual(["src/keys.ts"]);
    // A name HEAD's file does not declare either, or a file HEAD lacks, is
    // still refused.
    expect(
      await refusal(root, [entry({ symbol: "neverKey" })], moved),
    ).toContain("neverKey in src/keys.ts does not implement REQ-key-expiry.");
    expect(
      await refusal(root, [entry({ symbol: "oldKey" })], {
        ...moved,
        readHead: () => undefined,
      }),
    ).toContain("oldKey in src/keys.ts does not implement REQ-key-expiry.");
    // A name the file still declares, for another requirement, is not removed.
    asked.length = 0;
    expect(
      await refusal(root, [entry({ symbol: "renderKey" })], {
        ...moved,
        symbolsOf: async () => [symbol("renderKey", 5, 7, ["REQ-other"])],
      }),
    ).toContain("renderKey in src/keys.ts does not implement REQ-key-expiry.");
    expect(asked).toEqual([]);
  });

  test("a name the file still declares but no longer as the rule's code is removed when HEAD linked it", async () => {
    const root = workspace();
    const head = "export function oldKey() {}\n";
    const record = (
      title: string,
      sourceFile: string,
      to = "REQ-key-expiry",
    ): ExtractionResult =>
      ({
        entity: {
          id: `SYM-${title}`,
          type: "symbol",
          title,
          source: ".kb/symbols.yaml",
        },
        relationships: [{ type: "implements", from: `SYM-${title}`, to }],
        sourceFile,
      }) as ExtractionResult;
    // The current record of oldKey stays in the file, so only HEAD's link
    // and the declaration still read from HEAD make it removed.
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-oldKey",
        "    title: oldKey",
        "    sourceFile: src/keys.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-key-expiry",
        "",
      ].join("\n"),
    );
    // The workspace file declares oldKey and renderKey, linked to no rule.
    const left: ReviewFirmEditDeps = {
      ...deps,
      symbolsOf: async (_root, _file, content) =>
        content === head
          ? [symbol("oldKey", 1, 1, []), symbol("renderKey", 1, 1, [])]
          : [
              symbol("oldKey", 1, 3, []),
              symbol("renderKey", 5, 7, ["REQ-other"]),
              symbol("expireKey", 1, 3, ["REQ-key-expiry"]),
            ],
      readHead: () => head,
      headKnowledge: () => [
        record("oldKey", "src/keys.ts"),
        record("renderKey", "src/keys.ts", "REQ-other"),
        record("movedKey", "src/other.ts"),
      ],
    };
    const result = await executeReviewFirmEdit(
      { reviews: [entry({ symbol: "oldKey" })] },
      context(root),
      left,
    );
    expect(
      (
        result.structuredContent as { receipts: Record<string, unknown>[] }
      ).receipts.map((receipt) => [receipt.symbol, receipt.codeHash]),
    ).toEqual([["oldKey", FIRM_EDIT_REMOVED_CODE_HASH]]);
    // A declaration HEAD never linked to the rule (no record, a record of
    // another rule, or of another file) is still refused.
    for (const symbolName of ["renderKey", "movedKey"])
      expect(
        await refusal(root, [entry({ symbol: symbolName })], left),
      ).toContain(
        `${symbolName} in src/keys.ts does not implement REQ-key-expiry.`,
      );
    // So is one HEAD linked but its file did not declare, or HEAD lacks.
    expect(
      await refusal(root, [entry({ symbol: "oldKey" })], {
        ...left,
        symbolsOf: async (_root, _file, content) =>
          content === head ? [] : [symbol("oldKey", 1, 3, [])],
      }),
    ).toContain("oldKey in src/keys.ts does not implement REQ-key-expiry.");
    expect(
      await refusal(root, [entry({ symbol: "oldKey" })], {
        ...left,
        readHead: () => undefined,
      }),
    ).toContain("oldKey in src/keys.ts does not implement REQ-key-expiry.");
  });

  describe("a record with a granularity reason that no longer links the file", () => {
    const record = (
      title: string,
      sourceFile: string,
      granularityReason?: string,
    ): ExtractionResult =>
      ({
        entity: {
          id: `SYM-${title}`,
          type: "symbol",
          title,
          source: ".kb/symbols.yaml",
          ...(granularityReason === undefined
            ? {}
            : { granularity_reason: granularityReason }),
        },
        relationships: [
          { type: "implements", from: `SYM-${title}`, to: "REQ-key-expiry" },
        ],
        sourceFile,
      }) as ExtractionResult;
    const manifest = (root: string, sourceFile: string) =>
      write(
        root,
        ".kb/symbols.yaml",
        [
          "symbols:",
          "  - id: SYM-helper",
          "    title: helper",
          `    sourceFile: ${sourceFile}`,
          "    relationships:",
          "      - type: implements",
          "        target: REQ-key-expiry",
          "",
        ].join("\n"),
      );
    const withHead = (granularityReason?: string): ReviewFirmEditDeps => ({
      ...deps,
      headKnowledge: () => [record("helper", "src/keys.ts", granularityReason)],
      // HEAD's text declares no listed symbol: the helper is private.
      readHead: () => "function helper() {}\n",
      symbolsOf: async (_root, _file, content) =>
        content === "function helper() {}\n" ? [] : SYMBOLS,
    });

    test("is reviewed as removed once the record points at another file", async () => {
      const root = workspace();
      manifest(root, "src/utils.ts");
      const result = await executeReviewFirmEdit(
        { reviews: [entry({ symbol: "helper" })] },
        context(root),
        withHead("extractor-limitation"),
      );
      expect(
        (
          result.structuredContent as { receipts: Record<string, unknown>[] }
        ).receipts.map((receipt) => [
          receipt.symbol,
          receipt.codeHash,
          receipt.startLine,
          receipt.endLine,
        ]),
      ).toEqual([["helper", FIRM_EDIT_REMOVED_CODE_HASH, 0, 0]]);
    });

    test("reads HEAD's knowledge once per call, however many reviews need it", async () => {
      const root = workspace();
      manifest(root, "src/utils.ts");
      let reads = 0;
      const counting: ReviewFirmEditDeps = {
        ...withHead("extractor-limitation"),
        headKnowledge: () => {
          reads += 1;
          return [
            record("helper", "src/keys.ts", "extractor-limitation"),
            record("other", "src/keys.ts", "extractor-limitation"),
          ];
        },
      };
      const call = () =>
        executeReviewFirmEdit(
          {
            reviews: [entry({ symbol: "helper" }), entry({ symbol: "other" })],
            dryRun: true,
          },
          context(root),
          counting,
        );
      const result = await call();
      expect(result.structuredContent).toMatchObject({
        receipts: [
          { symbol: "helper", codeHash: FIRM_EDIT_REMOVED_CODE_HASH },
          { symbol: "other", codeHash: FIRM_EDIT_REMOVED_CODE_HASH },
        ],
      });
      expect(reads).toBe(1);
      // A later call reads it afresh.
      await call();
      expect(reads).toBe(2);
    });

    test("is refused without a reason, for another file, or while a record still links it", async () => {
      const root = workspace();
      manifest(root, "src/utils.ts");
      const refused =
        "helper in src/keys.ts does not implement REQ-key-expiry.";
      // HEAD's record has no reason and HEAD's text does not list the name.
      expect(
        await refusal(root, [entry({ symbol: "helper" })], withHead()),
      ).toContain(refused);
      // HEAD's record is for another file.
      expect(
        await refusal(root, [entry({ symbol: "helper" })], {
          ...withHead("extractor-limitation"),
          headKnowledge: () => [
            record("helper", "src/other.ts", "extractor-limitation"),
          ],
        }),
      ).toContain(refused);
      // The current manifest still links the name in this file.
      manifest(root, "src/keys.ts");
      expect(
        await refusal(
          root,
          [entry({ symbol: "helper" })],
          withHead("extractor-limitation"),
        ),
      ).toContain(refused);
    });

    test("a record kept in place with its file edited is bound to the whole file", async () => {
      const root = workspace();
      manifest(root, "src/keys.ts");
      const result = await executeReviewFirmEdit(
        { reviews: [entry({ symbol: "helper" })] },
        context(root),
        {
          ...withHead("extractor-limitation"),
          indexedSymbols: () => [
            {
              id: "SYM-helper",
              title: "helper",
              implements: ["REQ-key-expiry"],
              coveredBy: [],
              executableFor: [],
            },
          ],
        },
      );
      expect(
        (result.structuredContent as { receipts: Record<string, unknown>[] })
          .receipts[0],
      ).toMatchObject({
        symbol: "helper",
        codeHash: firmEditFileHash(SOURCE),
        startLine: 1,
      });
    });
  });

  test("staged reviews read the code and the requirement from the index", async () => {
    const root = workspace();
    const staged = SOURCE.replace("90", "91");
    const read: string[] = [];
    const fromIndex: ReviewFirmEditDeps = {
      ...deps,
      readStaged: (_root, file) => {
        read.push(file);
        return file === "src/keys.ts"
          ? staged
          : requirement("REQ-key-expiry").replace(
              `semantic_text: ${STATEMENT}`,
              "semantic_text: Keys expire in the index.",
            );
      },
    };
    // The version attests the statement in the index, not the workspace's.
    await expect(
      executeReviewFirmEdit(
        { staged: true, reviews: [entry()] },
        context(root),
        fromIndex,
      ),
    ).rejects.toThrow(
      `- REQ-key-expiry [statement version ${firmEditStatementVersion("Keys expire in the index.")}] (review of expireKey in src/keys.ts has statementVersion ${VERSION}, which is not the current statement's): Keys expire in the index.`,
    );
    read.length = 0;
    const result = await executeReviewFirmEdit(
      {
        staged: true,
        reviews: [
          entry({
            statementVersion: firmEditStatementVersion(
              "Keys expire in the index.",
            ),
          }),
        ],
      },
      context(root),
      fromIndex,
    );
    expect(read).toEqual(["src/keys.ts", ".kb/requirements/REQ-key-expiry.md"]);
    expect(
      (result.structuredContent as { receipts: Record<string, unknown>[] })
        .receipts[0],
    ).toMatchObject({
      codeHash: firmEditCodeHash(staged, 1, 3),
      statementHash: firmEditStatementHash("Keys expire in the index."),
    });
  });

  test("refuses keeps reviews without the current statement version, showing each statement once", async () => {
    const root = workspace();
    write(
      root,
      ".kb/requirements/REQ-other.md",
      requirement("REQ-other").replaceAll(
        STATEMENT,
        "Rendered keys  show\n  only their last four characters.",
      ),
    );
    const other = firmEditStatementVersion(
      "Rendered keys show only their last four characters.",
    );
    const message = await refusal(root, [
      entry({ statementVersion: undefined }),
      entry({
        symbol: "renderKey",
        statementVersion: ` ${VERSION.toUpperCase()} `,
      }),
      entry({
        requirementId: "REQ-other",
        symbol: "renderKey",
        statementVersion: "0000abcd",
      }),
    ]);
    expect(message).toBe(
      [
        "A keeps review attests that the code after the edit does everything its requirement's statement says, every part, not only that the edit left the rule's code alone; a contradicted review says which part the code already contradicts. Either carries the version of the statement it judges. Read each statement and compare it with the code:",
        `- REQ-key-expiry [statement version ${VERSION}] (review of expireKey in src/keys.ts has no statementVersion): ${STATEMENT}`,
        `- REQ-other [statement version ${other}] (review of renderKey in src/keys.ts has statementVersion 0000abcd, which is not the current statement's): Rendered keys show only their last four characters.`,
        'If the code does all of it, send the reviews again with statementVersion set to the version shown beside the statement. If the code before this edit already contradicts part of it, record verdict "contradicted" with that version and ask the person which holds: the record may be stale (verdict "assumption" records what you do meanwhile). If this edit makes part of it false, record verdict "changes" instead; if you recommend keeping the edit, add side "make_change" and conflictQuestion naming the part, so the person settles it before the pull request. Nothing was recorded.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[2].statementVersion = "0000abcd".',
      ].join("\n"),
    );
    expect(existsSync(path.join(root, ".kb/firm-edit-reviews"))).toBe(false);
  });

  test("the refusal carries the same reviews with the current statement version filled in", async () => {
    const root = workspace();
    write(
      root,
      ".kb/requirements/REQ-other.md",
      requirement("REQ-other").replaceAll(
        STATEMENT,
        "Rendered keys show only their last four characters.",
      ),
    );
    const other = firmEditStatementVersion(
      "Rendered keys show only their last four characters.",
    );
    const good = entry({
      requirementId: "REQ-other",
      symbol: "renderKey",
      statementVersion: other,
    });
    const lacking = entry({ statementVersion: undefined });
    const stale = entry({ symbol: "renderKey", statementVersion: "0000abcd" });
    const error = await executeReviewFirmEdit(
      { reviews: [lacking, good, stale], dryRun: true },
      context(root),
      deps,
    ).catch((failure: unknown) => failure);
    const retry = (error as KbRejection).retry;
    expect(retry?.operation).toBe("kb_review_firm_edit");
    expect(retry?.reason).toContain(
      "Send them only after reading each statement",
    );
    expect(retry?.input).toEqual({
      dryRun: true,
      reviews: [
        { ...lacking, statementVersion: VERSION },
        good,
        { ...stale, statementVersion: VERSION },
      ],
    });
  });

  test("every failing review is listed in one refusal with one retry", async () => {
    const root = workspace();
    const lacking = entry({ statementVersion: undefined });
    const noNote = entry({ symbol: "renderKey", note: " " });
    const missing = entry({ requirementId: "REQ-absent" });
    const wrongSymbol = entry({ symbol: "nosuch" });
    const error = (await executeReviewFirmEdit(
      { reviews: [lacking, noNote, missing, wrongSymbol] },
      context(root),
      {
        ...deps,
        symbolsOf: async () => [
          SYMBOLS[0] as ExtractedSymbol,
          SYMBOLS[1] as ExtractedSymbol,
        ],
      },
    ).catch((failure: unknown) => failure)) as KbRejection;
    const lines = error.message.split("\n");
    expect(lines[0]).toContain("Review 2: The review of renderKey");
    expect(lines).toContain(
      "Review 3: REQ-absent is not a requirement in .kb/requirements.",
    );
    expect(error.message).toContain(
      "Review 4: nosuch in src/keys.ts does not implement REQ-key-expiry.",
    );
    expect(error.message).toContain("[statement version");
    expect(error.retry?.input).toEqual({
      reviews: [
        { ...lacking, statementVersion: VERSION },
        {
          ...noNote,
          note: "<why the change keeps or changes the rule, or what contradicts it>",
        },
        { ...missing, requirementId: "<the REQ id the review is about>" },
        { ...wrongSymbol, symbol: "<one of expireKey, renderKey>" },
      ],
    });
  });

  test("a failure that is not a refusal is not collected into the refusal", async () => {
    const root = workspace();
    await expect(
      executeReviewFirmEdit({ reviews: [entry()] }, context(root), {
        ...deps,
        symbolsOf: async () => {
          throw new Error("extractor crashed");
        },
      }),
    ).rejects.toThrow("extractor crashed");
  });

  describe("each failing field gets its placeholder", () => {
    const retried = async (
      root: string,
      reviews: FirmEditReviewEntry[],
      withDeps: ReviewFirmEditDeps = deps,
    ) =>
      (
        (await executeReviewFirmEdit(
          { reviews },
          context(root),
          withDeps,
        ).catch((failure: unknown) => failure)) as KbRejection
      ).retry?.input;

    test("a requirement that is superseded or not firm", async () => {
      const root = workspace();
      for (const requirementId of ["REQ-old", "REQ-agent-pick"])
        expect(await retried(root, [entry({ requirementId })])).toEqual({
          reviews: [
            {
              ...entry({ requirementId }),
              requirementId: "<the REQ id the review is about>",
            },
          ],
        });
    });

    test("a requirement a current one supersedes", async () => {
      const root = workspace();
      write(
        root,
        ".kb/requirements/REQ-key-expiry.md",
        requirement("REQ-key-expiry").replace("status: open", "status: closed"),
      );
      write(
        root,
        ".kb/requirements/REQ-key-expiry-v2.md",
        requirement("REQ-key-expiry-v2").replace(
          "status: open",
          "status: open\nlinks:\n  - type: supersedes\n    target: REQ-key-expiry",
        ),
      );
      expect(await retried(root, [entry()])).toEqual({
        reviews: [
          { ...entry(), requirementId: "<the REQ id the review is about>" },
        ],
      });
    });

    test("a file outside the workspace", async () => {
      const root = workspace();
      expect(
        await retried(root, [entry({ sourceFile: "../keys.ts" })]),
      ).toEqual({
        reviews: [
          {
            ...entry({ sourceFile: "../keys.ts" }),
            sourceFile: "<the edited file>",
          },
        ],
      });
    });

    test("a holds review without the person's words", async () => {
      const root = workspace();
      await executeReviewFirmEdit(
        {
          reviews: [
            entry({
              verdict: "contradicted",
              note: "The code expires keys after 90 milliseconds.",
            }),
          ],
        },
        context(root),
        deps,
      );
      const holds = entry({
        verdict: "holds",
        note: "The person says ninety days stands.",
        statementVersion: undefined,
      });
      expect(await retried(root, [holds])).toEqual({
        reviews: [
          {
            ...holds,
            requestQuote:
              "<the person's own words that the requirement holds as stated>",
          },
        ],
      });
    });

    test("a refusal no field explains leaves the others' fixes alone", async () => {
      const root = workspace();
      write(root, "src/keys.ts", `${SOURCE}\u0000`);
      const refusedAlone = (await executeReviewFirmEdit(
        { reviews: [entry()] },
        context(root),
        deps,
      ).catch((failure: unknown) => failure)) as KbRejection;
      expect(refusedAlone.retry).toBeUndefined();
      expect(refusedAlone.code).toBe("VALIDATION_FAILED");
    });

    test("a review that holds is sent again unchanged beside the one that fails", async () => {
      const root = workspace();
      const good = entry();
      const noNote = entry({ symbol: "renderKey", note: " " });
      expect(await retried(root, [good, noNote])).toEqual({
        reviews: [
          good,
          {
            ...noNote,
            note: "<why the change keeps or changes the rule, or what contradicts it>",
          },
        ],
      });
    });

    test("no symbol that implements the rule is a placeholder that says so", async () => {
      const root = workspace();
      const wrong = entry({ symbol: "nosuch" });
      const message = await refusal(root, [wrong], {
        ...deps,
        symbolsOf: async () => [],
      });
      expect(message).toContain(
        "No symbol in src/keys.ts implements REQ-key-expiry.",
      );
      expect(
        await retried(root, [wrong], { ...deps, symbolsOf: async () => [] }),
      ).toEqual({
        reviews: [{ ...wrong, symbol: "<the declaration that was edited>" }],
      });
    });

    test("at most eight symbols are named", async () => {
      const root = workspace();
      const wrong = entry({ symbol: "nosuch" });
      const many = Array.from({ length: 10 }, (_, index) => ({
        title: `s${index}`,
        implements: ["REQ-key-expiry"],
      })) as never[];
      const input = await retried(root, [wrong], {
        ...deps,
        symbolsOf: async () => [],
        indexedSymbols: () => many,
      });
      expect(input).toEqual({
        reviews: [
          {
            ...wrong,
            symbol: "<one of s0, s1, s2, s3, s4, s5, s6, s7>",
          },
        ],
      });
    });
  });

  describe("the refusal says which review each line is about", () => {
    test("a failing review beside an unattested one is a review line of its own", async () => {
      const root = workspace();
      const message = await refusal(root, [
        entry({ statementVersion: undefined }),
        entry({ symbol: "renderKey", note: " " }),
      ]);
      expect(message.split("\n")[0]).toStartWith("Review 2: ");
    });

    test("two failing reviews beside an unattested one are each a review line", async () => {
      const root = workspace();
      const message = await refusal(root, [
        entry({ statementVersion: undefined }),
        entry({ symbol: "renderKey", note: " " }),
        entry({ requirementId: "REQ-absent" }),
      ]);
      const lines = message.split("\n");
      expect(lines[0]).toStartWith("Review 2: ");
      expect(lines[1]).toStartWith("Review 3: ");
    });

    test("a single failing review is stated without a review number", async () => {
      const root = workspace();
      const message = await refusal(root, [entry({ note: " " })]);
      expect(message).toStartWith("The review of expireKey");
    });
  });

  test("names a value the retry replaces that no line shows", async () => {
    const root = workspace();
    const replaced = await refusal(root, [
      entry({ requirementId: " REQ-absent " }),
    ]);
    expect(replaced).toContain(
      '\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].requirementId = " REQ-absent "',
    );
    const kept = await refusal(root, [entry({ note: " " })]);
    expect(kept).toEndWith(
      '\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].note = " ".',
    );
  });

  test("a refusal that no review field explains is a plain refusal, not a field's", async () => {
    const root = workspace();
    const first = entry({ statementVersion: VERSION });
    const error = (await executeReviewFirmEdit(
      { reviews: [first, first] },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.constructor).toBe(KbRejection);
    expect(error.code).toBe("VALIDATION_FAILED");
    expect(error.issues).toEqual([
      { rule: "firm_edit_review_invalid", field: "reviews" },
    ]);
  });

  test("several symbols that implement the rule are offered as a placeholder", async () => {
    const root = workspace();
    const wrong = entry({ symbol: "nosuch" });
    const error = (await executeReviewFirmEdit(
      { reviews: [wrong] },
      context(root),
      {
        ...deps,
        indexedSymbols: () => [
          { title: "a", implements: ["REQ-key-expiry"] } as never,
          { title: "b", implements: ["REQ-key-expiry"] } as never,
        ],
      },
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.retry?.input).toEqual({
      reviews: [{ ...wrong, symbol: "<one of expireKey, renderKey, a, b>" }],
    });
  });

  test("a second review of one symbol is refused and left out of the retry", async () => {
    const root = workspace();
    const first = entry({ statementVersion: VERSION });
    const error = (await executeReviewFirmEdit(
      { reviews: [first, first] },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.message).toContain("Two reviews name the same");
    expect(error.retry?.input).toEqual({ reviews: [first] });
  });

  test("a retry too large to repeat is left out", async () => {
    const root = workspace();
    const error = await executeReviewFirmEdit(
      {
        reviews: [
          entry({ statementVersion: undefined, note: "n".repeat(3000) }),
        ],
      },
      context(root),
      deps,
    ).catch((failure: unknown) => failure);
    expect(error).toBeInstanceOf(KbRejection);
    expect((error as KbRejection).retry).toBeUndefined();
  });

  test("groups every unattested review of one requirement on its line", async () => {
    const root = workspace();
    const message = await refusal(root, [
      entry({ statementVersion: "1111aaaa" }),
      entry({ symbol: "renderKey", statementVersion: "2222bbbb" }),
    ]);
    expect(message.split("\n")[1]).toBe(
      `- REQ-key-expiry [statement version ${VERSION}] (review of expireKey in src/keys.ts, renderKey in src/keys.ts has statementVersion 1111aaaa, 2222bbbb, which is not the current statement's): ${STATEMENT}`,
    );
    expect(message.split("\n")).toHaveLength(4);
    expect(message.split("\n")[3]).toBe(
      'Kibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].statementVersion = "1111aaaa"; reviews[1].statementVersion = "2222bbbb".',
    );
  });

  test("unattestedKeepsMessage names a requirement once with every review of it", () => {
    const planned = (symbolName: string, given?: string) => ({
      receipt: {
        requirementId: "REQ-a",
        symbol: symbolName,
        sourceFile: "src/a.ts",
      } as never,
      unattested: {
        statement: "Rule  A.",
        version: "abcd1234",
        ...(given ? { given } : {}),
      },
    });
    const lines = unattestedKeepsMessage([
      planned("x"),
      planned("y", "1111aaaa"),
    ]).split("\n");
    expect(lines[1]).toBe(
      "- REQ-a [statement version abcd1234] (review of x in src/a.ts, y in src/a.ts has statementVersion 1111aaaa, which is not the current statement's): Rule A.",
    );
    expect(lines).toHaveLength(3);
  });

  test("a changes verdict needs no statement version", async () => {
    const root = workspace();
    const result = await executeReviewFirmEdit(
      { reviews: [entry({ verdict: "changes", statementVersion: undefined })] },
      context(root),
      deps,
    );
    expect(
      (result.structuredContent as { receipts: { verdict: string }[] })
        .receipts[0]?.verdict,
    ).toBe("changes");
  });

  test("a dry run previews the receipts and writes nothing", async () => {
    const root = workspace();
    const result = await executeReviewFirmEdit(
      { reviews: [entry()], dryRun: true },
      context(root),
      deps,
    );
    expect(existsSync(path.join(root, ".kb/firm-edit-reviews"))).toBe(false);
    expect((result.structuredContent as { dryRun: boolean }).dryRun).toBe(true);
    expect(result.content[0]?.text).toBe(
      [
        "Would record 1 firm-edit review: REQ-key-expiry keeps (expireKey in src/keys.ts).",
        "A receipt is the agent's judgment, not the person's approval; it stops matching when the requirement or the code changes.",
      ].join("\n"),
    );
  });

  describe("a firm requirement with no recorded reason", () => {
    const ASK = (ids: string) =>
      `No reason is recorded for ${ids}. Ask the person why, then record the reason they gave as why (kb_upsert or kb_record), in their words, or, only if they say they gave none, record that with their words.`;
    const unreasoned = (root: string, id: string) =>
      write(root, `.kb/requirements/${id}.md`, requirement(id, "", ""));
    type Step = {
      operation: string;
      reason: string;
      required: boolean;
      input: unknown;
    };
    const stepsOf = (result: { structuredContent?: unknown }) =>
      (result.structuredContent as { nextActions?: Step[] }).nextActions;

    test("asks first, in the text and as the first step, for the reason the person gave", async () => {
      const root = workspace();
      unreasoned(root, "REQ-key-expiry");
      const result = await executeReviewFirmEdit(
        { reviews: [entry()], dryRun: true },
        context(root),
        deps,
      );
      const lines = (result.content[0] as { text: string }).text.split("\n");
      expect(lines[0]).toBe(ASK("REQ-key-expiry"));
      expect(lines[1]).toStartWith("Would record 1 firm-edit review");
      expect(stepsOf(result)).toEqual([
        {
          operation: "kb_upsert",
          input: {
            type: "req",
            id: "REQ-key-expiry",
            properties: {
              approval_ref: "<the person's words that gave the reason, quoted>",
            },
            why: "<the reason the person gave, in their words>",
          },
          reason: ASK("REQ-key-expiry"),
          required: true,
        },
      ]);
    });

    test("a requirement with a recorded reason adds no ask", async () => {
      const root = workspace();
      const result = await executeReviewFirmEdit(
        { reviews: [entry()], dryRun: true },
        context(root),
        deps,
      );
      expect((result.content[0] as { text: string }).text).not.toContain(
        "No reason is recorded",
      );
      expect(stepsOf(result)).toBeUndefined();
    });

    test("the import placeholder counts as no reason", async () => {
      const root = workspace();
      write(
        root,
        ".kb/requirements/REQ-key-expiry.md",
        requirement("REQ-key-expiry", "", "Reason not stated."),
      );
      const result = await executeReviewFirmEdit(
        { reviews: [entry()], dryRun: true },
        context(root),
        deps,
      );
      expect((result.content[0] as { text: string }).text).toStartWith(
        ASK("REQ-key-expiry"),
      );
    });

    test("a mix names only the requirements without a reason, one step each", async () => {
      const root = workspace();
      unreasoned(root, "REQ-other");
      const result = await executeReviewFirmEdit(
        {
          reviews: [
            entry(),
            entry({ requirementId: "REQ-other", symbol: "renderKey" }),
            entry({ symbol: "renderKey" }),
          ],
          dryRun: true,
        },
        context(root),
        deps,
      );
      expect((result.content[0] as { text: string }).text).toStartWith(
        `${ASK("REQ-other")}\nWould record 3`,
      );
      expect(stepsOf(result)?.map((step) => step.reason)).toEqual([
        ASK("REQ-other"),
      ]);
    });

    test("several requirements are named together in the text and get a step each", async () => {
      const root = workspace();
      unreasoned(root, "REQ-key-expiry");
      unreasoned(root, "REQ-other");
      const result = await executeReviewFirmEdit(
        {
          reviews: [
            entry(),
            entry({ requirementId: "REQ-other", symbol: "renderKey" }),
          ],
          dryRun: true,
        },
        context(root),
        deps,
      );
      expect((result.content[0] as { text: string }).text).toStartWith(
        ASK("REQ-key-expiry, REQ-other"),
      );
      expect(stepsOf(result)?.map((step) => step.input)).toEqual([
        expect.objectContaining({ id: "REQ-key-expiry" }),
        expect.objectContaining({ id: "REQ-other" }),
      ]);
    });
  });

  test("refuses a requirement that is unknown, not firm or not current", async () => {
    const root = workspace();
    expect(await refusal(root, [entry({ requirementId: "REQ-none" })])).toBe(
      'REQ-none is not a requirement in .kb/requirements.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].requirementId = "REQ-none".',
    );
    expect(
      await refusal(root, [entry({ requirementId: "REQ-agent-pick" })]),
    ).toBe(
      'REQ-agent-pick is not a current firm requirement, so an edit of its code needs no review.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].requirementId = "REQ-agent-pick".',
    );
    expect(await refusal(root, [entry({ requirementId: "REQ-old" })])).toBe(
      'REQ-old is not a current firm requirement, so an edit of its code needs no review.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].requirementId = "REQ-old".',
    );
    // A closed requirement a current one supersedes no longer guards.
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      requirement("REQ-key-expiry").replace("status: open", "status: closed"),
    );
    write(
      root,
      ".kb/requirements/REQ-key-expiry-v2.md",
      requirement("REQ-key-expiry-v2").replace(
        "status: open",
        "status: open\nlinks:\n  - type: supersedes\n    target: REQ-key-expiry",
      ),
    );
    expect(await refusal(root, [entry()])).toBe(
      'REQ-key-expiry is superseded by REQ-key-expiry-v2, so it no longer guards its code; review the edit against REQ-key-expiry-v2 if that one is firm.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].requirementId = "REQ-key-expiry".',
    );
  });

  test("refuses a file outside the workspace or one it cannot read", async () => {
    const root = workspace();
    expect(await refusal(root, [entry({ sourceFile: "../keys.ts" })])).toBe(
      '../keys.ts is not a file inside the workspace.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].sourceFile = "../keys.ts".',
    );
    const outside = mkdtempSync(path.join(tmpdir(), "kibi-outside-"));
    roots.push(outside);
    write(outside, "keys.ts", SOURCE);
    symlinkSync(path.join(outside, "keys.ts"), path.join(root, "src/link.ts"));
    expect(await refusal(root, [entry({ sourceFile: "src/link.ts" })])).toBe(
      'src/link.ts is not a file inside the workspace.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].sourceFile = "src/link.ts".',
    );
    expect(await refusal(root, [entry({ sourceFile: "src/gone.ts" })])).toBe(
      "src/gone.ts cannot be read.",
    );
  });

  test("refuses a symbol that does not implement the requirement, naming those that do", async () => {
    const root = workspace();
    expect(await refusal(root, [entry({ symbol: "expire" })])).toBe(
      'expire in src/keys.ts does not implement REQ-key-expiry. Symbols there that implement it: expireKey, renderKey.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].symbol = "expire".',
    );
    write(root, ".kb/requirements/REQ-other.md", requirement("REQ-other"));
    expect(
      await refusal(root, [
        entry({ requirementId: "REQ-other", symbol: "expireKey" }),
      ]),
    ).toBe(
      'expireKey in src/keys.ts does not implement REQ-other. Symbols there that implement it: renderKey.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].symbol = "expireKey".',
    );
    write(root, ".kb/requirements/REQ-free.md", requirement("REQ-free"));
    expect(await refusal(root, [entry({ requirementId: "REQ-free" })])).toBe(
      'expireKey in src/keys.ts does not implement REQ-free. No symbol in src/keys.ts implements REQ-free. The commit gate asks for a firm-edit review only where a symbol links to it, so send no firm-edit review for this file; if code here does implement it, first add its implements link with kb_upsert (type symbol), then review.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].symbol = "expireKey".',
    );
  });

  test("refuses an empty note and two reviews of one symbol, writing nothing", async () => {
    const root = workspace();
    expect(
      await refusal(root, [
        entry(),
        entry({ symbol: "renderKey", note: "  " }),
      ]),
    ).toBe(
      'The review of renderKey for REQ-key-expiry needs a note saying why the change keeps or changes the rule, or what in the code contradicts it.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[1].note = "  ".',
    );
    const twice = await refusal(root, [
      entry(),
      entry({ verdict: "changes" }),
    ]);
    expect(twice.split("\n")[0]).toBe(
      `Two reviews name the same requirement and symbol (${receiptFile("expireKey")}).`,
    );
    expect(existsSync(path.join(root, ".kb/firm-edit-reviews"))).toBe(false);
  });

  test("the default deps analyze the file with the workspace's analysis service", async () => {
    const root = workspace();
    const extra = `${SOURCE}export function extraKey(): number {\n  return 1;\n}\n`;
    const workspaceAnalysis = await maintenance
      .createMaintenanceSourceAnalysisService(root)
      .analyzeTextV2("src/keys.ts", extra);
    const asked: string[] = [];
    const spy = spyOn(
      maintenance,
      "createMaintenanceSourceAnalysisService",
    ).mockImplementation(
      (workspaceRoot: string) =>
        ({
          analyzeTextV2: async (file: string, text: string) => {
            asked.push(`${workspaceRoot === root} ${file} ${text === SOURCE}`);
            return workspaceAnalysis;
          },
        }) as unknown as ReturnType<
          typeof maintenance.createMaintenanceSourceAnalysisService
        >,
    );
    try {
      const symbols = await REVIEW_FIRM_EDIT_DEPS.symbolsOf(
        root,
        "src/keys.ts",
        SOURCE,
      );
      expect(symbols.map((entry) => entry.name)).toContain("extraKey");
      expect(asked).toEqual(["true src/keys.ts true"]);
    } finally {
      spy.mockRestore();
    }
  });

  test("the default deps read the symbols and links from the workspace", async () => {
    const root = workspace();
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-expire-key",
        "    title: expireKey",
        "    sourceFile: src/keys.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-key-expiry",
        "",
      ].join("\n"),
    );
    const symbols = await REVIEW_FIRM_EDIT_DEPS.symbolsOf(
      root,
      "src/keys.ts",
      SOURCE,
    );
    expect(
      symbols.map((entry) => [
        entry.name,
        entry.location.startLine,
        entry.location.endLine,
        entry.reqLinks,
      ]),
    ).toEqual([
      ["expireKey", 1, 3, ["REQ-key-expiry"]],
      ["renderKey", 5, 7, []],
    ]);
    const before = Date.now();
    const now = REVIEW_FIRM_EDIT_DEPS.now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
    const result = await executeReviewFirmEdit(
      { reviews: [entry()] },
      context(root),
    );
    expect(
      (result.structuredContent as { receipts: { symbol: string }[] })
        .receipts[0]?.symbol,
    ).toBe("expireKey");
  });

  test("the default deps read the index, the Git index and HEAD", async () => {
    const root = workspace();
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, stdio: "ignore" });
    expect(
      REVIEW_FIRM_EDIT_DEPS.readStaged(root, "src/keys.ts"),
    ).toBeUndefined();
    expect(REVIEW_FIRM_EDIT_DEPS.headKnowledge(root)).toEqual([]);
    expect(REVIEW_FIRM_EDIT_DEPS.readHead(root, "src/keys.ts")).toBeUndefined();
    git("init", "-q");
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-keys-module",
        "    title: keys module",
        "    sourceFile: src/keys.ts",
        "    sourceLine: 5",
        "    sourceEndLine: 7",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-key-expiry",
        "",
      ].join("\n"),
    );
    git("add", "src/keys.ts", ".kb");
    expect(REVIEW_FIRM_EDIT_DEPS.readStaged(root, "src/keys.ts")).toBe(SOURCE);
    expect(
      REVIEW_FIRM_EDIT_DEPS.indexedSymbols(root, "src/keys.ts").map(
        (indexed) => [indexed.title, indexed.line, indexed.endLine],
      ),
    ).toEqual([["keys module", 5, 7]]);
    expect(REVIEW_FIRM_EDIT_DEPS.indexedSymbols(root, "src/none.ts")).toEqual(
      [],
    );
    git(
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@t",
      "-c",
      "core.hooksPath=/dev/null",
      "commit",
      "-qm",
      "base",
    );
    expect(
      REVIEW_FIRM_EDIT_DEPS.headKnowledge(root)
        .filter((result) => result.entity.type === "symbol")
        .map((result) => result.entity.id),
    ).toEqual(["SYM-keys-module"]);
    expect(REVIEW_FIRM_EDIT_DEPS.readHead(root, "src/keys.ts")).toBe(SOURCE);
    expect(REVIEW_FIRM_EDIT_DEPS.readHead(root, "src/none.ts")).toBeUndefined();
  });
});

describe("executeReviewFirmEdit: contradicted and holds", () => {
  const contradictionFile = (symbolName: string) =>
    codeContradictionPath(
      "REQ-key-expiry",
      "src/keys.ts",
      symbolName,
    ) as string;
  const contradicted = (extra: Partial<FirmEditReviewEntry> = {}) =>
    entry({
      verdict: "contradicted",
      note: " The code  expires keys after\n90 milliseconds. ",
      ...extra,
    });

  test("contradicted writes a contradiction, not a receipt, and says the rule is in doubt", async () => {
    const root = workspace();
    const result = await executeReviewFirmEdit(
      { reviews: [contradicted()] },
      context(root),
      deps,
    );
    expect(existsSync(path.join(root, receiptFile("expireKey")))).toBe(false);
    const written = parseCodeContradiction(
      readFileSync(path.join(root, contradictionFile("expireKey")), "utf8"),
    );
    const expected = {
      version: 1,
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      note: "The code  expires keys after\n90 milliseconds.",
      statementHash: firmEditStatementHash(STATEMENT),
      codeHash: firmEditCodeHash(SOURCE, 1, 3),
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-11-16T10:00:00.000Z",
    };
    expect(written).toEqual(expected as never);
    expect(result.structuredContent).toMatchObject({
      dryRun: false,
      receipts: [],
      contradictions: [{ path: contradictionFile("expireKey"), ...expected }],
    });
    const text = (result.content[0] as { text: string }).text;
    expect(text).toContain(
      "Recorded 1 firm-edit review: REQ-key-expiry contradicted (expireKey in src/keys.ts).",
    );
    expect(text).toContain(
      "REQ-key-expiry is now in doubt: kb_search and the hooks say the code contradicts it, and kb_check blocks the commit (firm-requirement-contradicted)",
    );
    expect(text).not.toContain("are now in doubt");
    expect(text).not.toContain("confirm");
  });

  test("names the commit behind each contradicted code, where Git has one", async () => {
    const reviews = [
      contradicted(),
      contradicted({ symbol: "renderKey" }),
      entry({
        requirementId: "REQ-other",
        symbol: "renderKey",
        verdict: "changes",
        statementVersion: undefined,
      }),
    ];
    const run = async (root: string) => {
      const result = await executeReviewFirmEdit(
        { reviews },
        context(root),
        deps,
      );
      return {
        text: (result.content[0] as { text: string }).text,
        notes: (
          result.structuredContent?.contradictions as Array<{
            codeNote: string;
          }>
        ).map((row) => row.codeNote),
      };
    };
    const bare = await run(workspace());
    expect(bare.text).not.toContain("The contradicted code");
    expect(bare.notes).toEqual(["", ""]);
    const said = bare.text.split("\n");
    const doubt = said.findIndex((line) => line.includes(" now in doubt: "));
    expect(said[doubt < 0 ? 0 : doubt + 1]).toStartWith('A "changes" verdict');

    const root = workspace();
    const git = (...args: string[]) =>
      execFileSync("git", ["-C", root, ...args], { encoding: "utf8" }).trim();
    git("init", "-q", "-b", "main");
    git("config", "user.email", "t@example.com");
    git("config", "user.name", "t");
    git("add", "src/keys.ts");
    git("commit", "-q", "-m", "feat: expire keys");
    const note = `(current behaviour from ${git("rev-parse", "--short", "HEAD")} "feat: expire keys")`;
    const found = await run(root);
    expect(found.notes).toEqual([note, note]);
    expect(found.text.split("\n")).toContain(
      `The contradicted code: expireKey in src/keys.ts ${note}; renderKey in src/keys.ts ${note}.`,
    );
  });

  test("keeps the question and the commit an open record already names", async () => {
    const root = workspace();
    const file = path.join(root, contradictionFile("expireKey"));
    const stored = () => parseCodeContradiction(readFileSync(file, "utf8"));
    const run = async (extra: Partial<FirmEditReviewEntry> = {}) =>
      executeReviewFirmEdit(
        { reviews: [contradicted(extra)] },
        context(root),
        deps,
      );
    const asked = await run({ conflictQuestion: " Ninety\n  days? " });
    expect(stored()?.conflictQuestion).toBe("Ninety\n  days?");
    expect((asked.content[0] as { text: string }).text.split("\n")).toContain(
      "REQ-key-expiry recorded. (question for the person: Ninety days?) Stops and kibi signoff put it to them.",
    );
    expect(asked.structuredContent).toMatchObject({
      contradictions: [{ conflictQuestion: "Ninety\n  days?" }],
    });
    for (const behaviourSubject of ["feat: expire keys", undefined]) {
      write(
        root,
        contradictionFile("expireKey"),
        serializeCodeContradiction({
          ...(stored() as CodeContradiction),
          behaviourCommit: "abc1234",
          behaviourSubject,
        }),
      );
      await run();
      expect(stored()).toMatchObject({
        behaviourCommit: "abc1234",
        behaviourSubject: behaviourSubject ?? "",
      });
    }
    write(
      root,
      contradictionFile("expireKey"),
      serializeCodeContradiction({
        ...(stored() as CodeContradiction),
        behaviourSubject: undefined,
      }),
    );
    const assumed = await executeReviewFirmEdit(
      {
        reviews: [
          entry({
            verdict: "assumption",
            statementVersion: undefined,
            side: "keep_code",
            conflictQuestion: "Ninety days?",
            note: "Keep the code.",
          }),
        ],
      },
      context(root),
      deps,
    );
    expect(assumed.structuredContent).toMatchObject({
      assumptions: [{ behaviourCommit: "abc1234", behaviourSubject: "" }],
    });
  });

  test("names several doubted requirements together, and a dry run writes nothing", async () => {
    const root = workspace();
    const result = await executeReviewFirmEdit(
      {
        dryRun: true,
        reviews: [
          contradicted(),
          contradicted({
            requirementId: "REQ-other",
            symbol: "renderKey",
            statementVersion: firmEditStatementVersion(STATEMENT),
          }),
          entry({
            symbol: "renderKey",
            verdict: "changes",
            statementVersion: undefined,
          }),
        ],
      },
      context(root),
      deps,
    );
    expect(existsSync(path.join(root, ".kb/code-contradictions"))).toBe(false);
    const text = (result.content[0] as { text: string }).text;
    expect(text).toStartWith("Would record 3 firm-edit reviews");
    expect(result.structuredContent?.receipts).toHaveLength(1);
    expect(result.structuredContent?.contradictions).toHaveLength(2);
    expect(text).toContain(
      "REQ-key-expiry, REQ-other are now in doubt: kb_search and the hooks say the code contradicts them,",
    );
  });

  test("contradicted needs the statement version; keeps is refused while the rule is in doubt", async () => {
    const root = workspace();
    expect(
      await refusal(root, [contradicted({ statementVersion: undefined })]),
    ).toContain("- REQ-key-expiry [statement version");
    await executeReviewFirmEdit(
      { reviews: [contradicted()] },
      context(root),
      deps,
    );
    const message = await refusal(root, [entry({ symbol: "renderKey" })]);
    expect(message).toBe(
      'REQ-key-expiry is in doubt: the code was recorded as contradicting it (expireKey in src/keys.ts (2026-11-16): The code expires keys after 90 milliseconds.). A keeps receipt would make the code answer to a record the person has not confirmed, and the record may be the stale side. Only the person can say which holds; your question names the part and what in the code says otherwise. Nothing sets it against the code of this symbol, so Kibi records no assumption here: send no review for it until the person says which holds, unless the edit makes part of the rule false (record changes). Do not stop to wait; end your work with the question. If the requirement holds, record verdict "holds" with their words in requestQuote, then keeps; if the code holds, supersede REQ-key-expiry with kb_upsert citing their words. Nothing was recorded.',
    );
    // A changes verdict is still the agent's to record.
    await executeReviewFirmEdit(
      { reviews: [entry({ verdict: "changes", statementVersion: undefined })] },
      context(root),
      deps,
    );
  });

  test("one call cannot contradict and keep one requirement", async () => {
    const root = workspace();
    const both = await refusal(root, [
      contradicted(),
      entry({ symbol: "renderKey" }),
    ]);
    expect(both.split("\n")[0]).toBe(
      'One call cannot record both "contradicted" and "keeps" for REQ-key-expiry: a requirement the code contradicts is in doubt, and keeps is refused until the person says which holds. Record the contradiction alone and ask them; send the keeps of renderKey by itself once that is settled.',
    );
    expect(existsSync(path.join(root, ".kb/code-contradictions"))).toBe(false);
  });

  test("holds confirms an open contradiction with the person's words", async () => {
    const root = workspace();
    const holds = (extra: Partial<FirmEditReviewEntry> = {}) =>
      entry({
        verdict: "holds",
        note: "The person says ninety days stands.",
        statementVersion: undefined,
        ...extra,
      });
    const call = (review: Record<string, string>) =>
      JSON.stringify({
        reviews: [
          {
            requirementId: "REQ-key-expiry",
            sourceFile: "src/keys.ts",
            symbol: "expireKey",
            ...review,
          },
        ],
      });
    const early = await refusal(root, [holds({ requestQuote: "Keep it." })]);
    expect(early.split("\nKibi does not take these as sent")[0]).toBe(
      `No open contradiction of REQ-key-expiry is recorded for expireKey in src/keys.ts; holds only confirms an open contradiction or assumption. If your edit keeps REQ-key-expiry, send verdict "keeps" with statementVersion "${firmEditStatementVersion(STATEMENT)}" (read the full statement below); if it changes it, send "changes". Only if the code BEFORE this edit already contradicts REQ-key-expiry, record that first and then send holds with the person's words: first kb_review_firm_edit ${call({ verdict: "contradicted", note: "<what in the code contradicts it>", statementVersion: firmEditStatementVersion(STATEMENT) })}, then kb_review_firm_edit ${call({ verdict: "holds", note: "The person says ninety days stands.", requestQuote: "Keep it." })}. REQ-key-expiry [statement version ${firmEditStatementVersion(STATEMENT)}]: ${STATEMENT}`,
    );
    // The retry asks for the verdict, so the one it replaces is named.
    expect(early).toContain('reviews[0].verdict = "holds"');
    await executeReviewFirmEdit(
      { reviews: [contradicted()] },
      context(root),
      deps,
    );
    expect(await refusal(root, [holds({ requestQuote: "  " })])).toBe(
      'A holds review of expireKey for REQ-key-expiry needs requestQuote: the person\'s own words that REQ-key-expiry holds as stated.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].requestQuote = "  ".',
    );
    expect(
      await refusal(root, [
        holds({ symbol: "renderKey", requestQuote: "Keep it." }),
      ]),
    ).toContain(
      "No open contradiction of REQ-key-expiry is recorded for renderKey",
    );
    const result = await executeReviewFirmEdit(
      { reviews: [holds({ requestQuote: " Ninety days stands. " })] },
      context(root),
      deps,
    );
    const confirmed = parseCodeContradiction(
      readFileSync(path.join(root, contradictionFile("expireKey")), "utf8"),
    );
    expect(confirmed?.confirmed).toEqual({
      quote: "Ninety days stands.",
      recordedAt: "2026-11-16T10:00:00.000Z",
    });
    expect(confirmed?.note).toBe(
      "The code  expires keys after\n90 milliseconds.",
    );
    const text = (result.content[0] as { text: string }).text;
    expect(text).toContain(
      "The person's words confirm REQ-key-expiry as stated; it is no longer in doubt, and code that contradicts it is now what changes.",
    );
    // Confirmed, the requirement takes keeps receipts again.
    await executeReviewFirmEdit({ reviews: [entry()] }, context(root), deps);
    expect(await refusal(root, [holds({ requestQuote: "Again." })])).toContain(
      "No open contradiction",
    );
  });

  test("a contradiction recorded against an older statement no longer counts", async () => {
    const root = workspace();
    await executeReviewFirmEdit(
      { reviews: [contradicted()] },
      context(root),
      deps,
    );
    write(
      root,
      contradictionFile("expireKey"),
      readFileSync(path.join(root, contradictionFile("expireKey")), "utf8")
        .replace(firmEditStatementHash(STATEMENT), "sha256:old")
        .replace('"symbol": "expireKey"', '"symbol": "expireKey"'),
    );
    await executeReviewFirmEdit({ reviews: [entry()] }, context(root), deps);
    // A contradiction file for another symbol does not answer a holds review.
    write(
      root,
      contradictionFile("renderKey"),
      readFileSync(path.join(root, contradictionFile("expireKey")), "utf8"),
    );
    expect(
      await refusal(root, [
        entry({
          symbol: "renderKey",
          verdict: "holds",
          requestQuote: "Keep.",
          statementVersion: undefined,
        }),
      ]),
    ).toContain("No open contradiction");
  });
});

describe("what a review's verdict does not record", () => {
  const extras = {
    requestQuote: "ninety days stands",
    conflictQuestion: "Should ninety days still hold?",
    statementVersion: VERSION,
    testId: "TEST-none",
  } as Partial<FirmEditReviewEntry>;

  async function ignoredBy(
    root: string,
    verdict: FirmEditReviewEntry["verdict"],
  ): Promise<string[]> {
    const result = await executeReviewFirmEdit(
      { reviews: [{ ...entry({ verdict }), ...extras }] },
      context(root),
      deps,
    );
    return (
      (result.structuredContent?.aliasesApplied as string[] | undefined) ?? []
    ).map((line) => line.replace("reviews[0].", ""));
  }

  test("each verdict lists the values it neither records nor checks", async () => {
    const root = workspace();
    const line = (field: string, verdict: string) =>
      `${field} ignored: a ${verdict} review does not record it`;
    expect(await ignoredBy(root, "keeps")).toEqual([
      line("conflictQuestion", "keeps"),
      line("testId", "keeps"),
    ]);
    expect(await ignoredBy(root, "changes")).toEqual([
      line("conflictQuestion", "changes"),
      line("statementVersion", "changes"),
      line("testId", "changes"),
    ]);
    expect(await ignoredBy(root, "contradicted")).toEqual([
      line("requestQuote", "contradicted"),
      line("testId", "contradicted"),
    ]);
    write(
      root,
      `.kb/assumptions/REQ-key-expiry/${path.basename(firmEditReceiptPath("REQ-key-expiry", "src/keys.ts", "expireKey") as string)}`,
      JSON.stringify({
        version: 1,
        kind: "code_contradiction",
        requirementId: "REQ-key-expiry",
        statementHash: firmEditStatementHash(STATEMENT),
        question: "Should ninety days still hold?",
        recommendation: "Keep code.",
        rollback: [],
        recordedAt: "2026-11-16T10:00:00.000Z",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
        behaviourCommit: "abc1234",
        side: "keep_code",
      }),
    );
    const assumptionResult = await executeReviewFirmEdit(
      {
        reviews: [
          {
            ...entry({ verdict: "assumption" }),
            ...extras,
            side: "keep_code",
            rollback: ["abc1234"],
          },
        ],
      },
      context(root),
      deps,
    );
    expect(
      (
        (assumptionResult.structuredContent?.aliasesApplied as
          | string[]
          | undefined) ?? []
      ).map((item) => item.replace("reviews[0].", "")),
    ).toEqual([
      line("requestQuote", "assumption"),
      line("testId", "assumption"),
    ]);
    expect(await ignoredBy(root, "holds")).toEqual([
      line("note", "holds"),
      line("statementVersion", "holds"),
      line("testId", "holds"),
    ]);
  });
});

describe("a statement version at another length", () => {
  const hash = firmEditStatementHash(STATEMENT);
  const hex = hash.slice("sha256:".length);

  test("any prefix of the current hash at least as long as the version attests", async () => {
    for (const statementVersion of [
      hex.slice(0, VERSION.length + 1),
      hex,
      hex.toUpperCase(),
      hash,
      `sha256:${VERSION}`,
    ]) {
      const root = workspace();
      await executeReviewFirmEdit(
        { reviews: [entry({ statementVersion })] },
        context(root),
        deps,
      );
      expect(existsSync(path.join(root, receiptFile("expireKey")))).toBe(true);
    }
  });

  test("a shorter prefix, another hash or other text does not", async () => {
    const root = workspace();
    for (const statementVersion of [
      hex.slice(0, VERSION.length - 1),
      `${hex.slice(0, -1)}${hex.endsWith("0") ? "1" : "0"}`,
      `${hex}0`,
      `md5:${hex}`,
      `${VERSION} sha256:`,
      `${hex.slice(0, 8)}sha256:${hex.slice(8)}`,
    ]) {
      expect(
        await refusal(root, [entry({ statementVersion })]),
        statementVersion,
      ).toContain("which is not the current statement's");
    }
    expect(existsSync(path.join(root, receiptFile("expireKey")))).toBe(false);
  });
});

describe("a refused reviews call", () => {
  test("suggests a call that is a preview, and staged, only when this one was", async () => {
    const root = workspace();
    const suggested = async (call: object) => {
      const failure = (await executeReviewFirmEdit(
        {
          reviews: [entry({ verdict: "holds", requestQuote: "Yes." })],
          ...call,
        },
        context(root),
        { ...deps, readStaged: () => SOURCE },
      ).catch((error: unknown) => error)) as KbRejection;
      return /kb_review_firm_edit (\{.*\}\]\})/.exec(failure.message)?.[1];
    };
    expect(await suggested({ dryRun: true, staged: true })).toStartWith(
      '{"dryRun":true,"staged":true,"reviews":[',
    );
    expect(await suggested({})).toStartWith('{"reviews":[');
  });

  test("a holds refusal shows the statement on one line", async () => {
    const root = workspace();
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      requirement("REQ-key-expiry").replaceAll(
        STATEMENT,
        "'API  keys must expire ninety days after they are created.  '",
      ),
    );
    expect(
      await refusal(root, [
        entry({ verdict: "holds", requestQuote: "Keep it." }),
      ]),
    ).toContain(`]: ${STATEMENT}\nKibi does not take these as sent`);
  });

  test("a symbol nothing implements in the file says no review is due", async () => {
    const root = workspace();
    write(root, "src/plain.ts", "export function plain() {}\n");
    expect(
      await refusal(root, [entry({ sourceFile: "src/plain.ts" })], {
        ...deps,
        symbolsOf: async () => [],
      }),
    ).toContain(
      "No symbol in src/plain.ts implements REQ-key-expiry. The commit gate asks for a firm-edit review only where a symbol links to it, so send no firm-edit review for this file; if code here does implement it, first add its implements link with kb_upsert (type symbol), then review.",
    );
  });
});

describe("REVIEW_FIRM_EDIT_DEPS.indexedSymbols", () => {
  test("merges shard-backed implements links onto indexed symbols, adds shard-only symbols, and ignores non-REQ or other-file links", () => {
    const root = workspace();
    write(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-existing",
        "    title: existingFn",
        "    sourceFile: src/keys.ts",
        "    links:",
        "      - ADR-legacy",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-key-expiry",
        "      - type: covered_by",
        "        target: TEST-key-expiry",
        "      - type: executable_for",
        "        target: TEST-key-expiry-exec",
        "  - id: SYM-shard-only",
        "    title: shardOnlyFn",
        "    sourceFile: src/keys.ts",
        "  - id: SYM-source-fallback",
        "    title: fallbackFn",
        "    source: src/keys.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-dup",
        "      - type: implements",
        "        target: REQ-dup",
        "  - id: SYM-no-req",
        "    title: noReqFn",
        "    sourceFile: src/keys.ts",
        "    relationships:",
        "      - type: relates_to",
        "        target: REQ-ignored-relates",
        "  - id: SYM-other-file",
        "    title: otherFileFn",
        "    sourceFile: src/other.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-other",
        "",
      ].join("\n"),
    );
    write(
      root,
      ".kb/relationships/01.yaml",
      [
        "relationships:",
        "  - id: rel-existing-dup",
        "    type: implements",
        "    from: SYM-existing",
        "    to: REQ-key-expiry",
        "    created_at: 2026-12-28T00:00:00Z",
        "    created_by: test",
        "    source: test",
        "  - id: rel-existing-new",
        "    type: implements",
        "    from: SYM-existing",
        "    to: REQ-shard-added",
        "    created_at: 2026-12-28T00:00:00Z",
        "    created_by: test",
        "    source: test",
        "  - id: rel-existing-non-req",
        "    type: implements",
        "    from: SYM-existing",
        "    to: ADR-ignored",
        "    created_at: 2026-12-28T00:00:00Z",
        "    created_by: test",
        "    source: test",
        "  - id: rel-no-req-non-req",
        "    type: implements",
        "    from: SYM-no-req",
        "    to: ADR-not-req",
        "    created_at: 2026-12-28T00:00:00Z",
        "    created_by: test",
        "    source: test",
        "  - id: rel-existing-relates",
        "    type: relates_to",
        "    from: SYM-existing",
        "    to: REQ-ignored-type",
        "    created_at: 2026-12-28T00:00:00Z",
        "    created_by: test",
        "    source: test",
        "  - id: rel-shard-only",
        "    type: implements",
        "    from: SYM-shard-only",
        "    to: REQ-shard-only",
        "    created_at: 2026-12-28T00:00:00Z",
        "    created_by: test",
        "    source: test",
        "",
      ].join("\n"),
    );

    expect(REVIEW_FIRM_EDIT_DEPS.indexedSymbols(root, "src/keys.ts")).toEqual([
      {
        id: "SYM-existing",
        title: "existingFn",
        implements: ["ADR-legacy", "REQ-key-expiry", "REQ-shard-added"],
        coveredBy: ["TEST-key-expiry"],
        executableFor: ["TEST-key-expiry-exec"],
      },
      {
        id: "SYM-shard-only",
        title: "shardOnlyFn",
        implements: ["REQ-shard-only"],
        coveredBy: [],
        executableFor: [],
      },
      {
        id: "SYM-source-fallback",
        title: "fallbackFn",
        implements: ["REQ-dup"],
        coveredBy: [],
        executableFor: [],
      },
    ]);
    expect(
      REVIEW_FIRM_EDIT_DEPS.indexedSymbols(root, "src/missing.ts"),
    ).toEqual([]);
  });
});

describe("a refused review sent again as an assumption", () => {
  const retried = async (root: string, review: FirmEditReviewEntry) =>
    (
      (await executeReviewFirmEdit(
        { reviews: [review] },
        context(root),
        deps,
      ).catch((failure: unknown) => failure)) as KbRejection
    ).retry?.input;

  test("offers none where Kibi would record no assumption", async () => {
    const root = workspace();
    await executeReviewFirmEdit(
      {
        reviews: [entry({ verdict: "contradicted", note: "It says 90 ms." })],
      },
      context(root),
      deps,
    );
    expect(await retried(root, entry())).toBeUndefined();
  });
});

describe("an assumption about code nothing sets against the rule", () => {
  const rejected = async (root: string, review: FirmEditReviewEntry) =>
    (await executeReviewFirmEdit(
      { reviews: [review] },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
  const assumed = (side: "keep_code" | "make_change") =>
    entry({
      verdict: "assumption",
      side,
      conflictQuestion: "Which?",
      rollback: ["abc1234"],
      statementVersion: undefined,
    });

  test("is offered keeps before a side is asked for, and the retry is taken", async () => {
    const root = workspace();
    const sideless = entry({ verdict: "assumption", statementVersion: "" });
    const refused = await rejected(root, sideless);
    expect(refused.message).toStartWith("Nothing sets REQ-key-expiry");
    expect(refused.message).toContain(
      "Record keeps or changes instead; if the code already says otherwise, record contradicted first.",
    );
    const input = refused.retry?.input as { reviews: FirmEditReviewEntry[] };
    expect(input.reviews[0]?.verdict).toBe("keeps");
    await executeReviewFirmEdit(input, context(root), deps);
  });

  test("asks for the question a change made leaves open, and the filled retry is taken", async () => {
    for (const review of [
      entry({ verdict: "assumption", side: "make_change" }),
    ]) {
      const root = workspace();
      const refused = await rejected(root, review);
      const input = refused.retry?.input as { reviews: FirmEditReviewEntry[] };
      expect(input.reviews).toEqual([
        {
          ...review,
          verdict: "changes",
          side: "make_change",
          conflictQuestion: "<the question the person has to answer>",
        },
      ]);
      await executeReviewFirmEdit(
        {
          reviews: [
            {
              ...(input.reviews[0] as FirmEditReviewEntry),
              conflictQuestion: "May ninety days go?",
            },
          ],
        },
        context(root),
        deps,
      );
    }
  });

  test("is sent again as the verdict the side amounts to", async () => {
    const root = workspace();
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      requirement("REQ-key-expiry").replaceAll(
        STATEMENT,
        "'Keys  expire.  Then they stop.  '",
      ),
    );
    const made = await rejected(root, {
      ...assumed("make_change"),
      conflictQuestion: "  Which?  ",
    });
    expect(made.retry?.input).toEqual({
      reviews: [{ ...assumed("make_change"), verdict: "changes" }],
    });
    const kept = await rejected(root, assumed("keep_code"));
    const version = firmEditStatementVersion(
      "Keys  expire.  Then they stop.  ",
    );
    expect(kept.message.split("\n")[0]).toBe(
      `Nothing sets REQ-key-expiry against the code of expireKey: it did not get its behaviour before the requirement was recorded and no contradiction is recorded for it. Record keeps or changes instead; if the code already says otherwise, record contradicted first. REQ-key-expiry [statement version ${version}]: Keys expire. Then they stop. Your note must attest to each clause: (1) "Keys expire." (2) "Then they stop."`,
    );
    expect(kept.retry?.input).toStrictEqual({
      reviews: [
        {
          requirementId: "REQ-key-expiry",
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          verdict: "keeps",
          note: "Still ninety days.",
          statementVersion: version,
        },
      ],
    });
  });

  test("leaves the review out while other code puts the rule in doubt", async () => {
    const root = workspace();
    await executeReviewFirmEdit(
      {
        reviews: [entry({ verdict: "contradicted", note: "It says 90 ms." })],
      },
      context(root),
      deps,
    );
    const unfounded = { ...assumed("keep_code"), symbol: "renderKey" };
    const alone = await rejected(root, unfounded);
    expect(alone.message).toContain(
      "keeps is refused while the code elsewhere is recorded as contradicting REQ-key-expiry, so send no review for renderKey until the person says which holds, unless the edit makes part of the rule false (record changes).",
    );
    expect(alone.message).not.toContain("Record keeps or changes instead");
    expect(alone.retry).toBeUndefined();
    const beside = entry({ requirementId: "REQ-other", symbol: "renderKey" });
    const batch = (await executeReviewFirmEdit(
      { reviews: [unfounded, { ...beside, note: " " }] },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    // What the omitted review carried is named, not silently dropped.
    expect(batch.message).toContain('"Which?"');
    expect(batch.retry?.input).toEqual({
      reviews: [
        {
          ...beside,
          note: "<why the change keeps or changes the rule, or what contradicts it>",
        },
      ],
    });
  });
});

describe("the call suggested for a holds with nothing to confirm", () => {
  test("asks for the verdict and keeps what was sent", async () => {
    const root = workspace();
    const holds = entry({
      verdict: "holds",
      requestQuote: "Yes.",
      conflictQuestion: "Which?",
      statementVersion: undefined,
    });
    const refused = (await executeReviewFirmEdit(
      { reviews: [holds] },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(refused.retry?.input).toStrictEqual({
      reviews: [
        {
          ...holds,
          verdict: "<keeps | changes | contradicted>",
          statementVersion: VERSION,
        },
      ],
    });
  });
});

describe("a changes review recorded as an assumption", () => {
  const retried = async (extra: Partial<FirmEditReviewEntry>) => {
    const review = entry({ verdict: "changes", ...extra });
    const refused = (await executeReviewFirmEdit(
      { reviews: [review] },
      context(workspace()),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    return { review, input: refused.retry?.input };
  };

  test("is sent again with the field that failed", async () => {
    const unasked = await retried({ side: "make_change" });
    expect(unasked.input).toEqual({
      reviews: [
        {
          ...unasked.review,
          conflictQuestion: "<the question the person has to answer>",
        },
      ],
    });
    const kept = await retried({
      side: "keep_code",
      conflictQuestion: "Which?",
    });
    // Nothing sets the rule against the code, so the kept side is a keeps.
    expect(kept.input).toEqual({
      reviews: [
        {
          requirementId: "REQ-key-expiry",
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          verdict: "keeps",
          note: "Still ninety days.",
          statementVersion: VERSION,
        },
      ],
    });
  });
});

describe("the clauses a keeps note attests to", () => {
  const message = (statement: string) =>
    unattestedKeepsMessage([
      {
        receipt: {
          requirementId: "REQ-a",
          symbol: "a",
          sourceFile: "src/a.ts",
        } as never,
        unattested: { statement, version: "abcd1234" },
      },
    ]).split("\n")[1];
  const line = (shown: string) =>
    `- REQ-a [statement version abcd1234] (review of a in src/a.ts has no statementVersion): ${shown}`;
  const attest = " Your note must attest to each clause: ";

  test("splits sentences and semicolon parts, each on one line", () => {
    expect(
      message(
        '  Keys  expire.  Then they stop!  "Old" ones too? (Every one) goes; none stays.  9 remain. `x` ends.  Version 2.5 is e.g. fine.  ',
      ),
    ).toBe(
      line(
        `Keys expire. Then they stop! "Old" ones too? (Every one) goes; none stays. 9 remain. \`x\` ends. Version 2.5 is e.g. fine.${attest}(1) "Keys expire." (2) "Then they stop!" (3) ""Old" ones too?" (4) "(Every one) goes;" (5) "none stays." (6) "9 remain." (7) "\`x\` ends." (8) "Version 2.5 is e.g. fine."`,
      ),
    );
  });

  test("lists two clauses and no list for one", () => {
    expect(message("One. Two.")).toBe(
      line(`One. Two.${attest}(1) "One." (2) "Two."`),
    );
    expect(message("Only one clause here.")).toBe(
      line("Only one clause here."),
    );
  });
});

describe("the holds call suggested with nothing to confirm", () => {
  test("asks for the person's words where none were sent", () => {
    const text = nothingToConfirm(
      { requirementId: "REQ-a", sourceFile: "src/a.ts", symbol: "a" },
      "Rule.",
      "abcd1234",
      { dryRun: false, staged: false },
    );
    expect(text).toContain(
      '"requestQuote":"<the person\'s own words that the requirement holds as stated>"}]}',
    );
    expect(text).not.toContain("conflictQuestion");
  });
});

describe("a changes review with a blank question", () => {
  test("is sent again with the question and no side of its own", async () => {
    const review = entry({ verdict: "changes", conflictQuestion: "  " });
    const refused = (await executeReviewFirmEdit(
      { reviews: [review] },
      context(workspace()),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(refused.retry?.input).toStrictEqual({
      reviews: [
        {
          ...review,
          conflictQuestion: "<the question the person has to answer>",
        },
      ],
    });
  });
});

describe("the holds call suggested without a note", () => {
  test("asks for one, and names each commit the question may", () => {
    const text = nothingToConfirm(
      { requirementId: "REQ-a", sourceFile: "src/a.ts", symbol: "a" },
      "Rule.",
      "abcd1234",
      { dryRun: false, staged: false },
      { commits: ["abc1111", "def2222"] },
    );
    expect(text).toContain('"note":"<why it holds, in your words>"');
    expect(text).toContain(
      "it has to name abc1111 or def2222, the commit that gave the code its behaviour.",
    );
  });
});

describe("a secret in the note of a holds with nothing to confirm", () => {
  test("is not quoted back in the suggested call", () => {
    const text = nothingToConfirm(
      { requirementId: "REQ-a", sourceFile: "src/a.ts", symbol: "a" },
      "Rule.",
      "abcd1234",
      { dryRun: false, staged: false },
      { note: "it used password=Zq7Kd1f9b2c4e8a6xP before" },
    );
    expect(text).not.toContain("Zq7Kd1f9b2c4e8a6xP");
    expect(text).toContain("<redacted>");
  });
});

describe("the retry of a holds with nothing to confirm", () => {
  const retryOf = async (entries: FirmEditReviewEntry[]) => {
    const root = workspace();
    try {
      await executeReviewFirmEdit({ reviews: entries }, context(root), deps);
    } catch (error) {
      return (error as KbRejection).retry;
    }
    throw new Error("expected a refusal");
  };

  test("asks for the verdict, with the statement version filled, and is marked not ready", async () => {
    const retry = await retryOf([
      entry({
        verdict: "holds",
        requestQuote: "Keep it.",
        statementVersion: undefined,
      }),
    ]);
    expect(retry?.input).toMatchObject({
      reviews: [
        {
          verdict: "<keeps | changes | contradicted>",
          statementVersion: VERSION,
        },
      ],
    });
    expect(retry?.reason).toStartWith(
      "Not ready to send: this input leaves out or replaces values you sent. Put each where it belongs and replace each <placeholder> first. The same reviews with Kibi's fixes applied",
    );
  });
});
