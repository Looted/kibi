import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type HookResult,
  type ZcodeHookEvent,
  runHook,
} from "../src/hook-runner";

const MESSAGE =
  "This knowledge base uses Kibi schema 24, but this Kibi supports schema 23 at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";

const tempRoots: string[] = [];

function tempRoot(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(root);
  return root;
}

function workspace(schemaVersion: number): string {
  const cwd = tempRoot("kibi-zcode-newer-");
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

function context(event: ZcodeHookEvent, additionalContext: string): HookResult {
  return {
    continue: true,
    hookSpecificOutput: { hookEventName: event, additionalContext },
  };
}

describe("zcode hooks on a knowledge base written by a newer Kibi", () => {
  test("session start tells the agent to upgrade", async () => {
    const cwd = workspace(24);
    const pluginData = tempRoot("kibi-zcode-newer-data-");
    expect(
      await runHook(
        { event: "SessionStart", cwd, sessionId: "s1" },
        { pluginData },
      ),
    ).toStrictEqual(context("SessionStart", MESSAGE));
  });

  test("the first prompt says it once when the session start did not", async () => {
    const cwd = workspace(24);
    const pluginData = tempRoot("kibi-zcode-newer-data-");
    const prompt = () =>
      runHook(
        {
          event: "UserPromptSubmit",
          cwd,
          sessionId: "s2",
          prompt: "We must never log tokens.",
        },
        { pluginData },
      );
    expect(await prompt()).toStrictEqual(context("UserPromptSubmit", MESSAGE));
    expect(await prompt()).toStrictEqual({ continue: true });
  });

  test("every other event is silent and writes nothing in the workspace", async () => {
    const cwd = workspace(24);
    const pluginData = tempRoot("kibi-zcode-newer-data-");
    const before = tree(cwd);
    for (const input of [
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
        await runHook({ cwd, sessionId: "s3", ...input }, { pluginData }),
      ).toStrictEqual({ continue: true });
    }
    expect(tree(cwd)).toEqual(before);
    expect(tree(pluginData)).toEqual([]);
  });

  test("a current schema keeps its session context", async () => {
    const cwd = workspace(23);
    const pluginData = tempRoot("kibi-zcode-newer-data-");
    const result = await runHook(
      { event: "SessionStart", cwd, sessionId: "s1" },
      { pluginData },
    );
    expect(JSON.stringify(result)).not.toContain("Upgrade Kibi");
    expect(result.hookSpecificOutput?.additionalContext).toBeDefined();
  });
});
