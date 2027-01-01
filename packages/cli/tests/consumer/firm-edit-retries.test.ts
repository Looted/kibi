import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * Every retry a refused firm-edit review offers is sent back through
 * `kibi review-firm-edit` exactly as offered: it is accepted, or it is
 * refused for a placeholder only the caller can fill and records nothing.
 */

const OLD_FILE = "src/serve.ts";
const NEW_FILE = "src/name.ts";
const MANY_FILE = "src/many.ts";
const OLD_RULE = "A document file must be served inline to the browser.";
const NEW_RULE = "A display name must be trimmed before it is shown.";
const MANY_RULE = "A part of a label must be shown in the order given.";
const PARTS = Array.from({ length: 10 }, (_, index) => `part${index}`);
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n`;
const SHOW = (body: string) =>
  `export function showName(name: string): string {\n  return ${body};\n}\n`;
const MANY = (body: string) =>
  PARTS.map(
    (name) =>
      `export function ${name}(value: string): string {\n  return ${body};\n}\n`,
  ).join("");

let workspace: ConsumerWorkspace;
let commit: string;
let oldId: string;
let newId: string;
let manyId: string;

function commitAll(message: string): void {
  workspace.git("add", "-A");
  workspace.git(
    "-c",
    "core.hooksPath=/dev/null",
    "commit",
    "-q",
    "-m",
    message,
  );
}

function record(statement: string, file: string, symbols: string[]): string {
  const result = workspace.json(["record"], {
    statement,
    why: "Reason not stated",
    saidBy: "user",
    quote: statement,
    code: symbols.map((symbol) => ({ file, symbol })),
  }) as { status: string; data: Json; error?: unknown };
  expect(result.status, JSON.stringify(result.error)).toBe("success");
  return result.data.id as string;
}

type Answer = {
  status: string;
  data?: Json;
  error?: { message: string };
  nextActions?: { operation: string; input: { reviews: Json[] } }[];
};

const review = (input: unknown): Answer =>
  workspace.json(["review-firm-edit"], input as Json) as Answer;

/** The retry of a refusal, exactly as offered. */
function offered(answer: Answer): { reviews: Json[] } {
  expect(answer.status).not.toBe("success");
  const input = answer.nextActions?.[0]?.input;
  expect(input, answer.error?.message).toBeDefined();
  return input as { reviews: Json[] };
}

const written = () =>
  workspace.git("status", "--porcelain", "--untracked-files=all", "--", ".kb");

/** Sending `input` is refused for the named fields and writes nothing. */
function unfilled(input: unknown, ...fields: string[]): void {
  const before = written();
  const answer = review(input);
  expect(answer.status).not.toBe("success");
  for (const field of fields) expect(answer.error?.message).toContain(field);
  expect(answer.error?.message).toContain("<");
  expect(written()).toBe(before);
}

const entry = (
  requirementId: string,
  sourceFile: string,
  symbol: string,
  rest: Json,
): Json => ({ requirementId, sourceFile, symbol, note: "n", ...rest });

const serve = (rest: Json) => entry(oldId, OLD_FILE, "serveDocument", rest);
const show = (rest: Json) => entry(newId, NEW_FILE, "showName", rest);
const part = (index: number, rest: Json) =>
  entry(manyId, MANY_FILE, `part${index}`, rest);
const preview = (...reviews: Json[]) => ({ dryRun: true, reviews });

/** The statement version a refusal of keeps offers. */
const versionOf = (review_: Json): string =>
  offered(review(preview(review_))).reviews[0]?.statementVersion as string;

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-firm-edit-retries-");
  workspace.write(OLD_FILE, SERVE("inline"));
  commitAll("feat(files): serve documents inline");
  workspace.write(OLD_FILE, SERVE("attachment"));
  commitAll("fix(files): serve documents as attachments");
  commit = workspace.git("rev-parse", "--short", "HEAD").trim();
  workspace.sync();
  oldId = record(OLD_RULE, OLD_FILE, ["serveDocument"]);
  commitAll("docs(kb): record the inline rule");
  workspace.write(NEW_FILE, SHOW("name.trim()"));
  workspace.write(MANY_FILE, MANY("value"));
  workspace.sync();
  newId = record(NEW_RULE, NEW_FILE, ["showName"]);
  manyId = record(MANY_RULE, MANY_FILE, PARTS);
  commitAll("feat(names): trim display names");
  workspace.write(OLD_FILE, SERVE("inline"));
  workspace.write(NEW_FILE, SHOW("name.trimStart().trimEnd()"));
  workspace.write(MANY_FILE, MANY("`${value}`"));
  workspace.sync();
}, 300_000);

afterAll(() => workspace?.cleanup());

describe("a retry sent unchanged records no placeholder", () => {
  test("for the person's words of a holds", () => {
    const refused = review(
      preview(
        serve({
          verdict: "holds",
          conflictQuestion: `Should ${commit} stand?`,
        }),
      ),
    );
    // Nothing is recorded yet, so the contradiction comes first.
    const first = offered(refused);
    unfilled(first, "verdict");
    const contradiction = {
      reviews: [
        {
          ...first.reviews[0],
          verdict: "contradicted",
          note: "It sends an attachment.",
        },
      ],
    };
    expect(review({ ...contradiction, dryRun: false }).status).toBe("success");
    const asked = offered(
      review({
        reviews: [
          serve({
            verdict: "holds",
            conflictQuestion: `Should ${commit} stand?`,
          }),
        ],
      }),
    );
    unfilled(asked, "requestQuote");
  }, 300_000);

  test("for the question and the side of an assumption", () => {
    const retry = offered(
      review({ reviews: [serve({ verdict: "assumption" })] }),
    );
    unfilled(retry, "side", "conflictQuestion");
    unfilled(
      { reviews: [{ ...retry.reviews[0], side: "keep_code" }] },
      "conflictQuestion",
    );
  }, 300_000);

  test("for the question of a changes review", () => {
    const retry = offered(
      review({
        reviews: [show({ verdict: "changes", side: "make_change" })],
      }),
    );
    unfilled(retry, "conflictQuestion");
  }, 300_000);
});

describe("a changes review on the kept side", () => {
  test("keeps the side and asks for the question", () => {
    const retry = offered(
      review(preview(serve({ verdict: "changes", side: "keep_code" }))),
    );
    expect(retry.reviews[0]).toMatchObject({
      verdict: "assumption",
      side: "keep_code",
    });
    unfilled(retry, "conflictQuestion");
    expect(
      review({
        ...retry,
        reviews: [
          {
            ...retry.reviews[0],
            conflictQuestion: `Should ${commit} stand?`,
          },
        ],
      }).status,
    ).toBe("success");
  }, 300_000);

  test("is keeps where nothing sets the rule against the code", () => {
    const retry = offered(
      review(preview(show({ verdict: "changes", side: "keep_code" }))),
    );
    expect(retry.reviews[0]).toMatchObject({ verdict: "keeps" });
    expect(retry.reviews[0]).not.toHaveProperty("side");
    expect(review(retry).status).toBe("success");
  }, 300_000);
});

describe("a verdict placeholder", () => {
  const verdictOf = (answer: Answer) => offered(answer).reviews[0]?.verdict;

  test("lists only what Kibi takes for the symbol", () => {
    // This code is older than its rule, so keeps is out. Holds joins the list
    // where a contradiction was recorded above, and not when run alone.
    expect(verdictOf(review(preview(serve({ verdict: "keep" }))))).toMatch(
      /^<one of assumption, contradicted, changes(, holds)?>$/u,
    );
    // Nothing is recorded against this one, so holds has nothing to confirm.
    expect(verdictOf(review(preview(show({ verdict: "keep" }))))).toBe(
      "<one of keeps, changes, contradicted>",
    );
    expect(
      verdictOf(
        review(preview(show({ verdict: "holds", requestQuote: "Keep it." }))),
      ),
    ).toBe("<keeps | changes | contradicted>");
  }, 300_000);
});

describe("a mixed batch", () => {
  test("leaves out the keeps of a requirement it also contradicts", () => {
    const version = versionOf(part(1, { verdict: "keeps" }));
    const refused = review(
      preview(
        part(0, { verdict: "contradicted", statementVersion: version }),
        part(1, { verdict: "keeps", statementVersion: version }),
      ),
    );
    const retry = offered(refused);
    expect(retry.reviews.map((each) => each.verdict)).toEqual(["contradicted"]);
    expect(review(retry).status).toBe("success");
  }, 300_000);

  test("leaves out what Kibi has no review for, and says why", () => {
    const version = versionOf(show({ verdict: "keeps" }));
    // The contradiction of part0 puts the requirement in doubt, and nothing
    // sets it against part1.
    const contradiction = review({
      reviews: [
        part(0, {
          verdict: "contradicted",
          statementVersion: versionOf(part(0, { verdict: "keeps" })),
        }),
      ],
    });
    expect(contradiction.status).toBe("success");
    const refused = review(
      preview(
        part(1, { verdict: "keeps" }),
        show({ verdict: "keeps", statementVersion: version }),
      ),
    );
    expect(refused.error?.message).toContain("send no review for it");
    expect(refused.error?.message).not.toContain('verdict "assumption"');
    expect(refused.error?.message).toContain(
      "Kibi has no review to send in place of review 1",
    );
    const retry = offered(refused);
    expect(retry.reviews.map((each) => each.symbol)).toEqual(["showName"]);
    expect(review(retry).status).toBe("success");
  }, 300_000);
});

describe("a batch of ten", () => {
  test("gives each refused review its own review to send", () => {
    const doubt = `.kb/code-contradictions/${manyId}`;
    workspace.git("clean", "-q", "-f", "-d", "--", doubt);
    const note = "the label is shown in the order given. ".repeat(6);
    const refused = review(
      preview(
        ...PARTS.map((_, index) =>
          part(index, { verdict: "keeps", note: `${index} ${note}` }),
        ),
      ),
    );
    expect(refused.status).not.toBe("success");
    expect(refused.nextActions?.[0]?.operation).not.toBe("kb_review_firm_edit");
    const calls = [
      ...(refused.error?.message ?? "").matchAll(
        /send instead: kb_review_firm_edit (\{.*\})/g,
      ),
    ].map((match) => JSON.parse(match[1] as string));
    expect(calls).toHaveLength(10);
    for (const call of calls) expect(review(call).status).toBe("success");
  }, 300_000);

  test("does the same where the verdict is refused", () => {
    const note = "the label is shown in the order given. ".repeat(6);
    const refused = review(
      preview(
        ...PARTS.map((_, index) =>
          part(index, { verdict: "keep", note: `${index} ${note}` }),
        ),
      ),
    );
    const calls = [
      ...(refused.error?.message ?? "").matchAll(
        /send instead: kb_review_firm_edit (\{.*?\}\]\})/g,
      ),
    ].map((match) => JSON.parse(match[1] as string));
    expect(calls).toHaveLength(10);
    unfilled(calls[0], "verdict");
    const [first] = calls[0].reviews;
    expect(
      review({ ...calls[0], reviews: [{ ...first, verdict: "changes" }] })
        .status,
    ).toBe("success");
  }, 300_000);
});

describe("a binary firm file", () => {
  test("is left out of the plan, which is still accepted", () => {
    workspace.write(MANY_FILE, `${MANY("value")}\u0000`);
    workspace.sync();
    const data = (
      workspace.json(["check"], {
        changed: true,
        sourceFiles: [MANY_FILE, NEW_FILE],
      }) as Answer
    ).data as Json;
    const plan = data.firmEditReviewPlan as { reviews: Json[] };
    expect(plan.reviews.some((each) => each.sourceFile === MANY_FILE)).toBe(
      false,
    );
    expect(plan.reviews.every((each) => each.verdict !== "")).toBe(true);
    expect(JSON.stringify(data)).toContain("There is no input to send back");
  }, 300_000);
});
