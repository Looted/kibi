// The decisions of node-runtime-contract-smoke.mjs: arguments, the payloads it
// writes and how it judges what Kibi prints. Nothing here starts a process.
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(HERE, "..");

export const DIRECT_PACKAGES = [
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

export function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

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

/** A command's output as it is logged: trimmed, at most 4000 characters. */
export function clipOutput(text) {
  const out = String(text ?? "").trim();
  return out.length > 4000 ? `${out.slice(0, 4000)}\n...` : out;
}

/** Judge a finished `spawnSync`; a failed command throws unless allowed. */
export function commandResult(
  label,
  result,
  { allowFailure = false, reportStderr = false } = {},
) {
  if (result.error) throw result.error;
  const stderr = result.stderr ?? "";
  if (result.status !== 0 && !allowFailure) {
    throw new Error(
      `\`${label}\` exited ${result.status}${reportStderr ? `: ${stderr}` : ""}`,
    );
  }
  return { status: result.status, stdout: result.stdout ?? "", stderr };
}

/** The caller's environment without what would redirect the packed Kibi. */
export function consumerEnv(base) {
  const env = { ...base };
  for (const name of [
    "KIBI_SWIPL",
    "KIBI_NO_ENGINE",
    "NODE_ENV",
    "KIBI_BRANCH",
    "KIBI_WORKSPACE",
    "KIBI_PROJECT_ROOT",
    "KIBI_ROOT",
  ]) {
    Reflect.deleteProperty(env, name);
  }
  return env;
}

export function swiplOnPath(env, exists = existsSync) {
  const value = env.PATH ?? env.Path ?? "";
  for (const dir of value.split(path.delimiter)) {
    if (dir === "") continue;
    for (const name of ["swipl", "swipl.exe"]) {
      const candidate = path.join(dir, name);
      if (exists(candidate)) return candidate;
    }
  }
  return undefined;
}

export function assertDirectTarballs(tarballs, packagesDir) {
  for (const name of DIRECT_PACKAGES) {
    assert(name in tarballs, `Missing ${name} tarball under ${packagesDir}`);
  }
}

/** The settings of the consumer project: private daemon, cache, no telemetry. */
export function smokeSettings(root, runtimeDir) {
  return {
    KIBI_RUNTIME_DIR: runtimeDir,
    KIBI_ENGINE_IDLE_TIMEOUT_MS: "120000",
    KIBI_TELEMETRY: "0",
    KIBI_TELEMETRY_INTERNAL: "1",
    npm_config_cache: path.join(root, "npm-cache"),
    npm_config_update_notifier: "false",
    npm_config_fund: "false",
    npm_config_audit: "false",
  };
}

/** The consumer manifest: every tarball not installed directly overrides npm. */
export function consumerPackageJson(tarballs) {
  const overrides = Object.fromEntries(
    Object.entries(tarballs)
      .filter(([name]) => !DIRECT_PACKAGES.includes(name))
      .map(([name, file]) => [name, `file:${file}`]),
  );
  return `${JSON.stringify(
    {
      name: "kibi-node-runtime-consumer",
      version: "1.0.0",
      private: true,
      type: "module",
      overrides,
    },
    null,
    2,
  )}\n`;
}

export function npmInstallCommand(tarballs) {
  return `npm install --save-dev --omit=optional ${DIRECT_PACKAGES.map((name) => JSON.stringify(tarballs[name])).join(" ")}`;
}

export function packageBinPath(root, manifest, pkgName, binName) {
  const entry =
    typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.[binName];
  assert(entry, `${pkgName} declares no ${binName} bin`);
  return path.join(root, entry);
}

export function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${label} did not print JSON: ${error.message}\n${text}`);
  }
}

export function jsonLine(value) {
  return `${JSON.stringify(value)}\n`;
}

/** The completed-step line for doctor, which must have found SWI-Prolog. */
export function assertDoctorSwipl(doctor) {
  const check = doctor.checks?.find((entry) => entry.name === "SWI-Prolog");
  assert(
    check?.passed === true,
    `doctor SWI-Prolog check failed: ${JSON.stringify(check)}`,
  );
  return `doctor (${check.details?.source ?? "unknown"} ${check.details?.version ?? ""})`.trim();
}

export const REQUIREMENT_PAYLOAD = {
  type: "req",
  id: "REQ-node-matrix-smoke",
  properties: {
    title: "Totals sum line items accurately",
    status: "open",
    firmness: "firm",
    required_evidence: "asserted",
    origin: { kind: "human", ref: "node-runtime-matrix" },
  },
  document: {
    body: "Order totals sum integer line items accurately.\n\n## Context\n\nAuthored by the Node 22/24 cross-platform runtime matrix smoke test to verify CLI, persistent engine daemon, MCP, runtime ESM, and host hook bundles.",
  },
};

const SCENARIO_PAYLOAD = {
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

const TEST_PAYLOAD = {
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

/** The upserts after the requirement, in order: endpoints before their links. */
export const FOLLOW_UP_UPSERTS = [
  ["kibi upsert scenario", SCENARIO_PAYLOAD],
  [
    "kibi upsert req->scenario link",
    {
      ...REQUIREMENT_PAYLOAD,
      relationships: [
        {
          type: "specified_by",
          from: REQUIREMENT_PAYLOAD.id,
          to: SCENARIO_PAYLOAD.id,
        },
      ],
    },
  ],
  ["kibi upsert test", TEST_PAYLOAD],
];

function symbolEntry(id, title, language, sourceFile) {
  return [
    `  - id: ${id}`,
    `    title: ${title}`,
    "    kind: function",
    `    language: ${language}`,
    `    sourceFile: ${sourceFile}`,
    `    qualifiedName: ${sourceFile}::${title}`,
    "    status: active",
    "    relationships:",
    "      - type: implements",
    `        target: ${REQUIREMENT_PAYLOAD.id}`,
    "      - type: covered_by",
    `        target: ${TEST_PAYLOAD.id}`,
  ];
}

/** Files of the consumer project, relative to its root. */
export const CONSUMER_SOURCES = {
  "src/calc.ts":
    "export function calcTotal(a: number, b: number): number {\n  return a + b;\n}\n",
  "src/helper.py":
    "def format_total(value: int) -> str:\n    return str(value)\n",
  ".kb/symbols.yaml": [
    "symbols:",
    ...symbolEntry("SYM-calc-total", "calcTotal", "typescript", "src/calc.ts"),
    ...symbolEntry(
      "SYM-format-total",
      "format_total",
      "python",
      "src/helper.py",
    ),
    "",
  ].join("\n"),
};

export function assertUpserted(envelope) {
  assert(
    envelope.status === "success",
    `kibi upsert failed: ${JSON.stringify(envelope)}`,
  );
}

/** The daemon's pid, when `kibi engine status` reports one running. */
export function assertDaemonRunning(status) {
  assert(
    status.running === true && Number.isInteger(status.pid) && status.pid > 0,
    `Expected persistent kibi-engine daemon to be running: ${JSON.stringify(status)}`,
  );
  return status.pid;
}

export function assertSameDaemon(status, pid, span) {
  assert(
    status.running === true && status.pid === pid,
    `Expected persistent kibi-engine daemon PID ${pid} to persist ${span}, got ${JSON.stringify(status)}`,
  );
}

export function assertEnvelopeMentions(operation, envelope, id) {
  assert(
    envelope.status === "success" && JSON.stringify(envelope.data).includes(id),
    `kibi ${operation} did not return ${id}: ${JSON.stringify(envelope)}`,
  );
}

export function assertNoViolations(checked) {
  const body = checked.structuredContent ?? checked.data ?? checked;
  assert(
    Array.isArray(body.violations) && body.violations.length === 0,
    `Expected zero violations in consumer smoke project: ${JSON.stringify(body)}`,
  );
}

export const MCP_INITIALIZE_PARAMS = {
  protocolVersion: "2025-06-18",
  capabilities: {},
  clientInfo: { name: "kibi-node-runtime-matrix", version: "1.0.0" },
};

/**
 * JSON-RPC over newline-delimited stdio: matches each reply to its request.
 * A request is rejected on an error reply, on timeout and when the server
 * exits; lines that answer no pending request are ignored.
 */
export function createRpcRouter({ write, stderr, timeoutMs }) {
  const pending = new Map();
  let nextId = 1;
  const settle = (id) => {
    const entry = pending.get(id);
    if (entry) {
      pending.delete(id);
      clearTimeout(entry.timer);
    }
    return entry;
  };
  return {
    request(method, params = {}) {
      return new Promise((resolve, reject) => {
        const id = nextId++;
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`${method} timed out:\n${stderr()}`));
        }, timeoutMs);
        pending.set(id, { resolve, reject, timer });
        write(jsonLine({ jsonrpc: "2.0", id, method, params }));
      });
    },
    notify(method) {
      write(jsonLine({ jsonrpc: "2.0", method }));
    },
    receive(line) {
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        return;
      }
      const entry = settle(message?.id);
      if (!entry) return;
      if (message.error) {
        entry.reject(new Error(JSON.stringify(message.error)));
      } else {
        entry.resolve(message.result);
      }
    },
    fail(reason) {
      for (const id of [...pending.keys()]) {
        settle(id).reject(
          new Error(`kibi-mcp exited (${reason}):\n${stderr()}`),
        );
      }
    },
  };
}

export function assertMcpTools(toolsList) {
  const names = new Set((toolsList?.tools ?? []).map((tool) => tool.name));
  for (const expected of [
    "kb_status",
    "kb_search",
    "kb_query",
    "kb_check",
    "kb_upsert",
  ]) {
    assert(names.has(expected), `kibi-mcp tools/list missing ${expected}`);
  }
}

/** Tool calls made over MCP: name, arguments, text the reply must contain. */
export const MCP_CALLS = [
  ["kb_status", undefined, undefined],
  [
    "kb_search",
    { query: "Totals sum line items", limit: 5 },
    REQUIREMENT_PAYLOAD.id,
  ],
  ["kb_query", { id: REQUIREMENT_PAYLOAD.id }, REQUIREMENT_PAYLOAD.id],
  ["kb_check", undefined, undefined],
];

export function assertMcpResult(name, result, mentions) {
  assert(
    result?.isError !== true &&
      (mentions === undefined || JSON.stringify(result).includes(mentions)),
    `mcp ${name} failed: ${JSON.stringify(result)}`,
  );
}

/** The module run under plain Node to import the packed ESM entrypoints. */
export function esmProbeScript(project) {
  const packed = (...parts) =>
    JSON.stringify(
      pathToFileURL(path.join(project, "node_modules", "@getkibi", ...parts))
        .href,
    );
  return [
    'import assert from "node:assert/strict";',
    'assert.equal(typeof globalThis.Bun, "undefined");',
    `const runtimeMod = await import(${packed("runtime", "dist", "index.js")});`,
    'assert.ok(Object.keys(runtimeMod).length > 0, "@getkibi/runtime exported no symbols");',
    `const opencodeMod = await import(${packed("opencode", "dist", "index.js")});`,
    'assert.ok(opencodeMod.default !== undefined && (typeof opencodeMod.default === "function" || (typeof opencodeMod.default === "object" && opencodeMod.default !== null && typeof opencodeMod.default.server === "function")), "@getkibi/opencode default export must be a valid OpenCode plugin");',
    "for (const [k, v] of Object.entries(opencodeMod)) {",
    '  if (k !== "default") assert.notEqual(typeof v, "function", `Unexpected root function export ${k}`);',
    "}",
    `const cfgMod = await import(${packed("opencode", "dist", "config.js")});`,
    'assert.equal(typeof cfgMod.loadConfig, "function");',
    'process.stdout.write(JSON.stringify({ runtimeExports: Object.keys(runtimeMod).length, opencode: "ok" }) + "\\n");',
  ].join("\n");
}

export function assertEsmResult(result) {
  assert(
    result.runtimeExports > 0 && result.opencode === "ok",
    `Unexpected ESM probe output: ${JSON.stringify(result)}`,
  );
}

/** Every string inside a hook's JSON output, one per line. */
export function collectJsonStrings(text) {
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

/**
 * Each host's hook runner, the payloads it is fed and where it keeps state.
 * `project` is the consumer install, `repoRoot` the checkout whose committed
 * runners stand in for hosts that ship no packed one.
 */
export function hostHookSpecs({ project, repoRoot }) {
  const firmFileAbs = path.join(project, "src", "calc.ts");
  const firmFileRel = "src/calc.ts";
  const packedRunner = (host) =>
    path.join(
      project,
      "node_modules",
      "@getkibi",
      host,
      "bin",
      "hook-runner.mjs",
    );
  const committed = (...parts) => path.join(repoRoot, "packages", ...parts);
  const payload = (host, hookEvent, rest) => ({
    hook_event_name: hookEvent,
    session_id: `node-matrix-${host}`,
    cwd: project,
    ...rest,
  });
  const readsFirmFile = (host, toolName, toolInput) =>
    payload(host, "PreToolUse", {
      tool_name: toolName,
      tool_input: toolInput,
    });

  return [
    {
      host: "codex (packed)",
      bundle: packedRunner("codex"),
      cwd: project,
      dataEnv: "PLUGIN_DATA",
      payloads: [
        readsFirmFile("codex", "apply_patch", {
          command: [
            "*** Begin Patch",
            `*** Update File: ${firmFileRel}`,
            "@@",
            "-  return a + b;",
            "+  return a - b;",
            "*** End Patch",
          ].join("\n"),
        }),
      ],
    },
    {
      host: "cursor (packed)",
      bundle: packedRunner("cursor"),
      cwd: path.join(project, "node_modules", "@getkibi", "cursor"),
      dataEnv: "PLUGIN_DATA",
      payloads: [
        payload("cursor", "beforeReadFile", { file_path: firmFileAbs }),
      ],
    },
    {
      host: "claude (bundle)",
      bundle: committed("claude", "lib", "hook-runner.mjs"),
      cwd: project,
      dataEnv: "CLAUDE_PLUGIN_DATA",
      payloads: [readsFirmFile("claude", "Read", { file_path: firmFileAbs })],
    },
    {
      host: "zcode (bundle)",
      bundle: committed("zcode", "bin", "hook-runner.mjs"),
      cwd: project,
      dataEnv: "ZCODE_PLUGIN_DATA",
      payloads: [readsFirmFile("zcode", "Read", { file_path: firmFileAbs })],
    },
    {
      host: "antigravity (bundle)",
      bundle: committed("antigravity", "bin", "hook-runner.mjs"),
      cwd: project,
      dataEnv: "PLUGIN_DATA",
      payloads: [
        readsFirmFile("antigravity", "read_file", { Path: firmFileAbs }),
        payload("antigravity", "PreInvocation", { prompt: "Continue." }),
      ],
    },
    {
      host: "vibe (bundle)",
      bundle: committed("vibe", "bin", "hooks", "kibi-file-context.mjs"),
      cwd: path.join(repoRoot, "packages", "vibe"),
      dataEnv: "KIBI_VIBE_STATE_DIR",
      payloads: [
        payload("vibe", "post_tool", {
          tool_name: "read_file",
          tool_input: { path: firmFileRel },
          tool_status: "success",
        }),
      ],
    },
  ];
}

export function hostStateDirName(host) {
  return `host-state-${host.replaceAll(/[^a-z0-9]+/gi, "-")}`;
}

export function hostHookEnv(env, spec, stateDir) {
  return { ...env, [spec.dataEnv]: stateDir, KIBI_CONFIRM_FIRM_EDITS: "1" };
}

/** A host passes when its hook output names the governing requirement. */
export function assertHostSurfaced(host, texts) {
  const combined = texts.join("\n");
  assert(
    combined.includes(REQUIREMENT_PAYLOAD.id),
    `Host ${host} did not surface ${REQUIREMENT_PAYLOAD.id} under Node:\n${combined}`,
  );
}

export function smokeSummary(
  completed,
  { platform, arch, versions } = process,
) {
  return [
    `Kibi Node.js runtime contract passed on ${platform}-${arch} (Node ${versions.node}):`,
    ...completed.map((step) => `- ${step}`),
  ].join("\n");
}

export function smokeFailure(error) {
  return `node-runtime-contract-smoke: ${error instanceof Error ? error.message : String(error)}`;
}
