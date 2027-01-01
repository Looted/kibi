import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { type ChildProcess, execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { isolatedMcpSandboxEnv, spawnSync } from "./helpers/isolated-env.js";

const CLI = path.resolve(import.meta.dir, "../../cli/bin/kibi");
const MCP = path.resolve(import.meta.dir, "../bin/kibi-mcp");
const HOOK = path.resolve(import.meta.dir, "../../claude/lib/hook-runner.mjs");
const QUERY = { query: "organization creates more than 200 tags" };

type Row = Record<string, unknown>;

const roots: string[] = [];
let workspace: string;
let temporaryState: string;

function temporary(prefix: string): string {
  const directory = fs.realpathSync(
    fs.mkdtempSync(path.join(os.tmpdir(), prefix)),
  );
  roots.push(directory);
  return directory;
}

/** The environment of one machine session: its temporary directory is shared. */
function environment(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env = isolatedMcpSandboxEnv({
    TMPDIR: temporaryState,
    KIBI_TELEMETRY: "0",
    ...extra,
  });
  for (const key of [
    "KIBI_DIAGNOSTIC_MODE",
    "KIBI_CLI_DIAGNOSTIC_MODE",
    "KIBI_DIAGNOSTIC_DIR",
    "KIBI_DIAGNOSTIC_RUN_KIND",
  ]) {
    if (!(key in extra)) Reflect.deleteProperty(env, key);
  }
  return env;
}

function kibi(args: string[], env: NodeJS.ProcessEnv, input = ""): string {
  const result = spawnSync("node", [CLI, ...args], {
    cwd: workspace,
    env,
    input,
    encoding: "utf8",
    timeout: 120_000,
  });
  expect(result.status).toBe(0);
  return result.stdout;
}

const search = (env: NodeJS.ProcessEnv) =>
  kibi(["search", "--input", "-"], env, JSON.stringify(QUERY));

function rows(file: string): Row[] {
  return fs
    .readFileSync(file, "utf8")
    .trim()
    .split("\n")
    .map((line) => JSON.parse(line) as Row);
}

function runFiles(folder: string): string[] {
  return fs.existsSync(folder)
    ? fs.readdirSync(folder).map((name) => path.join(folder, name))
    : [];
}

function hook(env: NodeJS.ProcessEnv): void {
  const result = spawnSync("node", [HOOK], {
    cwd: workspace,
    env,
    encoding: "utf8",
    input: JSON.stringify({
      hook_event_name: "PostToolUse",
      session_id: "session-1",
      cwd: workspace,
      tool_name: "mcp__kibi__kb_search",
      tool_input: QUERY,
      tool_response: {},
    }),
    timeout: 60_000,
  });
  expect(result.status).toBe(0);
}

function diagnosticEnvironment(folder: string): NodeJS.ProcessEnv {
  return environment({
    KIBI_DIAGNOSTIC_MODE: "1",
    KIBI_DIAGNOSTIC_DIR: folder,
    KIBI_DIAGNOSTIC_RUN_KIND: " test ",
  });
}

/** One kb_search through a real stdio server; the `result` of its response. */
async function mcpSearch(env: NodeJS.ProcessEnv): Promise<unknown> {
  const server: ChildProcess = spawn("node", [MCP], {
    cwd: workspace,
    env,
    stdio: ["pipe", "pipe", "ignore"],
  });
  const answers = new Map<number, unknown>();
  let buffer = "";
  const waiting = new Map<number, () => void>();
  server.stdout?.on("data", (chunk: Buffer) => {
    buffer += chunk.toString();
    const lines = buffer.split("\n");
    buffer = lines.pop() ?? "";
    for (const line of lines.filter(Boolean)) {
      const message = JSON.parse(line) as { id?: number; result?: unknown };
      if (message.id === undefined) continue;
      answers.set(message.id, message.result);
      waiting.get(message.id)?.();
    }
  });
  const send = (message: object) =>
    server.stdin?.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const answer = (id: number) =>
    new Promise<unknown>((resolve) => {
      waiting.set(id, () => resolve(answers.get(id)));
    });
  try {
    const ready = answer(1);
    send({
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: "2025-11-25",
        capabilities: {},
        clientInfo: { name: "test", version: "1.0" },
      },
    });
    await ready;
    send({ method: "notifications/initialized" });
    const found = answer(2);
    send({
      id: 2,
      method: "tools/call",
      params: { name: "kb_search", arguments: QUERY },
    });
    return await found;
  } finally {
    server.stdin?.end();
    server.kill();
  }
}

beforeAll(() => {
  temporaryState = temporary("kibi-diag-session-");
  workspace = temporary("kibi-diag-checkout-");
  const git = (...args: string[]) =>
    execFileSync(
      "git",
      ["-c", "user.name=t", "-c", "user.email=t@example.test", ...args],
      { cwd: workspace, stdio: "ignore" },
    );
  git("init", "-q", "-b", "main");
  kibi(["init", "--no-hooks"], environment());
  fs.writeFileSync(
    path.join(workspace, ".kb", "requirements", "REQ-tag-cap.md"),
    "---\nid: REQ-tag-cap\ntitle: An organization can create at most 200 tags\nstatus: open\n---\nAn organization must not create more than 200 tags.\n",
  );
  git("add", "-A");
  git("commit", "-qm", "kb");
  kibi(["sync"], environment());
}, 240_000);

afterAll(() => {
  spawnSync("node", [CLI, "engine", "stop"], {
    cwd: workspace,
    env: environment(),
    encoding: "utf8",
    timeout: 60_000,
  });
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("diagnostic run log folder (end to end)", () => {
  test("the CLI, the MCP server and a host hook write one run file", async () => {
    const folder = temporary("kibi-diag-shared-");
    const diagnostic = diagnosticEnvironment(folder);
    search(diagnostic);
    await mcpSearch(diagnostic);
    hook(diagnostic);

    const files = runFiles(folder);
    expect(files).toHaveLength(1);
    const written = rows(files[0] as string);
    expect(new Set(written.map((row) => row.interface))).toEqual(
      new Set(["cli_json", "mcp", "hook"]),
    );
    for (const row of written) {
      expect(row.run_id).toBe(path.basename(files[0] as string, ".log"));
      expect(row.run_kind).toBe("test");
    }
    expect(fs.existsSync(path.join(workspace, ".kb", "usage.log"))).toBe(false);

    // The commands that read the log back read this run's file.
    const metrics = kibi(["usage-metrics", "--format", "json"], diagnostic);
    expect(metrics).toContain(String(written[0]?.timestamp));
  }, 240_000);

  test("another run sharing the folder writes its own file", () => {
    const folder = temporary("kibi-diag-shared-");
    const run = () => search(diagnosticEnvironment(folder));
    run();
    const session = temporaryState;
    temporaryState = temporary("kibi-diag-session-");
    run();
    temporaryState = session;
    expect(runFiles(folder)).toHaveLength(2);
  }, 240_000);

  test("reading the log back from a new session starts no run", () => {
    const folder = temporary("kibi-diag-read-");
    const diagnostic = diagnosticEnvironment(folder);
    search(diagnostic);
    const [file] = runFiles(folder);
    const session = temporaryState;
    temporaryState = temporary("kibi-diag-session-");
    const metrics = kibi(
      ["usage-metrics", "--format", "json"],
      diagnosticEnvironment(folder),
    );
    temporaryState = session;
    expect(metrics).toContain(String(rows(file as string)[0]?.timestamp));
    expect(runFiles(folder)).toEqual([file as string]);
  }, 240_000);

  test("without KIBI_DIAGNOSTIC_DIR the log stays at .kb/usage.log", () => {
    const log = path.join(workspace, ".kb", "usage.log");
    search(environment({ KIBI_DIAGNOSTIC_MODE: "1" }));
    const [row] = rows(log);
    expect(row).not.toHaveProperty("run_id");
    expect(row?.run_kind).toBe("normal");
    fs.rmSync(log);
  }, 120_000);

  test("without diagnostic mode KIBI_DIAGNOSTIC_DIR writes nothing", () => {
    const folder = path.join(temporary("kibi-diag-off-"), "logs");
    search(environment({ KIBI_DIAGNOSTIC_DIR: folder }));
    expect(fs.existsSync(folder)).toBe(false);
  }, 120_000);
});

describe("diagnostic kb_search rows (end to end)", () => {
  test("CLI and MCP rows record what the search returned", async () => {
    const folder = temporary("kibi-diag-search-");
    const diagnostic = diagnosticEnvironment(folder);
    search(diagnostic);
    await mcpSearch(diagnostic);

    const written = runFiles(folder).flatMap(rows);
    const [cli, mcp] = ["cli_json", "mcp"].map(
      (surface) =>
        written.find(
          (row) => row.interface === surface && row.tool === "kb_search",
        ) as Row,
    );
    expect(cli?.search_results).toEqual([
      { id: "REQ-tag-cap", type: "req", score: expect.any(Number) },
    ]);
    expect(cli?.search_answer).toMatchObject({
      kind: "governing",
      governing_ids: ["REQ-tag-cap"],
    });
    expect(cli?.search_ranking).toMatchObject([
      { id: "REQ-tag-cap", bm25_rank: 1, fused_rank: 1, final_rank: 1 },
    ]);
    expect(cli?.search_inputs).toMatchObject({
      normalized_query: QUERY.query,
      source_locations: [],
    });
    for (const row of written) expect(row.run_kind).toBe("test");
    expect(cli?.kb_commit).toMatch(/^[0-9a-f]{40}$/);
    expect(cli?.kb_dirty).toBe(false);
    for (const field of [
      "search_inputs",
      "search_results",
      "search_answer",
      "search_ranking",
      "search_versions",
      "kb_commit",
      "kb_dirty",
    ]) {
      expect(mcp?.[field]).toEqual(cli?.[field]);
    }
  }, 240_000);

  test("search answers are the same with diagnostic mode on", async () => {
    const quiet = environment();
    const diagnostic = diagnosticEnvironment(temporary("kibi-diag-same-"));
    expect(search(diagnostic)).toBe(search(quiet));
    expect(await mcpSearch(diagnostic)).toStrictEqual(await mcpSearch(quiet));
  }, 240_000);
});
