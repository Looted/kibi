import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  canonicalizeWorkspacePath,
  toWorkspacePath,
} from "../src/path-policy.js";
import { vibeHookEngineDecision } from "../../vibe/src/guard.js";

const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe("Six CLI-hook host worktree isolation & Vibe HookEngine parity", () => {
  test("canonicalizeWorkspacePath and toWorkspacePath exclude nested .worktrees/<branch> files across all 6 hosts", () => {
    const outer = makeTempDir("kibi-6host-outer-");
    fs.mkdirSync(path.join(outer, ".kb"), { recursive: true });
    fs.writeFileSync(path.join(outer, ".kb", "manifest.json"), "{}");
    fs.mkdirSync(path.join(outer, "src"), { recursive: true });

    const worktree = path.join(outer, ".worktrees", "slice-11");
    fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(worktree, ".git"),
      "gitdir: ../../.git/worktrees/slice-11\n",
    );

    expect(
      toWorkspacePath(outer, path.join(outer, "src", "main.ts")),
    ).toEqual({
      relative: "src/main.ts",
      absolute: path.join(outer, "src", "main.ts"),
    });
    expect(
      toWorkspacePath(outer, path.join(worktree, "src", "isolated.ts")),
    ).toBeUndefined();
    expect(
      canonicalizeWorkspacePath(outer, {
        rawPath: ".worktrees/slice-11/src/isolated.ts",
      }),
    ).toBeUndefined();
  });

  test("vibeHookEngineDecision enforces direct-.kb block, nested worktree isolation, and Stop unchecked-edit gate", () => {
    const workspace = makeTempDir("kibi-vibe-parity-");
    const stateDir = makeTempDir("kibi-vibe-state-");
    fs.mkdirSync(path.join(workspace, ".kb"), { recursive: true });
    fs.writeFileSync(path.join(workspace, ".kb", "manifest.json"), "{}");

    const worktree = path.join(workspace, ".worktrees", "branch-b");
    fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
    fs.writeFileSync(
      path.join(worktree, ".git"),
      "gitdir: ../../.git/worktrees/branch-b\n",
    );

    const env = { KIBI_VIBE_STATE_DIR: stateDir };

    // Direct .kb/ edit is blocked
    const kbDecision = vibeHookEngineDecision(
      workspace,
      "pre_tool",
      {
        session_id: "vibe-1",
        tool_name: "file_system.write_file",
        tool_input: { path: ".kb/requirements/REQ-1.md" },
      },
      env,
    );
    expect(kbDecision.action).toBe("block");

    // Nested worktree edit is ignored and does not block Stop
    vibeHookEngineDecision(
      workspace,
      "post_tool",
      {
        session_id: "vibe-1",
        tool_name: "file_system.edit",
        tool_input: { path: path.join(worktree, "src", "nested.ts") },
      },
      env,
    );
    expect(
      vibeHookEngineDecision(workspace, "stop", { session_id: "vibe-1" }, env)
        .action,
    ).toBe("allow");

    // Outer workspace source edit blocks Stop until kibi check runs
    vibeHookEngineDecision(
      workspace,
      "post_tool",
      {
        session_id: "vibe-1",
        tool_name: "file_system.edit",
        tool_input: { path: "src/app.ts" },
      },
      env,
    );
    expect(
      vibeHookEngineDecision(workspace, "stop", { session_id: "vibe-1" }, env)
        .action,
    ).toBe("block");

    // Running kibi check clears Stop
    vibeHookEngineDecision(
      workspace,
      "post_tool",
      {
        session_id: "vibe-1",
        tool_name: "bash",
        tool_input: {
          command: `printf '%s\\n' '{"changed":true,"sourceFiles":["src/app.ts"]}' | npx --no-install kibi check --input -`,
        },
      },
      env,
    );
    expect(
      vibeHookEngineDecision(workspace, "stop", { session_id: "vibe-1" }, env)
        .action,
    ).toBe("allow");
  });
});
