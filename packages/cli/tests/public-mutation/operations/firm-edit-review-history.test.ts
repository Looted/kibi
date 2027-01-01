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
import {
  firmEditStatementHash,
  firmEditStatementVersion,
} from "@getkibi/agent-core/firm-edit-review";
import { KbRejection } from "../../../src/cli-errors.js";
import {
  type FirmEditReviewEntry,
  type ReviewFirmEditDeps,
  executeReviewFirmEdit,
  firmVerdictGuidance,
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

  test("a question naming the symbol's commit is accepted", async () => {
    const found = twoCommits();
    await recordContradiction(found.root);
    expect(found.spanSha).not.toBe(found.fileSha);
    await executeReviewFirmEdit(
      {
        reviews: [
          holds({
            conflictQuestion: `${found.spanSha} made keys expire after 90 ms; should ninety days win?`,
            requestQuote: "Yes, ninety days.",
          }),
        ],
      },
      context(found.root),
      deps,
    );
    expect(confirmedOf(found.root)?.quote).toBe("Yes, ninety days.");
  });

  test("a question naming only the file's commit is refused, and the refusal names the symbol's commit", async () => {
    const found = twoCommits();
    await recordContradiction(found.root);
    const message = await refusal(
      found.root,
      holds({
        conflictQuestion: `${found.fileSha} exported the unit; should ninety days win?`,
        requestQuote: "Yes, ninety days.",
      }),
    );
    expect(message).toContain(
      `conflictQuestion does not name ${found.spanSha}`,
    );
    // Kibi's own words cite the symbol's commit; only the line naming the
    // caller's left-out question repeats the file's.
    expect(message?.split("\nKibi does not take these")[0]).not.toContain(
      found.fileSha,
    );
    expect(confirmedOf(found.root)?.quote).toBeUndefined();
  });

  test("a question naming neither is refused, naming the symbol's commit", async () => {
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
    ).toContain(`conflictQuestion does not name ${found.spanSha}.`);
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
      'A holds review of expireKey for REQ-key-expiry needs requestQuote: the person\'s own words that REQ-key-expiry holds as stated.\nKibi does not take these as sent (give each a field and value the call takes, or leave it out): reviews[0].requestQuote = " ".',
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

describe("holds when the edit moved the symbol's lines", () => {
  const BEHAVIOUR = [
    "export const unit = 1;",
    "",
    "function expireKey(at: number, now: number): boolean {",
    "  return now - at > 90;",
    "}",
    "",
  ].join("\n");

  const head = (root: string, file: string): string | undefined => {
    try {
      return git(root, "show", `HEAD:${file}`);
    } catch {
      return undefined;
    }
  };

  /** The function named expireKey in a file, by its first and closing lines. */
  const symbolsOf: ReviewFirmEditDeps["symbolsOf"] = async (
    _root,
    file,
    content,
  ) => {
    const lines = content.split("\n");
    const start = lines.findIndex((line) =>
      line.startsWith("function expireKey"),
    );
    if (start < 0) return [];
    const end = lines.findIndex((line, i) => i > start && line === "}");
    return [
      {
        id: "SYM-expireKey",
        name: "expireKey",
        kind: "function",
        role: "behavioral",
        location: { file, startLine: start + 1, endLine: end + 1 },
        hunkRanges: [],
        reqLinks: ["REQ-key-expiry"],
      },
    ];
  };

  function moved(): {
    root: string;
    spanSha: string;
    lastSha: string;
    fileSha: string;
  } {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-holds-moved-"));
    roots.push(root);
    git(root, "init", "-q");
    const commit = (message: string, content: string) => {
      write(root, "src/keys.ts", content);
      git(root, "add", "-A");
      git(root, "commit", "-q", "-m", message);
      return git(root, "rev-parse", "--short", "HEAD");
    };
    const spanSha = commit("feat(keys): expire after 90 ms", BEHAVIOUR);
    const lastSha = commit(
      "style: reformat keys",
      BEHAVIOUR.replace("now - at > 90", "now - at > 90;"),
    );
    const fileSha = commit(
      "chore(keys): name the expiry unit",
      BEHAVIOUR.replace("now - at > 90", "now - at > 90;").replace(
        "unit = 1",
        "expireUnit = 1",
      ),
    );
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "kb: record key expiry");
    // The edit under review: the constant moves out of the file and the
    // function gains a line, so its lines no longer sit where HEAD has them.
    write(
      root,
      "src/keys.ts",
      [
        "function expireKey(at: number, now: number): boolean {",
        "  const days = (now - at) / DAY;",
        "  return days > 90;",
        "}",
        "",
      ].join("\n"),
    );
    return { root, spanSha, lastSha, fileSha };
  }

  const movedDeps: ReviewFirmEditDeps = {
    ...deps,
    symbolsOf,
  };

  const run = async (
    root: string,
    review: FirmEditReviewEntry,
    overrides: Partial<ReviewFirmEditDeps> = {},
  ) => {
    const withHead = {
      ...movedDeps,
      readHead: (workspaceRoot: string, file: string) =>
        head(workspaceRoot, file),
      ...overrides,
    };
    await executeReviewFirmEdit(
      { reviews: [contradicted()] },
      context(root),
      withHead,
    );
    try {
      await executeReviewFirmEdit(
        { reviews: [review] },
        context(root),
        withHead,
      );
    } catch (error) {
      return (error as KbRejection).message;
    }
    return undefined;
  };

  test("cites the commit that made the symbol's behaviour first, then the last touch and the file's", async () => {
    const { root, spanSha, lastSha, fileSha } = moved();
    const message = await run(
      root,
      holds({ requestQuote: "Ninety days stands." }),
    );
    expect(message).toContain(
      `src/keys.ts last changed in ${spanSha} "feat(keys): expire after 90 ms"`,
    );
    expect(message).toContain(`(last touched by ${lastSha} `);
    expect(message).not.toContain(`last changed in ${fileSha}`);
  });

  test("accepts a question naming the span's commit or its last touch, and refuses the file's", async () => {
    for (const named of ["spanSha", "lastSha"] as const) {
      const found = moved();
      const message = await run(
        found.root,
        holds({
          conflictQuestion: `${found[named]} made keys expire after 90 ms; should ninety days win?`,
          requestQuote: "Yes, ninety days.",
        }),
      );
      expect(message).toBeUndefined();
      expect(confirmedOf(found.root)?.quote).toBe("Yes, ninety days.");
    }
    const found = moved();
    const message = await run(
      found.root,
      holds({
        conflictQuestion: `${found.fileSha} renamed the unit; should ninety days win?`,
        requestQuote: "Yes, ninety days.",
      }),
    );
    expect(message).toContain("conflictQuestion does not name");
    // Kibi's own words cite the symbol's commit; only the line naming the
    // caller's left-out question repeats the file's.
    expect(message?.split("\nKibi does not take these")[0]).not.toContain(
      found.fileSha,
    );
  });

  /** HEAD's text with the function renamed, so HEAD has no such declaration. */
  const undeclaredAtHead = (workspaceRoot: string, file: string) =>
    head(workspaceRoot, file)?.replace("function expireKey", "function other");

  test("a symbol HEAD does not declare is judged by the file's history", async () => {
    const { root, fileSha } = moved();
    const message = await run(
      root,
      holds({ requestQuote: "Ninety days stands." }),
      {
        readHead: undeclaredAtHead,
        symbolsOf: async (workspaceRoot, file, content) =>
          content.includes("DAY")
            ? symbolsOf(workspaceRoot, file, content)
            : [],
      },
    );
    expect(message).toContain(`last changed in ${fileSha} `);
  });

  test("a whole-file record is judged by the whole file at HEAD", async () => {
    const { root, fileSha } = moved();
    const message = await run(
      root,
      holds({ requestQuote: "Ninety days stands." }),
      {
        readHead: undeclaredAtHead,
        symbolsOf: async () => [],
        indexedSymbols: () => [
          {
            id: "SYM-expireKey",
            title: "expireKey",
            implements: ["REQ-key-expiry"],
          } as never,
        ],
      },
    );
    expect(message).toContain(`last changed in ${fileSha} `);
  });

  test("a module-private function is judged by its own lines at HEAD", async () => {
    const { root, spanSha, lastSha, fileSha } = moved();
    const message = await run(
      root,
      holds({ requestQuote: "Ninety days stands." }),
      {
        // The extractor lists exported declarations only.
        symbolsOf: async (_root, file, content) =>
          content.includes("DAY")
            ? []
            : [
                {
                  id: "SYM-unit",
                  name: "unit",
                  kind: "variable",
                  role: "behavioral",
                  location: { file, startLine: 1, endLine: 1 },
                  hunkRanges: [],
                  reqLinks: [],
                },
              ],
        indexedSymbols: () => [
          {
            id: "SYM-expireKey",
            title: "expireKey",
            implements: ["REQ-key-expiry"],
          } as never,
        ],
      },
    );
    expect(message).toContain(`last changed in ${spanSha} `);
    expect(message).toContain(`(last touched by ${lastSha} `);
    expect(message).not.toContain(`last changed in ${fileSha}`);
  });

  test("a module-private function reviewed before any edit is judged by its own lines", async () => {
    const { root, spanSha, lastSha, fileSha } = moved();
    // No uncommitted edit: the file is what HEAD has.
    git(root, "checkout", "--", "src/keys.ts");
    const unreviewed: Partial<ReviewFirmEditDeps> = {
      // HEAD's text exactly, which the unedited file equals.
      readHead: (workspaceRoot, file) =>
        execFileSync("git", ["show", `HEAD:${file}`], {
          cwd: workspaceRoot,
          encoding: "utf8",
        }),
      // The extractor lists exported declarations only.
      symbolsOf: async (_root, file) => [
        {
          id: "SYM-unit",
          name: "expireUnit",
          kind: "variable",
          role: "behavioral",
          location: { file, startLine: 1, endLine: 1 },
          hunkRanges: [],
          reqLinks: [],
        },
      ],
      indexedSymbols: () => [
        {
          id: "SYM-expireKey",
          title: "expireKey",
          implements: ["REQ-key-expiry"],
        } as never,
      ],
    };
    const message = await run(
      root,
      holds({ requestQuote: "Ninety days stands." }),
      unreviewed,
    );
    expect(message).toContain(`last changed in ${spanSha} `);
    expect(message).toContain(`(last touched by ${lastSha} `);
    expect(message).not.toContain(`last changed in ${fileSha}`);
    const accepted = await run(
      root,
      holds({
        conflictQuestion: `${spanSha} made keys expire after 90 ms; should ninety days win?`,
        requestQuote: "Yes, ninety days.",
      }),
      unreviewed,
    );
    expect(accepted).toBeUndefined();
  });

  test("a symbol the text scan misses is judged by the span the index stores", async () => {
    const { root, spanSha, fileSha } = moved();
    const run2 = (stored: object) =>
      run(root, holds({ requestQuote: "Ninety days stands." }), {
        readHead: (workspaceRoot, file) =>
          head(workspaceRoot, file)?.replace(
            "function expireKey",
            "var expireKey = function",
          ),
        symbolsOf: async () => [],
        indexedSymbols: () => [
          {
            id: "SYM-expireKey",
            title: "expireKey",
            implements: ["REQ-key-expiry"],
            ...stored,
          } as never,
        ],
      });
    expect(await run2({ line: 3, endLine: 5 })).toContain(
      `last changed in ${spanSha} `,
    );
    // A span outside the file is no span: the file's history stands.
    expect(await run2({ line: 3, endLine: 50 })).toContain(
      `last changed in ${fileSha} `,
    );
  });
});

describe("the question a retry asks for", () => {
  const ASKED =
    "<the exact question you asked the person, naming the commit the refusal shows>";
  const rejected = async (root: string, review: FirmEditReviewEntry) =>
    (await executeReviewFirmEdit(
      { reviews: [review] },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;

  test("is the one the person was asked, in the refused holds", async () => {
    const { root } = workspace("history");
    await recordContradiction(root);
    const refused = await rejected(
      root,
      holds({ requestQuote: "Ninety days stands." }),
    );
    expect(refused.retry?.input).toMatchObject({
      reviews: [{ verdict: "holds", conflictQuestion: ASKED }],
    });
  });

  test("is in the holds call suggested before a contradiction is recorded", async () => {
    const { root } = workspace("history");
    const refused = await rejected(
      root,
      holds({ requestQuote: "Ninety days stands." }),
    );
    expect(refused.message).toContain(
      `"requestQuote":"Ninety days stands.","conflictQuestion":"${ASKED}"`,
    );
  });

  test("is the caller's own only where it names the commit", async () => {
    const { root, sha } = workspace("history");
    const suggested = async (conflictQuestion: string) =>
      (
        await rejected(
          root,
          holds({ requestQuote: "Ninety days stands.", conflictQuestion }),
        )
      ).message;
    const vague = await suggested("Which stands?");
    expect(vague).toContain(
      `"note":"The person says ninety days stands.","requestQuote":"Ninety days stands.","conflictQuestion":"${ASKED}"}]}`,
    );
    expect(vague).toContain(
      ` The holds call's conflictQuestion is the question you asked the person, and it has to name ${sha}, the commit that gave the code its behaviour.`,
    );
    expect(vague).not.toContain("dryRun");
    const naming = `Does ${sha} stand?`;
    expect(await suggested(naming)).toContain(
      `"conflictQuestion":"${naming}"}]}`,
    );
  });

  test("says a previewed contradiction has to be sent for real first", async () => {
    const { root } = workspace("history");
    const refused = (await executeReviewFirmEdit(
      {
        dryRun: true,
        reviews: [holds({ requestQuote: "Ninety days stands." })],
      },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(refused.message).toContain(
      'If your edit changes REQ-key-expiry, send "changes".',
    );
    expect(refused.message).not.toContain('send verdict "keeps"');
    expect(refused.message).toContain(
      "The first call is only a preview: send it without dryRun before the holds call, which confirms a recorded contradiction.",
    );
  });
});

describe("the guidance for holds", () => {
  const guidance = (root: string, withDeps: ReviewFirmEditDeps = deps) =>
    firmVerdictGuidance(
      root,
      {
        requirementId: "REQ-key-expiry",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
      },
      false,
      withDeps,
    );

  test("says the question has to name the commit where the code predates the rule", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    expect((await guidance(root))?.why).toEndWith(
      ` holds needs the person's words in requestQuote and, in conflictQuestion, the question you asked them, naming ${sha}.`,
    );
  });

  test("asks only for the person's words where no commit predates it", async () => {
    const { root } = workspace("none");
    await recordContradiction(root);
    expect((await guidance(root))?.why).toEndWith(
      " holds needs the person's words in requestQuote.",
    );
  });

  test("lists no verdict for a file that is not UTF-8 text", async () => {
    const { root } = workspace("none");
    for (const byte of [Buffer.from([0]), Buffer.from([0xff])]) {
      writeFileSync(path.join(root, "src/keys.ts"), byte);
      expect(await guidance(root)).toEqual({
        requirementId: "REQ-key-expiry",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
        allowedVerdicts: [],
        why: "src/keys.ts is binary or not UTF-8 text, so Kibi cannot read the firm code in it; restore it as UTF-8 source before recording a review.",
      });
    }
  });
});

describe("an assumption retry on code that predates the requirement", () => {
  const SIDE =
    "<keep_code if you left the behaviour as it was, make_change if you made the requested change>";
  const QUESTION =
    "<the question the person has to answer, naming the commit the refusal shows>";

  test("asks for the side and the question only where they are missing", async () => {
    const { root } = workspace("history");
    const assumed = (extra: Partial<FirmEditReviewEntry>) => ({
      ...holds(extra),
      verdict: "assumption" as const,
    });
    const retried = async (review: FirmEditReviewEntry) =>
      (
        (await executeReviewFirmEdit(
          { reviews: [review] },
          context(root),
          deps,
        ).catch((failure: unknown) => failure)) as KbRejection
      ).retry?.input;
    const bare = assumed({ conflictQuestion: "  " });
    expect(await retried(bare)).toEqual({
      reviews: [{ ...bare, side: SIDE, conflictQuestion: QUESTION }],
    });
    const asked = assumed({ conflictQuestion: "  Which one?  " });
    expect(await retried(asked)).toEqual({
      reviews: [{ ...asked, side: SIDE, conflictQuestion: "Which one?" }],
    });
    const sided = assumed({ side: "make_change" });
    expect(await retried(sided)).toEqual({
      reviews: [{ ...sided, conflictQuestion: QUESTION }],
    });
  });
});

describe("keeps on code that predates the requirement", () => {
  test("is sent again as an assumption", async () => {
    const { root } = workspace("history");
    write(root, "src/keys.ts", SOURCE.replace("> 90", "> 91"));
    const keeps: FirmEditReviewEntry = {
      requirementId: "REQ-key-expiry",
      sourceFile: "src/keys.ts",
      symbol: "expireKey",
      verdict: "keeps",
      note: "Still expires.",
      statementVersion: VERSION,
    };
    const refused = (await executeReviewFirmEdit(
      { reviews: [keeps] },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(refused.retry?.input).toMatchObject({
      reviews: [{ verdict: "assumption", note: "Still expires." }],
    });
  });

  test("is accepted where only other code took those lines before", async () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-moved-lines-"));
    roots.push(root);
    git(root, "init", "-q");
    const old = "export function old(days: number) {\n  return days > 1;\n}\n";
    write(root, "src/keys.ts", old);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "feat: old");
    write(
      root,
      ".kb/requirements/REQ-key-expiry.md",
      `---\nid: REQ-key-expiry\ntitle: API keys expire\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    // HEAD: expireKey arrives with the requirement, below the older code.
    write(root, "src/keys.ts", `${old}${SOURCE}`);
    git(root, "add", "-A");
    git(root, "commit", "-q", "-m", "feat(keys): expire keys, recorded");
    // The edit leaves the older lines where they are; the symbol is read there
    // now, while HEAD declares it on the newer lines below.
    write(
      root,
      "src/keys.ts",
      `${old}${SOURCE.replace("now: number", "today: number")}`,
    );
    const guidance = await firmVerdictGuidance(
      root,
      {
        requirementId: "REQ-key-expiry",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
      },
      false,
      {
        ...deps,
        readHead: (workspaceRoot, file) =>
          git(workspaceRoot, "show", `HEAD:${file}`),
        symbolsOf: async (_root, sourceFile, content) => {
          const startLine = content.includes("today: number") ? 1 : 4;
          return [
            {
              id: "SYM-expireKey",
              name: "expireKey",
              kind: "function",
              role: "behavioral",
              location: {
                file: sourceFile,
                startLine,
                endLine: startLine + 2,
              },
              hunkRanges: [],
              reqLinks: ["REQ-key-expiry"],
            },
          ];
        },
      },
    );
    expect(guidance?.allowedVerdicts[0]).toBe("keeps");
  });
});

describe("a holds review that does not answer the conflict", () => {
  const ASKED =
    "<the exact question you asked the person, naming the commit the refusal shows>";
  const QUOTE = "<the person's own words that the requirement holds as stated>";

  test("is sent again asking only for what is missing", async () => {
    const { root, sha } = workspace("history");
    await recordContradiction(root);
    const retried = async (extra: Partial<FirmEditReviewEntry>) => {
      const review = holds(extra);
      const refused = (await executeReviewFirmEdit(
        { reviews: [review] },
        context(root),
        deps,
      ).catch((failure: unknown) => failure)) as KbRejection;
      return { review, input: refused.retry?.input };
    };
    const naming = `Does ${sha} stand?`;
    for (const [sent, fixed] of [
      [
        { conflictQuestion: "Which stands?", requestQuote: "Ninety days." },
        { conflictQuestion: ASKED },
      ],
      [{ conflictQuestion: naming }, { requestQuote: QUOTE }],
      [
        { conflictQuestion: naming, requestQuote: "stand" },
        { requestQuote: QUOTE },
      ],
      [
        { conflictQuestion: "Which stands?", requestQuote: "stands" },
        { conflictQuestion: ASKED },
      ],
      [
        { conflictQuestion: "Which stands?" },
        { conflictQuestion: ASKED, requestQuote: QUOTE },
      ],
    ] as const) {
      const { review, input } = await retried(sent);
      expect(input).toEqual({ reviews: [{ ...review, ...fixed }] });
    }
  });
});

describe("keeps while the rule is in doubt and the code predates it", () => {
  test("is sent again as an assumption", async () => {
    const { root } = workspace("history");
    await recordContradiction(root);
    const refused = (await executeReviewFirmEdit(
      {
        reviews: [{ ...contradicted(), verdict: "keeps" }],
      },
      context(root),
      deps,
    ).catch((failure: unknown) => failure)) as KbRejection;
    expect(refused.message).toStartWith("REQ-key-expiry is in doubt");
    expect(refused.retry?.input).toMatchObject({
      reviews: [{ verdict: "assumption" }],
    });
  });
});

describe("what the guidance says of a requirement and its code", () => {
  const guidance = (root: string) =>
    firmVerdictGuidance(
      root,
      {
        requirementId: "REQ-key-expiry",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
      },
      false,
      deps,
    );
  const record = (root: string, folder: string, extra: object) =>
    write(
      root,
      `.kb/${folder}/${(extra as { requirementId?: string }).requirementId ?? "REQ-key-expiry"}/other.json`,
      JSON.stringify({
        version: 1,
        requirementId: "REQ-key-expiry",
        sourceFile: "src/keys.ts",
        symbol: "expireKey",
        statementHash: firmEditStatementHash(STATEMENT),
        recordedAt: "2026-11-16T10:00:00.000Z",
        ...extra,
      }),
    );
  const contradiction = { note: "n", codeHash: "h", startLine: 1, endLine: 1 };
  const assumption = {
    kind: "code_contradiction",
    question: "q",
    recommendation: "r",
    rollback: [],
    side: "keep_code",
    behaviourCommit: "abc1234",
  };

  test("offers no holds for records about other code", async () => {
    for (const [folder, base, other] of [
      ["code-contradictions", contradiction, { symbol: "other" }],
      ["code-contradictions", contradiction, { sourceFile: "src/other.ts" }],
      ["assumptions", assumption, { symbol: "other" }],
      ["assumptions", assumption, { sourceFile: "src/other.ts" }],
      ["assumptions", assumption, { requirementId: "REQ-other" }],
    ] as const) {
      const { root } = workspace("none");
      // The other requirement exists, so its record counts as open.
      write(
        root,
        ".kb/requirements/REQ-other.md",
        `---\nid: REQ-other\ntitle: Other\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
      );
      record(root, folder, { ...base, ...other });
      expect((await guidance(root))?.allowedVerdicts).not.toContain("holds");
    }
    for (const [folder, base] of [
      ["code-contradictions", contradiction],
      ["assumptions", assumption],
    ] as const) {
      const { root } = workspace("none");
      if (folder === "assumptions") record(root, folder, base);
      // A holds confirms the record at the path Kibi writes it to.
      else
        write(
          root,
          codeContradictionPath(
            "REQ-key-expiry",
            "src/keys.ts",
            "expireKey",
          ) as string,
          JSON.stringify({
            version: 1,
            requirementId: "REQ-key-expiry",
            sourceFile: "src/keys.ts",
            symbol: "expireKey",
            statementHash: firmEditStatementHash(STATEMENT),
            recordedAt: "2026-11-16T10:00:00.000Z",
            ...base,
          }),
        );
      expect((await guidance(root))?.allowedVerdicts).toContain("holds");
    }
  });

  test("says why keeps and assumption are refused", async () => {
    const { root } = workspace("none");
    expect((await guidance(root))?.why).toBe(
      "assumption is refused: nothing sets REQ-key-expiry against this code (it did not get its behaviour before the requirement was recorded and no contradiction is recorded for it).",
    );
    await recordContradiction(root);
    expect((await guidance(root))?.why).toStartWith(
      "keeps is refused: the code is recorded as contradicting REQ-key-expiry, so only the person can say which holds.",
    );
  });

  test("names both commits a question may", async () => {
    const { root, sha, lastSha } = workspace("formatted");
    await recordContradiction(root);
    expect((await guidance(root))?.why).toContain(
      `naming ${sha} or ${lastSha}.`,
    );
  });
});
