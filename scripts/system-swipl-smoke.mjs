// Installs the packed tarballs into a fresh project on a host that has no
// bundled SWI-Prolog (native Windows) and runs Kibi on the swipl found on
// PATH, as the install guide documents for those hosts:
//
//   node scripts/system-swipl-smoke.mjs --tarballs <packages dir>
//
// It runs doctor, init, sync, check and query through the CLI, then starts
// the packed kibi-mcp server over stdio and calls kb_status, kb_query and
// kb_check. Commands run through the platform shell so npm, npx and git
// resolve the way they do for a user (npm.cmd on Windows).
//
// On Windows it then runs the packed CLI in a Git repository from a process
// whose PATH has no Git, as a terminal opened before Git was installed would:
// once with the usual install folders, once when only the registry names the
// install, and once when nothing does.
import { spawn, spawnSync } from "node:child_process";
import {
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
import { pathToFileURL } from "node:url";

import { packedTarballs } from "./simulate-readme-quickstart.mjs";

/** The packages a user installs; npm resolves the rest from overrides. */
const DIRECT = ["@getkibi/core", "@getkibi/cli", "@getkibi/mcp"];

const SMOKE_REQUIREMENT = `---
id: REQ-SYSTEM-SMOKE
title: System runtime smoke requirement
status: open
required_evidence: asserted
---

The system runtime compiles this requirement.

## Context

This requirement exists only so the smoke run has one authored entity to sync, check and query through a system SWI-Prolog on a host with no bundled build.
`;

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function show(text) {
  const out = text.trim();
  if (out !== "") {
    console.log(out.length > 4000 ? `${out.slice(0, 4000)}\n...` : out);
  }
}

function run(label, command, { cwd, env, allowFailure = false }) {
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
  return { status: result.status, stdout: result.stdout ?? "" };
}

function swiplOnPath(env) {
  const value = env.PATH ?? env.Path ?? "";
  for (const dir of value.split(path.delimiter)) {
    if (dir === "") continue;
    for (const name of ["swipl", "swipl.exe"]) {
      if (existsSync(path.join(dir, name))) return path.join(dir, name);
    }
  }
  return undefined;
}

/** The file a package's bin entry points at, inside the project. */
function packageBin(project, name, bin) {
  const root = path.join(project, "node_modules", name);
  const manifest = JSON.parse(
    readFileSync(path.join(root, "package.json"), "utf8"),
  );
  const entry =
    typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.[bin];
  assert(entry, `${name} declares no ${bin} bin`);
  return path.join(root, entry);
}

function parseJson(text, label) {
  try {
    return JSON.parse(text);
  } catch (error) {
    throw new Error(`${label} did not print JSON: ${error.message}`);
  }
}

/** A minimal MCP stdio client: newline-delimited JSON-RPC. */
function startMcp(command, args, { cwd, env, timeoutMs }) {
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
        clientInfo: { name: "kibi-system-swipl-smoke", version: "1.0.0" },
      });
      child.stdin.write(
        `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
      );
      return result;
    },
    call: (name, args) =>
      request("tools/call", { name, arguments: args ?? {} }),
    stderr: () => stderr,
    async close() {
      child.stdin.end();
      await new Promise((resolve) => {
        if (child.exitCode !== null) return resolve();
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

/** Sets a variable whatever case Windows spelled its name in. */
function setEnv(env, name, value) {
  for (const key of Object.keys(env)) {
    if (key.toUpperCase() === name.toUpperCase()) delete env[key];
  }
  if (value !== undefined) env[name] = value;
}

function getEnv(env, name) {
  const key = Object.keys(env).find(
    (entry) => entry.toUpperCase() === name.toUpperCase(),
  );
  return key === undefined ? undefined : env[key];
}

/** `env` with every PATH folder that holds a Git removed, and no GIT_*. */
function withoutGit(env) {
  const stripped = { ...env };
  for (const key of Object.keys(stripped)) {
    if (/^GIT_/i.test(key)) delete stripped[key];
  }
  setEnv(stripped, "KIBI_BRANCH", undefined);
  const names = ["git", "git.exe", "git.com", "git.cmd", "git.bat"];
  const kept = (getEnv(env, "PATH") ?? "")
    .split(path.delimiter)
    .filter((entry) => {
      const dir = entry.replaceAll('"', "");
      return (
        dir !== "" && !names.some((name) => existsSync(path.join(dir, name)))
      );
    });
  setEnv(stripped, "PATH", kept.join(path.delimiter));
  return stripped;
}

/** Runs a program without a shell, which may not be on a stripped PATH. */
function capture(file, args, { cwd, env }) {
  const result = spawnSync(file, args, { cwd, env, encoding: "utf8" });
  return {
    status: result.status,
    output: `${result.stdout ?? ""}${result.stderr ?? ""}${result.error?.message ?? ""}`,
    stdout: result.stdout ?? "",
  };
}

/**
 * Windows only: Git is installed but not on the process's PATH, inside a Git
 * repository. Returns the steps it completed.
 */
async function gitOffPath({ root, project, env, kibiBin }) {
  const repo = path.join(root, "git-off-path");
  const empty = path.join(root, "empty");
  const branch = "feature/git-off-path";
  mkdirSync(repo);
  mkdirSync(empty);
  const at = { cwd: repo, env };
  const kibi = (args) =>
    run(`kibi ${args}`, `node ${JSON.stringify(kibiBin)} ${args}`, at);
  run("git init", `git init -q -b ${branch}`, at);
  run(
    "git commit",
    'git -c user.name=smoke -c user.email=smoke@example.invalid commit -q --allow-empty -m "start"',
    at,
  );
  try {
    kibi("init");

    const stripped = withoutGit(env);
    const systemRoot = getEnv(env, "SystemRoot");
    const system32 = path.join(systemRoot, "System32");
    const where = capture(path.join(system32, "where.exe"), ["git"], {
      cwd: repo,
      env: stripped,
    });
    const registry = ["HKLM", "HKCU"]
      .map((hive) => {
        const key = `${hive}\\SOFTWARE\\GitForWindows`;
        const query = capture(
          path.join(system32, "reg.exe"),
          ["query", key, "/v", "InstallPath"],
          { env },
        );
        return `reg query ${key} (exit ${query.status}):\n${query.output.trim()}`;
      })
      .join("\n");
    console.log(`\n$ where git    # stripped PATH, exit ${where.status}`);
    show(where.output);
    show(registry);

    const { gitInstallLocations } = await import(
      pathToFileURL(
        path.join(
          project,
          "node_modules",
          "@getkibi",
          "agent-core",
          "dist",
          "git-executable.js",
        ),
      ).href
    );
    const diagnostics = (caseEnv) => {
      const host = {
        platform: process.platform,
        env: new Proxy(caseEnv, {
          get: (target, name) => getEnv(target, name),
        }),
        run: (file, args) => {
          const result = capture(file, args, { env: caseEnv });
          return result.status === 0 ? result.stdout : null;
        },
      };
      const candidates = [...gitInstallLocations(host)].map(
        (file) => `${existsSync(file) ? "found  " : "missing"} ${file}`,
      );
      return [
        "candidate locations:",
        ...candidates,
        registry,
        "stripped PATH:",
        ...getEnv(caseEnv, "PATH").split(path.delimiter),
      ].join("\n");
    };
    assert(
      where.status === 1,
      `\`where git\` still finds Git under the stripped PATH:\n${where.output}\n${diagnostics(stripped)}`,
    );

    const status = (label, caseEnv) => {
      const result = capture(
        process.execPath,
        [kibiBin, "status", "--format", "json"],
        { cwd: repo, env: caseEnv },
      );
      console.log(`\n$ kibi status    # ${label}, exit ${result.status}`);
      show(result.output);
      return result;
    };
    const expectBranch = (label, caseEnv) => {
      const result = status(label, caseEnv);
      let reported;
      try {
        reported = JSON.parse(result.stdout).branch;
      } catch {
        reported = undefined;
      }
      assert(
        result.status === 0 &&
          !result.output.includes("GIT_NOT_AVAILABLE") &&
          reported === branch,
        `kibi status (${label}) exited ${result.status} with branch ${reported}, expected ${branch}:\n${result.output}\n${diagnostics(caseEnv)}`,
      );
      console.log(`${label}: branch ${reported}`);
    };

    expectBranch("Git off PATH", stripped);

    // The same lookup with the usual install folders pointing nowhere, so only
    // the registry Git for Windows wrote can name the install.
    const registryOnly = { ...stripped };
    for (const name of [
      "ProgramFiles",
      "ProgramW6432",
      "ProgramFiles(x86)",
      "LOCALAPPDATA",
      "USERPROFILE",
    ]) {
      setEnv(registryOnly, name, empty);
    }
    expectBranch("only the registry names Git", registryOnly);

    // Without SystemRoot there is no reg.exe to ask either: the control that
    // shows the runs above did not get Git from somewhere else.
    const nowhere = { ...registryOnly };
    setEnv(nowhere, "SystemRoot", empty);
    const missing = status("no location names Git", nowhere);
    assert(
      missing.status !== 0 && missing.output.includes("GIT_NOT_AVAILABLE"),
      `kibi status found a Git with every location hidden:\n${missing.output}\n${diagnostics(nowhere)}`,
    );
  } finally {
    run("kibi engine stop", `node ${JSON.stringify(kibiBin)} engine stop`, {
      ...at,
      allowFailure: true,
    });
  }
  return [
    "Git off PATH: found in an install folder",
    "Git off PATH: found through the registry",
    "Git off PATH: reported when no location has it",
  ];
}

/** Runs the whole smoke; returns the steps it completed. */
async function smoke({ packagesDir, requireBundled = false }) {
  const env = { ...process.env };
  env.KIBI_SWIPL = undefined;
  if (requireBundled) {
    assert(
      swiplOnPath(env) === undefined,
      "a system swipl is on PATH; the bundled runtime must be used instead",
    );
  } else {
    assert(
      swiplOnPath(env) !== undefined,
      "no swipl on PATH; install SWI-Prolog first",
    );
  }
  const tarballs = packedTarballs(packagesDir);
  for (const name of DIRECT) {
    assert(name in tarballs, `no ${name} tarball under ${packagesDir}`);
  }
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "kibi-system-")));
  const project = path.join(root, "project");
  const completed = [];
  try {
    mkdirSync(project, { recursive: true });
    env.npm_config_cache = path.join(root, "npm-cache");
    env.npm_config_update_notifier = "false";
    env.npm_config_fund = "false";
    env.npm_config_audit = "false";
    env.KIBI_TELEMETRY = "0";
    const at = { cwd: project, env };

    const overrides = Object.fromEntries(
      Object.entries(tarballs)
        .filter(([name]) => !DIRECT.includes(name))
        .map(([name, file]) => [name, `file:${file}`]),
    );
    writeFileSync(
      path.join(project, "package.json"),
      `${JSON.stringify({ name: "system-smoke", version: "1.0.0", private: true, overrides }, null, 2)}\n`,
    );
    writeFileSync(path.join(project, ".gitignore"), "node_modules/\n");
    run("git init", "git init -q -b main", at);
    run(
      "git commit",
      'git -c user.name=smoke -c user.email=smoke@example.invalid add -A && git -c user.name=smoke -c user.email=smoke@example.invalid commit -q -m "existing project"',
      at,
    );
    // The platform packages are kibi-swipl's only optional dependencies. A
    // system-SWI-Prolog run leaves them out, as an install that cannot use
    // the bundled runtime would; otherwise the published bundle wins.
    const omitBundled = requireBundled ? "" : " --omit=optional";
    run(
      `npm install --save-dev${omitBundled} @getkibi/core @getkibi/cli @getkibi/mcp    # tarballs`,
      `npm install --save-dev${omitBundled} ${DIRECT.map((name) => JSON.stringify(tarballs[name])).join(" ")}`,
      at,
    );
    completed.push("install");

    const kibiBin = packageBin(project, "@getkibi/cli", "kibi");
    const kibi = (args, extra = {}) =>
      run(`kibi ${args}`, `node ${JSON.stringify(kibiBin)} ${args}`, {
        ...at,
        ...extra,
      });

    const doctor = parseJson(
      kibi("doctor --format json", { allowFailure: true }).stdout,
      "kibi doctor",
    );
    const check = doctor.checks.find((entry) => entry.name === "SWI-Prolog");
    assert(
      check?.passed === true,
      `doctor SWI-Prolog check: ${check?.message}`,
    );
    if (process.platform === "win32") {
      const expected = requireBundled ? "bundled" : "path";
      assert(
        check.details?.source === expected,
        `doctor reported ${check.details?.source}, expected ${expected}`,
      );
    }
    completed.push(
      `doctor: ${check.details?.source} ${check.details?.version}`,
    );

    kibi("init");
    completed.push("init");
    mkdirSync(path.join(project, ".kb", "requirements"), { recursive: true });
    writeFileSync(
      path.join(project, ".kb", "requirements", "REQ-SYSTEM-SMOKE.md"),
      SMOKE_REQUIREMENT,
    );
    run("git add", "git add -A", at);
    kibi("sync");
    completed.push("sync");
    kibi("check");
    completed.push("check");
    const query = kibi("query req");
    assert(
      query.stdout.includes("REQ-SYSTEM-SMOKE"),
      "kibi query req did not return the synced requirement",
    );
    completed.push("query");

    console.log("\n$ kibi-mcp: initialize, kb_status, kb_query, kb_check");
    const mcp = startMcp(
      process.execPath,
      [packageBin(project, "@getkibi/mcp", "kibi-mcp")],
      { cwd: project, env, timeoutMs: 120000 },
    );
    try {
      await mcp.initialize();
      const status = await mcp.call("kb_status");
      assert(
        status?.isError !== true,
        `kb_status failed: ${JSON.stringify(status)}`,
      );
      completed.push("mcp kb_status");
      const queried = await mcp.call("kb_query", { type: "req" });
      assert(
        queried?.isError !== true &&
          JSON.stringify(queried).includes("REQ-SYSTEM-SMOKE"),
        `kb_query failed: ${JSON.stringify(queried)}`,
      );
      completed.push("mcp kb_query");
      const checked = await mcp.call("kb_check");
      assert(
        checked?.isError !== true,
        `kb_check failed: ${JSON.stringify(checked)}`,
      );
      completed.push("mcp kb_check");
    } catch (error) {
      show(mcp.stderr());
      throw error;
    } finally {
      await mcp.close();
    }
    if (process.platform === "win32") {
      completed.push(...(await gitOffPath({ root, project, env, kibiBin })));
    }
    return completed;
  } finally {
    // The engine daemon holds the store open; Windows refuses to delete it
    // while it runs. Cleanup must not replace the smoke's own error.
    if (existsSync(path.join(project, "node_modules", "@getkibi", "cli"))) {
      try {
        run(
          "kibi engine stop",
          `node ${JSON.stringify(packageBin(project, "@getkibi/cli", "kibi"))} engine stop`,
          { cwd: project, env, allowFailure: true },
        );
      } catch (error) {
        console.warn(`engine stop failed: ${error.message}`);
      }
    }
    try {
      rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    } catch (error) {
      console.warn(`could not remove ${root}: ${error.message}`);
    }
  }
}

function parseArgs(argv) {
  let packagesDir;
  let requireBundled = false;
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--tarballs") packagesDir = argv[++index];
    else if (argv[index] === "--require-bundled") requireBundled = true;
    else throw new Error(`unknown argument: ${argv[index]}`);
  }
  if (!packagesDir) {
    throw new Error("usage: system-swipl-smoke.mjs --tarballs <packages dir>");
  }
  return { packagesDir, requireBundled };
}

/** Command-line entry: resolves to the process exit code. */
async function main(argv) {
  try {
    const { packagesDir, requireBundled } = parseArgs(argv);
    const completed = await smoke({
      packagesDir: path.resolve(packagesDir),
      requireBundled,
    });
    const summary = [
      `Kibi ran on the ${requireBundled ? "bundled" : "system"} SWI-Prolog on ${process.platform}-${process.arch} (packed tarballs):`,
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
      `system-swipl-smoke: ${error instanceof Error ? error.message : String(error)}`,
    );
    return 1;
  }
}

if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
