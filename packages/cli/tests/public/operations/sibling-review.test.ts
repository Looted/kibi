import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  firmEditStatementHash,
  firmEditStatementVersion,
} from "@getkibi/agent-core/firm-edit-review";
import { KbRejection } from "../../../src/cli-errors.js";
import type { ExtractionResult } from "../../../src/extractors/markdown.js";
import {
  SIBLING_REVIEWS_DIR,
  parseSiblingReview,
  siblingCodeHash,
  siblingReviewPath,
} from "../../../src/public/impact/sibling-rules.js";
import {
  type FirmEditReviewEntry,
  REVIEW_FIRM_EDIT_DEPS,
  type ReviewFirmEditDeps,
  acceptedReviews,
  executeReviewFirmEdit,
} from "../../../src/public/operations/firm-edit-review.js";
import {
  type SiblingReviewEntry,
  isSiblingReviewEntry,
  readReviewKnowledge,
  readReviewRenames,
} from "../../../src/public/operations/sibling-review.js";
import type { OperationContext } from "../../../src/public/operations/types.js";
import { readSnapshotKnowledge } from "../../../src/traceability/snapshot-knowledge.js";
import type { ExtractedSymbol } from "../../../src/traceability/symbol-extract.js";
import { loggedGitCalls } from "../../helpers/logged-git.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const STATEMENT = "Every write route records who asked.";
const SOURCE = "export function bulk(): number {\n  return 1;\n}\n";

function write(root: string, file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

const requirement = (id: string, frontmatter = "") =>
  `---\nid: ${id}\ntitle: ${id} title\nstatus: open\nsemantic_text: ${STATEMENT}\n${frontmatter}---\n\n${STATEMENT}\n`;

function workspace(): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-sibling-review-"));
  roots.push(root);
  write(root, ".kb/requirements/REQ-new.md", requirement("REQ-new"));
  write(root, ".kb/requirements/REQ-evidence.md", requirement("REQ-evidence"));
  write(root, ".kb/requirements/REQ-firm.md", requirement("REQ-firm"));
  write(root, "src/bulk.ts", SOURCE);
  return root;
}

function entity(id: string, type: string, extra: object = {}) {
  return {
    id,
    type,
    title: id,
    status: "active",
    created_at: "",
    updated_at: "",
    source: `.kb/${type === "req" ? "requirements" : type}/${id}.md`,
    ...extra,
  };
}

const bulk = (
  links: readonly { type: string; to: string }[] = [
    { type: "implements", to: "REQ-new" },
    { type: "covered_by", to: "TEST-a" },
  ],
): ExtractionResult => ({
  entity: { ...entity("SYM-bulk", "symbol"), title: "bulk" },
  sourceFile: "src/bulk.ts",
  relationships: links.map((link) => ({ ...link, from: "SYM-bulk" })),
});

const inventory = [{ subjects: ["write.route"] }];
const knowledge = (): ExtractionResult[] => [
  bulk(),
  {
    entity: entity("REQ-new", "req", { semantic_inventory: inventory }),
    relationships: [],
  },
  {
    entity: entity("REQ-evidence", "req", { semantic_inventory: inventory }),
    relationships: [],
  },
  { entity: entity("REQ-firm", "req"), relationships: [] },
  { entity: entity("TEST-a", "test"), relationships: [] },
  { entity: entity("TEST-b", "test"), relationships: [] },
  {
    entity: { ...entity("SYM-ev", "symbol"), title: "one" },
    sourceFile: "src/one.ts",
    relationships: [{ type: "implements", from: "SYM-ev", to: "REQ-evidence" }],
  },
];

const BULK_SYMBOL = {
  name: "bulk",
  location: { file: "src/bulk.ts", startLine: 1, endLine: 3 },
  reqLinks: ["REQ-firm"],
} as unknown as ExtractedSymbol;

const gateCalls: string[][] = [];
const staged = new Map<string, string>();
let known: ExtractionResult[] = knowledge();
const modes: boolean[] = [];

const deps: ReviewFirmEditDeps = {
  ...REVIEW_FIRM_EDIT_DEPS,
  symbolsOf: async () => [BULK_SYMBOL],
  readStaged: (_root, file) => staged.get(file),
  indexedSymbols: () => [],
  headKnowledge: () => [],
  readHead: () => undefined,
  siblingKnowledge: (_root, stagedMode) => {
    modes.push(stagedMode);
    return known;
  },
  changedGate: async (_root, sourceFiles) => {
    gateCalls.push([...(sourceFiles ?? [])]);
    return {
      exitCode: 0,
      stdout: JSON.stringify({ structuredContent: { messages: [] } }),
    };
  },
  now: () => new Date("2026-12-18T10:00:00.000Z"),
};

const context = (root: string) => ({ workspaceRoot: root }) as OperationContext;

const holds = (
  extra: Partial<SiblingReviewEntry> = {},
): SiblingReviewEntry => ({
  requirementId: "REQ-evidence",
  sourceFile: "src/bulk.ts",
  symbol: "bulk",
  verdict: "sibling_holds",
  testId: "TEST-a",
  note: "bulk records the caller of each write.",
  ...extra,
});

const notApplicable = (
  extra: Partial<SiblingReviewEntry> = {},
): SiblingReviewEntry => ({
  ...holds(),
  verdict: "sibling_not_applicable",
  note: "The bulk route never touches firm records at all.",
  ...extra,
});

async function refusal(
  root: string,
  reviews: (SiblingReviewEntry | FirmEditReviewEntry)[],
  options: { staged?: boolean } = {},
): Promise<string> {
  try {
    await executeReviewFirmEdit({ reviews, ...options }, context(root), deps);
  } catch (error) {
    expect(error).toBeInstanceOf(KbRejection);
    const rejection = error as KbRejection;
    expect(rejection.code).toBe("VALIDATION_FAILED");
    expect(rejection.issues).toEqual([
      { rule: "sibling_review_invalid", field: "reviews" },
    ]);
    return rejection.message;
  }
  throw new Error("expected a refusal");
}

const reviewPath = (id = "REQ-evidence") =>
  siblingReviewPath(id, "src/bulk.ts", "bulk") as string;

describe("sibling-rule verdicts", () => {
  test("recognises its entries by verdict", () => {
    expect(isSiblingReviewEntry({ verdict: "sibling_holds" })).toBe(true);
    expect(isSiblingReviewEntry({ verdict: "sibling_not_applicable" })).toBe(
      true,
    );
    expect(isSiblingReviewEntry({ verdict: "keeps" })).toBe(false);
    expect(isSiblingReviewEntry({ verdict: "toString" })).toBe(false);
  });

  test("writes one file per entry, bound to the statement and the code", async () => {
    const root = workspace();
    known = knowledge();
    gateCalls.length = 0;
    modes.length = 0;
    const result = await executeReviewFirmEdit(
      {
        reviews: [
          holds({
            requirementId: " REQ-evidence ",
            sourceFile: "./src/bulk.ts",
          }),
        ],
      },
      context(root),
      deps,
    );
    const stored = parseSiblingReview(
      readFileSync(path.join(root, reviewPath()), "utf8"),
    );
    expect(stored).toEqual({
      version: 1,
      requirementId: "REQ-evidence",
      sourceFile: "src/bulk.ts",
      symbol: "bulk",
      verdict: "holds",
      testId: "TEST-a",
      note: "bulk records the caller of each write.",
      statementHash: firmEditStatementHash(STATEMENT),
      codeHash: siblingCodeHash(SOURCE, "src/bulk.ts", "bulk", [BULK_SYMBOL]),
      recordedAt: "2026-12-18T10:00:00.000Z",
    });
    expect(modes).toEqual([false]);
    expect(gateCalls).toEqual([["src/bulk.ts"]]);
    expect(result.structuredContent).toMatchObject({
      dryRun: false,
      receipts: [{ path: reviewPath(), verdict: "holds" }],
      check: expect.anything(),
    });
    expect((result.content[0] as { text: string }).text).toContain(
      "Recorded 1 sibling-rule verdict: REQ-evidence sibling_holds (bulk in src/bulk.ts).",
    );
    expect(reviewPath().startsWith(SIBLING_REVIEWS_DIR)).toBe(true);
  });

  test("records not_applicable without a test, and reads the index when asked", async () => {
    const root = workspace();
    known = knowledge();
    modes.length = 0;
    staged.clear();
    staged.set(
      "src/bulk.ts",
      "export function bulk(): number {\n  return 2;\n}\n",
    );
    staged.set(
      ".kb/requirements/REQ-evidence.md",
      requirement("REQ-evidence").replace(STATEMENT, "Changed in the index."),
    );
    await executeReviewFirmEdit(
      {
        staged: true,
        reviews: [
          notApplicable({
            testId: undefined as never,
            requirementId: "REQ-evidence",
          }),
        ],
      },
      context(root),
      deps,
    );
    const stored = parseSiblingReview(
      readFileSync(path.join(root, reviewPath()), "utf8"),
    );
    expect(stored?.verdict).toBe("not_applicable");
    expect(stored?.testId).toBeUndefined();
    expect(stored?.codeHash).toBe(
      siblingCodeHash(staged.get("src/bulk.ts"), "src/bulk.ts", "bulk", [
        BULK_SYMBOL,
      ]),
    );
    expect(stored?.statementHash).toBe(
      firmEditStatementHash("Changed in the index."),
    );
    expect(modes).toEqual([true]);
    staged.clear();
  });

  test("lists each value its verdict does not record as ignored", async () => {
    const root = workspace();
    known = knowledge();
    const result = await executeReviewFirmEdit(
      { dryRun: true, reviews: [notApplicable()] },
      context(root),
      deps,
    );
    expect(result.structuredContent?.aliasesApplied).toEqual([
      "reviews[0].testId ignored: a sibling_not_applicable review does not record it",
    ]);
  });

  test("a dry run writes nothing and a missing file hashes as removed", async () => {
    const root = workspace();
    known = knowledge();
    gateCalls.length = 0;
    rmSync(path.join(root, "src/bulk.ts"));
    const result = await executeReviewFirmEdit(
      { dryRun: true, reviews: [holds()] },
      context(root),
      deps,
    );
    expect(existsSync(path.join(root, reviewPath()))).toBe(false);
    expect(gateCalls).toEqual([]);
    expect(result.structuredContent).toMatchObject({
      dryRun: true,
      receipts: [{ codeHash: "removed" }],
    });
    expect(
      (result.content[0] as { text: string }).text.startsWith(
        "Would record 1 ",
      ),
    ).toBe(true);
  });

  test("refuses what no verdict can stand on", async () => {
    const root = workspace();
    known = knowledge();
    expect(
      await refusal(root, [holds({ requirementId: "REQ-nope" })]),
    ).toContain("REQ-nope is not a requirement");
    expect(await refusal(root, [holds({ sourceFile: "../x.ts" })])).toContain(
      "is not a file inside the workspace",
    );
    expect(await refusal(root, [holds({ note: "  " })])).toContain(
      "needs a note",
    );
    expect(
      await refusal(root, [notApplicable({ note: "does not apply" })]),
    ).toContain("at least 6 words");
    expect(await refusal(root, [holds({ symbol: "other" })])).toContain(
      "is not a symbol record that implements a requirement",
    );
    known = [bulk([]), ...knowledge().slice(1)];
    expect(await refusal(root, [holds()])).toContain(
      "is not a symbol record that implements a requirement",
    );
    known = knowledge();
    expect(
      await refusal(root, [holds({ requirementId: "REQ-firm" })]),
    ).toContain("the siblings are REQ-evidence");
    known = knowledge().map((result) =>
      result.entity.id === "REQ-evidence"
        ? { entity: entity("REQ-evidence", "req"), relationships: [] }
        : result,
    );
    expect(await refusal(root, [holds()])).toContain(
      "no other current requirement shares a subject with REQ-new",
    );
    known = knowledge();
    expect(await refusal(root, [holds({ testId: undefined })])).toContain(
      "needs testId",
    );
    expect(await refusal(root, [holds({ testId: "TEST-zzz" })])).toContain(
      "TEST-zzz is not a test",
    );
    expect(await refusal(root, [holds({ testId: "TEST-b" })])).toContain(
      "TEST-b does not cover bulk",
    );
    write(root, "src/bulk.ts", "export const a = '\uFFFD';\n");
    expect(await refusal(root, [holds()])).toContain("binary or not UTF-8");
  });

  test("reads a requirement from the file the knowledge names, whatever its name or folder", async () => {
    const root = workspace();
    const moved = "docs/rules/Evidence Rule.md";
    write(
      root,
      moved,
      requirement("REQ-evidence").replace(STATEMENT, "Moved."),
    );
    rmSync(path.join(root, ".kb/requirements/REQ-evidence.md"));
    known = knowledge().map((result) =>
      result.entity.id === "REQ-evidence"
        ? { ...result, entity: { ...result.entity, source: moved } }
        : result,
    );
    await executeReviewFirmEdit({ reviews: [holds()] }, context(root), deps);
    const stored = parseSiblingReview(
      readFileSync(path.join(root, reviewPath()), "utf8"),
    );
    expect(stored?.statementHash).toBe(firmEditStatementHash("Moved."));
    staged.set(moved, "---\nid: REQ-evidence\n---\n\nMoved in the index.\n");
    await executeReviewFirmEdit(
      { reviews: [holds()], staged: true },
      context(root),
      deps,
    );
    expect(
      parseSiblingReview(readFileSync(path.join(root, reviewPath()), "utf8"))
        ?.statementHash,
    ).toBe(firmEditStatementHash("Moved in the index."));
    staged.clear();
  });

  describe("verdicts a symbol left behind", () => {
    const verdict = (file: string, symbol: string) => ({
      version: 1,
      requirementId: "REQ-evidence",
      sourceFile: file,
      symbol,
      verdict: "not_applicable",
      note: "It never applies to this code at all.",
      statementHash: "sha256:x",
      codeHash: "sha256:y",
      recordedAt: "t",
    });
    const put = (root: string, file: string, symbol: string) => {
      const target = siblingReviewPath("REQ-evidence", file, symbol) as string;
      write(root, target, JSON.stringify(verdict(file, symbol)));
      return target;
    };
    const base = (
      id: string,
      title: string,
      file: string,
    ): ExtractionResult => ({
      entity: { ...entity(id, "symbol"), title },
      sourceFile: file,
      relationships: [],
    });
    const withBase = (...results: ExtractionResult[]): ReviewFirmEditDeps => ({
      ...deps,
      headKnowledge: () => results,
    });
    const record = (d: ReviewFirmEditDeps, root: string, dryRun = false) =>
      executeReviewFirmEdit({ reviews: [holds()], dryRun }, context(root), d);

    test("replaces the verdicts of a symbol that moved, found by its id", async () => {
      const root = workspace();
      known = knowledge();
      const old = put(root, "src/old/bulk.ts", "bulk");
      const kept = put(root, "src/one.ts", "one");
      const another = put(root, "src/gone/other.ts", "other");
      write(root, `${path.dirname(old)}/notes.json`, "not a verdict");
      const d = withBase(base("SYM-bulk", "bulk", "src/old/bulk.ts"));
      const preview = await record(d, root, true);
      expect(preview.structuredContent).toMatchObject({
        receipts: [{ deletedVerdictFiles: [old] }],
      });
      expect(existsSync(path.join(root, old))).toBe(true);
      const result = await record(d, root);
      expect(existsSync(path.join(root, old))).toBe(false);
      // The deletion is reported in the receipt, never silent.
      expect(result.structuredContent).toMatchObject({
        receipts: [{ deletedVerdictFiles: [old] }],
      });
      expect(existsSync(path.join(root, another))).toBe(true);
      expect(existsSync(path.join(root, kept))).toBe(true);
      expect(existsSync(path.join(root, path.dirname(old), "notes.json"))).toBe(
        true,
      );
      expect(existsSync(path.join(root, reviewPath()))).toBe(true);
    });

    test("replaces the verdicts of a symbol renamed in place", async () => {
      const root = workspace();
      known = knowledge();
      const old = put(root, "src/bulk.ts", "bulkWrite");
      const result = await record(
        withBase(base("SYM-bulk", "bulkWrite", "src/bulk.ts")),
        root,
      );
      expect(existsSync(path.join(root, old))).toBe(false);
      expect(result.structuredContent).toMatchObject({
        receipts: [{ deletedVerdictFiles: [old] }],
      });
    });

    test("replaces the verdicts of a symbol re-created in a renamed file", async () => {
      const root = workspace();
      known = knowledge();
      const old = put(root, "src/old/bulk.ts", "bulkOld");
      const before = {
        ...base("SYM-old", "bulkOld", "src/old/bulk.ts"),
        relationships: [{ type: "implements", from: "SYM-old", to: "REQ-new" }],
      };
      // Without the rename the old file is not the symbol's predecessor's.
      await record(withBase(before), root);
      expect(existsSync(path.join(root, old))).toBe(true);
      const result = await record(
        {
          ...withBase(before),
          siblingRenames: () => new Map([["src/bulk.ts", "src/old/bulk.ts"]]),
        },
        root,
      );
      expect(existsSync(path.join(root, old))).toBe(false);
      expect(result.structuredContent).toMatchObject({
        receipts: [{ deletedVerdictFiles: [old] }],
      });
    });

    test("leaves the verdicts of another symbol with the same name", async () => {
      const root = workspace();
      known = knowledge();
      const mine = put(root, "src/old/bulk.ts", "bulk");
      const theirs = put(root, "src/other/bulk.ts", "bulk");
      await record(
        withBase(
          base("SYM-bulk", "bulk", "src/old/bulk.ts"),
          base("SYM-other-bulk", "bulk", "src/other/bulk.ts"),
        ),
        root,
      );
      expect(existsSync(path.join(root, mine))).toBe(false);
      expect(existsSync(path.join(root, theirs))).toBe(true);
    });

    test("deletes nothing for a symbol that did not move, is new, or whose old place another symbol holds", async () => {
      const root = workspace();
      known = knowledge();
      const here = put(root, "src/bulk.ts", "bulk");
      const result = await record(
        withBase(base("SYM-bulk", "bulk", "src/bulk.ts")),
        root,
      );
      expect(result.structuredContent).not.toHaveProperty(
        "receipts.0.deletedVerdictFiles",
      );
      expect(existsSync(path.join(root, here))).toBe(true);
      const old = put(root, "src/old/bulk.ts", "bulk");
      await record(withBase(), root);
      expect(existsSync(path.join(root, old))).toBe(true);
      // The old place is now another symbol's.
      known = [
        ...knowledge(),
        {
          entity: { ...entity("SYM-new", "symbol"), title: "bulk" },
          sourceFile: "src/old/bulk.ts",
          relationships: [],
        },
      ];
      await record(withBase(base("SYM-bulk", "bulk", "src/old/bulk.ts")), root);
      expect(existsSync(path.join(root, old))).toBe(true);
      // No verdict file at the old place: nothing to delete.
      rmSync(path.join(root, old));
      known = knowledge();
      const none = await record(
        withBase(base("SYM-bulk", "bulk", "src/old/bulk.ts")),
        root,
      );
      expect(JSON.stringify(none.structuredContent)).not.toContain(
        "deletedVerdictFiles",
      );
    });
  });

  test("names every refused entry at once and writes none", async () => {
    const root = workspace();
    known = knowledge();
    const message = await refusal(root, [
      holds({ testId: "TEST-b" }),
      holds({ requirementId: "REQ-nope" }),
    ]);
    expect(message).toContain("Sibling review 1: ");
    expect(message).toContain("Sibling review 2: ");
    // Each refusal starts its own line.
    const starts = message
      .split("\n")
      .flatMap((line) => line.match(/^Sibling review \d+: /) ?? []);
    expect(starts).toEqual(["Sibling review 1: ", "Sibling review 2: "]);
    expect(message.endsWith("Nothing was recorded.")).toBe(true);
    expect(existsSync(path.join(root, SIBLING_REVIEWS_DIR))).toBe(false);
    const duplicate = await refusal(root, [holds(), notApplicable()]);
    expect(duplicate).toContain("Two sibling-rule verdicts name the same");
    expect(duplicate).toEndWith("Nothing was recorded.");
  });

  test("offers a corrected call for every refused review at once", async () => {
    const root = workspace();
    known = knowledge();
    // REQ-firm is no sibling, so its refusal carries the call with one that is.
    const stranger = holds({ requirementId: "REQ-firm" });
    const retryOf = async (reviews: SiblingReviewEntry[]) => {
      const rejection = await executeReviewFirmEdit(
        { reviews },
        context(root),
        deps,
      ).then(
        () => undefined,
        (error: unknown) => error as KbRejection,
      );
      expect(rejection).toBeInstanceOf(KbRejection);
      return rejection?.retry;
    };
    expect((await retryOf([stranger]))?.operation).toBe("kb_review_firm_edit");
    expect(
      (await retryOf([stranger, holds({ testId: "TEST-b" })]))?.input,
    ).toEqual({
      reviews: [
        { ...stranger, requirementId: "<one of REQ-evidence>" },
        holds({ testId: "<a TEST id the symbol is covered_by>" }),
      ],
    });
  });

  test("retries every review of the call and dryRun, changing only the refused one", async () => {
    const root = workspace();
    known = knowledge();
    const stranger = holds({ requirementId: "REQ-firm" });
    const rejection = await executeReviewFirmEdit(
      { dryRun: true, reviews: [holds(), stranger] },
      context(root),
      deps,
    ).then(
      () => undefined,
      (error: unknown) => error as KbRejection,
    );
    expect(rejection?.retry).toEqual({
      operation: "kb_review_firm_edit",
      input: {
        dryRun: true,
        reviews: [
          holds(),
          { ...stranger, requirementId: "<one of REQ-evidence>" },
        ],
      },
      reason:
        "Not ready to send: this input leaves out or replaces values you sent. Put each where it belongs and replace each <placeholder> first. Fill in each <placeholder> as its refusal line says, then send every review again.",
    });
    expect(rejection?.message).toEndWith("Nothing was recorded.");
  });

  test("reads each knowledge source once per call, however many verdicts it records", async () => {
    const root = workspace();
    known = knowledge();
    let siblingReads = 0;
    let headReads = 0;
    const counting: ReviewFirmEditDeps = {
      ...deps,
      siblingKnowledge: () => {
        siblingReads += 1;
        return known;
      },
      headKnowledge: () => {
        headReads += 1;
        return [];
      },
    };
    const call = () =>
      executeReviewFirmEdit(
        { reviews: [holds(), holds()], dryRun: true },
        context(root),
        counting,
      );
    await expect(call()).rejects.toThrow("Two sibling-rule verdicts name");
    expect([siblingReads, headReads]).toEqual([1, 1]);
    // A later call reads the knowledge afresh.
    await expect(call()).rejects.toThrow("Two sibling-rule verdicts name");
    expect([siblingReads, headReads]).toEqual([2, 2]);
  });

  test("an unexpected failure while planning is not turned into a refusal", async () => {
    const root = workspace();
    known = knowledge();
    const broken: ReviewFirmEditDeps = {
      ...deps,
      siblingKnowledge: () => {
        throw new Error("index unreadable");
      },
    };
    await expect(
      executeReviewFirmEdit({ reviews: [holds()] }, context(root), broken),
    ).rejects.toThrow("index unreadable");
  });

  test("goes with firm-edit reviews in one call, and a refused firm review writes no verdict", async () => {
    const root = workspace();
    known = knowledge();
    const firm: FirmEditReviewEntry = {
      requirementId: "REQ-firm",
      sourceFile: "src/bulk.ts",
      symbol: "bulk",
      verdict: "keeps",
      note: "Still holds.",
      statementVersion: "00000000",
    };
    // The firm review is not of a firm requirement, so the call is refused
    // before the sibling verdict is written.
    try {
      await executeReviewFirmEdit(
        { reviews: [holds(), firm] },
        context(root),
        deps,
      );
      throw new Error("expected a refusal");
    } catch (error) {
      expect(error).toBeInstanceOf(KbRejection);
    }
    expect(existsSync(path.join(root, reviewPath()))).toBe(false);
  });

  test("a call with both kinds records both and reports both", async () => {
    const root = workspace();
    known = knowledge();
    gateCalls.length = 0;
    write(
      root,
      ".kb/requirements/REQ-firm.md",
      requirement(
        "REQ-firm",
        "firmness: firm\norigin:\n  kind: human\n  ref: the maintainer\n",
      ),
    );
    const result = await executeReviewFirmEdit(
      {
        reviews: [
          holds(),
          {
            requirementId: "REQ-firm",
            sourceFile: "src/bulk.ts",
            symbol: "bulk",
            verdict: "keeps",
            note: "It still does that.",
            statementVersion: firmEditStatementVersion(STATEMENT),
          },
        ],
      },
      context(root),
      deps,
    );
    expect(existsSync(path.join(root, reviewPath()))).toBe(true);
    expect(gateCalls).toEqual([["src/bulk.ts"]]);
    expect(result.structuredContent).toMatchObject({
      receipts: [
        { requirementId: "REQ-firm", verdict: "keeps" },
        { requirementId: "REQ-evidence", verdict: "holds" },
      ],
    });
    expect(result.content).toHaveLength(1);
    expect(result.content[0]?.type).toBe("text");
    const text = (result.content[0] as { text: string }).text;
    const lines = text.split("\n");
    expect(
      lines.some((line) => line.includes("Recorded 1 firm-edit review")),
    ).toBe(true);
    expect(lines.slice(-2)).toEqual([
      "Recorded 1 sibling-rule verdict: REQ-evidence sibling_holds (bulk in src/bulk.ts).",
      "A verdict is the agent's judgment, not the person's approval; it stops matching when the requirement or the code changes. Stage the files it writes under .kb/sibling-reviews.",
    ]);
  });

  test("a refused firm review keeps the call's sibling verdicts in its retry", async () => {
    const root = workspace();
    known = knowledge();
    write(
      root,
      ".kb/requirements/REQ-firm.md",
      requirement(
        "REQ-firm",
        "firmness: firm\norigin:\n  kind: human\n  ref: the maintainer\n",
      ),
    );
    const unversioned: FirmEditReviewEntry = {
      requirementId: "REQ-firm",
      sourceFile: "src/bulk.ts",
      symbol: "bulk",
      verdict: "keeps",
      note: "It still does that.",
    };
    const error = (await executeReviewFirmEdit(
      { reviews: [holds(), unversioned] },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(error.retry?.input).toEqual({
      reviews: [
        holds(),
        {
          ...unversioned,
          statementVersion: firmEditStatementVersion(STATEMENT),
        },
      ],
    });
    expect(error.message).not.toContain("Kibi does not take these as sent");
    expect(existsSync(path.join(root, reviewPath()))).toBe(false);

    const failing = (await executeReviewFirmEdit(
      {
        reviews: [
          holds(),
          { ...unversioned, symbol: "absent" },
          { ...unversioned, note: " " },
        ],
      },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(failing.message).toContain("Review 2: ");
    expect(failing.message).toContain("Review 3: ");
    expect(failing.message).toContain('reviews[1].symbol = "absent"');
    expect(failing.retry?.input).toMatchObject({
      reviews: [holds(), {}, {}],
    });
  });

  test("one flat sibling verdict is reviews: [it], its test included", async () => {
    const root = workspace();
    known = knowledge();
    const result = await executeReviewFirmEdit(
      { ...holds(), dryRun: true } as never,
      context(root),
      deps,
    );
    expect(result.structuredContent).toMatchObject({
      receipts: [{ requirementId: "REQ-evidence", testId: "TEST-a" }],
      aliasesApplied: [
        "requirementId, sourceFile, symbol, verdict, note, testId read as reviews: [{...}]",
      ],
    });
  });

  test("formats exact single, plural, not_applicable, dryRun, check-output, and refusal messages", async () => {
    const root = workspace();
    known = knowledge();
    const na = await executeReviewFirmEdit(
      {
        reviews: [
          {
            requirementId: "REQ-evidence",
            sourceFile: "src/bulk.ts",
            symbol: "bulk",
            verdict: "sibling_not_applicable",
            note: "This helper never handles a write route at all.",
          },
        ],
      },
      context(root),
      {
        ...deps,
        changedGate: async () => ({
          exitCode: 0,
          stdout: JSON.stringify({
            structuredContent: { messages: ["checked ok"] },
          }),
        }),
      },
    );
    expect(na.content).toEqual([
      {
        type: "text",
        text: [
          "Recorded 1 sibling-rule verdict: REQ-evidence sibling_not_applicable (bulk in src/bulk.ts).",
          "A verdict is the agent's judgment, not the person's approval; it stops matching when the requirement or the code changes. Stage the files it writes under .kb/sibling-reviews.",
          "kb_check {changed:true} on the reviewed files, with these receipts: ✓ A commit of these changes passes the commit gate.\nchecked ok",
        ].join("\n"),
      },
    ]);

    const dry = await executeReviewFirmEdit(
      {
        dryRun: true,
        reviews: [holds()],
      },
      context(root),
      deps,
    );
    expect(dry.content).toEqual([
      {
        type: "text",
        text: [
          "Would record 1 sibling-rule verdict: REQ-evidence sibling_holds (bulk in src/bulk.ts).",
          "A verdict is the agent's judgment, not the person's approval; it stops matching when the requirement or the code changes. Stage the files it writes under .kb/sibling-reviews.",
        ].join("\n"),
      },
    ]);

    // Two verdicts in one call: plural "verdicts" and "; " separator.
    write(root, ".kb/requirements/REQ-second.md", requirement("REQ-second"));
    known = [
      ...knowledge(),
      {
        entity: entity("REQ-second", "req", { semantic_inventory: inventory }),
        relationships: [],
      },
    ];
    const plural = await executeReviewFirmEdit(
      {
        dryRun: true,
        reviews: [
          holds(),
          {
            requirementId: "REQ-second",
            sourceFile: "src/bulk.ts",
            symbol: "bulk",
            verdict: "sibling_not_applicable",
            note: "This helper never touches the second write rule.",
          },
        ],
      },
      context(root),
      deps,
    );
    expect((plural.content[0] as { text: string }).text).toBe(
      [
        "Would record 2 sibling-rule verdicts: REQ-evidence sibling_holds (bulk in src/bulk.ts); REQ-second sibling_not_applicable (bulk in src/bulk.ts).",
        "A verdict is the agent's judgment, not the person's approval; it stops matching when the requirement or the code changes. Stage the files it writes under .kb/sibling-reviews.",
      ].join("\n"),
    );

    // Single refusal has no "Sibling review 1:" prefix and joins with "\n".
    try {
      await executeReviewFirmEdit(
        {
          reviews: [
            {
              requirementId: "REQ-evidence",
              sourceFile: "src/bulk.ts",
              symbol: "bulk",
              verdict: "sibling_not_applicable",
              note: "too short",
            },
          ],
        },
        context(root),
        deps,
      );
      throw new Error("expected a refusal");
    } catch (error) {
      expect(error).toBeInstanceOf(KbRejection);
      const message = (error as KbRejection).message;
      expect(message).not.toContain("Sibling review 1:");
      expect(message.endsWith("\nNothing was recorded.")).toBe(true);
    }
  });
});

describe("readReviewKnowledge", () => {
  test("reads the working tree, or the Git index when staged", () => {
    const root = workspace();
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8" });
    git("init", "-q");
    write(
      root,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-bulk\n    title: bulk\n    sourceFile: src/bulk.ts\n    relationships:\n      - type: implements\n        target: REQ-new\n",
    );
    // Files that are not knowledge, in a folder of their own, are left out.
    write(root, ".kb/notes/readme.txt", "not knowledge");
    git("add", "-A");
    // A requirement written after staging is in the working tree only.
    write(root, ".kb/requirements/REQ-late.md", requirement("REQ-late"));
    const ids = (staged: boolean) =>
      readReviewKnowledge(root, staged)
        .map((result) => result.entity.id)
        .sort();
    expect(ids(true)).toEqual([
      "REQ-evidence",
      "REQ-firm",
      "REQ-new",
      "SYM-bulk",
    ]);
    expect(ids(false)).toEqual([
      "REQ-evidence",
      "REQ-firm",
      "REQ-late",
      "REQ-new",
      "SYM-bulk",
    ]);
  });
});

describe("the knowledge reads of a review", () => {
  test.skipIf(process.platform === "win32")(
    "take HEAD's and the index's knowledge in one batch each",
    () => {
      const root = workspace();
      const git = (args: readonly string[]) =>
        execFileSync("git", args, { cwd: root });
      git(["init", "-q"]);
      git(["add", "-A"]);
      git([
        "-c",
        "user.name=t",
        "-c",
        "user.email=t@example.test",
        "commit",
        "-qm",
        "k",
      ]);
      const stamped = (results: readonly ExtractionResult[]) =>
        results.map(({ entity, relationships }) => [
          entity.id,
          entity.title,
          entity.status,
          relationships,
        ]);
      const oneByOne = stamped(readSnapshotKnowledge(git, "HEAD"));
      expect(oneByOne).toHaveLength(3);
      for (const read of [
        () => REVIEW_FIRM_EDIT_DEPS.headKnowledge(root),
        () => readReviewKnowledge(root, true),
      ]) {
        let results: readonly ExtractionResult[] = [];
        const calls = loggedGitCalls(() => {
          results = read();
        });
        expect(stamped(results)).toEqual(oneByOne);
        expect(
          calls.filter((call) => call[0] === "cat-file").map((call) => call[1]),
        ).toEqual(["--batch-check", "--batch"]);
      }
    },
  );
});

describe("readReviewRenames", () => {
  test("lists the files a change renames, in the index or the working tree", () => {
    const root = workspace();
    const git = (...args: string[]) =>
      execFileSync("git", args, { cwd: root, encoding: "utf8" });
    // Without a commit there is nothing to rename from.
    git("init", "-q");
    expect([...readReviewRenames(root, true)]).toEqual([]);
    const body = `${"a line the rename keeps\n".repeat(20)}`;
    write(root, "src/Rfirst.ts", body);
    write(root, "src/second.ts", `${body}second\n`);
    git("add", "-A");
    git(
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@example.com",
      "commit",
      "-qm",
      "base",
    );
    git("mv", "src/second.ts", "src/third.ts");
    write(root, "src/Rfirst.ts", `${body}edited\n`);
    // A modified file whose name starts with R is not a rename.
    git("add", "-A");
    expect([...readReviewRenames(root, true)]).toEqual([
      ["src/third.ts", "src/second.ts"],
    ]);
    expect([...readReviewRenames(root, false)]).toEqual([
      ["src/third.ts", "src/second.ts"],
    ]);
  });
});

describe("the retry of a refused sibling review", () => {
  const retryOf = async (reviews: SiblingReviewEntry[]) => {
    const root = workspace();
    known = knowledge();
    try {
      await executeReviewFirmEdit({ reviews }, context(root), deps);
    } catch (error) {
      return (error as KbRejection).retry;
    }
    throw new Error("expected a refusal");
  };

  test("keeps every review, with a placeholder in each refused one", async () => {
    const stranger = holds({ requirementId: "REQ-firm" });
    const single = await retryOf([stranger]);
    expect(single?.input).toEqual({
      reviews: [{ ...stranger, requirementId: "<one of REQ-evidence>" }],
    });
    const twice = await retryOf([stranger, stranger]);
    expect(twice?.input).toEqual({
      reviews: [
        { ...stranger, requirementId: "<one of REQ-evidence>" },
        { ...stranger, requirementId: "<one of REQ-evidence>" },
      ],
    });
    expect(twice?.reason).toBe(
      "Not ready to send: this input leaves out or replaces values you sent. Put each where it belongs and replace each <placeholder> first. Fill in each <placeholder> as its refusal line says, then send every review again.",
    );
  });

  test.each([
    [
      "a blank note",
      holds({ note: "  " }),
      { note: "<how the code keeps the rule, or why it does not apply>" },
    ],
    [
      "a short reason",
      notApplicable({ note: "not ours" }),
      { note: "<why the rule does not apply, in at least 6 words>" },
    ],
    [
      "a file outside the workspace",
      holds({ sourceFile: "../bulk.ts" }),
      { sourceFile: "<a file inside the workspace>" },
    ],
    [
      "an unknown requirement",
      holds({ requirementId: "REQ-nope" }),
      { requirementId: "<the REQ id of a sibling rule of bulk>" },
    ],
    [
      "an unrecorded symbol",
      holds({ symbol: "nope" }),
      { symbol: "<a declaration of the file that implements a requirement>" },
    ],
    [
      "a missing test",
      holds({ testId: undefined }),
      { testId: "<a TEST id the symbol is covered_by>" },
    ],
    [
      "an unknown test",
      holds({ testId: "TEST-nope" }),
      { testId: "<a TEST id the symbol is covered_by>" },
    ],
  ])("asks for what only the caller has after %s", async (_, sent, fix) => {
    const retry = await retryOf([sent]);
    expect(retry?.input).toEqual({
      reviews: [JSON.parse(JSON.stringify({ ...sent, ...fix }))],
    });
    expect(retry?.reason).toStartWith("Not ready to send:");
  });

  test("names a sent value the refusal line does not, and asks for a text file", async () => {
    const root = workspace();
    known = knowledge();
    writeFileSync(path.join(root, "src/bulk.ts"), "a\u0000b");
    const sent = holds({ sourceFile: "./src/bulk.ts" });
    const rejection = await executeReviewFirmEdit(
      { reviews: [sent] },
      context(root),
      deps,
    ).then(
      () => undefined,
      (error: unknown) => error as KbRejection,
    );
    expect(rejection?.message).toContain("Kibi does not take these as sent");
    expect(rejection?.retry?.input).toEqual({
      reviews: [{ ...sent, sourceFile: "<a file of UTF-8 text>" }],
    });
  });

  test("asks for a firm-edit review where the symbol has no sibling rules", async () => {
    const root = workspace();
    write(
      root,
      ".kb/requirements/REQ-new.md",
      requirement("REQ-new", "firmness: firm\n"),
    );
    known = knowledge().map((result) =>
      result.entity.id === "REQ-evidence"
        ? { entity: entity("REQ-evidence", "req"), relationships: [] }
        : result,
    );
    const rejection = await executeReviewFirmEdit(
      { reviews: [holds()] },
      context(root),
      // The firm review the retry offers needs the symbol to implement it.
      {
        ...deps,
        symbolsOf: async () => [{ ...BULK_SYMBOL, reqLinks: ["REQ-new"] }],
      },
    ).then(
      () => undefined,
      (error: unknown) => error as KbRejection,
    );
    expect(rejection?.retry?.input).toEqual({
      reviews: [
        {
          ...holds(),
          requirementId: "<one of REQ-new>",
          verdict: "<keeps | changes | contradicted>",
          // Supplied for the verdicts that attest the one rule to choose.
          statementVersion: expect.stringMatching(/^[0-9a-f]{8}$/u),
        },
      ],
    });
    expect(rejection?.message).toContain("[statement version ");
  });

  test("lists no more than eight sibling rules to choose from", async () => {
    const root = workspace();
    const ids = Array.from({ length: 9 }, (_, at) => `REQ-s${at}`);
    known = [
      ...knowledge().filter((result) => result.entity.id !== "REQ-new"),
      { entity: entity("REQ-new", "req"), relationships: [] },
      ...ids.map((id) => ({
        entity: entity(id, "req", { semantic_inventory: inventory }),
        relationships: [],
      })),
    ].map((result) =>
      result.entity.id === "SYM-bulk"
        ? bulk([{ type: "implements", to: "REQ-s0" }])
        : result,
    );
    const rejection = await executeReviewFirmEdit(
      { reviews: [notApplicable({ requirementId: "REQ-firm" })] },
      context(root),
      deps,
    ).then(
      () => undefined,
      (error: unknown) => error as KbRejection,
    );
    expect(rejection?.retry?.input).toMatchObject({
      reviews: [
        {
          requirementId: `<one of REQ-evidence, ${ids.slice(1, 8).join(", ")}>`,
        },
      ],
    });
  });

  test("adds no line where the retry replaces nothing sent", async () => {
    const root = workspace();
    known = knowledge();
    expect(await refusal(root, [holds({ testId: undefined })])).toBe(
      "A sibling_holds verdict of bulk for REQ-evidence needs testId: a test that covers bulk (<a TEST id the symbol is covered_by>).\nNothing was recorded.",
    );
  });

  test("asks for another rule in a repeated review, keeping the first", async () => {
    const retry = await retryOf([holds(), notApplicable()]);
    expect(retry?.input).toEqual({
      reviews: [
        holds(),
        notApplicable({
          requirementId:
            "<the REQ id of another sibling rule: one review per requirement and symbol>",
        }),
      ],
    });
  });
});

/** What the refusal says of a review that names no verdict. */
async function acceptedVerdicts(
  workspaceRoot: string,
  review: Record<string, unknown>,
  staged: boolean,
  others: readonly Record<string, unknown>[],
  deps: Parameters<typeof acceptedReviews>[3],
) {
  const { reviews } = await acceptedReviews(
    workspaceRoot,
    [...others, review],
    staged,
    deps,
  );
  const judged = reviews.get(others.length);
  return judged?.asked ? judged : undefined;
}

describe("the sibling verdicts Kibi offers", () => {
  const offered = async (
    review: Record<string, unknown>,
    results: ExtractionResult[] = knowledge(),
  ) => {
    const root = workspace();
    known = results;
    return (
      await acceptedVerdicts(
        root,
        {
          requirementId: "REQ-evidence",
          sourceFile: "src/bulk.ts",
          symbol: "bulk",
          ...review,
        },
        false,
        [],
        deps,
      )
    )?.verdicts;
  };

  test("are those the sibling check would take", async () => {
    expect(await offered({})).toEqual([
      "sibling_holds",
      "sibling_not_applicable",
    ]);
  });

  test("leave sibling_holds out where no test covers the symbol", async () => {
    expect(
      await offered(
        {},
        knowledge().map((result) =>
          result.entity.id === "SYM-bulk"
            ? bulk([{ type: "implements", to: "REQ-new" }])
            : result,
        ),
      ),
    ).toEqual(["sibling_not_applicable"]);
  });

  test("and where what covers it is no test in the knowledge base", async () => {
    expect(
      await offered(
        {},
        knowledge().filter((result) => result.entity.id !== "TEST-a"),
      ),
    ).toEqual(["sibling_not_applicable"]);
  });

  test("take a test id with spaces around it", async () => {
    const root = workspace();
    known = knowledge();
    const done = await executeReviewFirmEdit(
      { dryRun: true, reviews: [holds({ testId: " TEST-a " })] },
      context(root),
      deps,
    );
    expect(done).toBeDefined();
  });

  /** A refused sibling call for a rule that is no sibling of bulk. */
  const refused = async (implemented: string[]) => {
    const root = workspace();
    for (const id of implemented.filter((each) => each !== "REQ-gone"))
      write(
        root,
        `.kb/requirements/${id}.md`,
        requirement(id, "firmness: firm\n"),
      );
    // No requirement shares a subject, so there is no sibling to name.
    known = knowledge().flatMap((result) => {
      if (result.entity.id === "REQ-evidence")
        return [{ entity: entity("REQ-evidence", "req"), relationships: [] }];
      if (result.entity.id !== "SYM-bulk") return [result];
      return [
        bulk([
          ...implemented.map((to) => ({ type: "implements", to })),
          { type: "covered_by", to: "TEST-a" },
        ]),
      ];
    });
    return executeReviewFirmEdit({ reviews: [holds()] }, context(root), {
      ...deps,
      symbolsOf: async () => [{ ...BULK_SYMBOL, reqLinks: implemented }],
    }).then(
      () => undefined,
      (error: unknown) => error as KbRejection,
    );
  };

  test("with the firm verdicts taken for every requirement to choose", async () => {
    const both = await refused(["REQ-new", "REQ-other"]);
    expect(both?.message).toContain(
      "shares a subject with REQ-new, REQ-other.",
    );
    expect(both?.message).toContain(
      "(for a firm-edit review, use a verdict Kibi offers for it)",
    );
    expect(both?.message).not.toContain("nothing to send");
    expect(both?.retry?.input.reviews).toMatchObject([
      {
        requirementId: "<one of REQ-new, REQ-other>",
        verdict: "<keeps | changes | contradicted>",
      },
    ]);
  });

  test("and none where one of them takes none", async () => {
    const one = await refused(["REQ-new", "REQ-gone"]);
    // Every review stays in a sibling retry, with no verdict to pick.
    const input = one?.retry?.input as { reviews: { verdict: string }[] };
    expect(input.reviews.map((each) => each.verdict)).toEqual([
      "<no verdict is taken for this review now: do what the refusal says first>",
    ]);
    expect(one?.message).toContain(
      "REQ-gone is not a requirement in .kb/requirements. Kibi takes no verdict for this review now: do what the reason above says first.",
    );
  });
});
