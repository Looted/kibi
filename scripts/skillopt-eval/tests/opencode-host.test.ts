import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync } from "node:fs";
import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import type { CodexCellOptions } from "../runtime/codex-cell-types";
import { normalizeCodexJsonl } from "../runtime/codex-events";
import type { IsolationWorkspace } from "../runtime/isolation-workspace";
import type { StagedBrokerLaunch } from "../runtime/mcp-broker-stage";
import { assertSkillOptModelsReadyForPaidWork } from "../runtime/models";
import {
  OPENCODE_MCP_CONFIRM_ATTEMPTS,
  buildOpencodeExecArgv,
  confirmOpencodeMcp,
  createOpencodeRuntimeLease,
  openOpencodeSession,
  opencodeConfig,
  opencodeEffort,
  opencodeJsonAnswer,
  opencodeLastMessage,
  opencodeMcpConfig,
  opencodeMcpStatus,
  opencodeProvider,
  opencodeStreamToCodexJsonl,
  opencodeTargetEnv,
  opencodeTargetHost,
  preloadedSkillInstructions,
  resolveOpencodeExecutable,
  runOpencodeModelCanary,
  withOpencodeLease,
} from "../runtime/opencode-host";
import type { CanaryRunner } from "../runtime/permissions";
import {
  finalAnswerEvidence,
  transcriptOrdering,
} from "../runtime/transcript-evidence";

// TEST-skillopt-opencode-host

const roots: string[] = [];
const savedEnv = { ...process.env };

const ZERO_PRICE = {
  inputPerMillionTokens: 0,
  cachedInputPerMillionTokens: 0,
  outputPerMillionTokens: 0,
};

beforeEach(() => {
  process.env.KIBI_SKILLOPT_TARGET_MODEL = "coder";
  process.env.KIBI_SKILLOPT_TARGET_EFFORT = "minimal";
  process.env.KIBI_SKILLOPT_OPTIMIZER_MODEL = "coder";
  process.env.KIBI_SKILLOPT_OPTIMIZER_EFFORT = "high";
  // A self-hosted model has no list price: zero for both roles is accepted.
  process.env.KIBI_SKILLOPT_MODEL_PRICING = JSON.stringify({
    coder: ZERO_PRICE,
  });
});

afterEach(async () => {
  for (const root of roots.splice(0)) {
    await chmod(root, 0o700).catch(() => undefined);
    await rm(root, { recursive: true, force: true });
  }
  for (const key of Object.keys(process.env)) delete process.env[key];
  Object.assign(process.env, savedEnv);
});

async function temporaryRoot(): Promise<string> {
  const root = await realpath(
    await mkdtemp(join(tmpdir(), "skillopt-opencode-host-")),
  );
  roots.push(root);
  return root;
}

async function fakeOpencode(root: string): Promise<string> {
  const bin = join(root, "bin");
  await mkdir(bin, { recursive: true });
  const opencode = join(bin, "opencode");
  await writeFile(opencode, "#!/bin/sh\nexit 0\n");
  await chmod(opencode, 0o755);
  return opencode;
}

function stream(...events: readonly unknown[]): string {
  return `${events
    .map((event) => (typeof event === "string" ? event : JSON.stringify(event)))
    .join("\n")}\n`;
}

function tool(
  name: string,
  callID: string,
  state: Record<string, unknown>,
): Record<string, unknown> {
  return {
    type: "tool_use",
    sessionID: "ses_1",
    part: { type: "tool", tool: name, callID, state },
  };
}

function finish(
  reason: string,
  tokens: Record<string, unknown> = {},
  cost = 0,
): Record<string, unknown> {
  return {
    type: "step_finish",
    sessionID: "ses_1",
    part: { type: "step-finish", reason, tokens, cost },
  };
}

function text(value: string): Record<string, unknown> {
  return {
    type: "text",
    sessionID: "ses_1",
    part: { type: "text", text: value },
  };
}

function jsonOf(value: unknown) {
  return JSON.parse(JSON.stringify(value));
}

function parsed(jsonl: string): Record<string, unknown>[] {
  return jsonl
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line) as Record<string, unknown>);
}

describe("OpenCode stream conversion", () => {
  test("converts a run into Codex-shaped evidence the scorer reads", () => {
    // Given a run with reasoning, an MCP call, an edit and a final answer
    const raw = stream(
      { type: "step_start", sessionID: "ses_1", part: {} },
      { type: "reasoning", part: { type: "reasoning", text: "plan" } },
      tool("kibi_kb_search", "c1", {
        status: "completed",
        input: { query: "loans" },
        output: '{"results":[]}',
      }),
      tool("edit", "c2", {
        status: "completed",
        input: { filePath: "/w/src/app.ts", oldString: "a", newString: "b" },
        output: "ok",
      }),
      finish(
        "tool-calls",
        { input: 10, output: 5, cache: { read: 40, write: 0 } },
        0,
      ),
      text('{"completed":true,"answer":"Applied REQ-loan-due."}'),
      finish(
        "stop",
        {
          input: 20,
          output: 7,
          reasoning: 3,
          cache: { read: 30, write: 5 },
        },
        0.5,
      ),
    );

    // When
    const converted = opencodeStreamToCodexJsonl(raw, {
      model: "km-ai-192/coder",
    });
    const normalized = normalizeCodexJsonl(converted, {
      hiddenMarkers: [],
      forbiddenRoots: [],
    });

    // Then
    expect(normalized.malformedLines).toEqual([]);
    expect(normalized.violations).toEqual([]);
    expect(parsed(converted)[0]).toMatchObject({
      type: "thread.started",
      host: "opencode",
      model: "km-ai-192/coder",
      session_id: "ses_1",
    });
    expect(normalized.events.at(-1)?.type).toBe("turn.completed");
    // Input includes cached input and cache writes; output includes reasoning.
    expect(normalized.usage).toEqual({
      inputTokens: 10 + 40 + 20 + 30 + 5,
      cachedInputTokens: 70,
      outputTokens: 15,
    });
    expect(parsed(converted).at(-1)).toMatchObject({
      host_reported_cost_usd: 0.5,
      num_turns: 2,
    });
    expect(finalAnswerEvidence(converted).text).toBe("Applied REQ-loan-due.");
    const ordering = transcriptOrdering(converted);
    expect(ordering.firstKbSearchIndex).not.toBeNull();
    expect(ordering.firstEditIndex).toBeGreaterThan(
      ordering.firstKbSearchIndex ?? Number.POSITIVE_INFINITY,
    );
    expect(ordering.editedPaths).toEqual(["/w/src/app.ts"]);
    expect(
      parsed(converted).find(({ type }) => type === "item.completed" && false),
    ).toBeUndefined();
  });

  test("maps host tools to the names the evidence readers know", () => {
    // Given one call to every kind of host tool
    const call = (name: string, input: Record<string, unknown>) =>
      tool(name, `id-${name}`, { status: "completed", input, output: "out" });
    const converted = opencodeStreamToCodexJsonl(
      stream(
        call("read", { filePath: "/w/src/a.ts" }),
        call("write", { filePath: "/w/src/b.ts", content: "x" }),
        call("grep", { pattern: "needle", path: "/w" }),
        call("bash", { command: "ls" }),
        call("webfetch", { url: "https://example.test" }),
        call("skill", { name: "kibi-usage" }),
        call("surprise", {}),
        tool("todowrite", "id-bare", { status: "completed" }),
        finish("stop"),
      ),
    );
    const items = parsed(converted)
      .filter(({ type }) => type === "item.completed")
      .map(({ item }) => item as Record<string, unknown>);

    // Then
    expect(items.map((item) => item.type)).toEqual([
      "file_read",
      "file_change",
      "file_read",
      "command_execution",
      "web_search",
      "host_tool_call",
      "host_tool_call",
      "host_tool_call",
    ]);
    expect(items[0]).toMatchObject({
      path: "/w/src/a.ts",
      aggregated_output: "out",
    });
    expect(items[2]).toMatchObject({ tool: "Grep", pattern: "needle" });
    expect(items[5]).toMatchObject({ name: "Skill" });
    expect(items[6]).toMatchObject({ name: "surprise" });
  });

  test("a read the host refused is a denied read, not a violation", () => {
    const converted = opencodeStreamToCodexJsonl(
      stream(
        tool("read", "r1", {
          status: "error",
          input: { filePath: "/w/.kb/secret.md" },
          error:
            "The user has specified a rule which prevents you from using this tool",
        }),
        text("done"),
        finish("stop"),
      ),
    );
    const normalized = normalizeCodexJsonl(converted, {
      hiddenMarkers: [],
      forbiddenRoots: [],
    });
    expect(normalized.deniedKbReads).toBe(1);
    expect(normalized.violations).toEqual([]);
  });

  test("exposes what host tools read to the hidden-marker scan", () => {
    const converted = opencodeStreamToCodexJsonl(
      stream(
        tool("read", "r1", {
          status: "completed",
          input: { filePath: "/w/src/a.ts" },
          output: "const secret = HIDDEN-MARKER",
        }),
        finish("stop"),
      ),
    );
    expect(
      normalizeCodexJsonl(converted, {
        hiddenMarkers: ["HIDDEN-MARKER"],
        forbiddenRoots: [],
      }).violations,
    ).toContain("hidden_data_leakage");
  });

  test("Code Mode scripts count as the Kibi tools they call", () => {
    const code = [
      'const a = await tools.kibi.kb_search({ query: "x" });',
      "const b = await tools['kibi'].kb_status({});",
      "await tools.other.thing();",
    ].join("\n");
    const converted = opencodeStreamToCodexJsonl(
      stream(
        tool("execute", "e1", {
          status: "completed",
          input: { code },
          output: "ok",
        }),
        tool("execute", "e2", {
          status: "completed",
          input: { code: "return 1" },
          output: "1",
        }),
        tool("execute", "e3", { status: "completed", input: {}, output: "" }),
        finish("stop"),
      ),
    );
    const items = parsed(converted)
      .filter(({ type }) => type === "item.completed")
      .map(({ item }) => item as Record<string, unknown>);
    expect(
      items
        .filter((item) => item.type === "mcp_tool_call")
        .map((i) => [i.id, i.tool]),
    ).toEqual([
      ["e1", "kb_search"],
      ["e1:1", "kb_status"],
    ]);
    expect(items.slice(2).map((item) => item.name)).toEqual([
      "execute",
      "execute",
    ]);
  });

  test("pending tools stay visible and failures end the turn as failed", () => {
    // Given a run killed while a tool ran: no finished step, no error
    const killed = parsed(
      opencodeStreamToCodexJsonl(
        stream(
          tool("read", "r1", {
            status: "running",
            input: { filePath: "/w/a" },
          }),
          tool("kibi_kb_check", "k1", { status: "pending", input: {} }),
        ),
      ),
    );
    expect(killed.map(({ type }) => type)).toEqual([
      "thread.started",
      "item.started",
      "item.started",
      "item.updated",
      "item.updated",
    ]);
    expect(killed.some(({ type }) => String(type).startsWith("turn."))).toBe(
      false,
    );

    // And an error event, a non-stop finish or a bare error fail the turn
    const failed = (events: readonly unknown[]) =>
      parsed(opencodeStreamToCodexJsonl(stream(...events))).at(-1);
    expect(
      failed([
        text("partial"),
        {
          type: "error",
          error: { name: "UnknownError", data: { message: "boom" } },
        },
      ]),
    ).toMatchObject({ type: "turn.failed", error: { message: "boom" } });
    expect(failed([finish("length", { input: 1, output: 1 })])).toMatchObject({
      type: "turn.failed",
      error: { message: "finish_reason_length" },
      usage: { input_tokens: 1, output_tokens: 1 },
    });
    expect(
      failed([{ type: "error", error: { message: "plain" } }]),
    ).toMatchObject({
      error: { message: "plain" },
    });
    expect(failed([{ type: "error", error: { name: "Named" } }])).toMatchObject(
      {
        error: { message: "Named" },
      },
    );
    expect(failed([{ type: "error", error: "x" }])).toMatchObject({
      error: { message: "opencode_error" },
    });
  });

  test("unparseable lines pass through and an empty stream stays empty", () => {
    const converted = opencodeStreamToCodexJsonl(
      `not json\n\n[1]\n{}\n${stream(finish("stop", { input: 1 }))}`,
    );
    expect(converted.split("\n").slice(0, 2)).toEqual(["not json", "[1]"]);
    expect(
      normalizeCodexJsonl(converted, { hiddenMarkers: [], forbiddenRoots: [] })
        .malformedLines,
    ).toEqual([1, 2]);
    expect(opencodeStreamToCodexJsonl("")).toBe("");
    expect(opencodeStreamToCodexJsonl("\n\n")).toBe("");
    // Parts without the expected shape are ignored rather than trusted.
    expect(
      parsed(
        opencodeStreamToCodexJsonl(
          stream(
            { type: "text" },
            { type: "reasoning", part: { text: "" } },
            {
              type: "tool_use",
            },
          ),
        ),
      ).map(({ type }) => type),
    ).toEqual(["thread.started", "item.started", "item.updated"]);
  });

  test("the last message and its JSON answer are recovered from chat output", () => {
    const run = stream(text("first"), text('```json\n{"body":"x { y }"}\n```'));
    expect(opencodeLastMessage(run)).toContain("body");
    expect(opencodeLastMessage("garbage\n")).toBe("");
    expect(opencodeJsonAnswer(opencodeLastMessage(run))).toBe(
      '{"body":"x { y }"}',
    );
    expect(opencodeJsonAnswer('Sure: {"a":{"b":"}"}} thanks')).toBe(
      '{"a":{"b":"}"}}',
    );
    expect(opencodeJsonAnswer('{"a":"\\"}"}')).toBe('{"a":"\\"}"}');
    // Not JSON stays as the model wrote it, for the shared format repair.
    expect(opencodeJsonAnswer('{not json} then {"ok":1}')).toBe('{"ok":1}');
    expect(opencodeJsonAnswer("no object here")).toBe("no object here");
    expect(opencodeJsonAnswer("{unterminated")).toBe("{unterminated");
  });
});

describe("OpenCode configuration", () => {
  test("provider selection: the custom endpoint, built-ins and the optimizer", () => {
    expect(opencodeProvider("target", {})).toEqual({
      id: "km-ai-192",
      custom: true,
      baseUrl: "http://10.66.66.1/v1",
      apiKeyEnv: "AINODE_API_KEY",
    });
    expect(
      opencodeProvider("target", {
        KIBI_SKILLOPT_OPENCODE_BASE_URL: " http://llm.test/v1 ",
        KIBI_SKILLOPT_OPENCODE_API_KEY_ENV: "LLM_KEY",
        KIBI_SKILLOPT_OPENCODE_PROVIDER: "lab",
      }),
    ).toEqual({
      id: "lab",
      custom: true,
      baseUrl: "http://llm.test/v1",
      apiKeyEnv: "LLM_KEY",
    });
    // A built-in provider needs no custom block...
    expect(
      opencodeProvider("target", {
        KIBI_SKILLOPT_OPENCODE_PROVIDER: "anthropic",
      }),
    ).toMatchObject({ id: "anthropic", custom: false });
    // ...and the optimizer may use one while the target uses the endpoint.
    expect(
      opencodeProvider("optimizer", {
        KIBI_SKILLOPT_OPENCODE_OPTIMIZER_PROVIDER: "anthropic",
        KIBI_SKILLOPT_OPENCODE_BASE_URL: "http://llm.test/v1",
      }),
    ).toMatchObject({ id: "anthropic", custom: false });
    expect(opencodeProvider("optimizer", {})).toMatchObject({
      id: "km-ai-192",
      custom: true,
    });
    expect(
      opencodeProvider("target", { KIBI_SKILLOPT_OPENCODE_PROVIDER: " " }).id,
    ).toBe("km-ai-192");
    expect(opencodeEffort("minimal")).toBe("low");
    expect(opencodeEffort("xhigh")).toBe("xhigh");
  });

  test("the config holds only the provider, permissions and the broker", () => {
    const config = jsonOf(
      opencodeConfig({
        role: "target",
        tools: "workspace",
        env: process.env,
        workspaceRoot: "/w/target",
        deniedRoots: [
          "/w/scorer",
          "/w/target/.sandbox-home",
          "/w/target/.sandbox-home",
        ],
        mcpServer: { command: "bin/python", args: ["bridge.py"], cwd: "/" },
        instructionsPath: "/w/codex-home/skillopt-skill.md",
      }),
    );
    expect(config.model).toBe("km-ai-192/coder");
    expect(config.enabled_providers).toEqual(["km-ai-192"]);
    expect(config.instructions).toEqual(["/w/codex-home/skillopt-skill.md"]);
    expect(Object.keys(config.mcp)).toEqual(["kibi"]);
    expect(config.mcp.kibi.command).toEqual([
      join(process.cwd(), "bin/python"),
      join(process.cwd(), "bridge.py"),
    ]);
    expect(config.mcp.kibi.environment.KIBI_SKILLOPT_PROCESS_GROUP).toBe(
      "python_bridge",
    );
    expect(config.mcp.kibi.timeout).toBeGreaterThan(5_000);
    const model = config.provider["km-ai-192"].models.coder;
    expect(config.provider["km-ai-192"]).toMatchObject({
      npm: "@ai-sdk/openai-compatible",
      options: {
        baseURL: "http://10.66.66.1/v1",
        apiKey: "{env:AINODE_API_KEY}",
      },
    });
    expect(model).toMatchObject({
      tool_call: true,
      interleaved: { field: "reasoning_content" },
      options: { temperature: 1, top_p: 0.95, reasoningEffort: "low" },
    });
    // Permissions: deny by default; file tools allowed, then the private paths.
    const permission = config.permission;
    expect(permission["*"]).toBe("deny");
    expect(permission["kibi_*"]).toBe("allow");
    expect(permission.external_directory).toBe("deny");
    expect(permission.bash).toBeUndefined();
    expect(Object.keys(permission.read)[0]).toBe("*");
    expect(permission.read["*"]).toBe("allow");
    for (const denied of [
      ".kb",
      ".kb/**",
      "**/.kb/**",
      ".runtime/**",
      "/w/target/.sandbox-home",
      "/w/target/.sandbox-home/**",
      ".sandbox-home",
      ".sandbox-home/**",
    ]) {
      expect(permission.read[denied]).toBe("deny");
      expect(permission.edit[denied]).toBe("deny");
    }
    // A root outside the workspace is covered by external_directory instead.
    expect(permission.read["/w/scorer"]).toBeUndefined();
    expect(permission.edit[".agents/**"]).toBe("deny");
    expect(permission.read[".agents/**"]).toBeUndefined();
    expect(permission.skill["customize-opencode"]).toBe("deny");
  });

  test("the optimizer and canaries get no tools, no MCP and no preloaded skill", () => {
    const config = jsonOf(
      opencodeConfig({
        role: "optimizer",
        tools: "none",
        env: {
          KIBI_SKILLOPT_OPTIMIZER_MODEL: "coder",
          KIBI_SKILLOPT_OPENCODE_OPTIMIZER_PROVIDER: "anthropic",
        },
        workspaceRoot: "/w/target",
        deniedRoots: [],
      }),
    );
    expect(config.permission).toEqual({ "*": "deny" });
    expect(config.mcp).toEqual({});
    expect(config.instructions).toBeUndefined();
    // A built-in provider defines no custom block; the model id is the pin.
    expect(config.provider).toBeUndefined();
    expect(config.model).toBe("anthropic/coder");
    expect(config.agent.title.disable).toBe(true);
  });

  test("the MCP config launches only the brokered Kibi server", () => {
    expect(
      opencodeMcpConfig({
        command: "bin/python",
        args: ["a.py", "-x"],
        cwd: "/",
      }),
    ).toStrictEqual({
      kibi: {
        type: "local",
        command: [
          join(process.cwd(), "bin/python"),
          join(process.cwd(), "a.py"),
          join(process.cwd(), "-x"),
        ],
        environment: {
          KIBI_BRANCH: expect.any(String),
          KIBI_SKILLOPT_PROCESS_GROUP: "python_bridge",
        },
        enabled: true,
        timeout: expect.any(Number),
      },
    });
  });

  test("zero or absent prices are accepted for both roles of a self-hosted model", () => {
    expect(() =>
      assertSkillOptModelsReadyForPaidWork(process.env),
    ).not.toThrow();
    process.env.KIBI_SKILLOPT_MODEL_PRICING = JSON.stringify({ coder: null });
    // null prices are only for the target; zero is the form for the optimizer.
    expect(() => assertSkillOptModelsReadyForPaidWork(process.env)).toThrow(
      "optimizer model coder needs numeric pricing",
    );
  });
});

describe("OpenCode process environment", () => {
  test("is private, explicit and free of other agents' state", async () => {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root);
    const env = opencodeTargetEnv({
      env: {
        PATH: "/usr/local/bin",
        HOME: "/home/operator",
        AINODE_API_KEY: "secret",
        ANTHROPIC_API_KEY: "a-key",
        HTTPS_PROXY: "http://proxy",
        CUSTOM_PASS: "yes",
        KIBI_SKILLOPT_OPENCODE_ENV_PASSTHROUGH: "CUSTOM_PASS,bad name",
        OPENCODE_CONFIG: "/home/operator/.config/opencode/opencode.json",
        OPENCODE_SERVER_PASSWORD: "x",
        CLAUDE_CONFIG_DIR: "/home/operator/.claude",
        OPENAI_API_KEY: undefined,
        LANG: "C.UTF-8",
        SSH_AUTH_SOCK: "/tmp/agent",
      },
      opencodeExecutable: opencode,
      privateConfigDir: join(root, "codex-home"),
      sandboxHome: join(root, "home"),
    });
    expect(env.AINODE_API_KEY).toBe("secret");
    expect(env.ANTHROPIC_API_KEY).toBe("a-key");
    expect(env.HTTPS_PROXY).toBe("http://proxy");
    expect(env.CUSTOM_PASS).toBe("yes");
    expect(env.LANG).toBe("C.UTF-8");
    expect(env.OPENAI_API_KEY).toBeUndefined();
    expect(env.OPENCODE_SERVER_PASSWORD).toBeUndefined();
    expect(env.CLAUDE_CONFIG_DIR).toBeUndefined();
    expect(env.SSH_AUTH_SOCK).toBeUndefined();
    expect(env.HOME).toBe(join(root, "home"));
    for (const name of [
      "XDG_CONFIG_HOME",
      "XDG_DATA_HOME",
      "XDG_STATE_HOME",
      "XDG_CACHE_HOME",
    ]) {
      expect(env[name]?.startsWith(join(root, "home"))).toBe(true);
    }
    expect(env.OPENCODE_CONFIG).toBe(join(root, "codex-home", "opencode.json"));
    expect(env.PATH?.split(":")[0]).toBe(join(root, "bin"));
    expect(env.PATH).toContain("/usr/bin:/bin");
    expect(env.OPENCODE_DISABLE_CLAUDE_CODE).toBe("1");
    expect(env.OPENCODE_DISABLE_MODELS_FETCH).toBe("1");
    expect(env.KIBI_TELEMETRY).toBe("0");
  });

  test("a built-in provider keeps the public model catalog and reads its own key", async () => {
    const root = await temporaryRoot();
    const env = opencodeTargetEnv({
      env: {
        KIBI_SKILLOPT_OPENCODE_PROVIDER: "anthropic",
        ANTHROPIC_API_KEY: "a-key",
        AINODE_API_KEY: "not-for-this-run",
        PATH: process.env.PATH,
      },
      opencodeExecutable: "/opt/opencode/bin/opencode",
      privateConfigDir: join(root, "c"),
      sandboxHome: join(root, "h"),
    });
    expect(env.OPENCODE_DISABLE_MODELS_FETCH).toBeUndefined();
    expect(env.ANTHROPIC_API_KEY).toBe("a-key");
    expect(env.PATH?.startsWith("/opt/opencode/bin:")).toBe(true);
  });

  test("a session creates private directories and names the real roots to keep out", async () => {
    const root = await temporaryRoot();
    const session = await openOpencodeSession({
      env: {
        HOME: "/home/operator",
        XDG_DATA_HOME: "/data/xdg",
        PATH: process.env.PATH,
      },
      opencodeExecutable: "/opt/opencode",
      privateConfigDir: join(root, "config"),
      sandboxHome: join(root, "home"),
    });
    expect(existsSync(join(root, "config"))).toBe(true);
    expect(session.env.HOME).toBe(join(root, "home"));
    expect(session.privateRoots).toEqual([
      "/home/operator/.config/opencode",
      "/data/xdg/opencode",
    ]);
    await session.finalize();
    const fallback = await openOpencodeSession({
      env: {},
      opencodeExecutable: "/opt/opencode",
      privateConfigDir: join(root, "config2"),
      sandboxHome: join(root, "home2"),
    });
    expect(fallback.privateRoots).toEqual([
      join(homedir(), ".config/opencode"),
      join(homedir(), ".local/share/opencode"),
    ]);
  });

  test("the launcher needs no lease and runs the operation as is", async () => {
    expect(await withOpencodeLease({}, async () => "leased")).toBe("leased");
  });
});

describe("resolving the opencode executable", () => {
  test("uses the configured path, then PATH, and resolves symlinks", async () => {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root);
    expect(
      await resolveOpencodeExecutable({
        KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode,
      }),
    ).toBe(opencode);
    expect(await resolveOpencodeExecutable({ PATH: join(root, "bin") })).toBe(
      opencode,
    );
  });

  test("a missing, empty or dangling executable is a prerequisite error", async () => {
    const root = await temporaryRoot();
    for (const env of [
      { PATH: root },
      {},
      { KIBI_SKILLOPT_OPENCODE_EXECUTABLE: "" },
      { KIBI_SKILLOPT_OPENCODE_EXECUTABLE: join(root, "absent") },
    ]) {
      await expect(resolveOpencodeExecutable(env)).rejects.toThrow(
        "missing_isolation:opencode_executable",
      );
    }
  });
});

describe("the OpenCode runtime lease and command line", () => {
  test("the lease resolves opencode and cleans up its root", async () => {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root);
    const lease = await createOpencodeRuntimeLease(
      { artifactRoot: join(root, "artifacts") },
      { KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode },
    );
    expect(lease.codexExecutable).toBe(opencode);
    expect(lease.bwrapExecutable).toBe("unavailable:opencode-permission-rules");
    expect(lease.codeModeHostExecutable).toBe("unavailable:opencode");
    expect(lease.root.startsWith(join(root, "artifacts", ".runtime"))).toBe(
      true,
    );
    await lease.cleanup();
    expect(existsSync(lease.root)).toBe(false);
    process.env.KIBI_SKILLOPT_OPENCODE_EXECUTABLE = opencode;
    const fromProcess = await createOpencodeRuntimeLease({
      artifactRoot: join(root, "artifacts"),
    });
    expect(fromProcess.codexExecutable).toBe(opencode);
    await fromProcess.cleanup();
  });

  test("the command pins the role's provider and model and reads the prompt from stdin", () => {
    const argv = buildOpencodeExecArgv({
      opencodeExecutable: "/opt/opencode",
      role: "optimizer",
      env: {
        ...process.env,
        KIBI_SKILLOPT_OPTIMIZER_MODEL: "coder",
        KIBI_SKILLOPT_OPENCODE_OPTIMIZER_PROVIDER: "anthropic",
      },
    });
    expect(argv.slice(0, 5)).toEqual([
      "/opt/opencode",
      "run",
      "--format",
      "json",
      "--thinking",
    ]);
    expect(argv[argv.indexOf("--model") + 1]).toBe("anthropic/coder");
    expect(argv.some((arg) => arg.includes("prompt"))).toBe(false);
    // Unpriced models are refused before any call.
    expect(() =>
      buildOpencodeExecArgv({
        opencodeExecutable: "/opt/opencode",
        role: "target",
        env: { ...process.env, KIBI_SKILLOPT_MODEL_PRICING: "{}" },
      }),
    ).toThrow("missing pricing for model coder");
  });
});

describe("the OpenCode target host", () => {
  async function workspaceFor(root: string): Promise<IsolationWorkspace> {
    const target = join(root, "target");
    await mkdir(join(target, ".agents/skills/kibi-usage"), { recursive: true });
    await writeFile(
      join(target, ".agents/skills/kibi-usage/SKILL.md"),
      "---\nname: kibi-usage\n---\nCANDIDATE-BODY\n",
    );
    await mkdir(join(root, "codex-home"), { recursive: true });
    return {
      target,
      codexHome: join(root, "codex-home"),
      sandboxHome: join(target, ".sandbox-home"),
      privateScorer: join(root, "scorer"),
      privateEvidence: join(root, "evidence"),
      siblingRun: join(root, "sibling"),
    } as unknown as IsolationWorkspace;
  }

  test("opens a private session for the resolved executable", async () => {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root);
    const workspace = await workspaceFor(root);
    const host = opencodeTargetHost();
    expect(host.id).toBe("opencode");
    const session = await host.openSession({
      workspace,
      env: { KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode, HOME: "/home/op" },
    });
    expect(session.env.OPENCODE_CONFIG).toBe(
      join(root, "codex-home", "opencode.json"),
    );
    expect(session.env.HOME).toBe(workspace.sandboxHome);
    expect(session.privateRoots).toEqual([
      "/home/op/.config/opencode",
      "/home/op/.local/share/opencode",
    ]);
    expect(await host.withLease({}, async () => "leased")).toBe("leased");
  });

  test("the launch preloads the candidate skill and denies private roots", async () => {
    const root = await temporaryRoot();
    const workspace = await workspaceFor(root);
    const artifactRoot = join(root, "artifacts");
    const launch = await opencodeTargetHost().prepareLaunch({
      options: {
        codexExecutable: "/opt/opencode",
        sourceWorktree: join(root, "source"),
        artifactRoot,
        targetSkill: "kibi-usage",
        env: process.env,
      } as unknown as CodexCellOptions,
      workspace,
      broker: {
        command: "/usr/bin/python3",
        args: ["/srv/bridge.py"],
      } as unknown as StagedBrokerLaunch,
      outputSchemaPath: join(root, "unused.json"),
      session: {
        env: {},
        privateRoots: [join(root, "real-config")],
        finalize: async () => undefined,
      },
    });
    expect(launch.argv[0]).toBe("/opt/opencode");
    expect(launch.argv[launch.argv.indexOf("--model") + 1]).toBe(
      "km-ai-192/coder",
    );

    // The candidate text the model sees is the workspace's assembled skill.
    const instructions = join(root, "codex-home", "skillopt-skill.md");
    expect(await readFile(instructions, "utf8")).toBe(
      "The kibi-usage skill applies to this task. Follow it.\n\n---\nname: kibi-usage\n---\nCANDIDATE-BODY\n",
    );
    expect(
      await preloadedSkillInstructions(workspace.target, "kibi-usage"),
    ).toContain("CANDIDATE-BODY");
    const config = JSON.parse(
      await readFile(join(root, "codex-home", "opencode.json"), "utf8"),
    );
    expect(config.instructions).toEqual([instructions]);
    expect(config.mcp.kibi.command).toEqual([
      "/usr/bin/python3",
      "/srv/bridge.py",
    ]);
    // Only roots that sit inside the workspace need a path rule.
    expect(config.permission.read[workspace.sandboxHome]).toBe("deny");
    expect(config.permission.read[`${workspace.sandboxHome}/**`]).toBe("deny");
    expect(config.permission.read[".sandbox-home/**"]).toBe("deny");
    for (const outside of [
      join(root, "source"),
      join(root, "scorer"),
      artifactRoot,
      homedir(),
    ]) {
      expect(config.permission.read[outside]).toBeUndefined();
    }
    expect(config.permission.external_directory).toBe("deny");
    expect(JSON.stringify(config)).not.toContain("secret");

    // The raw stream is converted for the scorer and names the pinned model.
    const converted = launch.normalizeTranscript?.(
      stream(text("ok"), finish("stop", { input: 1, output: 1 })),
    );
    expect(parsed(converted ?? "")[0]).toMatchObject({
      model: "km-ai-192/coder",
    });
  });

  test("an artifact root that holds the workspace is not denied by path", async () => {
    const root = await temporaryRoot();
    const workspace = await workspaceFor(root);
    await opencodeTargetHost().prepareLaunch({
      options: {
        codexExecutable: "/opt/opencode",
        sourceWorktree: join(root, "source"),
        artifactRoot: root,
        targetSkill: "kibi-usage",
        env: process.env,
      } as unknown as CodexCellOptions,
      workspace,
      broker: { command: "py", args: [] } as unknown as StagedBrokerLaunch,
      outputSchemaPath: join(root, "unused.json"),
      session: { env: {}, privateRoots: [], finalize: async () => undefined },
    });
    const config = JSON.parse(
      await readFile(join(root, "codex-home", "opencode.json"), "utf8"),
    );
    expect(config.permission.read[root]).toBeUndefined();
  });
});

describe("the OpenCode model canary", () => {
  function runner(replies: Array<{ exitCode: number; stdout: string }>) {
    const calls: Array<{
      argv: readonly string[];
      stdin?: string;
      env: NodeJS.ProcessEnv;
    }> = [];
    const run: CanaryRunner = async (argv, _cwd, env, _timeout, stdin) => {
      calls.push({ argv, env, ...(stdin === undefined ? {} : { stdin }) });
      const reply = replies.shift() ?? { exitCode: 0, stdout: "" };
      return {
        exitCode: reply.exitCode,
        stdout: reply.stdout,
        stderr: "",
      } as never;
    };
    return { run, calls };
  }

  const answer = (json: string) =>
    stream(text(json), finish("stop", { input: 5, output: 3 }, 0));

  test("passes when the model answers the probe and the turn completes", async () => {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root);
    const { run, calls } = runner([
      {
        exitCode: 0,
        stdout: answer('```json\n{"completed":true,"answer":"canary"}\n```'),
      },
    ]);
    const result = await runOpencodeModelCanary({
      role: "target",
      env: { ...process.env, KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode },
      scratchRoot: root,
      run,
    });
    expect(result).toMatchObject({
      role: "target",
      model: "coder",
      passed: true,
    });
    expect(result.reason).toBeUndefined();
    expect(result.events.at(-1)?.type).toBe("turn.completed");
    expect(calls[0]?.stdin).toContain('"completed":true');
    expect(calls[0]?.argv[0]).toBe(opencode);
    // The probe runs with no tools and cleans up its scratch directory.
    expect(existsSync(calls[0]?.env.OPENCODE_CONFIG ?? "")).toBe(false);
  });

  test("names why a probe failed", async () => {
    const root = await temporaryRoot();
    const opencode = await fakeOpencode(root);
    const env = { ...process.env, KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencode };
    const probe = async (reply: { exitCode: number; stdout: string }) =>
      (
        await runOpencodeModelCanary({
          role: "optimizer",
          env,
          scratchRoot: root,
          run: runner([reply]).run,
        })
      ).reason;
    expect(await probe({ exitCode: 3, stdout: "" })).toBe("opencode_exit_3");
    expect(await probe({ exitCode: 0, stdout: "" })).toBe(
      "missing_turn_completed",
    );
    expect(await probe({ exitCode: 0, stdout: answer("hello") })).toBe(
      "missing_structured_answer",
    );
    expect(
      await probe({ exitCode: 0, stdout: answer('{"completed":false}') }),
    ).toBe("missing_structured_answer");
    expect(await probe({ exitCode: 0, stdout: answer("[1]") })).toBe(
      "missing_structured_answer",
    );
    const malformed = await runOpencodeModelCanary({
      role: "target",
      env,
      scratchRoot: root,
      run: runner([{ exitCode: 1, stdout: "{broken\n[1]\n" }]).run,
    });
    expect(malformed.events.map(({ type }) => type)).toEqual([
      "malformed",
      "malformed",
    ]);
  });
});

describe("confirming that OpenCode connected the Kibi MCP server", () => {
  const listing = (rows: string) => ({
    argv: [],
    stdout: rows,
    stderr: "",
    exitCode: 0,
    signal: null,
  });
  const noSleep = async () => {};

  test("reads the status of the Kibi line, with or without colour codes", () => {
    expect(opencodeMcpStatus("  ✓ kibi connected\n")).toBe("connected");
    expect(
      opencodeMcpStatus(
        "\u001b[32m●\u001b[0m kibi \u001b[2mconnected\u001b[0m",
      ),
    ).toBe("connected");
    expect(opencodeMcpStatus("✗ other connected\n✗ kibi failed\n  boom")).toBe(
      "failed",
    );
    expect(opencodeMcpStatus("kibi disabled")).toBe("failed");
    expect(opencodeMcpStatus("kibi disconnected")).toBe("failed");
    expect(opencodeMcpStatus("kibi not connected")).toBe("failed");
    expect(opencodeMcpStatus("no servers\nother connected")).toBe("absent");
    expect(opencodeMcpStatus("")).toBe("absent");
  });

  test("returns at the first ask that finds Kibi connected", async () => {
    const asked: Array<readonly string[]> = [];
    const run: CanaryRunner = async (argv, cwd, env) => {
      asked.push(argv);
      expect(cwd).toBe("/work");
      expect(env.OPENCODE_CONFIG).toBe("/cfg/opencode.json");
      return listing("✓ kibi connected\n");
    };
    const readiness = await confirmOpencodeMcp({
      executable: "/bin/opencode",
      cwd: "/work",
      env: { OPENCODE_CONFIG: "/cfg/opencode.json" },
      run,
      sleep: noSleep,
    });
    expect(readiness).toEqual({
      ready: true,
      attempts: [{ attempt: 1, status: "connected", detail: "exit:0" }],
    });
    expect(asked).toEqual([["/bin/opencode", "mcp", "list"]]);
  });

  test("asks again, pausing between asks, until Kibi connects", async () => {
    const outputs = ["✗ kibi failed", "", "✓ kibi connected"];
    const pauses: number[] = [];
    const readiness = await confirmOpencodeMcp({
      executable: "opencode",
      cwd: "/work",
      env: {},
      run: async () => listing(outputs.shift() ?? ""),
      backoffMs: 7,
      sleep: async (ms) => {
        pauses.push(ms);
      },
    });
    expect(readiness.ready).toBe(true);
    expect(readiness.attempts.map((row) => row.status)).toEqual([
      "failed",
      "absent",
      "connected",
    ]);
    expect(pauses).toEqual([7, 7]);
  });

  test("gives up after the bounded asks and keeps each one, errors included", async () => {
    let calls = 0;
    const readiness = await confirmOpencodeMcp({
      executable: "opencode",
      cwd: "/work",
      env: {},
      run: async () => {
        calls += 1;
        if (calls === 1) throw new Error("spawn failed");
        if (calls === 2) throw "plain failure";
        return listing("kibi failed");
      },
      sleep: noSleep,
    });
    expect(OPENCODE_MCP_CONFIRM_ATTEMPTS).toBe(3);
    expect(calls).toBe(3);
    expect(readiness.ready).toBe(false);
    expect(readiness.attempts).toEqual([
      { attempt: 1, status: "failed", detail: "spawn failed" },
      { attempt: 2, status: "failed", detail: "plain failure" },
      { attempt: 3, status: "failed", detail: "exit:0" },
    ]);
  });

  test("the default pause really waits and the target host asks with its own executable", async () => {
    const started = Date.now();
    const slow = await confirmOpencodeMcp({
      executable: "opencode",
      cwd: "/work",
      env: {},
      run: async () => listing("kibi failed"),
      attempts: 2,
      backoffMs: 20,
    });
    expect(slow.ready).toBe(false);
    expect(Date.now() - started).toBeGreaterThanOrEqual(15);

    const asked: Array<readonly string[]> = [];
    const readiness = await opencodeTargetHost().confirmMcpReady?.({
      argv: ["/opt/opencode", "run"],
      cwd: "/work",
      env: {},
      timeoutMs: 1,
      run: async (argv) => {
        asked.push(argv);
        return listing("kibi connected");
      },
    });
    expect(readiness?.ready).toBe(true);
    expect(asked).toEqual([["/opt/opencode", "mcp", "list"]]);
  });
});
