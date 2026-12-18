import { describe, expect, test } from "bun:test";
import {
  FIRM_EDIT_REMOVED_CODE_HASH,
  firmEditStatementHash,
} from "@getkibi/agent-core/firm-edit-review";
import type { ExtractionResult } from "../../../src/extractors/markdown.js";
import {
  SIBLING_REVIEW_VERSION,
  type SiblingReview,
  createSiblingRuleDiagnostics,
  newImplementsLinks,
  parseSiblingReview,
  serializeSiblingReview,
  siblingCodeHash,
  siblingCodeReader,
  siblingIndex,
  siblingReviewPath,
  siblingReviewState,
  siblingRulesOf,
} from "../../../src/public/impact/sibling-rules.js";
import type { ExtractedSymbol } from "../../../src/traceability/symbol-extract.js";

const STATEMENT = "Every write route records who asked.";

function req(
  id: string,
  options: {
    status?: string;
    subjects?: readonly string[];
    constrains?: readonly string[];
    supersedes?: readonly string[];
    body?: string;
    /** Claims that name no usable subject. */
    junk?: boolean;
  } = {},
): ExtractionResult {
  return {
    entity: {
      id,
      type: "req",
      title: `${id} title`,
      status: options.status ?? "open",
      created_at: "",
      updated_at: "",
      source: `.kb/requirements/${id}.md`,
      semantic_text: options.body ?? STATEMENT,
      ...(options.subjects === undefined
        ? {}
        : {
            semantic_inventory: [
              { subjects: options.subjects },
              ...(options.junk === true
                ? [{ subjects: "not a list" }, { subjects: [7, "kept.too"] }]
                : []),
            ],
          }),
    },
    relationships: [
      ...(options.constrains ?? []).map((to) => ({
        type: "constrains",
        from: id,
        to,
      })),
      ...(options.supersedes ?? []).map((to) => ({
        type: "supersedes",
        from: id,
        to,
      })),
    ],
  };
}

const subjectFact = (
  id: string,
  key: string | undefined,
): ExtractionResult => ({
  entity: {
    id,
    type: "fact",
    fact_kind: "subject",
    ...(key === undefined ? {} : { subject_key: key }),
    title: id,
    status: "active",
    created_at: "",
    updated_at: "",
    source: `.kb/facts/${id}.md`,
  },
  relationships: [],
});

function symbol(
  id: string,
  file: string,
  title: string,
  implements_: readonly string[],
  extra: readonly { type: string; to: string }[] = [],
  status = "active",
): ExtractionResult {
  return {
    entity: {
      id,
      type: "symbol",
      title,
      status,
      created_at: "",
      updated_at: "",
      source: file,
    },
    sourceFile: file,
    relationships: [
      ...implements_.map((to) => ({ type: "implements", from: id, to })),
      ...extra.map((link) => ({ ...link, from: id })),
    ],
  };
}

const test_ = (id: string): ExtractionResult => ({
  entity: {
    id,
    type: "test",
    title: id,
    status: "active",
    created_at: "",
    updated_at: "",
    source: `.kb/tests/${id}.md`,
  },
  relationships: [],
});

describe("sibling review files", () => {
  test("live under their own directory with the receipt file name", () => {
    expect(siblingReviewPath("REQ-a", "src/x.ts", "run")).toMatch(
      /^\.kb\/sibling-reviews\/REQ-a\/run--[0-9a-f]{32}\.json$/,
    );
    expect(siblingReviewPath("not-a-req", "src/x.ts", "run")).toBeUndefined();
  });

  const review: SiblingReview = {
    version: SIBLING_REVIEW_VERSION,
    requirementId: "REQ-a",
    sourceFile: "src/x.ts",
    symbol: "run",
    verdict: "holds",
    testId: "TEST-a",
    note: "it does",
    statementHash: "sha256:s",
    codeHash: "sha256:c",
    recordedAt: "2026-12-18T00:00:00.000Z",
  };

  test("round-trip through their text with a stable key order", () => {
    const text = serializeSiblingReview(review);
    expect(text.endsWith("\n")).toBe(true);
    expect(Object.keys(JSON.parse(text))).toEqual([
      "version",
      "requirementId",
      "sourceFile",
      "symbol",
      "verdict",
      "testId",
      "note",
      "statementHash",
      "codeHash",
      "recordedAt",
    ]);
    expect(parseSiblingReview(text)).toEqual(review);
    const { testId: _omitted, ...withoutTest } = review;
    const notApplicable = {
      ...withoutTest,
      verdict: "not_applicable" as const,
    };
    expect(JSON.parse(serializeSiblingReview(notApplicable)).testId).toBe(
      undefined,
    );
    expect(parseSiblingReview(serializeSiblingReview(notApplicable))).toEqual(
      notApplicable,
    );
  });

  test("are read only when every field is sound", () => {
    expect(parseSiblingReview(undefined)).toBeUndefined();
    expect(parseSiblingReview("not json")).toBeUndefined();
    expect(parseSiblingReview("7")).toBeUndefined();
    for (const bad of [
      { version: 2 },
      { requirementId: "" },
      { requirementId: "ADR-a" },
      { sourceFile: "" },
      { symbol: "" },
      { verdict: "keeps" },
      { testId: "" },
      { note: "" },
      { statementHash: "" },
      { codeHash: "" },
      { recordedAt: 7 },
    ])
      expect(
        parseSiblingReview(JSON.stringify({ ...review, ...bad })),
      ).toBeUndefined();
  });
});

describe("siblingCodeHash", () => {
  const content = "export function run() {\n  return 1;\n}\nconst other = 2;\n";
  const run = {
    name: "run",
    location: { file: "src/x.ts", startLine: 1, endLine: 3 },
  } as ExtractedSymbol;

  test("hashes the declaration, else the file, else the removal", () => {
    expect(siblingCodeHash(undefined, "src/x.ts", "run", [run])).toBe(
      FIRM_EDIT_REMOVED_CODE_HASH,
    );
    const declared = siblingCodeHash(content, "src/x.ts", "run", [run]);
    expect(declared).toMatch(/^sha256:/);
    // Code outside the declaration does not change its hash.
    expect(
      siblingCodeHash(`${content}const more = 3;\n`, "src/x.ts", "run", [run]),
    ).toBe(declared);
    expect(
      siblingCodeHash(content.replace("1", "2"), "src/x.ts", "run", [run]),
    ).not.toBe(declared);
    const whole = siblingCodeHash(content, "src/x.ts", "helper", [run]);
    expect(whole).not.toBe(declared);
    // A span outside the text falls back to the whole file.
    const outside = {
      ...run,
      location: { file: "src/x.ts", startLine: 40, endLine: 50 },
    } as ExtractedSymbol;
    expect(siblingCodeHash(content, "src/x.ts", "run", [outside])).toMatch(
      /^sha256:/,
    );
  });
});

describe("newImplementsLinks", () => {
  const head = [
    req("REQ-a"),
    symbol("SYM-old", "src/old.ts", "old", ["REQ-a", "REQ-b"]),
    symbol("SYM-new", "src/new.ts", "fresh", ["REQ-a"]),
    symbol("SYM-gone", "src/gone.ts", "gone", ["REQ-a"], [], "retired"),
    symbol("SYM-none", "src/none.ts", "none", []),
    req("REQ-b"),
  ];
  const base = [
    symbol("SYM-old", "src/old.ts", "old", ["REQ-a"]),
    symbol("SYM-none", "src/none.ts", "none", []),
  ];

  test("lists links the base lacks, on new symbols and on edited files", () => {
    expect(newImplementsLinks(base, head, new Set())).toEqual([
      {
        symbolId: "SYM-new",
        sourceFile: "src/new.ts",
        symbol: "fresh",
        requirementId: "REQ-a",
      },
    ]);
    expect(
      newImplementsLinks(base, head, new Set(["src/old.ts"])).map(
        (link) => `${link.symbolId}>${link.requirementId}`,
      ),
    ).toEqual(["SYM-old>REQ-b", "SYM-new>REQ-a"]);
  });

  test("falls back to the record's source for a symbol with no source file", () => {
    const record = symbol("SYM-x", "src/x.ts", "x", ["REQ-a"]);
    const { sourceFile: _file, ...unplaced } = record;
    expect(newImplementsLinks([], [unplaced], new Set())[0]?.sourceFile).toBe(
      "src/x.ts",
    );
  });
});

describe("siblingIndex and siblingRulesOf", () => {
  const knowledge: ExtractionResult[] = [
    subjectFact("FACT-s", "write.route"),
    subjectFact("FACT-nokey", undefined),
    req("REQ-new", { subjects: ["write.route"] }),
    req("REQ-evidence", { constrains: ["FACT-s", "FACT-nokey", "FACT-none"] }),
    req("REQ-firm", { subjects: ["write.route"], junk: true }),
    req("REQ-closed", { status: "closed", subjects: ["done.route"] }),
    req("REQ-done-peer", { subjects: ["done.route"] }),
    req("REQ-retired", { status: "deprecated", subjects: ["write.route"] }),
    req("REQ-old", { subjects: ["write.route"] }),
    req("REQ-successor", { supersedes: ["REQ-old"], subjects: ["other"] }),
    req("REQ-nocode", { subjects: ["write.route"] }),
    req("REQ-unsubjected"),
    symbol("SYM-new", "src/routes/bulk.ts", "bulk", ["REQ-new"]),
    symbol("SYM-evidence", "src/routes/one.ts", "one", ["REQ-evidence"]),
    symbol("SYM-firm", "src/elsewhere/firm.ts", "firm", ["REQ-firm"]),
    symbol("SYM-closed", "src/closed.ts", "closed", ["REQ-closed"]),
    symbol("SYM-done", "src/done.ts", "done", ["REQ-done-peer"]),
    symbol("SYM-retired", "src/retired.ts", "retired", ["REQ-retired"]),
    symbol("SYM-old", "src/old.ts", "old", ["REQ-old"]),
    symbol("SYM-succ", "src/succ.ts", "succ", ["REQ-successor"]),
    symbol("SYM-un", "src/un.ts", "un", ["REQ-unsubjected"]),
    test_("TEST-a"),
  ];

  test("count a requirement's claim subjects and constrained facts, current requirements with code only", () => {
    const index = siblingIndex(knowledge);
    expect([...index.current.keys()].sort()).toEqual([
      "REQ-closed",
      "REQ-done-peer",
      "REQ-evidence",
      "REQ-firm",
      "REQ-new",
      "REQ-successor",
      "REQ-unsubjected",
    ]);
    expect(index.subjects.get("REQ-evidence")).toEqual(["write.route"]);
    expect(index.subjects.get("REQ-firm")).toEqual(["write.route", "kept.too"]);
    expect(index.groupSize.get("write.route")).toBe(3);
  });

  test("a closed requirement still governs, so it is a sibling", () => {
    const siblings = siblingRulesOf(siblingIndex(knowledge), {
      sourceFile: "src/done.ts",
      implemented: ["REQ-done-peer"],
    });
    expect(siblings.map((sibling) => sibling.id)).toEqual(["REQ-closed"]);
  });

  test("lists every requirement of a narrow subject", () => {
    const index = siblingIndex(knowledge);
    const siblings = siblingRulesOf(index, {
      sourceFile: "src/routes/bulk.ts",
      implemented: ["REQ-new"],
    });
    expect(siblings.map((sibling) => sibling.id)).toEqual([
      "REQ-evidence",
      "REQ-firm",
    ]);
    expect(siblings[0]).toMatchObject({
      title: "REQ-evidence title",
      subjects: ["write.route"],
    });
    expect(
      siblingRulesOf(index, {
        sourceFile: "src/routes/bulk.ts",
        implemented: ["REQ-new", "REQ-evidence"],
      }).map((sibling) => sibling.id),
    ).toEqual(["REQ-firm"]);
    expect(
      siblingRulesOf(index, { sourceFile: "x.ts", implemented: ["REQ-un"] }),
    ).toEqual([]);
  });

  test("lists only the rules implemented nearby for a broad subject", () => {
    const broad = [
      ...knowledge,
      req("REQ-fourth", { subjects: ["write.route"] }),
      symbol("SYM-fourth", "src/routes/fourth.ts", "fourth", ["REQ-fourth"]),
    ];
    const index = siblingIndex(broad);
    expect(index.groupSize.get("write.route")).toBe(4);
    expect(
      siblingRulesOf(index, {
        sourceFile: "src/routes/bulk.ts",
        implemented: ["REQ-new"],
      }).map((sibling) => sibling.id),
    ).toEqual(["REQ-evidence", "REQ-fourth"]);
    expect(
      siblingRulesOf(index, {
        sourceFile: "top.ts",
        implemented: ["REQ-new"],
      }),
    ).toEqual([]);
  });
});

describe("siblingReviewState", () => {
  const review: SiblingReview = {
    version: 1,
    requirementId: "REQ-a",
    sourceFile: "src/x.ts",
    symbol: "run",
    verdict: "holds",
    testId: "TEST-a",
    note: "n",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: "sha256:c",
    recordedAt: "t",
  };
  const state = (
    given: SiblingReview | undefined,
    options: {
      statement?: string;
      codeHash?: string | undefined;
      covers?: boolean;
    } = {},
  ) =>
    siblingReviewState({
      review: given,
      statement: options.statement ?? STATEMENT,
      codeHash: "codeHash" in options ? options.codeHash : "sha256:c",
      covers: () => options.covers ?? true,
    });

  test("tells a missing, stale, uncovered and current verdict apart", () => {
    expect(state(undefined)).toBe("missing");
    expect(state(review, { statement: "Changed." })).toBe("statement-changed");
    expect(state(review, { codeHash: "sha256:other" })).toBe("code-changed");
    expect(state(review, { covers: false })).toBe("test-not-covering");
    expect(state(review)).toBe("reviewed");
    expect(state(review, { codeHash: undefined })).toBe("reviewed");
    // not_applicable needs no test.
    expect(
      state({ ...review, verdict: "not_applicable" }, { covers: false }),
    ).toBe("reviewed");
  });
});

describe("siblingCodeReader", () => {
  test("reads and extracts each file once", async () => {
    const reads: string[] = [];
    const declares: string[] = [];
    const hash = siblingCodeReader({
      readFile: (file) => {
        reads.push(file);
        return file === "gone.ts" ? undefined : "export const a = 1;\n";
      },
      declarationsOf: async (file) => {
        declares.push(file);
        return [];
      },
    });
    const first = await hash("a.ts", "a");
    expect(await hash("a.ts", "a")).toBe(first);
    expect(await hash("gone.ts", "a")).toBe(FIRM_EDIT_REMOVED_CODE_HASH);
    expect(reads).toEqual(["a.ts", "gone.ts"]);
    expect(declares).toEqual(["a.ts"]);
  });
});

describe("createSiblingRuleDiagnostics", () => {
  const base = [
    subjectFact("FACT-s", "write.route"),
    req("REQ-evidence", { subjects: ["write.route"] }),
    req("REQ-new", { subjects: ["write.route"] }),
    symbol("SYM-evidence", "src/one.ts", "one", ["REQ-evidence"]),
  ];
  const head = [
    ...base,
    symbol(
      "SYM-new",
      "src/bulk.ts",
      "bulk",
      ["REQ-new"],
      [
        { type: "covered_by", to: "TEST-a" },
        { type: "covered_by", to: "TEST-unrelated" },
      ],
    ),
    test_("TEST-a"),
  ];
  const reviewFile = (
    overrides: Partial<SiblingReview> = {},
  ): SiblingReview => ({
    version: 1,
    requirementId: "REQ-evidence",
    sourceFile: "src/bulk.ts",
    symbol: "bulk",
    verdict: "holds",
    testId: "TEST-a",
    note: "It records the caller.",
    statementHash: firmEditStatementHash(STATEMENT),
    codeHash: "sha256:code",
    recordedAt: "t",
    ...overrides,
  });
  const options = (
    stored: SiblingReview | undefined,
    extra: Record<string, unknown> = {},
  ) => ({
    knowledge: head,
    readBaseKnowledge: () => base,
    changedPaths: new Set<string>(),
    codeHash: async () => "sha256:code",
    readRequirementText: () => undefined,
    readReview: (file: string) =>
      stored !== undefined &&
      file === siblingReviewPath("REQ-evidence", "src/bulk.ts", "bulk")
        ? serializeSiblingReview(stored)
        : undefined,
    ...extra,
  });

  test("says nothing without a new link or without a sibling", async () => {
    expect(
      await createSiblingRuleDiagnostics({
        ...options(undefined),
        readBaseKnowledge: () => head,
      }),
    ).toEqual([]);
    expect(
      await createSiblingRuleDiagnostics({
        ...options(undefined),
        knowledge: head.filter((result) => result.entity.id !== "REQ-evidence"),
        readBaseKnowledge: () => [],
      }),
    ).toEqual([]);
  });

  test("blocks with the siblings, their statements and the exact call", async () => {
    const [finding, ...more] = await createSiblingRuleDiagnostics(
      options(undefined),
    );
    expect(more).toEqual([]);
    expect(finding).toMatchObject({
      id: "sibling_rule_unreviewed",
      blocking: true,
      severity: "error",
      entityId: "SYM-new",
      files: ["src/bulk.ts"],
    });
    expect(finding?.message).toContain(
      `REQ-evidence on write.route (no verdict recorded): ${STATEMENT.replace(/\.$/, "")}.`,
    );
    const input = {
      reviews: [
        {
          requirementId: "REQ-evidence",
          sourceFile: "src/bulk.ts",
          symbol: "bulk",
          verdict: "",
          note: "",
        },
      ],
    };
    expect(finding?.evidence).toMatchObject({
      reviewInput: input,
      nextActions: [
        { operation: "kb_review_firm_edit", input, required: true },
      ],
    });
    expect(finding?.suggestion).toContain(JSON.stringify(input));
    const [staged] = await createSiblingRuleDiagnostics(
      options(undefined, { hasUnstagedChanges: () => true }),
    );
    expect(staged?.suggestion).toContain('"staged":true');
  });

  test("quotes a long statement cut short", async () => {
    const long = `${"word ".repeat(100)}end`;
    const knowledge = head.map((result) =>
      result.entity.id === "REQ-evidence"
        ? req("REQ-evidence", { subjects: ["write.route"], body: long })
        : result,
    );
    const [finding] = await createSiblingRuleDiagnostics({
      ...options(undefined),
      knowledge,
    });
    expect(finding?.message).toContain("word…");
    expect(finding?.message).not.toContain("end");
  });

  test("passes a current verdict and blocks each kind of stale one", async () => {
    expect(await createSiblingRuleDiagnostics(options(reviewFile()))).toEqual(
      [],
    );
    for (const [stored, reason] of [
      [reviewFile({ statementHash: "sha256:old" }), "requirement changed"],
      [reviewFile({ codeHash: "sha256:old" }), "code changed"],
      [reviewFile({ testId: "TEST-unrelated" }), "no longer covers"],
      [reviewFile({ testId: "TEST-missing" }), "no longer covers"],
    ] as const) {
      const [finding] = await createSiblingRuleDiagnostics(options(stored));
      expect(finding?.message).toContain(reason);
    }
    expect(
      await createSiblingRuleDiagnostics(
        options(reviewFile({ verdict: "not_applicable" })),
      ),
    ).toEqual([]);
  });

  test("without code to compare, judges the requirement and the test only", async () => {
    const { codeHash: _code, ...withoutCode } = options(
      reviewFile({ codeHash: "sha256:old" }),
    );
    expect(await createSiblingRuleDiagnostics(withoutCode)).toEqual([]);
  });

  test("names two siblings and every requirement the symbol is linked to", async () => {
    const more = [
      ...head,
      req("REQ-second", { subjects: ["write.route"] }),
      symbol("SYM-second", "src/two.ts", "two", ["REQ-second"]),
    ];
    const [finding] = await createSiblingRuleDiagnostics({
      ...options(undefined),
      knowledge: more,
    });
    expect(finding?.message).toContain("2 other current requirements are");
    expect(finding?.message).toContain("links bulk in src/bulk.ts to REQ-new");
  });
});
