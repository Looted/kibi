import {
  chmod,
  mkdir,
  mkdtemp,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { RuntimePrerequisiteError } from "./canary-errors";
import type { McpServerLaunch } from "./canary-runtime";
import type {
  TargetHost,
  TargetHostLaunch,
  TargetHostReadiness,
  TargetHostSession,
} from "./codex-cell-types";
import type { CodexRuntimeLease } from "./codex-runtime";
import {
  type JsonRecord,
  KIBI_MCP_SERVER,
  hostReportedCostUsd,
  hostToolItem,
  isRecord,
  number,
} from "./host-transcript";
import {
  type ReasoningEffort,
  assertSkillOptModelsReadyForPaidWork,
  effortForRole,
  modelForRole,
  resolveSkillOptModelConfig,
} from "./models";
import { SKILLOPT_EVALUATION_BRANCH } from "./permissions";
import type { CanaryRunner } from "./permissions";

/**
 * OpenCode CLI as an alternative SkillOpt agent host, built so a model served
 * by an OpenAI-compatible endpoint (for example a LiteLLM "coder" alias) can
 * be the target and the optimizer.
 *
 * Selected with `--host opencode` (or `KIBI_SKILLOPT_HOST=opencode`). A target
 * cell runs `opencode run --format json` with the prompt on stdin, the
 * brokered Kibi MCP server as its only MCP server, the candidate skills where
 * OpenCode discovers project skills (the assembled `.agents/skills` of the
 * workspace), the skill under evaluation also preloaded as an instruction
 * file, no shell tool and deny rules for the private KB. HOME and every XDG
 * directory are private to the session, so no operator config, skill,
 * `AGENTS.md`, plugin or login leaks in; the config file holds only the
 * provider, the permission rules and the broker.
 *
 * `opencode run --format json` is used instead of `opencode acp` because it
 * prints one JSON event per completed tool call, text part and step with
 * token counts including cache reads, takes the prompt on stdin like the other
 * hosts, and needs no JSON-RPC session handling; the ACP stream carries
 * nothing the scorer reads beyond that. Its output is converted to
 * Codex-shaped JSONL so evidence replay, the trust-plane scan and the scorer
 * stay unchanged.
 *
 * The config uses the long-standing `provider`/`permission`/`mcp` keys, which
 * every OpenCode release this was checked against reads (the newer native
 * `providers` block is dropped by the v1 runtime).
 *
 * OpenCode has no OS sandbox here: isolation is the permission rules plus the
 * brokered MCP allowlist. `grep`, `glob` and `list` are denied because their
 * permission pattern is the search pattern, not a path, so a path rule cannot
 * keep them out of the private KB; `read` and `edit` are path-checked.
 * Reports must say so.
 */

export const OPENCODE_EXECUTABLE_ENV =
  "KIBI_SKILLOPT_OPENCODE_EXECUTABLE" as const;
export const OPENCODE_BASE_URL_ENV = "KIBI_SKILLOPT_OPENCODE_BASE_URL" as const;
export const OPENCODE_API_KEY_ENV_ENV =
  "KIBI_SKILLOPT_OPENCODE_API_KEY_ENV" as const;
export const OPENCODE_PROVIDER_ENV = "KIBI_SKILLOPT_OPENCODE_PROVIDER" as const;
export const OPENCODE_OPTIMIZER_PROVIDER_ENV =
  "KIBI_SKILLOPT_OPENCODE_OPTIMIZER_PROVIDER" as const;
export const OPENCODE_ENV_PASSTHROUGH_ENV =
  "KIBI_SKILLOPT_OPENCODE_ENV_PASSTHROUGH" as const;

export const DEFAULT_OPENCODE_BASE_URL = "http://10.66.66.1/v1";
export const DEFAULT_OPENCODE_API_KEY_ENV = "AINODE_API_KEY";
export const DEFAULT_OPENCODE_PROVIDER = "km-ai-192";

/** Request timeout for brokered Kibi tools; OpenCode's own default is 5 s. */
const MCP_REQUEST_TIMEOUT_MS = 300_000;

export type OpencodeRole = "target" | "optimizer";

export async function resolveOpencodeExecutable(
  env: NodeJS.ProcessEnv = process.env,
): Promise<string> {
  const requested =
    env[OPENCODE_EXECUTABLE_ENV] ??
    Bun.which("opencode", { PATH: env.PATH ?? "" });
  if (requested === null || requested === undefined || requested === "") {
    throw new RuntimePrerequisiteError("missing_opencode_executable");
  }
  try {
    return await realpath(requested);
  } catch {
    throw new RuntimePrerequisiteError("missing_opencode_executable");
  }
}

function nonEmpty(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === "" ? undefined : value.trim();
}

export type OpencodeProvider = Readonly<{
  id: string;
  /** True when the config defines this provider (OpenAI-compatible endpoint). */
  custom: boolean;
  baseUrl: string;
  apiKeyEnv: string;
}>;

/**
 * The provider a role runs on. The target uses
 * `KIBI_SKILLOPT_OPENCODE_PROVIDER` (default `km-ai-192`); the optimizer uses
 * `KIBI_SKILLOPT_OPENCODE_OPTIMIZER_PROVIDER`, else the target's. The custom
 * OpenAI-compatible block is written for the default provider id or when a
 * base URL is given explicitly; any other provider id is a built-in OpenCode
 * provider (anthropic, openai, ...) that authenticates from its own
 * environment variables.
 */
export function opencodeProvider(
  role: OpencodeRole,
  env: NodeJS.ProcessEnv,
): OpencodeProvider {
  const customId =
    nonEmpty(env[OPENCODE_PROVIDER_ENV]) ?? DEFAULT_OPENCODE_PROVIDER;
  const baseUrlOverride = nonEmpty(env[OPENCODE_BASE_URL_ENV]);
  const id =
    role === "optimizer"
      ? (nonEmpty(env[OPENCODE_OPTIMIZER_PROVIDER_ENV]) ?? customId)
      : customId;
  return {
    id,
    custom:
      id === customId &&
      (customId === DEFAULT_OPENCODE_PROVIDER || baseUrlOverride !== undefined),
    baseUrl: baseUrlOverride ?? DEFAULT_OPENCODE_BASE_URL,
    apiKeyEnv:
      nonEmpty(env[OPENCODE_API_KEY_ENV_ENV]) ?? DEFAULT_OPENCODE_API_KEY_ENV,
  };
}

/** OpenCode's effort names: it has no `minimal`. */
export function opencodeEffort(
  effort: ReasoningEffort,
): "low" | "medium" | "high" | "xhigh" {
  return effort === "minimal" ? "low" : effort;
}

function providerConfig(
  provider: OpencodeProvider,
  model: string,
  effort: ReasoningEffort,
): Readonly<Record<string, unknown>> {
  return {
    [provider.id]: {
      name: provider.id,
      npm: "@ai-sdk/openai-compatible",
      env: [provider.apiKeyEnv],
      options: {
        baseURL: provider.baseUrl,
        apiKey: `{env:${provider.apiKeyEnv}}`,
      },
      models: {
        [model]: {
          name: model,
          tool_call: true,
          reasoning: true,
          temperature: true,
          // Qwen-style servers return thinking in `reasoning_content`.
          interleaved: { field: "reasoning_content" },
          modalities: { input: ["text"], output: ["text"] },
          limit: { context: 262_144, output: 131_072 },
          options: {
            temperature: 1,
            top_p: 0.95,
            reasoningEffort: opencodeEffort(effort),
          },
        },
      },
    },
  };
}

function isWithin(path: string, root: string): boolean {
  const relation = relative(resolve(root), resolve(path));
  return (
    relation === "" || (!relation.startsWith("..") && !isAbsolute(relation))
  );
}

/**
 * Permission rules; OpenCode applies the last matching rule, so each map
 * opens with the broad allow and the denies follow. Everything not named is
 * denied (no shell, web, subagent, search or list tools), `external_directory`
 * keeps file tools inside the workspace, and the private KB and runtime
 * directories are denied for read and edit. Roots inside the workspace are
 * denied by path as well, so a later allow rule cannot reopen them.
 */
export function opencodePermissions(
  input: Readonly<{ workspaceRoot: string; deniedRoots: readonly string[] }>,
): Readonly<Record<string, unknown>> {
  const inside = [...new Set(input.deniedRoots.map((root) => resolve(root)))]
    .filter((root) => isWithin(root, input.workspaceRoot))
    .sort()
    // OpenCode matches a path inside the workspace in its relative form.
    .flatMap((root) => {
      const inner = relative(resolve(input.workspaceRoot), root);
      return [
        root,
        `${root}/**`,
        ...(inner === "" ? [] : [inner, `${inner}/**`]),
      ];
    });
  const denied = [
    ".kb",
    ".kb/**",
    "**/.kb",
    "**/.kb/**",
    ".runtime",
    ".runtime/**",
    "**/.runtime",
    "**/.runtime/**",
    ...inside,
  ];
  const rules = (extra: readonly string[]) => ({
    "*": "allow",
    ...Object.fromEntries([...denied, ...extra].map((path) => [path, "deny"])),
  });
  return {
    "*": "deny",
    read: rules([]),
    edit: rules([
      ".agents/**",
      "**/.agents/**",
      ".opencode/**",
      "**/.opencode/**",
    ]),
    // The built-in `customize-opencode` skill is OpenCode's own, not a Kibi
    // skill under evaluation.
    skill: { "*": "allow", "customize-opencode": "deny" },
    [`${KIBI_MCP_SERVER}_*`]: "allow",
    external_directory: "deny",
    doom_loop: "deny",
    question: "deny",
  };
}

export function opencodeMcpConfig(
  server: Omit<McpServerLaunch, "env">,
): Readonly<Record<string, unknown>> {
  return {
    [KIBI_MCP_SERVER]: {
      type: "local",
      command: [resolve(server.command), ...server.args.map((a) => resolve(a))],
      environment: {
        KIBI_BRANCH: SKILLOPT_EVALUATION_BRANCH,
        KIBI_SKILLOPT_PROCESS_GROUP: "python_bridge",
      },
      enabled: true,
      timeout: MCP_REQUEST_TIMEOUT_MS,
    },
  };
}

/**
 * The private `opencode.json`: only the provider, the permission rules, the
 * brokered MCP server and the preloaded skill file; every other source of
 * configuration is switched off or points at the private home.
 */
export function opencodeConfig(
  input: Readonly<{
    role: OpencodeRole;
    env: NodeJS.ProcessEnv;
    /** `none` denies every tool: the optimizer step and the canaries. */
    tools: "workspace" | "none";
    workspaceRoot: string;
    deniedRoots: readonly string[];
    mcpServer?: Omit<McpServerLaunch, "env">;
    instructionsPath?: string;
  }>,
): Readonly<Record<string, unknown>> {
  const models = resolveSkillOptModelConfig(input.env);
  const model = modelForRole(input.role, models);
  const effort = effortForRole(input.role, models);
  const provider = opencodeProvider(input.role, input.env);
  return {
    $schema: "https://opencode.ai/config.json",
    model: `${provider.id}/${model}`,
    enabled_providers: [provider.id],
    share: "disabled",
    autoupdate: false,
    snapshot: false,
    lsp: false,
    formatter: false,
    // Session titles cost a model call per run and are never read.
    agent: { title: { disable: true } },
    permission:
      input.tools === "workspace"
        ? opencodePermissions({
            workspaceRoot: input.workspaceRoot,
            deniedRoots: input.deniedRoots,
          })
        : { "*": "deny" },
    mcp:
      input.mcpServer === undefined ? {} : opencodeMcpConfig(input.mcpServer),
    ...(input.instructionsPath === undefined
      ? {}
      : { instructions: [input.instructionsPath] }),
    ...(provider.custom
      ? { provider: providerConfig(provider, model, effort) }
      : {}),
  };
}

const DEFAULT_PASSTHROUGH = [
  /^(?:ANTHROPIC|OPENAI|OPENROUTER|XAI|GROQ|DEEPSEEK|MISTRAL|GEMINI|GOOGLE_GENERATIVE_AI)_(?:API_KEY|BASE_URL)$/,
  /^(?:HTTPS?_PROXY|NO_PROXY|https?_proxy|no_proxy)$/,
  /^(?:NODE_EXTRA_CA_CERTS|SSL_CERT_FILE)$/,
  /^KIBI_SWIPL$/,
] as const;

function passthroughNames(
  env: NodeJS.ProcessEnv,
  role: OpencodeRole,
): ReadonlySet<string> {
  const extra = (env[OPENCODE_ENV_PASSTHROUGH_ENV] ?? "")
    .split(",")
    .map((name) => name.trim())
    .filter((name) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(name));
  // The custom endpoint's key is named by the operator; pass only that one.
  return new Set([...extra, opencodeProvider(role, env).apiKeyEnv]);
}

/** Where the real operator's OpenCode keeps config and logins. */
function realOpencodeRoots(env: NodeJS.ProcessEnv): readonly string[] {
  const home = env.HOME ?? homedir();
  return [
    join(env.XDG_CONFIG_HOME ?? join(home, ".config"), "opencode"),
    join(env.XDG_DATA_HOME ?? join(home, ".local/share"), "opencode"),
  ].map((root) => resolve(root));
}

/**
 * The OpenCode process environment: no inherited agent-session state or
 * `OPENCODE_*` variable, a private HOME and XDG tree, the private config file
 * and only explicit auth and network variables.
 */
export function opencodeTargetEnv(
  input: Readonly<{
    env: NodeJS.ProcessEnv;
    role?: OpencodeRole;
    opencodeExecutable: string;
    privateConfigDir: string;
    sandboxHome: string;
  }>,
): NodeJS.ProcessEnv {
  const role = input.role ?? "target";
  const extra = passthroughNames(input.env, role);
  const result: NodeJS.ProcessEnv = {};
  for (const [name, value] of Object.entries(input.env)) {
    if (value === undefined) continue;
    if (
      extra.has(name) ||
      DEFAULT_PASSTHROUGH.some((pattern) => pattern.test(name))
    ) {
      result[name] = value;
    }
  }
  for (const name of ["LANG", "LC_ALL", "TERM", "TZ"] as const) {
    const value = input.env[name];
    if (value !== undefined) result[name] = value;
  }
  const nodeBinary = Bun.which("node", { PATH: input.env.PATH ?? "" });
  // The npm launcher is a node script, so node must stay reachable.
  const path = [
    dirname(input.opencodeExecutable),
    ...(nodeBinary === null ? [] : [dirname(nodeBinary)]),
    "/usr/bin",
    "/bin",
  ];
  return {
    ...result,
    PATH: [...new Set(path)].join(":"),
    HOME: input.sandboxHome,
    XDG_CONFIG_HOME: join(input.sandboxHome, "xdg-config"),
    XDG_CACHE_HOME: join(input.sandboxHome, "xdg-cache"),
    XDG_DATA_HOME: join(input.sandboxHome, "xdg-data"),
    XDG_STATE_HOME: join(input.sandboxHome, "xdg-state"),
    OPENCODE_CONFIG: opencodeConfigPath(input.privateConfigDir),
    OPENCODE_DISABLE_AUTOUPDATE: "1",
    OPENCODE_DISABLE_CLAUDE_CODE: "1",
    OPENCODE_DISABLE_DEFAULT_PLUGINS: "1",
    OPENCODE_DISABLE_LSP_DOWNLOAD: "1",
    OPENCODE_PURE: "1",
    // A custom provider defines its models in the config; the public catalog
    // is only needed for built-in providers.
    ...(opencodeProvider(role, input.env).custom
      ? { OPENCODE_DISABLE_MODELS_FETCH: "1" }
      : {}),
    KIBI_BRANCH: SKILLOPT_EVALUATION_BRANCH,
    // Eval cells are not real usage: keep them out of anonymous telemetry.
    KIBI_TELEMETRY: "0",
  };
}

export function opencodeConfigPath(privateConfigDir: string): string {
  return join(privateConfigDir, "opencode.json");
}

/** Private directories only; OpenCode needs no copied login (keys come from env). */
export async function openOpencodeSession(
  input: Readonly<{
    env: NodeJS.ProcessEnv;
    role?: OpencodeRole;
    opencodeExecutable: string;
    privateConfigDir: string;
    sandboxHome: string;
  }>,
): Promise<TargetHostSession> {
  await mkdir(input.privateConfigDir, { recursive: true, mode: 0o700 });
  await mkdir(input.sandboxHome, { recursive: true, mode: 0o700 });
  return {
    env: opencodeTargetEnv(input),
    privateRoots: realOpencodeRoots(input.env),
    finalize: async () => {},
  };
}

/** OpenCode keeps no shared login to refresh, so cells need no lease. */
export async function withOpencodeLease<T>(
  _env: NodeJS.ProcessEnv,
  operation: () => Promise<T>,
): Promise<T> {
  return await operation();
}

export function buildOpencodeExecArgv(
  input: Readonly<{
    opencodeExecutable: string;
    role: OpencodeRole;
    env: NodeJS.ProcessEnv;
  }>,
): readonly [string, ...string[]] {
  const models = assertSkillOptModelsReadyForPaidWork(input.env);
  return [
    input.opencodeExecutable,
    "run",
    "--format",
    "json",
    "--thinking",
    "--model",
    `${opencodeProvider(input.role, input.env).id}/${modelForRole(input.role, models)}`,
    "--title",
    "skillopt",
  ];
}

/**
 * The skill under evaluation, loaded into the system prompt through the
 * config's `instructions`. OpenCode lists project skills for the model to
 * load with its skill tool, and small targets rarely call it, so a body-only
 * variant would otherwise never reach the model and every arm would run on
 * the same text.
 */
export async function preloadedSkillInstructions(
  workspaceRoot: string,
  skill: string,
): Promise<string> {
  const markdown = await readFile(
    join(workspaceRoot, ".agents/skills", skill, "SKILL.md"),
    "utf8",
  );
  return `The ${skill} skill applies to this task. Follow it.\n\n${markdown}`;
}

/** How many times a cell asks OpenCode whether Kibi is connected. */
export const OPENCODE_MCP_CONFIRM_ATTEMPTS = 3;
/** Pause between two asks, so a slow connect has time to finish. */
export const OPENCODE_MCP_CONFIRM_BACKOFF_MS = 2_000;
const OPENCODE_MCP_LIST_TIMEOUT_MS = 60_000;

export type OpencodeMcpStatus = "connected" | "failed" | "absent";

const ANSI_ESCAPE = new RegExp(
  `${String.fromCharCode(27)}\\[[0-9;]*[A-Za-z]`,
  "g",
);

/**
 * What `opencode mcp list` says about the Kibi server: `connected` when its
 * line reads connected, `failed` when the line says anything else (failed,
 * disabled, needs auth, disconnected), `absent` when no line names it.
 */
export function opencodeMcpStatus(output: string): OpencodeMcpStatus {
  const line = output
    .replace(ANSI_ESCAPE, "")
    .split("\n")
    .find((row) => new RegExp(`\\b${KIBI_MCP_SERVER}\\b`).test(row));
  if (line === undefined) return "absent";
  return /\bconnected\b/i.test(line) &&
    !/\b(?:dis|not\s)connected\b/i.test(line)
    ? "connected"
    : "failed";
}

/**
 * Asks OpenCode itself, with the cell's own config and environment, whether
 * the Kibi MCP server connects, before the prompt is sent. OpenCode builds
 * the model's tool list from the servers it has connected when a turn starts,
 * so a cell whose server was not connected yet can run without any `kb_*`
 * tool. Asks up to `attempts` times, pausing between asks, and keeps every
 * ask for the cell's artifacts.
 */
export async function confirmOpencodeMcp(
  input: Readonly<{
    executable: string;
    cwd: string;
    env: NodeJS.ProcessEnv;
    run: CanaryRunner;
    attempts?: number;
    backoffMs?: number;
    sleep?: (ms: number) => Promise<void>;
  }>,
): Promise<TargetHostReadiness> {
  const attempts = input.attempts ?? OPENCODE_MCP_CONFIRM_ATTEMPTS;
  const backoffMs = input.backoffMs ?? OPENCODE_MCP_CONFIRM_BACKOFF_MS;
  const sleep =
    input.sleep ??
    ((ms: number) => new Promise((done) => setTimeout(done, ms)));
  const log: Array<Readonly<Record<string, unknown>>> = [];
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    let status: OpencodeMcpStatus = "failed";
    let detail = "";
    try {
      const result = await input.run(
        [input.executable, "mcp", "list"],
        input.cwd,
        input.env,
        OPENCODE_MCP_LIST_TIMEOUT_MS,
      );
      status = opencodeMcpStatus(`${result.stdout}\n${result.stderr}`);
      detail = `exit:${result.exitCode}`;
    } catch (error) {
      detail = error instanceof Error ? error.message : String(error);
    }
    log.push({ attempt, status, detail });
    if (status === "connected") return { ready: true, attempts: log };
    if (attempt < attempts) await sleep(backoffMs);
  }
  return { ready: false, attempts: log };
}

export function opencodeTargetHost(): TargetHost {
  return {
    id: "opencode",
    withLease: withOpencodeLease,
    openSession: async ({ workspace, env }) =>
      openOpencodeSession({
        env,
        opencodeExecutable: await resolveOpencodeExecutable(env),
        privateConfigDir: workspace.codexHome,
        sandboxHome: workspace.sandboxHome,
      }),
    confirmMcpReady: ({ argv, cwd, env, run }) =>
      confirmOpencodeMcp({ executable: argv[0], cwd, env, run }),
    prepareLaunch: async ({
      options,
      workspace,
      broker,
      session,
    }): Promise<TargetHostLaunch> => {
      // The candidate skills are already in the workspace's `.agents/skills`,
      // which OpenCode discovers on its own; nothing is mirrored.
      const instructionsPath = join(workspace.codexHome, "skillopt-skill.md");
      await writeFile(
        instructionsPath,
        await preloadedSkillInstructions(workspace.target, options.targetSkill),
        { mode: 0o600 },
      );
      const config = opencodeConfig({
        role: "target",
        tools: "workspace",
        env: options.env,
        workspaceRoot: workspace.target,
        deniedRoots: [
          options.sourceWorktree,
          workspace.sandboxHome,
          workspace.privateScorer,
          workspace.privateEvidence,
          workspace.siblingRun,
          workspace.codexHome,
          ...session.privateRoots,
          // Other episodes, fixture manifests and the operator's home.
          ...[options.artifactRoot, homedir()].filter(
            (root) => !isWithin(workspace.target, root),
          ),
        ],
        mcpServer: broker,
        instructionsPath,
      });
      await writeFile(
        opencodeConfigPath(workspace.codexHome),
        JSON.stringify(config),
        { mode: 0o600 },
      );
      return {
        argv: buildOpencodeExecArgv({
          opencodeExecutable: options.codexExecutable,
          role: "target",
          env: options.env,
        }),
        normalizeTranscript: (stdout) =>
          opencodeStreamToCodexJsonl(stdout, {
            model: `${opencodeProvider("target", options.env).id}/${modelForRole("target", resolveSkillOptModelConfig(options.env))}`,
          }),
      };
    },
  };
}

const TOOL_NAMES: Readonly<Record<string, string>> = {
  read: "Read",
  edit: "Edit",
  write: "Write",
  multiedit: "Edit",
  patch: "Edit",
  apply_patch: "Edit",
  grep: "Grep",
  glob: "Glob",
  list: "Glob",
  bash: "Bash",
  webfetch: "WebFetch",
  websearch: "WebSearch",
  skill: "Skill",
  task: "Task",
  todowrite: "TodoWrite",
};

const CODE_MODE_CALL =
  /\btools(?:\.([A-Za-z0-9_-]+)|\[['"]([A-Za-z0-9_-]+)['"]\])\.([A-Za-z0-9_]+)\s*\(/g;

/** `[canonical name, input]` pairs one OpenCode tool part stands for. */
function canonicalCalls(
  tool: string,
  input: JsonRecord,
): readonly (readonly [string, JsonRecord])[] {
  const mcpPrefix = `${KIBI_MCP_SERVER}_`;
  if (tool === "execute" && typeof input.code === "string") {
    // Code Mode runs MCP tools from a script: `tools.kibi.kb_search(...)`.
    const calls = [...input.code.matchAll(CODE_MODE_CALL)].flatMap((match) => {
      const server = match[1] ?? match[2];
      return server === KIBI_MCP_SERVER
        ? [[`mcp__${server}__${match[3]}`, { code: input.code }] as const]
        : [];
    });
    if (calls.length > 0) return calls;
  }
  if (tool.startsWith(mcpPrefix)) {
    return [
      [`mcp__${KIBI_MCP_SERVER}__${tool.slice(mcpPrefix.length)}`, input],
    ];
  }
  return [[TOOL_NAMES[tool] ?? tool, normalizeInput(input)]];
}

/** `filePath` -> `file_path`, so file tools read like the other hosts'. */
function normalizeInput(input: JsonRecord): JsonRecord {
  const result: JsonRecord = {};
  for (const [key, value] of Object.entries(input)) {
    result[key.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`)] = value;
  }
  if (result.file_path === undefined && typeof result.path === "string") {
    result.file_path = result.path;
  }
  return result;
}

function toolOutput(state: JsonRecord): JsonRecord {
  const text =
    typeof state.output === "string"
      ? state.output
      : typeof state.error === "string"
        ? state.error
        : "";
  return { content: [{ type: "text", text }] };
}

function errorMessage(event: JsonRecord): string {
  const error = event.error;
  if (isRecord(error)) {
    const data = isRecord(error.data) ? error.data : {};
    const message = data.message ?? error.message ?? error.name;
    if (typeof message === "string" && message !== "") return message;
  }
  return "opencode_error";
}

/**
 * Converts `opencode run --format json` output into Codex-shaped JSONL
 * events: `item.completed` agent messages, reasoning and tool items, then one
 * `turn.completed` (or `turn.failed`) with Codex-style usage summed over the
 * steps (input includes cached input, output includes reasoning tokens).
 * Unparseable lines pass through unchanged so the normalizer still reports
 * them as malformed. A run with no finished step emits no turn event.
 */
export function opencodeStreamToCodexJsonl(
  stdout: string,
  context: Readonly<{ model?: string }> = {},
): string {
  const lines: string[] = [];
  const emit = (event: JsonRecord) => lines.push(JSON.stringify(event));
  const pending = new Map<
    string,
    Readonly<{ name: string; input: JsonRecord }>
  >();
  let started = false;
  let messageIndex = 0;
  let steps = 0;
  let lastReason = "";
  let failure: string | null = null;
  const usage = { input: 0, cached: 0, output: 0, cost: 0 };
  for (const line of stdout.split("\n")) {
    if (line.trim() === "") continue;
    let event: unknown;
    try {
      event = JSON.parse(line);
    } catch {
      lines.push(line);
      continue;
    }
    if (!isRecord(event)) {
      lines.push(line);
      continue;
    }
    if (!started) {
      started = true;
      emit({
        type: "thread.started",
        host: "opencode",
        ...(context.model === undefined ? {} : { model: context.model }),
        ...(typeof event.sessionID === "string"
          ? { session_id: event.sessionID }
          : {}),
      });
    }
    const part = isRecord(event.part) ? event.part : {};
    if (event.type === "text" && typeof part.text === "string") {
      emit({
        type: "item.completed",
        item: {
          id: `msg_${messageIndex++}`,
          type: "agent_message",
          text: part.text,
        },
      });
    } else if (
      event.type === "reasoning" &&
      typeof part.text === "string" &&
      part.text !== ""
    ) {
      emit({
        type: "item.completed",
        item: {
          id: `reasoning_${messageIndex++}`,
          type: "reasoning",
          text: part.text,
        },
      });
    } else if (event.type === "tool_use") {
      const state = isRecord(part.state) ? part.state : {};
      const callId =
        typeof part.callID === "string"
          ? part.callID
          : `tool_${messageIndex++}`;
      const input = isRecord(state.input) ? state.input : {};
      const settled = state.status === "completed" || state.status === "error";
      for (const [index, [name, call]] of canonicalCalls(
        typeof part.tool === "string" ? part.tool : "unknown",
        input,
      ).entries()) {
        const id = index === 0 ? callId : `${callId}:${index}`;
        if (!settled) {
          pending.set(id, { name, input: call });
          emit({
            type: "item.started",
            item: hostToolItem(id, name, call, null, false),
          });
          continue;
        }
        pending.delete(id);
        emit({
          type: "item.completed",
          item: hostToolItem(
            id,
            name,
            call,
            toolOutput(state),
            state.status === "error",
          ),
        });
      }
    } else if (event.type === "step_finish") {
      steps += 1;
      lastReason = typeof part.reason === "string" ? part.reason : "";
      const tokens = isRecord(part.tokens) ? part.tokens : {};
      const cache = isRecord(tokens.cache) ? tokens.cache : {};
      const cached = number(cache.read);
      usage.input += number(tokens.input) + number(cache.write) + cached;
      usage.cached += cached;
      usage.output += number(tokens.output) + number(tokens.reasoning);
      usage.cost += number(part.cost);
    } else if (event.type === "error") {
      failure = errorMessage(event);
    }
  }
  if (steps > 0 || failure !== null) {
    const codexUsage = {
      input_tokens: usage.input,
      cached_input_tokens: usage.cached,
      output_tokens: usage.output,
    };
    const hostAccounting = {
      host: "opencode",
      num_turns: steps,
      host_reported_cost_usd: usage.cost,
    };
    if (failure === null && lastReason === "stop") {
      emit({ type: "turn.completed", usage: codexUsage, ...hostAccounting });
    } else {
      emit({
        type: "turn.failed",
        usage: codexUsage,
        error: { message: failure ?? `finish_reason_${lastReason}` },
        ...hostAccounting,
      });
    }
  } else {
    for (const [id, call] of pending) {
      emit({
        type: "item.updated",
        item: hostToolItem(id, call.name, call.input, null, false),
      });
    }
  }
  return lines.length === 0 ? "" : `${lines.join("\n")}\n`;
}

/**
 * The last agent message of a converted transcript (empty when the run
 * produced none).
 */
export function opencodeLastMessage(stdout: string): string {
  let last = "";
  for (const line of opencodeStreamToCodexJsonl(stdout).split("\n")) {
    if (line.trim() === "") continue;
    try {
      const event = JSON.parse(line) as {
        type?: unknown;
        item?: { type?: unknown; text?: unknown };
      };
      if (
        event.type === "item.completed" &&
        event.item?.type === "agent_message" &&
        typeof event.item.text === "string"
      ) {
        last = event.item.text;
      }
    } catch {
      // Not JSON.
    }
  }
  return last;
}

/**
 * The JSON object a model answered with. Chat models often wrap it in a code
 * fence or prose, which a schema-enforcing host would never show, so the
 * first balanced object that parses is taken; text without one is returned
 * unchanged for the caller to reject.
 */
export function opencodeJsonAnswer(message: string): string {
  const trimmed = message.trim();
  const fenced = /^```(?:json)?\s*\n([\s\S]*?)\n```$/.exec(trimmed);
  const text = fenced?.[1] ?? trimmed;
  for (let start = text.indexOf("{"); start !== -1; ) {
    let depth = 0;
    let inString = false;
    let escaped = false;
    for (let index = start; index < text.length; index++) {
      const character = text[index];
      if (inString) {
        if (escaped) escaped = false;
        else if (character === "\\") escaped = true;
        else if (character === '"') inString = false;
      } else if (character === '"') inString = true;
      else if (character === "{") depth += 1;
      else if (character === "}" && --depth === 0) {
        const candidate = text.slice(start, index + 1);
        try {
          JSON.parse(candidate);
          return candidate;
        } catch {
          break;
        }
      }
    }
    start = text.indexOf("{", start + 1);
  }
  return message;
}

/** Runtime lease: the resolved `opencode` binary; no bubblewrap is staged. */
export async function createOpencodeRuntimeLease(
  options: Readonly<{ artifactRoot: string }>,
  env: NodeJS.ProcessEnv = process.env,
): Promise<CodexRuntimeLease> {
  const parent = resolve(options.artifactRoot, ".runtime");
  await mkdir(parent, { recursive: true, mode: 0o700 });
  const root = await mkdtemp(join(parent, "opencode-runtime-"));
  await chmod(root, 0o700);
  const opencodeExecutable = await resolveOpencodeExecutable(env);
  return {
    root,
    codexExecutable: opencodeExecutable,
    bwrapExecutable: "unavailable:opencode-permission-rules",
    codeModeHostExecutable: "unavailable:opencode",
    cleanup: async () => {
      await rm(root, { recursive: true, force: true });
    },
  };
}

const CANARY_PROMPT =
  'Reply with exactly this JSON object and nothing else: {"completed":true,"answer":"canary"}';

export type OpencodeCanaryRun = Readonly<{
  role: OpencodeRole;
  model: string;
  passed: boolean;
  reportedCostUsd: number;
  events: readonly Readonly<Record<string, unknown>>[];
  reason?: string;
}>;

/**
 * One tool-less call per role proves the pinned model is reachable on the
 * configured endpoint before any target cell is paid for.
 */
export async function runOpencodeModelCanary(
  input: Readonly<{
    role: OpencodeRole;
    env: NodeJS.ProcessEnv;
    scratchRoot: string;
    run: CanaryRunner;
  }>,
): Promise<OpencodeCanaryRun> {
  const models = assertSkillOptModelsReadyForPaidWork(input.env);
  const opencodeExecutable = await resolveOpencodeExecutable(input.env);
  const root = await mkdtemp(
    join(input.scratchRoot, `opencode-canary-${input.role}-`),
  );
  try {
    const workspace = join(root, "workspace");
    await mkdir(workspace, { recursive: true, mode: 0o700 });
    const privateConfigDir = join(root, "config");
    const session = await openOpencodeSession({
      env: input.env,
      role: input.role,
      opencodeExecutable,
      privateConfigDir,
      sandboxHome: join(root, "home"),
    });
    try {
      await writeFile(
        opencodeConfigPath(privateConfigDir),
        JSON.stringify(
          opencodeConfig({
            role: input.role,
            tools: "none",
            env: input.env,
            workspaceRoot: workspace,
            deniedRoots: [],
          }),
        ),
        { mode: 0o600 },
      );
      const argv = buildOpencodeExecArgv({
        opencodeExecutable,
        role: input.role,
        env: input.env,
      });
      const result = await input.run(
        argv,
        workspace,
        session.env,
        120_000,
        CANARY_PROMPT,
      );
      const model = modelForRole(input.role, models);
      const normalized = opencodeStreamToCodexJsonl(result.stdout, { model });
      const events = normalized
        .split("\n")
        .filter((line) => line.trim() !== "")
        .map((line) => {
          try {
            const parsed: unknown = JSON.parse(line);
            return isRecord(parsed) ? parsed : { type: "malformed" };
          } catch {
            return { type: "malformed" };
          }
        });
      const turn = events.find((event) => event.type === "turn.completed");
      let answered = false;
      try {
        const parsed: unknown = JSON.parse(
          opencodeJsonAnswer(opencodeLastMessage(result.stdout)),
        );
        answered = isRecord(parsed) && parsed.completed === true;
      } catch {
        answered = false;
      }
      const passed = result.exitCode === 0 && turn !== undefined && answered;
      return {
        role: input.role,
        model,
        passed,
        reportedCostUsd: hostReportedCostUsd(normalized),
        events,
        ...(passed
          ? {}
          : {
              reason:
                result.exitCode !== 0
                  ? `opencode_exit_${result.exitCode}`
                  : turn === undefined
                    ? "missing_turn_completed"
                    : "missing_structured_answer",
            }),
      };
    } finally {
      await session.finalize();
    }
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}
