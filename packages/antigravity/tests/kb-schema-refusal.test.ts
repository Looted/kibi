import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runHook } from "../src/hook-runner";

const MESSAGE =
  "This knowledge base uses Kibi schema 25, but this Kibi supports schema 24 at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";

const tempRoots: string[] = [];
const env = { KIBI_HOOK_TELEMETRY: "0" } as NodeJS.ProcessEnv;

function tempRoot(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(root);
  return root;
}

function workspace(schemaVersion: number): string {
  const root = tempRoot("kibi-agy-newer-");
  fs.mkdirSync(path.join(root, ".git"));
  fs.mkdirSync(path.join(root, ".kb"));
  fs.writeFileSync(
    path.join(root, ".kb", "manifest.json"),
    JSON.stringify({ manifestVersion: 1, schemaVersion }),
  );
  fs.mkdirSync(path.join(root, "src"));
  fs.writeFileSync(path.join(root, "src", "a.ts"), "export const a = 1;\n");
  return root;
}

function tree(root: string): string[] {
  return fs.readdirSync(root, { recursive: true }).map(String).sort();
}

function call(
  root: string,
  pluginData: string,
  event: string,
  extra: Record<string, unknown> = {},
  conversationId = "conv-1",
) {
  return runHook(
    {
      hookEventName: event,
      conversationId,
      cwd: root,
      workspacePaths: [root],
      ...extra,
    },
    { pluginData, env },
  );
}

const injected = (text: string) => ({
  injectSteps: [{ systemMessage: { systemMessage: text } }],
});

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("antigravity hooks on a knowledge base written by a newer Kibi", () => {
  test("session start tells the agent to upgrade", async () => {
    const root = workspace(25);
    const pluginData = tempRoot("kibi-agy-newer-data-");
    expect(await call(root, pluginData, "SessionStart")).toEqual(
      injected(MESSAGE),
    );
  });

  test("the first turn says it once when the session start did not", async () => {
    const root = workspace(25);
    const pluginData = tempRoot("kibi-agy-newer-data-");
    const turn = () =>
      call(
        root,
        pluginData,
        "PreInvocation",
        {
          lastUserInput: "We must never log tokens.",
        },
        "conv-2",
      );
    expect(await turn()).toEqual(injected(MESSAGE));
    expect(await turn()).toEqual({});
  });

  test("tool calls pass through with allow and nothing is built from the KB", async () => {
    const root = workspace(25);
    const pluginData = tempRoot("kibi-agy-newer-data-");
    const before = tree(root);
    const tool = (name: string) => ({
      toolCall: { id: "t", name, args: { file_path: "src/a.ts" } },
    });
    expect(
      await call(root, pluginData, "PreToolUse", tool("write_file")),
    ).toEqual({ decision: "allow" });
    expect(
      await call(root, pluginData, "PreToolUse", tool("view_file")),
    ).toEqual({ decision: "allow" });
    expect(
      await call(root, pluginData, "PostToolUse", tool("write_file")),
    ).toEqual({});
    expect(await call(root, pluginData, "Stop")).toEqual({});
    expect(tree(root)).toEqual(before);
    expect(tree(pluginData)).toEqual([]);
  });

  test("a current schema keeps its session context", async () => {
    const root = workspace(24);
    const pluginData = tempRoot("kibi-agy-newer-data-");
    const result = await call(root, pluginData, "SessionStart");
    expect(JSON.stringify(result)).not.toContain("Upgrade Kibi");
    expect(result.injectSteps).toHaveLength(1);
  });
});
