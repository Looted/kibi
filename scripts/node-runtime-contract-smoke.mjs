#!/usr/bin/env node
// Verifies Kibi's published runtime, CLI, persistent kibi-engine daemon,
// kibi-mcp stdio server and host integrations under pure Node.js (Node 22 LTS
// and Node 24 on Linux and Windows, never Bun):
//
//   node scripts/node-runtime-contract-smoke.mjs --tarballs <packages dir> [--expect-node-major <22|24>]
//
// Host coverage differs by host:
//   codex, cursor                     hook runner from the installed tarball,
//                                     fed a hook payload
//   claude, zcode, antigravity, vibe  hook runner committed in this checkout
//                                     (--repo-root), fed a hook payload
//   opencode                          installed tarball imported as ESM; it
//                                     has no hook runner to feed
//
import { spawn, spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath, pathToFileURL } from "node:url";

import { packedTarballs } from "./simulate-readme-quickstart.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(HERE, "..");

const DIRECT_PACKAGES = [
  "@getkibi/core",
  "@getkibi/cli",
  "@getkibi/mcp",
  "@getkibi/runtime",
  "@getkibi/codex",
  "@getkibi/cursor",
  "@getkibi/opencode",
  "@getkibi/plugin-treesitter",
  "@getkibi/lang-python",
];

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

/**
 * @param {{
 *   globals?: { Bun?: unknown },
 *   nodeVersion?: string,
 *   expectedMajor?: number,
 * }} [options]
 */
export function assertPureNodeRuntime({
  globals = globalThis,
  nodeVersion = process.versions.node,
  expectedMajor,
} = {}) {
  assert(
    typeof globals.Bun === "undefined",
    "node-runtime-contract-smoke must execute under Node.js, not Bun",
  );
  const major = Number.parseInt(String(nodeVersion).split(".")[0] ?? "0", 10);
  assert(
    Number.isInteger(major) && major >= 22,
    `Expected Node.js >= 22, got ${nodeVersion}`,
  );
  if (expectedMajor !== undefined) {
    assert(
      major === expectedMajor,
      `Expected Node.js major ${expectedMajor}, got ${nodeVersion}`,
    );
  }
  return major;
}

export function parseSmokeArgs(argv) {
  let packagesDir;
  let expectedMajor;
  let repoRoot = DEFAULT_REPO_ROOT;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--tarballs") {
      packagesDir = argv[++index];
    } else if (arg === "--expect-node-major") {
      const raw = argv[++index];
      const parsed = Number.parseInt(String(raw ?? ""), 10);
      assert(
        Number.isInteger(parsed) && parsed >= 22,
        `Invalid --expect-node-major: ${raw}`,
      );
      expectedMajor = parsed;
    } else if (arg === "--repo-root") {
      repoRoot = argv[++index];
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  assert(
    typeof packagesDir === "string" && packagesDir.length > 0,
    "Usage: node-runtime-contract-smoke.mjs --tarballs <packages dir> [--expect-node-major <22|24>]",
  );
  return {
    packagesDir: path.resolve(packagesDir),
    expectedMajor,
    repoRoot: path.resolve(repoRoot),
  };
}

function show(text) {
  const out = String(text ?? "").trim();
  if (out !== "") {
    console.log(out.length > 4000 ? `${out.slice(0, 4000)}\n...` : out);
  }
}

function runShell(label, command, { cwd, env, allowFailure = false }) {
  console.log(`\n$ ${label}`);
  const result = spawnSync(command, {
    shell: true,
    cwd,
    env,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  show(`${result.stdout ?? ""}${result.stderr ?? ""}`);
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) {
    throw new Error(`\`${label}\` exited ${result.status}`);
  }
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function runNodeProcess(
  label,
  args,
  { cwd, env, input, allowFailure = false },
) {
  console.log(`\n$ ${label}`);
  const result = spawnSync(process.execPath, args, {
    cwd,
    env,
    input,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });
  show(`${result.stdout ?? ""}${result.stderr ?? ""}`);
  if (result.error) throw result.error;
  if (result.status !== 0 && !allowFailure) {
    throw new Error(
      `\`${label}\` exited ${result.status}: ${result.stderr ?? ""}`,
    );
  }
  return {
    status: result.status,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function swiplOnPath(env) {
  const value = env.PATH ?? env.Path ?? "";
  for (const dir of value.split(path.delimiter)) {
    if (dir === "") continue;
    for (const name of ["swipl", "swipl.exe"]) {
      const candidate = path.join(dir, name);
      if (existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

function packageBin(project, pkgName, binName) {
  const root = path.join(project, "node_modules", pkgName);
  const manifest = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const entry =
    typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.[binName];
  assert(entry, `${pkgName} declares no ${binName} bin`);
  return path.join(root, entry);
}

function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${label} did not print JSON: ${error.message}\n${text}`);
  }
}

function startMcpStdio(command, args, { cwd, env, timeoutMs }) {
  const child = spawn(command, args, {
    cwd,
    env,
    stdio: ["pipe", "pipe", "pipe"],
  });
  let stderr = "";
  child.stderr.setEncoding("utf8");
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const pending = new Map();
  let nextId = 1;
  createInterface({ input: child.stdout }).on("line", (line) => {
    if (line.trim() === "") return;
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    const entry = pending.get(message.id);
    if (!entry) return;
    pending.delete(message.id);
    clearTimeout(entry.timer);
    if (message.error) {
      entry.reject(new Error(JSON.stringify(message.error)));
    } else {
      entry.resolve(message.result);
    }
  });
  child.on("exit", (code, signal) => {
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(
        new Error(`kibi-mcp exited (${signal ?? code}):\n${stderr}`),
      );
    }
    pending.clear();
  });
  const request = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`${method} timed out:\n${stderr}`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timer });
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`,
      );
    });
  return {
    async initialize() {
      const result = await request("initialize", {
        protocolVersion: "2025-06-18",
        capabilities: {},
        clientInfo: { name: "kibi-node-runtime-matrix", version: "1.0.0" },
      });
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
      );
      return result;
    },
    listTools: () => request("tools/list", {}),
    call: (name, argsObj) =>
      request("tools/call", { name, arguments: argsObj ?? {} }),
    stderr: () => stderr,
    async close() {
      child.stdin.end();
      await new Promise((resolve) => {
        if (child.exitCode !== null) {
          resolve();
          return;
        }
        const timer = setTimeout(() => {
          child.kill();
          resolve();
        }, 5000);
        child.once("exit", () => {
          clearTimeout(timer);
          resolve();
        });
      });
    },
  };
}

function collectJsonStrings(text) {
  if (text.trim() === "") return "";
  const found = [];
  const visit = (value) => {
    if (typeof value === "string") found.push(value);
    else if (Array.isArray(value)) {
      for (const item of value) visit(item);
    } else if (value !== null && typeof value === "object") {
      for (const item of Object.values(value)) visit(item);
    }
  };
  visit(JSON.parse(text));
  return found.join("\n");
}

function verifyHostBundles({ project, rootTemp, env, repoRoot, completed }) {
  const firmFileAbs = path.join(project, "src", "calc.ts");
  const firmFileRel = "src/calc.ts";

  const hostSpecs = [
    {
      host: "codex (packed)",
      bundle: path.join(
        project,
        "node_modules",
        "@getkibi",
        "codex",
        "bin",
        "hook-runner.mjs",
      ),
      cwd: project,
      dataEnv: "PLUGIN_DATA",
      payloads: [
        {
          hook_event_name: "PreToolUse",
          session_id: "node-matrix-codex",
          cwd: project,
          tool_name: "apply_patch",
          tool_input: {
            command: [
              "*** Begin Patch",
              `*** Update File: ${firmFileRel}`,
              "@@",
              "-  return a + b;",
              "+  return a - b;",
              "*** End Patch",
            ].join("\n"),
          },
        },
      ],
    },
    {
      host: "cursor (packed)",
      bundle: path.join(
        project,
        "node_modules",
        "@getkibi",
        "cursor",
        "bin",
        "hook-runner.mjs",
      ),
      cwd: path.join(project, "node_modules", "@getkibi", "cursor"),
      dataEnv: "PLUGIN_DATA",
      payloads: [
        {
          hook_event_name: "beforeReadFile",
          session_id: "node-matrix-cursor",
          cwd: project,
          file_path: firmFileAbs,
        },
      ],
    },
    {
      host: "claude (bundle)",
      bundle: path.join(
        repoRoot,
        "packages",
        "claude",
        "lib",
        "hook-runner.mjs",
      ),
      cwd: project,
      dataEnv: "CLAUDE_PLUGIN_DATA",
      payloads: [
        {
          hook_event_name: "PreToolUse",
          session_id: "node-matrix-claude",
          cwd: project,
          tool_name: "Read",
          tool_input: { file_path: firmFileAbs },
        },
      ],
    },
    {
      host: "zcode (bundle)",
      bundle: path.join(
        repoRoot,
        "packages",
        "zcode",
        "bin",
        "hook-runner.mjs",
      ),
      cwd: project,
      dataEnv: "ZCODE_PLUGIN_DATA",
      payloads: [
        {
          hook_event_name: "PreToolUse",
          session_id: "node-matrix-zcode",
          cwd: project,
          tool_name: "Read",
          tool_input: { file_path: firmFileAbs },
        },
      ],
    },
    {
      host: "antigravity (bundle)",
      bundle: path.join(
        repoRoot,
        "packages",
        "antigravity",
        "bin",
        "hook-runner.mjs",
      ),
      cwd: project,
      dataEnv: "PLUGIN_DATA",
      payloads: [
        {
          hook_event_name: "PreToolUse",
          session_id: "node-matrix-antigravity",
          cwd: project,
          tool_name: "read_file",
          tool_input: { Path: firmFileAbs },
        },
        {
          hook_event_name: "PreInvocation",
          session_id: "node-matrix-antigravity",
          cwd: project,
          prompt: "Continue.",
        },
      ],
    },
    {
      host: "vibe (bundle)",
      bundle: path.join(
        repoRoot,
        "packages",
        "vibe",
        "bin",
        "hooks",
        "kibi-file-context.mjs",
      ),
      cwd: path.join(repoRoot, "packages", "vibe"),
      dataEnv: "KIBI_VIBE_STATE_DIR",
      payloads: [
        {
          hook_event_name: "post_tool",
          session_id: "node-matrix-vibe",
          cwd: project,
          tool_name: "read_file",
          tool_input: { path: firmFileRel },
          tool_status: "success",
        },
      ],
    },
  ];

  for (const spec of hostSpecs) {
    assert(
      existsSync(spec.bundle),
      `Missing host hook bundle for ${spec.host}: ${spec.bundle}`,
    );
    const hostStateDir = path.join(
      rootTemp,
      `host-state-${spec.host.replaceAll(/[^a-z0-9]+/gi, "-")}`,
    );
    mkdirSync(hostStateDir, { recursive: true });
    const hostEnv = {
      ...env,
      [spec.dataEnv]: hostStateDir,
      KIBI_CONFIRM_FIRM_EDITS: "1",
    };
    const texts = [];
    for (const payload of spec.payloads) {
      const res = runNodeProcess(`host ${spec.host}`, [spec.bundle], {
        cwd: spec.cwd,
        env: hostEnv,
        input: `${JSON.stringify(payload)}\n`,
      });
      texts.push(collectJsonStrings(res.stdout));
    }
    const combined = texts.join("\n");
    assert(
      combined.includes("REQ-node-matrix-smoke"),
      `Host ${spec.host} did not surface REQ-node-matrix-smoke under Node:\n${combined}`,
    );
    completed.push(`host ${spec.host}`);
  }
}

export async function runNodeRuntimeContractSmoke({
  packagesDir,
  expectedMajor,
  repoRoot = DEFAULT_REPO_ROOT,
}) {
  const nodeMajor = assertPureNodeRuntime({ expectedMajor });
  const env = { ...process.env };
  Reflect.deleteProperty(env, "KIBI_SWIPL");
  Reflect.deleteProperty(env, "KIBI_NO_ENGINE");
  Reflect.deleteProperty(env, "NODE_ENV");
  Reflect.deleteProperty(env, "KIBI_BRANCH");
  Reflect.deleteProperty(env, "KIBI_WORKSPACE");
  Reflect.deleteProperty(env, "KIBI_PROJECT_ROOT");
  Reflect.deleteProperty(env, "KIBI_ROOT");

  assert(
    swiplOnPath(env) !== undefined,
    "No swipl found on PATH; provision bundled or system SWI-Prolog before running node-runtime-contract-smoke",
  );

  const tarballs = packedTarballs(packagesDir);
  for (const name of DIRECT_PACKAGES) {
    assert(name in tarballs, `Missing ${name} tarball under ${packagesDir}`);
  }

  const root = realpathSync(
    mkdtempSync(path.join(tmpdir(), "kibi-node-matrix-")),
  );
  const project = path.join(root, "project");
  const runtimeDir = path.join(root, "rt");
  const completed = [`node v${process.versions.node} (major ${nodeMajor})`];

  try {
    mkdirSync(project, { recursive: true });
    mkdirSync(runtimeDir, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") {
      chmodSync(runtimeDir, 0o700);
    }

    env.KIBI_RUNTIME_DIR = runtimeDir;
    env.KIBI_ENGINE_IDLE_TIMEOUT_MS = "120000";
    env.KIBI_TELEMETRY = "0";
    env.KIBI_TELEMETRY_INTERNAL = "1";
    env.npm_config_cache = path.join(root, "npm-cache");
    env.npm_config_update_notifier = "false";
    env.npm_config_fund = "false";
    env.npm_config_audit = "false";

    const overrides = Object.fromEntries(
      Object.entries(tarballs)
        .filter(([name]) => !DIRECT_PACKAGES.includes(name))
        .map(([name, file]) => [name, `file:${file}`]),
    );
    writeFileSync(
      path.join(project, "package.json"),
      `${JSON.stringify(
        {
          name: "kibi-node-runtime-consumer",
          version: "1.0.0",
          private: true,
          type: "module",
          overrides,
        },
        null,
        2,
      )}\n`,
    );
    writeFileSync(path.join(project, ".gitignore"), "node_modules/\n");

    runShell("git init", "git init -q -b main", { cwd: project, env });
    runShell(
      "git initial commit",
      'git -c user.name=matrix -c user.email=matrix@example.invalid add .gitignore package.json && git -c user.name=matrix -c user.email=matrix@example.invalid commit -q -m "initial"',
      { cwd: project, env },
    );

    runShell(
      "npm install packed Kibi tarballs",
      `npm install --save-dev --omit=optional ${DIRECT_PACKAGES.map((name) => JSON.stringify(tarballs[name])).join(" ")}`,
      { cwd: project, env },
    );
    completed.push("npm install packed tarballs");

    const kibiBin = packageBin(project, "@getkibi/cli", "kibi");
    const runKibi = (label, args, extra = {}) =>
      runNodeProcess(label, [kibiBin, ...args], {
        cwd: project,
        env,
        ...extra,
      });

    const doctor = parseJson(
      runKibi("kibi doctor --format json", ["doctor", "--format", "json"], {
        allowFailure: true,
      }).stdout,
      "kibi doctor",
    );
    const swiplCheck = doctor.checks?.find(
      (entry) => entry.name === "SWI-Prolog",
    );
    assert(
      swiplCheck?.passed === true,
      `doctor SWI-Prolog check failed: ${JSON.stringify(swiplCheck)}`,
    );
    completed.push(
      `doctor (${swiplCheck.details?.source ?? "unknown"} ${swiplCheck.details?.version ?? ""})`.trim(),
    );

    runKibi("kibi init", ["init"]);
    completed.push("cli init");

    const upsertPayload = {
      type: "req",
      id: "REQ-node-matrix-smoke",
      properties: {
        title: "Totals sum line items accurately",
        status: "open",
        firmness: "firm",
        required_evidence: "asserted",
        origin: {
          kind: "human",
          ref: "node-runtime-matrix",
        },
      },
      document: {
        body: "Order totals sum integer line items accurately.\n\n## Context\n\nAuthored by the Node 22/24 cross-platform runtime matrix smoke test to verify CLI, persistent engine daemon, MCP, runtime ESM, and host hook bundles.",
      },
    };
    const upserted = parseJson(
      runKibi("kibi upsert --input -", ["upsert", "--input", "-"], {
        input: `${JSON.stringify(upsertPayload)}\n`,
      }).stdout,
      "kibi upsert",
    );
    assert(
      upserted.status === "success",
      `kibi upsert failed: ${JSON.stringify(upserted)}`,
    );
    completed.push("cli upsert");

    const scenPayload = {
      type: "scenario",
      id: "SCEN-node-matrix-smoke",
      properties: {
        title: "Summing positive line items returns the exact total",
        status: "active",
      },
      document: {
        body: "Given integer line items 20 and 22, when calcTotal runs, then 42 is returned and formatted for display.",
      },
    };
    const testPayload = {
      type: "test",
      id: "TEST-node-matrix-smoke",
      properties: {
        title: "Verifies calcTotal and format_total on integer inputs",
        status: "passing",
      },
      relationships: [
        {
          type: "validates",
          from: "TEST-node-matrix-smoke",
          to: "SCEN-node-matrix-smoke",
        },
      ],
      document: {
        body: "Executes calcTotal(20, 22) and format_total(42) in the consumer smoke harness and asserts exact output.",
      },
    };
    runKibi("kibi upsert scenario", ["upsert", "--input", "-"], {
      input: `${JSON.stringify(scenPayload)}\n`,
    });
    runKibi("kibi upsert req->scenario link", ["upsert", "--input", "-"], {
      input: `${JSON.stringify({
        ...upsertPayload,
        relationships: [
          {
            type: "specified_by",
            from: "REQ-node-matrix-smoke",
            to: "SCEN-node-matrix-smoke",
          },
        ],
      })}\n`,
    });
    runKibi("kibi upsert test", ["upsert", "--input", "-"], {
      input: `${JSON.stringify(testPayload)}\n`,
    });

    mkdirSync(path.join(project, "src"), { recursive: true });
    writeFileSync(
      path.join(project, "src", "calc.ts"),
      "export function calcTotal(a: number, b: number): number {\n  return a + b;\n}\n",
    );
    writeFileSync(
      path.join(project, "src", "helper.py"),
      "def format_total(value: int) -> str:\n    return str(value)\n",
    );
    writeFileSync(
      path.join(project, ".kb", "symbols.yaml"),
      [
        "symbols:",
        "  - id: SYM-calc-total",
        "    title: calcTotal",
        "    kind: function",
        "    language: typescript",
        "    sourceFile: src/calc.ts",
        "    qualifiedName: src/calc.ts::calcTotal",
        "    status: active",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-node-matrix-smoke",
        "      - type: covered_by",
        "        target: TEST-node-matrix-smoke",
        "  - id: SYM-format-total",
        "    title: format_total",
        "    kind: function",
        "    language: python",
        "    sourceFile: src/helper.py",
        "    qualifiedName: src/helper.py::format_total",
        "    status: active",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-node-matrix-smoke",
        "      - type: covered_by",
        "        target: TEST-node-matrix-smoke",
        "",
      ].join("\n"),
    );

    runShell("git stage authored KB and sources", "git add .kb src", {
      cwd: project,
      env,
    });
    runKibi("kibi sync --refresh-symbol-coordinates", [
      "sync",
      "--refresh-symbol-coordinates",
    ]);
    completed.push("cli sync + treesitter python/ts symbol coordinates");

    const engineStatus1 = parseJson(
      runKibi("kibi engine status (1)", ["engine", "status"]).stdout,
      "kibi engine status (1)",
    );
    assert(
      engineStatus1.running === true &&
        Number.isInteger(engineStatus1.pid) &&
        engineStatus1.pid > 0,
      `Expected persistent kibi-engine daemon to be running: ${JSON.stringify(engineStatus1)}`,
    );

    const searched = parseJson(
      runKibi("kibi search --input -", ["search", "--input", "-"], {
        input: `${JSON.stringify({ query: "Totals sum line items", limit: 5 })}\n`,
      }).stdout,
      "kibi search",
    );
    assert(
      searched.status === "success" &&
        JSON.stringify(searched.data).includes("REQ-node-matrix-smoke"),
      `kibi search did not return REQ-node-matrix-smoke: ${JSON.stringify(searched)}`,
    );

    const queried = parseJson(
      runKibi("kibi query --input -", ["query", "--input", "-"], {
        input: `${JSON.stringify({ id: "SYM-format-total" })}\n`,
      }).stdout,
      "kibi query",
    );
    assert(
      queried.status === "success" &&
        JSON.stringify(queried.data).includes("SYM-format-total"),
      `kibi query did not return SYM-format-total: ${JSON.stringify(queried)}`,
    );

    const checked = parseJson(
      runKibi("kibi check --format json", ["check", "--format", "json"]).stdout,
      "kibi check",
    );
    const checkBody = checked.structuredContent ?? checked.data ?? checked;
    assert(
      Array.isArray(checkBody.violations) && checkBody.violations.length === 0,
      `Expected zero violations in consumer smoke project: ${JSON.stringify(checkBody)}`,
    );

    const engineStatus2 = parseJson(
      runKibi("kibi engine status (2)", ["engine", "status"]).stdout,
      "kibi engine status (2)",
    );
    assert(
      engineStatus2.running === true && engineStatus2.pid === engineStatus1.pid,
      `Expected persistent kibi-engine daemon PID ${engineStatus1.pid} to persist across CLI calls, got ${JSON.stringify(engineStatus2)}`,
    );
    completed.push(`persistent kibi-engine daemon (pid ${engineStatus1.pid})`);

    console.log("\n$ kibi-mcp stdio contract");
    const mcp = startMcpStdio(
      process.execPath,
      [packageBin(project, "@getkibi/mcp", "kibi-mcp")],
      { cwd: project, env, timeoutMs: 120000 },
    );
    try {
      await mcp.initialize();
      const toolsList = await mcp.listTools();
      const toolNames = new Set(
        (toolsList?.tools ?? []).map((tool) => tool.name),
      );
      for (const expectedTool of [
        "kb_status",
        "kb_search",
        "kb_query",
        "kb_check",
        "kb_upsert",
      ]) {
        assert(
          toolNames.has(expectedTool),
          `kibi-mcp tools/list missing ${expectedTool}`,
        );
      }
      const mcpStatus = await mcp.call("kb_status");
      assert(
        mcpStatus?.isError !== true,
        `mcp kb_status failed: ${JSON.stringify(mcpStatus)}`,
      );
      const mcpSearch = await mcp.call("kb_search", {
        query: "Totals sum line items",
        limit: 5,
      });
      assert(
        mcpSearch?.isError !== true &&
          JSON.stringify(mcpSearch).includes("REQ-node-matrix-smoke"),
        `mcp kb_search failed: ${JSON.stringify(mcpSearch)}`,
      );
      const mcpQuery = await mcp.call("kb_query", {
        id: "REQ-node-matrix-smoke",
      });
      assert(
        mcpQuery?.isError !== true &&
          JSON.stringify(mcpQuery).includes("REQ-node-matrix-smoke"),
        `mcp kb_query failed: ${JSON.stringify(mcpQuery)}`,
      );
      const mcpCheck = await mcp.call("kb_check");
      assert(
        mcpCheck?.isError !== true,
        `mcp kb_check failed: ${JSON.stringify(mcpCheck)}`,
      );
      completed.push(
        "mcp stdio (tools/list, kb_status, kb_search, kb_query, kb_check)",
      );
    } catch (error) {
      show(mcp.stderr());
      throw error;
    } finally {
      await mcp.close();
    }

    const engineStatus3 = parseJson(
      runKibi("kibi engine status (post-mcp)", ["engine", "status"]).stdout,
      "kibi engine status (post-mcp)",
    );
    assert(
      engineStatus3.running === true && engineStatus3.pid === engineStatus1.pid,
      `Expected daemon PID ${engineStatus1.pid} to persist across MCP session, got ${JSON.stringify(engineStatus3)}`,
    );

    const runtimeIndexUrl = pathToFileURL(
      path.join(
        project,
        "node_modules",
        "@getkibi",
        "runtime",
        "dist",
        "index.js",
      ),
    ).href;
    const opencodeDistDir = path.join(
      project,
      "node_modules",
      "@getkibi",
      "opencode",
      "dist",
    );
    const esmProbe = [
      'import assert from "node:assert/strict";',
      'assert.equal(typeof globalThis.Bun, "undefined");',
      `const runtimeMod = await import(${JSON.stringify(runtimeIndexUrl)});`,
      'assert.ok(Object.keys(runtimeMod).length > 0, "@getkibi/runtime exported no symbols");',
      `const opencodeMod = await import(${JSON.stringify(pathToFileURL(path.join(opencodeDistDir, "index.js")).href)});`,
      'assert.ok(opencodeMod.default !== undefined && (typeof opencodeMod.default === "function" || (typeof opencodeMod.default === "object" && opencodeMod.default !== null && typeof opencodeMod.default.server === "function")), "@getkibi/opencode default export must be a valid OpenCode plugin");',
      "for (const [k, v] of Object.entries(opencodeMod)) {",
      '  if (k !== "default") assert.notEqual(typeof v, "function", `Unexpected root function export ${k}`);',
      "}",
      `const cfgMod = await import(${JSON.stringify(pathToFileURL(path.join(opencodeDistDir, "config.js")).href)});`,
      'assert.equal(typeof cfgMod.loadConfig, "function");',
      'process.stdout.write(JSON.stringify({ runtimeExports: Object.keys(runtimeMod).length, opencode: "ok" }) + "\\n");',
    ].join("\n");
    const esmResult = parseJson(
      runNodeProcess(
        "node ESM import(@getkibi/runtime, @getkibi/opencode)",
        ["--input-type=module", "-e", esmProbe],
        { cwd: project, env },
      ).stdout,
      "node ESM probe",
    );
    assert(
      esmResult.runtimeExports > 0 && esmResult.opencode === "ok",
      `Unexpected ESM probe output: ${JSON.stringify(esmResult)}`,
    );
    completed.push("node ESM (@getkibi/runtime + @getkibi/opencode)");

    verifyHostBundles({
      project,
      rootTemp: root,
      env,
      repoRoot,
      completed,
    });

    runKibi("kibi engine stop", ["engine", "stop"]);
    completed.push("engine stop");

    return completed;
  } finally {
    if (existsSync(path.join(project, "node_modules", "@getkibi", "cli"))) {
      try {
        runNodeProcess(
          "kibi engine stop (cleanup)",
          [packageBin(project, "@getkibi/cli", "kibi"), "engine", "stop"],
          { cwd: project, env, allowFailure: true },
        );
      } catch (error) {
        console.warn(`engine stop cleanup failed: ${error.message}`);
      }
    }
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    } catch (error) {
      console.warn(`could not remove ${root}: ${error.message}`);
    }
  }
}

export async function main(argv = process.argv.slice(2)) {
  try {
    const options = parseSmokeArgs(argv);
    const completed = await runNodeRuntimeContractSmoke(options);
    const summary = [
      `Kibi Node.js runtime contract passed on ${process.platform}-${process.arch} (Node ${process.versions.node}):`,
      ...completed.map((step) => `- ${step}`),
    ].join("\n");
    console.log(`\n${summary}`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, {
        flag: "a",
      });
    }
    return 0;
  } catch (error) {
    console.error(
      `node-runtime-contract-smoke: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  process.exitCode = await main();
}
