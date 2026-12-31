/**
 * The verdicts a firm-edit review accepts, named before it is written and
 * carried by each refusal, in one process. The consumer suite
 * firm-edit-verdicts.test.ts drives the same through the installed commands.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type FirmEditGateOptions,
  createFirmEditGateDiagnostics,
  firmEditReviewPlan,
  firmEditReviewVerdicts,
} from "../../src/public/impact/firm-edit-gate.js";
import { firmEditDiagnosticsWithVerdicts } from "../../src/public/impact/firm-edit-verdicts.js";
import { readWorkspaceRequirement } from "../../src/public/impact/requirement-statements.js";
import {
  REVIEW_FIRM_EDIT_DEPS,
  REVIEW_PLACEHOLDERS,
  type ReviewFirmEditDeps,
  type ReviewFirmEditInput,
  executeReviewFirmEdit,
  firmVerdictGuidance,
  sendInstead,
  unfilledFields,
} from "../../src/public/operations/firm-edit-review.js";
import { SIBLING_PLACEHOLDERS } from "../../src/public/operations/sibling-review.js";
import { reviewFirmEditSpec } from "../../src/public/operations/specs/firm-edit-review.js";
import type { OperationContext } from "../../src/public/operations/types.js";

const OLD = "REQ-inline";
const NEW = "REQ-name";
const MANY = "REQ-many";
const FILE = "src/serve.ts";
const OLD_STATEMENT =
  "A document file must be served inline to the browser; an image file must be served inline too.";
const NEW_STATEMENT = "A display name must be trimmed before it is shown.";
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n\nexport function serveImage(name: string): string {\n  return \`${disposition}; image=\${name}\`;\n}\n`;
const SHOW =
  "export function showName(name: string): string {\n  return name.trim();\n}\n";

let root: string;
let behaviour: string;

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function git(...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
  }).trim();
}

function commit(message: string): string {
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "--short", "HEAD");
}

const requirement = (id: string, statement: string) =>
  `---\nid: ${id}\ntitle: ${id}\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: "${statement}"\n---\n\n${statement}\n`;

const record = (title: string, file: string, id: string) =>
  `  - id: SYM-${title}\n    title: ${title}\n    sourceFile: ${file}\n    relationships:\n      - type: implements\n        target: ${id}\n`;

const deps: ReviewFirmEditDeps = {
  ...REVIEW_FIRM_EDIT_DEPS,
  changedGate: async () => {
    throw new Error("no gate here");
  },
};

async function run(input: unknown): Promise<string> {
  const result = await executeReviewFirmEdit(
    input as ReviewFirmEditInput,
    { workspaceRoot: root } as OperationContext,
    deps,
  );
  return (result.content[0] as { text: string }).text;
}

type Refusal = {
  message: string;
  retry?: { input: { reviews: Record<string, string>[] }; reason: string };
};

async function refusal(input: unknown): Promise<Refusal> {
  try {
    await run(input);
  } catch (error) {
    return error as Refusal;
  }
  throw new Error("expected a refusal");
}

const entry = (
  requirementId: string,
  symbol: string,
  verdict: string,
  rest: Record<string, unknown> = {},
  sourceFile = FILE,
) => ({ requirementId, sourceFile, symbol, verdict, note: "n", ...rest });

const preview = (...reviews: unknown[]) => ({ dryRun: true, reviews });

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-verdicts-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write(FILE, SERVE("inline"));
  commit("feat: serve files inline");
  write(FILE, SERVE("attachment"));
  behaviour = commit("fix: serve files as attachments");
  write(".kb/manifest.json", "{}\n");
  write(`.kb/requirements/${OLD}.md`, requirement(OLD, OLD_STATEMENT));
  write(
    ".kb/symbols.yaml",
    `symbols:\n${record("serveDocument", FILE, OLD)}${record("serveImage", FILE, OLD)}`,
  );
  commit("docs: record the inline rule");
  write(`.kb/requirements/${NEW}.md`, requirement(NEW, NEW_STATEMENT));
  write("src/name.ts", SHOW);
  write(
    ".kb/symbols.yaml",
    `symbols:\n${record("serveDocument", FILE, OLD)}${record("serveImage", FILE, OLD)}${record("showName", "src/name.ts", NEW)}`,
  );
  commit("feat: trim display names");
  const names = Array.from({ length: 10 }, (_, index) => `part${index}`);
  write(`.kb/requirements/${MANY}.md`, requirement(MANY, NEW_STATEMENT));
  write(
    "src/many.ts",
    names.map((name) => `export function ${name}(): void {}\n`).join(""),
  );
  write(
    ".kb/symbols.yaml",
    `symbols:\n${record("serveDocument", FILE, OLD)}${record("serveImage", FILE, OLD)}${record("showName", "src/name.ts", NEW)}${names.map((name) => record(name, "src/many.ts", MANY)).join("")}`,
  );
  commit("feat: name the parts");
  write(FILE, SERVE("inline"));
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

const guidance = (requirementId: string, symbol: string, file = FILE) =>
  firmVerdictGuidance(
    root,
    { requirementId, sourceFile: file, symbol },
    false,
    deps,
  );

const gateOptions = (): FirmEditGateOptions => ({
  symbolsByFile: new Map(),
  removedSymbols: [
    { sourceFile: FILE, symbol: "serveDocument", requirementIds: [OLD] },
    { sourceFile: FILE, symbol: "serveImage", requirementIds: [OLD] },
    { sourceFile: "src/name.ts", symbol: "showName", requirementIds: [NEW] },
  ],
  readContent: () => undefined,
  readRequirement: (id) => readWorkspaceRequirement(root, id),
  requirementChanged: () => false,
  readReceipt: () => undefined,
});

describe("the verdicts accepted before anything is recorded", () => {
  test("follow the code's history", async () => {
    const old = await guidance(OLD, "serveDocument");
    expect(old?.allowedVerdicts).toEqual([
      "assumption",
      "contradicted",
      "changes",
    ]);
    expect(old?.why).toContain(behaviour);
    const fresh = await guidance(NEW, "showName", "src/name.ts");
    expect(fresh?.allowedVerdicts).toEqual([
      "keeps",
      "changes",
      "contradicted",
    ]);
    expect(await guidance("REQ-absent", "showName")).toBeUndefined();
  });

  test("keep the assumption where the edit raises no question", async () => {
    write(FILE, SERVE("attachment"));
    const unchanged = await guidance(OLD, "serveDocument");
    write(FILE, SERVE("inline"));
    expect(unchanged?.allowedVerdicts).toEqual([
      "keeps",
      "changes",
      "contradicted",
      "assumption",
    ]);
    expect(unchanged?.why).toContain("keeps is accepted");
  });

  test("are named on the gate's finding, its input, its plan and its rows", async () => {
    const found = await firmEditDiagnosticsWithVerdicts(
      root,
      gateOptions(),
      deps,
    );
    const rows = firmEditReviewVerdicts(found) as Record<string, unknown>[];
    expect(rows.map((row) => row.symbol).sort()).toEqual([
      "serveDocument",
      "serveImage",
      "showName",
    ]);
    const plan = firmEditReviewPlan(found);
    expect(plan?.reviews.map((review) => review.verdict)).toEqual([
      "assumption",
      "assumption",
      "keeps",
    ]);
    const text = found.map((each) => each.suggestion).join("\n");
    expect(text).toContain("Kibi will not take keeps");
    expect(text).toContain("Verdicts Kibi accepts now for showName");
    expect(firmEditReviewVerdicts([{ id: "other" }])).toBeUndefined();
    expect(
      firmEditReviewVerdicts([{ id: "firm_edit_unreviewed", evidence: {} }]),
    ).toBeUndefined();
  });

  test("are left out where the code cannot be judged", async () => {
    const broken = {
      ...deps,
      readHead: () => {
        throw new Error("unreadable");
      },
    };
    const found = await firmEditDiagnosticsWithVerdicts(
      root,
      gateOptions(),
      broken,
    );
    expect(found).toEqual(createFirmEditGateDiagnostics(gateOptions()));
    expect(firmEditReviewVerdicts(found)).toBeUndefined();
  });

  test("are left out of the input and the plan where neither keeps nor assumption is taken", () => {
    const found = createFirmEditGateDiagnostics({
      ...gateOptions(),
      verdictFor: (_id, _file, symbol) =>
        symbol === "showName"
          ? { allowedVerdicts: ["contradicted", "changes"], why: "w" }
          : undefined,
    });
    const plan = firmEditReviewPlan(found);
    expect(plan?.reviews.map((review) => review.symbol)).toEqual([
      "serveDocument",
      "serveImage",
    ]);
    // NEW's only symbol is left out, so its finding offers no input at all.
    const [finding] = found.filter((each) => each.entityId === NEW);
    expect(finding?.evidence).not.toHaveProperty("reviewInput");
    expect(finding?.suggestion).toStartWith(
      "There is no input to send back: for showName in src/name.ts the verdicts below offer neither keeps nor an assumption, and say why. Verdicts Kibi accepts now for showName in src/name.ts: contradicted, changes. w",
    );
  });

  test("leave a blank symbol out of an input that still has others", () => {
    const found = createFirmEditGateDiagnostics({
      ...gateOptions(),
      verdictFor: (_id, _file, symbol) =>
        symbol === "serveImage"
          ? { allowedVerdicts: [], why: "unreadable." }
          : undefined,
    });
    const [finding] = found.filter((each) => each.entityId === OLD);
    const input = finding?.evidence as {
      reviewInput: { reviews: { symbol: string }[] };
    };
    expect(input.reviewInput.reviews.map((review) => review.symbol)).toEqual([
      "serveDocument",
    ]);
    expect(finding?.suggestion).toContain(
      ` The input leaves out serveImage in ${FILE}: the verdicts below offer neither keeps nor an assumption there, and say why.`,
    );
    // A finding that blanks nothing says nothing of leaving out.
    const [other] = found.filter((each) => each.entityId === NEW);
    expect(other?.suggestion).not.toContain("leaves out");
    expect(
      firmEditReviewPlan([
        {
          id: "firm_edit_unreviewed",
          evidence: {
            reviewInput: {
              reviews: [
                {
                  requirementId: OLD,
                  sourceFile: FILE,
                  symbol: "serveImage",
                  verdict: "",
                },
              ],
            },
          },
        },
      ]),
    ).toBeUndefined();
  });
});

describe("a refusal carries the review to send", () => {
  test("for a changes review on the wrong side", async () => {
    const refused = await refusal(
      preview(
        entry(OLD, "serveDocument", "changes", {
          side: "keep_code",
          conflictQuestion: "Which?",
        }),
      ),
    );
    // The side the caller sent stays, on the verdict that takes it.
    expect(refused.retry?.input.reviews[0]).toMatchObject({
      verdict: "assumption",
      side: "keep_code",
      conflictQuestion: "Which?",
    });
    expect(refused.message).toContain("side keep_code says you kept the code");
    expect(refused.message).toContain(
      `${OLD} [statement version ${firmEditStatementVersion(OLD_STATEMENT)}]: ${OLD_STATEMENT}`,
    );
    await run(refused.retry?.input);
    rmSync(path.join(root, ".kb/assumptions"), {
      recursive: true,
      force: true,
    });
  });

  test("for an assumption without its side", async () => {
    const refused = await refusal(
      preview(entry(OLD, "serveDocument", "assumption")),
    );
    const review = refused.retry?.input.reviews[0];
    expect(review?.side).toStartWith("<keep_code");
    expect(review?.conflictQuestion).toStartWith("<");
  });

  test("for a holds with nothing to confirm", async () => {
    const version = firmEditStatementVersion(OLD_STATEMENT);
    write(FILE, SERVE("attachment"));
    const refused = await refusal(
      preview(
        entry(OLD, "serveDocument", "holds"),
        entry(OLD, "serveImage", "keeps", { statementVersion: version }),
      ),
    );
    write(FILE, SERVE("inline"));
    expect(refused.message).toContain('"verdict":"holds"');
    expect(refused.message).toContain("conflictQuestion");
    expect(refused.retry?.input.reviews[0]).toMatchObject({
      verdict: "<keeps | changes | contradicted>",
      statementVersion: version,
    });
  });

  test("for a keeps and a holds while the code is recorded as contradicting", async () => {
    await run({
      reviews: [
        entry(OLD, "serveDocument", "contradicted", {
          statementVersion: firmEditStatementVersion(OLD_STATEMENT),
        }),
      ],
    });
    const open = await guidance(OLD, "serveDocument");
    expect(open?.allowedVerdicts).toEqual([
      "assumption",
      "contradicted",
      "changes",
      "holds",
    ]);
    expect(open?.why).toContain("requestQuote");

    const kept = await refusal(preview(entry(OLD, "serveDocument", "keeps")));
    expect(kept.retry?.input.reviews[0]?.verdict).toBe("assumption");

    const asked = await refusal(
      preview(
        entry(OLD, "serveDocument", "holds", { requestQuote: "Yes, inline." }),
      ),
    );
    expect(asked.retry?.input.reviews[0]?.conflictQuestion).toStartWith("<");
    expect(asked.retry?.input.reviews[0]?.requestQuote).toBe("Yes, inline.");

    const question = `Should ${behaviour} stand?`;
    for (const requestQuote of [undefined, "Should"]) {
      const unquoted = await refusal(
        preview(
          entry(OLD, "serveDocument", "holds", {
            conflictQuestion: question,
            requestQuote,
          }),
        ),
      );
      expect(unquoted.retry?.input.reviews[0]?.conflictQuestion).toBe(question);
      expect(unquoted.retry?.input.reviews[0]?.requestQuote).toStartWith("<");
    }
  });

  test("quoting each clause a note attests to, and offering holds on an assumption", async () => {
    rmSync(path.join(root, ".kb/code-contradictions"), {
      recursive: true,
      force: true,
    });
    write(FILE, SERVE("attachment"));
    const refused = await refusal(preview(entry(OLD, "serveImage", "keeps")));
    write(FILE, SERVE("inline"));
    expect(refused.message).toContain('(2) "an image file must be served');
    await run({
      reviews: [
        entry(OLD, "serveImage", "assumption", {
          side: "keep_code",
          conflictQuestion: `Should ${behaviour} stand?`,
        }),
      ],
    });
    expect((await guidance(OLD, "serveImage"))?.allowedVerdicts).toContain(
      "holds",
    );
    rmSync(path.join(root, ".kb/assumptions"), { recursive: true });
  });

  test("leaves a review alone where no verdict would be recorded", async () => {
    // Nothing sets the rule against NEW's code, which a record elsewhere
    // puts in doubt, so neither keeps nor an assumption would be taken.
    write(
      `.kb/code-contradictions/${NEW}/other.json`,
      `${JSON.stringify({
        version: 1,
        requirementId: NEW,
        sourceFile: "src/other.ts",
        symbol: "other",
        note: "says otherwise",
        statementHash: (
          await import("@getkibi/agent-core/firm-edit-review")
        ).firmEditStatementHash(NEW_STATEMENT),
        codeHash: "sha256:0",
        startLine: 1,
        endLine: 1,
        recordedAt: "2026-01-01T00:00:00.000Z",
      })}\n`,
    );
    const open = await guidance(NEW, "showName", "src/name.ts");
    expect(open?.allowedVerdicts).toEqual(["contradicted", "changes"]);
    const kept = await refusal(
      preview(entry(NEW, "showName", "keeps", {}, "src/name.ts")),
    );
    expect(kept.retry).toBeUndefined();
    expect(kept.message).toContain("send no review for it until");
    expect(kept.message).not.toContain('verdict "assumption"');
    const assumed = await refusal(
      preview(
        entry(
          NEW,
          "showName",
          "assumption",
          { side: "keep_code", conflictQuestion: "Which?" },
          "src/name.ts",
        ),
      ),
    );
    expect(assumed.retry).toBeUndefined();
    const sideKept = await refusal(
      preview(
        entry(NEW, "showName", "changes", { side: "keep_code" }, "src/name.ts"),
        entry(OLD, "serveImage", "changes"),
      ),
    );
    expect(sideKept.message).toContain(
      "Kibi has no review to send in place of review 1, so none is offered for it; the reason is above.",
    );
    expect(sideKept.retry?.input.reviews.map((each) => each.symbol)).toEqual([
      "serveImage",
    ]);
    await run(sideKept.retry?.input);
    rmSync(path.join(root, ".kb/code-contradictions", NEW), {
      recursive: true,
    });
  });
});

describe("a placeholder Kibi offered is not a value", () => {
  const offered = [
    ...Object.values(REVIEW_PLACEHOLDERS),
    ...Object.values(SIBLING_PLACEHOLDERS),
    "keep_code if you left the behaviour as it was, make_change if you made the requested change",
    "the question the person has to answer, naming the commit the refusal shows",
    "the exact question you asked the person, naming the commit the refusal shows",
    "what in the code contradicts it",
    "why it holds, in your words",
    "one of showName, serveImage",
    "keeps | changes | contradicted",
    "a file inside the workspace",
    "a file of UTF-8 text",
    "a declaration of the file that implements a requirement",
    "the REQ id of a sibling rule of showName",
    "the REQ id of another sibling rule: one review per requirement and symbol",
    "why the rule does not apply, in at least 8 words",
    "keeps, changes or contradicted",
    "why the edit keeps or changes the rule, or what in the code contradicts it",
    "for keeps or contradicted: the version shown beside REQ-name's statement",
    "the one symbol you mean",
  ].map((what) => `<${what}>`);

  test("alone or inside other text, in any field", () => {
    for (const value of offered) {
      expect(unfilledFields({ requestQuote: value })).toEqual([
        `requestQuote still holds Kibi's placeholder ${value}: fill requestQuote with the value it asks for.`,
      ]);
      expect(unfilledFields({ note: `Because ${value}.` })).toHaveLength(1);
      expect(unfilledFields({ rollback: ["git revert", value] })).toHaveLength(
        1,
      );
    }
  });

  test("a field's own name only as the whole value", () => {
    expect(unfilledFields({ testId: " <testId> " })).toHaveLength(1);
    expect(unfilledFields({ note: "Array<note> is the type." })).toEqual([]);
    expect(
      unfilledFields({ note: "Returns <string>.", rollback: [], n: 1 }),
    ).toEqual([]);
  });

  test("each unfilled field is named and the call records nothing", async () => {
    const refused = await refusal(
      preview(
        entry(OLD, "serveDocument", "holds", {
          requestQuote: offered[3],
          conflictQuestion: "<the question the person has to answer>",
        }),
        {
          requirementId: OLD,
          sourceFile: FILE,
          symbol: "serveImage",
          verdict: "keeps",
          note: "<why it holds, in your words>",
        },
      ),
    );
    expect(refused.message).toContain(
      `Review 1: The review of serveDocument for ${OLD} is not filled in. requestQuote still holds`,
    );
    expect(refused.message).toContain("conflictQuestion still holds");
    expect(refused.message).toContain(
      "Never invent a value only the person can give. Nothing was recorded.",
    );
    expect(refused.message).toContain("Review 2:");
    expect(refused.retry?.input.reviews).toHaveLength(2);
  });

  test("in a sibling-rule verdict too", async () => {
    const refused = await refusal(
      preview({
        requirementId: OLD,
        sourceFile: FILE,
        symbol: "serveImage",
        verdict: "sibling_holds",
        note: `<${SIBLING_PLACEHOLDERS.note}>`,
        testId: `<${SIBLING_PLACEHOLDERS.testId}>`,
      }),
    );
    expect(refused.message).toContain("note still holds Kibi's placeholder");
    expect(refused.message).toContain("testId still holds Kibi's placeholder");
  });
});

/** The reviews a refusal lists one by one, as the calls it gives. */
const listedCalls = (message: string) =>
  [...message.matchAll(/send instead: kb_review_firm_edit (\{.*\})/g)].map(
    (match) => JSON.parse(match[1] as string),
  );

describe("a batch too large for one retry", () => {
  const note = "the header keeps its filename and its disposition. ".repeat(6);
  const many = () =>
    Array.from({ length: 10 }, (_, index) =>
      entry(
        MANY,
        `part${index}`,
        "keeps",
        { note: `${index} ${note}` },
        "src/many.ts",
      ),
    );

  test("lists each refused review by itself", async () => {
    const refused = await refusal({ dryRun: true, reviews: many() });
    expect(refused.retry).toBeUndefined();
    expect(refused.message).toContain(
      "One retry of this call would be over 2000 characters, so each review to send instead is listed by itself; send them with the reviews not refused.",
    );
    const calls = listedCalls(refused.message);
    expect(calls).toHaveLength(10);
    expect(refused.message).toContain("Review 10, send instead:");
    for (const call of calls) {
      expect(call.dryRun).toBe(true);
      await run(call);
    }
  }, 120_000);

  test("names what a review listed by itself leaves out, and its file from the root", async () => {
    const reviews = many().map((each, index) =>
      index === 0
        ? {
            ...each,
            sourceFile: path.join(root, each.sourceFile),
            verdict: "assumption",
            side: "keep_code",
            conflictQuestion: "Which of them?",
          }
        : each,
    );
    const refused = await refusal({ dryRun: true, reviews });
    const [first] = listedCalls(refused.message);
    expect(first.reviews[0]).toMatchObject({
      sourceFile: "src/many.ts",
      verdict: "keeps",
    });
    expect(refused.message).toContain(
      "Review 1: Kibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].",
    );
    expect(refused.message).toContain('"Which of them?"');
    // A review that only gains its version leaves nothing out.
    expect(refused.message).not.toContain("Review 2: Kibi does not take");
  }, 60_000);

  test("lists each review the schema refused over its verdict", () => {
    const reviews = many().map((each, index) =>
      index < 2 ? { ...each, verdict: "keep" } : each,
    );
    const explain = reviewFirmEditSpec.inputRecovery.explain;
    const error = (index: number) => ({
      instancePath: `/reviews/${index}/verdict`,
      schemaPath: "#/properties/reviews/items/properties/verdict/enum",
      keyword: "enum",
      params: { allowedValues: ["keeps", "changes"] },
    });
    const { lines } = explain({ reviews, staged: true }, [
      error(1),
      error(0),
      error(0),
    ]);
    expect(listedCalls(lines.join("\n"))).toEqual(
      [0, 1].map((index) => ({
        staged: true,
        reviews: [{ ...reviews[index], verdict: "<one of keeps, changes>" }],
      })),
    );
    expect(lines[0]).toStartWith("Review 1, send instead:");
    // A call small enough for one retry lists nothing by itself.
    expect(explain({ reviews: reviews.slice(0, 1) }, [error(0)]).lines).toEqual(
      [],
    );
  });

  test("says which field of a refused review is a placeholder", () => {
    const { lines } = reviewFirmEditSpec.inputRecovery.explain(
      { reviews: [{ side: "<keep_code or make_change>" }] },
      [
        {
          instancePath: "/reviews/0/side",
          schemaPath: "#/properties/reviews/items/properties/side/enum",
          keyword: "enum",
          params: { allowedValues: ["keep_code", "make_change"] },
        },
      ],
    );
    expect(lines).toEqual([
      "reviews[0].side still holds Kibi's placeholder <keep_code or make_change>: fill side with the value it asks for.",
    ]);
  });

  test("a call of its own carries only the flags the call had", () => {
    expect(sendInstead({ a: 1 }, { dryRun: false })).toBe(
      'kb_review_firm_edit {"reviews":[{"a":1}]}',
    );
    expect(sendInstead({}, { dryRun: true, staged: true })).toBe(
      'kb_review_firm_edit {"dryRun":true,"staged":true,"reviews":[{}]}',
    );
  });
});

describe("one call that records a contradiction and keeps", () => {
  test("is refused with the contradiction alone to send", async () => {
    const version = firmEditStatementVersion(NEW_STATEMENT);
    const refused = await refusal({
      dryRun: true,
      reviews: [
        entry(
          NEW,
          "showName",
          "keeps",
          { statementVersion: version },
          "src/name.ts",
        ),
        entry(
          NEW,
          "showName",
          "contradicted",
          { statementVersion: version },
          "src/name.ts",
        ),
      ],
    });
    expect(refused.message).toContain(
      `One call records both "contradicted" and "keeps" for ${NEW}.`,
    );
    expect(refused.retry?.input.reviews.map((each) => each.verdict)).toEqual([
      "contradicted",
    ]);
    await run(refused.retry?.input);
  });
});
