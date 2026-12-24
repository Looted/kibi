import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runHook } from "../src/hook-runner.js";

const tempRoots: string[] = [];

function tempRoot(prefix: string): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempRoots.push(root);
  return root;
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

function workspaceWithWorktree() {
  const cwd = tempRoot("kibi-cursor-nested-");
  fs.mkdirSync(path.join(cwd, ".kb"));
  fs.writeFileSync(path.join(cwd, ".kb", "manifest.json"), "{}");
  const nested = path.join(cwd, ".worktrees", "branch-b");
  fs.mkdirSync(path.join(nested, "src"), { recursive: true });
  fs.writeFileSync(path.join(nested, ".git"), "gitdir: elsewhere\n");
  return { cwd, nested, pluginData: tempRoot("kibi-cursor-nested-data-") };
}

describe("cursor hooks and nested checkouts", () => {
  test("an edit in a nested checkout gets no note and no stop follow-up", async () => {
    const { cwd, nested, pluginData } = workspaceWithWorktree();
    const event = (hook_event_name: string, file_path: string) => ({
      hook_event_name,
      cwd,
      conversation_id: "n1",
      tool_name: "Write",
      tool_input: { file_path },
    });
    for (const file of [
      path.join(nested, "src", "a.ts"),
      ".worktrees/branch-b/.kb/requirements/REQ-a.md",
    ]) {
      for (const name of ["preToolUse", "postToolUse"]) {
        expect(await runHook(event(name, file), { pluginData })).toStrictEqual(
          {},
        );
      }
    }
    expect(
      await runHook(
        { hook_event_name: "stop", cwd, conversation_id: "n1" },
        { pluginData },
      ),
    ).toStrictEqual({});
  });

  test("a nested file is ignored when the root is spelled through a link", async () => {
    const { cwd, nested, pluginData } = workspaceWithWorktree();
    const alias = path.join(tempRoot("kibi-cursor-alias-"), "project");
    fs.symlinkSync(cwd, alias, "dir");
    await runHook(
      {
        hook_event_name: "postToolUse",
        cwd: alias,
        conversation_id: "n3",
        tool_name: "Write",
        tool_input: { file_path: path.join(nested, "src", "a.ts") },
      },
      { pluginData },
    );
    expect(
      await runHook(
        { hook_event_name: "stop", cwd: alias, conversation_id: "n3" },
        { pluginData },
      ),
    ).toStrictEqual({});
  });

  test("a relative path is read from the folder the tool runs in", async () => {
    const { cwd, nested, pluginData } = workspaceWithWorktree();
    const edit = (folder: string) =>
      runHook(
        {
          hook_event_name: "preToolUse",
          cwd: folder,
          workspace_roots: [cwd],
          conversation_id: "n4",
          tool_name: "Write",
          tool_input: { file_path: ".kb/requirements/REQ-a.md" },
        },
        { pluginData },
      );
    expect(await edit(nested)).toStrictEqual({});
    expect((await edit(cwd)).agent_message).toContain(".kb");
  });

  test("a relative edit made from a nested checkout gets no stop follow-up", async () => {
    const { cwd, nested, pluginData } = workspaceWithWorktree();
    const stopAfterEditFrom = async (folder: string, id: string) => {
      const base = { cwd: folder, workspace_roots: [cwd], conversation_id: id };
      await runHook(
        {
          ...base,
          hook_event_name: "postToolUse",
          tool_name: "Write",
          tool_input: { file_path: "src/a.ts" },
        },
        { pluginData },
      );
      return runHook({ ...base, hook_event_name: "stop" }, { pluginData });
    };
    expect(await stopAfterEditFrom(nested, "n5")).toStrictEqual({});
    expect((await stopAfterEditFrom(cwd, "n6")).followup_message).toContain(
      "src/a.ts",
    );
  });

  test("a level change in a nested checkout gets no notice", async () => {
    const { cwd, nested, pluginData } = workspaceWithWorktree();
    const manifest = (level: string) =>
      JSON.stringify({ name: "app", kibi: { level } });
    for (const folder of [cwd, nested])
      fs.writeFileSync(path.join(folder, "package.json"), manifest("test"));
    const lower = (folder: string, id: string) =>
      runHook(
        {
          hook_event_name: "preToolUse",
          cwd: folder,
          workspace_roots: [cwd],
          conversation_id: id,
          tool_name: "Write",
          tool_input: {
            file_path: "package.json",
            content: manifest("remember"),
          },
        },
        { pluginData },
      );
    expect((await lower(cwd, "n7")).agent_message).toContain("Kibi level");
    expect((await lower(nested, "n8")).agent_message).toBeUndefined();
  });

  test("an edit of the workspace's own source still gets the follow-up", async () => {
    const { cwd, pluginData } = workspaceWithWorktree();
    await runHook(
      {
        hook_event_name: "postToolUse",
        cwd,
        conversation_id: "n2",
        tool_name: "Write",
        tool_input: { file_path: "src/a.ts" },
      },
      { pluginData },
    );
    const stop = await runHook(
      { hook_event_name: "stop", cwd, conversation_id: "n2" },
      { pluginData },
    );
    expect(stop.followup_message).toContain("src/a.ts");
  });
});
