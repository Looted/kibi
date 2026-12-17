import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { PassThrough } from "node:stream";
import { pathToFileURL } from "node:url";

import { makeTempDir } from "./workspace-fixture.js";

const require = createRequire(import.meta.url);
const launcher = require("../bin/mcp-launcher.cjs") as {
  NO_KIBI_MCP_INSTRUCTIONS: string;
  runLauncher: (options: Record<string, unknown>) => Promise<number>;
};

type Message = {
  id?: unknown;
  method?: string;
  result?: Record<string, unknown>;
  params?: Record<string, unknown>;
};

/**
 * A stand-in kibi-mcp. Started with KIBI_MCP_NO_WORKSPACE=1 it has no
 * workspace: it lists its tool, runs a call in the Kibi workspace that owns
 * the call's workspaceRoot, and refuses a call that names none. Otherwise it
 * is attached to the workspace it was started for.
 */
const FAKE_MCP = `
const fs = require("node:fs");
const path = require("node:path");
if (process.argv.includes("--print-resolution")) process.exit(0);
const send = (m) => process.stdout.write(JSON.stringify(m) + "\\n");
const owner = (dir) => {
  for (let cur = path.resolve(dir); ; cur = path.dirname(cur)) {
    if (fs.existsSync(path.join(cur, ".kb", "manifest.json"))) return cur;
    if (path.dirname(cur) === cur) return null;
  }
};
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  for (;;) {
    const at = buffer.indexOf("\\n");
    if (at < 0) break;
    const line = buffer.slice(0, at);
    buffer = buffer.slice(at + 1);
    if (!line.trim()) continue;
    const m = JSON.parse(line);
    if (m.id === undefined) continue;
    if (m.method === "initialize") {
      send({ jsonrpc: "2.0", id: m.id, result: { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "fake-kibi-mcp", version: "1" } } });
    } else if (m.method === "tools/list") {
      send({ jsonrpc: "2.0", id: m.id, result: { tools: [{ name: "kb_status", description: "status", inputSchema: { type: "object", properties: { workspaceRoot: { type: "string" } } } }] } });
    } else if (m.method === "tools/call") {
      const asked = m.params.arguments && m.params.arguments.workspaceRoot;
      let text;
      let isError = false;
      if (process.env.KIBI_MCP_NO_WORKSPACE !== "1") {
        text = "attached " + process.env.KIBI_MCP_ATTACH_ROOT;
      } else if (!asked) {
        isError = true;
        text = "pass workspaceRoot: the absolute path of the project";
      } else {
        text = "ran in " + owner(asked);
      }
      send({ jsonrpc: "2.0", id: m.id, result: { content: [{ type: "text", text }], isError } });
    } else {
      send({ jsonrpc: "2.0", id: m.id, result: {} });
    }
  }
});
process.stdin.on("end", () => process.exit(0));
`;

/** A directory with a project-local kibi-mcp installed under node_modules. */
function withFakeMcp(prefix: string): string {
  const dir = makeTempDir(prefix);
  const pkg = path.join(dir, "node_modules", "@getkibi", "mcp");
  fs.mkdirSync(path.join(pkg, "bin"), { recursive: true });
  fs.mkdirSync(path.join(pkg, "dist"), { recursive: true });
  fs.writeFileSync(path.join(dir, "package.json"), '{"name":"host"}');
  fs.writeFileSync(path.join(pkg, "bin", "kibi-mcp.js"), FAKE_MCP);
  fs.writeFileSync(path.join(pkg, "dist", "server.js"), "// entry\n");
  fs.writeFileSync(
    path.join(pkg, "package.json"),
    JSON.stringify({
      name: "@getkibi/mcp",
      version: "1.0.0",
      bin: { "kibi-mcp": "bin/kibi-mcp.js" },
      exports: { ".": "./dist/server.js" },
    }),
  );
  return dir;
}

function kibiProject(): string {
  const root = withFakeMcp("kibi-agy-routing-project-");
  fs.mkdirSync(path.join(root, ".git"));
  fs.mkdirSync(path.join(root, ".kb"));
  fs.writeFileSync(path.join(root, ".kb", "manifest.json"), "{}\n");
  return root;
}

/** A session against the real launcher and a real child process. */
function connect(options: {
  cwd: string;
  pluginRoot: string;
  roots?: "none" | "answer" | "silent";
  rootUris?: string[];
  env?: NodeJS.ProcessEnv;
}) {
  const stdin = new PassThrough();
  const stdout = new PassThrough();
  const received: Message[] = [];
  let buffer = "";
  stdout.on("data", (chunk: Buffer) => {
    buffer += chunk.toString("utf8");
    for (;;) {
      const at = buffer.indexOf("\n");
      if (at < 0) break;
      const line = buffer.slice(0, at);
      buffer = buffer.slice(at + 1);
      if (!line.trim()) continue;
      const message = JSON.parse(line) as Message;
      received.push(message);
      if (message.method === "roots/list" && options.roots === "answer") {
        stdin.write(
          `${JSON.stringify({
            jsonrpc: "2.0",
            id: message.id,
            result: {
              roots: (options.rootUris ?? []).map((uri) => ({ uri })),
            },
          })}\n`,
        );
      }
    }
  });
  const run = launcher.runLauncher({
    cwd: options.cwd,
    pluginRoot: options.pluginRoot,
    env: { PATH: "", ...options.env },
    stdin,
    stdout,
    stderr: new PassThrough(),
    rootsTimeoutMs: 100,
    childInitTimeoutMs: 5000,
  });
  const request = async (id: number, method: string, params = {}) => {
    stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`);
    for (let i = 0; i < 400; i += 1) {
      const answer = received.find(
        (m) => m.id === id && m.method === undefined,
      );
      if (answer) return answer;
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    throw new Error(`no answer to ${method}`);
  };
  const start = async () => {
    await request(1, "initialize", {
      protocolVersion: "2025-06-18",
      capabilities: options.roots === "none" ? {} : { roots: {} },
    });
    stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
    );
  };
  const call = (id: number, args: Record<string, unknown>) =>
    request(id, "tools/call", { name: "kb_status", arguments: args });
  const close = async () => {
    stdin.end();
    return run;
  };
  return { start, request, call, close, received };
}

const text = (message: Message) =>
  (message.result?.content as { text: string }[])[0]?.text;
const toolNames = (message: Message) =>
  (message.result?.tools as { name: string }[]).map((tool) => tool.name);

describe("a launcher that finds no workspace", () => {
  test("lists Kibi's tools for a client that sends no roots", async () => {
    const session = connect({
      cwd: makeTempDir("kibi-agy-routing-plugin-cwd-"),
      pluginRoot: withFakeMcp("kibi-agy-routing-plugin-"),
      roots: "none",
    });
    await session.start();
    const listed = await session.request(2, "tools/list");
    expect(toolNames(listed)).toStrictEqual(["kb_status"]);
    expect(await session.close()).toBe(0);
  });

  test("runs a call in the workspace its workspaceRoot names", async () => {
    const project = kibiProject();
    const nested = path.join(project, "src");
    fs.mkdirSync(nested);
    const session = connect({
      cwd: makeTempDir("kibi-agy-routing-plugin-cwd-"),
      pluginRoot: withFakeMcp("kibi-agy-routing-plugin-"),
      roots: "none",
    });
    await session.start();
    const answer = await session.call(2, { workspaceRoot: nested });
    expect(text(answer)).toBe(`ran in ${project}`);
    expect(answer.result?.isError).toBe(false);
    expect(await session.close()).toBe(0);
  });

  test("answers a call that names no workspace with a request for workspaceRoot", async () => {
    const session = connect({
      cwd: makeTempDir("kibi-agy-routing-plugin-cwd-"),
      pluginRoot: withFakeMcp("kibi-agy-routing-plugin-"),
      roots: "none",
    });
    await session.start();
    const answer = await session.call(2, {});
    expect(answer.result?.isError).toBe(true);
    expect(text(answer)).toContain("workspaceRoot");
    expect(await session.close()).toBe(0);
  });

  test("lists no tools when the client's roots own no Kibi project", async () => {
    const plain = makeTempDir("kibi-agy-routing-plain-");
    fs.mkdirSync(path.join(plain, ".git"));
    const session = connect({
      cwd: makeTempDir("kibi-agy-routing-plugin-cwd-"),
      pluginRoot: withFakeMcp("kibi-agy-routing-plugin-"),
      roots: "answer",
      rootUris: [pathToFileURL(plain).href],
    });
    await session.start();
    expect(toolNames(await session.request(2, "tools/list"))).toStrictEqual([]);
    const project = kibiProject();
    const answer = await session.call(3, { workspaceRoot: project });
    expect(text(answer)).toBe(`attached ${project}`);
    expect(await session.close()).toBe(0);
  });

  test("lists the tools when the client answers roots/list with no roots", async () => {
    const session = connect({
      cwd: makeTempDir("kibi-agy-routing-plugin-cwd-"),
      pluginRoot: withFakeMcp("kibi-agy-routing-plugin-"),
      roots: "answer",
      rootUris: [],
    });
    await session.start();
    expect(toolNames(await session.request(2, "tools/list"))).toStrictEqual([
      "kb_status",
    ]);
    expect(await session.close()).toBe(0);
  });

  test("lists the tools when the client never answers roots/list", async () => {
    const session = connect({
      cwd: makeTempDir("kibi-agy-routing-plugin-cwd-"),
      pluginRoot: withFakeMcp("kibi-agy-routing-plugin-"),
      roots: "silent",
    });
    await session.start();
    expect(toolNames(await session.request(2, "tools/list"))).toStrictEqual([
      "kb_status",
    ]);
    expect(await session.close()).toBe(0);
  });

  test("says how to install kibi-mcp when none can be started", async () => {
    const session = connect({
      cwd: makeTempDir("kibi-agy-routing-plugin-cwd-"),
      pluginRoot: makeTempDir("kibi-agy-routing-bare-plugin-"),
      roots: "none",
    });
    await session.start();
    expect(toolNames(await session.request(2, "tools/list"))).toStrictEqual([]);
    const answer = await session.call(3, {});
    expect(text(answer)).toContain(launcher.NO_KIBI_MCP_INSTRUCTIONS);
    expect(await session.close()).toBe(0);
  });
});

describe("a launcher that finds a workspace", () => {
  test("attaches to a root that owns a Kibi project", async () => {
    const project = kibiProject();
    const session = connect({
      cwd: makeTempDir("kibi-agy-routing-plugin-cwd-"),
      pluginRoot: makeTempDir("kibi-agy-routing-bare-plugin-"),
      roots: "answer",
      rootUris: [pathToFileURL(project).href],
    });
    await session.start();
    const answer = await session.call(2, { workspaceRoot: project });
    expect(text(answer)).toBe(`attached ${project}`);
    expect(await session.close()).toBe(0);
  });

  test("attaches to the project its working directory is in", async () => {
    const project = kibiProject();
    const session = connect({
      cwd: project,
      pluginRoot: makeTempDir("kibi-agy-routing-bare-plugin-"),
      roots: "none",
    });
    await session.start();
    const answer = await session.call(2, {});
    expect(text(answer)).toBe(`attached ${project}`);
    expect(await session.close()).toBe(0);
  });
});
