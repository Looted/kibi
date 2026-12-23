import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runHook } from "../src/hook-runner";

const MESSAGE =
  "This knowledge base uses Kibi schema 24, but this Kibi supports schema 23 at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";

const tempRoots: string[] = [];

function tempRoot(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(root);
  return root;
}

function workspace(schemaVersion: number): string {
  const cwd = tempRoot("kibi-cursor-newer-");
  fs.mkdirSync(path.join(cwd, ".kb"));
  fs.writeFileSync(
    path.join(cwd, ".kb", "manifest.json"),
    JSON.stringify({ manifestVersion: 1, schemaVersion }),
  );
  fs.mkdirSync(path.join(cwd, "src"));
  fs.writeFileSync(path.join(cwd, "src", "auth.ts"), "export const a = 1;\n");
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

describe("cursor hooks on a knowledge base written by a newer Kibi", () => {
  test("session start tells the agent to upgrade", async () => {
    const cwd = workspace(24);
    const pluginData = tempRoot("kibi-cursor-newer-data-");
    expect(
      await runHook(
        { hook_event_name: "sessionStart", cwd, conversation_id: "c1" },
        { pluginData },
      ),
    ).toEqual({ additional_context: MESSAGE });
  });

  test("every other event answers as it does outside a Kibi workspace", async () => {
    const cwd = workspace(24);
    const plain = tempRoot("kibi-cursor-plain-");
    const pluginData = tempRoot("kibi-cursor-newer-data-");
    const plainData = tempRoot("kibi-cursor-plain-data-");
    const before = tree(cwd);
    const file = path.join(cwd, "src", "auth.ts");
    const events: Record<string, unknown>[] = [
      {
        hook_event_name: "beforeSubmitPrompt",
        prompt: "We must never log tokens.",
      },
      { hook_event_name: "beforeReadFile", file_path: file },
      {
        hook_event_name: "preToolUse",
        tool_name: "Write",
        tool_input: { file_path: file },
      },
      {
        hook_event_name: "postToolUse",
        tool_name: "Write",
        tool_input: { file_path: file },
      },
      { hook_event_name: "stop", status: "completed" },
    ];
    for (const event of events) {
      const refused = await runHook(
        { cwd, conversation_id: "c1", ...event },
        { pluginData },
      );
      const unadopted = await runHook(
        { cwd: plain, conversation_id: "c1", ...event },
        { pluginData: plainData },
      );
      expect(refused).toEqual(unadopted);
      expect(JSON.stringify(refused)).not.toContain("Upgrade Kibi");
    }
    expect(tree(cwd)).toEqual(before);
    expect(tree(pluginData)).toEqual(tree(plainData));
  });

  test("a current schema keeps its session brief", async () => {
    const cwd = workspace(23);
    const pluginData = tempRoot("kibi-cursor-newer-data-");
    const result = await runHook(
      { hook_event_name: "sessionStart", cwd, conversation_id: "c1" },
      { pluginData },
    );
    expect(JSON.stringify(result)).not.toContain("Upgrade Kibi");
    expect(result.additional_context).toBeDefined();
  });
});
