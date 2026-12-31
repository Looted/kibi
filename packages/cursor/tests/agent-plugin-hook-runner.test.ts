import { afterAll, afterEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  captureReminder,
  signoffReminder,
} from "@getkibi/agent-core/decision-guard";
import { ROUTE_TRACE_ENV } from "@getkibi/agent-core/route-trace";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";

import {
  FIRM_FILE,
  SOURCE_FILE,
  assumeOnFirmRequirement,
  cleanupAll,
  createWorkspace,
} from "../../../test/host-matrix/workspace";
import {
  AGENT_PLUGIN_SESSION_NOTE,
  agentPluginStateDir,
  isInvokedAsCli,
  main,
  parseAgentPluginEvent,
  parseToolProfile,
  pluginVersion,
  runHook,
  runHookCli,
  runHookCliIfMain,
} from "../src/agent-plugin-hook-runner";

const temporary: string[] = [];

function temp(prefix: string): string {
  const directory = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), prefix)),
  );
  temporary.push(directory);
  return directory;
}

afterEach(() => {
  for (const directory of temporary.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});
afterAll(cleanupAll);

const CAPTURE = captureReminder(undefined).split("\n")[0] as string;
const SIGNOFF = signoffReminder().split("\n")[0] as string;

type Session = {
  root: string;
  env: NodeJS.ProcessEnv;
  send(event: string, fields?: Record<string, unknown>): Promise<string>;
  tool(
    name: string,
    input: Record<string, unknown>,
    result?: Record<string, unknown>,
    toolUseId?: string,
  ): Promise<string>;
  stop(continuation?: boolean): Promise<string>;
};

/** One root agent session; every answer is the portable JSON, or "". */
function session(
  root = createWorkspace(),
  extra: NodeJS.ProcessEnv = {},
): Session {
  const env: NodeJS.ProcessEnv = {
    PATH: process.env.PATH,
    HOME: temp("kibi-ap-home-"),
    PLUGIN_DATA: temp("kibi-ap-data-"),
    KIBI_TELEMETRY: "0",
    ...extra,
  };
  const send = async (
    event: string,
    fields: Record<string, unknown> = {},
  ): Promise<string> => {
    const result = await runHook(
      { hook_event_name: event, session_id: "s1", cwd: root, ...fields },
      { env },
    );
    return result === undefined ? "" : JSON.stringify(result);
  };
  return {
    root,
    env,
    send,
    tool: (name, input, result, toolUseId = "t1") =>
      send(result === undefined ? "PreToolUse" : "PostToolUse", {
        tool_use_id: toolUseId,
        tool_name:
          name === "mcp" ? `kibi-${String(input.name)}` : "client-native",
        tool_input: {},
        ...(result === undefined ? {} : { tool_result: "native" }),
        tool_profile:
          result === undefined ? { name, input } : { name, input, result },
      }),
    stop: (continuation = false) =>
      send("Stop", { continuation_active: continuation }),
  };
}

const mcpEvent = (toolName: string | undefined) =>
  parseAgentPluginEvent({
    hook_event_name: "PostToolUse",
    cwd: "/",
    tool_name: toolName,
    tool_profile: { name: "mcp", input: { name: "kb_upsert" } },
  });

const read = (s: Session, file: string) =>
  s.tool("file.read", { path: path.join(s.root, file) }, { content: [] });

const modify = (s: Session, ...operations: Record<string, unknown>[]) =>
  s.tool("file.modify", { operations }, {});

const edit = (s: Session, file: string) =>
  modify(s, { kind: "edit", path: path.join(s.root, file) });

const shell = (s: Session, command: string, exitCode = 0) =>
  s.tool("shell", { command }, { output: "", exit_code: exitCode });

const mcp = (
  s: Session,
  name: string,
  args: Record<string, unknown>,
  isError = false,
) => s.tool("mcp", { name, arguments: args }, { content: [], isError });

function git(cwd: string, ...args: string[]): void {
  const run = spawnSync("git", args, { cwd, encoding: "utf8" });
  if (run.status !== 0) throw new Error(run.stderr);
}

/** Commit the workspace, so later changes have a commit to compare with. */
function commit(root: string): void {
  git(root, "init", "-q");
  git(root, "add", "-A");
  git(
    root,
    "-c",
    "user.name=t",
    "-c",
    "user.email=t@example.com",
    "commit",
    "-qm",
    "base",
  );
}

const FLOOR_REQUIREMENT = ".kb/requirements/REQ-floor.md";

function floored(level: string): string {
  return `---\nid: REQ-floor\ntitle: Floor\nstatus: open\nrequired_evidence: ${level}\n---\n\nThe floor holds.\n`;
}

function flooredWorkspace(): string {
  const root = createWorkspace();
  fs.writeFileSync(path.join(root, FLOOR_REQUIREMENT), floored("proved"));
  return root;
}

describe("portable event input", () => {
  test("reads the portable fields and needs an event name and a cwd", () => {
    expect(parseAgentPluginEvent(null)).toBeUndefined();
    expect(
      parseAgentPluginEvent({ hook_event_name: "", cwd: "/w" }),
    ).toBeUndefined();
    expect(
      parseAgentPluginEvent({
        hook_event_name: "Stop",
        cwd: "/w",
        session_id: "",
      })?.sessionId,
    ).toBeUndefined();
    expect(parseAgentPluginEvent({ cwd: "/w" })).toBeUndefined();
    expect(parseAgentPluginEvent({ hook_event_name: "Stop" })).toBeUndefined();
    expect(
      parseAgentPluginEvent({ hook_event_name: "Stop", cwd: "/w" }),
    ).toEqual({
      event: "Stop",
      cwd: "/w",
      sessionId: undefined,
      prompt: undefined,
      continuationActive: false,
      toolUseId: undefined,
      profile: undefined,
    });
  });

  test("gives no meaning to an unknown profile or a malformed input", () => {
    for (const profile of [
      undefined,
      { name: "web.fetch", input: { url: "https://example.com" } },
      { name: "mcp", input: {} },
      { name: "shell", input: { command: "" } },
      { name: "file.read", input: {} },
      { name: "file.modify", input: {} },
      {
        name: "file.modify",
        input: {
          operations: [
            { kind: "chmod", path: "/a" },
            { kind: "move", from: "/a" },
            { kind: "edit" },
          ],
        },
      },
    ]) {
      expect(parseToolProfile(profile)).toBeUndefined();
    }
  });

  test("reads each profile with its result", () => {
    expect(
      parseToolProfile({
        name: "mcp",
        input: { name: "kb_check" },
        result: { isError: true },
      }),
    ).toEqual({ name: "mcp", operation: "kb_check", args: {}, failed: true });
    expect(
      parseToolProfile({ name: "shell", input: { command: "ls" } }),
    ).toStrictEqual({ name: "shell", command: "ls" });
    expect(
      parseToolProfile({
        name: "shell",
        input: { command: "ls" },
        result: { output: "" },
      }),
    ).toStrictEqual({ name: "shell", command: "ls" });
    expect(
      parseToolProfile({
        name: "shell",
        input: { command: "ls" },
        result: { output: "", exit_code: 2 },
      }),
    ).toEqual({ name: "shell", command: "ls", exitCode: 2 });
    expect(
      parseToolProfile({
        name: "file.read",
        input: { path: "/a" },
        result: { error: "missing" },
      }),
    ).toEqual({ name: "file.read", path: "/a", failed: true });
    expect(
      parseToolProfile({
        name: "file.modify",
        input: {
          operations: [
            { kind: "write", path: "/a" },
            { kind: "delete", path: "/b" },
            { kind: "move", from: "/c", to: "/d" },
          ],
        },
      }),
    ).toEqual({
      name: "file.modify",
      failed: false,
      operations: [{ path: "/a" }, { path: "/b" }, { path: "/d", from: "/c" }],
    });
  });

  test("keeps state under PLUGIN_DATA, else the temp directory, per workspace", () => {
    const one = agentPluginStateDir("/one", { PLUGIN_DATA: "/data" });
    expect(one.startsWith(path.join("/data", "workspaces"))).toBe(true);
    expect(agentPluginStateDir("/two", { PLUGIN_DATA: "/data" })).not.toBe(one);
    expect(agentPluginStateDir("/one", {}).startsWith(os.tmpdir())).toBe(true);
    expect(
      agentPluginStateDir("/one", { PLUGIN_DATA: "  " }).startsWith(
        os.tmpdir(),
      ),
    ).toBe(true);
    expect(path.basename(one)).toMatch(/^[0-9a-f]{32}$/);
  });

  test("reads the version from plugin.json one level above the bundle", () => {
    const root = temp("kibi-ap-version-");
    fs.writeFileSync(path.join(root, "plugin.json"), '{"version":"9.8.7"}\n');
    const bundle = pathToFileURL(path.join(root, "bin/hook-runner.mjs")).href;
    expect(pluginVersion(bundle)).toBe("9.8.7");
  });
});

describe("portable events", () => {
  test("stays silent and writes no state outside a Kibi workspace", async () => {
    const root = temp("kibi-ap-plain-");
    fs.mkdirSync(path.join(root, ".git"));
    const s = session(root);
    for (const event of ["SessionStart", "UserPromptSubmit", "Stop"]) {
      expect(await s.send(event, { prompt: "Never round totals." })).toBe("");
    }
    expect(fs.readdirSync(s.env.PLUGIN_DATA as string)).toEqual([]);
    expect(await runHook({})).toBeUndefined();
  });

  test("opens a session with the brief and the skill note", async () => {
    const s = session();
    const answer = JSON.parse(await s.send("SessionStart"));
    expect(answer).toEqual({
      additional_context: sessionBriefWith([AGENT_PLUGIN_SESSION_NOTE]),
    });
    expect(AGENT_PLUGIN_SESSION_NOTE).toBe(
      "Workflow guidance: the kibi-usage skill (kb_skills with action load, or `npx --no-install kibi skills load kibi-usage`).",
    );
  });

  test("offers a plugin that fits at session start, once per release", async () => {
    const root = createWorkspace();
    fs.rmSync(path.join(root, ".git"), { recursive: true, force: true });
    fs.writeFileSync(path.join(root, "src", "Button.tsx"), "");
    spawnSync("git", ["init", "-q"], { cwd: root });
    spawnSync("git", ["add", "."], { cwd: root });
    const s = session(root);
    expect(await s.send("SessionStart")).toContain("- @getkibi/plugin-ui (");
    expect(await s.send("SessionStart")).not.toContain("@getkibi/plugin-ui");
  });

  test("notes a prompt that states a rule, and only that", async () => {
    const s = session();
    expect(await s.send("UserPromptSubmit", { prompt: "Rename it." })).toBe("");
    expect(await s.send("UserPromptSubmit")).toBe("");
    expect(
      await s.send("UserPromptSubmit", {
        prompt: "Totals must never be negative.",
      }),
    ).toContain("reads as a rule or decision");
  });

  test("gives a read the requirements of the code, once", async () => {
    const s = session();
    expect(await read(s, FIRM_FILE)).toContain("REQ-checkout-rounding");
    expect(await read(s, FIRM_FILE)).toBe("");
    expect(await read(s, SOURCE_FILE)).toBe("");
  });

  test("says nothing about a failed read", async () => {
    const s = session();
    expect(
      await s.tool(
        "file.read",
        { path: path.join(s.root, FIRM_FILE) },
        { error: "no" },
      ),
    ).toBe("");
  });

  test("gives a shell read the requirements of the files it names", async () => {
    const s = session();
    expect(await shell(s, `cat ${FIRM_FILE}`)).toContain(
      "REQ-checkout-rounding",
    );
    expect(await shell(s, "ls")).toBe("");
  });

  test("never answers a call before it runs", async () => {
    const s = session(flooredWorkspace());
    for (const [name, input] of [
      ["file.modify", { operations: [{ kind: "write", path: "/x" }] }],
      ["shell", { command: "rm -rf .kb" }],
      [
        "mcp",
        { name: "kb_upsert", arguments: { type: "req", id: "REQ-floor" } },
      ],
    ] as const) {
      expect(await s.tool(name, input)).toBe("");
    }
    expect(await s.send("PreToolUse", { tool_name: "x", tool_input: {} })).toBe(
      "",
    );
  });

  test("warns after an edit of firm code and names its requirement", async () => {
    const s = session();
    const answer = await edit(s, FIRM_FILE);
    expect(answer).toContain("this edit changed src/checkout.ts");
    expect(answer).toContain("REQ-checkout-rounding");
    // The firm notice is given once per requirement per session.
    expect(await edit(s, FIRM_FILE)).not.toContain("this edit changed");
  });

  test("leaves the firm notice out when the operator turned it off", async () => {
    const s = session(createWorkspace(), { KIBI_CONFIRM_FIRM_EDITS: "0" });
    const answer = await edit(s, FIRM_FILE);
    expect(answer).toContain("REQ-checkout-rounding");
    expect(answer).not.toContain("this edit changed");
  });

  test("names an unowned source file, and hands a rule session its capture template", async () => {
    const s = session();
    await s.send("UserPromptSubmit", { prompt: "Helpers must never throw." });
    const answer = await edit(s, SOURCE_FILE);
    expect(answer).toContain("kb_record");
    expect(answer).toContain(SOURCE_FILE);
  });

  test("warns about a direct write under .kb", async () => {
    const s = session();
    for (const answer of [
      await modify(s, {
        kind: "write",
        path: path.join(s.root, ".kb/adr/ADR-new.md"),
      }),
      await shell(s, "echo x > .kb/adr/ADR-money-as-decimal.md"),
    ]) {
      expect(answer).toContain("is Kibi-managed knowledge");
    }
  });

  test("says nothing about a failed modification or a file outside the workspace", async () => {
    const s = session();
    expect(
      await s.tool(
        "file.modify",
        {
          operations: [{ kind: "edit", path: path.join(s.root, FIRM_FILE) }],
        },
        { error: "no match" },
      ),
    ).toBe("");
    expect(
      await modify(s, { kind: "write", path: path.join(temp("o-"), "a.ts") }),
    ).toBe("");
    expect(await s.stop()).toBe("");
  });

  test("asks once at the end of the turn to record and to check", async () => {
    const s = session();
    await edit(s, SOURCE_FILE);
    expect(await s.stop(true)).toBe("");
    const answer = JSON.parse(await s.stop());
    expect(answer.decision).toBe("continue");
    expect(answer.reason).toContain(CAPTURE);
    expect(answer.reason).toContain("\nKibi: 1 source file changed");
    expect(answer.reason).toContain(SOURCE_FILE);
    expect(await s.stop()).toBe("");
  });

  test("after it asked to record, only reminds about new unchecked edits", async () => {
    const s = session();
    await edit(s, SOURCE_FILE);
    await s.stop();
    await edit(s, "src/later.ts");
    const reason = JSON.parse(await s.stop()).reason;
    expect(reason).toContain("src/later.ts");
    expect(reason).not.toContain(CAPTURE);
  });

  test("says nothing about a file that is no source and has no links", async () => {
    const s = session();
    expect(await edit(s, "notes.txt")).toBe("");
  });

  test("counts both ends of a move and a deletion as edits", async () => {
    const s = session();
    await modify(s, {
      kind: "move",
      from: path.join(s.root, "src/old.ts"),
      to: path.join(s.root, "src/new.ts"),
    });
    const reason = JSON.parse(await s.stop()).reason;
    expect(reason).toContain("src/old.ts");
    expect(reason).toContain("src/new.ts");
  });

  test("counts an impact check through MCP and through the CLI", async () => {
    for (const check of [
      (s: Session) => mcp(s, "kb_check", { changed: true }),
      (s: Session) =>
        shell(s, "npx --no-install kibi check --changed src/helper.ts"),
    ]) {
      const s = session();
      await edit(s, SOURCE_FILE);
      await check(s);
      expect(await s.stop()).not.toContain("without a Kibi impact check");
    }
  });

  test("counts a recorded requirement through MCP and the CLI, and asks for a signoff", async () => {
    for (const record of [
      (s: Session) => mcp(s, "kb_record", { statement: "x", saidBy: "user" }),
      (s: Session) =>
        shell(s, "npx --no-install kibi record --input rule.json"),
    ]) {
      const s = session();
      await edit(s, SOURCE_FILE);
      await record(s);
      const reason = JSON.parse(await s.stop()).reason;
      expect(reason).not.toContain(CAPTURE);
      expect(reason).toContain(SIGNOFF);
    }
  });

  test("asks only for a signoff when no source changed", async () => {
    const s = session();
    await mcp(s, "kb_record", { statement: "x", saidBy: "user" });
    const reason = JSON.parse(await s.stop()).reason;
    expect(reason).toContain(SIGNOFF);
    expect(reason).not.toContain(CAPTURE);
  });

  test("asks about an open assumption instead of a signoff view", async () => {
    const s = session();
    assumeOnFirmRequirement(s.root);
    await mcp(s, "kb_record", { statement: "x", saidBy: "user" });
    const reason = JSON.parse(await s.stop()).reason;
    expect(reason).toContain("Should totals round down?");
    expect(reason).not.toContain(SIGNOFF);
  });

  test("refuses a pull request while an assumption is open", async () => {
    const s = session();
    const pending = (fields: Record<string, unknown>) =>
      s.send("PreToolUse", { tool_use_id: "t1", ...fields });
    const native = {
      tool_name: "Bash",
      tool_input: { command: "gh pr create --fill" },
    };
    const profiled = {
      tool_name: "RunCommand",
      tool_input: { line: "opaque" },
      tool_profile: { name: "shell", input: { command: "gh pr ready 4" } },
    };
    const mcpCall = {
      tool_name: "github-create_pull_request",
      tool_input: {},
      tool_profile: {
        name: "mcp",
        input: { name: "create_pull_request", arguments: {} },
      },
    };
    expect(await pending(native)).toBe("");
    assumeOnFirmRequirement(s.root);
    for (const call of [native, profiled, mcpCall]) {
      const result = JSON.parse(await pending(call));
      expect(result.decision).toBe("deny");
      expect(result.reason).toContain("Should totals round down?");
      expect(result.reason).toContain("Keep rounding up.");
      expect(result.reason).toContain("undo the uncommitted edit");
    }
    expect(
      await pending({
        tool_name: "RunCommand",
        tool_input: {},
        tool_profile: { name: "shell", input: { command: "gh pr view 4" } },
      }),
    ).toBe("");
  });

  test("keeps the hook's answer when telemetry fails", async () => {
    const s = session();
    let failures = 0;
    const env = new Proxy(s.env, {
      get(target, key) {
        if (key === "KIBI_DIAGNOSTIC_MODE" && failures === 0) {
          failures += 1;
          throw new Error("telemetry unavailable");
        }
        return Reflect.get(target, key);
      },
    });
    const result = await runHook(
      {
        hook_event_name: "PostToolUse",
        session_id: "s1",
        cwd: s.root,
        tool_profile: {
          name: "file.read",
          input: { path: path.join(s.root, FIRM_FILE) },
          result: { content: [] },
        },
      },
      { env },
    );
    expect(failures).toBe(1);
    expect(JSON.stringify(result)).toContain("REQ-checkout-rounding");
  });

  test("counts no record for a failed, dry-run, read-only or foreign call", async () => {
    const s = session();
    await edit(s, SOURCE_FILE);
    await mcp(s, "kb_record", { statement: "x", saidBy: "user" }, true);
    await mcp(s, "kb_record", {
      statement: "x",
      saidBy: "user",
      dryRun: true,
    });
    await mcp(s, "kb_nothing", {});
    await shell(s, "npx --no-install kibi record --input rule.json", 1);
    await mcp(s, "kb_delete", { id: "REQ-x" });
    expect(await s.stop()).toContain(CAPTURE);
  });

  test("counts a shell edit and a shell deletion of source", async () => {
    const edited = session();
    expect(await shell(edited, `sed -i 's/1/2/' ${SOURCE_FILE}`)).toContain(
      SOURCE_FILE,
    );
    expect(await edited.stop()).toContain(SOURCE_FILE);
    const removed = session();
    commit(removed.root);
    fs.rmSync(path.join(removed.root, SOURCE_FILE));
    await shell(removed, `rm ${SOURCE_FILE}`, 1);
    const reminder = await removed.stop();
    expect(reminder).toContain(CAPTURE);
    // The call is only reported after it ran, so the deletion is its own.
    expect(reminder).toContain(SOURCE_FILE);
  });

  test("reports a lowered evidence floor of a Kibi call once it has run", async () => {
    const s = session(flooredWorkspace());
    const args = {
      type: "req",
      id: "REQ-floor",
      properties: { required_evidence: "tested" },
    };
    expect(
      await s.tool("mcp", { name: "kb_upsert", arguments: args }, undefined),
    ).toBe("");
    expect(await mcp(s, "kb_upsert", args)).toContain(
      "lowers the evidence REQ-floor must reach from proved to tested",
    );
    expect(await mcp(s, "kb_upsert", args)).toBe("");
  });

  test("keeps no lowering notice without a call id, and drops a failed call's", async () => {
    const s = session(flooredWorkspace());
    const args = {
      type: "req",
      id: "REQ-floor",
      properties: { required_evidence: "tested" },
    };
    const profile = {
      tool_name: "kibi-kb_upsert",
      tool_input: {},
      tool_profile: {
        name: "mcp",
        input: { name: "kb_upsert", arguments: args },
      },
    };
    await s.send("PreToolUse", profile);
    expect(
      await s.send("PostToolUse", {
        ...profile,
        tool_result: {},
        tool_profile: { ...profile.tool_profile, result: { content: [] } },
      }),
    ).toBe("");
    await s.tool("mcp", { name: "kb_upsert", arguments: args });
    expect(await mcp(s, "kb_upsert", args, true)).toBe("");
    expect(await mcp(s, "kb_upsert", args)).toBe("");
  });

  test("reports a lowered floor and a changed level of files a call wrote", async () => {
    const s = session(flooredWorkspace());
    commit(s.root);
    fs.writeFileSync(path.join(s.root, FLOOR_REQUIREMENT), floored("tested"));
    expect(await edit(s, FLOOR_REQUIREMENT)).toContain(
      "lowers the evidence REQ-floor must reach from proved to tested",
    );
    fs.writeFileSync(
      path.join(s.root, ".kb/setup.json"),
      '{"level":"remember"}\n',
    );
    expect(await shell(s, "npx kibi init --level remember")).toContain(
      "changes the Kibi level from test to remember",
    );
  });

  test("drops an unnamed session's markers when a session starts", async () => {
    const s = session();
    const unnamed = { session_id: undefined };
    await s.send("PostToolUse", {
      ...unnamed,
      tool_profile: {
        name: "file.modify",
        input: {
          operations: [{ kind: "edit", path: path.join(s.root, SOURCE_FILE) }],
        },
        result: {},
      },
    });
    await s.send("SessionStart", unnamed);
    expect(await s.send("Stop", unnamed)).not.toContain(CAPTURE);
  });

  test("keeps one session's edits out of another's reminder", async () => {
    const s = session();
    await edit(s, SOURCE_FILE);
    expect(await s.send("Stop", { session_id: "s2" })).toBe("");
    expect(await s.stop()).toContain(SOURCE_FILE);
  });

  test("does not ask to record a restated rule", async () => {
    const s = session();
    expect(
      await s.send("UserPromptSubmit", {
        prompt: "Checkout totals must round to cents.",
      }),
    ).toBe("");
  });

  test("gives no rows for a linked file that is not source", async () => {
    const s = session();
    fs.appendFileSync(
      path.join(s.root, ".kb/symbols.yaml"),
      "  - id: SYM-notes\n    title: notes\n    sourceFile: notes.txt\n    relationships:\n      - type: implements\n        target: REQ-checkout-rounding\n",
    );
    fs.writeFileSync(path.join(s.root, "notes.txt"), "round\n");
    expect(await read(s, "notes.txt")).toBe("");
  });

  test("says nothing about unowned files when the symbol manifest is unreadable", async () => {
    const s = session();
    fs.writeFileSync(path.join(s.root, ".kb/symbols.yaml"), "symbols: [\n");
    expect(await edit(s, SOURCE_FILE)).toBe("");
  });

  test("marks source as edited only when a source file changed", async () => {
    const notes = session();
    await edit(notes, "notes.txt");
    expect(await notes.stop()).toBe("");
    const mixed = session();
    await modify(
      mixed,
      { kind: "write", path: path.join(mixed.root, SOURCE_FILE) },
      { kind: "write", path: path.join(mixed.root, "notes.txt") },
    );
    expect(await mixed.stop()).toContain(CAPTURE);
  });

  test("marks source as edited for a deletion only when source went", async () => {
    for (const [files, asked] of [
      ["notes.txt", false],
      [`${SOURCE_FILE} notes.txt`, true],
    ] as const) {
      const s = session();
      fs.writeFileSync(path.join(s.root, "notes.txt"), "n\n");
      commit(s.root);
      for (const file of files.split(" ")) fs.rmSync(path.join(s.root, file));
      await shell(s, `rm ${files}`, 1);
      expect((await s.stop()).includes(CAPTURE)).toBe(asked);
    }
  });

  test("hands the capture template only to a session that stated a rule", async () => {
    const quiet = session();
    const answer = JSON.parse(await edit(quiet, SOURCE_FILE));
    expect(answer.additional_context.startsWith("\n")).toBe(false);
    expect(answer.additional_context).not.toContain("fill in this template");
    const ruled = session();
    await ruled.send("UserPromptSubmit", {
      prompt: "Helpers must never throw.",
    });
    const both = JSON.parse(await edit(ruled, FIRM_FILE)).additional_context;
    expect(both).toContain("fill in this template");
    expect(both).toContain("\n\nKibi: this edit changed");
  });

  test("shows no read rows for a file the same command edits", async () => {
    const answers: string[] = [];
    for (const command of [
      `sed -i 's/1/2/' ${FIRM_FILE}`,
      `cat ${FIRM_FILE} && sed -i 's/1/2/' ${FIRM_FILE}`,
    ]) {
      const s = session();
      answers.push((await shell(s, command)).replaceAll(s.root, "<root>"));
    }
    expect(answers[1]).toBe(answers[0] as string);
  });

  test("counts a shell record that reports no exit code, and no failed check", async () => {
    const unknown = session();
    await unknown.tool(
      "shell",
      { command: "npx --no-install kibi record --input rule.json" },
      { output: "" },
    );
    expect(await unknown.stop()).toContain(SIGNOFF);
    const failed = session();
    await edit(failed, SOURCE_FILE);
    await shell(
      failed,
      "npx --no-install kibi check --changed src/helper.ts",
      1,
    );
    expect(await failed.stop()).toContain("without a Kibi impact check");
  });

  test("asks for no signoff after a plan whose requirements are unknown", async () => {
    const s = session();
    await shell(s, "npx --no-install kibi apply-plan --input plan.json");
    expect(await s.stop()).not.toContain(SIGNOFF);
  });

  test("reads the level settings only after a successful level command", async () => {
    const changed = () => {
      const s = session();
      commit(s.root);
      fs.writeFileSync(
        path.join(s.root, ".kb/setup.json"),
        '{"level":"remember"}\n',
      );
      return s;
    };
    expect(await shell(changed(), "ls")).toBe("");
    expect(await shell(changed(), "npx kibi init --level remember", 1)).toBe(
      "",
    );
    const viaPackage = session();
    fs.writeFileSync(path.join(viaPackage.root, "package.json"), "{}\n");
    commit(viaPackage.root);
    fs.writeFileSync(
      path.join(viaPackage.root, "package.json"),
      '{"kibi":{"level":"remember"}}\n',
    );
    expect(await shell(viaPackage, "npx kibi init --level remember")).toContain(
      "changes the Kibi level from test to remember",
    );
  });

  test("reports one lowered floor once per session", async () => {
    const s = session(flooredWorkspace());
    commit(s.root);
    fs.writeFileSync(path.join(s.root, FLOOR_REQUIREMENT), floored("tested"));
    expect(await edit(s, FLOOR_REQUIREMENT)).toContain("lowers the evidence");
    expect(await edit(s, FLOOR_REQUIREMENT)).not.toContain(
      "lowers the evidence",
    );
  });

  test("holds a lowering notice in a private file named by the call", async () => {
    const s = session(flooredWorkspace());
    const notices = path.join(
      agentPluginStateDir(s.root, s.env),
      "held-notices",
    );
    const held = path.join(
      notices,
      createHash("sha256").update("s1").digest("hex").slice(0, 32),
    );
    await s.tool("file.modify", {
      operations: [{ kind: "write", path: FLOOR_REQUIREMENT }],
    });
    expect(fs.existsSync(held)).toBe(false);
    await s.tool("mcp", {
      name: "kb_upsert",
      arguments: {
        type: "req",
        id: "REQ-floor",
        properties: { required_evidence: "tested" },
      },
    });
    const [marker, ...rest] = fs.readdirSync(held);
    expect(rest).toEqual([]);
    expect(marker).toMatch(/^[0-9a-f]{32}$/);
    expect(fs.statSync(path.join(held, marker as string)).mode & 0o777).toBe(
      0o600,
    );
  });

  test.each(["Stop", "UserPromptSubmit"])(
    "forgets at %s the notice of a call that never finished",
    async (event) => {
      const s = session(flooredWorkspace());
      const args = {
        type: "req",
        id: "REQ-floor",
        properties: { required_evidence: "tested" },
      };
      await s.tool("mcp", { name: "kb_upsert", arguments: args });
      await s.send(event, { prompt: "Carry on" });
      expect(await mcp(s, "kb_upsert", args)).toBe("");
    },
  );

  test.each([
    "kibi-kb_upsert",
    "Kibi-dev-2-kb_upsert",
    "kibi_kb_upsert",
    "kibi__kb_upsert",
    "kibi___kb_upsert",
    "mcp__kibi__kb_upsert",
    "mcp__kibi-dev__kb_upsert",
    "mcp__plugin_kibi-claude_kibi__kb_upsert",
    "mcp__plugin_acme2_kibi-dev__kb_upsert",
    "mcp_kibi.kb_upsert",
    "mcp_kibi-dev.kb_upsert",
    "MCP:kb_upsert",
  ])("takes %s for a Kibi call", (toolName) => {
    expect(mcpEvent(toolName)?.profile?.name).toBe("mcp");
  });

  test.each([
    "other-kb_upsert",
    "notkibi_kb_upsert",
    "notkibi-kb_upsert",
    "kibiproj-kb_upsert",
    "mcp__other__kb_upsert",
    "mcp__notkibi__kb_upsert",
    "xmcp__kibi__kb_upsert",
    "mcp_notkibi.kb_upsert",
    "other_MCP:kb_upsert",
    "kb_upsert",
    "kibi-kb_query",
    "kibi-kb_upsert.other-kb_upsert",
    undefined,
  ])("does not take %s for a Kibi kb_upsert", (toolName) => {
    expect(mcpEvent(toolName)?.profile).toBeUndefined();
  });

  test("tells a newer knowledge base only to upgrade", async () => {
    const root = createWorkspace();
    fs.writeFileSync(
      path.join(root, ".kb/manifest.json"),
      '{"manifestVersion":1,"schemaVersion":999}\n',
    );
    const s = session(root);
    expect(await read(s, FIRM_FILE)).toBe("");
    expect(await s.send("UserPromptSubmit", { prompt: "Hi" })).toContain(
      "Upgrade Kibi",
    );
    expect(await s.send("SessionStart")).toContain("Upgrade Kibi");
    expect(await s.send("Stop")).toBe("");
  });

  test("ignores an event it does not know and a call with no profile", async () => {
    const s = session();
    expect(await s.send("SubagentStop")).toBe("");
    expect(
      await s.send("PostToolUse", { tool_name: "x", tool_input: {} }),
    ).toBe("");
  });

  test("writes opt-in usage rows for lookups, edits and reminders", async () => {
    const s = session(createWorkspace(), { KIBI_DIAGNOSTIC_MODE: "1" });
    await s.send("SessionStart");
    await s.send("UserPromptSubmit", { prompt: "Rename it." });
    await s.send("UserPromptSubmit", { prompt: "Helpers must never throw." });
    await mcp(s, "kb_search", { query: "rounding" });
    await shell(s, "npx --no-install kibi search rounding");
    await shell(s, "ls");
    await shell(s, `sed -i 's/1/2/' ${FIRM_FILE}`);
    await modify(s, {
      kind: "move",
      from: path.join(s.root, ".kb/a.md"),
      to: path.join(s.root, FIRM_FILE),
    });
    await edit(s, "notes.txt");
    await s.stop();
    await s.stop();
    const rows = fs
      .readFileSync(path.join(s.root, ".kb/usage.log"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(
      rows.every(
        (row) => row.host === "agent-plugin" && row.session_id === "s1",
      ),
    ).toBe(true);
    const linked = ["REQ-checkout-rounding", "REQ-currency-display"];
    expect(
      rows.map((row) => [
        row.tool,
        row.host_tool,
        row.hook_action,
        row.path_kind,
        row.path,
        row.requirement_ids,
        row.kb_operation,
      ]),
    ).toEqual(
      [
        ["hook_SessionStart", null, "session_start"],
        ["hook_UserPromptSubmit", null, "prompt_silent"],
        ["hook_UserPromptSubmit", null, "prompt_rule_note"],
        ["hook_PostToolUse", "mcp", "kb_usage", null, null, [], "kb_search"],
        ["hook_PostToolUse", "shell", "kb_usage", null, null, [], "kb_search"],
        [
          "hook_PostToolUse",
          "shell",
          "shell_edit_note",
          "source",
          null,
          linked,
        ],
        [
          "hook_PostToolUse",
          "file.modify",
          "edited",
          "source",
          FIRM_FILE,
          linked,
        ],
        [
          "hook_PostToolUse",
          "file.modify",
          "edit_snippet",
          "source",
          null,
          linked,
        ],
        ["hook_PostToolUse", "file.modify", "edit_silent", "other"],
        ["hook_Stop", null, "stop_capture_reminder"],
      ].map(
        ([tool, host, action, kind = null, file = null, ids = [], op = null]) =>
          [tool, host, action, kind, file, ids, op] as unknown[],
      ),
    );
  });

  test("names a read and each kind of stop reminder in the usage rows", async () => {
    const actions = async (run: (s: Session) => Promise<unknown>) => {
      const s = session(createWorkspace(), { KIBI_DIAGNOSTIC_MODE: "1" });
      await run(s);
      return fs
        .readFileSync(path.join(s.root, ".kb/usage.log"), "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line).hook_action);
    };
    expect(await actions((s) => read(s, FIRM_FILE))).toEqual(["read_snippet"]);
    expect(
      await actions(async (s) => {
        await mcp(s, "kb_record", { statement: "x", saidBy: "user" });
        await s.stop();
      }),
    ).toContain("stop_signoff_reminder");
    expect(
      await actions(async (s) => {
        await edit(s, SOURCE_FILE);
        await s.stop();
        await edit(s, "src/later.ts");
        await s.stop();
      }),
    ).toContain("stop_reminder");
    expect(
      await actions(async (s) => {
        assumeOnFirmRequirement(s.root);
        await s.send("PreToolUse", {
          tool_name: "Bash",
          tool_input: { command: "gh pr create --fill" },
        });
      }),
    ).toEqual(["pull_request_refused"]);
  });
});

describe("the process entry", () => {
  test("writes nothing when anything goes wrong", async () => {
    let ran = false;
    await runHookCli(async () => {
      ran = true;
    });
    expect(ran).toBe(true);
    await expect(
      runHookCli(async () => {
        throw new Error("boom");
      }),
    ).resolves.toBeUndefined();
  });

  test("runs only when invoked as a script", async () => {
    let started = 0;
    const start = async () => {
      started += 1;
    };
    await runHookCliIfMain(false, start);
    expect(started).toBe(0);
    await runHookCliIfMain(true, start);
    expect(started).toBe(1);
  });

  test("recognises its own path, also through a symlink", () => {
    const root = temp("kibi-ap-link-");
    const script = path.join(root, "run.mjs");
    fs.writeFileSync(script, "");
    const url = pathToFileURL(script).href;
    expect(isInvokedAsCli(undefined, url)).toBe(false);
    expect(isInvokedAsCli(script, url)).toBe(true);
    fs.symlinkSync(root, path.join(root, "alias"));
    expect(isInvokedAsCli(path.join(root, "alias/run.mjs"), url)).toBe(true);
    expect(isInvokedAsCli(path.join(root, "gone.mjs"), url)).toBe(false);
  });

  test("main records which route ran it", async () => {
    const traces = temp("kibi-ap-routes-");
    const previous = process.env[ROUTE_TRACE_ENV];
    process.env[ROUTE_TRACE_ENV] = traces;
    const stdin = Object.getOwnPropertyDescriptor(process, "stdin");
    Object.defineProperty(process, "stdin", {
      configurable: true,
      value: (async function* () {
        yield "{}";
      })(),
    });
    try {
      await main();
    } finally {
      if (stdin) Object.defineProperty(process, "stdin", stdin);
      if (previous === undefined)
        Reflect.deleteProperty(process.env, ROUTE_TRACE_ENV);
      else process.env[ROUTE_TRACE_ENV] = previous;
    }
    const [file] = fs.readdirSync(traces);
    expect(
      JSON.parse(fs.readFileSync(path.join(traces, file as string), "utf8")),
    ).toMatchObject({ route: "hook", name: "agent-plugin" });
  });

  test("main writes one result, or no bytes at all", async () => {
    const written: string[] = [];
    const out = spyOn(process.stdout, "write").mockImplementation(((
      chunk: string,
    ) => {
      written.push(chunk);
      return true;
    }) as typeof process.stdout.write);
    const root = createWorkspace();
    const data = temp("kibi-ap-main-");
    const previous = process.env.PLUGIN_DATA;
    process.env.PLUGIN_DATA = data;
    const stdin = Object.getOwnPropertyDescriptor(process, "stdin");
    const feed = (payload: string) =>
      Object.defineProperty(process, "stdin", {
        configurable: true,
        value: (async function* () {
          yield payload;
        })(),
      });
    try {
      feed(
        JSON.stringify({
          hook_event_name: "SessionStart",
          session_id: "m",
          cwd: root,
        }),
      );
      await main();
      expect(written).toHaveLength(1);
      expect(JSON.parse(written[0] as string).additional_context).toContain(
        "kb_search",
      );
      feed("{}");
      await main();
      expect(written).toHaveLength(1);
    } finally {
      out.mockRestore();
      if (stdin) Object.defineProperty(process, "stdin", stdin);
      if (previous === undefined)
        Reflect.deleteProperty(process.env, "PLUGIN_DATA");
      else process.env.PLUGIN_DATA = previous;
    }
  });
});
