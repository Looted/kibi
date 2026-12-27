import { spawn, spawnSync } from "node:child_process";
import {
  closeSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, describe, expect, setDefaultTimeout, test } from "bun:test";

import {
  parseWorkspaceFolderPaths,
  resolveProjectLocalMcp,
  resolveWorkspaceRoot,
} from "../bin/launch-kibi-mcp.mjs";

const launcherPath = path.resolve(
  import.meta.dir,
  "../bin/launch-kibi-mcp.mjs",
);
const fixtureRoots: string[] = [];

// Each launcher run waits up to LAUNCHER_TIMEOUT_MS, so a hung run fails with
// its own output instead of a test timeout.
const LAUNCHER_TIMEOUT_MS = 15_000;
setDefaultTimeout(30_000);

type CursorMcpServer = {
  command?: string;
  args?: string[];
};

function readCursorMcpServer(): CursorMcpServer {
  const manifest = JSON.parse(
    readFileSync(path.resolve(import.meta.dir, "../mcp.json"), "utf8"),
  ) as { mcpServers?: Record<string, CursorMcpServer> };
  const server = manifest.mcpServers?.kibi;
  if (!server) throw new Error("Cursor MCP manifest does not define kibi");
  return server;
}

function expandCursorHostPlaceholders(
  value: string,
  replacements: { pluginRoot: string; workspaceFolder: string },
): string {
  return value
    .replaceAll("${CURSOR_PLUGIN_ROOT}", replacements.pluginRoot)
    .replaceAll("${workspaceFolder}", replacements.workspaceFolder);
}

function createFixture(options: { consumerName?: string } = {}) {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-cursor-launcher-"));
  fixtureRoots.push(root);
  const pluginRoot = path.join(root, "plugin install");
  const consumerRoot = path.join(
    root,
    options.consumerName ?? "consumer project",
  );
  mkdirSync(pluginRoot, { recursive: true });
  mkdirSync(path.join(consumerRoot, ".git"), { recursive: true });
  mkdirSync(path.join(consumerRoot, ".kb"), { recursive: true });

  writeFileSync(
    path.join(consumerRoot, "package.json"),
    JSON.stringify({
      name: "consumer-project",
      private: true,
      type: "module",
      dependencies: { "kibi-mcp": "^0.24.0" },
    }),
  );

  installFakeMcp(consumerRoot, "consumer");
  return { root, pluginRoot, consumerRoot };
}

function installFakeMcp(
  workspaceRoot: string,
  label: string,
  options: {
    exports?: boolean;
    packageRoot?: string;
    packageName?: "@getkibi/mcp" | "kibi-mcp";
  } = {},
) {
  const packageName = options.packageName ?? "kibi-mcp";
  const packageRoot =
    options.packageRoot ??
    path.join(workspaceRoot, "node_modules", packageName);
  const binRoot = path.join(packageRoot, "bin");
  mkdirSync(binRoot, { recursive: true });
  writeFileSync(
    path.join(packageRoot, "package.json"),
    JSON.stringify({
      name: packageName,
      version: "99.0.0",
      type: "module",
      ...(options.exports ? { exports: { ".": "./bin/kibi-mcp.mjs" } } : {}),
      bin: { "kibi-mcp": "bin/kibi-mcp.mjs" },
    }),
  );
  writeFileSync(
    path.join(binRoot, "kibi-mcp.mjs"),
    `import { writeFileSync } from "node:fs";
const args = process.argv.slice(2);
if (args.includes("--signal-test")) {
  if (process.env.KIBI_LAUNCH_TEST_READY) writeFileSync(process.env.KIBI_LAUNCH_TEST_READY, "STARTED");
  process.on("SIGTERM", () => {
    if (process.env.KIBI_LAUNCH_TEST_OUTPUT) writeFileSync(process.env.KIBI_LAUNCH_TEST_OUTPUT, "SIGTERM");
    process.exit(143);
  });
  setInterval(() => {}, 1000);
} else if (args.includes("--exit-7")) {
  process.exit(7);
} else {
  const result = JSON.stringify({ label: ${JSON.stringify(label)}, cwd: process.cwd(), workspace: process.env.KIBI_MCP_ATTACH_ROOT, offer: process.env.KIBI_OFFER_IN_SESSION_START });
  if (process.env.KIBI_LAUNCH_TEST_OUTPUT) writeFileSync(process.env.KIBI_LAUNCH_TEST_OUTPUT, result);
  process.stdout.write(result);
}
`,
  );
}

function cleanEnv(overrides: NodeJS.ProcessEnv = {}) {
  const env = { ...process.env };
  env.WORKSPACE_FOLDER_PATHS = undefined;
  env.KIBI_WORKSPACE = undefined;
  env.CURSOR_WORKSPACE = undefined;
  Object.assign(env, overrides);
  return env;
}

// The launcher's output goes to files, not pipes: on CI runners Bun can miss a
// readiness event on a child's pipe and leave spawnSync blocked after the
// child has exited.
function runLauncher(
  fixture: { pluginRoot: string; consumerRoot: string },
  args: string[],
  env = cleanEnv(),
  cwd = fixture.pluginRoot,
) {
  const outputRoot = mkdtempSync(
    path.join(os.tmpdir(), "kibi-cursor-launcher-out-"),
  );
  fixtureRoots.push(outputRoot);
  const stdoutPath = path.join(outputRoot, "stdout");
  const stderrPath = path.join(outputRoot, "stderr");
  const stdoutFd = openSync(stdoutPath, "w");
  const stderrFd = openSync(stderrPath, "w");
  let status: number | null;
  try {
    status = spawnSync(process.execPath, [launcherPath, ...args], {
      cwd,
      env,
      stdio: ["ignore", stdoutFd, stderrFd],
      timeout: LAUNCHER_TIMEOUT_MS,
    }).status;
  } finally {
    closeSync(stdoutFd);
    closeSync(stderrFd);
  }
  return {
    status,
    stdout: readFileSync(stdoutPath, "utf8"),
    stderr: readFileSync(stderrPath, "utf8"),
  };
}

afterEach(() => {
  for (const root of fixtureRoots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("Cursor consumer workspace MCP launcher", () => {
  test("resolves the consumer package from an explicit path with spaces", () => {
    const fixture = createFixture();
    installFakeMcp(fixture.pluginRoot, "plugin");

    const result = runLauncher(
      fixture,
      [fixture.consumerRoot],
      cleanEnv({ KIBI_WORKSPACE: fixture.pluginRoot }),
    );

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      label: "consumer",
      cwd: fixture.consumerRoot,
      workspace: fixture.consumerRoot,
      // The session-start hook shows the plugin offer, not this server.
      offer: "1",
    });
  });

  test("launches the source-installed manifest from an unrelated host cwd and HOME", () => {
    const fixture = createFixture();
    const hostCwd = path.join(fixture.root, "unrelated host cwd");
    const hostHome = path.join(fixture.root, "unrelated host HOME");
    mkdirSync(hostCwd, { recursive: true });
    mkdirSync(hostHome, { recursive: true });
    mkdirSync(path.join(fixture.pluginRoot, "bin"), { recursive: true });
    cpSync(
      launcherPath,
      path.join(fixture.pluginRoot, "bin", path.basename(launcherPath)),
    );

    const server = readCursorMcpServer();
    const args = (server.args ?? []).map((value) =>
      expandCursorHostPlaceholders(value, {
        pluginRoot: fixture.pluginRoot,
        workspaceFolder: fixture.consumerRoot,
      }),
    );
    const env = cleanEnv({ HOME: hostHome, USERPROFILE: undefined });
    const runManifest = (manifestArgs: string[]) =>
      spawnSync(server.command ?? "node", manifestArgs, {
        cwd: hostCwd,
        env,
        encoding: "utf8",
      });

    const legacyArgs = (server.args ?? []).map((value, index) =>
      expandCursorHostPlaceholders(
        index === 0 ? value.replace("${CURSOR_PLUGIN_ROOT}/", "") : value,
        {
          pluginRoot: fixture.pluginRoot,
          workspaceFolder: fixture.consumerRoot,
        },
      ),
    );
    const legacyResult = runManifest(legacyArgs);
    expect(legacyResult.status).not.toBe(0);

    const result = runManifest(args);
    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout)).toEqual({
      label: "consumer",
      cwd: fixture.consumerRoot,
      workspace: fixture.consumerRoot,
      // The session-start hook shows the plugin offer, not this server.
      offer: "1",
    });
  });

  test("uses environment fallback when Cursor leaves ${workspaceFolder} unresolved", () => {
    const fixture = createFixture();
    const result = runLauncher(
      fixture,
      ["${workspaceFolder}"],
      cleanEnv({ KIBI_WORKSPACE: fixture.consumerRoot }),
    );

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).workspace).toBe(fixture.consumerRoot);
  });

  test("resolves an exports-restricted package through the consumer root", () => {
    const fixture = createFixture();
    rmSync(path.join(fixture.consumerRoot, "node_modules", "kibi-mcp"), {
      recursive: true,
      force: true,
    });
    installFakeMcp(fixture.consumerRoot, "consumer", { exports: true });

    const resolved = resolveProjectLocalMcp(fixture.consumerRoot);
    expect(resolved.binPath).toBe(
      path.join(
        fixture.consumerRoot,
        "node_modules",
        "kibi-mcp",
        "bin",
        "kibi-mcp.mjs",
      ),
    );
  });

  test("resolves a consumer that installs the scoped @getkibi/mcp", () => {
    const fixture = createFixture();
    rmSync(path.join(fixture.consumerRoot, "node_modules", "kibi-mcp"), {
      recursive: true,
      force: true,
    });
    installFakeMcp(fixture.consumerRoot, "consumer", {
      exports: true,
      packageName: "@getkibi/mcp",
    });

    const resolved = resolveProjectLocalMcp(fixture.consumerRoot);
    expect(resolved.binPath).toBe(
      path.join(
        fixture.consumerRoot,
        "node_modules",
        "@getkibi",
        "mcp",
        "bin",
        "kibi-mcp.mjs",
      ),
    );
  });

  test("resolves a pnpm-style symlinked package from the consumer root", () => {
    const fixture = createFixture();
    rmSync(path.join(fixture.consumerRoot, "node_modules"), {
      recursive: true,
      force: true,
    });
    const pnpmPackageRoot = path.join(
      fixture.consumerRoot,
      "node_modules",
      ".pnpm",
      "kibi-mcp@99.0.0",
      "node_modules",
      "kibi-mcp",
    );
    installFakeMcp(fixture.consumerRoot, "pnpm-consumer", {
      packageRoot: pnpmPackageRoot,
    });
    const visibleNodeModules = path.join(
      fixture.consumerRoot,
      "node_modules",
      "kibi-mcp",
    );
    symlinkSync(
      path.relative(path.dirname(visibleNodeModules), pnpmPackageRoot),
      visibleNodeModules,
    );

    const result = runLauncher(fixture, [fixture.consumerRoot]);

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).label).toBe("pnpm-consumer");
  });

  test("rejects multiple usable workspace roots", () => {
    const fixture = createFixture();
    const second = path.join(fixture.root, "second consumer");
    mkdirSync(path.join(second, ".git"), { recursive: true });
    writeFileSync(
      path.join(second, "package.json"),
      JSON.stringify({
        name: "second-consumer",
        dependencies: { "kibi-mcp": "*" },
      }),
    );
    installFakeMcp(second, "second");

    expect(() =>
      resolveWorkspaceRoot(undefined, {
        cwd: fixture.pluginRoot,
        env: cleanEnv({
          WORKSPACE_FOLDER_PATHS: `${fixture.consumerRoot}:${second}`,
        }),
      }),
    ).toThrow("multiple workspaces");
  });

  test("does not use a plugin-local or ambient/global kibi-mcp", () => {
    const fixture = createFixture();
    rmSync(path.join(fixture.consumerRoot, "node_modules"), {
      recursive: true,
      force: true,
    });
    installFakeMcp(fixture.pluginRoot, "plugin");
    const globalBin = path.join(fixture.root, "global bin");
    mkdirSync(globalBin, { recursive: true });
    writeFileSync(path.join(globalBin, "kibi-mcp"), "#!/bin/sh\nexit 0\n");

    const result = runLauncher(
      fixture,
      [fixture.consumerRoot],
      cleanEnv({ PATH: `${globalBin}:${process.env.PATH ?? ""}` }),
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(
      /No project-local @getkibi\/mcp|outside the consumer workspace/,
    );
  });

  test("rejects an ambient NODE_PATH package outside the consumer scope", () => {
    const fixture = createFixture();
    rmSync(path.join(fixture.consumerRoot, "node_modules"), {
      recursive: true,
      force: true,
    });
    const ambientRoot = path.join(fixture.root, "ambient");
    installFakeMcp(ambientRoot, "ambient");

    const result = runLauncher(
      fixture,
      [fixture.consumerRoot],
      cleanEnv({ NODE_PATH: path.join(ambientRoot, "node_modules") }),
    );

    expect(result.status).toBe(1);
    expect(result.stderr).toContain("outside the consumer workspace");
    expect(result.stderr).toContain("ambient NODE_PATH packages");
  });

  test("falls back to cwd only for a demonstrably project-local package", () => {
    const fixture = createFixture();
    const result = runLauncher(fixture, [], cleanEnv(), fixture.consumerRoot);

    expect(result.status).toBe(0);
    expect(JSON.parse(result.stdout).cwd).toBe(fixture.consumerRoot);
  });

  test("returns the child failure code", () => {
    const fixture = createFixture();
    const result = runLauncher(fixture, [fixture.consumerRoot, "--exit-7"]);

    expect(result.status).toBe(7);
  });

  test("forwards SIGTERM to the child and returns its termination code", async () => {
    const fixture = createFixture();
    const marker = path.join(fixture.root, "signal marker");
    const ready = path.join(fixture.root, "signal ready");
    const child = spawn(
      process.execPath,
      [launcherPath, fixture.consumerRoot, "--signal-test"],
      {
        cwd: fixture.pluginRoot,
        env: cleanEnv({
          KIBI_LAUNCH_TEST_OUTPUT: marker,
          KIBI_LAUNCH_TEST_READY: ready,
        }),
        stdio: ["ignore", "ignore", "pipe"],
      },
    );
    const stderr: string[] = [];
    child.stderr?.on("data", (chunk) => stderr.push(String(chunk)));

    const deadline = Date.now() + 5_000;
    while (!existsSync(ready) && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 25));
    }
    expect(existsSync(ready)).toBe(true);
    child.kill("SIGTERM");
    const result = await new Promise<{
      code: number | null;
      signal: NodeJS.Signals | null;
    }>((resolve) =>
      child.once("close", (code, signal) => resolve({ code, signal })),
    );

    expect(result.code).toBe(143);
    expect(result.signal).toBeNull();
    expect(existsSync(marker)).toBe(true);
    expect(stderr.join("")).toBe("");
  });

  test("parses multi-root environment values without treating placeholders as paths", () => {
    expect(parseWorkspaceFolderPaths("${workspaceFolder}")).toEqual([
      "${workspaceFolder}",
    ]);
    expect(parseWorkspaceFolderPaths("/one:/two")).toEqual(["/one", "/two"]);
    expect(parseWorkspaceFolderPaths("/one,/two")).toEqual(["/one", "/two"]);
  });
});
