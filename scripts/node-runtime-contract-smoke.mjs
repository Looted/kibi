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
// This file is the test program: processes, files and their order. What it
// decides (arguments, payloads, output checks) is in node-runtime-contract.mjs,
// which the unit tests cover.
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
import { fileURLToPath } from "node:url";

import {
  assert,
  CONSUMER_SOURCES,
  FOLLOW_UP_UPSERTS,
  MCP_CALLS,
  MCP_INITIALIZE_PARAMS,
  REQUIREMENT_PAYLOAD,
  assertDaemonRunning,
  assertDirectTarballs,
  assertDoctorSwipl,
  assertEnvelopeMentions,
  assertEsmResult,
  assertHostSurfaced,
  assertMcpResult,
  assertMcpTools,
  assertNoViolations,
  assertPureNodeRuntime,
  assertSameDaemon,
  assertUpserted,
  clipOutput,
  collectJsonStrings,
  commandResult,
  consumerEnv,
  consumerPackageJson,
  createRpcRouter,
  esmProbeScript,
  hostHookEnv,
  hostHookSpecs,
  hostStateDirName,
  jsonLine,
  npmInstallCommand,
  packageBinPath,
  parseJson,
  parseSmokeArgs,
  smokeFailure,
  smokeSettings,
  smokeSummary,
  swiplOnPath,
} from "./node-runtime-contract.mjs";
import { packedTarballs } from "./simulate-readme-quickstart.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_REPO_ROOT = path.resolve(HERE, "..");

function show(text) {
  const out = clipOutput(text);
  if (out !== "") console.log(out);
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
  return commandResult(label, result, { allowFailure });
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
  return commandResult(label, result, { allowFailure, reportStderr: true });
}

function packageBin(project, pkgName, binName) {
  const root = path.join(project, "node_modules", pkgName);
  const manifest = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf8"),
  );
  return packageBinPath(root, manifest, pkgName, binName);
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
  const rpc = createRpcRouter({
    write: (text) => child.stdin.write(text),
    stderr: () => stderr,
    timeoutMs,
  });
  createInterface({ input: child.stdout }).on("line", rpc.receive);
  child.on("exit", (code, signal) => rpc.fail(signal ?? code));
  return {
    async initialize() {
      const result = await rpc.request("initialize", MCP_INITIALIZE_PARAMS);
      rpc.notify("notifications/initialized");
      return result;
    },
    listTools: () => rpc.request("tools/list", {}),
    call: (name, argsObj) =>
      rpc.request("tools/call", { name, arguments: argsObj ?? {} }),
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

function verifyHostBundles({ project, rootTemp, env, repoRoot, completed }) {
  const hostSpecs = hostHookSpecs({ project, repoRoot });

  for (const spec of hostSpecs) {
    assert(
      existsSync(spec.bundle),
      `Missing host hook bundle for ${spec.host}: ${spec.bundle}`,
    );
    const hostStateDir = path.join(rootTemp, hostStateDirName(spec.host));
    mkdirSync(hostStateDir, { recursive: true });
    const hostEnv = hostHookEnv(env, spec, hostStateDir);
    const texts = [];
    for (const payload of spec.payloads) {
      const res = runNodeProcess(`host ${spec.host}`, [spec.bundle], {
        cwd: spec.cwd,
        env: hostEnv,
        input: `${JSON.stringify(payload)}\n`,
      });
      texts.push(collectJsonStrings(res.stdout));
    }
    assertHostSurfaced(spec.host, texts);
    completed.push(`host ${spec.host}`);
  }
}

export async function runNodeRuntimeContractSmoke({
  packagesDir,
  expectedMajor,
  repoRoot = DEFAULT_REPO_ROOT,
}) {
  const nodeMajor = assertPureNodeRuntime({ expectedMajor });
  const env = consumerEnv(process.env);

  assert(
    swiplOnPath(env) !== undefined,
    "No swipl found on PATH; provision bundled or system SWI-Prolog before running node-runtime-contract-smoke",
  );

  const tarballs = packedTarballs(packagesDir);
  assertDirectTarballs(tarballs, packagesDir);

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

    Object.assign(env, smokeSettings(root, runtimeDir));

    writeFileSync(
      path.join(project, "package.json"),
      consumerPackageJson(tarballs),
    );
    writeFileSync(path.join(project, ".gitignore"), "node_modules/\n");

    runShell("git init", "git init -q -b main", { cwd: project, env });
    runShell(
      "git initial commit",
      'git -c user.name=matrix -c user.email=matrix@example.invalid add .gitignore package.json && git -c user.name=matrix -c user.email=matrix@example.invalid commit -q -m "initial"',
      { cwd: project, env },
    );

    runShell("npm install packed Kibi tarballs", npmInstallCommand(tarballs), {
      cwd: project,
      env,
    });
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
    completed.push(assertDoctorSwipl(doctor));

    runKibi("kibi init", ["init"]);
    completed.push("cli init");

    const upserted = parseJson(
      runKibi("kibi upsert --input -", ["upsert", "--input", "-"], {
        input: jsonLine(REQUIREMENT_PAYLOAD),
      }).stdout,
      "kibi upsert",
    );
    assertUpserted(upserted);
    completed.push("cli upsert");

    for (const [label, payload] of FOLLOW_UP_UPSERTS) {
      runKibi(label, ["upsert", "--input", "-"], { input: jsonLine(payload) });
    }

    mkdirSync(path.join(project, "src"), { recursive: true });
    for (const [file, content] of Object.entries(CONSUMER_SOURCES)) {
      writeFileSync(path.join(project, file), content);
    }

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
    const daemonPid = assertDaemonRunning(engineStatus1);

    const searched = parseJson(
      runKibi("kibi search --input -", ["search", "--input", "-"], {
        input: `${JSON.stringify({ query: "Totals sum line items", limit: 5 })}\n`,
      }).stdout,
      "kibi search",
    );
    assertEnvelopeMentions("search", searched, "REQ-node-matrix-smoke");

    const queried = parseJson(
      runKibi("kibi query --input -", ["query", "--input", "-"], {
        input: `${JSON.stringify({ id: "SYM-format-total" })}\n`,
      }).stdout,
      "kibi query",
    );
    assertEnvelopeMentions("query", queried, "SYM-format-total");

    const checked = parseJson(
      runKibi("kibi check --format json", ["check", "--format", "json"]).stdout,
      "kibi check",
    );
    assertNoViolations(checked);

    const engineStatus2 = parseJson(
      runKibi("kibi engine status (2)", ["engine", "status"]).stdout,
      "kibi engine status (2)",
    );
    assertSameDaemon(engineStatus2, daemonPid, "across CLI calls");
    completed.push(`persistent kibi-engine daemon (pid ${daemonPid})`);

    console.log("\n$ kibi-mcp stdio contract");
    const mcp = startMcpStdio(
      process.execPath,
      [packageBin(project, "@getkibi/mcp", "kibi-mcp")],
      { cwd: project, env, timeoutMs: 120000 },
    );
    try {
      await mcp.initialize();
      assertMcpTools(await mcp.listTools());
      for (const [name, args, mentions] of MCP_CALLS) {
        assertMcpResult(name, await mcp.call(name, args), mentions);
      }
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
    assertSameDaemon(engineStatus3, daemonPid, "across the MCP session");

    const esmProbe = esmProbeScript(project);
    const esmResult = parseJson(
      runNodeProcess(
        "node ESM import(@getkibi/runtime, @getkibi/opencode)",
        ["--input-type=module", "-e", esmProbe],
        { cwd: project, env },
      ).stdout,
      "node ESM probe",
    );
    assertEsmResult(esmResult);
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
    const summary = smokeSummary(completed);
    console.log(`\n${summary}`);
    if (process.env.GITHUB_STEP_SUMMARY) {
      writeFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`, {
        flag: "a",
      });
    }
    return 0;
  } catch (error) {
    console.error(smokeFailure(error));
    return 1;
  }
}

const isEntrypoint =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isEntrypoint) {
  process.exitCode = await main();
}
