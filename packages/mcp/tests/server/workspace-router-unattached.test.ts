import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import {
  type RoutingDecision,
  WORKSPACE_ROOT_ARGUMENT,
  WorkspaceRouter,
} from "../../src/server/workspace-router.js";

const dirs: string[] = [];
const routers: WorkspaceRouter[] = [];

afterEach(async () => {
  for (const router of routers.splice(0)) await router.shutdown();
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

function tempDir(prefix: string): string {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  dirs.push(dir);
  return dir;
}

function kibiWorkspace(): string {
  const root = tempDir("kibi-unattached-ws-");
  fs.mkdirSync(path.join(root, ".git"));
  fs.mkdirSync(path.join(root, ".kb"));
  fs.writeFileSync(path.join(root, ".kb", "manifest.json"), "{}\n");
  return root;
}

/** A stand-in kibi-mcp that answers every call with its workspace and tool. */
const FAKE_CHILD = `
const readline = require("node:readline");
const send = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
readline.createInterface({ input: process.stdin }).on("line", (line) => {
  const m = JSON.parse(line);
  if (m.id === undefined || m.id === null) return;
  if (m.method === "initialize") {
    send({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "fake", version: "1" } } });
    return;
  }
  if (m.method === "tools/call") {
    const args = m.params.arguments ?? {};
    const data = { workspace: process.env.KIBI_WORKSPACE, tool: m.params.name, args, unattached: process.env.KIBI_MCP_NO_WORKSPACE ?? null };
    if (m.params.name === "kb_check" && args.async === true) data.jobId = "job-" + process.pid;
    send({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text: "ok" }], structuredContent: { kibiProtocol: 1, status: "success", data, diagnostics: [], effects: [], nextActions: [] } } });
    return;
  }
  send({ jsonrpc: "2.0", id: m.id, result: {} });
});
`;

let childScript: string | undefined;
function childCommand() {
  if (!childScript || !fs.existsSync(childScript)) {
    const dir = tempDir("kibi-unattached-child-");
    childScript = path.join(dir, "child.cjs");
    fs.writeFileSync(childScript, FAKE_CHILD);
  }
  return { command: process.execPath, args: [childScript] };
}

function fakeServer(roots?: string[]): McpServer {
  return {
    server: {
      getClientCapabilities: () => (roots ? { roots: {} } : undefined),
      listRoots: async () => ({
        roots: (roots ?? []).map((root) => ({ uri: `file://${root}` })),
      }),
      setNotificationHandler: () => {},
    },
  } as unknown as McpServer;
}

function unattachedRouter(
  options: Partial<ConstructorParameters<typeof WorkspaceRouter>[0]> = {},
): WorkspaceRouter {
  const instance = new WorkspaceRouter({
    server: fakeServer(),
    workspaceRoot: tempDir("kibi-unattached-home-"),
    env: { PATH: process.env.PATH ?? "", KIBI_MCP_NO_WORKSPACE: "1" },
    unattached: true,
    resolveChildCommand: () => childCommand(),
    log: () => {},
    connectTimeoutMs: 20000,
    ...options,
  });
  routers.push(instance);
  return instance;
}

function answer(decision: RoutingDecision): Record<string, unknown> {
  if (decision.kind !== "remote") throw new Error(`got ${decision.kind}`);
  return (
    decision.result as unknown as {
      structuredContent: { data: Record<string, unknown> };
    }
  ).structuredContent.data;
}

function refusal(decision: RoutingDecision): string {
  if (decision.kind !== "refused") throw new Error(`got ${decision.kind}`);
  expect(decision.result.isError).toBe(true);
  return (decision.result.content[0] as { text: string }).text;
}

describe("a server with no workspace", () => {
  test("a call is answered by the workspace its workspaceRoot names", async () => {
    const workspace = kibiWorkspace();
    const nested = path.join(workspace, "src");
    fs.mkdirSync(nested);
    const r = unattachedRouter();
    const result = answer(
      await r.route("kb_query", {
        [WORKSPACE_ROOT_ARGUMENT]: nested,
        type: "req",
      }),
    );
    expect(result.workspace).toBe(workspace);
    expect(result.tool).toBe("kb_query");
    expect(result.args).toStrictEqual({ type: "req" });
    expect(result.unattached).toBeNull();
  });

  test("calls to two workspaces are answered by two children", async () => {
    const first = kibiWorkspace();
    const second = kibiWorkspace();
    const r = unattachedRouter();
    const a = answer(
      await r.route("kb_status", { [WORKSPACE_ROOT_ARGUMENT]: first }),
    );
    const b = answer(
      await r.route("kb_status", { [WORKSPACE_ROOT_ARGUMENT]: second }),
    );
    expect([a.workspace, b.workspace]).toStrictEqual([first, second]);
  });

  test("a call that names no workspace is refused with a request for workspaceRoot", async () => {
    const r = unattachedRouter();
    const text = refusal(await r.route("kb_search", { query: "x" }));
    expect(text).toContain("kb_search needs a workspace");
    expect(text).toContain("workspaceRoot");
    expect(text).toContain("absolute path of the project");
  });

  test("an empty workspaceRoot counts as none", async () => {
    const r = unattachedRouter();
    const text = refusal(
      await r.route("kb_search", { [WORKSPACE_ROOT_ARGUMENT]: "  " }),
    );
    expect(text).toContain("workspaceRoot");
  });

  test("a non-text workspaceRoot counts as none", async () => {
    const r = unattachedRouter();
    refusal(await r.route("kb_search", { [WORKSPACE_ROOT_ARGUMENT]: 7 }));
  });

  test("a directory no Kibi workspace owns is refused", async () => {
    const plain = tempDir("kibi-unattached-plain-");
    fs.mkdirSync(path.join(plain, ".git"));
    const r = unattachedRouter();
    const text = refusal(
      await r.route("kb_check", { [WORKSPACE_ROOT_ARGUMENT]: plain }),
    );
    expect(text).toContain(
      `no Kibi workspace (.kb/manifest.json) owns ${plain}`,
    );
    expect(text).toContain("kb_check was not run");
  });

  test("the client's roots name the workspace when the call names none", async () => {
    const workspace = kibiWorkspace();
    const r = unattachedRouter({ server: fakeServer([workspace]) });
    const result = answer(await r.route("kb_status", {}));
    expect(result.workspace).toBe(workspace);
  });

  test("roots that hold no Kibi workspace still leave the call refused", async () => {
    const plain = tempDir("kibi-unattached-plain-");
    fs.mkdirSync(path.join(plain, ".git"));
    const r = unattachedRouter({ server: fakeServer([plain]) });
    refusal(await r.route("kb_status", {}));
  });

  test("a workspace with no kibi-mcp to run is refused", async () => {
    const r = unattachedRouter({ resolveChildCommand: () => null });
    const text = refusal(
      await r.route("kb_status", {
        [WORKSPACE_ROOT_ARGUMENT]: kibiWorkspace(),
      }),
    );
    expect(text).toContain("no kibi-mcp entry resolves");
  });

  test("a child that fails to start is refused with the reason", async () => {
    const r = unattachedRouter({
      resolveChildCommand: () => ({
        command: process.execPath,
        args: ["-e", "process.exit(3)"],
      }),
    });
    const text = refusal(
      await r.route("kb_status", {
        [WORKSPACE_ROOT_ARGUMENT]: kibiWorkspace(),
      }),
    );
    expect(text).toContain("kibi-mcp could not be started for");
  });

  test("a job poll reaches the child that started the job", async () => {
    const workspace = kibiWorkspace();
    const r = unattachedRouter();
    const started = answer(
      await r.route("kb_check", {
        [WORKSPACE_ROOT_ARGUMENT]: workspace,
        async: true,
      }),
    );
    const polled = answer(
      await r.route("kb_job_status", { jobId: started.jobId }),
    );
    expect(polled.workspace).toBe(workspace);
    expect(polled.tool).toBe("kb_job_status");
  });

  test("a pinned server answers locally even when started with no workspace", async () => {
    const r = unattachedRouter({
      env: {
        PATH: process.env.PATH ?? "",
        KIBI_WORKSPACE: "/somewhere",
        KIBI_MCP_NO_WORKSPACE: "1",
      },
    });
    expect(r.unattached).toBe(false);
    const decision = await r.route("kb_status", {});
    expect(decision.kind).toBe("local");
  });

  test("a server not started with no workspace is not unattached", () => {
    const r = unattachedRouter({ unattached: false });
    expect(r.unattached).toBe(false);
  });
});
