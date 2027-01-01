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
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import {
  assumptionFileHash,
  assumptionPath,
  openAssumptions,
  pullRequestRefusal,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  CODE_CONTRADICTION_VERSION,
  codeContradictionPath,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import {
  codeOriginOf,
  contradictedCodeNote,
  describeCodeOrigin,
  editTouchesStatement,
} from "@getkibi/agent-core/code-drift";
import {
  claimStopDecisionNote,
  claimWaitingNote,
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
import {
  assumptionGuardCommand,
  assumptionGuardRefusal,
} from "../../src/commands/assumption-guard.js";
import { checkCommand } from "../../src/commands/check.js";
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
    expect(await review({ side: "keep_code" })).toContain(
      "needs conflictQuestion",
    );
    expect(
      await review({ side: "keep_code", conflictQuestion: "  " }),
    ).toContain("needs conflictQuestion");
    expect(await review({ conflictQuestion: QUESTION })).toContain("side");
    await review({ conflictQuestion: QUESTION, side: "make_change" }, true);
    expect(openAssumptions(root)).toEqual([]);
    const recorded = await review({
      conflictQuestion: QUESTION,
      side: "keep_code",
      rollback: [],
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
    expect(claimWaitingNote(session, root)).toContain(QUESTION);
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
    expect(claimWaitingNote(session, root)).toContain(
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
    write("src/serve.ts", SERVE("attachment; a header"));
    await review(assumed);
    const [before] = openAssumptions(root);
    expect(before?.baseFileHash).toBe(assumptionFileHash(SERVE("attachment")));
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
      rollback: [],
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

  test("the gate and the impact check say how to drop the uncommitted work", async () => {
    write("src/serve.ts", SERVE("attachment; a header"));
    await review(assumed);
    git("add", "-A");
    const restore = "git restore --source=HEAD --staged --worktree";
    const impact = await analyzeChangedFileImpact({
      workspaceRoot: root,
      staged: true,
      includeImpactDiagnostics: true,
    });
    expect(JSON.stringify(impact.impactDiagnostics)).toContain(restore);
    const cwd = process.cwd();
    const logs = spyOn(console, "log").mockImplementation(() => {});
    const errors = spyOn(console, "error").mockImplementation(() => {});
    process.chdir(root);
    try {
      const checked = await checkCommand({ staged: true, dryRun: true });
      expect(
        JSON.stringify([checked, logs.mock.calls, errors.mock.calls]),
      ).toContain(restore);
    } finally {
      process.chdir(cwd);
      logs.mockRestore();
      errors.mockRestore();
    }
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

  /** An open assumption written by hand, sorting where its path puts it. */
  const writeAssumption = (
    requirementId: string,
    kind: "rule_change" | "code_contradiction",
    sourceFile: string,
    symbol: string,
    extra: Record<string, unknown> = {},
  ) =>
    write(
      assumptionPath(requirementId, kind, sourceFile, symbol) as string,
      serializeAssumption({
        version: 1,
        kind,
        requirementId,
        statementHash: firmEditStatementHash(STATEMENT),
        question: QUESTION,
        recommendation: "Keep it.",
        rollback: [],
        recordedAt: "2026-01-01",
        sourceFile,
        symbol,
        ...extra,
      }),
    );

  test("only this symbol's contradiction assumption gives its commit", async () => {
    changeAfterRecord();
    write(
      ".kb/requirements/REQ-another.md",
      `---\nid: REQ-another\ntitle: Another\ntype: req\nstatus: open\n---\n\n${STATEMENT}\n`,
    );
    const origin = { behaviourCommit: "abc1234", side: "keep_code" };
    writeAssumption(ID, "rule_change", "src/serve.ts", "serveDocument", origin);
    writeAssumption(
      "REQ-another",
      "code_contradiction",
      "src/serve.ts",
      "serveDocument",
      origin,
    );
    writeAssumption(
      ID,
      "code_contradiction",
      "src/other.ts",
      "serveDocument",
      origin,
    );
    writeAssumption(ID, "code_contradiction", "src/serve.ts", "other", origin);
    expect(openAssumptions(root)).toHaveLength(4);
    expect(await review(assumed)).toContain("Nothing sets");
    writeAssumption(
      ID,
      "code_contradiction",
      "src/serve.ts",
      "serveDocument",
      origin,
    );
    expect(await review(assumed)).toContain("assumptions");
  }, 120_000);

  test("a review that keeps the rule records no rule change", async () => {
    changeAfterRecord();
    await review({
      verdict: "keeps",
      note: "Header.",
      conflictQuestion: QUESTION,
      side: "make_change",
    });
    expect(openAssumptions(root)).toEqual([]);
  }, 120_000);

  test("a rule-change assumption records exactly what was sent", async () => {
    const changes = {
      verdict: "changes",
      side: "make_change",
      note: "  Send attachments.  ",
    } as const;
    write("src/serve.ts", SERVE("attachment; document"));
    expect(await review({ ...changes, conflictQuestion: "   " })).toContain(
      "needs conflictQuestion",
    );
    // An assumption about other work sorts first and is not this one.
    writeAssumption(ID, "rule_change", "src/a.ts", "a", {
      baseFileHash: `sha256:${"0".repeat(64)}`,
    });
    const answer = JSON.parse(
      await review({ ...changes, conflictQuestion: `  ${QUESTION}  ` }),
    );
    const mine = () =>
      openAssumptions(root).find((each) => each.sourceFile === "src/serve.ts");
    const atHead = assumptionFileHash(SERVE("attachment"));
    expect(mine()).toMatchObject({
      question: QUESTION,
      recommendation: "Send attachments.",
      rollback: [],
      baseFileHash: atHead,
      workFileHash: assumptionFileHash(SERVE("attachment; document")),
    });
    expect(answer.structuredContent.assumptions).toEqual([
      expect.objectContaining({
        path: assumptionPath(
          ID,
          "rule_change",
          "src/serve.ts",
          "serveDocument",
        ),
        question: QUESTION,
      }),
    ]);
    const text = answer.content[0].text as string;
    expect(text).toContain("An assumption is yours");
    expect(text).not.toContain('A "changes" verdict keeps');
    // HEAD moved on; the file the work started from stays the first one.
    commit("fix: say the attachment is a document");
    write("src/serve.ts", SERVE("attachment; a document"));
    await review({ ...changes, conflictQuestion: QUESTION });
    expect(mine()?.baseFileHash).toBe(atHead);
  }, 120_000);

  test("a contradiction assumption lists itself with its path", async () => {
    const answer = JSON.parse(await review(assumed));
    expect(answer.structuredContent.assumptions).toEqual([
      expect.objectContaining({
        path: assumptionPath(
          ID,
          "code_contradiction",
          "src/serve.ts",
          "serveDocument",
        ),
        side: "keep_code",
        rollback: [],
      }),
    ]);
  }, 120_000);

  test("code that HEAD does not have records no file it started from", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    git("rm", "-q", "--cached", "src/serve.ts");
    git("commit", "-q", "-m", "chore: stop tracking the server");
    expect(
      await review({
        verdict: "changes",
        note: "Send attachments.",
        conflictQuestion: QUESTION,
      }),
    ).not.toContain("refused");
    const [open] = openAssumptions(root);
    expect(open?.baseFileHash).toBeUndefined();
    expect(open?.workFileHash).toBeDefined();
  }, 120_000);

  /** A record of the contradicted code, written by hand. */
  const writeContradiction = (
    sourceFile: string,
    symbol: string,
    extra: Record<string, unknown> = {},
  ) =>
    write(
      codeContradictionPath(ID, sourceFile, symbol) as string,
      serializeCodeContradiction({
        version: CODE_CONTRADICTION_VERSION,
        requirementId: ID,
        sourceFile,
        symbol,
        note: "Sends an attachment.",
        statementHash: firmEditStatementHash(STATEMENT),
        codeHash: "sha256:x",
        startLine: 1,
        endLine: 3,
        recordedAt: "2026-01-01",
        ...extra,
      }),
    );

  const OTHER = "export function other(): number {\n  return 1;\n}\n";

  test("only an open contradiction of this code is reason for an assumption", async () => {
    changeAfterRecord();
    writeContradiction("src/serve.ts", "other", {
      behaviourCommit: "abc1234",
    });
    writeContradiction("src/other.ts", "serveDocument", {
      behaviourCommit: "abc1234",
    });
    writeContradiction("src/serve.ts", "serveDocument", {
      confirmed: { quote: "It holds.", recordedAt: "2026-01-02" },
    });
    expect(await review(assumed)).toContain("Nothing sets");
  }, 120_000);

  test("a contradiction assumption takes the commit before the rule for its lines", async () => {
    write("src/serve.ts", `${SERVE("attachment; document")}${OTHER}`);
    commit("fix: say the attachment is a document");
    write(
      "src/serve.ts",
      `${SERVE("attachment; document")}${OTHER.replace("1", '"document"')}`,
    );
    commit("fix: return the document");
    writeContradiction("src/serve.ts", "serveDocument");
    expect(await review(assumed)).toContain("assumptions");
    expect(openAssumptions(root)[0]?.behaviourCommit).toBe(attachmentCommit);
  }, 120_000);

  test("an assumption already made keeps the commit's subject", async () => {
    changeAfterRecord();
    const recorded = async (extra: Record<string, unknown>) => {
      writeAssumption(
        ID,
        "code_contradiction",
        "src/serve.ts",
        "serveDocument",
        { behaviourCommit: "abc1234", side: "keep_code", ...extra },
      );
      expect(await review(assumed)).toContain("assumptions");
      return openAssumptions(root)[0]?.behaviourSubject;
    };
    expect(await recorded({ behaviourSubject: "fix: attach" })).toBe(
      "fix: attach",
    );
    expect(await recorded({})).toBe("");
  }, 120_000);

  test("an edit beside the symbol does not stop a keeps review", async () => {
    write(
      "src/serve.ts",
      `${SERVE("attachment")}export const document = "browser";\n`,
    );
    expect(await review({ verdict: "keeps", note: "Below." })).not.toContain(
      "refused",
    );
    // Inside it, a line that shares no word with the rule does not either.
    write(
      "src/serve.ts",
      SERVE("attachment").replace("{\n", "{\n  const x = 1;\n"),
    );
    expect(await review({ verdict: "keeps", note: "Spare." })).not.toContain(
      "refused",
    );
    // The same words inside it do, also where a line break is all that parts them.
    write(
      "src/serve.ts",
      SERVE("attachment").replace("{\n", "{\n  name as\ndocument;\n"),
    );
    expect(await review({ verdict: "keeps", note: "Inside." })).toContain(
      'verdict "assumption"',
    );
  }, 120_000);

  test("a symbol HEAD does not declare is judged by the whole file's history", async () => {
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-other\n    title: serveFile\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
    );
    write(
      "src/serve.ts",
      `${SERVE("attachment")}export function serveFile(): string {\n  return "inline document";\n}\n`,
    );
    expect(
      await review({ symbol: "serveFile", verdict: "keeps", note: "New." }),
    ).toContain('verdict "assumption"');
  }, 120_000);

  test("a new symbol's older lines in HEAD do not age a file committed with its rule", async () => {
    const late = "REQ-late";
    const extra =
      "export function sendRaw(): string {\n  return 'inline document';\n}\n";
    write("src/serve.ts", `${SERVE("attachment")}${extra}`);
    write(
      `.kb/requirements/${late}.md`,
      `---\nid: ${late}\ntitle: Late\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-plain\n    title: plain\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${late}\n`,
    );
    commit("feat: send raw documents, and the rule for it");
    // Added above the old code, so its lines are HEAD's older ones; the file
    // itself last changed with the record.
    write(
      "src/serve.ts",
      `export function plain(): string {\n  return "inline document";\n}\n${SERVE("attachment")}${extra}`,
    );
    expect(
      await review({
        requirementId: late,
        symbol: "plain",
        verdict: "keeps",
        note: "New.",
      }),
    ).not.toContain("refused");
  }, 120_000);

  test("a new symbol is compared with the whole file HEAD has", async () => {
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-plain\n    title: plain\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
    );
    write(
      "src/serve.ts",
      `${SERVE("attachment")}export function plain(): number {\n  return 1;\n}\n`,
    );
    expect(
      await review({ symbol: "plain", verdict: "keeps", note: "New." }),
    ).toContain('verdict "assumption"');
  }, 120_000);

  test("lines that point at older code in HEAD do not age the symbol", async () => {
    const late = "REQ-late";
    const older =
      "export function sendRaw(): string {\n  return 'inline document';\n}\n";
    write("src/serve.ts", `${SERVE("attachment")}${older}`);
    commit("feat: send raw documents");
    write(
      `.kb/requirements/${late}.md`,
      `---\nid: ${late}\ntitle: Late\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${late}\n`,
    );
    commit("docs: record the late rule");
    write("src/serve.ts", `${SERVE("attachment; document")}${older}`);
    commit("fix: say the attachment is a document");
    // Three lines added above: the symbol now sits where HEAD has sendRaw.
    write("src/serve.ts", `\n\n\n${SERVE("attachment; a document")}${older}`);
    expect(
      await review({ requirementId: late, verdict: "keeps", note: "Header." }),
    ).not.toContain("refused");
  }, 120_000);

  test("only a confirmation of this rule that names the commit answers the conflict", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    const confirmed = {
      quote: "Keep attachments.",
      conflictQuestion: `Should ${attachmentCommit} stay?`,
      recordedAt: "2026-01-02",
    };
    const keeps = () => review({ verdict: "keeps", note: "Header." });
    write(
      ".kb/requirements/REQ-another.md",
      `---\nid: REQ-another\ntitle: Another\ntype: req\nstatus: open\n---\n\n${STATEMENT}\n`,
    );
    writeAssumption("REQ-another", "rule_change", "src/serve.ts", "a", {
      confirmed,
    });
    writeAssumption(ID, "rule_change", "src/serve.ts", "b", {
      confirmed,
      statementHash: firmEditStatementHash("Another statement."),
    });
    writeAssumption(ID, "rule_change", "src/serve.ts", "c", {
      confirmed: { quote: "Yes.", recordedAt: "2026-01-02" },
    });
    expect(await keeps()).toContain('verdict "assumption"');
    writeAssumption(ID, "rule_change", "src/serve.ts", "d", { confirmed });
    expect(await keeps()).not.toContain("refused");
  }, 120_000);

  test("holds confirms the assumption along with the contradiction", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    await review(assumed);
    writeContradiction("src/serve.ts", "serveDocument");
    await review({
      verdict: "holds",
      conflictQuestion: `Should ${attachmentCommit} stay?`,
      requestQuote: "Yes, keep attachments; the rule still holds.",
    });
    const file = assumptionPath(
      ID,
      "code_contradiction",
      "src/serve.ts",
      "serveDocument",
    ) as string;
    expect(readFileSync(path.join(root, file), "utf8")).toContain(
      "Yes, keep attachments",
    );
  }, 120_000);

  /** A call's text and structured answer, as a host reads them. */
  const answerOf = async (extra: Partial<FirmEditReviewEntry>) => {
    const raw = await review(extra);
    expect(raw).not.toStartWith("refused");
    const answer = JSON.parse(raw);
    expect(answer.content[0].text).not.toContain("Stryker was here");
    return {
      text: answer.content[0].text as string,
      structured: answer.structuredContent as {
        receipts: unknown[];
        assumptions: Record<string, unknown>[];
      },
    };
  };

  test("the answer names contradicted code only where Git knows it", async () => {
    const contradicted = {
      verdict: "contradicted",
      note: "Sends an attachment.",
    } as const;
    expect((await answerOf(contradicted)).text).toContain(
      "The contradicted code: serveDocument in src/serve.ts",
    );
    write(
      "src/fresh.ts",
      "export function fresh(): number {\n  return 1;\n}\n",
    );
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n  - id: SYM-fresh\n    title: fresh\n    sourceFile: src/fresh.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
    );
    const unknown = await answerOf({
      ...contradicted,
      sourceFile: "src/fresh.ts",
      symbol: "fresh",
    });
    expect(unknown.text).not.toContain("The contradicted code");
    const changes = await answerOf({ verdict: "changes", note: "Inline." });
    expect(changes.text).not.toContain("The contradicted code");
  }, 120_000);

  test("an assumption about contested code records exactly what was sent", async () => {
    write("src/serve.ts", SERVE("attachment; document"));
    const { structured } = await answerOf({
      ...assumed,
      note: "  Keep them.  ",
      rollback: [],
    });
    expect(structured.receipts).toEqual([]);
    expect(structured.assumptions[0]).toMatchObject({
      recommendation: "Keep them.",
      rollback: [],
      baseFileHash: assumptionFileHash(SERVE("attachment")),
    });
  }, 120_000);

  /** The assumption a dry-run rule change would record, as the call returns it. */
  const plannedChange = async (
    verdict: "changes" | "assumption" = "changes",
  ) => {
    const result = await executeReviewFirmEdit(
      {
        reviews: [
          {
            requirementId: ID,
            sourceFile: "src/serve.ts",
            symbol: "serveDocument",
            verdict,
            ...(verdict === "assumption" ? { side: "keep_code" as const } : {}),
            note: "Drop serving.",
            conflictQuestion: QUESTION,
            rollback: [],
          },
        ],
        dryRun: true,
      },
      { workspaceRoot: root } as OperationContext,
      REVIEW_FIRM_EDIT_DEPS,
    );
    const [assumption] = (
      result.structuredContent as { assumptions: Record<string, unknown>[] }
    ).assumptions;
    return assumption as Record<string, unknown>;
  };

  test("a rule change answers with its rollback and only the files there are", async () => {
    unlinkSync(path.join(root, "src/serve.ts"));
    const removed = await plannedChange();
    expect(removed.rollback).toEqual([]);
    expect(removed).not.toHaveProperty("workFileHash");
    git("rm", "-q", "--cached", "src/serve.ts");
    git("commit", "-q", "-m", "chore: stop tracking the server");
    write("src/serve.ts", SERVE("attachment; document"));
    const untracked = await plannedChange();
    expect(untracked).not.toHaveProperty("baseFileHash");
    expect(untracked).toHaveProperty("workFileHash");
  }, 120_000);

  test("an assumption about code HEAD lacks records no starting file", async () => {
    writeContradiction("src/serve.ts", "serveDocument");
    git("rm", "-q", "--cached", "src/serve.ts");
    git("commit", "-q", "-m", "chore: stop tracking the server");
    const untracked = await plannedChange("assumption");
    expect(untracked).not.toHaveProperty("baseFileHash");
    expect(untracked).toHaveProperty("workFileHash");
  }, 120_000);

  test("a call with a doubt says nothing of its other reviews' code", async () => {
    write("src/serve.ts", `${SERVE("attachment")}export const other = 1;\n`);
    write(
      ".kb/symbols.yaml",
      `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n  - id: SYM-other\n    title: other\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
    );
    const answer = await reviewAll(
      { verdict: "contradicted" },
      { symbol: "other", verdict: "changes" },
    );
    expect(answer).toContain("The contradicted code: serveDocument");
    expect(answer).not.toContain("Stryker was here");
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

/** The exit code of the commit gate over what is staged now. */
async function staged(): Promise<{ exit: number; said: string }> {
  git("add", "-A");
  const cwd = process.cwd();
  const said: string[] = [];
  const log = spyOn(console, "log").mockImplementation((...args) => {
    said.push(args.join(" "));
  });
  const error = spyOn(console, "error").mockImplementation((...args) => {
    said.push(args.join(" "));
  });
  process.chdir(root);
  try {
    const result = await checkCommand({ staged: true });
    return { exit: result.exitCode, said: said.join("\n") };
  } finally {
    process.chdir(cwd);
    log.mockRestore();
    error.mockRestore();
  }
}

describe("contradicted code that no commit holds yet", () => {
  beforeAll(olderThanItsRule);

  test("passes the commit gate on an assumption, which then reverts the work", async () => {
    write("src/new.ts", SERVE("attachment"));
    write(
      ".kb/symbols.yaml",
      readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8").replace(
        "sourceFile: src/serve.ts",
        "sourceFile: src/new.ts",
      ),
    );
    const place = { sourceFile: "src/new.ts" };
    expect(
      await review({
        ...place,
        verdict: "contradicted",
        note: "New documents are sent as attachments.",
      }),
    ).not.toContain("refused");
    const blocked = await staged();
    expect(blocked.said).toContain("[ERROR firm_requirement_contradicted]");
    expect(blocked.exit).toBe(1);

    const assumed = {
      ...place,
      side: "keep_code" as const,
      conflictQuestion: QUESTION,
    };
    expect(await review(assumed)).not.toContain("refused");
    const [open] = openAssumptions(root);
    expect(open?.behaviourCommit).toBeUndefined();
    // The file as it is now is kept, so undoing drops only what comes later.
    const blob = open?.snapshotBlob as string;
    expect(git("cat-file", "blob", blob)).toBe(SERVE("attachment").trim());
    expect(open?.baseFileHash).toBe(assumptionFileHash(SERVE("attachment")));
    expect(open?.undo).toBe(
      "src/new.ts is as it was when the assumption was recorded, which is all Kibi kept: take out by hand anything of the work that was already in it",
    );
    write("src/new.ts", SERVE("inline"));
    expect(openAssumptions(root)[0]?.undo).toContain(
      `git cat-file blob ${blob} > src/new.ts`,
    );
    write("src/new.ts", SERVE("attachment"));
    const passed = await staged();
    // The finding now only warns; what else blocks here is not about it.
    expect(passed.said).toContain("[WARNING firm_requirement_contradicted]");
    expect(passed.said).not.toContain("[ERROR firm_requirement_contradicted]");

    const work = commit("feat: send new documents as attachments");
    // Recorded again, it still names no commit behind the code and keeps the
    // first copy of the file.
    expect(await review(assumed)).not.toContain("refused");
    const [committed] = openAssumptions(root);
    expect(committed?.behaviourCommit).toBeUndefined();
    expect(committed?.behaviourSubject).toBeUndefined();
    expect(committed?.snapshotBlob).toBe(blob);
    // A revert would also delete what the file held before the commit.
    expect(committed?.undo).toContain(`do not git revert ${work}`);
    expect(committed?.undo).toContain("take out by hand");

    // Later work is undone to the copy. The copy was committed as the work,
    // so putting it back answers nothing.
    write("src/new.ts", SERVE("inline"));
    commit("feat: send them inline after all");
    const [moved] = openAssumptions(root);
    expect(moved?.undo).toContain(`git cat-file blob ${blob} > src/new.ts`);
    expect(moved?.undo).not.toContain("then git revert");
    execFileSync("sh", ["-c", `git cat-file blob ${blob} > src/new.ts`], {
      cwd: root,
    });
    commit("revert: back to the copy");
    expect(openAssumptions(root)).toHaveLength(1);
    // Once nothing contradicts the code, it cannot be recorded again.
    rmSync(
      path.join(
        root,
        codeContradictionPath(ID, "src/new.ts", "serveDocument") as string,
      ),
    );
    expect(await review(assumed)).toContain("Nothing sets");
  }, 240_000);

  test("stays open and refuses the pull request when Kibi's copy is put back", async () => {
    olderThanItsRule();
    const place = { sourceFile: "src/new.ts" };
    write("src/new.ts", SERVE("attachment"));
    write(
      ".kb/symbols.yaml",
      readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8").replace(
        "sourceFile: src/serve.ts",
        "sourceFile: src/new.ts",
      ),
    );
    await review({ ...place, verdict: "contradicted", note: "Attachments." });
    expect(
      await review({
        ...place,
        side: "keep_code" as const,
        conflictQuestion: QUESTION,
      }),
    ).not.toContain("refused");
    const blob = openAssumptions(root)[0]?.snapshotBlob as string;
    const refused = () => {
      expect(openAssumptions(root)).toHaveLength(1);
      expect(
        pullRequestRefusal(root, "Bash", { command: "gh pr create --fill" }),
      ).toContain(QUESTION);
    };
    write("src/new.ts", SERVE("inline"));
    commit("feat: send them inline after all");
    // The copy holds the code the assumption is about, committed or not.
    execFileSync("sh", ["-c", `git cat-file blob ${blob} > src/new.ts`], {
      cwd: root,
    });
    refused();
    const restored = commit("revert: back to the copy");
    refused();
    // The push guard reads the pushed commit the same way.
    expect(
      assumptionGuardRefusal(root, "pre-push", {
        args: ["origin"],
        input: `refs/heads/x ${git("rev-parse", restored)} refs/heads/main ${"0".repeat(40)}\n`,
      }),
    ).toContain(QUESTION);
  }, 240_000);

  /** The work's copy is W1, uncommitted, in a file no commit holds yet. */
  describe("reverting commits of work taken with a kept copy", () => {
    const header = (limit: number) =>
      `export const limit = ${limit};\n// one\n// two\n// three\n`;
    const W1 = `${header(1)}${SERVE("attachment")}`;
    const place = { sourceFile: "src/new.ts" };
    const commitFile = (message: string) => {
      git("add", "src/new.ts");
      git("commit", "-q", "-m", message);
    };
    const refusal = () =>
      pullRequestRefusal(root, "Bash", { command: "gh pr create --fill" });
    const pushed = () => {
      git("add", "-A", ".kb");
      git("commit", "-q", "-m", "chore: keep the records");
      return (
        assumptionGuardRefusal(root, "pre-push", {
          args: ["origin"],
          input: `refs/heads/x ${git("rev-parse", "HEAD")} refs/heads/main ${"0".repeat(40)}\n`,
        }) ?? ""
      );
    };

    beforeEach(async () => {
      olderThanItsRule();
      write(
        ".kb/symbols.yaml",
        readFileSync(path.join(root, ".kb/symbols.yaml"), "utf8").replace(
          "sourceFile: src/serve.ts",
          "sourceFile: src/new.ts",
        ),
      );
      write("src/new.ts", W1);
      await review({ ...place, verdict: "contradicted", note: "Attached." });
      expect(
        await review({
          ...place,
          side: "keep_code" as const,
          conflictQuestion: QUESTION,
        }),
      ).not.toContain("refused");
      expect(openAssumptions(root)[0]?.snapshotBlob).toMatch(/^[0-9a-f]{40}$/);
      expect(refusal()).toContain(
        "putting the copy back does not close the assumption",
      );
    }, 240_000);

    const together = () => {
      write("src/new.ts", `${header(2)}${SERVE("attachment")}`);
      commitFile("feat: attach them, and raise the limit");
      git("revert", "--no-edit", "HEAD");
    };

    test("closes when all of it was committed and is reverted", () => {
      together();
      expect(openAssumptions(root)).toHaveLength(0);
      expect(refusal()).toBeUndefined();
      expect(pushed()).not.toContain(QUESTION);
    }, 240_000);

    test("stays open when only the later part was committed and is reverted", () => {
      write("src/new.ts", header(2));
      commitFile("feat: raise the limit");
      git("revert", "--no-edit", "HEAD");
      write("src/new.ts", W1);
      expect(openAssumptions(root)).toHaveLength(1);
      expect(refusal()).toContain(QUESTION);
      expect(pushed()).toContain(QUESTION);
    }, 240_000);

    test("stays open when a line of the copy is found elsewhere", () => {
      together();
      write(
        "src/new.ts",
        SERVE("attachment").replace("serveDocument", "serveCopy"),
      );
      expect(openAssumptions(root)).toHaveLength(1);
      expect(refusal()).toContain(QUESTION);
    }, 240_000);
  });
});
