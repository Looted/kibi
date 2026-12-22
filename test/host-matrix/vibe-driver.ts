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
const vibeRoot = path.join(repoRoot, "packages", "vibe");
const hooksDir = path.join(vibeRoot, "bin", "hooks");

const FAKE_KIBI_BIN = `import { readFileSync } from "node:fs";
const args = process.argv.slice(2);
const route = args[0];
let input = {};
if (args.includes("--input")) {
  try { input = JSON.parse(readFileSync(0, "utf8") || "{}"); } catch {}
}
const dataByRoute = {
  status: { branch: "main", dirty: false, staleReasonCount: 0 },
  query: {
    entities: input.sourceFile === "${FIRM_FILE}"
      ? [{ id: "REQ-checkout-rounding", type: "req", status: "open", title: "Checkout totals round to cents" }]
      : [],
  },
  search: { results: [] },
};
const data = dataByRoute[route] ?? {};
process.stdout.write(JSON.stringify({ data }) + "\\n");
`;

function installFakeKibiCli(root: string): void {
  const cliDir = path.join(root, "node_modules", "kibi-cli");
  fs.mkdirSync(path.join(cliDir, "bin"), { recursive: true });
  fs.writeFileSync(
    path.join(cliDir, "package.json"),
    JSON.stringify({ name: "kibi-cli", bin: { kibi: "bin/kibi.mjs" } }),
  );
  fs.writeFileSync(path.join(cliDir, "bin", "kibi.mjs"), FAKE_KIBI_BIN);
}

function runVibeHook(
  hookScript: string,
  env: NodeJS.ProcessEnv,
  payload: Record<string, unknown>,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [path.join(hooksDir, hookScript)], {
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
        reject(new Error(`${hookScript} exited ${code}: ${stderr}`));
        return;
      }
      const trimmed = stdout.trim();
      if (trimmed === "") {
        resolve("");
        return;
      }
      let parsed: {
        reason?: unknown;
        hook_specific_output?: { additional_context?: unknown };
      };
      try {
        parsed = JSON.parse(trimmed) as typeof parsed;
      } catch (error) {
        reject(error);
        return;
      }
      const parts: string[] = [];
      if (typeof parsed.reason === "string") parts.push(parsed.reason);
      if (typeof parsed.hook_specific_output?.additional_context === "string") {
        parts.push(parsed.hook_specific_output.additional_context);
      }
      resolve(parts.join("\n"));
    });
    child.stdin.end(`${JSON.stringify(payload)}\n`);
  });
}

export function openVibeSession(options?: {
  root?: string;
  installStubCli?: boolean;
}): HostSession {
  const root = options?.root ?? createWorkspace();
  if (options?.installStubCli ?? true) {
    installFakeKibiCli(root);
  }
  const stateDir = fs.mkdtempSync(
    path.join(os.tmpdir(), "kibi-matrix-vibe-state-"),
  );
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    KIBI_VIBE_STATE_DIR: stateDir,
    KIBI_AUTO_SYNC: "0",
    KIBI_CONFIRM_FIRM_EDITS: "1",
  };
  for (const key of ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"]) {
    Reflect.deleteProperty(env, key);
  }
  const sessionId = `matrix-vibe-${path.basename(root)}`;
  const abs = (relative: string): string => path.join(root, relative);

  return {
    root,
    sessionStart: () =>
      runVibeHook("kibi-session-context.mjs", env, {
        hook_event_name: "session_start",
        session_id: sessionId,
        cwd: root,
      }),
    prompt: (text) =>
      runVibeHook("kibi-prompt-context.mjs", env, {
        hook_event_name: "pre_agent",
        session_id: sessionId,
        cwd: root,
        prompt: text,
      }),
    read: () =>
      runVibeHook("kibi-file-context.mjs", env, {
        hook_event_name: "post_tool",
        session_id: sessionId,
        cwd: root,
        tool_name: "file_system.read_file",
        tool_input: { path: abs(FIRM_FILE) },
        tool_status: "success",
      }),
    editFirm: () =>
      runVibeHook("kibi-firm-edit.mjs", env, {
        hook_event_name: "pre_tool",
        session_id: sessionId,
        cwd: root,
        tool_name: "edit",
        tool_input: {
          file_path: abs(FIRM_FILE),
          old_string: "Math.round",
          new_string: "Math.floor",
        },
      }),
    changeLevel: () =>
      runVibeHook("kibi-file-context.mjs", env, {
        hook_event_name: "post_tool",
        session_id: sessionId,
        cwd: root,
        tool_name: "bash",
        tool_input: { command: "npx kibi init --level remember" },
        tool_status: "success",
      }),
    editSource: async () => {
      const pre = await runVibeHook("kibi-firm-edit.mjs", env, {
        hook_event_name: "pre_tool",
        session_id: sessionId,
        cwd: root,
        tool_name: "write_file",
        tool_input: { path: abs(SOURCE_FILE) },
      });
      const post = await runVibeHook("kibi-file-context.mjs", env, {
        hook_event_name: "post_tool",
        session_id: sessionId,
        cwd: root,
        tool_name: "write_file",
        tool_input: { path: abs(SOURCE_FILE) },
        tool_status: "success",
      });
      return [pre, post].filter(Boolean).join("\n");
    },
    mcp: (operation, payload) =>
      runVibeHook("kibi-file-context.mjs", env, {
        hook_event_name: "post_tool",
        session_id: sessionId,
        cwd: root,
        tool_name: `mcp_kibi.${operation}`,
        tool_input: payload,
        tool_status: "success",
      }),
    shell: (command) =>
      runVibeHook("kibi-file-context.mjs", env, {
        hook_event_name: "post_tool",
        session_id: sessionId,
        cwd: root,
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
