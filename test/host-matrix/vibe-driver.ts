import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { HostSession } from "./drivers";
import { FIRM_FILE, SOURCE_FILE, createWorkspace } from "./workspace";

const repoRoot = path.resolve(import.meta.dir, "../..");
const vibeRoot = path.join(repoRoot, "packages/vibe");
const vibeHooks = path.join(vibeRoot, "bin/hooks");

const cliPackage = path.join(repoRoot, "packages/cli");
const cliBin = path.join(cliPackage, "bin/kibi");

function tempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function run(command: string, args: string[], cwd: string): void {
  const result = spawnSync(command, args, { cwd, encoding: "utf8" });
  if (result.status !== 0) {
    throw new Error(
      `${command} ${args.join(" ")} exited ${result.status}: ${result.stderr}`,
    );
  }
}

/**
 * Give the workspace what Vibe's hooks need to reach Kibi: the built CLI as a
 * project-local install and, when the workspace adopted Kibi, a Git repository
 * whose tracked `.kb` sources `kibi sync` has compiled. A KB from a newer
 * schema is left alone: the hooks refuse it before they call the CLI.
 */
function installCli(root: string): void {
  const scope = path.join(root, "node_modules", "@getkibi");
  fs.mkdirSync(scope, { recursive: true });
  fs.symlinkSync(cliPackage, path.join(scope, "cli"), "dir");

  const manifest = path.join(root, ".kb/manifest.json");
  if (!fs.existsSync(manifest)) return;
  const { schemaVersion } = JSON.parse(fs.readFileSync(manifest, "utf8"));
  if (schemaVersion !== undefined) return;
  // The fixture's `.git` is an empty marker; the CLI needs a repository.
  fs.rmdirSync(path.join(root, ".git"));
  run("git", ["init", "-q", "-b", "main"], root);
  run("git", ["add", ".kb", "src"], root);
  run("node", [cliBin, "sync"], root);
}

function runVibeHook(
  script: string,
  payload: Record<string, unknown>,
  env: NodeJS.ProcessEnv,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn("node", [path.join(vibeHooks, script)], {
      cwd: vibeRoot,
      env,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code !== 0) {
        reject(new Error(`${script} exited ${code}: ${stderr}`));
        return;
      }
      const trimmed = stdout.trim();
      if (!trimmed) {
        resolve("");
        return;
      }
      const parsed = JSON.parse(trimmed) as {
        hook_specific_output?: { additional_context?: string };
        reason?: string;
        decision?: string;
      };
      const parts: string[] = [];
      if (typeof parsed.decision === "string") parts.push(parsed.decision);
      if (typeof parsed.reason === "string") parts.push(parsed.reason);
      if (typeof parsed.hook_specific_output?.additional_context === "string") {
        parts.push(parsed.hook_specific_output.additional_context);
      }
      resolve(parts.join("\n"));
    });
    child.stdin.end(`${JSON.stringify(payload)}\n`);
  });
}

/**
 * Vibe through its shipped hook scripts under packages/vibe/bin/hooks/, which
 * run the built Kibi CLI against the workspace's own knowledge base.
 * Vibe has no stop hook, so `stop()` returns an empty string.
 */
export async function openVibeSession(options?: {
  root?: string;
}): Promise<
  HostSession & {
    /** The post-tool hook after an edit of the firm source file. */
    editedFirm(): Promise<string>;
  }
> {
  const root = options?.root ?? createWorkspace();
  installCli(root);
  const stateDir = tempDir("kibi-matrix-vibe-state-");
  const sessionId = `matrix-vibe-${path.basename(root)}`;
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    KIBI_VIBE_STATE_DIR: stateDir,
    KIBI_AUTO_SYNC: "0",
    KIBI_CONFIRM_FIRM_EDITS: "1",
  };
  for (const key of ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"]) {
    Reflect.deleteProperty(env, key);
  }
  const send = (script: string, payload: Record<string, unknown>) =>
    runVibeHook(script, { session_id: sessionId, cwd: root, ...payload }, env);

  return {
    root,
    sessionStart: () =>
      send("kibi-session-context.mjs", {
        hook_event_name: "session_start",
        source: "startup",
      }),
    prompt: (text) =>
      send("kibi-prompt-context.mjs", {
        hook_event_name: "pre_agent",
        prompt: text,
      }),
    read: () =>
      send("kibi-file-context.mjs", {
        hook_event_name: "post_tool",
        tool_name: "file_system.read_file",
        tool_input: { path: FIRM_FILE },
        tool_status: "success",
      }),
    editFirm: () =>
      send("kibi-firm-edit.mjs", {
        hook_event_name: "pre_tool",
        tool_name: "file_system.edit",
        tool_input: {
          file_path: FIRM_FILE,
          old_string: "Math.round",
          new_string: "Math.floor",
        },
      }),
    changeLevel: () =>
      send("kibi-file-context.mjs", {
        hook_event_name: "post_tool",
        tool_name: "bash",
        tool_input: { command: "npx kibi init --level remember" },
        tool_status: "success",
      }),
    editSource: () =>
      send("kibi-file-context.mjs", {
        hook_event_name: "post_tool",
        tool_name: "file_system.write_file",
        tool_input: { path: SOURCE_FILE },
        tool_status: "success",
      }),
    mcp: (operation, payload) =>
      send("kibi-file-context.mjs", {
        hook_event_name: "post_tool",
        tool_name: `mcp_kibi.${operation}`,
        tool_input: payload,
        tool_status: "success",
      }),
    shell: (command) =>
      send("kibi-file-context.mjs", {
        hook_event_name: "post_tool",
        tool_name: "bash",
        tool_input: { command },
        tool_status: "success",
      }),
    editedFirm: () =>
      send("kibi-file-context.mjs", {
        hook_event_name: "post_tool",
        tool_name: "file_system.edit",
        tool_input: { file_path: FIRM_FILE },
        tool_status: "success",
      }),
    stop: async () => "",
    close: () => {
      // Stops the engine the hooks' CLI calls started; a no-op without one.
      spawnSync("node", [cliBin, "engine", "stop"], { cwd: root });
      fs.rmSync(stateDir, { recursive: true, force: true });
    },
  };
}
