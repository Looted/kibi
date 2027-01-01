/**
 * Where each host's stop puts a choice that waits for the person: before
 * whatever else it says, and by itself only when the choice changed.
 */
import { afterAll, describe, expect, test } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { runHook as antigravityHook } from "../../antigravity/src/hook-runner.js";
import { runHook as claudeHook } from "../../claude/src/hook-runner.js";
import { runHook as codexHook } from "../../codex/src/hook-runner.js";
import { runHook as agentPluginHook } from "../../cursor/src/agent-plugin-hook-runner.js";
import { runHook as cursorHook } from "../../cursor/src/hook-runner.js";
import { KibiSession } from "../../dsh/src/session.js";
import { gateway } from "../../openclaw/tests/fixtures.js";
import { createDecisionHooks } from "../../opencode/src/decision-hooks.js";
import { createPiHarness } from "../../pi/tests/harness.js";
import { runHook as zcodeHook } from "../../zcode/src/hook-runner.js";
import {
  codeContradictionPath,
  serializeCodeContradiction,
} from "../src/code-contradictions.js";
import { firmEditStatementHash } from "../src/firm-edit-review.js";

const ID = "REQ-no-redirects";
const STATEMENT = "Webhooks never follow redirects.";
const QUESTION = "Should deliveries follow redirects after all?";
const WAITING = "the person has not decided something this work depends on";
const FILE = "src/webhooks.ts";
const temporary: string[] = [];
afterAll(() => {
  for (const dir of temporary.splice(0))
    rmSync(dir, { recursive: true, force: true });
});

function temp(prefix: string): string {
  const dir = realpathSync(mkdtempSync(path.join(tmpdir(), prefix)));
  temporary.push(dir);
  return dir;
}

function write(root: string, file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

/** A workspace whose code is recorded as contradicting its firm rule. */
function workspace(contradicted = true): string {
  const root = temp("kibi-stop-notes-");
  write(root, ".kb/manifest.json", '{"schemaVersion": 8}\n');
  write(
    root,
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: ${ID}\ntype: req\nstatus: open\nfirmness: firm\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  write(root, FILE, 'export const redirect = "manual";\n');
  write(root, "docs/guide.md", "# Guide\n");
  if (!contradicted) return root;
  write(
    root,
    codeContradictionPath(ID, FILE, "redirect") as string,
    serializeCodeContradiction({
      version: 1,
      requirementId: ID,
      sourceFile: FILE,
      symbol: "redirect",
      note: "The code follows redirects.",
      conflictQuestion: QUESTION,
      statementHash: firmEditStatementHash(STATEMENT),
      codeHash: "sha256:x",
      startLine: 1,
      endLine: 1,
      recordedAt: "2026-01-01",
    }),
  );
  return root;
}

type Stop = () => unknown;

/**
 * A stop with nothing else to say, then silence, then work: the stop that has
 * something to say about the work says the open choice and its question first.
 */
async function leadsAgain(
  stop: Stop,
  work: () => unknown,
  reminder: string,
): Promise<string> {
  const said = async () => JSON.stringify((await stop()) ?? "");
  expect(await said()).toContain(QUESTION);
  expect(await said()).not.toContain(WAITING);
  await work();
  const next = await said();
  expect(next).toContain(QUESTION);
  expect(next).toContain(reminder);
  expect(next.indexOf(WAITING)).toBeGreaterThanOrEqual(0);
  expect(next.indexOf(WAITING)).toBeLessThan(next.indexOf(reminder));
  return next;
}

/** The stops and edits of a host whose hooks take one JSON event each. */
function jsonHost(
  hook: typeof claudeHook | typeof codexHook | typeof zcodeHook,
  {
    contradicted = true,
    telemetry = undefined as NodeJS.ProcessEnv | undefined,
  } = {},
) {
  const root = workspace(contradicted);
  const env = {
    pluginData: temp("kibi-stop-notes-data-"),
    ...(telemetry === undefined ? {} : { env: telemetry }),
  };
  const record = () =>
    hook(
      {
        cwd: root,
        session_id: "s",
        hook_event_name: "PostToolUse",
        tool_name: "mcp__kibi__kb_upsert",
        tool_use_id: "w",
        tool_input: { type: "req", id: "REQ-new", properties: {} },
        tool_response: { status: "success" },
      },
      env,
    );
  const edit = (file: string, id: string) =>
    hook(
      {
        cwd: root,
        session_id: "s",
        hook_event_name: "PostToolUse",
        tool_name: "Edit",
        tool_use_id: id,
        tool_input: {
          file_path: path.join(root, file),
          old_string: "a",
          new_string: "b",
        },
        tool_response: {},
      },
      env,
    );
  const stop = (extra: Record<string, unknown> = {}) =>
    hook(
      { cwd: root, session_id: "s", hook_event_name: "Stop", ...extra },
      env,
    );
  return { root, edit, record, stop };
}

describe("Claude Code, Codex and ZCode", () => {
  test("lead the capture reminder, then an unchecked edit, with it", async () => {
    for (const hook of [claudeHook, codexHook, zcodeHook]) {
      const { edit, stop } = jsonHost(hook);
      await leadsAgain(stop, () => edit(FILE, "1"), "kb_record");
      // Only the unchecked edit is left to say.
      await edit("src/other.ts", "2");
      const later = JSON.stringify(await stop());
      expect(later).toContain("src/other.ts");
      expect(later.indexOf(WAITING)).toBeGreaterThanOrEqual(0);
      expect(later.indexOf(WAITING)).toBeLessThan(
        later.indexOf("src/other.ts"),
      );
    }
  }, 120_000);

  test("Codex and ZCode lead a freshness reminder with it", async () => {
    for (const hook of [codexHook, zcodeHook]) {
      const { edit, stop } = jsonHost(hook);
      await leadsAgain(stop, () => edit("docs/guide.md", "1"), "docs/guide.md");
    }
  }, 120_000);

  test("Codex says it to a continued stop only beside something else", async () => {
    const { edit, stop } = jsonHost(codexHook);
    const continued = async () =>
      (await stop({ stop_hook_active: true })) as {
        decision?: string;
        systemMessage?: string;
      };
    // Alone it is kept for the next stop.
    expect(JSON.stringify(await continued())).not.toContain(WAITING);
    await edit(FILE, "1");
    const beside = await continued();
    expect(beside.decision).toBeUndefined();
    expect(beside.systemMessage).toContain(QUESTION);
  }, 120_000);
});

describe("a stop with no choice open", () => {
  test("says only its own reminders, with nothing before them", async () => {
    for (const hook of [claudeHook, codexHook, zcodeHook]) {
      const { edit, stop } = jsonHost(hook, { contradicted: false });
      expect(JSON.stringify(await stop())).not.toContain("Kibi:");
      await edit(FILE, "1");
      const said = JSON.stringify(await stop());
      expect(said).toContain("kb_record");
      expect(said).not.toContain(WAITING);
      expect(said).not.toContain('"\\n');
    }
    const root = workspace(false);
    const env = { pluginData: temp("kibi-stop-notes-data-") };
    const call = { cwd: root, workspacePaths: [root], conversationId: "a" };
    expect(
      await antigravityHook({ ...call, hookEventName: "Stop" }, env),
    ).toEqual({});
    const agent = { env: { PLUGIN_DATA: temp("kibi-stop-notes-data-") } };
    expect(
      await agentPluginHook(
        { cwd: root, session_id: "p", hook_event_name: "Stop" },
        agent,
      ),
    ).toBeUndefined();
    await agentPluginHook(
      {
        cwd: root,
        session_id: "p",
        hook_event_name: "PostToolUse",
        tool_use_id: "t",
        tool_name: "client-native",
        tool_input: {},
        tool_result: "native",
        tool_profile: {
          name: "file.modify",
          input: {
            operations: [{ kind: "edit", path: path.join(root, FILE) }],
          },
          result: {},
        },
      },
      agent,
    );
    const asked = (await agentPluginHook(
      { cwd: root, session_id: "p", hook_event_name: "Stop" },
      agent,
    )) as { reason: string };
    expect(asked.reason).toStartWith("Kibi:");
    const claw = gateway();
    claw.call("edit", { path: path.join(root, FILE) });
    expect(claw.finalize()?.reason).not.toContain(": \n");
  }, 120_000);

  test("Codex asks for no signoff view from a continued stop", async () => {
    const { record, stop } = jsonHost(codexHook, { contradicted: false });
    await record();
    expect(
      JSON.stringify(await stop({ stop_hook_active: true })),
    ).not.toContain("kibi signoff");
    expect(JSON.stringify(await stop())).toContain("kibi signoff");
  }, 120_000);

  test("Codex keeps an unchecked edit for the stop after the signoff one", async () => {
    const { edit, record, stop } = jsonHost(codexHook, {
      contradicted: false,
    });
    await record();
    await edit(FILE, "1");
    const first = JSON.stringify(await stop());
    expect(first).toContain("kibi signoff");
    expect(first).not.toContain(FILE);
    expect(JSON.stringify(await stop())).toContain(FILE);
  }, 120_000);

  test("ZCode keeps a freshness reminder out of a stop with more to say", async () => {
    const { edit, record, stop } = jsonHost(zcodeHook, {
      contradicted: false,
    });
    await record();
    await edit("docs/guide.md", "1");
    const said = JSON.stringify(await stop());
    expect(said).toContain("kibi signoff");
    expect(said).not.toContain("docs/guide.md");
  }, 120_000);
});

describe("what the stop reports of itself", () => {
  test("Codex names a stop by what it says", async () => {
    const telemetryDir = temp("kibi-stop-notes-telemetry-");
    const { edit, stop } = jsonHost(codexHook, {
      telemetry: {
        KIBI_TELEMETRY: "1",
        KIBI_TELEMETRY_DIR: telemetryDir,
        KIBI_TELEMETRY_HOST: "http://127.0.0.1:9",
      },
    });
    await stop();
    await edit(FILE, "1");
    await stop();
    await edit("docs/guide.md", "2");
    await stop();
    const actions = readFileSync(
      path.join(telemetryDir, "telemetry-queue.jsonl"),
      "utf8",
    )
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties)
      .filter((event) => event.hook_event === "Stop")
      .map((event) => event.hook_action);
    expect(actions).toEqual([
      "stop_signoff_reminder",
      "stop_capture_reminder",
      "stop_signoff_reminder",
    ]);
  }, 120_000);
});

describe("the other hosts", () => {
  test("Cursor leads the capture reminder with it", async () => {
    const root = workspace();
    const env = { pluginData: temp("kibi-stop-notes-data-") };
    const call = { workspace_roots: [root], conversation_id: "u", cwd: root };
    const next = await leadsAgain(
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
            tool_input: { path: path.join(root, FILE) },
          },
          env,
        ),
      "kb_record",
    );
    // The reminder starts its own line.
    expect(next).toMatch(/\\nKibi: (?![^\\]*person has not)/);
  }, 120_000);

  test("Antigravity leads the capture reminder with it", async () => {
    const root = workspace();
    const env = { pluginData: temp("kibi-stop-notes-data-") };
    const call = { cwd: root, workspacePaths: [root], conversationId: "a" };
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
              args: { TargetFile: path.join(root, FILE) },
            },
          },
          env,
        ),
      "kb_record",
    );
  }, 120_000);

  test("the portable Agent Plugin leads the capture reminder with it", async () => {
    const root = workspace();
    const env = { env: { PLUGIN_DATA: temp("kibi-stop-notes-data-") } };
    const call = { cwd: root, session_id: "p" };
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
                operations: [{ kind: "edit", path: path.join(root, FILE) }],
              },
              result: {},
            },
          },
          env,
        ),
      "kb_record",
    );
  }, 120_000);

  test("OpenCode leads the capture reminder with it", async () => {
    const root = workspace();
    const prompts: string[] = [];
    const hooks = createDecisionHooks({
      workspaceRoot: root,
      stateRoot: temp("kibi-stop-notes-data-"),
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
      () => hooks.afterTool("write", "s", { filePath: path.join(root, FILE) }),
      "kb_record",
    );
  }, 120_000);

  test("Pi leads the capture reminder with it", async () => {
    const root = workspace();
    const pi = createPiHarness({
      cwd: root,
      stateRoot: temp("kibi-stop-notes-data-"),
      env: {},
    });
    await pi.start();
    await leadsAgain(
      async () => {
        const added = await pi.settle();
        // The run that reminder starts settles without another.
        if (added !== undefined) await pi.settle();
        return added;
      },
      () => pi.tool("edit", { path: FILE }),
      "kb_record",
    );
  }, 120_000);

  test("DeepSeek Harness leads its one reminder with it", () => {
    const root = workspace();
    const session = new KibiSession({
      workspaceRoot: root,
      sessionId: "d",
      stateDir: temp("kibi-stop-notes-data-"),
      env: {},
    });
    session.afterTool("edit", { file_path: FILE }, { failed: false }, root);
    const reminder = session.stopReminder() ?? "";
    expect(reminder).toContain(QUESTION);
    expect(reminder.indexOf(WAITING)).toBeLessThan(
      reminder.indexOf("kb_record"),
    );
    expect(session.stopReminder()).toBeUndefined();
  }, 120_000);

  test("OpenClaw leads each reminder of unchecked edits with it", () => {
    const root = workspace();
    const claw = gateway();
    const reminded = () => claw.finalize()?.reason ?? "";
    claw.call("edit", { path: path.join(root, FILE) });
    expect(reminded()).toContain(QUESTION);
    claw.call("edit", { path: path.join(root, "src/other.ts") });
    const next = reminded();
    expect(next).toContain(QUESTION);
    expect(next.indexOf(WAITING)).toBeLessThan(
      next.indexOf("without a Kibi impact check"),
    );
    // The unchecked edit is said on a line of its own.
    expect(next).toMatch(/\nKibi: \d+ source files? changed/);
  }, 120_000);
});
