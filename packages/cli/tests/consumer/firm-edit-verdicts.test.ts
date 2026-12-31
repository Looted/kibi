import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * Where Kibi asks for a firm-edit review it names the verdicts it accepts
 * now, and a refused review comes back with the review to send instead. Each
 * returned input is sent again as it stands, its placeholders filled.
 */

const OLD_FILE = "src/serve.ts";
const NEW_FILE = "src/name.ts";
const OLD_RULE =
  "A document file must be served inline to the browser; the served header must keep its filename.";
const NEW_RULE = "A display name must be trimmed before it is shown.";
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n`;
const SHOW = (body: string) =>
  `export function showName(name: string): string {\n  return ${body};\n}\n`;

let workspace: ConsumerWorkspace;
let commit: string;
let oldId: string;
let newId: string;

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

function record(statement: string, file: string, symbol: string): string {
  const result = workspace.json(["record"], {
    statement,
    why: "Reason not stated",
    saidBy: "user",
    quote: statement,
    code: [{ file, symbol }],
  }) as { status: string; data: Json; error?: unknown };
  expect(result.status, JSON.stringify(result.error)).toBe("success");
  return result.data.id as string;
}

type Answer = {
  status: string;
  data?: Json;
  error?: { message: string };
  nextActions?: { operation: string; input: Json }[];
};

const review = (input: Json): Answer =>
  workspace.json(["review-firm-edit"], input) as Answer;

const one = (id: string, file: string, symbol: string, rest: Json): Json => ({
  dryRun: true,
  reviews: [{ requirementId: id, sourceFile: file, symbol, ...rest }],
});

/** The retry of a refusal with each placeholder filled. */
function retryOf(answer: Answer, fills: Record<string, string> = {}): Json {
  expect(answer.status).not.toBe("success");
  const input = structuredClone(answer.nextActions?.[0]?.input) as {
    reviews: Json[];
  };
  for (const entry of input.reviews)
    for (const [field, value] of Object.entries(entry))
      if (typeof value === "string" && value.startsWith("<"))
        entry[field] = fills[field] as string;
  return input as unknown as Json;
}

function changedCheck(): {
  verdicts: Json[];
  plan: { reviews: Json[] };
  text: string;
} {
  const result = workspace.json(["check"], { changed: true }) as Answer;
  const data = result.data as Json;
  return {
    verdicts: data.firmEditReviewVerdicts as Json[],
    plan: data.firmEditReviewPlan as { reviews: Json[] },
    text: JSON.stringify(data),
  };
}

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-firm-edit-verdicts-");
  workspace.write(OLD_FILE, SERVE("inline"));
  commitAll("feat(files): serve documents inline");
  workspace.write(OLD_FILE, SERVE("attachment"));
  commitAll("fix(files): serve documents as attachments");
  commit = workspace.git("rev-parse", "--short", "HEAD").trim();
  workspace.sync();
  oldId = record(OLD_RULE, OLD_FILE, "serveDocument");
  commitAll("docs(kb): record the inline rule");
  workspace.write(NEW_FILE, SHOW("name.trim()"));
  workspace.sync();
  newId = record(NEW_RULE, NEW_FILE, "showName");
  commitAll("feat(names): trim display names");
  workspace.write(OLD_FILE, SERVE("inline"));
  workspace.write(NEW_FILE, SHOW("name.trimStart().trimEnd()"));
  workspace.sync();
}, 300_000);

afterAll(() => workspace?.cleanup());

describe("the verdicts a firm-edit finding names", () => {
  test("kb_check names what the review accepts and why, for each symbol", () => {
    const { verdicts, plan, text } = changedCheck();
    const by = (symbol: string) =>
      verdicts.find((row) => row.symbol === symbol) as Json;
    expect(by("serveDocument").allowedVerdicts).toEqual([
      "assumption",
      "contradicted",
      "changes",
    ]);
    expect(by("serveDocument").why).toContain(commit);
    expect(by("showName").allowedVerdicts).toEqual([
      "keeps",
      "changes",
      "contradicted",
    ]);
    expect(by("showName").why).toContain("assumption is refused");
    const planned = (symbol: string) =>
      plan.reviews.find((row) => row.symbol === symbol) as Json;
    expect(planned("serveDocument")).toMatchObject({
      verdict: "assumption",
      side: "",
      conflictQuestion: "",
    });
    expect(planned("showName").verdict).toBe("keeps");
    expect(text).toContain("Verdicts Kibi accepts now for serveDocument");
    expect(text).toContain("Kibi will not take keeps");
  }, 300_000);
});

describe("a refused review carries the review to send", () => {
  const serve = (rest: Json) =>
    one(oldId, OLD_FILE, "serveDocument", { note: "n", ...rest });
  const show = (rest: Json) =>
    one(newId, NEW_FILE, "showName", { note: "n", ...rest });

  test("an assumption with nothing against the code becomes keeps or changes", () => {
    const kept = review(
      show({
        verdict: "assumption",
        side: "keep_code",
        conflictQuestion: "Which holds?",
      }),
    );
    expect(kept.error?.message).toContain(NEW_RULE);
    // The retry leaves the side and the question out, and says so.
    expect(kept.error?.message).toContain("side");
    expect(kept.error?.message).toContain("Which holds?");
    const keeps = retryOf(kept) as { reviews: Json[] };
    expect(keeps.reviews[0]).toMatchObject({ verdict: "keeps", note: "n" });
    expect(review(keeps as unknown as Json).status).toBe("success");

    const changed = retryOf(
      review(
        show({
          verdict: "assumption",
          side: "make_change",
          conflictQuestion: "Which holds?",
        }),
      ),
    ) as { reviews: Json[] };
    expect(changed.reviews[0]).toMatchObject({ verdict: "changes" });
    expect(review(changed as unknown as Json).status).toBe("success");
  }, 300_000);

  test("keeps on code older than the rule becomes the assumption", () => {
    const refused = review(serve({ verdict: "keeps" }));
    const retry = retryOf(refused, {
      side: "make_change",
      conflictQuestion: `Should ${commit} stand?`,
    });
    expect(review(retry).status).toBe("success");
  }, 300_000);

  test("an assumption without its question names the field", () => {
    const refused = review(serve({ verdict: "assumption", side: "keep_code" }));
    expect(refused.error?.message).toContain("conflictQuestion");
    const retry = retryOf(refused, {
      conflictQuestion: `Should ${commit} stand?`,
    });
    expect(review(retry).status).toBe("success");
  }, 300_000);

  test("a changes review recorded as an assumption names the missing question", () => {
    const refused = review(serve({ verdict: "changes", side: "make_change" }));
    expect(
      review(retryOf(refused, { conflictQuestion: "Should it?" })).status,
    ).toBe("success");
  }, 300_000);

  test("a keeps without the version quotes each clause the note attests to", () => {
    const refused = review(
      one(newId, NEW_FILE, "showName", { verdict: "keeps", note: "n" }),
    );
    expect(refused.error?.message).toContain(NEW_RULE);
    const old = review(
      one(oldId, OLD_FILE, "serveDocument", {
        verdict: "contradicted",
        note: "n",
      }),
    );
    expect(old.error?.message).toContain(
      '(1) "A document file must be served inline to the browser;" (2) "the served header must keep its filename."',
    );
  }, 300_000);

  test("an early holds gives the contradicted call, then the holds call", () => {
    const sent = {
      reviews: [
        {
          requirementId: oldId,
          sourceFile: OLD_FILE,
          symbol: "serveDocument",
          verdict: "holds",
          note: "person confirmed",
          requestQuote: "Yes, serve them inline.",
          conflictQuestion: `Should ${commit} stand?`,
        },
      ],
    } as unknown as Json;
    const refused = review(sent);
    expect(refused.error?.message).toContain(
      'then kb_review_firm_edit {"reviews":[',
    );
    // The verdict is the caller's to give; the statement version is filled.
    const first = retryOf(refused, { verdict: "contradicted" });
    expect((first as { reviews: Json[] }).reviews[0]).toHaveProperty(
      "statementVersion",
    );
    expect(review(first).status).toBe("success");
    expect(review(sent).status).toBe("success");
  }, 300_000);
});
