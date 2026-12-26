/**
 * The assumption flow in one process: the review, the check, signoff and each
 * host's hook over one repository where the code is older than its rule. The
 * consumer suite assumption-flow.test.ts drives the same flow through the
 * installed commands.
 */
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  spyOn,
  test,
} from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import {
  assumptionPath,
  openAssumptions,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  codeOriginOf,
  contradictedCodeNote,
  describeCodeOrigin,
  editTouchesStatement,
} from "@getkibi/agent-core/code-drift";
import {
  claimStopDecisionNote,
  markDecisionFlag,
} from "@getkibi/agent-core/decision-guard";
import {
  firmEditStatementHash,
  firmEditStatementVersion,
} from "@getkibi/agent-core/firm-edit-review";
import {
  codePredatingRecord,
  readEntitySummary,
} from "@getkibi/agent-core/knowledge-index";
import { runHook as antigravityHook } from "../../../antigravity/src/hook-runner.js";
import { runHook as claudeHook } from "../../../claude/src/hook-runner.js";
import { runHook as codexHook } from "../../../codex/src/hook-runner.js";
import { runHook as cursorHook } from "../../../cursor/src/hook-runner.js";
import { pullRequestBeforeReason } from "../../../vibe/src/guard.js";
import { runHook as zcodeHook } from "../../../zcode/src/hook-runner.js";
import { registerFoundationCommands } from "../../src/cli-register-foundation.js";
import { assumptionGuardCommand } from "../../src/commands/assumption-guard.js";
import { analyzeChangedFileImpact } from "../../src/public/impact/analyzer.js";
import { reportOpenAssumptionsToCi } from "../../src/public/operations/code-contradictions.js";
import {
  type FirmEditReviewEntry,
  REVIEW_FIRM_EDIT_DEPS,
  executeReviewFirmEdit,
} from "../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../src/public/operations/types.js";
import { collectSignoffSummary } from "../../src/signoff/collect.js";
import { renderSignoffHtml } from "../../src/signoff/html.js";
import {
  renderSignoffChatMarkdown,
  renderSignoffMarkdown,
} from "../../src/signoff/markdown.js";
import { programWith } from "../helpers/command-surface.js";

const ID = "REQ-inline";
const STATEMENT = "A document file must be served inline to the browser.";
const QUESTION = "Should documents stay attachments despite the inline rule?";
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n`;

let root: string;
let attachmentCommit: string;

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

async function review(
  extra: Partial<FirmEditReviewEntry>,
  dryRun = false,
): Promise<string> {
  const entry = {
    requirementId: ID,
    sourceFile: "src/serve.ts",
    symbol: "serveDocument",
    verdict: "assumption",
    note: "Keep attachments: inline documents allow XSS.",
    statementVersion: firmEditStatementVersion(STATEMENT),
    ...extra,
  } as FirmEditReviewEntry;
  try {
    const result = await executeReviewFirmEdit(
      { reviews: [entry], ...(dryRun ? { dryRun } : {}) },
      { workspaceRoot: root } as OperationContext,
      {
        ...REVIEW_FIRM_EDIT_DEPS,
        changedGate: async () => ({
          exitCode: 0,
          stdout: JSON.stringify({ structuredContent: { messages: [] } }),
        }),
      },
    );
    return JSON.stringify(result);
  } catch (error) {
    return `refused: ${(error as Error).message}`;
  }
}

function olderThanItsRule(): void {
  root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-inprocess-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write("src/serve.ts", SERVE("inline"));
  commit("feat: serve documents inline");
  write("src/serve.ts", SERVE("attachment"));
  attachmentCommit = commit("fix: serve documents as attachments");
  write(".kb/manifest.json", "{}\n");
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  write(
    ".kb/symbols.yaml",
    `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
  );
  commit("docs: record the inline rule");
}

beforeAll(olderThanItsRule);

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("code older than its rule", () => {
  test("is named where the rule is shown", () => {
    const summary = readEntitySummary(root, ID, { doubt: true });
    expect(codePredatingRecord(root, summary)?.commit).toBe(attachmentCommit);
    const origin = codeOriginOf(root, "src/serve.ts", [], STATEMENT);
    expect(describeCodeOrigin(origin as NonNullable<typeof origin>)).toContain(
      attachmentCommit,
    );
    expect(codeOriginOf(root, " ", [], STATEMENT)).toBeUndefined();
    expect(
      contradictedCodeNote(root, {
        requirementId: ID,
        sourceFile: "src/serve.ts",
        startLine: 1,
        endLine: 3,
      }),
    ).toContain(attachmentCommit);
    expect(
      contradictedCodeNote(root, {
        requirementId: ID,
        sourceFile: "src/none.ts",
        startLine: 1,
        endLine: 1,
      }),
    ).toBe("");
    expect(
      editTouchesStatement("const a = 1;", "const b = 2;", STATEMENT),
    ).toBe(false);
    expect(
      editTouchesStatement("const a = 1;", "const document = 1;", STATEMENT),
    ).toBe(true);
  });
});

describe("an assumption, start to finish", () => {
  test("keeps is refused; an assumption needs a side and a question", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    expect(await review({ verdict: "keeps", note: "Header." })).toContain(
      'verdict "assumption"',
    );
    expect(await review({ side: "keep_code" })).toContain("conflictQuestion");
    expect(await review({ conflictQuestion: QUESTION })).toContain("side");
    await review({ conflictQuestion: QUESTION, side: "make_change" }, true);
    expect(openAssumptions(root)).toEqual([]);
    const recorded = await review({
      conflictQuestion: QUESTION,
      side: "keep_code",
      rollback: [attachmentCommit],
    });
    expect(recorded).toContain("assumptions");
    // The agent's choice leaves the requirement as the person has it.
    expect(git("status", "--porcelain", ".kb/requirements")).toBe("");
    expect(openAssumptions(root)).toHaveLength(1);
  }, 120_000);

  test("signoff lists it first in every rendering", async () => {
    const summary = await collectSignoffSummary(root, "working");
    for (const text of [
      renderSignoffMarkdown(summary),
      renderSignoffChatMarkdown(summary),
      renderSignoffHtml(summary),
    ])
      expect(text).toContain(QUESTION);
    const markdown = renderSignoffMarkdown(summary);
    // Listed before anything else the view holds.
    expect(markdown.indexOf("### ")).toBe(
      markdown.indexOf("### Assumptions waiting for you"),
    );
  }, 120_000);

  test("every host refuses the pull request", async () => {
    const command = "gh pr create --fill";
    const call = { tool_name: "Bash", tool_input: { command }, cwd: root };
    const before = { ...call, hook_event_name: "PreToolUse" };
    const data = path.join(root, ".kb/recovery/hooks");
    const env = { pluginData: data };
    for (const output of [
      await claudeHook({ ...before, session_id: "c" }, env),
      await codexHook({ ...before, session_id: "x" }, env),
      await zcodeHook({ ...before, session_id: "z" }, env),
      await cursorHook(
        {
          ...call,
          tool_name: "Shell",
          hook_event_name: "preToolUse",
          workspace_roots: [root],
          conversation_id: "u",
        },
        env,
      ),
      await antigravityHook(
        {
          hookEventName: "PreToolUse",
          cwd: root,
          workspacePaths: [root],
          conversationId: "a",
          toolCall: {
            id: "t",
            name: "run_command",
            args: { CommandLine: command },
          },
        },
        env,
      ),
    ])
      expect(JSON.stringify(output)).toContain("no pull request is opened");
    expect(
      pullRequestBeforeReason(root, { ...call, tool_name: "bash" }),
    ).toContain("no pull request is opened");
  }, 120_000);

  test("every host's stop speaks of the assumption, not a signoff view", async () => {
    const data = path.join(root, ".kb/recovery/stop-hooks");
    const env = { pluginData: data };
    const stop = { cwd: root, hook_event_name: "Stop" };
    for (const output of [
      await claudeHook({ ...stop, session_id: "c" }, env),
      await codexHook({ ...stop, session_id: "x" }, env),
      await zcodeHook({ ...stop, session_id: "z" }, env),
      await cursorHook(
        {
          cwd: root,
          hook_event_name: "stop",
          status: "completed",
          loop_count: 0,
          workspace_roots: [root],
          conversation_id: "u",
        },
        env,
      ),
      await antigravityHook(
        {
          hookEventName: "Stop",
          cwd: root,
          workspacePaths: [root],
          conversationId: "a",
        },
        env,
      ),
    ])
      expect(JSON.stringify(output)).toContain(
        "Ask for no signoff and offer no one-line approval yet",
      );
  }, 120_000);

  test("the stop and the guard command speak of it", async () => {
    const session = {
      stateDir: path.join(root, ".kb/recovery/state"),
      sessionId: "s",
    };
    expect(claimStopDecisionNote(session, root)).toContain(QUESTION);
    const errors = spyOn(console, "error").mockImplementation(() => {});
    const cwd = process.cwd();
    process.chdir(root);
    try {
      await programWith(registerFoundationCommands).parseAsync(
        ["hooks", "guard", "pre-merge-commit"],
        { from: "user" },
      );
      expect(process.exitCode).toBe(1);
      expect(errors.mock.calls.join("\n")).toContain(QUESTION);
    } finally {
      process.exitCode = 0;
      process.chdir(cwd);
      errors.mockRestore();
    }
  }, 120_000);

  test("a contradiction without an assumption is asked about at the stop", async () => {
    const held = await review({
      verdict: "holds",
      conflictQuestion: `${attachmentCommit} made documents attachments; should they stay so?`,
      requestQuote: "Yes, keep attachments; the rule still holds.",
    });
    expect(held).not.toContain("refused");
    expect(openAssumptions(root)).toEqual([]);
    await review({
      verdict: "contradicted",
      note: "The code sends an attachment.",
    });
    const session = {
      stateDir: path.join(root, ".kb/recovery/state"),
      sessionId: "t",
    };
    expect(claimStopDecisionNote(session, root)).toContain(
      "recorded as contradicting",
    );
  }, 120_000);
});

/** Several reviews in one call, as `review` sends one. */
async function reviewAll(
  ...reviews: Array<Partial<FirmEditReviewEntry>>
): Promise<string> {
  const result = await executeReviewFirmEdit(
    {
      reviews: reviews.map(
        (extra) =>
          ({
            requirementId: ID,
            sourceFile: "src/serve.ts",
            symbol: "serveDocument",
            note: "Keep attachments.",
            statementVersion: firmEditStatementVersion(STATEMENT),
            ...extra,
          }) as FirmEditReviewEntry,
      ),
    },
    { workspaceRoot: root } as OperationContext,
    {
      ...REVIEW_FIRM_EDIT_DEPS,
      changedGate: async () => ({
        exitCode: 0,
        stdout: JSON.stringify({ structuredContent: { messages: [] } }),
      }),
    },
  );
  return JSON.stringify(result);
}

const assumed = {
  verdict: "assumption",
  side: "keep_code",
  conflictQuestion: QUESTION,
} as const;

describe("what an assumption is recorded against", () => {
  let first: string;
  beforeAll(() => {
    first = root;
  });
  beforeEach(() => olderThanItsRule());
  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
    root = first;
  });

  /** A commit after the record, so the code no longer predates it. */
  const changeAfterRecord = () => {
    write("src/serve.ts", SERVE("attachment; document"));
    commit("fix: say the attachment is a document");
  };

  test("an assumption already made keeps its commit and first file", async () => {
    await review(assumed);
    const [before] = openAssumptions(root);
    changeAfterRecord();
    expect(await review(assumed)).toContain("assumptions");
    const [after] = openAssumptions(root);
    expect(after?.behaviourCommit).toBe(before?.behaviourCommit);
    expect(after?.baseFileHash).toBe(before?.baseFileHash);
    expect(after?.workFileHash).not.toBe(before?.workFileHash);
  }, 120_000);

  test("a recorded contradiction is reason enough on its own", async () => {
    changeAfterRecord();
    expect(await review(assumed)).toContain("Nothing sets");
    await review({ verdict: "contradicted", note: "Sends an attachment." });
    expect(await review(assumed)).toContain("assumptions");
    expect(openAssumptions(root)[0]?.behaviourCommit).toBeDefined();
  }, 120_000);

  test("removed code is judged as HEAD had it", async () => {
    unlinkSync(path.join(root, "src/serve.ts"));
    expect(await review({ verdict: "keeps", note: "Gone." })).toContain(
      'verdict "assumption"',
    );
    expect(await review({ ...assumed, side: "make_change" })).toContain(
      "assumptions",
    );
    const [open] = openAssumptions(root);
    expect(open?.side).toBe("make_change");
    expect(open?.workFileHash).toBeUndefined();
  }, 120_000);

  test("once the person answered the question, keeps is accepted", async () => {
    await review(assumed);
    write("src/serve.ts", SERVE("attachment; document"));
    expect(await review({ verdict: "keeps", note: "Header." })).toContain(
      'verdict "assumption"',
    );
    await review({
      verdict: "holds",
      conflictQuestion: `${attachmentCommit} made them attachments; keep that?`,
      requestQuote: "Yes, keep attachments; the rule still holds.",
    });
    expect(await review({ verdict: "keeps", note: "Header." })).not.toContain(
      "refused",
    );
  }, 120_000);

  test("one call answers with its receipts and its assumptions", async () => {
    write("src/serve.ts", `${SERVE("attachment")}export const other = 1;\n`);
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n  - id: SYM-other\n    title: other\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
    );
    const answer = await reviewAll(
      { symbol: "other", verdict: "changes" },
      assumed,
    );
    expect(answer).toContain("receipts");
    expect(answer).toContain("assumptions");
  }, 120_000);

  test("a changes verdict records the change as an assumption", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    const changes = { verdict: "changes", note: "Send attachments." } as const;
    expect(await review({ ...changes, side: "make_change" })).toContain(
      "needs conflictQuestion",
    );
    expect(
      await review({
        ...changes,
        conflictQuestion: QUESTION,
        side: "keep_code",
      }),
    ).toContain("side is make_change");
    expect(await review(changes)).not.toContain("refused");
    expect(openAssumptions(root)).toEqual([]);
    const recorded = await review({
      ...changes,
      conflictQuestion: QUESTION,
      rollback: [attachmentCommit],
    });
    expect(recorded).toContain("assumptions");
    const [first] = openAssumptions(root);
    expect(first).toMatchObject({
      kind: "rule_change",
      side: "make_change",
      symbol: "serveDocument",
      recommendation: "Send attachments.",
    });
    // Reviewing again keeps the file the work started from.
    write("src/serve.ts", SERVE("attachment; a document"));
    await review({ ...changes, conflictQuestion: QUESTION });
    expect(openAssumptions(root)[0]?.baseFileHash).toBe(
      first?.baseFileHash as string,
    );
    git("add", "-A");
    const impact = await analyzeChangedFileImpact({
      workspaceRoot: root,
      staged: true,
      includeImpactDiagnostics: true,
    });
    const found = impact.impactDiagnostics.filter((each) =>
      each.id.startsWith("firm_edit"),
    );
    expect(found.map((each) => [each.id, each.blocking])).toEqual([
      ["firm_edit_assumed", false],
    ]);
  }, 120_000);

  test("a changes review of removed code records no work file", async () => {
    unlinkSync(path.join(root, "src/serve.ts"));
    await review({
      verdict: "changes",
      note: "Drop serving.",
      conflictQuestion: QUESTION,
    });
    expect(openAssumptions(root)[0]?.workFileHash).toBeUndefined();
  }, 120_000);

  test("signoff lists an assumption about no code", async () => {
    write(
      assumptionPath(ID, "rule_change") as string,
      serializeAssumption({
        version: 1,
        kind: "rule_change",
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        question: QUESTION,
        recommendation: "Keep it.",
        rollback: [],
        recordedAt: "2026-01-01",
      }),
    );
    const summary = await collectSignoffSummary(root, "working");
    expect(summary.assumptions?.[0]).not.toHaveProperty("code");
    expect(summary.assumptions?.[0]).not.toHaveProperty("took");
    const text = renderSignoffMarkdown(summary);
    expect(text).toContain("  - Recommendation: Keep it.\n  - Confirm: ");
  }, 120_000);

  test("an assumption with no commit subject names the commit alone", async () => {
    write(
      assumptionPath(ID, "rule_change", "src/serve.ts", "serve") as string,
      serializeAssumption({
        version: 1,
        kind: "rule_change",
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        question: QUESTION,
        recommendation: "Keep it.",
        rollback: [],
        recordedAt: "2026-01-01",
        sourceFile: "src/serve.ts",
        symbol: "serve",
        behaviourCommit: "abc1234",
      }),
    );
    const summary = await collectSignoffSummary(root, "working");
    expect(summary.assumptions?.[0]?.behaviourCommit).toBe("abc1234");
  }, 120_000);

  test("a signoff reminder waits only while nothing is open", () => {
    const session = {
      stateDir: path.join(root, ".kb/recovery/state"),
      sessionId: "w",
    };
    expect(claimStopDecisionNote(session, root)).toBeUndefined();
    markDecisionFlag(session, "requirement-recorded");
    expect(claimStopDecisionNote(session, root)).toContain("kibi signoff");
  });

  test("CI annotations go to stderr", () => {
    const stderr = spyOn(process.stderr, "write").mockImplementation(
      () => true,
    );
    try {
      reportOpenAssumptionsToCi(
        [{ rule: "open-assumption", description: "Which?" }],
        { GITHUB_ACTIONS: "true" },
      );
      expect(stderr.mock.calls.map(String).join("")).toContain(
        "::error title=Open assumption::Which?\n",
      );
    } finally {
      stderr.mockRestore();
    }
  });

  test("the guard command reads the refs Git pipes to pre-push", async () => {
    await review(assumed);
    const head = commit("chore: record the assumption");
    const errors = spyOn(console, "error").mockImplementation(() => {});
    const stdin = Object.getOwnPropertyDescriptor(process, "stdin");
    const cwd = process.cwd();
    process.chdir(root);
    const run = async (input: Readable & { isTTY?: boolean }) => {
      Object.defineProperty(process, "stdin", {
        configurable: true,
        value: input,
      });
      return assumptionGuardCommand("pre-push", ["origin"]);
    };
    try {
      expect(
        await run(
          Readable.from([
            `refs/heads/x ${git("rev-parse", head)} refs/heads/main ${"0".repeat(40)}\n`,
          ]),
        ),
      ).toEqual({ exitCode: 1 });
      expect(errors.mock.calls.join("\n")).toContain(QUESTION);
      // Run by hand, nothing is piped in and nothing is waited for.
      expect(
        await run(Object.assign(Readable.from([]), { isTTY: true })),
      ).toEqual({ exitCode: 0 });
    } finally {
      process.chdir(cwd);
      if (stdin) Object.defineProperty(process, "stdin", stdin);
      errors.mockRestore();
    }
  }, 120_000);
});
