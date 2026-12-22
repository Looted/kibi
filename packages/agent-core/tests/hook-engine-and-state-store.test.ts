import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  createHookEngine,
  extractApplyPatchPaths,
  extractShellKibiCheckPaths,
  isDeadImplementsCommentOnlyDiff,
  isDirectRootKbPath,
  resolveReadLineWindow,
} from "../src/hook-engine.js";
import { resolveMcpLaunchPlan } from "../src/mcp-launcher.js";
import {
  createSessionStateStore,
  ensureSecureStateDirectory,
} from "../src/session-state-store.js";
import { isOwnedByWorkspace } from "../src/workspace-optin.js";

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

describe("isOwnedByWorkspace nested worktree/repo boundary", () => {
  test("excludes edits inside nested .worktrees/<branch> checkouts", () => {
    const outer = makeTempDir("kibi-outer-");
    fs.mkdirSync(path.join(outer, ".kb"), { recursive: true });
    fs.writeFileSync(path.join(outer, ".kb", "manifest.json"), "{}");
    fs.mkdirSync(path.join(outer, "src"), { recursive: true });

    const worktree = path.join(outer, ".worktrees", "feature-a");
    fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
    fs.writeFileSync(path.join(worktree, ".git"), "gitdir: ../../.git/worktrees/feature-a\n");

    expect(isOwnedByWorkspace(outer, path.join(outer, "src", "app.ts"))).toBe(true);
    expect(isOwnedByWorkspace(outer, path.join(worktree, "src", "app.ts"))).toBe(false);
    expect(isOwnedByWorkspace(outer, "/tmp/unrelated/file.ts")).toBe(false);
  });
});

describe("SessionStateStore security, atomicity, and re-edit invalidation", () => {
  test("creates 0o700 directories, refuses symlinks, and clears re-edited files from impactCheckedPaths", () => {
    const baseDir = makeTempDir("kibi-state-base-");
    const workspace = makeTempDir("kibi-ws-");
    const store = createSessionStateStore({
      baseDir,
      workspaceRoot: workspace,
      sessionId: "sess-1",
    });

    store.recordRead("src/a.ts");
    store.recordEdit("src/a.ts");
    expect(store.getUncheckedEdits()).toEqual(["src/a.ts"]);

    store.recordImpactCheck(["src/a.ts"]);
    expect(store.getUncheckedEdits()).toEqual([]);

    // Re-editing src/a.ts clears it from impactCheckedPaths
    store.recordEdit("src/a.ts");
    expect(store.getUncheckedEdits()).toEqual(["src/a.ts"]);

    if (process.platform !== "win32") {
      const mode = fs.lstatSync(store.sessionsDir).mode & 0o777;
      expect(mode).toBe(0o700);
    }

    // Symlink target is refused by ensureSecureStateDirectory
    const realTarget = makeTempDir("kibi-real-target-");
    const symlinkPath = path.join(baseDir, "symlinked-dir");
    fs.symlinkSync(realTarget, symlinkPath);
    expect(() => ensureSecureStateDirectory(symlinkPath)).toThrow(
      /not a real directory/i,
    );
  });
});

describe("HookEngine unified lifecycle", () => {
  test("handles Read EOF window, PreToolUse .kb guard, apply_patch, re-edit Stop gate, and nested worktree isolation", () => {
    const workspace = makeTempDir("kibi-hook-ws-");
    const stateBaseDir = makeTempDir("kibi-hook-state-");
    fs.mkdirSync(path.join(workspace, ".kb"), { recursive: true });
    fs.writeFileSync(path.join(workspace, ".kb", "manifest.json"), "{}");

    const worktree = path.join(workspace, ".worktrees", "slice-x");
    fs.mkdirSync(path.join(worktree, "src"), { recursive: true });
    fs.writeFileSync(path.join(worktree, ".git"), "gitdir: ../../.git/worktrees/slice-x\n");

    const engine = createHookEngine({
      cwd: workspace,
      sessionId: "session-42",
      stateBaseDir,
      env: {},
    });

    // SessionStart returns brief
    const start = engine.onSessionStart();
    expect(start.action).toBe("allow");
    if (start.action === "allow") {
      expect(start.advisory).toContain("Kibi");
    }

    // Read offset without limit defaults to EOF
    expect(resolveReadLineWindow(50, undefined)).toEqual({
      startLine: 50,
      endLine: Number.POSITIVE_INFINITY,
    });
    expect(resolveReadLineWindow(10, 20)).toEqual({
      startLine: 10,
      endLine: 29,
    });

    // Dead // implements comment removal helper
    expect(
      isDeadImplementsCommentOnlyDiff(["// implements REQ-001"], []),
    ).toBe(true);
    expect(
      isDeadImplementsCommentOnlyDiff(["const x = 1;"], []),
    ).toBe(false);

    // PreToolUse blocks direct root .kb/ edits, allows nested worktree files
    expect(isDirectRootKbPath(workspace, ".kb/requirements/REQ-1.md")).toBe(true);
    const kbBlock = engine.onPreToolUse({
      toolName: "write_file",
      filePath: path.join(workspace, ".kb", "requirements", "REQ-1.md"),
    });
    expect(kbBlock.action).toBe("block");

    // PostToolUse ignores edits inside nested .worktrees/
    engine.onPostToolUse({
      toolName: "edit_file",
      filePath: path.join(worktree, "src", "isolated.ts"),
    });
    expect(engine.onStop().action).toBe("allow");

    // PostToolUse tracks apply_patch files in outer workspace
    const patch = [
      "*** Begin Patch",
      "*** Update File: src/policy.ts",
      "@@ -1 +1 @@",
      "-export const x = 1;",
      "+export const x = 2;",
      "*** End Patch",
    ].join("\n");
    expect(extractApplyPatchPaths(patch)).toEqual(["src/policy.ts"]);
    engine.onPostToolUse({ toolName: "apply_patch", patchText: patch });
    expect(engine.onStop().action).toBe("block");

    // Shell kibi check clears the unchecked file
    const cmd = `printf '%s\\n' '{"changed":true,"sourceFiles":["src/policy.ts"]}' | npx --no-install kibi check --input -`;
    expect(extractShellKibiCheckPaths(cmd)).toEqual(["src/policy.ts"]);
    engine.onPostToolUse({ toolName: "bash", commandText: cmd });
    expect(engine.onStop().action).toBe("allow");
  });
});

describe("resolveMcpLaunchPlan", () => {
  test("prefers project-local node_modules/.bin/kibi-mcp, then monorepo bin, then npx --no-install", () => {
    const ws = makeTempDir("kibi-mcp-launch-");
    fs.mkdirSync(path.join(ws, ".kb"), { recursive: true });
    fs.writeFileSync(path.join(ws, ".kb", "manifest.json"), "{}");

    // Fallback: npx --no-install
    const fallback = resolveMcpLaunchPlan(ws, {});
    expect(fallback.optedIn).toBe(true);
    expect(fallback.source).toBe("npx_no_install");
    expect(fallback.args).toEqual(["--no-install", "kibi-mcp"]);

    // Monorepo bin
    const monoBin = path.join(ws, "packages", "mcp", "bin", "kibi-mcp");
    fs.mkdirSync(path.dirname(monoBin), { recursive: true });
    fs.writeFileSync(monoBin, "#!/usr/bin/env node\n");
    const mono = resolveMcpLaunchPlan(ws, {});
    expect(mono.source).toBe("monorepo_bin");
    expect(mono.args).toEqual([monoBin]);

    // Project-local node_modules/.bin wins
    const binName = process.platform === "win32" ? "kibi-mcp.cmd" : "kibi-mcp";
    const nmBin = path.join(ws, "node_modules", ".bin", binName);
    fs.mkdirSync(path.dirname(nmBin), { recursive: true });
    fs.writeFileSync(nmBin, "#!/usr/bin/env node\n");
    const local = resolveMcpLaunchPlan(ws, {});
    expect(local.source).toBe("node_modules_bin");
    expect(local.command).toBe(nmBin);
  });
});
