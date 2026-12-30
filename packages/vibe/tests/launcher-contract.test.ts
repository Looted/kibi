#!/usr/bin/env node
// launcher-contract.test.ts — executable proof for TEST-vibe-plugin-contract-v1.
//
// Cases:
// 1. outside Kibi workspaces the stdio launcher serves a silent zero-tool MCP
//    server and exits 0 (never "MCP failed to connect");
// 2. inside a Kibi workspace the launcher answers initialize + tools/list
//    with the full kb_* tool list from the MCP contract fixture (skipped when
//    the project-local kibi-mcp bin is not built, e.g. unit-test runs before
//    `bun run build`);
// 3. each shipped hook either emits a valid Vibe structured response with
//    hook_specific_output.additional_context or fails open with exit 0 and no
//    stack trace on stderr.
//
// Runs under plain `node --test` (proof step in proof/steps/), from the repo
// root as cwd on any host: on Windows the launcher wraps kibi-mcp in WSL,
// elsewhere it spawns the project-local bin directly.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..", "..", "..");
const LAUNCHER = join(
  REPO_ROOT,
  "packages",
  "vibe",
  "bin",
  "launch-kibi-mcp.mjs",
);
const PLUGIN_ROOT = join(REPO_ROOT, "packages", "vibe");
const HOOKS = join(PLUGIN_ROOT, "bin", "hooks");

// The full tool list is owned by the MCP package's contract fixture, so the
// launcher test tracks it instead of hardcoding a count that drifts as tools
// are added.
const MCP_TOOLS_FIXTURE = join(
  REPO_ROOT,
  "packages",
  "mcp",
  "tests",
  "fixtures",
  "contracts",
  "tools-list.base.json",
);
interface McpToolSummary {
  name: string;
}

interface HandshakeResult {
  tools?: McpToolSummary[];
}

interface JsonRpcMessage {
  id?: number;
  result?: HandshakeResult;
}

interface HookProcessResult {
  code: number | null;
  stdout: string;
  stderr: string;
}

interface VibeHookOutput {
  hook_specific_output?: {
    additional_context?: string;
  };
}

const EXPECTED_KB_TOOLS: string[] = (
  JSON.parse(readFileSync(MCP_TOOLS_FIXTURE, "utf8")) as {
    tools: McpToolSummary[];
  }
).tools.map((tool) => tool.name);

function rpcSpawn(
  args: readonly string[],
  cwd: string,
  env: NodeJS.ProcessEnv = {},
) {
  return spawn(process.execPath, args, {
    cwd,
    env: { ...process.env, ...env },
    stdio: ["pipe", "pipe", "pipe"],
  });
}

/** Run an MCP initialize + tools/list round trip against the launcher. */
function handshake(
  launcher: string,
  cwd: string,
  timeoutMs = 120_000,
): Promise<HandshakeResult> {
  return new Promise<HandshakeResult>((resolvePromise, rejectPromise) => {
    const child = rpcSpawn([launcher], cwd);
    let buf = "";
    const timer = setTimeout(() => {
      child.kill();
      rejectPromise(new Error(`handshake timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on("data", (d) => {
      buf += d;
      for (;;) {
        const idx = buf.indexOf("\n");
        if (idx === -1) break;
        const line = buf.slice(0, idx);
        buf = buf.slice(idx + 1);
        if (!line.trim()) continue;
        let msg: JsonRpcMessage;
        try {
          msg = JSON.parse(line) as JsonRpcMessage;
        } catch {
          continue;
        }
        if (msg.id === 1) {
          child.stdin.write(
            `${JSON.stringify({
              jsonrpc: "2.0",
              method: "notifications/initialized",
            })}\n`,
          );
          child.stdin.write(
            `${JSON.stringify({
              jsonrpc: "2.0",
              id: 2,
              method: "tools/list",
              params: {},
            })}\n`,
          );
        }
        if (msg.id === 2) {
          clearTimeout(timer);
          child.kill();
          resolvePromise(msg.result ?? {});
          return;
        }
      }
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      rejectPromise(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      rejectPromise(
        new Error(`launcher exited ${code} before tools/list answered`),
      );
    });
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2024-11-05",
          capabilities: {},
          clientInfo: { name: "launcher-contract-test", version: "0" },
        },
      })}\n`,
    );
  });
}

/**
 * Run a hook script with a JSON payload on stdin; return {code, stdout, stderr}.
 * Like Vibe, the process runs in the plugin root, not the session folder.
 */
function runHook(
  script: string,
  payload: Record<string, unknown>,
  cwd: string = PLUGIN_ROOT,
  timeoutMs = 180_000,
  env: NodeJS.ProcessEnv = {},
): Promise<HookProcessResult> {
  return new Promise<HookProcessResult>((resolvePromise, rejectPromise) => {
    const child = rpcSpawn([script], cwd, env);
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      rejectPromise(new Error(`hook ${script} timed out after ${timeoutMs}ms`));
    }, timeoutMs);
    child.stdout.on("data", (d) => {
      stdout += d;
    });
    child.stderr.on("data", (d) => {
      stderr += d;
    });
    child.on("error", (e) => {
      clearTimeout(timer);
      rejectPromise(e);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      resolvePromise({ code, stdout, stderr });
    });
    child.stdin.write(`${JSON.stringify(payload)}\n`);
    child.stdin.end();
  });
}

test(
  "outside Kibi workspaces the launcher serves a silent zero-tool server and exits 0",
  { timeout: 30_000 },
  async (t) => {
    const { mkdtempSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const empty = mkdtempSync(join(tmpdir(), "kibi-vibe-nokb-"));
    try {
      const result = await handshake(LAUNCHER, empty, 20_000);
      assert.deepEqual(result.tools ?? [], []);
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  },
);

const kibiMcpBin = [
  join(REPO_ROOT, "node_modules", "@getkibi", "mcp", "package.json"),
  join(REPO_ROOT, "node_modules", "kibi-mcp", "package.json"),
].find((candidate) => existsSync(candidate));
const workspaceReady =
  existsSync(join(REPO_ROOT, ".kb", "manifest.json")) && Boolean(kibiMcpBin);
if (process.env.CI && !workspaceReady) {
  throw new Error(
    `[launcher-contract] CI requires a built workspace with .kb/manifest.json and @getkibi/mcp (or kibi-mcp) in ${REPO_ROOT}; refusing to silently skip contract tests.`,
  );
}

test(
  "stdio handshake lists the full kb_* tool list",
  {
    timeout: 180_000,
    skip: !workspaceReady && "project-local kibi-mcp not built",
  },
  async () => {
    const result = await handshake(LAUNCHER, REPO_ROOT);
    const tools = (result.tools ?? []).map((t) => t.name).sort();
    assert.deepEqual(tools, [...EXPECTED_KB_TOOLS].sort());
  },
);

test(
  "the launcher answers the handshake under the planned runtime (WSL wrap on Windows, direct elsewhere)",
  {
    timeout: 180_000,
    skip: !workspaceReady && "project-local kibi-mcp not built",
  },
  async () => {
    const result = await handshake(LAUNCHER, REPO_ROOT);
    assert.ok(
      Array.isArray(result.tools) &&
        result.tools.length === EXPECTED_KB_TOOLS.length,
    );
  },
);

test(
  "session_start hook emits additional_context with KB status and never stack-traces",
  {
    timeout: 240_000,
    skip: !workspaceReady && "project-local kibi-mcp not built",
  },
  async () => {
    const payload = {
      hook_event_name: "session_start",
      session_id: "contract-test",
      cwd: REPO_ROOT,
      source: "startup",
      agent_name: "default",
    };
    const { code, stdout, stderr } = await runHook(
      join(HOOKS, "kibi-session-context.mjs"),
      payload,
    );
    assert.equal(code, 0, `hook exited ${code}`);
    assert.ok(
      !/at .+\(.+:\d+:\d+\)/.test(stderr),
      `hook printed a stack trace: ${stderr}`,
    );
    const lastLine = stdout.trim().split("\n").pop() ?? "";
    const parsed = JSON.parse(lastLine) as VibeHookOutput;
    const ctx = parsed?.hook_specific_output?.additional_context ?? "";
    assert.match(ctx, /Kibi KB attached at this workspace/);
  },
);

test(
  "pre_agent hook emits the rule note for a rule prompt",
  {
    timeout: 240_000,
    skip: !workspaceReady && "project-local kibi-mcp not built",
  },
  async () => {
    const payload = {
      hook_event_name: "pre_agent",
      session_id: "contract-test",
      cwd: REPO_ROOT,
      prompt:
        "From now on invoices must never be deleted, because auditors need them.",
      agent_name: "default",
    };
    const { code, stdout } = await runHook(
      join(HOOKS, "kibi-prompt-context.mjs"),
      payload,
    );
    assert.equal(code, 0, `hook exited ${code}`);
    const lastLine = stdout.trim().split("\n").pop() ?? "";
    const parsed = JSON.parse(lastLine) as VibeHookOutput;
    assert.ok(
      typeof parsed?.hook_specific_output?.additional_context === "string",
      "pre_agent hook must emit additional_context",
    );
  },
);

test(
  "post_tool hook fails open outside Kibi workspaces (exit 0, no stack trace)",
  { timeout: 60_000 },
  async () => {
    const { mkdtempSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const empty = mkdtempSync(join(tmpdir(), "kibi-vibe-hook-nokb-"));
    try {
      const payload = {
        hook_event_name: "post_tool",
        session_id: "contract-test",
        cwd: empty,
        tool_name: "file_system.read_file",
        tool_call_id: "contract-1",
        tool_input: { path: "README.md" },
        tool_status: "success",
        tool_output: { content: "// ..." },
      };
      const { code, stdout, stderr } = await runHook(
        join(HOOKS, "kibi-file-context.mjs"),
        payload,
        empty,
        30_000,
      );
      assert.equal(code, 0, `hook exited ${code}`);
      assert.equal(stdout.trim(), "");
      assert.ok(
        !/at .+\(.+:\d+:\d+\)/.test(stderr),
        `hook printed a stack trace: ${stderr}`,
      );
    } finally {
      rmSync(empty, { recursive: true, force: true });
    }
  },
);

test(
  "post_tool hook lists the entities linked to an edited file named by a relative path",
  {
    timeout: 240_000,
    skip: !workspaceReady && "project-local kibi-mcp not built",
  },
  async () => {
    // The tool ran in the session folder (payload cwd) and named the file
    // relative to it; the hook itself runs in the plugin root.
    const payload = {
      hook_event_name: "post_tool",
      session_id: "contract-test",
      cwd: REPO_ROOT,
      tool_name: "file_system.write_file",
      tool_call_id: "contract-1",
      tool_input: { path: "packages/vibe/bin/kibi-runtime.mjs" },
      tool_status: "success",
      tool_output: { content: "// ..." },
    };
    // Hooks never compile the KB store on their own (KIBI_AUTO_SYNC defaults
    // to 0 there), and a fresh clone has none yet, so the query behind the
    // entity list would find nothing. Allow the compile for this run.
    const { code, stdout, stderr } = await runHook(
      join(HOOKS, "kibi-file-context.mjs"),
      payload,
      PLUGIN_ROOT,
      180_000,
      { KIBI_AUTO_SYNC: "1" },
    );
    assert.equal(code, 0, `hook exited ${code}`);
    assert.equal(stderr, "", "a hook never prints to stderr");
    const lastLine = stdout.trim().split("\n").pop() ?? "";
    const parsed = JSON.parse(lastLine) as VibeHookOutput;
    const ctx = parsed?.hook_specific_output?.additional_context ?? "";
    assert.match(
      ctx,
      /Kibi entities linked to packages\/vibe\/bin\/kibi-runtime\.mjs:/,
    );
    assert.match(ctx, /- SYM-[A-Za-z0-9_-]+ \(symbol, /);
  },
);
