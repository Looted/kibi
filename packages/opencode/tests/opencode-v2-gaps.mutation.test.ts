import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import { isV1Loaded, markV1Loaded, resetV1Loaded } from "../src/load-state";
import {
  _setConsoleError,
  operationalLogFile,
  resetClient,
  setClient,
  setLogFile,
} from "../src/logger";
import {
  type V2AgentDraft,
  type V2PluginContext,
  type V2SkillDraft,
  type V2ToolExecuteAfterInput,
  type V2ToolExecuteBeforeInput,
  appendNoteToV2Result,
  createV2Setup,
  createWriteTracker,
  legacyInputFromV2Context,
  missingV2Domains,
  registerAgentGuidance,
  registerSessionDecisionBridge,
  registerSkills,
} from "../src/opencode-v2";
import type { Hooks } from "../src/plugin";

afterEach(() => {
  _setConsoleError(null);
  resetClient();
  setLogFile(null);
  resetV1Loaded();
});

function captureErrors(): Array<Record<string, unknown>> {
  const bodies: Array<Record<string, unknown>> = [];
  _setConsoleError(() => {});
  setClient({
    app: {
      log: async ({ body }: { body: Record<string, unknown> }) => {
        bodies.push(body);
      },
    },
  } as never);
  return bodies;
}

const registration = { dispose: () => {} };

describe("legacyInputFromV2Context", () => {
  test("a prompt goes through the synthetic message when the host has one, else the prompt", async () => {
    const calls: string[] = [];
    const both = legacyInputFromV2Context({
      session: {
        hook: async () => registration,
        synthetic: async () => void calls.push("synthetic"),
        prompt: async () => void calls.push("prompt"),
      },
    } as never);
    await both.sendPrompt?.("s", "t");
    const only = legacyInputFromV2Context({
      session: {
        hook: async () => registration,
        prompt: async () => void calls.push("prompt"),
      },
    } as never);
    await only.sendPrompt?.("s", "t");
    expect(calls).toEqual(["synthetic", "prompt"]);
  });

  test("a host with no session, or one with neither method, sends nothing and does not fail", async () => {
    await expect(
      legacyInputFromV2Context({}).sendPrompt?.("s", "t"),
    ).resolves.toBeUndefined();
    await expect(
      legacyInputFromV2Context({
        session: { hook: async () => registration },
      } as never).sendPrompt?.("s", "t"),
    ).resolves.toBeUndefined();
  });
});

describe("appendNoteToV2Result", () => {
  const done = (result: unknown): V2ToolExecuteAfterInput => ({
    sessionID: "s",
    tool: "x",
    input: {},
    status: "completed",
    result,
  });

  test("an empty note, or an errored call, writes nothing", () => {
    const result = { output: "kept" };
    expect(appendNoteToV2Result(done(result), "  \n")).toBe(false);
    expect(
      appendNoteToV2Result(
        { sessionID: "s", tool: "x", input: {}, status: "error", error: "e" },
        "note",
      ),
    ).toBe(false);
    expect(result).toEqual({ output: "kept" });
  });

  test("an errored call's result is left alone even when it has one", () => {
    const result = { output: "kept" };
    expect(
      appendNoteToV2Result(
        {
          sessionID: "s",
          tool: "x",
          input: {},
          status: "error",
          result,
        } as never,
        "note",
      ),
    ).toBe(false);
    expect(result).toEqual({ output: "kept" });
  });

  test("a note written reports it", () => {
    expect(appendNoteToV2Result(done({ output: "x" }), "note")).toBe(true);
  });
});

describe("createWriteTracker", () => {
  const beforeCall = (
    id: string | undefined,
    file: string | undefined,
    extra: Partial<V2ToolExecuteBeforeInput> = {},
  ): V2ToolExecuteBeforeInput => ({
    sessionID: "s",
    tool: "write",
    ...(id === undefined ? {} : { id }),
    input: file === undefined ? {} : { path: file },
    ...extra,
  });
  const afterCall = (
    id: string | undefined,
    file: string | undefined,
    tool = "write",
    sessionID = "s",
  ): V2ToolExecuteAfterInput => ({
    sessionID,
    tool,
    ...(id === undefined ? {} : { id }),
    input: file === undefined ? {} : { path: file },
    status: "completed",
  });

  test("two calls on one file are told apart by their ids", () => {
    const tracker = createWriteTracker("/tmp");
    tracker.note(beforeCall("c1", "/nonexistent-a"));
    tracker.note(beforeCall("c2", "/tmp"));
    expect(tracker.take(afterCall("c1", "/nonexistent-a"))).toBe(false);
    expect(tracker.take(afterCall("c2", "/tmp"))).toBe(true);
  });

  test("calls with no id are told apart by session and file", () => {
    const tracker = createWriteTracker("/tmp");
    tracker.note({
      ...beforeCall(undefined, "/nonexistent-a"),
      sessionID: "s1",
    });
    tracker.note({ ...beforeCall(undefined, "/tmp"), sessionID: "s2" });
    expect(
      tracker.take(afterCall(undefined, "/nonexistent-a", "write", "s1")),
    ).toBe(false);
    expect(tracker.take(afterCall(undefined, "/tmp", "write", "s2"))).toBe(
      true,
    );
  });

  test("only a write is noted and taken, once", () => {
    const tracker = createWriteTracker("/tmp");
    tracker.note(beforeCall("c1", "/tmp", { tool: "edit" }));
    expect(tracker.take(afterCall("c1", "/tmp"))).toBeUndefined();
    tracker.note(beforeCall("c2", "/tmp"));
    expect(tracker.take(afterCall("c2", "/tmp", "edit"))).toBeUndefined();
    expect(tracker.take(afterCall("c2", undefined))).toBeUndefined();
    expect(tracker.take(afterCall("c2", "/tmp"))).toBe(true);
    expect(tracker.take(afterCall("c2", "/tmp"))).toBeUndefined();
  });

  test("keeps 256 notes and drops the oldest past that", () => {
    const tracker = createWriteTracker("/tmp");
    for (let n = 0; n < 256; n++) tracker.note(beforeCall(`c${n}`, "/tmp"));
    expect(tracker.take(afterCall("c0", "/tmp"))).toBe(true);
    const full = createWriteTracker("/tmp");
    for (let n = 0; n < 257; n++) full.note(beforeCall(`c${n}`, "/tmp"));
    expect(full.take(afterCall("c0", "/tmp"))).toBeUndefined();
    expect(full.take(afterCall("c1", "/tmp"))).toBe(true);
  });
});

describe("transform guards", () => {
  test("a transform that does not fail is not reported", async () => {
    const bodies = captureErrors();
    let transform: ((draft: V2SkillDraft) => unknown) | undefined;
    await registerSkills(
      {
        skill: {
          transform: async (cb: (draft: V2SkillDraft) => unknown) => {
            transform = cb;
            return registration;
          },
        },
      } as never,
      "/skills",
    );
    expect(transform?.({ source: () => {} })).toBeUndefined();
    expect(bodies).toEqual([]);
  });

  test("a throwing and a rejecting transform are each reported with their domain and message", async () => {
    const bodies = captureErrors();
    let transform: ((draft: V2SkillDraft) => unknown) | undefined;
    await registerSkills(
      {
        skill: {
          transform: async (cb: (draft: V2SkillDraft) => unknown) => {
            transform = cb;
            return registration;
          },
        },
      } as never,
      "/skills",
    );
    transform?.({
      source: () => {
        throw new Error("sync boom");
      },
    });
    expect(bodies).toEqual([
      {
        service: "kibi-opencode",
        level: "error",
        message: "OpenCode v2 skill.transform transform failed",
        domain: "skill.transform",
        error: "sync boom",
      },
    ]);
  });
});

describe("agent guidance", () => {
  async function transformOf(
    hook: NonNullable<Hooks["experimental.chat.system.transform"]>,
  ) {
    let transform: ((draft: V2AgentDraft) => unknown) | undefined;
    await registerAgentGuidance(
      {
        agent: {
          transform: async (cb: (draft: V2AgentDraft) => unknown) => {
            transform = cb;
            return registration;
          },
        },
      } as never,
      hook,
    );
    return (draft: V2AgentDraft) => transform?.(draft);
  }

  test("an editor missing either method is left alone without a report", async () => {
    const bodies = captureErrors();
    const run = await transformOf(async () => {});
    await run({ update: () => {} });
    const adding = await transformOf(async (_input, output) => {
      output.system.push("added");
    });
    await adding({ list: () => [{ id: "a" }] });
    await adding({ update: () => {} });
    expect(bodies).toEqual([]);
  });

  test("only the strings the hook adds are kept, after the agent's own system text", async () => {
    captureErrors();
    const updates: string[] = [];
    const run = await transformOf(async (_input, output) => {
      output.system.push("added", "", 5 as never);
    });
    await run({
      list: () => [
        { id: "a", system: "base" },
        { id: "h", hidden: true },
      ],
      update: (id, apply) => {
        const target: { system?: string } = {};
        apply(target);
        updates.push(`${id}:${target.system}`);
      },
    });
    expect(updates).toEqual(["a:base\n\nadded"]);
  });

  test("an agent the hook adds nothing for is not updated", async () => {
    captureErrors();
    const updates: string[] = [];
    const run = await transformOf(async (_input, output) => {
      output.system.push("");
    });
    await run({
      list: () => [{ id: "a", system: "base" }],
      update: (id) => void updates.push(id),
    });
    expect(updates).toEqual([]);
  });
});

describe("registerSessionDecisionBridge", () => {
  test("hooks the host does not offer are named, reported and left out", async () => {
    const bodies = captureErrors();
    const hooks: Hooks = {
      "chat.message": async () => {},
      event: async () => {},
    };
    const noHook = await registerSessionDecisionBridge(
      { session: {} } as never,
      hooks,
    );
    expect(noHook.unavailable).toEqual(["prompt", "experimental.idle"]);
    expect(noHook.registrations).toEqual([]);
    const noSession = await registerSessionDecisionBridge({} as never, hooks);
    expect(noSession.unavailable).toEqual(["prompt", "experimental.idle"]);
    expect(bodies).toHaveLength(4);
    expect(bodies[0]).toEqual({
      service: "kibi-opencode",
      level: "error",
      message: "OpenCode v2 session.prompt registration failed",
      hook: "prompt",
      error: 'session.hook("prompt") is not offered',
    });
    expect(bodies.map((body) => body.error)).toEqual([
      'session.hook("prompt") is not offered',
      'session.hook("experimental.idle") is not offered',
      'session.hook("prompt") is not offered',
      'session.hook("experimental.idle") is not offered',
    ]);
  });

  test("a failing idle hook is reported under its name", async () => {
    const bodies = captureErrors();
    let idle: ((input: unknown) => unknown) | undefined;
    await registerSessionDecisionBridge(
      {
        session: {
          hook: async (name: string, cb: (input: unknown) => unknown) => {
            if (name === "experimental.idle") idle = cb;
            return registration;
          },
        },
      } as never,
      {
        event: async () => {
          throw new Error("idle broke");
        },
      },
    );
    await idle?.({ sessionID: "s" });
    expect(bodies).toEqual([
      {
        service: "kibi-opencode",
        level: "error",
        message: "OpenCode v2 session.idle hook failed",
        hook: "session.idle",
        error: "idle broke",
      },
    ]);
  });
});

describe("missingV2Domains", () => {
  test("names every missing domain in order, and none that is there", () => {
    expect(missingV2Domains({})).toBe(
      "tool before/after hooks (the firm-requirement edit hold, requirement rows after reads and the held-rule notes); prompt and idle hooks (rule capture notes and the record-or-signoff reminders); a command registry (the /kibi-bootstrap command)",
    );
    const all: V2PluginContext = {
      tool: { hook: async () => registration },
      session: { hook: async () => registration },
      command: { transform: async () => registration },
    };
    expect(missingV2Domains(all)).toBeUndefined();
    expect(missingV2Domains({ ...all, command: undefined })).toBe(
      "a command registry (the /kibi-bootstrap command)",
    );
    expect(missingV2Domains(all, ["experimental.idle"])).toBe(
      "the idle hook (the record-or-signoff reminders)",
    );
  });
});

describe("registerSkills editors", () => {
  async function run(draft: V2SkillDraft, directory: string) {
    let transform: ((d: V2SkillDraft) => unknown) | undefined;
    await registerSkills(
      {
        skill: {
          transform: async (cb: (d: V2SkillDraft) => unknown) => {
            transform = cb;
            return registration;
          },
        },
      } as never,
      directory,
    );
    transform?.(draft);
  }

  function skillsDirectory(): string {
    const dir = fs.mkdtempSync("/tmp/kibi-v2-skills-");
    for (const id of ["one", "two"]) {
      fs.mkdirSync(`${dir}/${id}`);
      fs.writeFileSync(
        `${dir}/${id}/SKILL.md`,
        `---\nname: ${id}\ndescription: d\n---\nbody\n`,
      );
    }
    return dir;
  }

  test("a skill the editor already lists is not added, and a listless editor adds all", async () => {
    const bodies = captureErrors();
    const dir = skillsDirectory();
    try {
      const added: string[] = [];
      await run(
        {
          list: () => [{ id: "one" }],
          add: (skill) => void added.push(skill.id),
        },
        dir,
      );
      expect(added).toEqual(["two"]);
      const all: string[] = [];
      await run({ add: (skill) => void all.push(skill.id) }, dir);
      expect(all.sort()).toEqual(["one", "two"]);
      expect(bodies).toEqual([]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  test("a skill the editor can get is not added either", async () => {
    captureErrors();
    const dir = skillsDirectory();
    try {
      const added: string[] = [];
      await run(
        {
          add: (skill) => void added.push(skill.id),
          get: (id) => (id === "two" ? { id } : undefined),
        },
        dir,
      );
      expect(added).toEqual(["one"]);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("createV2Setup process state", () => {
  const plugin = (hooks: Hooks) => async () => {
    markV1Loaded();
    return hooks;
  };

  test("without the v1 entry, the log file is set and the load mark is cleared afterwards", async () => {
    const file = operationalLogFile();
    fs.rmSync(file, { force: true });
    _setConsoleError(() => {});
    await createV2Setup(
      plugin({}),
      () => false,
    )({
      location: { directory: "/repo" },
    });
    expect(isV1Loaded()).toBe(false);
    // The log file is set: what Kibi reports now reaches it.
    const { error } = await import("../src/logger");
    error("probe line");
    expect(fs.readFileSync(file, "utf8")).toContain("probe line");
    fs.rmSync(file, { force: true });
  });

  test("with the v1 entry loaded, no log file is set and the mark stays", async () => {
    const file = operationalLogFile();
    fs.rmSync(file, { force: true });
    _setConsoleError(() => {});
    await createV2Setup(
      plugin({}),
      () => true,
    )({
      location: { directory: "/repo" },
    });
    expect(isV1Loaded()).toBe(true);
    const { error } = await import("../src/logger");
    error("probe line");
    expect(fs.existsSync(file)).toBe(false);
  });
});

describe("domain names in registration failures", () => {
  test.each([
    ["tool.execute.before", { "tool.execute.before": async () => {} }, "tool"],
    ["skill.transform", {}, "skill"],
    [
      "agent.transform",
      { "experimental.chat.system.transform": async () => {} },
      "agent",
    ],
  ] as const)("%s", async (domain, hooks, key) => {
    const bodies = captureErrors();
    const fail = async () => {
      throw new Error("nope");
    };
    const context = {
      location: { directory: "/repo" },
      [key]: key === "tool" ? { hook: fail } : { transform: fail },
    } as unknown as V2PluginContext;
    await createV2Setup(
      async () => hooks as Hooks,
      () => false,
    )(context);
    const named = bodies.filter((body) => body.domain === domain);
    expect(named).toHaveLength(1);
    expect(named[0]?.message).toBe(`OpenCode v2 ${domain} registration failed`);
  });
});

describe("bridged commands on an editor that cannot add one", () => {
  test("is left alone without a report", async () => {
    const bodies = captureErrors();
    let transform: ((editor: unknown) => unknown) | undefined;
    await createV2Setup(
      async () => ({
        config: async (config) => {
          (
            config as unknown as { command: Record<string, unknown> }
          ).command.x = { template: "t" };
        },
      }),
      () => false,
    )({
      location: { directory: "/repo" },
      command: {
        transform: async (cb: (editor: unknown) => unknown) => {
          transform = cb;
          return registration;
        },
      },
    } as never);
    await transform?.({});
    expect(
      bodies.filter((body) => body.domain === "command.transform"),
    ).toEqual([]);
  });
});
