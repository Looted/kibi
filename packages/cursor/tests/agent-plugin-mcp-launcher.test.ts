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
          const result = { cwd: process.cwd(), attach: process.env.KIBI_MCP_ATTACH_ROOT, host: process.env.KIBI_MCP_HOST ?? null };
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
    ).toBe(plugin);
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
    ).toBe(plugin);
  });

  test("nothing is taken from inside the plugin or without a Kibi manifest", async () => {
    const plugin = directory({ "sub/.kb/manifest.json": "{}" });
    expect(
      await sessionDirectory({ PWD: path.join(plugin, "sub") }, plugin, plugin),
    ).toBe(plugin);
    expect(await sessionDirectory({ PWD: directory() }, plugin, plugin)).toBe(
      plugin,
    );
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
  const load = () => ({
    runLauncher: async (options: unknown) => {
      calls.push(options);
      return 3;
    },
  });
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
        PATH: path.dirname(process.execPath),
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
    });
  });

  test("serves its own answer without a project or a server to start", async () => {
    const result = await initialize({ PWD: directory() });
    expect(result.serverInfo).toMatchObject({
      name: "kibi-agent-plugin-launcher",
    });
  });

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
