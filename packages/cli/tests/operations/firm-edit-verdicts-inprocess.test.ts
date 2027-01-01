/**
 * The verdicts a firm-edit review accepts, named before it is written and
 * carried by each refusal, in one process. The consumer suite
 * firm-edit-verdicts.test.ts drives the same through the installed commands.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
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
  acceptedVerdicts,
  executeReviewFirmEdit,
  firmVerdictGuidance,
  inDoubtMessage,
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

  test("name each symbol left out, apart", () => {
    const names = ["serveDocument", "serveImage", "serveText"];
    const suggestion = (sendable: readonly string[]) =>
      createFirmEditGateDiagnostics({
        ...gateOptions(),
        removedSymbols: names.map((symbol) => ({
          sourceFile: FILE,
          symbol,
          requirementIds: [OLD],
        })),
        verdictFor: (_id, _file, symbol) =>
          sendable.includes(symbol)
            ? undefined
            : { allowedVerdicts: [], why: "unreadable." },
      })[0]?.suggestion as string;
    expect(suggestion(["serveDocument"])).toContain(
      `The input leaves out serveImage in ${FILE}, serveText in ${FILE}:`,
    );
    expect(suggestion([])).toStartWith(
      `There is no input to send back: for serveDocument in ${FILE}, serveImage in ${FILE}, serveText in ${FILE} the verdicts`,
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
    // The keeps beside it asks for no verdict; the holds does.
    expect(refused.retry?.reason).toContain(
      "A holds with nothing to confirm asks here for the verdict",
    );
    expect(refused.retry?.input.reviews[0]).toMatchObject({
      // Not contradicted: the call keeps the requirement beside it.
      verdict: "<keeps | changes | assumption>",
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
    expect(kept.message).toContain('verdict "assumption"');
    expect(open?.why).toContain("can say which holds. holds needs");
    expect(open?.why).not.toContain("until the contradicted code");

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
        entry(OLD, "serveDocument", "changes", {
          requestQuote: offered[3],
          conflictQuestion: "<the question the person has to answer>",
        }),
        {
          requirementId: OLD,
          sourceFile: FILE,
          symbol: "serveImage",
          verdict: "contradicted",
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
    // Only the caller can fill them, so each is offered again as it was sent.
    expect(refused.retry?.input.reviews).toEqual([
      entry(OLD, "serveDocument", "changes", {
        requestQuote: offered[3] as string,
        conflictQuestion: "<the question the person has to answer>",
      }),
      {
        requirementId: OLD,
        sourceFile: FILE,
        symbol: "serveImage",
        verdict: "contradicted",
        note: "<why it holds, in your words>",
      },
    ]);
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
    expect(refused.message).not.toMatch(/Stryker|\nundefined|: undefined/u);
    expect(refused.message.split("Review 2, send instead:")[1]).not.toMatch(
      /^Review 2: /mu,
    );
    // A review that only gains its version leaves nothing out.
    expect(refused.message).not.toContain("Review 2: Kibi does not take");
  }, 60_000);

  test("lists each review the schema refused over its verdict", () => {
    const reviews = many().map((each, index) =>
      index < 2 ? { ...each, verdict: "keep" } : each,
    );
    const explain = reviewFirmEditSpec.inputRecovery?.explain;
    if (explain === undefined) throw new Error("the spec explains refusals");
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
    const explain = reviewFirmEditSpec.inputRecovery?.explain;
    if (explain === undefined) throw new Error("the spec explains refusals");
    const { lines } = explain(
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
      `One call cannot record both "contradicted" and "keeps" for ${NEW}:`,
    );
    expect(refused.retry?.input.reviews.map((each) => each.verdict)).toEqual([
      "contradicted",
    ]);
    await run(refused.retry?.input);
  });
});

/** The verdicts a call's refused reviews are told to choose from. */
describe("a retry asks only for verdicts Kibi takes", () => {
  const holds = (requirementId: string, symbol: string, file = FILE) =>
    preview(
      entry(requirementId, symbol, "holds", { requestQuote: "yes" }, file),
    );

  test("for a holds with nothing to confirm where keeps is refused", async () => {
    const refused = await refusal(holds(OLD, "serveDocument"));
    expect(refused.retry?.input.reviews[0]?.verdict).toBe(
      "<assumption | contradicted | changes>",
    );
    expect(refused.message).not.toContain('send verdict "keeps"');
    expect(refused.retry?.reason).toContain(
      "A holds with nothing to confirm asks here for the verdict;",
    );
    // The offered choice is not a verdict until the caller makes it.
    expect(
      unfilledFields({ verdict: refused.retry?.input.reviews[0]?.verdict }),
    ).toHaveLength(1);
  });

  test("and keeps where it is taken", async () => {
    const refused = await refusal(holds(NEW, "showName", "src/name.ts"));
    expect(refused.retry?.input.reviews[0]?.verdict).toBe(
      "<keeps | changes | contradicted>",
    );
    expect(refused.message).toContain('send verdict "keeps"');
  });

  test("and says nothing of holds where none was sent", async () => {
    const refused = await refusal(
      preview(entry(OLD, "serveDocument", "keeps")),
    );
    expect(refused.retry?.reason).not.toContain("holds with nothing");
  });

  const accepted = (review: Record<string, unknown>) =>
    acceptedVerdicts(
      root,
      { requirementId: OLD, sourceFile: FILE, ...review },
      false,
      [],
      deps,
    ).then((offered) => offered?.verdicts);

  test("read for a verdict that is none of Kibi's", async () => {
    expect(
      await accepted({ symbol: "serveDocument", verdict: "keep" }),
    ).toEqual(["assumption", "contradicted", "changes"]);
    expect(
      await accepted({
        symbol: "serveDocument",
        sourceFile: path.join(root, FILE),
      }),
    ).toEqual(["assumption", "contradicted", "changes"]);
  });

  test("none where the symbol does not implement the requirement", async () => {
    for (const review of [
      { symbol: "showName", verdict: "keep" },
      { symbol: "serveDocumnet" },
      { symbol: "serveDocument", sourceFile: "../out.ts" },
      { symbol: "serveDocument", sourceFile: "src/absent.ts" },
      { symbol: "serveDocument", requirementId: "REQ-absent" },
    ]) {
      const offered = await acceptedVerdicts(
        root,
        { requirementId: OLD, sourceFile: FILE, ...review },
        false,
        [],
        deps,
      );
      // The refusal is of what is wrong, not of a verdict.
      expect(offered?.verdicts).toEqual([]);
      expect(offered?.refusal).toMatch(
        /does not implement|implements no|outside|cannot be read|not a requirement|is not/iu,
      );
    }
  });

  test("and not read where the review names a verdict or too little", async () => {
    expect(
      await accepted({ symbol: "serveDocument", verdict: "holds" }),
    ).toBeUndefined();
    expect(await accepted({})).toBeUndefined();
    expect(
      await accepted({ symbol: "serveDocument", sourceFile: 1 }),
    ).toBeUndefined();
    expect(
      await accepted({ symbol: "serveDocument", requirementId: 1 }),
    ).toBeUndefined();
    // Not an id, though it reads as one where a path is made of it.
    expect(
      await accepted({ symbol: "serveDocument", requirementId: [OLD] }),
    ).toBeUndefined();
    expect(await accepted({ symbol: "<the symbol>" })).toBeUndefined();
  });

  test("and passes on a failure that is no refusal", async () => {
    await expect(
      acceptedVerdicts(
        root,
        { requirementId: OLD, sourceFile: FILE, symbol: "serveDocument" },
        true,
        [],
        {
          ...deps,
          readStaged: () => {
            throw new Error("no index");
          },
        },
      ),
    ).rejects.toThrow("no index");
  });

  const verdictError = (index: number) => ({
    instancePath: `/reviews/${index}/verdict`,
    schemaPath: "#/properties/reviews/items/properties/verdict/enum",
    keyword: "enum",
    params: { allowedValues: ["keeps", "changes"] },
  });
  const informed = (reviews: unknown[]) =>
    (
      reviewFirmEditSpec.inputRecovery.informed as NonNullable<
        typeof reviewFirmEditSpec.inputRecovery.informed
      >
    )({ reviews }, root);

  test("in the schema refusal's retry and lines", async () => {
    const reviews = [
      entry(OLD, "serveDocument", "keep"),
      { ...entry(NEW, "showName", "keeps", {}, "src/name.ts") },
      entry(NEW, "showName", "", {}, "src/name.ts"),
    ];
    const recovery = await informed(reviews);
    const retry = {
      reviews: [
        { ...reviews[0], verdict: "<one of keeps, changes>" },
        reviews[1],
        { ...reviews[2], verdict: "<verdict>" },
      ],
    };
    expect(recovery.refineRetry?.(retry)).toEqual({
      reviews: [
        {
          ...reviews[0],
          verdict: "<one of assumption, contradicted, changes>",
        },
        reviews[1],
        // Not contradicted: the call keeps the requirement beside it.
        { ...reviews[2], verdict: "<one of keeps, changes>" },
      ],
    });
    expect(recovery.noRetry).toBeUndefined();
    expect(recovery.explain?.({ reviews }, [verdictError(0)]).lines).toEqual([
      "reviews[0].verdict: Kibi takes assumption, contradicted, changes for this review.",
    ]);
  });

  test("and leaves out a review for which none is taken", async () => {
    write(FILE, "\0");
    const unreadable = entry(OLD, "serveDocument", "keep");
    const note = "n".repeat(1900);
    const good = entry(NEW, "showName", "keep", { note }, "src/name.ts");
    const later = entry(NEW, "showName", "keep", { note: "m" }, "src/name.ts");
    const reviews = [unreadable, good, unreadable, later];
    const recovery = await informed(reviews);
    const alone = await informed([unreadable]);
    write(FILE, SERVE("inline"));
    const retry = recovery.refineRetry?.({
      reviews: reviews.map((each) => ({
        ...each,
        verdict: "<one of keeps>",
      })),
    }) as { reviews: { note: string }[] };
    expect(retry.reviews.map((each) => each.note)).toEqual([note, "m"]);
    expect(recovery.noRetry).toBeUndefined();
    expect(alone.noRetry).toBe(true);
    const { lines } = recovery.explain?.(
      { reviews },
      reviews.map((_, index) => verdictError(index)),
    ) as { lines: string[] };
    expect(lines[0]).toStartWith(
      `reviews[0]: there is nothing to send now, so the retry leaves it out. ${FILE} is binary or not UTF-8 text`,
    );
    const calls = listedCalls(lines.join("\n"));
    expect(calls.map((call) => call.reviews[0].note)).toEqual([note, "m"]);
    expect(lines.filter((line) => line.includes("send instead"))).toEqual([
      expect.stringMatching(/^Review 2, /u),
      expect.stringMatching(/^Review 4, /u),
    ]);
  });
});

describe("a keeps beside a contradiction that is refused itself", () => {
  test("is left out with the reason", async () => {
    const version = firmEditStatementVersion(NEW_STATEMENT);
    const names = ["part0", "part1"];
    const refused = await refusal({
      dryRun: true,
      reviews: [
        entry(
          MANY,
          names[0] as string,
          "contradicted",
          { note: " ", statementVersion: version },
          "src/many.ts",
        ),
        entry(
          MANY,
          names[1] as string,
          "keeps",
          { statementVersion: version },
          "src/many.ts",
        ),
      ],
    });
    expect(refused.message).toContain(
      `Review 2: One call cannot record both "contradicted" and "keeps" for ${MANY}: a requirement the code contradicts is in doubt, and keeps is refused until the person says which holds. Record the contradiction alone and ask them; send the keeps of part1 by itself once that is settled.`,
    );
    expect(refused.retry?.input.reviews.map((each) => each.symbol)).toEqual([
      "part0",
    ]);
  });
});

describe("the words and shape of a refusal", () => {
  const version = firmEditStatementVersion(NEW_STATEMENT);
  const part = (
    name: string,
    verdict: string,
    rest: Record<string, unknown> = {},
  ) =>
    entry(
      MANY,
      name,
      verdict,
      { statementVersion: version, ...rest },
      "src/many.ts",
    );

  test("is a validation failure that names each unfilled field apart", async () => {
    const refused = (await refusal(
      preview(
        part("part0", "assumption", {
          side: "<keep_code or make_change>",
          conflictQuestion: "<the question the person has to answer>",
        }),
      ),
    )) as Refusal & { code?: string; issues?: unknown[] };
    expect(refused.code).toBe("VALIDATION_FAILED");
    expect(refused.issues).toHaveLength(1);
    expect(refused.message).toContain(
      "with the value it asks for. conflictQuestion still holds",
    );
  });

  test("numbers every review that has none to send, and only those", async () => {
    const refused = await refusal(
      preview(
        part("part0", "contradicted", { note: " " }),
        part("part1", "keeps"),
      ),
    );
    expect(refused.message).not.toContain("Kibi has no review to send");
    const both = await refusal(
      preview(
        entry(OLD, "absentOne", "keeps", {}, "src/absent.ts"),
        entry(OLD, "absentTwo", "keeps", {}, "src/absent.ts"),
        part("part2", "keeps", { statementVersion: undefined }),
      ),
    );
    expect(both.message).toContain(
      "Kibi has no review to send in place of review 1, 2, so none is offered for them; the reason is above.",
    );
  });

  test("offers an assumption unless told Kibi records none", () => {
    expect(inDoubtMessage(root, MANY, [])).not.toContain(
      "Nothing sets it against the code",
    );
    expect(inDoubtMessage(root, MANY, [])).toContain('verdict "assumption"');
  });

  test("quotes the statement of a side it cannot take on one line", async () => {
    const file = `.kb/requirements/${NEW}.md`;
    write(file, requirement(NEW, "  A display name   must be shown.  "));
    try {
      const refused = await refusal(
        preview(
          entry(
            NEW,
            "showName",
            "changes",
            { side: "keep_code" },
            "src/name.ts",
          ),
        ),
      );
      expect(refused.message).toContain("]: A display name must be shown.");
      expect(refused.message).not.toContain("shown. .");
      expect(refused.message).not.toContain("name   must");
    } finally {
      write(file, requirement(NEW, NEW_STATEMENT));
    }
  });
});

describe("code contradicted before it is committed", () => {
  test("is told to carry on, and offered no assumption yet", async () => {
    const manifest = readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8");
    write("src/fresh.ts", "export function freshName(): void {}\n");
    write(
      ".kb/symbols.yaml",
      `${manifest}${record("freshName", "src/fresh.ts", NEW)}`,
    );
    try {
      const recorded = await run({
        reviews: [
          entry(
            NEW,
            "freshName",
            "contradicted",
            { statementVersion: firmEditStatementVersion(NEW_STATEMENT) },
            "src/fresh.ts",
          ),
        ],
      });
      expect(recorded).toContain("is in no commit yet: commit it before");
      const kept = await refusal(
        preview(entry(NEW, "freshName", "keeps", {}, "src/fresh.ts")),
      );
      expect(kept.message).toContain("is in doubt");
      expect(kept.message).not.toContain("Nothing sets it against the code");
      expect(kept.retry).toBeUndefined();
      expect(kept.message).toContain("commit it first, then record verdict");
      expect(kept.message).toContain("There is nothing to send until then");
      const assumed = await refusal(
        preview(
          entry(
            NEW,
            "freshName",
            "assumption",
            { side: "keep_code", conflictQuestion: "Which?" },
            "src/fresh.ts",
          ),
        ),
      );
      expect(assumed.retry).toBeUndefined();
      expect(assumed.message).toContain(
        "Commit it, then record the assumption: there is nothing to send until then.",
      );
      expect((await guidance(NEW, "freshName", "src/fresh.ts"))?.why).toContain(
        "assumption is refused until the contradicted code is committed",
      );
    } finally {
      write(".kb/symbols.yaml", manifest);
      rmSync(path.join(root, "src/fresh.ts"));
      rmSync(path.join(root, ".kb/code-contradictions", NEW), {
        recursive: true,
        force: true,
      });
    }
  });
});

/**
 * Whatever Kibi offers as a verdict, a caller can send: each refusal's retry
 * is filled with every offered verdict and sent as it then stands.
 */
describe("every offered verdict is one Kibi takes", () => {
  const version = firmEditStatementVersion(NEW_STATEMENT);
  const contradicted = () =>
    run({
      reviews: [
        entry(OLD, "serveDocument", "contradicted", {
          statementVersion: firmEditStatementVersion(OLD_STATEMENT),
        }),
      ],
    });
  const name = (symbol: string, verdict: string, rest = {}) =>
    entry(NEW, symbol, verdict, rest, "src/name.ts");
  const part = (symbol: string, verdict: string, rest = {}) =>
    entry(MANY, symbol, verdict, rest, "src/many.ts");

  /** The refused calls, each with the state it is refused in. */
  const fixtures: readonly Readonly<{
    title: string;
    setup?: () => Promise<unknown>;
    reviews: () => unknown[];
  }>[] = [
    {
      title: "holds with nothing to confirm on older code",
      reviews: () => [
        entry(OLD, "serveDocument", "holds", { requestQuote: "Yes." }),
      ],
    },
    {
      title: "holds with nothing to confirm where keeps is taken",
      reviews: () => [name("showName", "holds", { requestQuote: "Yes." })],
    },
    {
      title: "holds beside a keeps of the requirement",
      reviews: () => [
        part("part0", "holds", { requestQuote: "Yes." }),
        part("part1", "keeps", { statementVersion: version }),
      ],
    },
    {
      title: "holds beside a contradiction of the requirement",
      reviews: () => [
        part("part0", "contradicted", { statementVersion: version }),
        part("part1", "holds", { requestQuote: "Yes." }),
      ],
    },
    {
      title: "two holds of one requirement",
      reviews: () => [
        part("part0", "holds", { requestQuote: "Yes." }),
        part("part1", "holds", { requestQuote: "Yes." }),
      ],
    },
    {
      title: "keeps of code older than the rule",
      reviews: () => [entry(OLD, "serveDocument", "keeps")],
    },
    {
      title: "a rule change that kept the code",
      reviews: () => [
        entry(OLD, "serveDocument", "changes", {
          side: "keep_code",
          conflictQuestion: "Which?",
        }),
      ],
    },
    {
      title: "an assumption without its side",
      reviews: () => [entry(OLD, "serveDocument", "assumption")],
    },
    {
      title: "an assumption nothing calls for, the change made",
      reviews: () => [
        name("showName", "assumption", {
          side: "make_change",
          conflictQuestion: "Which?",
        }),
      ],
    },
    {
      title: "an assumption nothing calls for, beside a contradiction",
      reviews: () => [
        part("part0", "contradicted", { statementVersion: version }),
        part("part1", "assumption", {
          side: "keep_code",
          conflictQuestion: "Which?",
        }),
      ],
    },
    {
      title: "keeps of code recorded as contradicting",
      setup: contradicted,
      reviews: () => [entry(OLD, "serveDocument", "keeps")],
    },
    {
      title: "holds without the person's words",
      setup: contradicted,
      reviews: () => [entry(OLD, "serveDocument", "holds")],
    },
    {
      title: "one call that contradicts and keeps",
      reviews: () => [
        name("showName", "keeps", { statementVersion: version }),
        name("showName", "contradicted", { statementVersion: version }),
      ],
    },
  ];

  const answers: Readonly<Record<string, string>> = {
    note: "the code says so in every branch it has today",
    requestQuote: "Yes.",
    side: "keep_code",
  };

  /** Each offered verdict of each review, in every combination. */
  const filled = (
    reviews: readonly Record<string, string>[],
  ): Record<string, string>[][] =>
    reviews.reduce<Record<string, string>[][]>(
      (calls, review) => {
        const offered = /^<(.* \| .*|[a-z_]+)>$/u.exec(review.verdict ?? "");
        const choices =
          offered === null
            ? [review.verdict as string]
            : (offered[1] as string).split(" | ");
        return calls.flatMap((call) =>
          choices.map((verdict) => {
            const next: Record<string, string> = { ...review, verdict };
            for (const [field, value] of Object.entries(next))
              if (value.startsWith("<"))
                next[field] =
                  field === "conflictQuestion"
                    ? `Should ${behaviour} stand?`
                    : (answers[field] as string);
            if (verdict === "assumption") {
              next.side ??= "keep_code";
              next.conflictQuestion ??= `Should ${behaviour} stand?`;
            }
            if (verdict === "holds") {
              next.requestQuote ??= "Yes.";
              next.conflictQuestion ??= `Should ${behaviour} stand?`;
            }
            return [...call, next];
          }),
        );
      },
      [[]],
    );

  for (const fixture of fixtures)
    test(fixture.title, async () => {
      try {
        await fixture.setup?.();
        const refused = await refusal(preview(...fixture.reviews()));
        if (refused.retry === undefined) {
          expect(refused.message).toMatch(/nothing to send|send no review/iu);
          return;
        }
        for (const reviews of filled(refused.retry.input.reviews)) {
          const sent = await run({ ...refused.retry.input, reviews }).then(
            () => "taken",
            (error: Error) => error.message,
          );
          expect({ reviews, sent }).toEqual({ reviews, sent: "taken" });
        }
      } finally {
        rmSync(path.join(root, ".kb/code-contradictions"), {
          recursive: true,
          force: true,
        });
      }
    }, 120_000);

  /** Kibi offers a verdict exactly where it takes it. */
  const offeredIsTaken = async (
    requirementId: string,
    symbol: string,
    sourceFile: string,
  ) => {
    const review = { requirementId, sourceFile, symbol };
    const listed = (await guidance(requirementId, symbol, sourceFile))
      ?.allowedVerdicts as readonly string[];
    const read = await acceptedVerdicts(root, review, false, [], deps);
    const taken: string[] = [];
    for (const verdict of [
      "keeps",
      "changes",
      "contradicted",
      "assumption",
      "holds",
    ]) {
      const call = filled([
        {
          ...review,
          verdict,
          note: answers.note as string,
          statementVersion: firmEditStatementVersion(
            requirementId === OLD ? OLD_STATEMENT : NEW_STATEMENT,
          ),
        },
      ])[0];
      await run(preview(...(call as unknown[]))).then(
        () => taken.push(verdict),
        () => undefined,
      );
    }
    expect([...listed].sort()).toEqual(taken.sort());
    expect([...(read?.verdicts ?? [])].sort()).toEqual(taken);
  };

  test("as kb_check and a schema refusal list them", async () => {
    await offeredIsTaken(OLD, "serveDocument", FILE);
    await offeredIsTaken(NEW, "showName", "src/name.ts");
    await contradicted();
    try {
      await offeredIsTaken(OLD, "serveDocument", FILE);
      await offeredIsTaken(OLD, "serveImage", FILE);
    } finally {
      rmSync(path.join(root, ".kb/code-contradictions"), {
        recursive: true,
        force: true,
      });
    }
  }, 120_000);

  test("in the retry of a sibling verdict for a rule that is no sibling", async () => {
    for (const [symbol, sourceFile, requirementId] of [
      ["serveImage", FILE, OLD],
      ["showName", "src/name.ts", NEW],
    ] as const) {
      const review = {
        requirementId,
        sourceFile,
        symbol,
        note: "the sibling rule does not reach this code at all today",
      };
      const refused = await refusal(
        preview({ ...review, verdict: "sibling_not_applicable" }),
      );
      expect(refused.message).toContain("use a verdict Kibi offers for it");
      const [offered] = refused.retry?.input.reviews ?? [];
      const verdicts = String(offered?.verdict).slice(1, -1).split(" | ");
      expect(verdicts.includes("keeps")).toBe(requirementId === NEW);
      for (const verdict of verdicts)
        await run(
          preview(
            ...(filled([
              {
                ...review,
                verdict,
                statementVersion: firmEditStatementVersion(
                  requirementId === OLD ? OLD_STATEMENT : NEW_STATEMENT,
                ),
              },
            ])[0] as unknown[]),
          ),
        );
    }
  }, 120_000);

  test("and no sibling retry where none would be taken", async () => {
    write(FILE, "\0");
    try {
      const refused = await refusal(
        preview({
          requirementId: OLD,
          sourceFile: FILE,
          symbol: "serveImage",
          verdict: "sibling_not_applicable",
          note: "the sibling rule does not reach this code at all today",
        }),
      );
      expect(refused.retry).toBeUndefined();
    } finally {
      write(FILE, SERVE("inline"));
    }
  });

  const offeredFor = async (review: Record<string, unknown>) =>
    (
      await acceptedVerdicts(
        root,
        { ...name("showName", "keep"), ...review },
        false,
        [],
        deps,
      )
    )?.verdicts;

  test("not contradicted beside a keeps whose id carries spaces", async () => {
    expect(
      (
        await acceptedVerdicts(
          root,
          name("showName", "keep"),
          false,
          [{ ...name("showName", "keeps"), requirementId: ` ${NEW} ` }],
          deps,
        )
      )?.verdicts,
    ).toEqual(["keeps", "changes"]);
    const refused = await refusal(
      preview(part("part0", "holds", { requestQuote: "Yes." }), {
        ...part("part1", "holds", { requestQuote: "Yes." }),
        requirementId: ` ${MANY} `,
      }),
    );
    expect(refused.retry?.input.reviews.map((each) => each.verdict)).toEqual([
      "<keeps | changes>",
      "<keeps | changes>",
    ]);
  });

  test("checks a review beside one the call has dropped", async () => {
    const refused = await refusal(
      preview(
        part("part0", "keeps", { note: "<note>" }),
        entry(OLD, "absentOne", "keeps", {}, "src/absent.ts"),
      ),
    );
    expect(refused.retry?.input.reviews.map((each) => each.symbol)).toEqual([
      "part0",
    ]);
  });

  test("changes only where the side sent does not say the code was kept", async () => {
    expect(await offeredFor({ side: "make_change" })).toContain("changes");
    expect(await offeredFor({ side: "keep_code" })).not.toContain("changes");
  });

  test("judged for a name that only holds angle brackets", async () => {
    expect(await offeredFor({ symbol: "list <T>" })).toEqual([]);
    expect(await offeredFor({ symbol: "<T> list" })).toEqual([]);
  });

  test("beside a review in the schema refusal whose verdict is known", async () => {
    const informed = reviewFirmEditSpec.inputRecovery.informed as NonNullable<
      typeof reviewFirmEditSpec.inputRecovery.informed
    >;
    const recovery = await informed(
      { reviews: [name("showName", "keeps"), name("showName", "keep")] },
      root,
    );
    expect(
      recovery.refineRetry?.({
        reviews: [
          name("showName", "keeps"),
          name("showName", "<one of keeps>"),
        ],
      }),
    ).toMatchObject({
      reviews: [{ verdict: "keeps" }, { verdict: "<one of keeps, changes>" }],
    });
  });

  test("left out with the reason where the sent verdict is not taken", async () => {
    const unfilled = entry(OLD, "serveDocument", "holds", {
      note: "<why it holds, in your words>",
    });
    const alone = await refusal(preview(unfilled));
    expect(alone.retry).toBeUndefined();
    expect(alone.message).toContain(
      `Review 1: ${OLD} has nothing for holds to confirm for serveDocument: no contradiction or assumption of it is open.`,
    );
    expect(alone.message).toContain(
      "There is nothing to send now: do what the reason above says first.",
    );
    const beside = await refusal(
      preview(unfilled, name("showName", "keeps", { note: "<note>" })),
    );
    expect(beside.retry?.input.reviews.map((each) => each.symbol)).toEqual([
      "showName",
    ]);
    expect(beside.message).not.toContain("There is nothing to send now");
  });

  test("checked against the index for a staged call", async () => {
    git("add", "src/name.ts");
    const file = path.join(root, "src/name.ts");
    const kept = readFileSync(file, "utf8");
    rmSync(file);
    try {
      const refused = await refusal({
        dryRun: true,
        staged: true,
        reviews: [name("showName", "keeps", { note: "<note>" })],
      });
      expect(refused.retry?.input.reviews).toHaveLength(1);
    } finally {
      write("src/name.ts", kept);
    }
  });

  test("apart only for reviews of one requirement", async () => {
    const refused = await refusal(
      preview(
        part("part0", "holds", { requestQuote: "Yes." }),
        name("showName", "holds", { requestQuote: "Yes." }),
      ),
    );
    expect(refused.retry?.input.reviews.map((each) => each.verdict)).toEqual([
      "<keeps | changes | contradicted>",
      "<keeps | changes | contradicted>",
    ]);
    const same = await refusal(
      preview(
        part("part0", "holds", { requestQuote: "Yes." }),
        part("part1", "holds", { requestQuote: "Yes." }),
      ),
    );
    expect(same.retry?.input.reviews.map((each) => each.verdict)).toEqual([
      "<keeps | changes>",
      "<keeps | changes>",
    ]);
  });

  test("none for a superseded requirement, which is named", async () => {
    const file = ".kb/requirements/REQ-next.md";
    write(
      file,
      requirement("REQ-next", NEW_STATEMENT).replace(
        "firmness: firm",
        `firmness: firm\nlinks:\n  - type: supersedes\n    target: ${NEW}`,
      ),
    );
    try {
      const offered = await acceptedVerdicts(
        root,
        {
          requirementId: NEW,
          sourceFile: "src/name.ts",
          symbol: "showName",
          verdict: "keep",
        },
        false,
        [],
        deps,
      );
      expect(offered?.verdicts).toEqual([]);
      expect(offered?.refusal).toContain("is superseded by REQ-next");
    } finally {
      rmSync(path.join(root, file));
    }
  });

  test("and not contradicted beside a review that keeps", async () => {
    const offered = async (others: Record<string, unknown>[]) =>
      (
        await acceptedVerdicts(
          root,
          name("showName", "keep"),
          false,
          others,
          deps,
        )
      )?.verdicts;
    expect(await offered([name("showName", "keeps")])).toEqual([
      "keeps",
      "changes",
    ]);
    expect(await offered([name("showName", "contradicted")])).toEqual([
      "contradicted",
      "changes",
    ]);
    // A review of another requirement holds nothing back.
    expect(await offered([part("part0", "keeps")])).toContain("contradicted");
  });

  test("a keeps without its version is left out with the contradiction as the reason", async () => {
    const refused = await refusal(
      preview(
        part("part0", "contradicted", { note: " " }),
        part("part1", "keeps"),
      ),
    );
    expect(refused.message).toContain(
      `Review 2: One call cannot record both "contradicted" and "keeps" for ${MANY}:`,
    );
    expect(refused.message.match(/One call cannot record both/gu)).toHaveLength(
      1,
    );
  });

  test("lists only the fields a review by itself does not carry as sent", async () => {
    const note = "the header keeps its filename and its disposition. ".repeat(
      8,
    );
    const refused = await refusal({
      dryRun: true,
      reviews: Array.from({ length: 10 }, (_, index) =>
        part(`part${index}`, "keeps", {
          note,
          ...(index === 0
            ? { verdict: "holds", requestQuote: "Only these words." }
            : {}),
        }),
      ),
    });
    const said = refused.message
      .split("\n")
      .find((line) => line.includes("does not take these as sent")) as string;
    expect(said).toContain('reviews[0].verdict = "holds"');
    expect(said).not.toContain("reviews[0].note");
    expect(said).not.toContain("reviews[0].symbol");
    expect(said).not.toContain("reviews[0].requestQuote");
  }, 60_000);
});
