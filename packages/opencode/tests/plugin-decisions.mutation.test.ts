import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import { execSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resetGuidanceCache } from "../src/guidance-cache.js";
import { isV1Loaded, resetV1Loaded } from "../src/load-state.js";
import kibiOpencodePlugin, { type Hooks } from "../src/plugin.js";
import type { SchedulerOptions, SyncScheduler } from "../src/scheduler.js";
import { resetSessionTracker } from "../src/session-tracker.js";

const globals = globalThis as typeof globalThis & {
  __kibi_test_scheduler_factory?: (options: SchedulerOptions) => SyncScheduler;
  __kibi_test_schedule_startup_notify?: (cb: () => void, ms: number) => void;
};

const tempDirs: string[] = [];

beforeEach(() => {
  resetGuidanceCache();
  resetSessionTracker();
  globals.__kibi_test_scheduler_factory = () =>
    ({
      scheduleSync: () => {},
      onFileEdited: () => {},
      onToolExecuteAfter: () => {},
      flush: async () => {},
      dispose: () => {},
    }) as SyncScheduler;
  globals.__kibi_test_schedule_startup_notify = () => {};
});

afterEach(() => {
  globals.__kibi_test_scheduler_factory = undefined;
  globals.__kibi_test_schedule_startup_notify = undefined;
});

afterAll(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

const KB_DIRS = [
  ".kb/requirements",
  ".kb/scenarios",
  ".kb/tests",
  ".kb/adr",
  ".kb/flags",
  ".kb/events",
  ".kb/facts",
  ".opencode",
  "src",
];

function workspace(options: { targets?: boolean; vendored?: boolean } = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-plugin-dec-"));
  tempDirs.push(dir);
  execSync(
    "git init -q -b main && git config user.email t@e.st && git config user.name t",
    { cwd: dir },
  );
  for (const sub of options.targets === false ? [".opencode", "src"] : KB_DIRS)
    fs.mkdirSync(path.join(dir, sub), { recursive: true });
  fs.mkdirSync(path.join(dir, ".kb"), { recursive: true });
  fs.writeFileSync(path.join(dir, ".kb/manifest.json"), "{}\n");
  fs.writeFileSync(path.join(dir, ".kb/symbols.yaml"), "[]\n");
  fs.writeFileSync(path.join(dir, ".opencode/kibi.json"), "{}");
  fs.writeFileSync(
    path.join(dir, ".git/hooks/pre-commit"),
    "#!/bin/sh\n# pre-commit hook for kibi\nkibi check --staged\n",
  );
  if (options.vendored === true) {
    fs.mkdirSync(path.join(dir, "kibi"), { recursive: true });
    fs.writeFileSync(path.join(dir, "kibi", "package.json"), "{}");
  }
  fs.writeFileSync(path.join(dir, "src/other.ts"), "export const other = 1;\n");
  return dir;
}

type Prompt = (arg: unknown) => Promise<unknown>;

async function start(
  dir: string,
  extra: {
    client?: Record<string, unknown> | null;
    sendPrompt?: (sessionId: string, text: string) => Promise<void>;
  } = {},
): Promise<Hooks> {
  const client =
    extra.client === null
      ? undefined
      : { app: { log: async () => {} }, ...(extra.client ?? {}) };
  return kibiOpencodePlugin({
    directory: dir,
    worktree: dir,
    ...(client === undefined ? {} : { client: client as never }),
    ...(extra.sendPrompt === undefined ? {} : { sendPrompt: extra.sendPrompt }),
  } as never);
}

const RULE = "Totals must not be rounded, because refunds drift.";
const parts = [{ type: "text", text: RULE }];

async function afterEdit(hooks: Hooks, sessionID: string, dir: string) {
  const output: { output?: unknown } = {};
  await hooks["tool.execute.after"]?.(
    {
      tool: "edit",
      sessionID,
      args: { filePath: path.join(dir, "src/other.ts") },
    } as never,
    output as never,
  );
  return output.output;
}

describe("plugin v1 entry", () => {
  test("marks the v1 entry as loaded", async () => {
    resetV1Loaded();
    expect(isV1Loaded()).toBe(false);
    await start(workspace());
    expect(isV1Loaded()).toBe(true);
    resetV1Loaded();
  });
});

describe("plugin decision hooks", () => {
  test.each([
    ["root_active", {}],
    ["root_partial", { targets: false }],
    ["hybrid_root_plus_vendored", { vendored: true }],
  ])("a %s workspace captures a stated rule", async (_posture, options) => {
    const dir = workspace(options);
    const hooks = await start(dir);
    expect(hooks["chat.message"]).toBeFunction();
    expect(hooks["tool.execute.before"]).toBeFunction();
    await hooks["chat.message"]?.(
      { sessionID: "s-rule" } as never,
      { parts } as never,
    );
    const output = await afterEdit(hooks, "s-rule", dir);
    expect(String(output)).toContain("reads as a rule or decision");
  });

  test("the hooks tolerate a call with no message, tool call or output", async () => {
    const hooks = await start(workspace());
    await expect(
      hooks["chat.message"]?.(undefined as never, undefined as never),
    ).resolves.toBeUndefined();
    await expect(
      hooks["tool.execute.before"]?.(undefined as never, undefined as never),
    ).resolves.toBeUndefined();
    await expect(
      hooks["tool.execute.after"]?.(undefined as never, undefined as never),
    ).resolves.toBeUndefined();
  });

  test("a note is added after the tool's own output, or stands in for an empty one", async () => {
    const dir = workspace();
    const hooks = await start(dir);
    for (const [session, before] of [
      ["s-text", "tool output"],
      ["s-empty", ""],
      ["s-none", undefined],
    ] as const) {
      await hooks["chat.message"]?.(
        { sessionID: session } as never,
        { parts } as never,
      );
      const output = { output: before };
      await hooks["tool.execute.after"]?.(
        {
          tool: "edit",
          sessionID: session,
          args: { filePath: path.join(dir, "src/other.ts") },
        } as never,
        output as never,
      );
      expect(String(output.output)).toContain("reads as a rule or decision");
      if (before === "tool output")
        expect(output.output).toStartWith("tool output\n\n");
      else expect(String(output.output)).toStartWith("Kibi: ");
    }
  });

  test("a tool result with nothing to add is left as it was", async () => {
    const dir = workspace();
    const hooks = await start(dir);
    const output = { output: "as it was" };
    await hooks["tool.execute.after"]?.(
      { tool: "glob", sessionID: "s-quiet", args: {} } as never,
      output as never,
    );
    expect(output.output).toBe("as it was");
    await expect(
      hooks["tool.execute.after"]?.(
        { tool: "glob", sessionID: "s-quiet", args: {} } as never,
        undefined as never,
      ),
    ).resolves.toBeUndefined();
  });

  test("a note with no output object to put it in does not throw", async () => {
    const dir = workspace();
    const hooks = await start(dir);
    await hooks["chat.message"]?.(
      { sessionID: "s-noout" } as never,
      { parts } as never,
    );
    await expect(
      hooks["tool.execute.after"]?.(
        {
          tool: "edit",
          sessionID: "s-noout",
          args: { filePath: path.join(dir, "src/other.ts") },
        } as never,
        undefined as never,
      ),
    ).resolves.toBeUndefined();
  });
});

describe("plugin idle reminder", () => {
  async function idle(hooks: Hooks, sessionID: unknown) {
    await hooks.event?.({
      event: { type: "session.idle", properties: { sessionID } },
    } as never);
  }

  async function ruleThenEdit(hooks: Hooks, dir: string, session: string) {
    await hooks["chat.message"]?.(
      { sessionID: session } as never,
      { parts } as never,
    );
    await afterEdit(hooks, session, dir);
  }

  test("goes through the host's sendPrompt when it has one", async () => {
    const dir = workspace();
    const sent: Array<[string, string]> = [];
    const calls: unknown[] = [];
    const hooks = await start(dir, {
      sendPrompt: async (id, text) => void sent.push([id, text]),
      client: { session: { prompt: async (a: unknown) => void calls.push(a) } },
    });
    await ruleThenEdit(hooks, dir, "s-idle-1");
    await idle(hooks, "s-idle-1");
    expect(sent).toHaveLength(1);
    expect(sent[0]?.[0]).toBe("s-idle-1");
    expect(calls).toHaveLength(0);
  });

  test("falls back to the client's session prompt", async () => {
    const dir = workspace();
    const calls: Array<{
      path: { id: string };
      body: { parts: Array<{ type: string; text: string }> };
    }> = [];
    const hooks = await start(dir, {
      client: {
        session: { prompt: (async (a: never) => void calls.push(a)) as Prompt },
      },
    });
    await ruleThenEdit(hooks, dir, "s-idle-2");
    await idle(hooks, "s-idle-2");
    expect(calls).toHaveLength(1);
    expect(calls[0]?.path).toStrictEqual({ id: "s-idle-2" });
    expect(calls[0]?.body.parts).toHaveLength(1);
    expect(calls[0]?.body.parts[0]?.type).toBe("text");
    expect(calls[0]?.body.parts[0]?.text).toBeString();
    expect(calls[0]?.body.parts[0]?.text).not.toBe("");
  });

  test.each([
    ["no client", null],
    ["a client without a session", {}],
    ["a session without prompt", { session: {} }],
  ])("%s leaves the reminder unsent without failing", async (_name, client) => {
    const dir = workspace();
    const hooks = await start(dir, { client: client as never });
    await ruleThenEdit(hooks, dir, "s-idle-3");
    await expect(idle(hooks, "s-idle-3")).resolves.toBeUndefined();
  });

  test("an idle event whose session id is not a string sends nothing", async () => {
    const dir = workspace();
    const calls: unknown[] = [];
    const hooks = await start(dir, {
      sendPrompt: async (...args) => void calls.push(args),
    });
    await ruleThenEdit(hooks, dir, "s-idle-4");
    await idle(hooks, 42);
    await idle(hooks, undefined);
    expect(calls).toHaveLength(0);
  });
});
