import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  CHECKOUT_SOURCE,
  COORDINATES_YAML,
  SYMBOLS_YAML,
} from "../../packages/claude/tests/fixture";
import type { HostName } from "./capabilities";

const repoRoot = path.resolve(import.meta.dir, "../..");

/**
 * One host's hook surface as the matrix drives it. Every method returns the
 * text the hook gave the agent for that step (empty when it said nothing), so
 * the test compares what the agent is told, whatever each host's wire format.
 */
export interface HostSession {
  readonly root: string;
  sessionStart(): Promise<string>;
  prompt(text: string): Promise<string>;
  /** A read of the linked source file. */
  read(): Promise<string>;
  /** The edit of code that implements a firm requirement, before it runs. */
  editFirm(): Promise<string>;
  /** A shell command that changes the Kibi level, before it runs. */
  changeLevel(): Promise<string>;
  /** An edit of a source file no requirement owns, after it ran. */
  editSource(): Promise<string>;
  /** A Kibi MCP tool call, after it ran. */
  mcp(operation: string, payload: Record<string, unknown>): Promise<string>;
  /** A shell command, after it ran. */
  shell(command: string): Promise<string>;
  stop(): Promise<string>;
  /** System-prompt transform for in-process plugins (OpenCode) when present. */
  systemTransform?(): Promise<string>;
  close(): void;
}

export const FIRM_FILE = "src/checkout.ts";
export const SOURCE_FILE = "src/helper.ts";

const temporary: string[] = [];

export function cleanupAll(): void {
  for (const directory of temporary.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

/** A temporary directory `cleanupAll` removes. */
export function temp(prefix: string): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temporary.push(directory);
  return directory;
}

function write(root: string, relative: string, content: string): void {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

/**
 * A workspace that adopted Kibi, whose `computeTotal` implements a firm
 * requirement and whose `src/helper.ts` no requirement owns.
 */
export function createWorkspace(): string {
  const root = temp("kibi-matrix-ws-");
  fs.mkdirSync(path.join(root, ".git"));
  write(root, ".kb/manifest.json", '{"manifestVersion":1}\n');
  write(root, ".kb/symbols.yaml", SYMBOLS_YAML);
  write(root, ".kb/symbol-coordinates.yaml", COORDINATES_YAML);
  write(
    root,
    ".kb/requirements/REQ-checkout-rounding.md",
    "---\nid: REQ-checkout-rounding\ntitle: Checkout totals round to cents\nstatus: open\nlinks:\n  - type: constrains\n    target: FACT-checkout-total\n  - type: requires_property\n    target: FACT-total-rounding-cents\n  - ADR-money-as-decimal\n---\n\nTotals round half up to two decimals.\n\n## Why\n\nFinance reconciles every order to the cent.\n",
  );
  write(
    root,
    ".kb/facts/FACT-total-rounding-cents.md",
    "---\nid: FACT-total-rounding-cents\ntitle: Totals round half up to two decimals\nstatus: active\n---\n",
  );
  write(
    root,
    ".kb/adr/ADR-money-as-decimal.md",
    "---\nid: ADR-money-as-decimal\ntitle: Money is computed as decimal cents\nstatus: accepted\n---\n",
  );
  write(root, FIRM_FILE, CHECKOUT_SOURCE);
  write(root, SOURCE_FILE, "export const helper = 1;\n");
  return root;
}

type ToolCall = {
  name: string;
  input: Record<string, unknown>;
  /** The portable view a host adds to the call (Agent Plugins). */
  profile?: { name: string; input: Record<string, unknown> };
  /** The portable result a completed call of that profile carries. */
  result?: Record<string, unknown>;
};

/** How one bundled hook runner is spoken to. */
type BundleSpec = {
  /** The package whose hook runner bundle is run. */
  readonly directory: string;
  /** The bundle's path inside the package, `bin/hook-runner.mjs` unless set. */
  readonly bundle?: string;
  readonly events: {
    readonly sessionStart: string;
    readonly prompt: string;
    readonly preTool: string;
    readonly postTool: string;
    readonly stop: string;
  };
  /** The environment variable holding the host's plugin data directory. */
  readonly dataEnv: string;
  readonly stopPayload?: Record<string, unknown>;
  /**
   * How a read reaches the hook when it is not a pre-tool call: Cursor sends a
   * `beforeReadFile` event; Antigravity queues the rows for its next turn.
   */
  readonly readEvent?: string;
  readonly queuesContext?: boolean;
  /**
   * The host's hooks say nothing before a tool call: reads and edits are sent
   * as completed calls, and a level change is made before the hook sees it.
   */
  readonly speaksAfter?: boolean;
  readonly read: (absolute: string, relative: string) => ToolCall;
  readonly edit: (absolute: string, relative: string) => ToolCall;
  readonly shell: (command: string) => ToolCall;
  readonly mcp: (
    operation: string,
    payload: Record<string, unknown>,
  ) => ToolCall;
};

const patchFor = (relative: string): string =>
  [
    "*** Begin Patch",
    `*** Update File: ${relative}`,
    "@@",
    "-export const helper = 1;",
    "+export const helper = 2;",
    "*** End Patch",
  ].join("\n");

const claudeEvents = {
  sessionStart: "SessionStart",
  prompt: "UserPromptSubmit",
  preTool: "PreToolUse",
  postTool: "PostToolUse",
  stop: "Stop",
} as const;

const claudeLike = {
  read: (absolute: string): ToolCall => ({
    name: "Read",
    input: { file_path: absolute },
  }),
  edit: (absolute: string): ToolCall => ({
    name: "Edit",
    input: { file_path: absolute, old_string: "1", new_string: "2" },
  }),
  shell: (command: string): ToolCall => ({
    name: "Bash",
    input: { command },
  }),
  mcp: (operation: string, payload: Record<string, unknown>): ToolCall => ({
    name: `mcp__kibi__${operation}`,
    input: payload,
  }),
};

/** A call with the portable profile an Agent Plugins client adds. */
const portable = (
  name: string,
  input: Record<string, unknown>,
  result: Record<string, unknown>,
): ToolCall => ({
  name: "client-native",
  input: {},
  profile: { name, input },
  result,
});

const BUNDLES: Readonly<Record<string, BundleSpec>> = {
  "agent-plugin": {
    directory: "cursor",
    bundle: "agent-plugin/bin/hook-runner.mjs",
    events: claudeEvents,
    dataEnv: "PLUGIN_DATA",
    stopPayload: { continuation_active: false },
    speaksAfter: true,
    read: (absolute) =>
      portable("file.read", { path: absolute }, { content: [] }),
    edit: (absolute) =>
      portable(
        "file.modify",
        { operations: [{ kind: "edit", path: absolute }] },
        {},
      ),
    shell: (command) =>
      portable("shell", { command }, { output: "", exit_code: 0 }),
    mcp: (operation, payload) =>
      portable("mcp", { name: operation, arguments: payload }, { content: [] }),
  },
  claude: {
    directory: "claude",
    bundle: "lib/hook-runner.mjs",
    events: claudeEvents,
    dataEnv: "CLAUDE_PLUGIN_DATA",
    ...claudeLike,
  },
  zcode: {
    directory: "zcode",
    events: claudeEvents,
    dataEnv: "ZCODE_PLUGIN_DATA",
    ...claudeLike,
  },
  codex: {
    directory: "codex",
    events: claudeEvents,
    dataEnv: "PLUGIN_DATA",
    stopPayload: { stop_hook_active: false },
    // Codex reads through the shell and edits through apply_patch.
    read: (_absolute, relative) => ({
      name: "Bash",
      input: { command: `cat ${relative}` },
    }),
    edit: (_absolute, relative) => ({
      name: "apply_patch",
      input: { command: patchFor(relative) },
    }),
    shell: claudeLike.shell,
    mcp: claudeLike.mcp,
  },
  cursor: {
    directory: "cursor",
    events: {
      sessionStart: "sessionStart",
      prompt: "beforeSubmitPrompt",
      preTool: "preToolUse",
      postTool: "postToolUse",
      stop: "stop",
    },
    dataEnv: "PLUGIN_DATA",
    readEvent: "beforeReadFile",
    read: (absolute) => ({ name: "Read", input: { file_path: absolute } }),
    edit: (absolute) => ({ name: "Write", input: { file_path: absolute } }),
    shell: (command) => ({ name: "Shell", input: { command } }),
    mcp: (operation, payload) => ({ name: `MCP:${operation}`, input: payload }),
  },
  antigravity: {
    directory: "antigravity",
    events: {
      sessionStart: "SessionStart",
      prompt: "PreInvocation",
      preTool: "PreToolUse",
      postTool: "PostToolUse",
      stop: "Stop",
    },
    dataEnv: "PLUGIN_DATA",
    queuesContext: true,
    read: (absolute) => ({ name: "read_file", input: { Path: absolute } }),
    edit: (absolute) => ({
      name: "write_to_file",
      input: { TargetFile: absolute },
    }),
    shell: (command) => ({
      name: "run_command",
      input: { CommandLine: command },
    }),
    mcp: (operation, payload) => ({
      name: "call_mcp_tool",
      input: { ServerName: "kibi", ToolName: operation, Arguments: payload },
    }),
  },
};

/** The hosts whose hook runner is a built bundle run as a process. */
export const BUNDLE_HOSTS = Object.keys(BUNDLES) as Array<
  "agent-plugin" | "claude" | "zcode" | "codex" | "cursor" | "antigravity"
>;

/** What `kibi init --level remember` leaves behind, after a commit. */
function changeKibiLevel(root: string): void {
  const git = (...args: string[]): void => {
    const run = spawnSync("git", args, { cwd: root, encoding: "utf8" });
    if (run.status !== 0) throw new Error(run.stderr);
  };
  git("init", "-q");
  git("add", "-A");
  git(
    "-c",
    "user.name=matrix",
    "-c",
    "user.email=matrix@example.com",
    "commit",
    "-qm",
    "base",
  );
  write(root, ".kb/setup.json", '{"level":"remember"}\n');
}

function runBundle(
  bundle: string,
  cwd: string,
  env: NodeJS.ProcessEnv,
  payload: Record<string, unknown>,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("node", [bundle], {
      cwd,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`${bundle} exited ${code}: ${stderr}`));
        return;
      }
      resolve(stdout);
    });
    child.stdin.end(JSON.stringify(payload));
  });
}

/** The text the agent receives from a hook's JSON output, whatever its keys. */
function agentText(stdout: string): string {
  if (stdout.trim() === "") return "";
  const found: string[] = [];
  const visit = (value: unknown): void => {
    if (typeof value === "string") found.push(value);
    else if (Array.isArray(value)) for (const item of value) visit(item);
    else if (value !== null && typeof value === "object")
      for (const item of Object.values(value)) visit(item);
  };
  visit(JSON.parse(stdout));
  return found.join("\n");
}

export function openBundleSession(
  host: keyof typeof BUNDLES,
  options?: { root?: string },
): HostSession {
  const spec = BUNDLES[host] as BundleSpec;
  const root = options?.root ?? createWorkspace();
  const data = temp("kibi-matrix-data-");
  const bundle = path.join(
    repoRoot,
    "packages",
    spec.directory,
    spec.bundle ?? "bin/hook-runner.mjs",
  );
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    [spec.dataEnv]: data,
    KIBI_CONFIRM_FIRM_EDITS: "1",
  };
  for (const key of ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"]) {
    Reflect.deleteProperty(env, key);
  }
  const sessionId = `matrix-${host}-${path.basename(root)}`;
  // Cursor starts its hooks from the plugin root and names the workspace in
  // the payload; the others start them in the workspace.
  const cwd = host === "cursor" ? path.join(repoRoot, "packages/cursor") : root;
  const send = async (
    event: string,
    extra: Record<string, unknown>,
  ): Promise<string> =>
    agentText(
      await runBundle(bundle, cwd, env, {
        hook_event_name: event,
        session_id: sessionId,
        cwd: root,
        ...extra,
      }),
    );
  const tool = (event: string, call: ToolCall): Promise<string> =>
    send(event, {
      tool_name: call.name,
      tool_input: call.input,
      ...(call.profile === undefined
        ? {}
        : {
            tool_use_id: "matrix-call",
            tool_profile:
              event === spec.events.postTool
                ? { ...call.profile, result: call.result }
                : call.profile,
          }),
    });
  const before = spec.speaksAfter ? spec.events.postTool : spec.events.preTool;
  const abs = (relative: string): string => path.join(root, relative);
  return {
    root,
    sessionStart: () => send(spec.events.sessionStart, {}),
    prompt: (text) => send(spec.events.prompt, { prompt: text }),
    read: async () => {
      const call = spec.read(abs(FIRM_FILE), FIRM_FILE);
      if (spec.readEvent !== undefined)
        return send(spec.readEvent, { file_path: abs(FIRM_FILE) });
      const text = await tool(before, call);
      // The rows wait for the agent's next turn.
      if (!spec.queuesContext) return text;
      return [
        text,
        await send(spec.events.prompt, { prompt: "Continue." }),
      ].join("\n");
    },
    editFirm: async () => {
      const text = await tool(before, spec.edit(abs(FIRM_FILE), FIRM_FILE));
      // The notice waits for the agent's next turn.
      if (!spec.queuesContext) return text;
      return [
        text,
        await send(spec.events.prompt, { prompt: "Continue." }),
      ].join("\n");
    },
    changeLevel: async () => {
      const call = spec.shell("npx kibi init --level remember");
      if (spec.speaksAfter) changeKibiLevel(root);
      const text = await tool(before, call);
      // The notice waits for the agent's next turn.
      if (!spec.queuesContext) return text;
      return [
        text,
        await send(spec.events.prompt, { prompt: "Continue." }),
      ].join("\n");
    },
    editSource: async () => {
      const call = spec.edit(abs(SOURCE_FILE), SOURCE_FILE);
      return [
        await tool(spec.events.preTool, call),
        await tool(spec.events.postTool, call),
      ].join("\n");
    },
    mcp: (operation, payload) =>
      tool(spec.events.postTool, spec.mcp(operation, payload)),
    shell: (command) => tool(spec.events.postTool, spec.shell(command)),
    stop: () => send(spec.events.stop, spec.stopPayload ?? {}),
    close: () => {},
  };
}

export type { HostName };
