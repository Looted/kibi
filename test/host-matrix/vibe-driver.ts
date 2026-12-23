import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  FIRM_FILE,
  type HostSession,
  SOURCE_FILE,
  createWorkspace,
} from "./drivers";

const repoRoot = path.resolve(import.meta.dir, "../..");
const vibeRoot = path.join(repoRoot, "packages/vibe");
const vibeHooks = path.join(vibeRoot, "bin/hooks");

// Minimal project-local kibi CLI stub so Vibe's hooks can run status/query
// without spawning SWI-Prolog (same pattern as packages/vibe/tests/hooks.test.mjs).
const FAKE_KIBI = `
import { readFileSync } from "node:fs";
const route = process.argv[2];
let input = {};
try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch {}
const data = {
  query: { entities: [{ id: "REQ-checkout-rounding", type: "req", status: "open", title: "governs " + input.sourceFile }] },
  search: { results: [] },
  status: { branch: "main", dirty: false, staleReasonCount: 0 },
}[route];
process.stdout.write(JSON.stringify({ data }) + "\\n");
`;

function tempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function installFakeCli(root: string): void {
  const cli = path.join(root, "node_modules", "kibi-cli");
  fs.mkdirSync(path.join(cli, "bin"), { recursive: true });
  fs.writeFileSync(
    path.join(cli, "package.json"),
    JSON.stringify({ name: "kibi-cli", bin: { kibi: "bin/kibi.mjs" } }),
  );
  fs.writeFileSync(path.join(cli, "bin", "kibi.mjs"), FAKE_KIBI);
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
 * Vibe through its shipped hook scripts under packages/vibe/bin/hooks/.
 * Vibe has no stop hook, so `stop()` returns an empty string.
 */
export async function openVibeSession(): Promise<HostSession> {
  const root = createWorkspace();
  installFakeCli(root);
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
    stop: async () => "",
    close: () => {
      fs.rmSync(stateDir, { recursive: true, force: true });
    },
  };
}
