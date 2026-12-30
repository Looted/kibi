import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAgentPluginHookBundle,
  buildAgentPluginUnlocked,
} from "../scripts/build-agent-plugin";

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);

test("the committed hook bundle matches the source (no drift)", () => {
  const target = mkdtempSync(path.join(tmpdir(), "kibi-agent-bundle-"));
  try {
    buildAgentPluginHookBundle(target);
    const built = readFileSync(path.join(target, "bin/hook-runner.mjs"));
    const committed = readFileSync(
      path.join(packageRoot, "agent-plugin/bin/hook-runner.mjs"),
    );
    expect(built.equals(committed)).toBe(true);
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});

test("the committed MCP launcher matches its sources (no drift)", () => {
  const target = mkdtempSync(path.join(tmpdir(), "kibi-agent-bundle-"));
  try {
    buildAgentPluginUnlocked(path.resolve(packageRoot, "../.."), target);
    for (const name of ["mcp-launcher.mjs", "kibi-mcp-launcher.cjs"]) {
      const built = readFileSync(path.join(target, "bin", name));
      const committed = readFileSync(
        path.join(packageRoot, "agent-plugin/bin", name),
      );
      expect(built.equals(committed)).toBe(true);
    }
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
});

// The Agent Plugin hears of a shell command only after it ran, so a `.kb/` file
// that is gone by then may be one the command itself removed.
test("the bundle warns after a command removed an uncommitted .kb file", () => {
  const root = realpathSync(mkdtempSync(path.join(tmpdir(), "kibi-agent-rm-")));
  try {
    spawnSync("git", ["init", "-q"], { cwd: root });
    mkdirSync(path.join(root, ".kb/requirements"), { recursive: true });
    writeFileSync(path.join(root, ".kb/manifest.json"), "{}");
    const hook = spawnSync(
      "node",
      [path.join(packageRoot, "agent-plugin/bin/hook-runner.mjs")],
      {
        cwd: root,
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          HOME: root,
          PLUGIN_DATA: path.join(root, "data"),
          KIBI_TELEMETRY: "0",
        },
        input: JSON.stringify({
          hook_event_name: "PostToolUse",
          session_id: "s1",
          cwd: root,
          tool_use_id: "t1",
          tool_name: "client-native",
          tool_input: {},
          tool_result: "native",
          tool_profile: {
            name: "shell",
            input: { command: "rm .kb/requirements/REQ-new.md" },
            result: { output: "", exit_code: 0 },
          },
        }),
      },
    );
    expect(hook.stdout).toContain(
      ".kb/requirements/REQ-new.md is Kibi-managed knowledge",
    );
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
