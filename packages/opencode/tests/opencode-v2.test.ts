import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createDecisionHooks } from "../src/decision-hooks";
import pluginDefinition from "../src/index";
import { bundledSkillsDirectory } from "../src/kibi-skills";
import { markV1Loaded, resetV1Loaded } from "../src/load-state";
import {
  _setConsoleError,
  operationalLogFile,
  setLogFile,
} from "../src/logger";
import {
  KIBI_OPENCODE_PLUGIN_ID,
  type V2CommandDefinition,
  type V2PluginContext,
  type V2SessionContextHookInput,
  type V2ToolExecuteAfterInput,
  type V2ToolExecuteBeforeInput,
  appendNoteToV2Result,
  commandText,
  createPluginDefinition,
  createV2Setup,
  createWriteTracker,
  extractPatchFileOperations,
  legacyEventsFromToolExecution,
  legacyInputFromV2Context,
  missingV2Domains,
  registerSessionDecisionBridge,
  registerSkills,
} from "../src/opencode-v2";
import kibiOpencodePlugin from "../src/plugin";
import type { Hooks, PluginInput } from "../src/plugin";

type Registered = {
  context?: (input: V2SessionContextHookInput) => Promise<void> | void;
  toolBefore?: (input: V2ToolExecuteBeforeInput) => Promise<void> | void;
  tool?: (input: V2ToolExecuteAfterInput) => Promise<void> | void;
  commands: V2CommandDefinition[];
  disposed: string[];
  prompts: Array<{
    sessionID: string;
    text: string;
    delivery?: unknown;
    files?: unknown;
  }>;
};

function fakeContext(directory = "/repo/app", project = "/repo") {
  const registered: Registered = { commands: [], disposed: [], prompts: [] };
  const context: V2PluginContext = {
    location: { directory, project: { directory: project } },
    session: {
      hook: async (_name, callback) => {
        registered.context = callback;
        return { dispose: () => void registered.disposed.push("session") };
      },
      prompt: async (input) => {
        registered.prompts.push(input);
      },
    },
    tool: {
      hook: (async (name: string, callback: unknown) => {
        if (name === "execute.before") {
          registered.toolBefore = callback as Registered["toolBefore"];
          return {
            dispose: () => void registered.disposed.push("tool.before"),
          };
        }
        registered.tool = callback as Registered["tool"];
        return { dispose: () => void registered.disposed.push("tool") };
      }) as NonNullable<V2PluginContext["tool"]>["hook"],
    },
    command: {
      transform: async (callback) => {
        callback({ add: (definition) => registered.commands.push(definition) });
        return { dispose: () => void registered.disposed.push("command") };
      },
    },
  };
  return { context, registered };
}

describe("OpenCode v2 plugin definition", () => {
  test("default export satisfies the v2 { id, setup } module contract", () => {
    // OpenCode v2 rejects function-valued default exports (Expected object).
    expect(typeof pluginDefinition).toBe("object");
    expect(pluginDefinition).not.toBeNull();
    expect(typeof pluginDefinition.id).toBe("string");
    expect(pluginDefinition.id).toBe(KIBI_OPENCODE_PLUGIN_ID);
    expect(typeof pluginDefinition.setup).toBe("function");
  });

  test("default export still satisfies the v1 { id, server } module contract", () => {
    // OpenCode v1 >= 1.4 reads default.server; it must be the v1 plugin and
    // the definition must not also declare a tui entrypoint.
    expect(pluginDefinition.server).toBe(kibiOpencodePlugin);
    expect("tui" in pluginDefinition).toBe(false);
  });

  test("createPluginDefinition wires server and setup to the same plugin", () => {
    const plugin = async () => ({});
    const definition = createPluginDefinition(plugin);
    expect(definition.server).toBe(plugin);
    expect(typeof definition.setup).toBe("function");
  });
});

describe("legacyInputFromV2Context", () => {
  test("uses the project directory as worktree and location as directory", () => {
    const { context } = fakeContext("/repo/app", "/repo");
    expect(legacyInputFromV2Context(context)).toEqual({
      worktree: "/repo",
      directory: "/repo/app",
      sendPrompt: expect.any(Function),
    });
  });

  test("falls back to the location directory without project info", () => {
    expect(
      legacyInputFromV2Context({ location: { directory: "/solo" } }),
    ).toEqual({
      worktree: "/solo",
      directory: "/solo",
      sendPrompt: expect.any(Function),
    });
  });
});

describe("extractPatchFileOperations", () => {
  test("maps patch markers to file lifecycle events", () => {
    const patch = [
      "*** Begin Patch",
      "*** Add File: src/new.ts",
      "+export {};",
      "*** Update File: src/old.ts",
      "*** Move to: src/renamed.ts",
      "@@",
      "-a",
      "+b",
      "*** Delete File: src/gone.ts",
      "*** End Patch",
    ].join("\n");
    expect(extractPatchFileOperations(patch)).toEqual([
      { type: "file.created", file: "src/new.ts" },
      { type: "file.deleted", file: "src/old.ts" },
      { type: "file.created", file: "src/renamed.ts" },
      { type: "file.deleted", file: "src/gone.ts" },
    ]);
  });
});

describe("legacyEventsFromToolExecution", () => {
  const base = { sessionID: "ses_1", id: "call_1" } as const;

  test("always emits a tool.execute.after event", () => {
    const events = legacyEventsFromToolExecution(
      { ...base, tool: "kb_search", input: {}, status: "completed" },
      "/repo",
    );
    expect(events).toEqual([
      {
        type: "tool.execute.after",
        properties: {
          tool: "kb_search",
          sessionID: "ses_1",
          callID: "call_1",
          status: "completed",
          args: {},
        },
      },
    ]);
  });

  test("write reports file.created when the file did not exist", () => {
    const created = legacyEventsFromToolExecution(
      {
        ...base,
        tool: "write",
        input: { path: "src/new.ts" },
        status: "completed",
        result: { output: { existed: false } },
      },
      "/repo",
    );
    expect(created[1]).toEqual({
      type: "file.created",
      properties: { file: path.resolve("/repo", "src/new.ts") },
    });
    const overwritten = legacyEventsFromToolExecution(
      {
        ...base,
        tool: "write",
        input: { path: "src/old.ts" },
        status: "completed",
        result: { output: { existed: true } },
      },
      "/repo",
    );
    expect(overwritten[1]?.type).toBe("file.edited");
  });

  test("derives file.edited from edit/write tools and resolves relative paths", () => {
    const edit = legacyEventsFromToolExecution(
      {
        ...base,
        tool: "edit",
        input: { path: "src/a.ts" },
        status: "completed",
      },
      "/repo",
    );
    expect(edit[1]).toEqual({
      type: "file.edited",
      properties: { file: path.resolve("/repo", "src/a.ts") },
    });
    const write = legacyEventsFromToolExecution(
      {
        ...base,
        tool: "write",
        input: { path: "/abs/b.ts" },
        status: "completed",
      },
      "/repo",
    );
    expect(write[1]).toEqual({
      type: "file.edited",
      properties: { file: "/abs/b.ts" },
    });
  });

  test("derives lifecycle events from patch tool input", () => {
    const events = legacyEventsFromToolExecution(
      {
        ...base,
        tool: "patch",
        input: { patchText: "*** Delete File: x.ts\n" },
        status: "completed",
      },
      "/repo",
    );
    expect(events[1]).toEqual({
      type: "file.deleted",
      properties: { file: path.resolve("/repo", "x.ts") },
    });
  });

  test("failed tool calls emit no file lifecycle events", () => {
    const events = legacyEventsFromToolExecution(
      { ...base, tool: "edit", input: { path: "a.ts" }, status: "error" },
      "/repo",
    );
    expect(events.map((event) => event.type)).toEqual(["tool.execute.after"]);
  });
});

describe("createV2Setup", () => {
  test("passes a synthesized legacy input to the v1 plugin", async () => {
    let seen: PluginInput | undefined;
    const setup = createV2Setup(async (input) => {
      seen = input;
      return {};
    });
    const { context, registered } = fakeContext();
    await setup(context);
    expect(seen).toEqual({
      worktree: "/repo",
      directory: "/repo/app",
      sendPrompt: expect.any(Function),
    });
    expect(registered.context).toBeUndefined();
    expect(registered.tool).toBeUndefined();
    expect(registered.commands).toEqual([]);
  });

  test("bridges system.transform onto session context hook", async () => {
    const hooks: Hooks = {
      "experimental.chat.system.transform": async (_input, output) => {
        output.system.push("kibi guidance");
      },
    };
    const { context, registered } = fakeContext();
    await createV2Setup(async () => hooks)(context);
    const request: V2SessionContextHookInput = {
      sessionID: "ses_1",
      system: [{ type: "text", text: "base prompt" }],
    };
    await registered.context?.(request);
    expect(request.system).toEqual([
      { type: "text", text: "base prompt" },
      { type: "text", text: "kibi guidance" },
    ]);
  });

  test("bridges tool.execute.after and event hooks onto the tool domain", async () => {
    const afterCalls: unknown[] = [];
    const events: Array<{ type: string }> = [];
    const hooks: Hooks = {
      "tool.execute.after": async (input, output) => {
        afterCalls.push({ input, output });
      },
      event: async ({ event }) => {
        events.push(event as { type: string });
      },
    };
    const { context, registered } = fakeContext();
    await createV2Setup(async () => hooks)(context);
    await registered.tool?.({
      tool: "edit",
      sessionID: "ses_1",
      id: "call_1",
      input: { path: "src/a.ts" },
      status: "completed",
      result: { output: "ok" },
    });
    expect(afterCalls).toEqual([
      {
        input: { tool: "edit", sessionID: "ses_1", args: { path: "src/a.ts" } },
        output: { status: "completed", result: { output: "ok" } },
      },
    ]);
    expect(events.map((event) => event.type)).toEqual([
      "tool.execute.after",
      "file.edited",
    ]);
  });

  test("bridges tool.execute.before and lets hold errors propagate", async () => {
    const beforeCalls: unknown[] = [];
    const hooks: Hooks = {
      "tool.execute.before": async (input, output) => {
        beforeCalls.push({ input, output });
        throw new Error("firm requirement hold");
      },
    };
    const { context, registered } = fakeContext();
    await createV2Setup(async () => hooks)(context);
    await expect(
      registered.toolBefore?.({
        tool: "edit",
        sessionID: "ses_1",
        id: "call_1",
        input: { path: "src/a.ts" },
      }),
    ).rejects.toThrow("firm requirement hold");
    expect(beforeCalls).toEqual([
      {
        input: { tool: "edit", sessionID: "ses_1" },
        output: { args: { path: "src/a.ts" } },
      },
    ]);
  });

  test("v2 tool.execute.before runs the firm-requirement guard and surfaces its notice", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-opencode-v2-"));
    try {
      const put = (relative: string, content: string) => {
        const target = path.join(root, relative);
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, content);
      };
      put(".kb/manifest.json", "{}\n");
      put(
        ".kb/symbols.yaml",
        "symbols:\n  - id: SYM-computeTotal\n    title: computeTotal\n    sourceFile: src/checkout.ts\n    relationships:\n      - type: implements\n        target: REQ-checkout-rounding\n",
      );
      put(
        ".kb/requirements/REQ-checkout-rounding.md",
        "---\nid: REQ-checkout-rounding\ntitle: Checkout totals round to cents\nstatus: open\norigin:\n  kind: human\n  recorded_at: '2026-10-01T00:00:00Z'\n---\n",
      );
      put("src/checkout.ts", "export const computeTotal = 1;\n");
      const decisions = createDecisionHooks({
        workspaceRoot: root,
        stateRoot: path.join(root, ".state"),
        env: {},
      });
      const hooks: Hooks = {
        "tool.execute.before": async (toolCall, output) => {
          decisions.beforeTool(
            toolCall?.tool,
            toolCall?.sessionID,
            output?.args,
          );
        },
      };
      const { context, registered } = fakeContext();
      await createV2Setup(async () => hooks)(context);
      const edit = {
        tool: "edit",
        sessionID: "ses_1",
        id: "call_1",
        input: { filePath: path.join(root, "src/checkout.ts") },
      };
      await expect(registered.toolBefore?.(edit)).rejects.toThrow(
        "implements a firm requirement",
      );
      await expect(registered.toolBefore?.(edit)).resolves.toBeUndefined();
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("registers config-provided commands through command.transform", async () => {
    const hooks: Hooks = {
      config: async (config) => {
        const target = config as unknown as {
          command: Record<string, { template: string; description?: string }>;
        };
        target.command["kibi-bootstrap"] = {
          template: "# /kibi-bootstrap",
          description: "Bootstrap Kibi",
        };
      },
    };
    const { context, registered } = fakeContext();
    await createV2Setup(async () => hooks)(context);
    expect(registered.commands.map((command) => command.name)).toEqual([
      "kibi-bootstrap",
    ]);
    expect(registered.commands[0]?.description).toBe("Bootstrap Kibi");
    await registered.commands[0]?.execute({
      sessionID: "ses_1",
      delivery: "queue",
    });
    expect(registered.prompts).toEqual([
      { sessionID: "ses_1", text: "# /kibi-bootstrap", delivery: "queue" },
    ]);
  });

  test("a throwing hook is reported instead of failing the host call", async () => {
    const hooks: Hooks = {
      "experimental.chat.system.transform": async () => {
        throw new Error("transform boom");
      },
      "tool.execute.after": async () => {
        throw new Error("tool boom");
      },
    };
    const { context, registered } = fakeContext();
    await createV2Setup(async () => hooks)(context);
    const logged: unknown[][] = [];
    _setConsoleError((...args: unknown[]) => {
      logged.push(args);
    });
    try {
      await registered.context?.({ sessionID: "ses_1", system: [] });
      await registered.tool?.({
        tool: "edit",
        sessionID: "ses_1",
        input: { path: "a.ts" },
        status: "completed",
      });
    } finally {
      _setConsoleError(null);
    }
    expect(logged.map((args) => String(args[1]))).toEqual([
      expect.stringContaining("OpenCode v2 session.context hook failed"),
      expect.stringContaining("OpenCode v2 tool.execute.after hook failed"),
    ]);
  });

  test("passes command arguments through to the prompt", async () => {
    const hooks: Hooks = {
      config: async (config) => {
        (
          config as unknown as {
            command: Record<string, { template: string }>;
          }
        ).command["kibi-bootstrap"] = { template: "# /kibi-bootstrap" };
      },
    };
    const { context, registered } = fakeContext();
    await createV2Setup(async () => hooks)(context);
    await registered.commands[0]?.execute({
      sessionID: "ses_1",
      prompt: { text: "focus on billing", files: [] },
    });
    expect(registered.prompts).toEqual([
      {
        sessionID: "ses_1",
        text: "# /kibi-bootstrap\n\nfocus on billing",
        files: [],
      },
    ]);
  });

  test("a failing domain registration does not block the others", async () => {
    const hooks: Hooks = {
      "experimental.chat.system.transform": () => {},
      event: () => {},
    };
    const { context, registered } = fakeContext();
    const broken: V2PluginContext = {
      ...context,
      session: {
        hook: async () => {
          throw new Error("unsupported");
        },
      },
    };
    const logged: unknown[][] = [];
    _setConsoleError((...args: unknown[]) => {
      logged.push(args);
    });
    try {
      await createV2Setup(
        async () => hooks,
        () => false,
      )(broken);
    } finally {
      _setConsoleError(null);
    }
    expect(typeof registered.tool).toBe("function");
    expect(String(logged[0]?.[1])).toContain(
      "OpenCode v2 session.context registration failed",
    );
    // The idle hook is refused too, and the one notice says so.
    expect(logged.map((line) => String(line[1]))).toEqual([
      expect.stringContaining("session.context registration failed"),
      expect.stringContaining("session.experimental.idle registration failed"),
      expect.stringContaining("the idle hook (the record-or-signoff"),
    ]);
  });

  test("cleanup disposes every registration", async () => {
    const hooks: Hooks = {
      "experimental.chat.system.transform": () => {},
      event: () => {},
      config: (config) => {
        (config as unknown as { command: Record<string, unknown> }).command.x =
          { template: "t" };
      },
    };
    const { context, registered } = fakeContext();
    const cleanup = await createV2Setup(
      async () => hooks,
      () => false,
    )(context);
    await cleanup();
    expect(registered.disposed.sort()).toEqual([
      "command",
      "session",
      "session",
      "tool",
      "tool.before",
    ]);
  });
});

describe("commandText", () => {
  test("expands $ARGUMENTS or appends arguments like OpenCode templates", () => {
    expect(commandText("run $ARGUMENTS now", "x y")).toBe("run x y now");
    expect(commandText("template", "extra")).toBe("template\n\nextra");
    expect(commandText("template", "  ")).toBe("template");
    expect(commandText("template", undefined)).toBe("template");
  });
});

describe("OpenCode v2 after-hook note write-back", () => {
  const setup = async (note: string | undefined) => {
    const hooks: Hooks = {
      "tool.execute.after": async (_input, output) => {
        if (output && note !== undefined) output.output = note;
      },
    };
    const { context, registered } = fakeContext();
    await createV2Setup(async () => hooks)(context);
    return registered;
  };

  test("adds the note to a content array result", async () => {
    const registered = await setup("Kibi: 2 rows");
    const result = { content: [{ type: "text", text: "file body" }] };
    await registered.tool?.({
      tool: "read",
      sessionID: "ses_1",
      input: { path: "src/a.ts" },
      status: "completed",
      result,
    });
    expect(result.content).toEqual([
      { type: "text", text: "file body" },
      { type: "text", text: "Kibi: 2 rows" },
    ]);
  });

  test("appends to a string content result", async () => {
    const registered = await setup("Kibi: note");
    const result = { content: "grep output" };
    await registered.tool?.({
      tool: "grep",
      sessionID: "ses_1",
      input: {},
      status: "completed",
      result,
    });
    expect(result.content).toBe("grep output\n\nKibi: note");
  });

  test("appends to a string output when there is no content", async () => {
    const registered = await setup("Kibi: note");
    const result = { output: "ran ok" };
    await registered.tool?.({
      tool: "bash",
      sessionID: "ses_1",
      input: {},
      status: "completed",
      result,
    });
    expect(result.output).toBe("ran ok\n\nKibi: note");
  });

  test("keeps structured output visible when adding content", async () => {
    const registered = await setup("Kibi: note");
    const result: { output: unknown; content?: unknown } = {
      output: { existed: true },
    };
    await registered.tool?.({
      tool: "edit",
      sessionID: "ses_1",
      input: {},
      status: "completed",
      result,
    });
    expect(result.output).toEqual({ existed: true });
    expect(result.content).toEqual([
      { type: "text", text: '{"existed":true}' },
      { type: "text", text: "Kibi: note" },
    ]);
  });

  test("creates content for an empty result", async () => {
    const registered = await setup("Kibi: note");
    const result: { content?: unknown } = {};
    await registered.tool?.({
      tool: "edit",
      sessionID: "ses_1",
      input: {},
      status: "completed",
      result,
    });
    expect(result.content).toEqual([{ type: "text", text: "Kibi: note" }]);
  });

  test("leaves error results untouched", async () => {
    const registered = await setup("Kibi: note");
    const error = { message: "boom" };
    const execution: V2ToolExecuteAfterInput = {
      tool: "read",
      sessionID: "ses_1",
      input: {},
      status: "error",
      error,
    };
    await registered.tool?.(execution);
    expect(error).toEqual({ message: "boom" });
    expect(appendNoteToV2Result(execution, "x")).toBe(false);
  });

  test("leaves the result unchanged when there is no note", async () => {
    const registered = await setup(undefined);
    const result = { content: [{ type: "text", text: "file body" }] };
    await registered.tool?.({
      tool: "read",
      sessionID: "ses_1",
      input: {},
      status: "completed",
      result,
    });
    expect(result).toEqual({ content: [{ type: "text", text: "file body" }] });
  });

  test("ignores a blank note and a non-object result", () => {
    const blank: V2ToolExecuteAfterInput = {
      tool: "read",
      sessionID: "s",
      input: {},
      status: "completed",
      result: { content: [] },
    };
    expect(appendNoteToV2Result(blank, "  ")).toBe(false);
    for (const result of [null, undefined, "text"]) {
      expect(
        appendNoteToV2Result(
          { ...blank, status: "completed", result } as V2ToolExecuteAfterInput,
          "note",
        ),
      ).toBe(false);
    }
  });

  test("replaces an empty string content or output", () => {
    const base = { tool: "read", sessionID: "s", input: {} } as const;
    const a = { content: "" };
    appendNoteToV2Result({ ...base, status: "completed", result: a }, "n");
    expect(a.content).toBe("n");
    const b = { output: "" };
    appendNoteToV2Result({ ...base, status: "completed", result: b }, "n");
    expect(b.output).toBe("n");
  });
});

describe("OpenCode v2 native skills", () => {
  function skillContext() {
    const sources: unknown[] = [];
    const disposed: string[] = [];
    const { context } = fakeContext();
    const withSkill: V2PluginContext = {
      ...context,
      skill: {
        transform: async (callback) => {
          await callback({ source: (source) => sources.push(source) });
          return { dispose: () => void disposed.push("skill") };
        },
      },
    };
    return { context: withSkill, sources, disposed };
  }

  test("setup adds the skills folder this package ships as a directory source", async () => {
    const { context, sources, disposed } = skillContext();
    const cleanup = await createV2Setup(kibiOpencodePlugin)(context);
    expect(sources).toEqual([
      { type: "directory", path: bundledSkillsDirectory() },
    ]);
    await cleanup();
    expect(disposed).toContain("skill");
  });

  test("a host without the skill domain, or no skills folder, registers nothing", async () => {
    const { context } = fakeContext();
    expect(await registerSkills(context, "/pkg/skills")).toBeUndefined();
    const { context: withSkill, sources } = skillContext();
    expect(await registerSkills(withSkill, undefined)).toBeUndefined();
    expect(sources).toEqual([]);
  });
});

describe("OpenCode v2 skills through the 2.x skill editor", () => {
  type Info = {
    id: string;
    name: string;
    description?: string;
    path: string;
    content: string;
  };
  const bundledIds = () =>
    fs
      .readdirSync(bundledSkillsDirectory() as string)
      .filter((name) =>
        fs.existsSync(
          path.join(bundledSkillsDirectory() as string, name, "SKILL.md"),
        ),
      )
      .sort();

  /** `@opencode/plugin` 2.4 `SkillEditor`: list, get, add, update, remove. */
  function editorContext() {
    const skills: Info[] = [];
    const editor = {
      list: () => skills,
      get: (id: string) => skills.find((skill) => skill.id === id),
      add: (skill: Info) => void skills.push(skill),
      update: () => {},
      remove: () => {},
    };
    const context = {
      skill: {
        transform: async (callback: (draft: typeof editor) => void) => {
          callback(editor);
          return { dispose: () => {} };
        },
      },
    } as unknown as V2PluginContext;
    return { context, skills, editor };
  }

  test("adds every bundled skill with its name, description, absolute path and body", async () => {
    const { context, skills } = editorContext();
    await registerSkills(context, bundledSkillsDirectory());
    expect(skills.map((skill) => skill.id)).toEqual(bundledIds());
    const usage = skills.find((skill) => skill.id === "kibi-usage") as Info;
    expect(usage.name).toBe("kibi-usage");
    expect(usage.description).toStartWith("Load before changing code");
    expect(path.isAbsolute(usage.path)).toBe(true);
    expect(usage.path.endsWith(path.join("kibi-usage", "SKILL.md"))).toBe(true);
    expect(usage.content.startsWith("---")).toBe(false);
    expect(usage.content.length).toBeGreaterThan(100);
    // A plain (unquoted) front-matter description is read as written.
    expect(
      skills.find((skill) => skill.id === "kibi-freshness")?.description,
    ).toStartWith("Check exact Git attachment");
  });

  test("a second transform adds nothing twice", async () => {
    const { context, skills } = editorContext();
    await registerSkills(context, bundledSkillsDirectory());
    await registerSkills(context, bundledSkillsDirectory());
    expect(skills).toHaveLength(bundledIds().length);
  });

  test("an editor without list still skips a skill it already has through get", async () => {
    const { context, skills, editor } = editorContext();
    const { list: _list, ...withoutList } = editor;
    const bare = {
      skill: {
        transform: async (callback: (draft: object) => void) => {
          callback(withoutList);
          return { dispose: () => {} };
        },
      },
    } as unknown as V2PluginContext;
    await registerSkills(bare, bundledSkillsDirectory());
    await registerSkills(bare, bundledSkillsDirectory());
    expect(skills).toHaveLength(bundledIds().length);
    expect(context).toBeDefined();
  });

  test("an editor with neither source nor add is left alone", async () => {
    const touched: string[] = [];
    const context = {
      skill: {
        transform: async (callback: (draft: object) => void) => {
          callback({
            list: () => {
              touched.push("list");
              return [];
            },
          });
          return { dispose: () => {} };
        },
      },
    } as unknown as V2PluginContext;
    expect(
      await registerSkills(context, bundledSkillsDirectory()),
    ).toBeDefined();
    expect(touched).toEqual([]);
  });

  test("a skills folder is read for SKILL.md files with a name only", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-skills-"));
    try {
      const write = (dir: string, text: string) => {
        fs.mkdirSync(path.join(root, dir));
        fs.writeFileSync(path.join(root, dir, "SKILL.md"), text);
      };
      write("a", "---\nname: alpha\ndescription: 'single'\n---\nBody A\n");
      write("b", '---\nname: beta\ndescription: "unterminated\n---\nBody B');
      write("c", "no front matter");
      write("d", "---\nid: d\n---\nnameless");
      fs.mkdirSync(path.join(root, "e"));
      fs.writeFileSync(path.join(root, "loose.txt"), "x");
      const { context, skills } = editorContext();
      await registerSkills(context, root);
      expect(
        skills.map((skill) => [skill.id, skill.description, skill.content]),
      ).toEqual([
        ["alpha", "single", "Body A\n"],
        ["beta", '"unterminated', "Body B"],
      ]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("a throwing editor is logged and does not reach OpenCode, and the other domains still register", async () => {
    resetV1Loaded();
    const lines: string[] = [];
    _setConsoleError((...args: unknown[]) => void lines.push(args.join(" ")));
    try {
      const { context, registered } = fakeContext();
      const thrown: unknown[] = [];
      const hostile = {
        ...context,
        skill: {
          transform: async (callback: (draft: object) => unknown) => {
            try {
              callback({
                add: () => {
                  throw new Error("add exploded");
                },
              });
            } catch (err) {
              thrown.push(err);
            }
            return { dispose: () => {} };
          },
        },
        agent: {
          transform: async (callback: (draft: object) => unknown) => {
            try {
              await callback({
                list: () => {
                  throw new Error("list exploded");
                },
                update: () => {},
              });
            } catch (err) {
              thrown.push(err);
            }
            return { dispose: () => {} };
          },
        },
        command: {
          transform: async (callback: (draft: object) => unknown) => {
            try {
              callback({
                add: () => {
                  throw new Error("command exploded");
                },
              });
            } catch (err) {
              thrown.push(err);
            }
            return { dispose: () => {} };
          },
        },
      } as unknown as V2PluginContext;
      const plugin: typeof kibiOpencodePlugin = async () => ({
        "experimental.chat.system.transform": async () => {},
        "tool.execute.after": async () => {},
        config: async (config) => {
          (config as { command?: object }).command = {
            "kibi-bootstrap": { template: "t" },
          };
        },
      });
      await createV2Setup(plugin)(hostile);
      expect(thrown).toEqual([]);
      for (const message of ["skill.transform", "command.transform"]) {
        expect(
          lines.some((line) => line.includes(`${message} transform failed`)),
        ).toBe(true);
      }
      expect(registered.context).toBeDefined();
      expect(registered.tool).toBeDefined();
    } finally {
      _setConsoleError(null);
    }
  });

  test("an asynchronous agent callback that rejects is logged, not left unhandled", async () => {
    const lines: string[] = [];
    _setConsoleError((...args: unknown[]) => void lines.push(args.join(" ")));
    try {
      const { registerAgentGuidance } = await import("../src/opencode-v2");
      let result: unknown;
      const context = {
        agent: {
          transform: async (callback: (draft: object) => unknown) => {
            result = callback({
              list: () => [{ id: "build" }],
              update: () => {
                throw new Error("update exploded");
              },
            });
            await result;
            return { dispose: () => {} };
          },
        },
      } as unknown as V2PluginContext;
      await registerAgentGuidance(context, async (_input, output) => {
        output.system.push("G");
      });
      expect(
        lines.some((line) => line.includes("agent.transform transform failed")),
      ).toBe(true);
    } finally {
      _setConsoleError(null);
    }
  });

  test("an agent editor without list and update is left alone", async () => {
    const { registerAgentGuidance } = await import("../src/opencode-v2");
    let called = false;
    const context = {
      agent: {
        transform: async (callback: (draft: object) => unknown) => {
          await callback({});
          return { dispose: () => {} };
        },
      },
    } as unknown as V2PluginContext;
    await registerAgentGuidance(context, async () => {
      called = true;
    });
    expect(called).toBe(false);
  });
});

describe("OpenCode v2 as the released plugin API offers it", () => {
  /** The domains `@opencode-ai/plugin` 1.19.6 passes to `setup`: no location, session, tool or command editor. */
  function publishedContext() {
    const agents = [
      { id: "build", system: "Build agent." },
      { id: "title", hidden: true },
      { id: "plan" },
    ];
    const sources: unknown[] = [];
    const context = {
      agent: {
        transform: async (
          callback: Parameters<
            NonNullable<NonNullable<V2PluginContext["agent"]>["transform"]>
          >[0],
        ) => {
          await callback({
            list: () => agents,
            update: (id, update) =>
              update(agents.find((agent) => agent.id === id) as never),
          });
          return { dispose: () => {} };
        },
      },
      command: {
        transform: async (callback: (draft: object) => void) => {
          // The published CommandDraft lists, updates and removes only.
          callback({ list: () => [], get: () => undefined });
          return { dispose: () => {} };
        },
      },
      skill: {
        transform: async (
          callback: (draft: { source(source: unknown): void }) => void,
        ) => {
          callback({ source: (source) => sources.push(source) });
          return { dispose: () => {} };
        },
      },
    } as unknown as V2PluginContext;
    return { context, agents, sources };
  }

  const guide: typeof kibiOpencodePlugin = async () => ({
    "experimental.chat.system.transform": async (_input, output) => {
      output.system.push("KIBI GUIDE");
    },
    config: async (config) => {
      (config as { command?: object }).command = {
        "kibi-bootstrap": { template: "t" },
      };
    },
  });

  test("setup runs without a location, carries the guidance in each visible agent's system text and says what is missing once", async () => {
    resetV1Loaded();
    const lines: string[] = [];
    _setConsoleError((...args: unknown[]) => void lines.push(args.join(" ")));
    try {
      const { context, agents, sources } = publishedContext();
      const cleanup = await createV2Setup(guide)(context);
      expect(agents[0]?.system).toBe("Build agent.\n\nKIBI GUIDE");
      expect((agents[1] as { system?: string }).system).toBeUndefined();
      expect((agents[2] as { system?: string }).system).toBe("KIBI GUIDE");
      expect(sources).toEqual([
        { type: "directory", path: bundledSkillsDirectory() },
      ]);
      const notices = lines.filter((line) => line.includes("v2 plugin API"));
      expect(notices).toHaveLength(1);
      expect(notices[0]).toContain("tool before/after hooks");
      expect(notices[0]).toContain("prompt and idle hooks");
      expect(notices[0]).toContain(operationalLogFile());
      await cleanup();
    } finally {
      _setConsoleError(null);
    }
  });

  test("when the v1 entry is loaded in the process the v2 setup adds only skills and stays quiet", async () => {
    markV1Loaded();
    const lines: string[] = [];
    _setConsoleError((...args: unknown[]) => void lines.push(args.join(" ")));
    try {
      const { context, agents, sources } = publishedContext();
      await createV2Setup(guide)(context);
      expect(agents[0]?.system).toBe("Build agent.");
      expect(sources).toHaveLength(1);
      expect(lines.filter((line) => line.includes("v2 plugin API"))).toEqual(
        [],
      );
    } finally {
      _setConsoleError(null);
      resetV1Loaded();
    }
  });

  test("the working directory stands in for a missing location", () => {
    expect(legacyInputFromV2Context({} as V2PluginContext)).toEqual({
      directory: process.cwd(),
      worktree: process.cwd(),
      sendPrompt: expect.any(Function),
    });
  });

  test("a system text the hook adds nothing to, and a missing agent domain, change nothing", async () => {
    resetV1Loaded();
    const quiet: typeof kibiOpencodePlugin = async () => ({
      "experimental.chat.system.transform": async () => {},
    });
    const { context, agents } = publishedContext();
    const lines: string[] = [];
    _setConsoleError((...args: unknown[]) => void lines.push(args.join(" ")));
    try {
      await createV2Setup(quiet)(context);
      expect(agents[0]?.system).toBe("Build agent.");
      await createV2Setup(guide)({} as V2PluginContext);
    } finally {
      _setConsoleError(null);
    }
  });
});

/** A setup as OpenCode 2.x runs it: no v1 entry loaded in the process. */
const setupFresh = (plugin: Parameters<typeof createV2Setup>[0]) =>
  createV2Setup(plugin, () => false);

describe("OpenCode v2 session hooks carry the v1 decision behaviour", () => {
  type SessionHookName = "context" | "prompt" | "experimental.idle";
  function sessionContext(options: {
    refuse?: SessionHookName[];
    synthetic?: boolean;
    withPrompt?: boolean;
  }) {
    const callbacks = new Map<string, (input: never) => Promise<void> | void>();
    const sent: Array<{ via: string; sessionID: string; text: string }> = [];
    const disposed: string[] = [];
    const context: V2PluginContext = {
      location: { directory: "/repo" },
      session: {
        hook: (async (name: SessionHookName, callback: never) => {
          if (options.refuse?.includes(name)) throw new Error("unknown hook");
          callbacks.set(name, callback);
          return { dispose: () => void disposed.push(name) };
        }) as NonNullable<V2PluginContext["session"]>["hook"],
        ...(options.synthetic
          ? {
              synthetic: async (input: { sessionID: string; text: string }) => {
                sent.push({ via: "synthetic", ...input });
              },
            }
          : {}),
        ...(options.withPrompt
          ? {
              prompt: async (input: { sessionID: string; text: string }) => {
                sent.push({ via: "prompt", ...input });
              },
            }
          : {}),
      },
    };
    return { context, callbacks, sent, disposed };
  }

  function recordingHooks() {
    const messages: unknown[] = [];
    const events: unknown[] = [];
    const hooks: Hooks = {
      "chat.message": async (message, output) => {
        messages.push({ message, parts: output?.parts });
      },
      event: async ({ event }) => {
        events.push(event);
      },
    };
    return { hooks, messages, events };
  }

  test("the admitted prompt reaches chat.message as a text part", async () => {
    const { context, callbacks } = sessionContext({});
    const { hooks, messages } = recordingHooks();
    await setupFresh(async () => hooks)(context);
    await (callbacks.get("prompt") as (input: unknown) => Promise<void>)({
      sessionID: "ses_1",
      messageID: "msg_1",
      prompt: { text: "Totals must not be rounded", files: [] },
      delivery: "steer",
    });
    expect(messages).toEqual([
      {
        message: { sessionID: "ses_1" },
        parts: [{ type: "text", text: "Totals must not be rounded" }],
      },
    ]);
  });

  test("a prompt without text reaches chat.message as an empty text part", async () => {
    const { context, callbacks } = sessionContext({});
    const { hooks, messages } = recordingHooks();
    await setupFresh(async () => hooks)(context);
    await (callbacks.get("prompt") as (input: unknown) => Promise<void>)({
      sessionID: "ses_1",
    });
    expect(messages).toEqual([
      { message: { sessionID: "ses_1" }, parts: [{ type: "text", text: "" }] },
    ]);
  });

  test("the idle hook reaches the event hook as session.idle, and waits while background work runs", async () => {
    const { context, callbacks } = sessionContext({});
    const { hooks, events } = recordingHooks();
    await setupFresh(async () => hooks)(context);
    const idle = callbacks.get("experimental.idle") as (
      input: unknown,
    ) => Promise<void>;
    await idle({
      sessionID: "ses_1",
      background: [{ kind: "shell", sessionID: "ses_1" }],
    });
    expect(events).toEqual([]);
    await idle({ sessionID: "ses_1", background: [] });
    await idle({ sessionID: "ses_2" });
    expect(events).toEqual([
      { type: "session.idle", properties: { sessionID: "ses_1" } },
      { type: "session.idle", properties: { sessionID: "ses_2" } },
    ]);
  });

  test("a throwing decision hook is reported, not raised into the host", async () => {
    const { context, callbacks } = sessionContext({});
    const lines: string[] = [];
    _setConsoleError((...args: unknown[]) => void lines.push(args.join(" ")));
    try {
      await setupFresh(async () => ({
        "chat.message": async () => {
          throw new Error("capture broke");
        },
      }))(context);
      await (callbacks.get("prompt") as (input: unknown) => Promise<void>)({
        sessionID: "s",
      });
    } finally {
      _setConsoleError(null);
    }
    expect(lines.join("\n")).toContain(
      "OpenCode v2 session.prompt hook failed",
    );
  });

  test("a plugin without decision hooks registers neither session hook", async () => {
    const { context, callbacks } = sessionContext({});
    await setupFresh(async () => ({}))(context);
    expect([...callbacks.keys()]).toEqual([]);
  });

  test("the v1 entry loaded in the process keeps the decisions on the v1 hooks", async () => {
    markV1Loaded();
    try {
      const { context, callbacks } = sessionContext({});
      const { hooks } = recordingHooks();
      await createV2Setup(async () => hooks)(context);
      expect([...callbacks.keys()]).toEqual([]);
    } finally {
      resetV1Loaded();
    }
  });

  test("a hook this OpenCode refuses is named in the notice", async () => {
    const lines: string[] = [];
    _setConsoleError((...args: unknown[]) => void lines.push(args.join(" ")));
    try {
      const { context, callbacks } = sessionContext({
        refuse: ["experimental.idle"],
      });
      const { hooks } = recordingHooks();
      await setupFresh(async () => hooks)(context);
      expect([...callbacks.keys()]).toEqual(["prompt"]);
    } finally {
      _setConsoleError(null);
    }
    const notice = lines.find((line) => line.includes("v2 plugin API"));
    expect(notice).toContain("the idle hook (the record-or-signoff reminders)");
    expect(notice).not.toContain("the prompt hook");
    expect(notice).not.toContain("prompt and idle hooks");
  });

  test("a refused prompt hook is named in the notice", () => {
    const { context } = fakeContext();
    expect(missingV2Domains(context, ["prompt"])).toContain(
      "the prompt hook (rule capture notes)",
    );
    expect(missingV2Domains(context)).toBeUndefined();
  });

  test("without a session domain the bridge registers nothing and refuses both hooks", async () => {
    const { hooks } = recordingHooks();
    const result = await registerSessionDecisionBridge({}, hooks);
    expect(result).toEqual({
      registrations: [],
      unavailable: ["prompt", "experimental.idle"],
    });
  });

  test("the follow-up message goes out as a synthetic message, else as a prompt, else nowhere", async () => {
    for (const [options, via] of [
      [{ synthetic: true, withPrompt: true }, "synthetic"],
      [{ withPrompt: true }, "prompt"],
      [{}, undefined],
    ] as const) {
      const { context, sent } = sessionContext(options);
      const input = legacyInputFromV2Context(context);
      await input.sendPrompt?.("ses_1", "remember to record");
      expect(sent).toEqual(
        via === undefined
          ? []
          : [{ via, sessionID: "ses_1", text: "remember to record" }],
      );
    }
  });

  test("the decision hooks' reminder reaches the session through the synthetic message", async () => {
    const { context, sent } = sessionContext({ synthetic: true });
    let seen: PluginInput | undefined;
    await setupFresh(async (input) => {
      seen = input;
      return {};
    })(context);
    await seen?.sendPrompt?.("ses_1", "reminder");
    expect(sent).toEqual([
      { via: "synthetic", sessionID: "ses_1", text: "reminder" },
    ]);
  });
});

describe("OpenCode v2 write of a new file", () => {
  const base = { sessionID: "s", id: "c1", input: { path: "src/new.ts" } };

  test("the existence check made before the call decides, whatever the result says", () => {
    const completed = {
      ...base,
      tool: "write",
      status: "completed" as const,
      result: { output: "Created file successfully: src/new.ts" },
    };
    expect(
      legacyEventsFromToolExecution(completed, "/repo", false)[1]?.type,
    ).toBe("file.created");
    expect(
      legacyEventsFromToolExecution(completed, "/repo", true)[1]?.type,
    ).toBe("file.edited");
  });

  test("without a check, a 'Created file' output line or the existed flag says created", () => {
    const withOutput = (output: unknown) =>
      legacyEventsFromToolExecution(
        {
          ...base,
          tool: "write",
          status: "completed",
          result: { output },
        },
        "/repo",
      )[1]?.type;
    expect(withOutput("Created file successfully: src/new.ts")).toBe(
      "file.created",
    );
    expect(withOutput("Wrote file successfully: src/new.ts")).toBe(
      "file.edited",
    );
    expect(withOutput({ existed: false })).toBe("file.created");
    expect(withOutput(undefined)).toBe("file.edited");
  });

  test("a real write through the before and after hooks is created once and edited after", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-v2-write-"));
    try {
      fs.writeFileSync(path.join(root, "old.ts"), "x");
      const events: Array<{ type: string; properties?: { file?: string } }> =
        [];
      const { context, registered } = fakeContext(root, root);
      await setupFresh(async () => ({
        event: async ({ event }) => void events.push(event as never),
      }))(context);
      const write = async (file: string, id?: string) => {
        const call = {
          tool: "write",
          sessionID: "s",
          ...(id ? { id } : {}),
          input: { path: file },
        };
        await registered.toolBefore?.(call);
        // The tool creates the file between the two hooks.
        fs.writeFileSync(path.join(root, file), "y");
        await registered.tool?.({
          ...call,
          status: "completed",
          result: { output: "Wrote" },
        });
      };
      await write("fresh.ts", "c1");
      await write("old.ts", "c2");
      await write("fresh2.ts");
      await write("fresh.ts", "c3");
      expect(
        events
          .filter((event) => event.type.startsWith("file."))
          .map((event) => [
            event.type,
            path.basename(event.properties?.file ?? ""),
          ]),
      ).toEqual([
        ["file.created", "fresh.ts"],
        ["file.edited", "old.ts"],
        ["file.created", "fresh2.ts"],
        ["file.edited", "fresh.ts"],
      ]);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  test("other tools, calls without a path and held calls leave no stale note", async () => {
    const tracker = createWriteTracker("/repo");
    const call = { sessionID: "s", id: "c", input: {} };
    tracker.note({ ...call, tool: "edit", input: { path: "a" } });
    expect(
      tracker.take({
        ...call,
        tool: "edit",
        input: { path: "a" },
        status: "completed",
      }),
    ).toBeUndefined();
    tracker.note({ ...call, tool: "write" });
    expect(
      tracker.take({ ...call, tool: "write", status: "completed" }),
    ).toBeUndefined();
    for (let n = 0; n < 300; n++) {
      tracker.note({
        sessionID: "s",
        id: `held-${n}`,
        tool: "write",
        input: { filePath: `/nonexistent/${n}` },
      });
    }
    const take = (n: number) =>
      tracker.take({
        sessionID: "s",
        id: `held-${n}`,
        tool: "write",
        input: { filePath: `/nonexistent/${n}` },
        status: "completed",
      });
    expect(take(0)).toBeUndefined();
    expect(take(299)).toBe(false);
  });

  test("a before hook the plugin does not provide still lets the bridge note the file", async () => {
    const { context, registered } = fakeContext();
    await setupFresh(async () => ({ event: async () => {} }))(context);
    await expect(
      registered.toolBefore?.({
        tool: "edit",
        sessionID: "s",
        input: {},
      }),
    ).resolves.toBeUndefined();
  });
});

describe("OpenCode v2 operational messages reach a file", () => {
  test("setup names the log file and what Kibi reports is appended to it", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-v2-log-"));
    const file = path.join(dir, "nested", "kibi.log");
    const lines: string[] = [];
    _setConsoleError((...args: unknown[]) => void lines.push(args.join(" ")));
    try {
      setLogFile(file);
      const { context } = fakeContext();
      const broken: V2PluginContext = {
        ...context,
        skill: {
          transform: async (callback) => {
            callback({
              add: () => {
                throw new Error("editor refused the skill");
              },
            } as never);
            return { dispose: () => {} };
          },
        },
      };
      await setupFresh(async () => ({}))(broken);
      expect(fs.readFileSync(operationalLogFile(), "utf8")).toContain(
        "OpenCode v2 skill.transform transform failed",
      );
    } finally {
      _setConsoleError(null);
      setLogFile(null);
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
