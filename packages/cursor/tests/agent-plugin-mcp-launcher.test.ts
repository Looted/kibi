import { afterEach, describe, expect, test } from "bun:test";
import { spawn } from "node:child_process";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildAgentPluginMcpJson } from "../scripts/build-agent-plugin";
import { runIfEntrypoint } from "../src/agent-plugin-mcp-launcher";

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const roots: string[] = [];

function directory(files: Record<string, string> = {}): string {
  const root = realpathSync(
    mkdtempSync(path.join(tmpdir(), "kibi-portable-mcp-")),
  );
  roots.push(root);
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), content);
  }
  return root;
}

const kibiProject = () => directory({ ".kb/manifest.json": "{}" });

/** A Kibi project whose installed server names what it was started with. */
const projectWithServer = () =>
  directory({
    ".kb/manifest.json": "{}",
    "package.json": "{}",
    "node_modules/@getkibi/mcp/package.json": JSON.stringify({
      name: "@getkibi/mcp",
      main: "server.js",
      bin: { "kibi-mcp": "server.js" },
    }),
    "node_modules/@getkibi/mcp/server.js": `
      if (process.argv.includes("--print-resolution")) process.exit(0);
      let buffer = "";
      process.stdin.on("data", (chunk) => {
        buffer += chunk;
        for (let end; (end = buffer.indexOf("\\n")) >= 0; buffer = buffer.slice(end + 1)) {
          const { id } = JSON.parse(buffer.slice(0, end));
          const result = { cwd: process.cwd(), attach: process.env.KIBI_MCP_ATTACH_ROOT, host: process.env.KIBI_MCP_HOST ?? null, offerAtSessionStart: process.env.KIBI_OFFER_IN_SESSION_START ?? null };
          process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\\n");
        }
      });
      process.stdin.on("end", () => process.exit(0));
    `,
  });

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

/** What a launch asks of the launcher when it looks at no directory. */
const ROOTS = "the client's MCP roots";

/** The directory a launch hands to the launcher, run as the plugin's script. */
async function sessionDirectory(
  env: NodeJS.ProcessEnv,
  cwd: string,
  pluginRoot: string,
): Promise<string> {
  const file = path.join(pluginRoot, "bin", "mcp-launcher.mjs");
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, "");
  let taken = "";
  const processCwd = process.cwd;
  const processEnv = process.env;
  const exitCode = process.exitCode;
  process.cwd = () => cwd;
  process.env = env;
  try {
    await runIfEntrypoint(file, pathToFileURL(file).href, () => ({
      runLauncher: async (options: { cwd: string }) => {
        taken = options.cwd;
        return 0;
      },
      serveDeferred: async () => {
        taken = ROOTS;
        return 0;
      },
    }));
  } finally {
    process.cwd = processCwd;
    process.env = processEnv;
    process.exitCode = exitCode ?? 0;
  }
  return taken;
}

describe("the session directory", () => {
  test("the working directory wins when the client started in the project", async () => {
    const project = kibiProject();
    expect(
      await sessionDirectory({ PWD: kibiProject() }, project, directory()),
    ).toBe(project);
  });

  test("a working directory without Kibi is kept over an inherited variable", async () => {
    for (const key of ["CLAUDE_PROJECT_DIR", "PWD"]) {
      const elsewhere = directory();
      expect(
        await sessionDirectory(
          { [key]: kibiProject() },
          elsewhere,
          directory(),
        ),
      ).toBe(elsewhere);
    }
  });

  test("hosts naming different Kibi workspaces leave the choice to MCP roots", async () => {
    const plugin = directory();
    expect(
      await sessionDirectory(
        {
          CLAUDE_PROJECT_DIR: kibiProject(),
          COPILOT_SESSION_CWD: kibiProject(),
        },
        plugin,
        plugin,
      ),
    ).toBe(ROOTS);
  });

  test("a host naming a project without Kibi is not overruled by another", async () => {
    const plugin = directory();
    for (const env of [
      { CLAUDE_PROJECT_DIR: kibiProject(), COPILOT_SESSION_CWD: directory() },
      { CLAUDE_PROJECT_DIR: directory(), COPILOT_SESSION_CWD: kibiProject() },
    ]) {
      expect(await sessionDirectory(env, plugin, plugin)).toBe(ROOTS);
    }
  });

  test("a variable naming only the plugin's own folder has no say", async () => {
    const plugin = directory();
    const project = kibiProject();
    expect(
      await sessionDirectory(
        { CLAUDE_PROJECT_DIR: plugin, COPILOT_SESSION_CWD: project },
        plugin,
        plugin,
      ),
    ).toBe(project);
  });

  test("a folder inside a project counts as that project", async () => {
    const plugin = directory();
    const project = directory({
      ".kb/manifest.json": "{}",
      "src/a.txt": "",
    });
    const inner = path.join(project, "src");
    expect(
      await sessionDirectory(
        { CLAUDE_PROJECT_DIR: inner, COPILOT_SESSION_CWD: project },
        plugin,
        plugin,
      ),
    ).toBe(inner);
  });

  test("hosts naming the same workspace agree on it", async () => {
    const plugin = directory();
    const project = kibiProject();
    expect(
      await sessionDirectory(
        { CLAUDE_PROJECT_DIR: project, COPILOT_SESSION_CWD: project },
        plugin,
        plugin,
      ),
    ).toBe(project);
  });

  test.each([
    "CLAUDE_PROJECT_DIR",
    "COPILOT_SESSION_CWD",
    "ANTIGRAVITY_WORKSPACE",
    "PLUGIN_WORKSPACE",
    "WORKSPACE_FOLDER_PATHS",
  ])("from the plugin folder, the project %s names is taken", async (key) => {
    const plugin = directory();
    const project = kibiProject();
    expect(await sessionDirectory({ [key]: project }, plugin, plugin)).toBe(
      project,
    );
  });

  test("the first Kibi workspace of a list of folders is taken", async () => {
    const plugin = directory();
    const project = kibiProject();
    const folders = ["relative", directory(), ` ${project} `].join(
      path.delimiter,
    );
    expect(
      await sessionDirectory(
        { WORKSPACE_FOLDER_PATHS: folders },
        plugin,
        plugin,
      ),
    ).toBe(project);
  });

  test("PWD is used only when no host names a directory", async () => {
    const plugin = directory();
    const project = kibiProject();
    expect(await sessionDirectory({ PWD: project }, plugin, plugin)).toBe(
      project,
    );
    // The host opened a project that does not use Kibi: not the shell's.
    expect(
      await sessionDirectory(
        { PWD: project, COPILOT_SESSION_CWD: directory() },
        plugin,
        plugin,
      ),
    ).toBe(ROOTS);
  });

  test("nothing is taken from inside the plugin or without a Kibi manifest", async () => {
    const plugin = directory({ "sub/.kb/manifest.json": "{}" });
    expect(
      await sessionDirectory({ PWD: path.join(plugin, "sub") }, plugin, plugin),
    ).toBe(ROOTS);
    expect(await sessionDirectory({ PWD: directory() }, plugin, plugin)).toBe(
      ROOTS,
    );
    expect(await sessionDirectory({}, plugin, plugin)).toBe(ROOTS);
  });

  test("a blank Kibi workspace variable names none", async () => {
    const plugin = directory();
    const project = kibiProject();
    expect(
      await sessionDirectory(
        { KIBI_WORKSPACE: "  ", PWD: project },
        plugin,
        plugin,
      ),
    ).toBe(project);
  });

  test("an explicit Kibi workspace is left to the launcher", async () => {
    const plugin = directory();
    expect(
      await sessionDirectory(
        { KIBI_WORKSPACE: kibiProject(), PWD: kibiProject() },
        plugin,
        plugin,
      ),
    ).toBe(plugin);
  });
});

test("run as a script, it gives the launcher beside it the session directory", async () => {
  const plugin = directory({ "bin/mcp-launcher.mjs": "" });
  const file = path.join(plugin, "bin", "mcp-launcher.mjs");
  const url = pathToFileURL(file).href;
  const calls: unknown[] = [];
  const serve = async (options: unknown) => {
    calls.push(options);
    return 3;
  };
  const load = () => ({ runLauncher: serve, serveDeferred: serve });
  const before = process.exitCode;
  try {
    // Imported, or started as some other file, it launches nothing.
    await runIfEntrypoint(undefined, url, load);
    await runIfEntrypoint(`${file}.missing`, url, load);
    expect(calls).toEqual([]);
    await runIfEntrypoint(file, url, load);
    expect(process.exitCode).toBe(3);
    expect(calls).toEqual([
      expect.objectContaining({
        pluginRoot: plugin,
        identity: { label: "kibi-agent-plugin", mcpHost: null },
        env: expect.objectContaining({ PLUGIN_ROOT: undefined }),
      }),
    ]);
  } finally {
    process.exitCode = before ?? 0;
  }
});

test("the launcher it loads is the copy beside the script", async () => {
  const plugin = directory({
    "bin/mcp-launcher.mjs": "",
    "bin/kibi-mcp-launcher.cjs": "exports.runLauncher = async () => 5;",
  });
  const file = path.join(plugin, "bin", "mcp-launcher.mjs");
  const before = process.exitCode;
  try {
    await runIfEntrypoint(file, pathToFileURL(file).href);
    expect(process.exitCode).toBe(5);
  } finally {
    process.exitCode = before ?? 0;
  }
});

/**
 * A bare PATH for the launcher: the folder of the node it spawns and the
 * folder of the running bun, which differ when they come from separate
 * installs (Homebrew, ~/.bun, mise, a package-manager wrapper).
 */
const launcherPath = [
  ...new Set([
    path.dirname(Bun.which("node") ?? process.execPath),
    path.dirname(process.execPath),
  ]),
].join(path.delimiter);

const mcpJson = buildAgentPluginMcpJson() as {
  mcpServers: { kibi: { command: string; args: string[] } };
};

/**
 * Start the committed artifact as a client does: the generated mcp.json's
 * command, in the plugin's own folder.
 */
function initialize(
  env: Record<string, string>,
): Promise<Record<string, unknown>> {
  const plugin = directory();
  cpSync(path.join(packageRoot, "agent-plugin"), plugin, { recursive: true });
  const { command, args } = mcpJson.mcpServers.kibi;
  const child = spawn(
    Bun.which(command) ?? command,
    args.map((arg) => arg.replace("${PLUGIN_ROOT}", plugin)),
    {
      cwd: plugin,
      env: {
        PATH: launcherPath,
        PLUGIN_ROOT: plugin,
        ...env,
      },
      stdio: ["pipe", "pipe", "inherit"],
    },
  );
  return new Promise((resolve, reject) => {
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
      if (!out.includes("\n")) return;
      child.stdin.end();
      resolve(JSON.parse(out.split("\n")[0] as string).result);
    });
    child.on("error", reject);
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: {} })}\n`,
    );
  });
}

/**
 * Start a plugin folder's launcher as a client with MCP roots does, and give
 * the first message it sends after the handshake.
 */
function rootsRequest(
  plugin: string,
  env: Record<string, string>,
): Promise<Record<string, unknown>> {
  const child = spawn(
    Bun.which("node") ?? "node",
    [path.join(plugin, "bin", "mcp-launcher.mjs")],
    {
      cwd: plugin,
      env: { PATH: launcherPath, ...env },
      stdio: ["pipe", "pipe", "inherit"],
    },
  );
  const send = (message: Record<string, unknown>) =>
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  return new Promise((resolve, reject) => {
    let out = "";
    child.stdout.on("data", (chunk) => {
      out += chunk;
      const lines = out.split("\n");
      if (lines.length < 3) return;
      child.stdin.end();
      resolve(JSON.parse(lines[1] as string));
    });
    child.on("error", reject);
    send({
      id: 1,
      method: "initialize",
      params: { capabilities: { roots: {} } },
    });
    send({ method: "notifications/initialized" });
  });
}

describe("the built launcher, started in the plugin folder", () => {
  test("is what the committed mcp.json starts", () => {
    expect(
      JSON.parse(
        readFileSync(path.join(packageRoot, "agent-plugin/mcp.json"), "utf8"),
      ),
    ).toEqual(mcpJson);
  });

  test("starts the project's own @getkibi/mcp", async () => {
    const project = projectWithServer();
    expect(await initialize({ PWD: project })).toEqual({
      cwd: project,
      attach: project,
      host: null,
      // A client may run no hooks, so the server carries the plugin offer.
      offerAtSessionStart: null,
    });
  });

  test("serves its own answer without a project or a server to start", async () => {
    const result = await initialize({ PWD: directory() });
    expect(result.serverInfo).toMatchObject({
      name: "kibi-agent-plugin-launcher",
    });
  });

  test.each(["no host names a folder", "a host names a project without Kibi"])(
    "asks for MCP roots inside a Kibi project that holds the plugin when %s",
    async (situation) => {
      const project = projectWithServer();
      const plugin = path.join(project, "node_modules/kibi-agent-plugin");
      cpSync(path.join(packageRoot, "agent-plugin"), plugin, {
        recursive: true,
      });
      const env: Record<string, string> =
        situation === "no host names a folder"
          ? {}
          : { COPILOT_SESSION_CWD: directory() };
      expect(await rootsRequest(plugin, env)).toMatchObject({
        method: "roots/list",
      });
    },
  );

  test("never names npx or a download", () => {
    for (const name of ["mcp-launcher.mjs", "kibi-mcp-launcher.cjs"]) {
      const source = readFileSync(
        path.join(packageRoot, "agent-plugin/bin", name),
        "utf8",
      );
      expect(source).not.toMatch(/["']npx["']|npm (exec|x)\b/);
    }
  });
});
