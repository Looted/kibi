import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runHook } from "../src/hook-runner";

const MESSAGE =
  "This knowledge base uses Kibi schema 25, but this Kibi supports schema 24 at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";

const tempRoots: string[] = [];

function tempRoot(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(root);
  return root;
}

function newerWorkspace(schemaVersion = 25): string {
  const cwd = tempRoot("kibi-codex-newer-");
  fs.mkdirSync(path.join(cwd, ".kb"));
  fs.writeFileSync(
    path.join(cwd, ".kb", "manifest.json"),
    JSON.stringify({ manifestVersion: 1, schemaVersion }),
  );
  fs.mkdirSync(path.join(cwd, "src"));
  fs.writeFileSync(path.join(cwd, "src", "a.ts"), "export const a = 1;\n");
  return cwd;
}

function tree(root: string): string[] {
  return fs.readdirSync(root, { recursive: true }).map(String).sort();
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("codex hooks on a knowledge base written by a newer Kibi", () => {
  test("session start tells the agent to upgrade", async () => {
    const cwd = newerWorkspace();
    const pluginData = tempRoot("kibi-codex-newer-data-");
    expect(
      await runHook(
        { event: "SessionStart", cwd, sessionId: "s1" },
        { pluginData },
      ),
    ).toStrictEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: MESSAGE,
      },
    });
    expect(tree(pluginData)).toEqual([]);
  });

  test("every other event is silent and writes nothing", async () => {
    const cwd = newerWorkspace();
    const pluginData = tempRoot("kibi-codex-newer-data-");
    const before = tree(cwd);
    for (const input of [
      { event: "UserPromptSubmit", prompt: "We must never log tokens." },
      {
        event: "PreToolUse",
        toolName: "Write",
        toolInput: { file_path: "src/a.ts" },
      },
      {
        event: "PostToolUse",
        toolName: "Write",
        toolInput: { file_path: "src/a.ts" },
      },
      { event: "Stop" },
    ]) {
      expect(
        await runHook({ cwd, sessionId: "s1", ...input }, { pluginData }),
      ).toStrictEqual({ continue: true });
    }
    expect(tree(pluginData)).toEqual([]);
    expect(tree(cwd)).toEqual(before);
  });

  test("a current schema keeps its session brief", async () => {
    const cwd = newerWorkspace(24);
    const pluginData = tempRoot("kibi-codex-newer-data-");
    const result = await runHook(
      { event: "SessionStart", cwd, sessionId: "s1" },
      { pluginData },
    );
    expect(JSON.stringify(result)).not.toContain("Upgrade Kibi");
  });
});
