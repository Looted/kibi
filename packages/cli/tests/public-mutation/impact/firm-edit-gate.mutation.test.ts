import { describe, expect, test } from "bun:test";
import {
  ASSUMPTIONS_DIR,
  ASSUMPTION_ANSWER_STEPS,
  ASSUMPTION_VERSION,
  type Assumption,
  describeAssumption,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  CODE_CONTRADICTION_VERSION,
  type CodeContradiction,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import {
  FIRM_EDIT_RECEIPT_VERSION,
  FIRM_EDIT_REMOVED_CODE_HASH,
  type FirmEditReceipt,
  firmEditCodeHash,
  firmEditReceiptPath,
  firmEditStatementHash,
  firmEditStatementVersion,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import type {
  ExtractedEntity,
  ExtractionResult,
} from "../../../src/extractors/markdown.js";
import {
  type FirmEditGateOptions,
  createCodeContradictionDiagnostics,
  createFirmEditGateDiagnostics,
  firmEditReviewPlan,
  firmEditReviewVerdicts,
  firmEditStatementLabel,
  firmRequirementRestated,
  firmSymbolEdited,
  implementedRequirementIds,
  isCurrentFirmRequirement,
  removedSymbolRecords,
  requirementStatement,
  reviewState,
  treeAssumptions,
  treeCodeContradictions,
} from "../../../src/public/impact/firm-edit-gate.js";
import type { ExtractedSymbol } from "../../../src/traceability/symbol-extract.js";

const SOURCE = [
  "export function expireKey(at: number, now: number): boolean {",
  "  return now - at > 90;",
  "}",
  "export function renderKey(key: string): string {",
  "  return key;",
  "}",
].join("\n");

const STATEMENT = "API keys must expire ninety days after they are created.";

function symbol(
  name: string,
  extra: Partial<ExtractedSymbol> = {},
): ExtractedSymbol {
  return {
    id: `SYM-${name}`,
    name,
    kind: "function",
    role: "behavioral",
    location: { file: "src/keys.ts", startLine: 1, endLine: 3 },
    hunkRanges: [{ start: 2, end: 2 }],
    reqLinks: ["REQ-key-expiry"],
    ...extra,
  };
}

const RENDER = symbol("renderKey", {
  location: { file: "src/keys.ts", startLine: 4, endLine: 6 },
});

function req(
  id: string,
  extra: Partial<ExtractedEntity> = {},
): ExtractedEntity {
  return {
    id,
    type: "req",
    title: `Title of ${id}`,
    status: "open",
    semantic_text: STATEMENT,
    source: `.kb/requirements/${id}.md`,
    ...extra,
  } as ExtractedEntity;
}

function receipt(
  target: ExtractedSymbol,
  overrides: Partial<FirmEditReceipt> = {},
): FirmEditReceipt {
  return {
    version: FIRM_EDIT_RECEIPT_VERSION,
    requirementId: "REQ-key-expiry",
    sourceFile: target.location.file,
    symbol: target.name,
    verdict: "keeps",
    note: "Still ninety days.",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: firmEditCodeHash(
      SOURCE,
      target.location.startLine,
      target.location.endLine,
    ) as string,
    startLine: target.location.startLine,
    endLine: target.location.endLine,
    recordedAt: "2026-11-16T00:00:00.000Z",
    ...overrides,
  };
}

function receipts(
  ...list: FirmEditReceipt[]
): (relativePath: string) => string | undefined {
  const files = new Map(
    list.map((entry) => [
      firmEditReceiptPath(
        entry.requirementId,
        entry.sourceFile,
        entry.symbol,
      ) as string,
      serializeFirmEditReceipt(entry),
    ]),
  );
  return (relativePath) => files.get(relativePath);
}

function gate(
  symbols: ExtractedSymbol[],
  options: {
    requirements?: Record<string, ExtractedEntity>;
    readReceipt?: (relativePath: string) => string | undefined;
    changed?: readonly string[];
    content?: string | undefined;
    extra?: Partial<FirmEditGateOptions>;
  } = {},
) {
  const requirements = options.requirements ?? {
    "REQ-key-expiry": req("REQ-key-expiry"),
  };
  const files = new Map<string, ExtractedSymbol[]>();
  for (const entry of symbols) {
    const list = files.get(entry.location.file) ?? [];
    list.push(entry);
    files.set(entry.location.file, list);
  }
  return createFirmEditGateDiagnostics({
    symbolsByFile: files,
    readContent: (file) =>
      file === "src/keys.ts"
        ? "content" in options
          ? options.content
          : SOURCE
        : undefined,
    readRequirement: (id) => requirements[id],
    requirementChanged: (requirement) =>
      (options.changed ?? []).includes(requirement.id),
    readReceipt: options.readReceipt ?? (() => undefined),
    ...options.extra,
  });
}

describe("helpers", () => {
  test("implementedRequirementIds reads manifest links and implements edges once", () => {
    expect(
      implementedRequirementIds(
        symbol("f", {
          reqLinks: ["REQ-a", "SCEN-x"],
          relationships: [
            { type: "implements", to: "REQ-b" },
            { type: "implements", to: "REQ-a" },
            { type: "covered_by", to: "REQ-c" },
          ],
        }),
      ),
    ).toEqual(["REQ-a", "REQ-b"]);
    expect(implementedRequirementIds(symbol("f", { reqLinks: [] }))).toEqual(
      [],
    );
  });

  test("the statement is read from the document as the hooks read it, else the semantic text, else the title", () => {
    expect(requirementStatement(req("REQ-a"))).toBe(STATEMENT);
    expect(
      requirementStatement(req("REQ-a", { semantic_text: undefined })),
    ).toBe("Title of REQ-a");
    expect(
      requirementStatement(
        req("REQ-a"),
        "---\nsemantic_text: >-\n  One.\n\n  Two.\n---\n",
      ),
    ).toBe("One. Two.");
    expect(requirementStatement(req("REQ-a"), "no front matter")).toBe(
      STATEMENT,
    );
  });

  test("a requirement is restated only by a new statement or supersede", () => {
    const doc = (text: string) => `---\nsemantic_text: ${text}\n---\n`;
    const restated = (
      extra: Partial<Parameters<typeof firmRequirementRestated>[0]>,
    ) =>
      firmRequirementRestated({
        requirement: req("REQ-a"),
        documentText: `${doc(STATEMENT)}\n## Notes\n\nA note.\n`,
        baseText: doc(STATEMENT),
        supersededInChange: false,
        ...extra,
      });
    // A note, tag or link is not a restatement.
    expect(restated({})).toBe(false);
    expect(restated({ baseText: doc("Keys never expire.") })).toBe(true);
    // A status change is not: a closed or in-progress requirement still guards.
    expect(
      restated({ requirement: { ...req("REQ-a"), status: "closed" } }),
    ).toBe(false);
    expect(restated({ baseText: undefined })).toBe(true);
    expect(restated({ supersededInChange: true })).toBe(true);
  });

  test("a symbol is edited by a line it owns or lines removed inside it", () => {
    const outer = symbol("Store", {
      location: { file: "src/keys.ts", startLine: 1, endLine: 10 },
      hunkRanges: [],
    });
    const inner = symbol("rotate", {
      location: { file: "src/keys.ts", startLine: 3, endLine: 6 },
      hunkRanges: [],
    });
    const twin = symbol("twin", {
      location: { file: "src/keys.ts", startLine: 1, endLine: 10 },
      hunkRanges: [],
    });
    // Unlinked and exported, so its lines are its own alone.
    const own = inner;
    const all = [outer, own, twin];
    expect(firmSymbolEdited(all, [])(symbol("f"))).toBe(true);
    expect(firmSymbolEdited(all, [])(outer)).toBe(false);
    // Lines removed between lines 1 and 2 are inside Store, outside rotate.
    expect(firmSymbolEdited(all, [1])(outer)).toBe(true);
    expect(firmSymbolEdited(all, [1])(own)).toBe(false);
    // Removed between lines 4 and 5: inside rotate, so not Store's own.
    expect(firmSymbolEdited(all, [4])(own)).toBe(true);
    expect(firmSymbolEdited(all, [4])(outer)).toBe(false);
    // After the last line or before the first is outside.
    expect(firmSymbolEdited(all, [6])(own)).toBe(false);
    expect(firmSymbolEdited(all, [2])(own)).toBe(false);
    // Linked to a requirement, or unexported, it is changed for Store too.
    const part = { ...inner, partOfEnclosing: true as const };
    expect(firmSymbolEdited([outer, part], [4])(outer)).toBe(true);
    expect(firmSymbolEdited([outer, part], [6])(outer)).toBe(true);
    // A twin with the same span is not nested.
    expect(firmSymbolEdited(all, [8])(outer)).toBe(true);
  });

  test("only a declaration inside the symbol's own span takes the removed lines from it", () => {
    const at = (name: string, startLine: number, endLine: number) =>
      symbol(name, {
        location: { file: "src/keys.ts", startLine, endLine },
        hunkRanges: [],
      });
    const store = at("Store", 1, 10);
    // Starting on the same line, ending sooner, or ending on the same line,
    // starting later: still inside Store, so Store does not own line 3 or 5.
    expect(firmSymbolEdited([store, at("head", 1, 5)], [3])(store)).toBe(false);
    expect(firmSymbolEdited([store, at("tail", 3, 10)], [5])(store)).toBe(
      false,
    );
    // A declaration that only overlaps the symbol does not take its lines.
    const middle = at("middle", 3, 6);
    expect(firmSymbolEdited([middle, at("before", 1, 5)], [4])(middle)).toBe(
      true,
    );
    const front = at("front", 1, 5);
    expect(firmSymbolEdited([front, at("after", 3, 8)], [4])(front)).toBe(true);
    // No removed lines recorded at all: nothing is edited.
    expect(firmSymbolEdited([store], undefined)(store)).toBe(false);
  });

  test("removed symbol records are those the current knowledge lacks, with what they implemented", () => {
    const record = (
      id: string,
      relationships: ExtractionResult["relationships"],
      extra: Partial<ExtractionResult> = {},
    ): ExtractionResult => ({
      entity: {
        id,
        type: "symbol",
        title: id.replace("SYM-", ""),
        source: ".kb/symbols.yaml",
      } as ExtractedEntity,
      relationships,
      sourceFile: "src/keys.ts",
      ...extra,
    });
    const implementsReq = (to: string) => ({
      type: "implements",
      from: "x",
      to,
    });
    const base = [
      record("SYM-kept", [implementsReq("REQ-a")]),
      record("SYM-gone", [
        implementsReq("REQ-a"),
        implementsReq("REQ-a"),
        implementsReq("TEST-x"),
        { type: "covered_by", from: "x", to: "REQ-b" },
      ]),
      record("SYM-unlinked", [{ type: "covered_by", from: "x", to: "TEST-a" }]),
      record("SYM-nofile", [implementsReq("REQ-c")], { sourceFile: undefined }),
      {
        entity: req("REQ-a"),
        relationships: [implementsReq("REQ-b")],
      } as ExtractionResult,
    ];
    expect(
      removedSymbolRecords(base, [
        record("SYM-kept", [implementsReq("REQ-a")]),
        {
          entity: req("SYM-gone", { title: "gone" }),
          relationships: [implementsReq("REQ-a")],
        } as ExtractionResult,
        record("SYM-nofile", [implementsReq("REQ-c")], {
          sourceFile: undefined,
        }),
      ]),
    ).toEqual([
      { sourceFile: "src/keys.ts", symbol: "gone", requirementIds: ["REQ-a"] },
    ]);
    // A kept record that drops a link, or now names another symbol, releases
    // that code from the rule too; one moved with its file does not.
    const two = [
      record("SYM-narrowed", [implementsReq("REQ-a"), implementsReq("REQ-b")]),
      record("SYM-retitled", [implementsReq("REQ-a")]),
      record("SYM-moved", [implementsReq("REQ-a")]),
    ];
    expect(
      removedSymbolRecords(two, [
        record("SYM-narrowed", [implementsReq("REQ-b")]),
        {
          ...record("SYM-retitled", [implementsReq("REQ-a")]),
          entity: {
            ...record("SYM-retitled", []).entity,
            title: "helper",
          } as ExtractedEntity,
        },
        record("SYM-moved", [implementsReq("REQ-a")], {
          sourceFile: "src/other.ts",
        }),
      ]),
    ).toEqual([
      {
        sourceFile: "src/keys.ts",
        symbol: "narrowed",
        requirementIds: ["REQ-a"],
      },
      {
        sourceFile: "src/keys.ts",
        symbol: "retitled",
        requirementIds: ["REQ-a"],
      },
    ]);
  });

  test("only a current firm requirement is gated", () => {
    expect(isCurrentFirmRequirement(req("REQ-a"))).toBe(true);
    expect(
      isCurrentFirmRequirement(
        req("REQ-a", { firmness: "firm", origin: { kind: "agent" } }),
      ),
    ).toBe(true);
    expect(
      isCurrentFirmRequirement(req("REQ-a", { origin: { kind: "agent" } })),
    ).toBe(false);
    expect(
      isCurrentFirmRequirement(req("REQ-a", { firmness: "default" })),
    ).toBe(false);
    for (const status of ["superseded", "deprecated", "Retired", "archived"])
      expect(isCurrentFirmRequirement(req("REQ-a", { status }))).toBe(false);
    // A closed requirement is done and still governs, as the hooks treat it.
    expect(isCurrentFirmRequirement(req("REQ-a", { status: "closed" }))).toBe(
      true,
    );
    expect(
      isCurrentFirmRequirement(
        req("REQ-a", { status: undefined as unknown as string }),
      ),
    ).toBe(true);
    expect(isCurrentFirmRequirement(req("ADR-a", { type: "adr" }))).toBe(false);
    // A closed requirement a current one supersedes no longer guards.
    const closed = req("REQ-a", { status: "closed" });
    expect(isCurrentFirmRequirement(closed, () => "REQ-b")).toBe(false);
    expect(isCurrentFirmRequirement(closed, () => undefined)).toBe(true);
  });
});

describe("reviewState", () => {
  const expire = symbol("expireKey");
  const hashOf = (target: ExtractedSymbol, content = SOURCE) =>
    firmEditCodeHash(
      content,
      target.location.startLine,
      target.location.endLine,
    );
  const state = (
    readReceipt: (relativePath: string) => string | undefined,
    codeHash: string | undefined = hashOf(expire),
    statement = STATEMENT,
  ) =>
    reviewState({
      requirementId: "REQ-key-expiry",
      statement,
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      codeHash,
      readReceipt,
    }).state;

  test("reads the receipt the symbol's path names", () => {
    expect(state(receipts(receipt(expire)))).toBe("kept");
    expect(state(receipts(receipt(expire, { verdict: "changes" })))).toBe(
      "changes",
    );
    expect(state(() => undefined)).toBe("missing");
    expect(state(() => "not json")).toBe("missing");
  });

  test("a receipt for another requirement, file or symbol is missing", () => {
    const file = firmEditReceiptPath(
      "REQ-key-expiry",
      "src/keys.ts",
      "expireKey",
    );
    for (const other of [
      receipt(expire, { requirementId: "REQ-other" }),
      receipt(expire, { sourceFile: "src/other.ts" }),
      receipt(expire, { symbol: "renderKey" }),
    ]) {
      const text = serializeFirmEditReceipt(other);
      expect(
        state((relativePath) => (relativePath === file ? text : undefined)),
      ).toBe("missing");
    }
  });

  test("a changed statement or code makes the receipt stale", () => {
    expect(
      state(receipts(receipt(expire)), hashOf(expire), "Keys never expire."),
    ).toBe("statement-changed");
    expect(
      state(
        receipts(receipt(expire)),
        hashOf(expire, SOURCE.replace("90", "91")),
      ),
    ).toBe("code-changed");
    // Without the code, it cannot be shown to be the reviewed code.
    expect(
      reviewState({
        requirementId: "REQ-key-expiry",
        statement: STATEMENT,
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
        codeHash: undefined,
        readReceipt: receipts(receipt(expire)),
      }).state,
    ).toBe("code-changed");
  });

  test("a removed symbol matches only a receipt recorded for its removal", () => {
    const removedReceipt = receipt(expire, {
      codeHash: FIRM_EDIT_REMOVED_CODE_HASH,
      startLine: 0,
      endLine: 0,
    });
    expect(state(receipts(removedReceipt), FIRM_EDIT_REMOVED_CODE_HASH)).toBe(
      "kept",
    );
    expect(state(receipts(receipt(expire)), FIRM_EDIT_REMOVED_CODE_HASH)).toBe(
      "code-changed",
    );
  });
});

describe("a symbol whose code cannot be read", () => {
  const gone = symbol("expireKey", {
    location: { file: "src/keys.ts", startLine: 40, endLine: 50 },
  });

  test("is judged by a review that names the code as changed, not skipped", () => {
    const stale = receipt(gone, { codeHash: "sha256:elsewhere" });
    const found = gate([gone], { readReceipt: receipts(stale) });
    expect(found).toHaveLength(1);
    expect(found[0]?.evidence).toMatchObject({
      reviews: [
        {
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          state: "code-changed",
        },
      ],
    });
    expect(gate([gone])[0]?.evidence).toMatchObject({
      reviews: [{ state: "missing" }],
    });
  });

  test("matches no receipt, whatever hash the receipt carries", () => {
    for (const codeHash of ["x", "sha256:x"])
      expect(
        reviewState({
          requirementId: "REQ-key-expiry",
          statement: STATEMENT,
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          codeHash: undefined,
          readReceipt: receipts(receipt(gone, { codeHash })),
        }).state,
      ).toBe("code-changed");
  });
});

describe("firmEditStatementLabel", () => {
  test("shows the whole statement with its whitespace collapsed and its version", () => {
    expect(firmEditStatementLabel(" Keys  rotate\n yearly. ")).toBe(
      `Statement [version ${firmEditStatementVersion("Keys rotate yearly.")}]: "Keys rotate yearly."`,
    );
  });
});

describe("createFirmEditGateDiagnostics", () => {
  test("blocks an edit of firm code that has no review, naming the call to make", () => {
    const [diagnostic, ...rest] = gate([
      symbol("expireKey"),
      { ...RENDER, reqLinks: ["REQ-key-expiry"] },
    ]);
    expect(rest).toEqual([]);
    expect(diagnostic).toEqual({
      id: "firm_edit_unreviewed",
      severity: "error",
      blocking: true,
      category: "requirement",
      entityId: "REQ-key-expiry",
      files: ["src/keys.ts"],
      docs: ["docs/entity-schema.md"],
      message: `The change edits code that implements REQ-key-expiry, a firm rule the person set, without a current review of that code: expireKey in src/keys.ts (no review recorded); renderKey in src/keys.ts (no review recorded). Statement [version 86c83c7b]: "${STATEMENT}"`,
      suggestion: `Read the changed code against the whole statement of REQ-key-expiry. Only if it does everything the statement says, write a one-line note on why and the statement version 86c83c7b into this input and send it to kb_review_firm_edit (without MCP: pipe it to kibi review-firm-edit --input -), then stage the receipt it writes: ${JSON.stringify(
        {
          reviews: [
            {
              requirementId: "REQ-key-expiry",
              sourceFile: "src/keys.ts",
              symbol: "expireKey",
              verdict: "keeps",
              note: "",
              statementVersion: "",
            },
            {
              requirementId: "REQ-key-expiry",
              sourceFile: "src/keys.ts",
              symbol: "renderKey",
              verdict: "keeps",
              note: "",
              statementVersion: "",
            },
          ],
        },
      )}. The receipt is your judgment, not the person's approval. If this change makes any part of it false, set verdict "changes"; if you recommend keeping the change, add side "make_change" and conflictQuestion naming that part, which records it as an assumption for the person to settle before the pull request. If the code before this change already said otherwise, the record may be stale: set verdict "contradicted" with the version and a note on what the code does, record the side you recommend with verdict "assumption", and put the question to the person at the end.`,
      evidence: {
        requirement: "REQ-key-expiry",
        statement: STATEMENT,
        statementVersion: "86c83c7b",
        reviews: [
          { sourceFile: "src/keys.ts", symbol: "expireKey", state: "missing" },
          { sourceFile: "src/keys.ts", symbol: "renderKey", state: "missing" },
        ],
        reviewInput: {
          reviews: [
            {
              requirementId: "REQ-key-expiry",
              sourceFile: "src/keys.ts",
              symbol: "expireKey",
              verdict: "keeps",
              note: "",
              statementVersion: "",
            },
            {
              requirementId: "REQ-key-expiry",
              sourceFile: "src/keys.ts",
              symbol: "renderKey",
              verdict: "keeps",
              note: "",
              statementVersion: "",
            },
          ],
        },
      },
    });
  });

  test("a current keeps receipt for every edited symbol clears it", () => {
    const expire = symbol("expireKey");
    expect(gate([expire], { readReceipt: receipts(receipt(expire)) })).toEqual(
      [],
    );
    const stillOpen = gate([expire, RENDER], {
      readReceipt: receipts(receipt(expire)),
    });
    expect(stillOpen.map((entry) => entry.message)).toEqual([
      `The change edits code that implements REQ-key-expiry, a firm rule the person set, without a current review of that code: renderKey in src/keys.ts (no review recorded). Statement [version 86c83c7b]: "${STATEMENT}"`,
    ]);
  });

  test("names why each review no longer counts", () => {
    const expire = symbol("expireKey");
    const stale = gate([expire, RENDER], {
      readReceipt: receipts(
        receipt(expire, { codeHash: "sha256:old" }),
        receipt(RENDER, { statementHash: "sha256:old" }),
      ),
    });
    expect(stale[0]?.message).toContain(
      "expireKey in src/keys.ts (the code changed after the review); renderKey in src/keys.ts (the requirement changed after the review).",
    );
    expect(stale[0]?.evidence?.reviews).toEqual([
      { sourceFile: "src/keys.ts", symbol: "expireKey", state: "code-changed" },
      {
        sourceFile: "src/keys.ts",
        symbol: "renderKey",
        state: "statement-changed",
      },
    ]);
  });

  test("a changes verdict keeps it blocked until the rule is superseded", () => {
    const expire = symbol("expireKey");
    const [diagnostic] = gate([expire, RENDER], {
      readReceipt: receipts(receipt(expire, { verdict: "changes" })),
      // The statement is quoted with its whitespace collapsed.
      requirements: {
        "REQ-key-expiry": req("REQ-key-expiry", {
          semantic_text: ` ${STATEMENT.replace("expire ", "expire \n  ")}`,
        }),
      },
    });
    expect(diagnostic?.id).toBe("firm_edit_breaks_rule");
    // Two symbols of one file name it once.
    expect(diagnostic?.files).toEqual(["src/keys.ts"]);
    expect(diagnostic?.blocking).toBe(true);
    expect(diagnostic?.message).toBe(
      `The change edits code that implements REQ-key-expiry, a firm rule the person set, and the recorded review says the change breaks it: expireKey in src/keys.ts (reviewed as changing the rule); renderKey in src/keys.ts (no review recorded). Statement [version 86c83c7b]: "${STATEMENT}"`,
    );
    expect(diagnostic?.suggestion).toBe(
      `Do not stop to wait. If you recommend the change, record it as an assumption: send kb_review_firm_edit (without MCP: kibi review-firm-edit --input -) each review with verdict "changes", side "make_change", conflictQuestion (your question to the person) and your recommendation as note, then stage what it writes: the commit goes through and the person decides before the pull request. Otherwise undo the edit. With their words, supersede REQ-key-expiry with kb_upsert (a new requirement with a supersedes link and their words in origin.ref) instead.`,
    );
  });

  test("a requirement a current one supersedes is not gated", () => {
    const expire = symbol("expireKey");
    const requirements = {
      "REQ-key-expiry": req("REQ-key-expiry", { status: "closed" }),
    };
    expect(
      gate([expire], {
        requirements,
        extra: {
          supersededBy: (id) =>
            id === "REQ-key-expiry" ? "REQ-key-expiry-v2" : undefined,
        },
      }),
    ).toEqual([]);
    expect(
      gate([expire], {
        requirements,
        extra: { supersededBy: () => undefined },
      }).map((diagnostic) => diagnostic.id),
    ).toEqual(["firm_edit_unreviewed"]);
  });

  test("judges any changed code of current firm requirements, whatever its role", () => {
    for (const role of ["structural", "unknown"] as const)
      expect(
        gate([symbol("KEY_MAX_AGE", { role, kind: "variable" })]).map(
          (entry) => entry.id,
        ),
      ).toEqual(["firm_edit_unreviewed"]);
    expect(gate([symbol("expireKey", { hunkRanges: [] })])).toEqual([]);
    expect(gate([symbol("expireKey", { reqLinks: ["REQ-unknown"] })])).toEqual(
      [],
    );
    expect(
      gate([symbol("expireKey")], {
        requirements: {
          "REQ-key-expiry": req("REQ-key-expiry", { firmness: "default" }),
        },
      }),
    ).toEqual([]);
    // A requirement rewritten in the same change is left to the firmness
    // and supersede checks.
    expect(
      gate([symbol("expireKey")], { changed: ["REQ-key-expiry"] }),
    ).toEqual([]);
  });

  test("one diagnostic per requirement, in id order, with sorted symbols and files", () => {
    const requirements = {
      "REQ-b": req("REQ-b"),
      "REQ-a": req("REQ-a", { semantic_text: "  Keys   rotate.\n" }),
    };
    const other = symbol("zeta", {
      reqLinks: ["REQ-a"],
      location: { file: "src/a.ts", startLine: 1, endLine: 1 },
    });
    const diagnostics = gate(
      [symbol("expireKey", { reqLinks: ["REQ-b", "REQ-a"] }), other],
      { requirements },
    );
    expect(diagnostics.map((entry) => entry.entityId)).toEqual([
      "REQ-a",
      "REQ-b",
    ]);
    expect(diagnostics[0]?.files).toEqual(["src/a.ts", "src/keys.ts"]);
    expect(diagnostics[0]?.message).toBe(
      'The change edits code that implements REQ-a, a firm rule the person set, without a current review of that code: zeta in src/a.ts (no review recorded); expireKey in src/keys.ts (no review recorded). Statement [version e0dfe02d]: "Keys rotate."',
    );
    expect(diagnostics[0]?.evidence?.statement).toBe("Keys rotate.");
  });

  test("lines removed inside a symbol edit it", () => {
    const expire = symbol("expireKey", { hunkRanges: [] });
    expect(
      gate([expire], {
        extra: { deletedAfterByFile: new Map([["src/keys.ts", [1]]]) },
      }).map((entry) => entry.id),
    ).toEqual(["firm_edit_unreviewed"]);
    expect(
      gate([expire], {
        extra: { deletedAfterByFile: new Map([["src/other.ts", [1]]]) },
      }),
    ).toEqual([]);
  });

  test("a removal counts in any of a symbol's clauses, unless another owns the line", () => {
    const span = (startLine: number, endLine: number) => ({
      file: "src/keys.ts",
      startLine,
      endLine,
    });
    const edited = (
      target: ExtractedSymbol,
      others: ExtractedSymbol[] = [],
    ) => {
      const unchanged = { ...target, hunkRanges: [] };
      return firmSymbolEdited([unchanged, ...others], [4])(unchanged);
    };
    const clauses = symbol("expireKey", {
      spans: [span(1, 2), span(3, 9)],
    });
    expect(edited(clauses)).toBe(true);
    // A nested declaration with several clauses owns the line in one of them.
    const nested = symbol("renderKey", {
      spans: [span(12, 13), span(4, 5)],
    });
    expect(edited(clauses, [nested])).toBe(false);
    // The symbol's own inner clause does not take the line away from it.
    expect(
      edited(symbol("expireKey", { spans: [span(1, 9), span(4, 5)] })),
    ).toBe(true);
  });

  test("a removed symbol record that implemented a firm rule needs a review of its removal", () => {
    const removed = {
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      requirementIds: ["REQ-key-expiry"],
    };
    const [diagnostic] = gate([], { extra: { removedSymbols: [removed] } });
    expect(diagnostic?.message).toContain(
      "expireKey in src/keys.ts (removed, no review recorded)",
    );
    expect(diagnostic?.evidence?.reviewInput).toEqual({
      reviews: [
        {
          requirementId: "REQ-key-expiry",
          sourceFile: "src/keys.ts",
          symbol: "expireKey",
          verdict: "keeps",
          note: "",
          statementVersion: "",
        },
      ],
    });
    expect(
      gate([], {
        extra: { removedSymbols: [removed] },
        readReceipt: receipts(
          receipt(symbol("expireKey"), {
            codeHash: FIRM_EDIT_REMOVED_CODE_HASH,
            startLine: 0,
            endLine: 0,
          }),
        ),
      }),
    ).toEqual([]);
    // One symbol reached twice is reviewed once.
    expect(
      gate([symbol("expireKey")], {
        extra: { removedSymbols: [removed] },
      })[0]?.evidence?.reviews,
    ).toHaveLength(1);
  });

  test("an edited file-level record is judged by its whole file's hash", () => {
    const removed = {
      sourceFile: "config/limits.json",
      symbol: "limits.json",
      requirementIds: ["REQ-key-expiry"],
      codeHash: "sha256:file",
    };
    const keeps = (codeHash: string) =>
      receipts({
        version: FIRM_EDIT_RECEIPT_VERSION,
        requirementId: "REQ-key-expiry",
        sourceFile: "config/limits.json",
        symbol: "limits.json",
        verdict: "keeps",
        note: "n",
        statementHash: firmEditStatementHash(STATEMENT),
        codeHash,
        startLine: 1,
        endLine: 1,
        recordedAt: "2026-11-18T00:00:00.000Z",
      });
    expect(
      gate([], {
        extra: { removedSymbols: [removed] },
        readReceipt: keeps("sha256:file"),
      }),
    ).toEqual([]);
    expect(
      gate([], {
        extra: { removedSymbols: [removed] },
        readReceipt: keeps(FIRM_EDIT_REMOVED_CODE_HASH),
      }).map((diagnostic) => diagnostic.message),
    ).toEqual([
      `The change edits code that implements REQ-key-expiry, a firm rule the person set, without a current review of that code: limits.json in config/limits.json (the code changed after the review). Statement [version 86c83c7b]: "${STATEMENT}"`,
    ]);
  });

  test("files with unstaged edits get a staged review input", () => {
    const [diagnostic] = gate(
      [
        symbol("expireKey"),
        symbol("zeta", {
          location: { file: "src/a.ts", startLine: 1, endLine: 1 },
        }),
      ],
      { extra: { hasUnstagedChanges: () => true } },
    );
    expect(diagnostic?.evidence?.reviewInput).toMatchObject({ staged: true });
    expect(diagnostic?.suggestion).toContain(
      'src/a.ts, src/keys.ts also have unstaged edits, so the input records the staged code ("staged": true).',
    );
    const [single] = gate([symbol("expireKey")], {
      extra: { hasUnstagedChanges: (file) => file === "src/keys.ts" },
    });
    expect(single?.suggestion).toContain(
      'src/keys.ts also has unstaged edits, so the input records the staged code ("staged": true).',
    );
  });

  test("the statement comes from the requirement document when it can be read", () => {
    const [diagnostic] = gate([symbol("expireKey")], {
      extra: {
        readRequirementText: () =>
          "---\nsemantic_text: >-\n  Keys expire.\n\n  Always.\n---\n",
      },
    });
    expect(diagnostic?.evidence?.statement).toBe("Keys expire. Always.");
  });
});

describe("code contradictions", () => {
  const contradiction = (
    overrides: Partial<CodeContradiction> = {},
  ): CodeContradiction => ({
    version: CODE_CONTRADICTION_VERSION,
    requirementId: "REQ-key-expiry",
    sourceFile: "src/keys.ts",
    symbol: "expireKey",
    note: "The code expires keys after\n90 milliseconds.",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: "sha256:x",
    startLine: 1,
    endLine: 3,
    recordedAt: "2026-12-02T10:00:00.000Z",
    ...overrides,
  });

  test("shows the question recorded with a contradiction", () => {
    const [diagnostic] = gate([], {
      requirements: { "REQ-key-expiry": req("REQ-key-expiry") },
      extra: {
        readContradictions: () => [
          contradiction({ conflictQuestion: "Ninety\n  days?" }),
        ],
      },
    });
    expect(diagnostic?.message).toContain(
      "90 milliseconds (question for the person: Ninety days?). ",
    );
    expect(diagnostic?.evidence).toMatchObject({
      contradictions: [{ conflictQuestion: "Ninety\n  days?" }],
    });
  });

  test("an open contradiction blocks whatever code the change edits", () => {
    const open = contradiction();
    const other = contradiction({
      sourceFile: "src/a.ts",
      symbol: "zeta",
      note: "Another.",
    });
    const diagnostics = gate([], {
      requirements: {
        "REQ-key-expiry": req("REQ-key-expiry"),
        "REQ-retired": req("REQ-retired", { status: "deprecated" }),
      },
      extra: {
        readContradictions: () => [
          other,
          open,
          contradiction({
            symbol: "confirmed",
            confirmed: { quote: "Keep it.", recordedAt: "x" },
          }),
          contradiction({ symbol: "older", statementHash: "sha256:old" }),
          contradiction({ requirementId: "REQ-retired" }),
          contradiction({ requirementId: "REQ-unknown" }),
        ],
      },
    });
    expect(diagnostics).toEqual([
      {
        id: "firm_requirement_contradicted",
        severity: "error",
        blocking: true,
        category: "requirement",
        entityId: "REQ-key-expiry",
        files: ["src/a.ts", "src/keys.ts"],
        docs: ["docs/entity-schema.md"],
        message: `REQ-key-expiry is a firm requirement the code was recorded as contradicting, so it is in doubt until the person says which holds: zeta in src/a.ts (2026-12-02): Another; expireKey in src/keys.ts (2026-12-02): The code expires keys after 90 milliseconds. ${firmEditStatementLabel(STATEMENT)}`,
        suggestion:
          'Tell the person which part of REQ-key-expiry the code contradicts and what says otherwise (a changeset, changelog entry, test or commit), and ask which holds. Do not change the code to match the record or cite it as support meanwhile; no keeps receipt or pair review settles it. If the code holds, supersede REQ-key-expiry with kb_upsert citing their words; if the requirement holds, record verdict "holds" with kb_review_firm_edit and their words in requestQuote, then make the code do what it says. To go on before they answer, record the side you recommend with verdict "assumption": the commit goes through and the merge waits for them.',
        evidence: {
          requirement: "REQ-key-expiry",
          statement: STATEMENT,
          statementVersion: firmEditStatementVersion(STATEMENT),
          contradictions: [
            {
              sourceFile: "src/a.ts",
              symbol: "zeta",
              note: "Another.",
              recordedAt: "2026-12-02T10:00:00.000Z",
            },
            {
              sourceFile: "src/keys.ts",
              symbol: "expireKey",
              note: "The code expires keys after\n90 milliseconds.",
              recordedAt: "2026-12-02T10:00:00.000Z",
            },
          ],
        },
      },
    ]);
  });

  test("assumed code is named, and every contradiction needs its assumption", () => {
    const assumption = (symbol: string): Assumption => ({
      version: 1,
      kind: "code_contradiction",
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol,
      statementHash: firmEditStatementHash(STATEMENT),
      question: "Which holds?",
      recommendation: "The code.",
      rollback: [],
      recordedAt: "2026-12-02T10:00:00.000Z",
    });
    const found = (...assumed: Assumption[]) =>
      createCodeContradictionDiagnostics({
        readContradictions: () => [
          contradiction(),
          contradiction({ symbol: "renderKey" }),
        ],
        readRequirement: () => req("REQ-key-expiry"),
        readAssumptions: () => assumed,
      })[0];
    const one = assumption("expireKey");
    const two = assumption("renderKey");
    expect(found(one)?.blocking).toBe(true);
    const both = found(one, two);
    expect(both?.blocking).toBe(false);
    expect(both?.message).toEndWith(
      `${firmEditStatementLabel(STATEMENT)} Assumed until they answer: ${describeAssumption(one)} Assumed until they answer: ${describeAssumption(two)}`,
    );
  });

  test("only a contradiction assumption turns the finding into a warning", () => {
    const severity = (kind: "code_contradiction" | "rule_change") =>
      createCodeContradictionDiagnostics({
        readContradictions: () => [contradiction()],
        readRequirement: () => req("REQ-key-expiry"),
        readAssumptions: () => [
          {
            version: 1,
            kind,
            requirementId: "REQ-key-expiry",
            sourceFile: "src/keys.ts",
            symbol: "expireKey",
            statementHash: firmEditStatementHash(STATEMENT),
            question: "Which holds?",
            recommendation: "The code.",
            rollback: [],
            recordedAt: "2026-12-02T10:00:00.000Z",
          },
        ],
      })[0]?.severity;
    expect(severity("code_contradiction")).toBe("warning");
    expect(severity("rule_change")).toBe("error");
  });

  test("reads the statement from the document text and follows a successor", () => {
    const restated = "Keys expire after ninety days; there is no grace period.";
    expect(
      createCodeContradictionDiagnostics({
        readContradictions: () => [contradiction()],
        readRequirement: () => req("REQ-key-expiry"),
        readRequirementText: () =>
          `---\nid: REQ-key-expiry\nsemantic_text: ${restated}\n---\n`,
      }),
    ).toEqual([]);
    expect(
      createCodeContradictionDiagnostics({
        readContradictions: () => [contradiction()],
        readRequirement: () => req("REQ-key-expiry"),
        supersededBy: () => "REQ-new",
      }),
    ).toEqual([]);
    expect(
      createCodeContradictionDiagnostics({
        readRequirement: () => req("REQ-key-expiry"),
      }),
    ).toEqual([]);
  });

  test("without recorded contradictions no requirement is read", () => {
    expect(
      createCodeContradictionDiagnostics({
        readRequirement: () => {
          throw new Error("no requirement should be read");
        },
      }),
    ).toEqual([]);
  });

  test("findings come in requirement order, with tidy notes and sorted files", () => {
    const statement = "  Keys  expire\n after\tninety days.  ";
    const tidy = "Keys expire after ninety days.";
    const hashed = (requirementId: string, extra: Partial<CodeContradiction>) =>
      contradiction({
        requirementId,
        statementHash: firmEditStatementHash(statement),
        ...extra,
      });
    const open = createCodeContradictionDiagnostics({
      readContradictions: () => [
        hashed("REQ-b-keys", {
          sourceFile: "src/z.ts",
          note: "  Expires\n\n  keys   after 90 ms?!  \n",
        }),
        hashed("REQ-b-keys", {
          sourceFile: "src/a.ts",
          symbol: "other",
          note: "Reads 1.5 days. Really?",
        }),
        hashed("REQ-a-keys", { note: "One flag!" }),
      ],
      readRequirement: (id) => req(id, { semantic_text: statement }),
    });
    expect(open.map((entry) => entry.entityId)).toEqual([
      "REQ-a-keys",
      "REQ-b-keys",
    ]);
    expect(open[1]?.files).toEqual(["src/a.ts", "src/z.ts"]);
    expect(open[1]?.message).toContain(
      "expireKey in src/z.ts (2026-12-02): Expires keys after 90 ms; other in src/a.ts (2026-12-02): Reads 1.5 days. Really. ",
    );
    expect(open[0]?.message).toContain("(2026-12-02): One flag. ");
    expect(open[1]?.evidence).toMatchObject({ statement: tidy });
  });

  test("treeCodeContradictions reads the records a Git tree holds", () => {
    const record = contradiction();
    const calls: string[][] = [];
    const readGit = (args: readonly string[]): Buffer => {
      calls.push([...args]);
      if (args[0] === "ls-tree")
        return Buffer.from(
          [
            ".kb/code-contradictions/REQ-key-expiry/b.json",
            ".kb/code-contradictions/REQ-key-expiry/a.json",
            ".kb/code-contradictions/REQ-key-expiry/broken.json",
            ".kb/code-contradictions/REQ-key-expiry/missing.json",
            ".kb/code-contradictions/README.md",
            "",
          ].join("\n"),
        );
      const file = String(args[1]);
      if (file.endsWith("missing.json")) throw new Error("gone");
      if (file.endsWith("broken.json")) return Buffer.from("{}");
      return Buffer.from(
        serializeCodeContradiction(
          file.endsWith("a.json") ? record : { ...record, symbol: "b" },
        ),
      );
    };
    const found = treeCodeContradictions(readGit, "HEADTREE");
    expect(found).toHaveLength(2);
    expect(found.map((entry) => entry.symbol)).toEqual(["expireKey", "b"]);
    expect(calls[0]).toEqual([
      "ls-tree",
      "-r",
      "--name-only",
      "HEADTREE",
      "--",
      ".kb/code-contradictions",
    ]);
    expect(calls[1]).toEqual([
      "show",
      "HEADTREE:.kb/code-contradictions/REQ-key-expiry/a.json",
    ]);
    expect(
      treeCodeContradictions(() => {
        throw new Error("not a repository");
      }, "HEADTREE"),
    ).toEqual([]);
  });
});

describe("edits of plain comments only", () => {
  test("are noted once, in file, name and requirement order, without asking for a review", () => {
    const zeta = symbol("zeta");
    const alpha = symbol("alpha", {
      location: { file: "src/a.ts", startLine: 1, endLine: 3 },
      reqLinks: ["REQ-key-expiry", "REQ-other"],
    });
    const found = gate([zeta, alpha], {
      requirements: {
        "REQ-key-expiry": req("REQ-key-expiry"),
        "REQ-other": req("REQ-other"),
        "REQ-changed": req("REQ-changed"),
      },
      changed: ["REQ-changed"],
      extra: {
        plainCommentOnly: new Set([zeta, alpha]),
        plainCommentOnlyRecords: [
          {
            sourceFile: "src/b.ts",
            symbol: "cfg",
            requirementIds: ["REQ-key-expiry", "REQ-changed", "REQ-gone"],
            codeHash: "sha256:file",
          },
        ],
      },
    });
    expect(found).toEqual([
      {
        id: "firm_edit_comment_only_skipped",
        severity: "info",
        blocking: false,
        category: "requirement",
        files: ["src/a.ts", "src/b.ts", "src/keys.ts"],
        docs: ["docs/entity-schema.md"],
        message:
          "The change edits only plain comments of code that implements a firm requirement, so no review was asked for: alpha in src/a.ts (REQ-key-expiry); alpha in src/a.ts (REQ-other); cfg in src/b.ts (REQ-key-expiry); zeta in src/keys.ts (REQ-key-expiry).",
        suggestion:
          "Nothing to do if these really are prose comments: plain line comments and one-line block comments, in any language Kibi reads. A documentation or multi-line block comment, a decorator, a comment with a tool directive (`@`, `#`, `:`, eslint, ignore and the like) or a comment above the file's first declaration is code, and its edit still needs a review.",
        evidence: {
          skipped: [
            {
              requirement: "REQ-key-expiry",
              sourceFile: "src/a.ts",
              symbol: "alpha",
            },
            {
              requirement: "REQ-other",
              sourceFile: "src/a.ts",
              symbol: "alpha",
            },
            {
              requirement: "REQ-key-expiry",
              sourceFile: "src/b.ts",
              symbol: "cfg",
            },
            {
              requirement: "REQ-key-expiry",
              sourceFile: "src/keys.ts",
              symbol: "zeta",
            },
          ],
        },
      },
    ]);
  });

  test("are not noted for a requirement the same change restates", () => {
    const only = symbol("expireKey");
    expect(
      gate([only], {
        changed: ["REQ-key-expiry"],
        extra: { plainCommentOnly: new Set([only]) },
      }),
    ).toEqual([]);
  });
});

describe("a firm requirement with no recorded reason", () => {
  const ASK = (id: string) =>
    `No reason is recorded for ${id}. Ask the person why, then record the reason they gave as why (kb_upsert or kb_record), in their words, or, only if they say they gave none, record that with their words.`;
  const document = (context: string) =>
    `---\nid: REQ-key-expiry\ntitle: t\nstatus: open\n---\n\n${STATEMENT}\n${context}`;
  const warnings = (
    diagnostics: ReturnType<typeof gate>,
  ): ReturnType<typeof gate> =>
    diagnostics.filter((entry) => entry.id === "firm_reason_missing");
  const withDocument = (
    text: string | undefined,
  ): Partial<FirmEditGateOptions> => ({
    readRequirementText: () => text,
  });

  test("warns without blocking, naming the requirement, the ask and the call that records it", () => {
    const [warning, ...rest] = warnings(
      gate([symbol("expireKey"), symbol("renderKey")], {
        extra: withDocument(document("")),
      }),
    );
    expect(rest).toEqual([]);
    expect(warning).toEqual({
      id: "firm_reason_missing",
      severity: "warning",
      blocking: false,
      category: "requirement",
      entityId: "REQ-key-expiry",
      files: ["src/keys.ts"],
      docs: ["docs/entity-schema.md"],
      message: ASK("REQ-key-expiry"),
      suggestion: expect.stringContaining(
        '"why":"<the reason the person gave, in their words>"',
      ),
      evidence: {
        requirement: "REQ-key-expiry",
        reasonInput: {
          type: "req",
          id: "REQ-key-expiry",
          properties: {
            approval_ref: "<the person's words that gave the reason, quoted>",
          },
          why: "<the reason the person gave, in their words>",
        },
      },
    });
    expect(warning?.suggestion).toContain('send why "Reason not stated"');
    expect(warning?.suggestion).toContain("does not block the commit");
  });

  test("a recorded reason, or the person's recorded answer that they gave none, adds no warning", () => {
    for (const context of [
      "\n## Context\n\nKeys that never expire stay valid after their holder leaves.\n",
      "\n## Context\n\nReason not stated.\n",
    ])
      expect(
        warnings(
          gate([symbol("expireKey")], {
            extra: withDocument(document(context)),
          }),
        ),
        context,
      ).toEqual([]);
  });

  test("a requirement whose document cannot be read, or that is not firm or current, adds none", () => {
    expect(
      warnings(gate([symbol("expireKey")], { extra: withDocument(undefined) })),
    ).toEqual([]);
    expect(warnings(gate([symbol("expireKey")]))).toEqual([]);
    for (const extra of [
      { firmness: "default" },
      { status: "superseded" },
    ] as const)
      expect(
        warnings(
          gate([symbol("expireKey")], {
            requirements: { "REQ-key-expiry": req("REQ-key-expiry", extra) },
            extra: withDocument(document("")),
          }),
        ),
      ).toEqual([]);
    expect(
      warnings(
        gate([symbol("expireKey")], {
          extra: {
            ...withDocument(document("")),
            supersededBy: () => "REQ-new",
          },
        }),
      ),
    ).toEqual([]);
  });

  test("the document for the warning comes from readReasonDocument before readRequirementText", () => {
    expect(
      warnings(
        gate([symbol("expireKey")], {
          extra: {
            readReasonDocument: () => document(""),
            readRequirementText: () => document("\n## Context\n\nA reason.\n"),
          },
        }),
      ),
    ).toHaveLength(1);
  });

  test("it is warned about even when the change restates the requirement or the edit is reviewed", () => {
    expect(
      warnings(
        gate([symbol("expireKey")], {
          changed: ["REQ-key-expiry"],
          extra: withDocument(document("")),
        }),
      ),
    ).toHaveLength(1);
  });

  test("one warning per requirement, at most five, then one that counts the rest", () => {
    const ids = Array.from({ length: 8 }, (_, index) => `REQ-r${index}`);
    const symbols = ids.flatMap((id) => [
      symbol(`f-${id}`, { reqLinks: [id] }),
      symbol(`g-${id}`, { reqLinks: [id] }),
    ]);
    const found = warnings(
      gate(symbols, {
        requirements: Object.fromEntries(ids.map((id) => [id, req(id)])),
        extra: withDocument(document("")),
      }),
    );
    expect(found.map((entry) => entry.entityId)).toEqual([
      "REQ-r0",
      "REQ-r1",
      "REQ-r2",
      "REQ-r3",
      "REQ-r4",
      undefined,
    ]);
    expect(found.slice(0, 5).every((entry) => entry.blocking === false)).toBe(
      true,
    );
    expect(found[5]).toMatchObject({
      severity: "warning",
      blocking: false,
      message: "3 more firm requirements record no reason.",
      files: ["src/keys.ts"],
    });
    const six = warnings(
      gate(symbols.slice(0, 12), {
        requirements: Object.fromEntries(ids.map((id) => [id, req(id)])),
        extra: withDocument(document("")),
      }),
    );
    expect(six[5]?.message).toBe("1 more firm requirement records no reason.");
  });

  test("the warning names the sorted files of the symbols that implement the requirement", () => {
    const found = warnings(
      gate(
        [
          symbol("z", {
            location: { file: "src/z.ts", startLine: 1, endLine: 3 },
          }),
          symbol("a", {
            location: { file: "src/a.ts", startLine: 1, endLine: 3 },
          }),
          symbol("a2", {
            location: { file: "src/a.ts", startLine: 4, endLine: 6 },
          }),
        ],
        { extra: withDocument(document("")) },
      ),
    );
    expect(found).toHaveLength(1);
    expect(found[0]?.files).toEqual(["src/a.ts", "src/z.ts"]);
  });

  test("the note on the rest lists the files of only the requirements it counts", () => {
    const ids = Array.from({ length: 7 }, (_, index) => `REQ-r${index}`);
    const fileOf = (index: number) =>
      index < 5 ? "src/early.ts" : index === 5 ? "src/z.ts" : "src/a.ts";
    const symbols = ids.flatMap((id, index) => [
      symbol(`f-${id}`, {
        reqLinks: [id],
        location: { file: fileOf(index), startLine: 1, endLine: 3 },
      }),
      symbol(`g-${id}`, {
        reqLinks: [id],
        location: { file: "src/z.ts", startLine: 4, endLine: 6 },
      }),
    ]);
    const found = warnings(
      gate(symbols, {
        requirements: Object.fromEntries(ids.map((id) => [id, req(id)])),
        extra: withDocument(document("")),
      }),
    );
    expect(found[5]).toEqual({
      id: "firm_reason_missing",
      severity: "warning",
      blocking: false,
      category: "requirement",
      files: ["src/a.ts", "src/z.ts"],
      docs: ["docs/entity-schema.md"],
      message: "2 more firm requirements record no reason.",
      suggestion:
        "Record the reasons listed above, then run kb_check again to see the next ones. This warning does not block the commit.",
    });
    expect(found[0]?.docs).toEqual(["docs/entity-schema.md"]);
    expect(found[0]?.category).toBe("requirement");
  });

  test("the warnings follow the blocking findings", () => {
    const found = gate([symbol("expireKey")], {
      extra: withDocument(document("")),
    });
    expect(found.map((entry) => entry.id)).toEqual([
      "firm_edit_unreviewed",
      "firm_reason_missing",
    ]);
  });
});

describe("open assumptions", () => {
  const assumption = (overrides: Partial<Assumption> = {}): Assumption => ({
    version: ASSUMPTION_VERSION,
    kind: "code_contradiction",
    requirementId: "REQ-key-expiry",
    statementHash: firmEditStatementHash(STATEMENT),
    question: "Should keys still expire?",
    recommendation: "Keep expiry.",
    rollback: ["abc1234"],
    recordedAt: "2026-12-02T10:00:00.000Z",
    sourceFile: "src/keys.ts",
    symbol: "expireKey",
    behaviourCommit: "def5678",
    behaviourSubject: "feat: expire keys",
    side: "keep_code",
    ...overrides,
  });
  const contradiction = (symbolName: string): CodeContradiction => ({
    version: CODE_CONTRADICTION_VERSION,
    requirementId: "REQ-key-expiry",
    sourceFile: "src/keys.ts",
    symbol: symbolName,
    note: "Says otherwise.",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: "sha256:x",
    startLine: 1,
    endLine: 3,
    recordedAt: "2026-12-02T10:00:00.000Z",
  });
  const changes = (target: ExtractedSymbol) =>
    receipts(receipt(target, { verdict: "changes" }));

  test("assumption records of a Git tree are read from their directory", () => {
    const record = assumption();
    const asked: string[][] = [];
    const found = treeAssumptions((args) => {
      asked.push([...args]);
      return Buffer.from(
        args[0] === "ls-tree"
          ? `${ASSUMPTIONS_DIR}/REQ-key-expiry/a.json\n`
          : serializeAssumption(record),
      );
    }, "HEAD");
    expect(found).toEqual([record]);
    expect(asked[0]?.at(-1)).toBe(ASSUMPTIONS_DIR);
  });

  test("an assumed edit passes with a warning naming each assumption once", () => {
    const first = assumption();
    const second = assumption({
      symbol: "renderKey",
      question: "Should keys render?",
    });
    const later = assumption({
      sourceFile: "src/a.ts",
      symbol: "zeta",
      question: "And the other file?",
    });
    const zeta = symbol("zeta", {
      location: { file: "src/a.ts", startLine: 1, endLine: 3 },
    });
    expect(
      gate([symbol("expireKey"), RENDER, zeta], {
        extra: { readAssumptions: () => [first, second, later] },
      }),
    ).toEqual([
      {
        id: "firm_edit_assumed",
        severity: "warning",
        blocking: false,
        category: "requirement",
        entityId: "REQ-key-expiry",
        files: ["src/a.ts", "src/keys.ts"],
        docs: ["docs/entity-schema.md"],
        message: `The change edits code of REQ-key-expiry on an assumption the person has not answered: ${[first, second, later].map(describeAssumption).join(" ")}`,
        suggestion: `Commit goes through. End your final message with the question, the recommendation and how to roll it back; no pull request opens until the person answers. ${ASSUMPTION_ANSWER_STEPS}`,
      },
    ]);
  });

  test("only an unanswered assumption about the same rule and code lets an edit through", () => {
    for (const other of [
      assumption({ requirementId: "REQ-other" }),
      assumption({ statementHash: "sha256:old" }),
      assumption({ sourceFile: "src/a.ts" }),
      assumption({ symbol: "renderKey" }),
      assumption({ confirmed: { quote: "Keep it.", recordedAt: "x" } }),
    ])
      expect(
        gate([symbol("expireKey")], {
          extra: { readAssumptions: () => [other] },
        }).map((entry) => entry.id),
      ).toEqual(["firm_edit_unreviewed"]);
    expect(
      gate([symbol("expireKey")], {
        extra: {
          readAssumptions: () => [assumption()],
          supersededBy: () => undefined,
        },
      }).map((entry) => entry.id),
    ).toEqual(["firm_edit_assumed"]);
  });

  test("a changes verdict passes only on an assumption", () => {
    const found = (assumed: Assumption[]) =>
      gate([symbol("expireKey")], {
        readReceipt: changes(symbol("expireKey")),
        extra: { readAssumptions: () => assumed },
      }).map((entry) => entry.id);
    expect(found([])).toEqual(["firm_edit_breaks_rule"]);
    expect(found([assumption()])).toEqual(["firm_edit_assumed"]);
  });

  test("a contradiction is a warning once every record of it is assumed", () => {
    const covered = gate([], {
      extra: {
        readContradictions: () => [contradiction("expireKey")],
        readAssumptions: () => [assumption()],
      },
    });
    expect(covered[0]).toMatchObject({
      id: "firm_requirement_contradicted",
      severity: "warning",
      blocking: false,
    });
    expect(covered[0]?.message).toEndWith(
      `${firmEditStatementLabel(STATEMENT)} Assumed until they answer: ${describeAssumption(assumption())}`,
    );
    const half = gate([], {
      extra: {
        readContradictions: () => [
          contradiction("expireKey"),
          contradiction("renderKey"),
        ],
        readAssumptions: () => [assumption()],
      },
    });
    expect(half[0]).toMatchObject({ severity: "error", blocking: true });
    const both = gate([], {
      extra: {
        readContradictions: () => [
          contradiction("expireKey"),
          contradiction("renderKey"),
        ],
        readAssumptions: () => [
          assumption(),
          assumption({ symbol: "renderKey" }),
        ],
      },
    });
    expect(both[0]).toMatchObject({ severity: "warning", blocking: false });
    expect(both[0]?.message).toContain(
      `${describeAssumption(assumption())} Assumed until they answer: ${describeAssumption(assumption({ symbol: "renderKey" }))}`,
    );
  });
});

describe("lines removed inside a nested declaration", () => {
  const at = (
    name: string,
    startLine: number,
    endLine: number,
    extra: Partial<ExtractedSymbol> = {},
  ) =>
    symbol(name, {
      location: { file: "src/keys.ts", startLine, endLine },
      hunkRanges: [],
      ...extra,
    });
  const part = (name: string, startLine: number, endLine: number) =>
    at(name, startLine, endLine, { partOfEnclosing: true });
  const edited = (
    holder: ExtractedSymbol,
    inner: ExtractedSymbol,
    line: number,
  ) => firmSymbolEdited([holder, inner], [line])(holder);

  test("count from its first line up to, not after, its last", () => {
    const holder = at("Store", 1, 10);
    expect(edited(holder, part("inner", 3, 6), 3)).toBe(true);
    expect(edited(holder, part("inner", 3, 6), 5)).toBe(true);
    // Outside both the symbol and the declaration.
    expect(edited(holder, part("inner", 3, 6), 20)).toBe(false);
    // Ending with the symbol: after the last line is outside both.
    expect(edited(holder, part("tail", 5, 10), 10)).toBe(false);
    expect(edited(holder, part("tail", 5, 10), 7)).toBe(true);
    // Starting with the symbol.
    expect(edited(holder, part("head", 1, 5), 3)).toBe(true);
    // Before the declaration, and outside the symbol.
    expect(edited(at("Store", 5, 10), part("inner", 7, 9), 2)).toBe(false);
  });

  test("do not count for a declaration reaching outside the symbol", () => {
    const holder = at("Store", 5, 10);
    expect(edited(holder, part("before", 3, 7), 3)).toBe(false);
    expect(edited(holder, part("after", 8, 12), 11)).toBe(false);
  });

  test("do not count for a declaration on the same lines", () => {
    // The twin shares every line, so it is not nested in the symbol, and the
    // removal inside the exported declaration is that declaration's own.
    const first = at("first", 1, 10);
    const all = [first, part("twin", 1, 10), at("child", 3, 6)];
    expect(firmSymbolEdited(all, [4])(first)).toBe(false);
  });

  test("count in any one span of the symbol and of the declaration", () => {
    const spans = [
      { file: "src/keys.ts", startLine: 1, endLine: 4 },
      { file: "src/keys.ts", startLine: 8, endLine: 12 },
    ];
    const holder = at("run", 1, 12, { spans });
    expect(edited(holder, part("step", 9, 11), 9)).toBe(true);
    const inner = at("step", 2, 11, {
      partOfEnclosing: true,
      spans: [
        { file: "src/keys.ts", startLine: 2, endLine: 3 },
        { file: "src/keys.ts", startLine: 9, endLine: 11 },
      ],
    });
    expect(edited(at("run", 1, 12), inner, 9)).toBe(true);
  });
});

type Advice = NonNullable<
  ReturnType<NonNullable<FirmEditGateOptions["verdictFor"]>>
>;

const named = (name: string) => ({
  requirementId: "REQ-key-expiry",
  sourceFile: "src/keys.ts",
  symbol: name,
});
const keepsBlank = { verdict: "keeps", note: "", statementVersion: "" };
const assumptionBlank = {
  verdict: "assumption",
  side: "",
  conflictQuestion: "",
  note: "",
};
const noVerdictBlank = { verdict: "", note: "", statementVersion: "" };

describe("the verdicts Kibi accepts, on a firm-edit finding", () => {
  const judged = (
    advice: Record<string, Advice>,
    options: Parameters<typeof gate>[1] = {},
  ) =>
    gate([symbol("expireKey"), RENDER], {
      ...options,
      extra: {
        verdictFor: (_requirementId, _sourceFile, name) => advice[name],
      },
    })[0];

  const sentences = (advice: Record<string, Advice>) =>
    Object.entries(advice)
      .map(
        ([name, { allowedVerdicts, why }]) =>
          ` Verdicts Kibi accepts now for ${name} in src/keys.ts: ${allowedVerdicts.join(", ")}. ${why}`,
      )
      .join("");

  test("warns off keeps where one symbol's verdicts leave it out, and names each symbol's", () => {
    const advice: Record<string, Advice> = {
      expireKey: {
        allowedVerdicts: ["assumption", "changes"],
        why: "The code got its behaviour from a commit.",
      },
      renderKey: {
        allowedVerdicts: ["keeps", "changes"],
        why: "Nothing speaks against keeps.",
      },
    };
    const found = judged(advice);
    const reviewInput = {
      reviews: [
        { ...named("expireKey"), ...assumptionBlank },
        { ...named("renderKey"), ...keepsBlank },
      ],
    };
    expect(found?.suggestion).toBe(
      `Kibi will not take keeps for every one of these symbols, so do not send it where the verdicts below leave it out. Judge the code against the whole statement of REQ-key-expiry, fill the blank fields of this input (a keeps review also needs the statement version 86c83c7b and says the code does everything the statement says; an assumption needs side keep_code or make_change, conflictQuestion for the person and your recommendation as note; changes and contradicted need a note) and send it to kb_review_firm_edit (without MCP: pipe it to kibi review-firm-edit --input -), then stage what it writes: ${JSON.stringify(reviewInput)}.${sentences(advice)}`,
    );
    expect(found?.evidence?.reviewInput).toEqual(reviewInput);
    expect(found?.evidence?.reviews).toEqual([
      {
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
        state: "missing",
        ...advice.expireKey,
      },
      {
        sourceFile: "src/keys.ts",
        symbol: "renderKey",
        state: "missing",
        ...advice.renderKey,
      },
    ]);
  });

  test("keeps the usual instruction where every symbol may keep", () => {
    const advice: Record<string, Advice> = {
      expireKey: { allowedVerdicts: ["keeps"], why: "First reason." },
      renderKey: { allowedVerdicts: ["keeps"], why: "Second reason." },
    };
    const suggestion = judged(advice)?.suggestion as string;
    expect(suggestion).toStartWith(
      "Read the changed code against the whole statement of REQ-key-expiry.",
    );
    expect(suggestion).toEndWith(
      `and put the question to the person at the end.${sentences(advice)}`,
    );
  });

  test("keeps the instruction for a broken rule where keeps is refused too", () => {
    const advice: Record<string, Advice> = {
      renderKey: { allowedVerdicts: ["changes"], why: "Only changes." },
    };
    const expire = symbol("expireKey");
    const suggestion = judged(advice, {
      readReceipt: receipts(receipt(expire, { verdict: "changes" })),
    })?.suggestion as string;
    expect(suggestion).toStartWith("Do not stop to wait.");
    expect(suggestion).toEndWith(`in origin.ref) instead.${sentences(advice)}`);
  });

  test("leaves a symbol out of the input where neither keeps nor an assumption is taken", () => {
    const found = judged({
      expireKey: { allowedVerdicts: ["contradicted", "changes"], why: "w" },
    });
    expect(found?.evidence?.reviewInput).toEqual({
      reviews: [{ ...named("renderKey"), ...keepsBlank }],
    });
  });

  test("leads each review of the merged plan with the finding's verdict, leaving out one without", () => {
    const rows = [
      { ...named("a"), ...assumptionBlank, side: "keep_code", note: "n" },
      { ...named("b"), ...noVerdictBlank, note: "n" },
      { ...named("c"), ...keepsBlank, note: "n" },
    ];
    expect(
      firmEditReviewPlan([
        {
          id: "firm_edit_unreviewed",
          evidence: { reviewInput: { reviews: rows } },
        },
      ]),
    ).toStrictEqual({
      reviews: [
        { ...named("a"), ...assumptionBlank },
        { ...named("c"), ...keepsBlank },
      ],
    });
  });
});

describe("firmEditReviewVerdicts", () => {
  const review = (name: string, extra: object = {}) => ({
    sourceFile: "src/keys.ts",
    symbol: name,
    state: "missing",
    ...extra,
  });
  const finding = (id: string, reviews: object[]) => ({
    id,
    evidence: { requirement: "REQ-key-expiry", reviews },
  });
  const advice = { allowedVerdicts: ["keeps"], why: "Nothing against it." };

  test("lists one row for each symbol of either firm-edit finding that names verdicts", () => {
    expect(
      firmEditReviewVerdicts([
        finding("firm_edit_unreviewed", [
          review("a", advice),
          review("unjudged"),
        ]),
        finding("firm_edit_breaks_rule", [review("b", advice)]),
        finding("firm_edit_assumed", [review("ignored", advice)]),
      ]),
    ).toStrictEqual([
      { ...named("a"), ...advice },
      { ...named("b"), ...advice },
    ]);
  });

  test("is undefined where no firm-edit finding names a verdict", () => {
    expect(firmEditReviewVerdicts([])).toBeUndefined();
    expect(
      firmEditReviewVerdicts([
        { id: "other" },
        { id: "firm_edit_unreviewed" },
        { id: "firm_edit_breaks_rule", evidence: {} },
        finding("firm_edit_unreviewed", [review("unjudged")]),
      ]),
    ).toBeUndefined();
  });
});

describe("a symbol no verdict is taken for", () => {
  test("says none, with the reason", () => {
    const [found] = gate([symbol("expireKey")], {
      extra: {
        verdictFor: () => ({ allowedVerdicts: [], why: "Unreadable." }),
      },
    });
    expect(found?.suggestion).toEndWith(
      " Verdicts Kibi accepts now for expireKey in src/keys.ts: none. Unreadable.",
    );
  });
});
