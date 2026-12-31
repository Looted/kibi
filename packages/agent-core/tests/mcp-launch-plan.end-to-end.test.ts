import { afterEach, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { McpLaunchPlan } from "@getkibi/agent-core/mcp-launcher";

/** Temporary directories of one suite, real Git checkouts and Node hosts. */
function createSandbox() {
  const directories: string[] = [];
  const directory = (prefix = "kibi-e2e-"): string => {
    const made = fs.realpathSync(
      fs.mkdtempSync(path.join(os.tmpdir(), prefix)),
    );
    directories.push(made);
    return made;
  };
  return {
    directory,
    /** A Git checkout that has adopted Kibi, with two committed sources. */
    workspace(): string {
      const root = directory("kibi-e2e-ws-");
      write(root, ".kb/manifest.json", "{}\n");
      write(root, "src/a.ts", "export const a = 1;\n");
      write(root, "src/b.ts", "export const b = 1;\n");
      initRepository(root);
      return root;
    },
    cleanup(): void {
      for (const made of directories.splice(0)) {
        fs.rmSync(made, { recursive: true, force: true });
      }
    },
  };
}

function write(root: string, relative: string, text = ""): string {
  const file = path.join(root, relative);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
  return file;
}

function run(cwd: string, command: string, args: string[]): void {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")}: ${result.stderr}`);
  }
}

function git(cwd: string, ...args: string[]): void {
  run(cwd, "git", [
    "-c",
    "user.name=test",
    "-c",
    "user.email=test@example.invalid",
    "-c",
    "commit.gpgsign=false",
    ...args,
  ]);
}

function initRepository(root: string): void {
  git(root, "init", "--quiet");
  git(root, "add", "-A");
  git(root, "commit", "--quiet", "--allow-empty", "-m", "start");
}

interface NodeResult {
  readonly status: number | null;
  readonly stdout: string;
  readonly stderr: string;
}

/**
 * Run `body` in its own Node process, the way a host runs a hook. `entry` is a
 * public entry point of the package, imported as `api`; `input` arrives as
 * `input`, and what `body` returns is printed as JSON.
 */
function inNode(
  entry: string,
  body: string,
  input: unknown,
  env: NodeJS.ProcessEnv = process.env,
): Promise<NodeResult> {
  const script = `
    const api = await import(${JSON.stringify(import.meta.resolve(entry))});
    const input = ${JSON.stringify(input)};
    const output = await (async () => { ${body} })();
    process.stdout.write(JSON.stringify(output ?? null));
  `;
  const child = spawn("node", ["--input-type=module", "-e", script], { env });
  let stdout = "";
  let stderr = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  return new Promise((resolve, reject) => {
    child.on("error", reject);
    child.on("close", (status) => resolve({ status, stdout, stderr }));
  });
}

/** The value `inNode` printed; a failed process is a failed test. */
async function fromNode<T>(result: Promise<NodeResult>): Promise<T> {
  const { status, stdout, stderr } = await result;
  if (status !== 0) throw new Error(stderr);
  return JSON.parse(stdout) as T;
}

const sandbox = createSandbox();
afterEach(() => sandbox.cleanup());

/** A `kibi-mcp` that reports how it was started instead of serving. */
const SERVER = `#!/usr/bin/env node
console.log(JSON.stringify({
  node: process.execPath,
  script: process.argv[1],
  cwd: process.cwd(),
  attach: process.env.KIBI_MCP_ATTACH_ROOT,
}));
`;

function install(root: string): string {
  write(
    root,
    "node_modules/@getkibi/mcp/package.json",
    JSON.stringify({
      name: "@getkibi/mcp",
      bin: { "kibi-mcp": "./bin/kibi-mcp" },
    }),
  );
  return write(root, "node_modules/@getkibi/mcp/bin/kibi-mcp", SERVER);
}

type Launch = {
  host: string;
  plan: McpLaunchPlan | null;
  server: Record<string, string> | null;
};

/** A Node host: resolve the plan from `cwd`, then start exactly what it says. */
function launch(cwd: string, env: NodeJS.ProcessEnv = {}): Promise<Launch> {
  return fromNode<Launch>(
    inNode(
      "@getkibi/agent-core/mcp-launcher",
      `const { spawnSync } = await import("node:child_process");
       const plan = api.resolveMcpLaunchPlan(input.cwd);
       const run = plan && spawnSync(plan.command, plan.args, {
         cwd: plan.cwd,
         env: { ...process.env, ...plan.extraEnv },
         encoding: "utf8",
       });
       return {
         host: process.execPath,
         plan,
         server: run ? JSON.parse(run.stdout) : null,
       };`,
      { cwd },
      { PATH: process.env.PATH, ...env },
    ),
  );
}

describe("the shared MCP launch plan", () => {
  test("starts the project's own kibi-mcp with the running Node", async () => {
    const root = sandbox.workspace();
    const script = install(root);
    // A Windows shim beside the package is never what gets spawned.
    write(root, "node_modules/.bin/kibi-mcp.cmd", "@echo off\n");
    const { host, plan, server } = await launch(path.join(root, "src"));
    expect(plan?.command).toBe(host);
    expect(plan?.args).toEqual([script]);
    expect(server).toEqual({
      node: host,
      script,
      cwd: root,
      attach: root,
    });
  });

  test("plans nothing in a workspace without .kb/manifest.json", async () => {
    const root = sandbox.workspace();
    install(root);
    fs.rmSync(path.join(root, ".kb/manifest.json"));
    expect((await launch(root)).plan).toBeNull();
    // Not even when the environment names that workspace.
    expect((await launch(root, { KIBI_WORKSPACE: root })).plan).toBeNull();
  });

  test("never falls back to an installation outside the project", async () => {
    const root = sandbox.workspace();
    const elsewhere = sandbox.directory();
    install(elsewhere);
    const bin = path.join(elsewhere, "bin");
    const global = write(elsewhere, "bin/kibi-mcp", SERVER);
    fs.chmodSync(global, 0o755);
    const { plan } = await launch(root, {
      PATH: `${bin}${path.delimiter}${process.env.PATH}`,
      NODE_PATH: path.join(elsewhere, "node_modules"),
    });
    expect(plan).toBeNull();
  });

  test("stops at the Git root, so an ancestor's installation is not the project's", async () => {
    const home = sandbox.directory();
    const script = install(home);
    const root = path.join(home, "project");
    write(root, ".kb/manifest.json", "{}\n");
    // Without Git the workspace root is the boundary.
    expect((await launch(root)).plan).toBeNull();
    initRepository(root);
    expect((await launch(root)).plan).toBeNull();
    // A linked worktree, whose `.git` is a file, is its own root too.
    const worktree = path.join(home, "worktree");
    git(root, "add", "-A");
    git(root, "commit", "--quiet", "--allow-empty", "-m", "manifest");
    git(root, "worktree", "add", "--quiet", "--detach", worktree);
    expect((await launch(worktree)).plan).toBeNull();
    // A package below its repository root uses the installation hoisted there.
    write(home, ".git/HEAD");
    write(home, "app/.kb/manifest.json", "{}\n");
    expect((await launch(path.join(home, "app"))).plan?.args).toEqual([script]);
  });

  test("runs the main checkout's installation from a linked worktree of it", async () => {
    const root = sandbox.workspace();
    const script = install(root);
    const worktree = path.join(sandbox.directory(), "worktree");
    git(root, "worktree", "add", "--quiet", "--detach", worktree, "HEAD");
    // The installation is not committed, so the worktree has none of its own.
    fs.rmSync(path.join(worktree, "node_modules"), {
      recursive: true,
      force: true,
    });
    const { plan, server } = await launch(worktree);
    expect(plan?.args).toEqual([script]);
    expect(server).toMatchObject({ cwd: worktree, attach: worktree });
  });
});
