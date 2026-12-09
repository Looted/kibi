import { afterEach, describe, expect, test } from "bun:test";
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
import {
  codeContradictionPath,
  parseCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import { KbRejection } from "../../../src/cli-errors.js";
import {
  type FirmEditReviewEntry,
  type ReviewFirmEditDeps,
  executeReviewFirmEdit,
} from "../../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../../src/public/operations/types.js";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const STATEMENT = "API keys must expire ninety days after they are created.";
const VERSION = firmEditStatementVersion(STATEMENT);
const SOURCE = [
  "export function expireKey(at: number, now: number): boolean {",
  "  return now - at > 90;",
  "}",
  "",
].join("\n");

const deps: ReviewFirmEditDeps = {
  symbolsOf: async () => [
    {
      id: "SYM-expireKey",
      name: "expireKey",
      kind: "function",
      role: "behavioral",
      location: { file: "src/keys.ts", startLine: 1, endLine: 3 },
      hunkRanges: [],
      reqLinks: ["REQ-key-expiry"],
    },
  ],
  readStaged: () => undefined,
  indexedSymbols: () => [],
  headKnowledge: () => [],
  readHead: () => undefined,
  changedGate: async () => ({
    exitCode: 0,
    stdout: JSON.stringify({ structuredContent: { messages: [] } }),
  }),
  now: () => new Date("2026-11-16T10:00:00.000Z"),
};

function git(root: string, ...args: string[]): string {
  return execFileSync(
    "git",
    [
      "-c",
      "user.name=Test",
      "-c",
      "user.email=test@example.com",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] },
  ).trim();
}

function write(root: string, file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

/**
 * A repository where src/keys.ts was committed before REQ-key-expiry was
 * recorded and nothing has touched it since (`history`), or where a later
 * commit changed it (`drifted`), or with no repository at all (`none`).
 */
function workspace(mode: "history" | "drifted" | "formatted" | "none"): {
  root: string;
  sha: string;
  lastSha: string;
} {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-holds-history-"));
  roots.push(root);
  if (mode !== "none") git(root, "init", "-q");
  write(root, "src/keys.ts", SOURCE);
  let sha = "";
  if (mode !== "none") {
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "feat(keys): expire after 90 ms");
    sha = git(root, "rev-parse", "--short", "HEAD");
  }
  let lastSha = sha;
  if (mode === "formatted") {
    write(
      root,
      "src/keys.ts",
      SOURCE.replace("now - at > 90;", "now - at > 90"),
    );
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "style: reformat keys");
    lastSha = git(root, "rev-parse", "--short", "HEAD");
  }
  write(
    root,
    ".kb/requirements/REQ-key-expiry.md",
    `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  if (mode !== "none") {
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "kb: record key expiry");
  }
  if (mode === "drifted") {
    write(root, "src/keys.ts", SOURCE.replace("> 90", "> 91"));
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "fix(keys): off by one");
  }
  return { root, sha, lastSha };
}

const context = (root: string): OperationContext =>
  ({ workspaceRoot: root }) as OperationContext;

function contradicted(): FirmEditReviewEntry {
  return {
    requirementId: "REQ-key-expiry",
    sourceFile: "src/keys.ts",
    symbol: "expireKey",
    verdict: "contradicted",
    note: "The code expires keys after 90 milliseconds.",
    statementVersion: VERSION,
  };
}

function holds(extra: Partial<FirmEditReviewEntry>): FirmEditReviewEntry {
  return {
    requirementId: "REQ-key-expiry",
    sourceFile: "src/keys.ts",
    symbol: "expireKey",
    verdict: "holds",
    note: "The person says ninety days stands.",
    ...extra,
  };
}

async function recordContradiction(root: string): Promise<void> {
  await executeReviewFirmEdit(
    { reviews: [contradicted()] },
    context(root),
    deps,
  );
}

async function refusal(
  root: string,
  review: FirmEditReviewEntry,
): Promise<string> {
  try {
    await executeReviewFirmEdit({ reviews: [review] }, context(root), deps);
  } catch (error) {
    expect(error).toBeInstanceOf(KbRejection);
    return (error as KbRejection).message;
  }
  throw new Error("expected a refusal");
}

const confirmedOf = (root: string) =>
  parseCodeContradiction(
    readFileSync(
      path.join(
        root,
        codeContradictionPath(
          "REQ-key-expiry",
          "src/keys.ts",
          "expireKey",
        ) as string,
      ),
      "utf8",
    ),
  )?.confirmed;

describe("holds where the code predates the requirement", () => {
  test("is refused without conflictQuestion, naming the commit to ask about", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    const message = await refusal(
      root,
      holds({ requestQuote: "Ninety days stands." }),
    );
    expect(message).toBe(
      `A holds review of expireKey for REQ-key-expiry needs the person's answer to the conflict, and conflictQuestion is missing. src/keys.ts last changed in ${sha} "feat(keys): expire after 90 ms" (${message.match(/\((\d{4}-\d{2}-\d{2})\)/)?.[1]}), before REQ-key-expiry was recorded, so its behaviour was made deliberately and the request that prompted the edit was made without knowing it. Ask the person now, naming ${sha} and what it does, and whether REQ-key-expiry should still win; record holds only with conflictQuestion (the exact question you asked, naming ${sha}) and requestQuote (their reply to it). Nothing was recorded.`,
    );
    expect(confirmedOf(root)).toBeUndefined();
  });

  test("is refused when the question does not name the commit", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    const message = await refusal(
      root,
      holds({
        conflictQuestion: "Should keys still expire after ninety days?",
        requestQuote: "Yes, ninety days.",
      }),
    );
    expect(message).toContain(`conflictQuestion does not name ${sha}`);
  });

  test("is refused when requestQuote is empty", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    const message = await refusal(
      root,
      holds({
        conflictQuestion: `${sha} made keys expire after 90 ms; should ninety days win?`,
        requestQuote: "  ",
      }),
    );
    expect(message).toContain("requestQuote is empty");
  });

  test("is refused when the quote is the question or inside it", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    const conflictQuestion = `${sha} made keys expire after 90 ms. Should ninety days win?`;
    for (const requestQuote of [
      conflictQuestion,
      `  ${conflictQuestion.toUpperCase()} `,
      "Should ninety days win?",
    ])
      expect(
        await refusal(root, holds({ conflictQuestion, requestQuote })),
      ).toContain(
        "requestQuote is your own question or part of it, not the person's reply",
      );
    expect(confirmedOf(root)).toBeUndefined();
  });

  test("is accepted with a question naming the commit and a distinct reply, and stores both", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    const result = await executeReviewFirmEdit(
      {
        reviews: [
          holds({
            conflictQuestion: ` ${sha} made keys expire after 90 ms; should ninety days win? `,
            requestQuote: " Yes, make it ninety days. ",
          }),
        ],
      },
      context(root),
      deps,
    );
    expect((result.content[0] as { text: string }).text).toContain(
      "The person's words confirm REQ-key-expiry as stated",
    );
    expect(confirmedOf(root)).toEqual({
      quote: "Yes, make it ninety days.",
      conflictQuestion: `${sha} made keys expire after 90 ms; should ninety days win?`,
      recordedAt: "2026-11-16T10:00:00.000Z",
    });
  });

  test("a short reply that is only part of a word in the question is the person's own", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    await executeReviewFirmEdit(
      {
        reviews: [
          holds({
            conflictQuestion: `${sha} made keys expire after 90 ms; keep ninety days?`,
            requestQuote: "ke",
          }),
        ],
      },
      context(root),
      deps,
    );
    expect(confirmedOf(root)?.quote).toBe("ke");
  });

  test("a reply with no words is compared as text", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    const conflictQuestion = `${sha} made keys expire after 90 ms; keep ninety days?`;
    expect(
      await refusal(root, holds({ conflictQuestion, requestQuote: "?" })),
    ).toContain("not the person's reply");
    await executeReviewFirmEdit(
      { reviews: [holds({ conflictQuestion, requestQuote: "!!" })] },
      context(root),
      deps,
    );
    expect(confirmedOf(root)?.quote).toBe("!!");
  });
});

describe("holds when the lines and the file last changed in different commits", () => {
  function twoCommits(): { root: string; spanSha: string; fileSha: string } {
    const { root, sha: spanSha } = workspace("history");
    // Rewind to a history where another function was added after expireKey and
    // before the requirement was recorded.
    git(root, "reset", "-q", "--hard", "HEAD~1");
    write(root, "src/keys.ts", `${SOURCE}export const unit = "ms";\n`);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "feat(keys): export the unit");
    const fileSha = git(root, "rev-parse", "--short", "HEAD");
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "kb: record key expiry again");
    return { root, spanSha, fileSha };
  }

  test("a question naming either commit is accepted", async () => {
    for (const which of ["spanSha", "fileSha"] as const) {
      const found = twoCommits();
      await recordContradiction(found.root);
      expect(found.spanSha).not.toBe(found.fileSha);
      await executeReviewFirmEdit(
        {
          reviews: [
            holds({
              conflictQuestion: `${found[which]} made keys expire after 90 ms; should ninety days win?`,
              requestQuote: "Yes, ninety days.",
            }),
          ],
        },
        context(found.root),
        deps,
      );
      expect(confirmedOf(found.root)?.quote).toBe("Yes, ninety days.");
    }
  });

  test("a question naming neither is refused, listing both", async () => {
    const found = twoCommits();
    await recordContradiction(found.root);
    expect(
      await refusal(
        found.root,
        holds({
          conflictQuestion: "Should ninety days win?",
          requestQuote: "Yes.",
        }),
      ),
    ).toContain(
      `conflictQuestion does not name ${found.spanSha} or ${found.fileSha}`,
    );
  });
});

describe("holds where the history condition does not apply", () => {
  test("a later commit changed the file: only requestQuote is needed", async () => {
    const { root } = workspace("drifted");
    await recordContradiction(root);
    const result = await executeReviewFirmEdit(
      { reviews: [holds({ requestQuote: "Ninety days stands." })] },
      context(root),
      deps,
    );
    expect(result.structuredContent?.contradictions).toHaveLength(1);
    expect(confirmedOf(root)).toEqual({
      quote: "Ninety days stands.",
      recordedAt: "2026-11-16T10:00:00.000Z",
    });
  });

  test("no repository: the old rules apply, including the missing quote", async () => {
    const { root } = workspace("none");
    await recordContradiction(root);
    expect(await refusal(root, holds({ requestQuote: " " }))).toBe(
      "A holds review of expireKey for REQ-key-expiry needs requestQuote: the person's own words that REQ-key-expiry holds as stated.",
    );
    await executeReviewFirmEdit(
      { reviews: [holds({ requestQuote: "Ninety days stands." })] },
      context(root),
      deps,
    );
    expect(confirmedOf(root)?.quote).toBe("Ninety days stands.");
  });
});

describe("holds where a formatting commit came after the code's behaviour commit", () => {
  test("cites the behaviour commit and mentions the last one, and accepts a question naming either", async () => {
    const { root, sha, lastSha } = workspace("formatted");
    await recordContradiction(root);
    const message = await refusal(
      root,
      holds({ requestQuote: "Ninety days stands." }),
    );
    expect(message).toContain(
      `last changed in ${sha} "feat(keys): expire after 90 ms"`,
    );
    expect(message).toContain(
      `(last touched by ${lastSha} "style: reformat keys", formatting or another change)`,
    );
    for (const named of [sha, lastSha]) {
      await recordContradiction(root);
      await executeReviewFirmEdit(
        {
          reviews: [
            holds({
              conflictQuestion: `${named} made keys expire after 90 ms; should ninety days win?`,
              requestQuote: "Yes, ninety days.",
            }),
          ],
        },
        context(root),
        deps,
      );
      expect(confirmedOf(root)?.quote).toBe("Yes, ninety days.");
    }
  });
});
