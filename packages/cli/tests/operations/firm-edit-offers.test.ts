/**
 * Holds every firm-edit refusal to its word over batches of firm-edit,
 * sibling-rule and unreadable reviews: each verdict it offers is sent and
 * taken, each call it spells out is made, and no verdict it names is taken
 * where it says there is nothing to send. Kept out of the mutation lanes:
 * each case sends many calls.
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
import { executeOperation } from "../../src/cli-protocol.js";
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
  acceptedReviews,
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

const NO_VERDICT =
  "<no verdict is taken for this review now: do what the refusal says first>";

describe("every offered verdict is one Kibi takes", () => {
  const REASON = "the sibling rule does not reach this code at all today";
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
    {
      title: "one review with no verdict",
      reviews: () => [name("showName", "")],
    },
    {
      title: "a keeps and a holds of one symbol",
      reviews: () => [
        part("part0", "keeps", { statementVersion: version }),
        part("part0", "holds", { requestQuote: "Yes." }),
      ],
    },
    {
      title: "a review and an unknown verdict of one symbol",
      reviews: () => [
        part("part0", "keeps", { statementVersion: version }),
        part("part0", "keep"),
      ],
    },
    {
      title: "two unknown verdicts on one requirement",
      reviews: () => [part("part0", "keep"), part("part1", "")],
    },
    {
      title: "a sibling verdict beside a contradiction of another symbol",
      reviews: () => [
        part("part0", "sibling_holds", { testId: "TEST-covering" }),
        part("part1", "contradicted", { statementVersion: version }),
      ],
    },
    {
      title: "a sibling verdict beside a contradiction of the same symbol",
      reviews: () => [
        part("part0", "sibling_holds", { testId: "TEST-covering" }),
        part("part0", "contradicted", { statementVersion: version }),
      ],
    },
    {
      title: "two sibling verdicts of one requirement",
      reviews: () => [
        part("part0", "sibling_not_applicable", { note: REASON }),
        part("part1", "sibling_not_applicable", { note: REASON }),
      ],
    },
    {
      title: "keeps of old code with its note still to fill",
      reviews: () => [entry(OLD, "serveDocument", "keeps", { note: "<note>" })],
    },
    {
      title: "keeps of code recorded as contradicting, note still to fill",
      setup: contradicted,
      reviews: () => [entry(OLD, "serveDocument", "keeps", { note: "<note>" })],
    },
    {
      title: "a contradiction of one symbol and no verdict of another",
      reviews: () => [
        part("part0", "contradicted", { statementVersion: version }),
        part("part1", ""),
      ],
    },
    {
      title: "a batch too large for one retry",
      reviews: () =>
        Array.from({ length: 6 }, (_, index) =>
          part(`part${index}`, index === 0 ? "holds" : "keeps", {
            note: "the header keeps its filename and disposition. ".repeat(6),
            ...(index === 0 ? { requestQuote: "Yes." } : {}),
          }),
        ),
    },
  ];

  type Sent = Record<string, string>;

  const answers: Readonly<Record<string, string>> = {
    note: "the code says so in every branch it has today",
    requestQuote: "Yes.",
    side: "keep_code",
    testId: "TEST-covering",
  };

  const VERDICT_NAMES = [
    "keeps",
    "changes",
    "contradicted",
    "assumption",
    "holds",
    "sibling_holds",
    "sibling_not_applicable",
  ];

  /** `review` with `verdict` chosen and every placeholder it holds filled. */
  const answered = (review: Sent, verdict: string): Sent => {
    const next: Sent = { ...review, verdict };
    for (const [field, value] of Object.entries(next))
      if (String(value).startsWith("<")) {
        const among = /^<one of (.*)>$/u.exec(value)?.[1];
        next[field] =
          field === "conflictQuestion"
            ? `Should ${behaviour} stand?`
            : (among?.split(", ")[0] ?? (answers[field] as string));
      }
    if (verdict === "assumption") {
      next.side ??= "keep_code";
      next.conflictQuestion ??= `Should ${behaviour} stand?`;
    }
    if (verdict === "holds") {
      next.requestQuote ??= "Yes.";
      next.conflictQuestion ??= `Should ${behaviour} stand?`;
    }
    return next;
  };

  /** The verdicts a retried review leaves to choose from. */
  const choices = (review: Sent): string[] => {
    const offered =
      /^<one of (.*)>$/u.exec(review.verdict ?? "")?.[1]?.split(", ") ??
      /^<(.* \| .*|[a-z_]+)>$/u.exec(review.verdict ?? "")?.[1]?.split(" | ");
    return offered ?? [review.verdict as string];
  };

  /** Each offered verdict of each review, in every combination. */
  const filled = (reviews: readonly Sent[]): Sent[][] =>
    reviews.reduce<Sent[][]>(
      (calls, review) =>
        calls.flatMap((call) =>
          choices(review).map((verdict) => [
            ...call,
            answered(review, verdict),
          ]),
        ),
      [[]],
    );

  /** What Kibi says to a call, through the route a caller takes. */
  async function said(
    call: Readonly<Record<string, unknown>>,
  ): Promise<{ taken: boolean; message: string; reviews?: Sent[] }> {
    const reviews = call.reviews as Sent[];
    if (reviews.every((each) => VERDICT_NAMES.includes(each.verdict ?? "")))
      return run(call).then(
        (message) => ({ taken: true, message }),
        (error: Refusal) => ({
          taken: false,
          message: error.message,
          ...(error.retry ? { reviews: error.retry.input.reviews } : {}),
        }),
      );
    // The schema refuses it: the same preparation and recovery as the CLI.
    const answer = await executeOperation("kb_review_firm_edit", call, {
      workspaceRoot: root,
      signal: new AbortController().signal,
      clock: () => new Date(0),
    } as never);
    const { error, nextActions } = JSON.parse(answer.stdout as string) as {
      error: { message: string };
      nextActions?: { input: { reviews: Sent[] } }[];
    };
    const retry = nextActions?.[0]?.input.reviews;
    return {
      taken: false,
      message: error.message,
      ...(retry ? { reviews: retry } : {}),
    };
  }

  /** The calls a message spells out. */
  const named = (message: string): { line: string; reviews: Sent[] }[] =>
    message.split("\n").flatMap((line) =>
      [...line.matchAll(/kb_review_firm_edit (?=\{)/gu)].map((at) => {
        const text = line.slice((at.index as number) + at[0].length);
        let depth = 0;
        let quoted = false;
        let end = 0;
        for (; end < text.length; end += 1) {
          const char = text[end];
          if (char === "\\") end += 1;
          else if (char === '"') quoted = !quoted;
          else if (!quoted && char === "{") depth += 1;
          else if (!quoted && char === "}" && --depth === 0) break;
        }
        const call = JSON.parse(text.slice(0, end + 1)) as { reviews: Sent[] };
        return { line, reviews: call.reviews };
      }),
    );

  const expectTaken = async (reviews: Sent[]) => {
    const { taken, message } = await said(preview(...reviews));
    expect({ reviews, taken, message }).toMatchObject({ reviews, taken: true });
  };

  /**
   * Everything a refusal offers is taken, and nothing it says there is no
   * review to send for is.
   */
  async function keepsItsWord(
    sent: readonly Sent[],
    unchecked: ReadonlySet<number> = new Set(),
  ): Promise<void> {
    const answer = await said(preview(...sent));
    if (answer.taken) return;
    const retried = answer.reviews;
    // A sibling retry keeps every review; one that takes no verdict says so.
    const offered = retried?.filter(
      (each, index) => each.verdict !== NO_VERDICT && !unchecked.has(index),
    );
    if (offered !== undefined && offered.length === retried?.length)
      for (const reviews of filled(retried)) await expectTaken(reviews);

    // The calls the prose names.
    const spelled = named(answer.message);
    const instead = spelled.filter(({ line }) =>
      /^Review \d+, send instead: /u.test(line),
    );
    if (instead.length > 0) {
      const replaced = new Set(
        instead.map(({ line }) => Number(/\d+/u.exec(line)?.[0]) - 1),
      );
      const refused = new Set(
        [...answer.message.matchAll(/^(?:Review |reviews\[)(\d+)/gmu)].map(
          (at) => Number(at[1]) - (at[0].startsWith("Review") ? 1 : 0),
        ),
      );
      const beside = sent.filter(
        (_, index) => !replaced.has(index) && !refused.has(index),
      );
      for (const reviews of filled([
        ...beside,
        ...instead.flatMap((each) => each.reviews),
      ]))
        await expectTaken(reviews);
    }
    // A holds with nothing to confirm: one call, then the other, recorded.
    const pairs = spelled.filter(({ line }) =>
      line.includes("first kb_review_firm_edit"),
    );
    for (let at = 0; at + 1 < pairs.length; at += 2) {
      const first = pairs[at] as (typeof pairs)[number];
      const second = pairs[at + 1] as (typeof pairs)[number];
      try {
        await run({
          reviews: first.reviews.map((each) =>
            answered(each, each.verdict as string),
          ),
        });
        await expectTaken(
          second.reviews.map((each) => answered(each, each.verdict as string)),
        );
      } finally {
        rmSync(path.join(root, ".kb/code-contradictions"), {
          recursive: true,
          force: true,
        });
        rmSync(path.join(root, ".kb/firm-edit-reviews"), {
          recursive: true,
          force: true,
        });
      }
    }
    // Where there is nothing to send, no verdict the message names is taken.
    const empty =
      retried === undefined &&
      instead.length === 0 &&
      /there is nothing to send now/iu.test(answer.message);
    const held = retried?.flatMap((each, index) =>
      each.verdict === NO_VERDICT ? [index] : [],
    );
    for (const index of empty ? sent.keys() : (held ?? [])) {
      const review = (empty ? sent[index] : retried?.[index]) as Sent;
      for (const verdict of VERDICT_NAMES) {
        if (!new RegExp(`\\b${verdict}\\b`, "u").test(answer.message)) continue;
        // "changes" is named for an edit that does make the rule false.
        const next = answered(
          {
            ...review,
            ...(verdict === "changes" ? { side: "keep_code" } : {}),
          },
          verdict,
        );
        const { taken } = await said(preview(next));
        expect({ next, taken }).toEqual({ next, taken: false });
      }
    }
  }

  for (const fixture of fixtures)
    test(fixture.title, async () => {
      try {
        await fixture.setup?.();
        await keepsItsWord(fixture.reviews() as Sent[]);
      } finally {
        rmSync(path.join(root, ".kb/code-contradictions"), {
          recursive: true,
          force: true,
        });
      }
    }, 240_000);
});
