import { describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { resolveMcpLaunchPlan } from "../src/mcp-launcher";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(HERE, "..", "..", "..");
const MCP_SERVER_DIST = path.join(
  REPO_ROOT,
  "packages",
  "mcp",
  "dist",
  "server.js",
);
const MCP_TOOLS_FIXTURE = path.join(
  REPO_ROOT,
  "packages",
  "mcp",
  "tests",
  "fixtures",
  "contracts",
  "tools-list.base.json",
);
const EXPECTED_KB_TOOLS: string[] = (
  JSON.parse(fs.readFileSync(MCP_TOOLS_FIXTURE, "utf8")) as {
    tools: Array<{ name: string }>;
  }
).tools
  .map((tool) => tool.name)
  .sort();

const HOST_LAUNCHERS: ReadonlyArray<{
  readonly host: string;
  readonly launcher: string;
  readonly args?: readonly string[];
  readonly cwd?: string;
  readonly env?: Readonly<Record<string, string>>;
}> = [
  {
    // The portable plugin's client starts it in the plugin's own folder.
    host: "agent-plugin",
    launcher: path.join(
      REPO_ROOT,
      "packages",
      "cursor",
      "agent-plugin",
      "bin",
      "mcp-launcher.mjs",
    ),
    cwd: path.join(REPO_ROOT, "packages", "cursor", "agent-plugin"),
    env: { PWD: REPO_ROOT },
  },
  {
    host: "antigravity",
    launcher: path.join(
      REPO_ROOT,
      "packages",
      "antigravity",
      "bin",
      "mcp-launcher.cjs",
    ),
  },
  {
    host: "claude",
    launcher: path.join(
      REPO_ROOT,
      "packages",
      "claude",
      "lib",
      "mcp-launcher.cjs",
    ),
  },
  {
    host: "codex",
    launcher: path.join(
      REPO_ROOT,
      "packages",
      "codex",
      "bin",
      "mcp-launcher.cjs",
    ),
  },
  {
    host: "cursor",
    launcher: path.join(
      REPO_ROOT,
      "packages",
      "cursor",
      "bin",
      "launch-kibi-mcp.mjs",
    ),
    args: [REPO_ROOT],
  },
  {
    // Pi has no launcher script: its extension registers this launch plan.
    host: "pi",
    launcher:
      resolveMcpLaunchPlan(REPO_ROOT)?.args[0] ?? "pi: no Kibi MCP launch plan",
  },
  {
    host: "vibe",
    launcher: path.join(
      REPO_ROOT,
      "packages",
      "vibe",
      "bin",
      "launch-kibi-mcp.mjs",
    ),
  },
  {
    host: "zcode",
    launcher: path.join(
      REPO_ROOT,
      "packages",
      "zcode",
      "bin",
      "mcp-launcher.cjs",
    ),
  },
];

function handshakeToolsList(
  launcherPath: string,
  extraArgs: readonly string[],
  cwd: string,
  env: Readonly<Record<string, string>> = {},
  timeoutMs = 30_000,
): Promise<string[]> {
  return new Promise((resolve, reject) => {
    const nodeBin = Bun.which("node") ?? "node";
    const child = spawn(nodeBin, [launcherPath, ...extraArgs], {
      cwd,
      env: { ...process.env, ...env },
      stdio: ["pipe", "pipe", "pipe"],
    });
    let buffer = "";
    let stderr = "";
    let settled = false;
    const finish = (err: Error | null, tools?: string[]) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!child.killed) child.kill("SIGTERM");
      if (err) reject(err);
      else resolve(tools ?? []);
    };
    const timer = setTimeout(() => {
      finish(
        new Error(
          `Timed out after ${timeoutMs}ms waiting for tools/list from ${launcherPath}\nstderr:\n${stderr}`,
        ),
      );
    }, timeoutMs);

    child.stderr.on("data", (chunk: Buffer) => {
      stderr += chunk.toString("utf8");
    });
    child.stdout.on("data", (chunk: Buffer) => {
      buffer += chunk.toString("utf8");
      for (;;) {
        const idx = buffer.indexOf("\n");
        if (idx < 0) break;
        const line = buffer.slice(0, idx).trim();
        buffer = buffer.slice(idx + 1);
        if (!line) continue;
        let msg: { id?: unknown; result?: { tools?: Array<{ name: string }> } };
        try {
          msg = JSON.parse(line) as typeof msg;
        } catch {
          continue;
        }
        if (msg.id === 1) {
          child.stdin.write(
            `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
          );
          child.stdin.write(
            `${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} })}\n`,
          );
        } else if (msg.id === 2) {
          const tools = (msg.result?.tools ?? []).map((t) => t.name).sort();
          finish(null, tools);
          return;
        }
      }
    });
    child.on("error", (err) => finish(err));
    child.on("close", (code) => {
      if (!settled) {
        finish(
          new Error(
            `${launcherPath} exited with code ${code} before tools/list answered\nstderr:\n${stderr}`,
          ),
        );
      }
    });

    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "real-workspace-contract", version: "1.0.0" },
        },
      })}\n`,
    );
  });
}

const built = fs.existsSync(MCP_SERVER_DIST);
if (process.env.CI && !built) {
  throw new Error(
    `[host-launchers-real-workspace] CI requires built ${MCP_SERVER_DIST}; refusing to silently skip real-workspace launcher contract tests.`,
  );
}

describe("real-workspace host MCP launchers", () => {
  for (const entry of HOST_LAUNCHERS) {
    test.skipIf(!built)(
      `${entry.host} launcher resolves this repo's project-local MCP and exposes the full kb_* tool list`,
      async () => {
        const tools = await handshakeToolsList(
          entry.launcher,
          entry.args ?? [],
          entry.cwd ?? REPO_ROOT,
          entry.env,
        );
        expect(tools).toEqual(EXPECTED_KB_TOOLS);
      },
      30_000,
    );
  }
});
