/**
 * A contradiction the agent recorded with its question for the person: where
 * the question is shown, which commit is named for the old behaviour, and
 * where each host's stop puts it.
 */
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  CODE_CONTRADICTION_VERSION,
  codeContradictionPath,
  parseCodeContradiction,
  readCodeContradictions,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import { contradictedCodeNote } from "@getkibi/agent-core/code-drift";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import { readEntitySummary } from "../../../agent-core/src/knowledge-index.js";
import { runHook as antigravityHook } from "../../../antigravity/src/hook-runner.js";
import { runHook as claudeHook } from "../../../claude/src/hook-runner.js";
import { runHook as codexHook } from "../../../codex/src/hook-runner.js";
import { runHook as agentPluginHook } from "../../../cursor/src/agent-plugin-hook-runner.js";
import { runHook as cursorHook } from "../../../cursor/src/hook-runner.js";
import { KibiSession } from "../../../dsh/src/session.js";
import { gateway } from "../../../openclaw/tests/fixtures.js";
import { createDecisionHooks } from "../../../opencode/src/decision-hooks.js";
import { createPiHarness } from "../../../pi/tests/harness.js";
import { runHook as zcodeHook } from "../../../zcode/src/hook-runner.js";
import { checkCommand } from "../../src/commands/check.js";
import { collectFirmRequirementContradictedViolations } from "../../src/public/operations/code-contradictions.js";
import {
  type FirmEditReviewEntry,
  REVIEW_FIRM_EDIT_DEPS,
  executeReviewFirmEdit,
} from "../../src/public/operations/firm-edit-review.js";
import type { OperationContext } from "../../src/public/operations/types.js";
import { collectSignoffSummary } from "../../src/signoff/collect.js";
import { renderSignoffHtml } from "../../src/signoff/html.js";
import { renderSignoffMarkdown } from "../../src/signoff/markdown.js";
import {
  captureIo,
  restoreWorkspaceCwd,
  withCwd,
} from "../helpers/in-process-workspace.js";

const ID = "REQ-no-redirects";
const STATEMENT = "Webhooks never follow redirects.";
const QUESTION = "Should deliveries follow redirects after all?";
const FILE = "src/webhooks.ts";
const SOURCE = (mode: string) =>
  `export function deliver(url: string) {\n  return fetch(url, { redirect: "${mode}" });\n}\n`;

let root: string;
let oldCommit: string;
const temporary: string[] = [];

function temp(prefix: string): string {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));
  temporary.push(dir);
  return dir;
}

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
): Promise<{ text: string; structured: Record<string, unknown> }> {
  const entry = {
    requirementId: ID,
    sourceFile: FILE,
    symbol: "deliver",
    verdict: "contradicted",
    note: "The code sends redirect manual.",
    statementVersion: firmEditStatementVersion(STATEMENT),
    ...extra,
  } as FirmEditReviewEntry;
  const result = await executeReviewFirmEdit(
    { reviews: [entry] },
    { workspaceRoot: root } as OperationContext,
    {
      ...REVIEW_FIRM_EDIT_DEPS,
      changedGate: async () => ({
        exitCode: 0,
        stdout: JSON.stringify({ structuredContent: { messages: [] } }),
      }),
    },
  );
  return {
    text: (result.content[0] as { text: string }).text,
    structured: result.structuredContent as Record<string, unknown>,
  };
}

const record = () => readCodeContradictions(root, ID)[0];

beforeAll(async () => {
  root = temp("kibi-contradiction-surfaces-");
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write(FILE, SOURCE("follow"));
  commit("add webhook delivery");
  write(FILE, SOURCE("manual"));
  oldCommit = commit("stop following webhook redirects");
  write(".kb/manifest.json", "{}\n");
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: No redirects\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\norigin:\n  kind: human\n  ref: never follow redirects\n  recorded_at: '2026-10-01T00:00:00Z'\n---\n\n${STATEMENT}\n`,
  );
  write(
    ".kb/symbols.yaml",
    `symbols:\n  - id: SYM-deliver\n    title: deliver\n    sourceFile: ${FILE}\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
  );
  commit("record the redirect rule");
}, 120_000);

afterAll(() => {
  for (const dir of temporary.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

describe("a contradicted review with a question", () => {
  test("stores the question and the commit behind the code", async () => {
    const answered = await review({ conflictQuestion: `  ${QUESTION}  ` });
    expect(answered.text).not.toContain("ignored");
    expect(answered.text).toContain(QUESTION);
    expect(record()).toMatchObject({
      conflictQuestion: QUESTION,
      behaviourCommit: oldCommit,
      behaviourSubject: "stop following webhook redirects",
    });
    expect(JSON.stringify(answered.structured.contradictions)).toContain(
      QUESTION,
    );
    // Recording it again without a question keeps the one asked.
    await review({});
    expect(record()?.conflictQuestion).toBe(QUESTION);
    expect(record()?.behaviourCommit).toBe(oldCommit);
  }, 120_000);

  test("names the old commit after the agent commits its own edit", () => {
    const naming = `${oldCommit} "stop following webhook redirects"`;
    const open = record() as NonNullable<ReturnType<typeof record>>;
    expect(contradictedCodeNote(root, open)).toBe(
      ` (current behaviour from ${naming})`,
    );
    write(FILE, SOURCE("follow"));
    commit("follow webhook redirects");
    expect(contradictedCodeNote(root, open)).toBe(
      ` (contradicted behaviour from ${naming})`,
    );
    const [finding] = collectFirmRequirementContradictedViolations(
      new Set(["firm-requirement-contradicted"]),
      root,
    );
    expect(finding?.description).toContain(naming);
    expect(finding?.description).toContain(QUESTION);
    expect(finding?.description).not.toContain('follow webhook redirects"): T');
    expect(JSON.stringify(finding?.evidence)).toContain(QUESTION);
  }, 120_000);

  test("shows the question wherever the requirement is in doubt", async () => {
    expect(readEntitySummary(root, ID).contradicted?.conflictQuestion).toBe(
      QUESTION,
    );
    await expect(review({ verdict: "keeps", note: "Kept." })).rejects.toThrow(
      QUESTION,
    );
  }, 120_000);

  test("signoff lists it before the requirements, not as nothing to see", async () => {
    const summary = await collectSignoffSummary(root, "working");
    expect(summary.contradictions).toEqual([
      {
        requirement: ID,
        code: `deliver in ${FILE}`,
        note: "The code sends redirect manual.",
        behaviourCommit: `${oldCommit} "stop following webhook redirects"`,
        question: QUESTION,
        confirm: expect.stringContaining('"holds" verdict'),
      },
    ]);
    const markdown = renderSignoffMarkdown(summary);
    expect(markdown).toContain("## Requirements signoff: 1 open contradiction");
    expect(markdown.indexOf("### ")).toBe(
      markdown.indexOf("### Contradictions waiting for you (1)"),
    );
    expect(markdown).toContain(QUESTION);
    expect(renderSignoffHtml(summary)).toContain(QUESTION);
  }, 120_000);
});

/** A copy of the workspace's knowledge in a fresh tree, with one open record. */
function hostWorkspace(): string {
  const host = temp("kibi-contradiction-host-");
  for (const file of [
    ".kb/manifest.json",
    ".kb/symbols.yaml",
    `.kb/requirements/${ID}.md`,
    FILE,
  ]) {
    mkdirSync(path.dirname(path.join(host, file)), { recursive: true });
    writeFileSync(path.join(host, file), readFileSync(path.join(root, file)));
  }
  const recordPath = codeContradictionPath(ID, FILE, "deliver") as string;
  mkdirSync(path.dirname(path.join(host, recordPath)), { recursive: true });
  const stored = parseCodeContradiction(
    readFileSync(path.join(root, recordPath), "utf8"),
  );
  writeFileSync(
    path.join(host, recordPath),
    serializeCodeContradiction({
      ...(stored as NonNullable<typeof stored>),
      version: CODE_CONTRADICTION_VERSION,
    }),
  );
  return host;
}

const WAITING = "Kibi: the person has not decided something";
const CAPTURE = "recorded nothing in the knowledge base";

/** The waiting note, with its question, comes before the capture reminder. */
function questionLeads(text: string): void {
  expect(text).toContain(QUESTION);
  expect(text).toContain(CAPTURE);
  expect(text.indexOf(WAITING)).toBeLessThan(text.indexOf(CAPTURE));
}

const SECOND = "Should resends follow them too?";

/** A second contradiction, found after the session heard of the first. */
function addSecond(host: string): void {
  const stored = parseCodeContradiction(
    readFileSync(
      path.join(host, codeContradictionPath(ID, FILE, "deliver") as string),
      "utf8",
    ),
  ) as NonNullable<ReturnType<typeof parseCodeContradiction>>;
  writeFileSync(
    path.join(host, codeContradictionPath(ID, FILE, "resend") as string),
    serializeCodeContradiction({
      ...stored,
      symbol: "resend",
      conflictQuestion: SECOND,
    }),
  );
}

/**
 * The stops that follow the first: nothing new, then a second contradiction,
 * then nothing new again.
 */
async function saysWhatChanged(
  host: string,
  stop: () => unknown,
): Promise<void> {
  const said = async () => JSON.stringify((await stop()) ?? "");
  expect(await said()).not.toContain(WAITING);
  addSecond(host);
  const next = await said();
  expect(next).toContain(WAITING);
  expect(next).toContain(QUESTION);
  expect(next).toContain(SECOND);
  expect(await said()).not.toContain(WAITING);
}

describe("the first stop after a source edit", () => {
  const edited = (host: string) => ({
    cwd: host,
    tool_name: "Edit",
    tool_use_id: "t1",
    tool_input: {
      file_path: path.join(host, FILE),
      old_string: "manual",
      new_string: "follow",
    },
    tool_response: {},
  });

  test("Claude Code, Codex and ZCode say the question first", async () => {
    for (const hook of [claudeHook, codexHook, zcodeHook]) {
      const host = hostWorkspace();
      const env = { pluginData: temp("kibi-contradiction-data-") };
      await hook(
        { ...edited(host), hook_event_name: "PostToolUse", session_id: "s" },
        env,
      );
      const stop = () =>
        hook({ cwd: host, hook_event_name: "Stop", session_id: "s" }, env);
      questionLeads(JSON.stringify(await stop()));
      await saysWhatChanged(host, stop);
    }
  }, 120_000);

  test("Cursor says the question first", async () => {
    const host = hostWorkspace();
    const env = { pluginData: temp("kibi-contradiction-data-") };
    const call = { workspace_roots: [host], conversation_id: "u", cwd: host };
    await cursorHook(
      {
        ...call,
        hook_event_name: "postToolUse",
        tool_name: "Write",
        tool_input: { path: path.join(host, FILE) },
      },
      env,
    );
    const stop = () =>
      cursorHook(
        {
          ...call,
          hook_event_name: "stop",
          status: "completed",
          loop_count: 0,
        },
        env,
      );
    questionLeads(JSON.stringify(await stop()));
    await saysWhatChanged(host, stop);
  }, 120_000);

  test("Antigravity says the question first", async () => {
    const host = hostWorkspace();
    const env = { pluginData: temp("kibi-contradiction-data-") };
    const call = { cwd: host, workspacePaths: [host], conversationId: "a" };
    await antigravityHook(
      {
        ...call,
        hookEventName: "PostToolUse",
        toolCall: {
          id: "t",
          name: "write_to_file",
          args: { TargetFile: path.join(host, FILE) },
        },
      },
      env,
    );
    const stop = () => antigravityHook({ ...call, hookEventName: "Stop" }, env);
    questionLeads(JSON.stringify(await stop()));
    await saysWhatChanged(host, stop);
  }, 120_000);

  test("the portable Agent Plugin says the question first", async () => {
    const host = hostWorkspace();
    const env = {
      env: { PLUGIN_DATA: temp("kibi-contradiction-data-") },
    };
    const call = { cwd: host, session_id: "p" };
    await agentPluginHook(
      {
        ...call,
        hook_event_name: "PostToolUse",
        tool_use_id: "t",
        tool_name: "client-native",
        tool_input: {},
        tool_result: "native",
        tool_profile: {
          name: "file.modify",
          input: {
            operations: [{ kind: "edit", path: path.join(host, FILE) }],
          },
          result: {},
        },
      },
      env,
    );
    const stop = () =>
      agentPluginHook({ ...call, hook_event_name: "Stop" }, env);
    questionLeads(JSON.stringify(await stop()));
    await saysWhatChanged(host, stop);
  }, 120_000);

  test("OpenCode says the question first", async () => {
    const host = hostWorkspace();
    const prompts: string[] = [];
    const hooks = createDecisionHooks({
      workspaceRoot: host,
      stateRoot: temp("kibi-contradiction-data-"),
      env: {},
      prompt: async (_sessionId, text) => {
        prompts.push(text);
      },
    });
    hooks.afterTool("write", "s", { filePath: path.join(host, FILE) });
    const stop = async () => {
      prompts.length = 0;
      await hooks.sessionIdle("s");
      return prompts.join("\n");
    };
    questionLeads(await stop());
    await saysWhatChanged(host, stop);
  }, 120_000);

  test("Pi says the question first", async () => {
    const host = hostWorkspace();
    const pi = createPiHarness({
      cwd: host,
      stateRoot: temp("kibi-contradiction-data-"),
      env: {},
    });
    await pi.start();
    await pi.tool("edit", { path: FILE });
    questionLeads(JSON.stringify(await pi.settle()));
    // The run that reminder starts settles without another.
    await pi.settle();
    await saysWhatChanged(host, async () => {
      const added = await pi.settle();
      if (added !== undefined) await pi.settle();
      return added;
    });
  }, 120_000);

  test("DeepSeek Harness says the question first", async () => {
    const host = hostWorkspace();
    const session = new KibiSession({
      workspaceRoot: host,
      sessionId: "d",
      stateDir: temp("kibi-contradiction-data-"),
      env: {},
    });
    session.afterTool("edit", { file_path: FILE }, { failed: false }, host);
    // Nothing changed yet, and the stop has not spoken.
    expect(session.waitingNote()).toBeUndefined();
    questionLeads(session.stopReminder() ?? "");
    // The one reminder is spent, so a changed set comes with the next prompt.
    await saysWhatChanged(host, () => session.waitingNote());
    expect(session.stopReminder()).toBeUndefined();
  }, 120_000);

  test("OpenClaw puts the question before the turn ends and keeps it owed", async () => {
    const host = hostWorkspace();
    const claw = gateway();
    claw.call("edit", { path: path.join(host, FILE) });
    const reason = claw.finalize()?.reason ?? "";
    expect(reason).toContain(QUESTION);
    expect(reason.indexOf(WAITING)).toBeLessThan(
      reason.indexOf("without a Kibi impact check"),
    );
    expect(claw.prompt()?.appendContext).toContain(QUESTION);
    await saysWhatChanged(host, () => claw.finalize()?.reason);
  }, 120_000);
});

describe("a later reminder while the choice is open", () => {
  /**
   * A stop with nothing else to say, then silence, then an edit: the stop that
   * asks about the edit says the open choice and its question first.
   */
  async function leadsAgain(
    stop: () => unknown,
    edit: () => unknown,
    reminder = "kb_record",
  ): Promise<void> {
    const said = async () => JSON.stringify((await stop()) ?? "");
    expect(await said()).toContain(QUESTION);
    expect(await said()).not.toContain(WAITING);
    await edit();
    const next = await said();
    expect(next).toContain(QUESTION);
    expect(next).toContain(reminder);
    expect(next.indexOf(WAITING)).toBeGreaterThanOrEqual(0);
    expect(next.indexOf(WAITING)).toBeLessThan(next.indexOf(reminder));
  }

  const written = (host: string) => ({
    cwd: host,
    tool_name: "Edit",
    tool_use_id: "t1",
    tool_input: {
      file_path: path.join(host, FILE),
      old_string: "manual",
      new_string: "follow",
    },
    tool_response: {},
  });

  test("leads it in Claude Code, Codex and ZCode", async () => {
    for (const hook of [claudeHook, codexHook, zcodeHook]) {
      const host = hostWorkspace();
      const env = { pluginData: temp("kibi-contradiction-data-") };
      await leadsAgain(
        () =>
          hook({ cwd: host, hook_event_name: "Stop", session_id: "s" }, env),
        () =>
          hook(
            {
              ...written(host),
              hook_event_name: "PostToolUse",
              session_id: "s",
            },
            env,
          ),
      );
    }
  }, 120_000);

  test("leads it in Cursor", async () => {
    const host = hostWorkspace();
    const env = { pluginData: temp("kibi-contradiction-data-") };
    const call = { workspace_roots: [host], conversation_id: "u", cwd: host };
    await leadsAgain(
      () =>
        cursorHook(
          {
            ...call,
            hook_event_name: "stop",
            status: "completed",
            loop_count: 0,
          },
          env,
        ),
      () =>
        cursorHook(
          {
            ...call,
            hook_event_name: "postToolUse",
            tool_name: "Write",
            tool_input: { path: path.join(host, FILE) },
          },
          env,
        ),
    );
  }, 120_000);

  test("leads it in Antigravity", async () => {
    const host = hostWorkspace();
    const env = { pluginData: temp("kibi-contradiction-data-") };
    const call = { cwd: host, workspacePaths: [host], conversationId: "a" };
    await leadsAgain(
      () => antigravityHook({ ...call, hookEventName: "Stop" }, env),
      () =>
        antigravityHook(
          {
            ...call,
            hookEventName: "PostToolUse",
            toolCall: {
              id: "t",
              name: "write_to_file",
              args: { TargetFile: path.join(host, FILE) },
            },
          },
          env,
        ),
    );
  }, 120_000);

  test("leads it in the portable Agent Plugin", async () => {
    const host = hostWorkspace();
    const env = { env: { PLUGIN_DATA: temp("kibi-contradiction-data-") } };
    const call = { cwd: host, session_id: "p" };
    await leadsAgain(
      () => agentPluginHook({ ...call, hook_event_name: "Stop" }, env),
      () =>
        agentPluginHook(
          {
            ...call,
            hook_event_name: "PostToolUse",
            tool_use_id: "t",
            tool_name: "client-native",
            tool_input: {},
            tool_result: "native",
            tool_profile: {
              name: "file.modify",
              input: {
                operations: [{ kind: "edit", path: path.join(host, FILE) }],
              },
              result: {},
            },
          },
          env,
        ),
    );
  }, 120_000);

  test("leads it in OpenCode", async () => {
    const host = hostWorkspace();
    const prompts: string[] = [];
    const hooks = createDecisionHooks({
      workspaceRoot: host,
      stateRoot: temp("kibi-contradiction-data-"),
      env: {},
      prompt: async (_sessionId, text) => {
        prompts.push(text);
      },
    });
    await leadsAgain(
      async () => {
        prompts.length = 0;
        await hooks.sessionIdle("s");
        return prompts.join("\n");
      },
      () => hooks.afterTool("write", "s", { filePath: path.join(host, FILE) }),
    );
  }, 120_000);

  test("leads it in Pi", async () => {
    const host = hostWorkspace();
    const pi = createPiHarness({
      cwd: host,
      stateRoot: temp("kibi-contradiction-data-"),
      env: {},
    });
    await pi.start();
    await leadsAgain(
      async () => {
        const added = await pi.settle();
        if (added !== undefined) await pi.settle();
        return added;
      },
      () => pi.tool("edit", { path: FILE }),
    );
  }, 120_000);

  test("leads DeepSeek Harness's one reminder", async () => {
    const host = hostWorkspace();
    const session = new KibiSession({
      workspaceRoot: host,
      sessionId: "d",
      stateDir: temp("kibi-contradiction-data-"),
      env: {},
    });
    session.afterTool("edit", { file_path: FILE }, { failed: false }, host);
    const reminder = session.stopReminder() ?? "";
    expect(reminder).toContain(QUESTION);
    expect(reminder.indexOf(WAITING)).toBeLessThan(
      reminder.indexOf("kb_record"),
    );
  }, 120_000);

  test("leads it in OpenClaw", async () => {
    const host = hostWorkspace();
    const claw = gateway();
    // Heard with a first edit, the choice is unchanged at the next reminder.
    claw.call("edit", { path: path.join(host, FILE) });
    expect(claw.finalize()?.reason).toContain(QUESTION);
    writeFileSync(path.join(host, "src/other.ts"), "export const a = 1;\n");
    claw.call("edit", { path: path.join(host, "src/other.ts") });
    const next = claw.finalize()?.reason ?? "";
    expect(next).toContain(QUESTION);
    expect(next.indexOf(WAITING)).toBeLessThan(
      next.indexOf("without a Kibi impact check"),
    );
  }, 120_000);
});

describe("a record without a question", () => {
  /** A host copy whose record predates the question and the commit fields. */
  function legacyWorkspace(): string {
    const host = hostWorkspace();
    const file = path.join(
      host,
      codeContradictionPath(ID, FILE, "deliver") as string,
    );
    const stored = parseCodeContradiction(readFileSync(file, "utf8"));
    const {
      conflictQuestion: _question,
      behaviourCommit: _commit,
      behaviourSubject: _subject,
      ...legacy
    } = stored as NonNullable<typeof stored>;
    writeFileSync(file, serializeCodeContradiction(legacy));
    return host;
  }

  test("is still listed, with no question or commit to show", async () => {
    const host = legacyWorkspace();
    expect(
      readEntitySummary(host, ID).contradicted?.conflictQuestion,
    ).toBeUndefined();
    const summary = await collectSignoffSummary(host, "working");
    expect(summary.contradictions).toEqual([
      {
        requirement: ID,
        code: `deliver in ${FILE}`,
        note: "The code sends redirect manual.",
        confirm: expect.stringContaining('"holds" verdict'),
      },
    ]);
  }, 120_000);
});

describe("the other surfaces", () => {
  test("the staged check prints the question and the commit behind the code", async () => {
    const host = hostWorkspace();
    const run = (...args: string[]) =>
      execFileSync("git", ["-C", host, ...args], { encoding: "utf8" });
    run("init", "-q", "-b", "main");
    run("config", "user.email", "t@example.com");
    run("config", "user.name", "t");
    run("add", "-A");
    run("commit", "-q", "-m", "start");
    writeFileSync(path.join(host, FILE), SOURCE("error"));
    run("add", "-A");
    const io = captureIo();
    try {
      await withCwd(host, () => checkCommand({ staged: true }));
      const printed = `${io.logText()}\n${io.errorText()}`;
      expect(printed).toContain(QUESTION);
      expect(printed).toContain(oldCommit);
    } finally {
      io.restore();
      restoreWorkspaceCwd();
    }
  }, 120_000);

  test("OpenClaw says nothing from a knowledge base newer than it reads", () => {
    const host = hostWorkspace();
    const claw = gateway();
    claw.call("edit", { path: path.join(host, FILE) });
    writeFileSync(
      path.join(host, ".kb/manifest.json"),
      '{"schemaVersion": 999}\n',
    );
    expect(claw.finalize()?.reason ?? "").not.toContain(QUESTION);
  }, 120_000);
});

/** A repository whose old code the rule, recorded after it, contradicts. */
function historyWorkspace(source: string): {
  host: string;
  run: (...args: string[]) => string;
  save: (message: string, text?: string) => string;
  old: string;
} {
  const host = temp("kibi-contradiction-history-");
  const run = (...args: string[]) =>
    execFileSync("git", ["-C", host, ...args], { encoding: "utf8" }).trim();
  const put = (file: string, text: string) => {
    mkdirSync(path.dirname(path.join(host, file)), { recursive: true });
    writeFileSync(path.join(host, file), text);
  };
  const save = (message: string, text?: string) => {
    if (text !== undefined) put(FILE, text);
    run("add", "-A");
    run("commit", "-q", "--allow-empty", "-m", message);
    return run("rev-parse", "--short", "HEAD");
  };
  run("init", "-q", "-b", "main");
  run("config", "user.email", "t@example.com");
  run("config", "user.name", "t");
  const old = save("stop following webhook redirects", source);
  for (const file of [
    ".kb/manifest.json",
    ".kb/symbols.yaml",
    `.kb/requirements/${ID}.md`,
  ])
    put(file, readFileSync(path.join(root, file), "utf8"));
  save("record the redirect rule");
  return { host, run, save, old };
}

/** The contradicted review, made in `host` after the agent committed its edit. */
async function contradictIn(host: string) {
  const previous = root;
  root = host;
  try {
    await review({ conflictQuestion: QUESTION });
    return record() as NonNullable<ReturnType<typeof record>>;
  } finally {
    root = previous;
  }
}

describe("the commit behind contradicted code", () => {
  const naming = (commit: string) =>
    `${commit} "stop following webhook redirects"`;
  const edited = `// follow them\n\n${SOURCE("follow")}`;

  test("is the one before the rule, though the agent committed its edit first", async () => {
    const { host, save, old } = historyWorkspace(SOURCE("manual"));
    save("follow webhook redirects", edited);
    const written = await contradictIn(host);
    expect(written).toMatchObject({
      behaviourCommit: old,
      behaviourSubject: "stop following webhook redirects",
    });
    expect(contradictedCodeNote(host, written)).toBe(
      ` (contradicted behaviour from ${naming(old)})`,
    );
  }, 120_000);

  /** Records `HEAD` as what origin's default branch holds. */
  const publish = (run: (...args: string[]) => string) => {
    run("update-ref", "refs/remotes/origin/main", "HEAD");
    run("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/main");
  };

  test("is someone else's later commit on the default branch", async () => {
    const { host, run, save } = historyWorkspace(SOURCE("manual"));
    const theirs = save("follow redirects for partners", edited);
    publish(run);
    save("tidy the branch", `// mine\n${edited}`);
    expect(await contradictIn(host)).toMatchObject({
      behaviourCommit: theirs,
      behaviourSubject: "follow redirects for partners",
    });
  }, 120_000);

  test("is not this branch's own commit, with a default branch recorded", async () => {
    const { host, run, save, old } = historyWorkspace(SOURCE("manual"));
    publish(run);
    save("follow webhook redirects", edited);
    expect(await contradictIn(host)).toMatchObject({ behaviourCommit: old });
  }, 120_000);

  test("is found for a record that names none", async () => {
    const { host, save, old } = historyWorkspace(SOURCE("manual"));
    const written = await contradictIn(host);
    save("follow webhook redirects", edited);
    const {
      behaviourCommit: _commit,
      behaviourSubject: _subject,
      ...legacy
    } = written;
    writeFileSync(
      path.join(host, codeContradictionPath(ID, FILE, "deliver") as string),
      serializeCodeContradiction({ ...legacy, startLine: 3, endLine: 5 }),
    );
    const summary = await collectSignoffSummary(host, "working");
    expect(summary.contradictions?.[0]?.behaviourCommit).toBe(naming(old));
    expect(readEntitySummary(host, ID).contradicted?.madeBy).toBe(
      ` (contradicted behaviour from ${naming(old)})`,
    );
  }, 120_000);

  /** A review of code in `host` through the route, which must accept it. */
  async function reviewed(
    host: string,
    sourceFile: string,
    symbol: string,
    extra: Record<string, unknown>,
  ) {
    const entry = {
      requirementId: ID,
      sourceFile,
      symbol,
      note: "The code follows redirects.",
      statementVersion: firmEditStatementVersion(STATEMENT),
      conflictQuestion: QUESTION,
      ...extra,
    } as FirmEditReviewEntry;
    const result = await executeReviewFirmEdit(
      { reviews: [entry] },
      { workspaceRoot: host } as OperationContext,
      {
        ...REVIEW_FIRM_EDIT_DEPS,
        changedGate: async () => ({
          exitCode: 0,
          stdout: JSON.stringify({ structuredContent: { messages: [] } }),
        }),
      },
    );
    return result.structuredContent as {
      assumptions?: Array<{ behaviourCommit?: string }>;
    };
  }

  /** `contradicted`, then the side the agent recommends. */
  async function assumedAfterContradicted(
    host: string,
    sourceFile: string,
    symbol: string,
  ) {
    await reviewed(host, sourceFile, symbol, { verdict: "contradicted" });
    return (
      await reviewed(host, sourceFile, symbol, {
        verdict: "assumption",
        side: "keep_code",
      })
    ).assumptions?.[0]?.behaviourCommit;
  }

  test("goes on to an assumption after the file was renamed", async () => {
    const { host, run, save, old } = historyWorkspace(SOURCE("manual"));
    const moved = "src/hooks/deliver.ts";
    mkdirSync(path.join(host, path.dirname(moved)), { recursive: true });
    run("mv", FILE, moved);
    writeFileSync(
      path.join(host, ".kb/symbols.yaml"),
      readFileSync(path.join(host, ".kb/symbols.yaml"), "utf8").replaceAll(
        FILE,
        moved,
      ),
    );
    save("move the delivery code");
    expect(await assumedAfterContradicted(host, moved, "deliver")).toBe(old);
  }, 120_000);

  test("goes on to an assumption for code written after the rule", async () => {
    const { host, save } = historyWorkspace(SOURCE("manual"));
    const added = "src/resend.ts";
    writeFileSync(
      path.join(host, added),
      'export function resend(url: string) {\n  return fetch(url, { redirect: "follow" });\n}\n',
    );
    writeFileSync(
      path.join(host, ".kb/symbols.yaml"),
      readFileSync(path.join(host, ".kb/symbols.yaml"), "utf8")
        .replaceAll(FILE, added)
        .replaceAll("deliver", "resend"),
    );
    const wrote = save("add resend");
    expect(await assumedAfterContradicted(host, added, "resend")).toBe(wrote);
  }, 120_000);

  test("is asked for before code in no commit is assumed about", async () => {
    const { host } = historyWorkspace(SOURCE("manual"));
    const added = "src/resend.ts";
    writeFileSync(
      path.join(host, added),
      'export function resend(url: string) {\n  return fetch(url, { redirect: "follow" });\n}\n',
    );
    writeFileSync(
      path.join(host, ".kb/symbols.yaml"),
      readFileSync(path.join(host, ".kb/symbols.yaml"), "utf8")
        .replaceAll(FILE, added)
        .replaceAll("deliver", "resend"),
    );
    await expect(
      assumedAfterContradicted(host, added, "resend"),
    ).rejects.toThrow("is in no commit yet");
  }, 120_000);

  test("is the code's last one for code written after the rule", () => {
    const { host, save } = historyWorkspace(SOURCE("manual"));
    const wrote = save(
      "add resend",
      `${SOURCE("manual")}export function resend(url: string) {\n  return fetch(url, { redirect: "follow" });\n}\n`,
    );
    expect(
      contradictedCodeNote(host, {
        requirementId: ID,
        sourceFile: FILE,
        startLine: 4,
        endLine: 6,
      }),
    ).toBe(` (current behaviour from ${wrote} "add resend")`);
  }, 120_000);
});

describe("a stored commit that is a Git option", () => {
  test("is not run by signoff, a stop or the staged check", async () => {
    const { host, run, old } = historyWorkspace(SOURCE("manual"));
    const written = await contradictIn(host);
    writeFileSync(
      path.join(host, codeContradictionPath(ID, FILE, "deliver") as string),
      serializeCodeContradiction({
        ...written,
        behaviourCommit: "--output=pwned",
      }),
    );
    const summary = await collectSignoffSummary(host, "working");
    expect(summary.contradictions?.[0]?.behaviourCommit).toContain(old);
    await claudeHook(
      { cwd: host, hook_event_name: "Stop", session_id: "s" },
      { pluginData: temp("kibi-contradiction-data-") },
    );
    run("add", "-A");
    const io = captureIo();
    try {
      await withCwd(host, () => checkCommand({ staged: true }));
    } finally {
      io.restore();
      restoreWorkspaceCwd();
    }
    expect(
      readdirSync(host).filter((name) => name.startsWith("pwned")),
    ).toEqual([]);
  }, 120_000);
});
