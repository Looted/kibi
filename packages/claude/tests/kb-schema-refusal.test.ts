import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

import { runHook } from "../src/hook-runner";
import {
  CHECKOUT_SOURCE,
  cleanupTempDirs,
  createKibiWorkspace,
  snapshotTree,
  write,
} from "./fixture";

afterEach(cleanupTempDirs);

const MESSAGE =
  "This knowledge base uses Kibi schema 25, but this Kibi supports schema 24 at most. Upgrade Kibi (the @getkibi/cli package and your agent's Kibi plugin) before using it: an older Kibi would misread or drop records it does not know.";

function newerWorkspace() {
  const fixture = createKibiWorkspace();
  write(
    fixture.root,
    ".kb/manifest.json",
    '{"manifestVersion":1,"schemaVersion":25,"semanticAdvisorBackfill":"not_applicable"}\n',
  );
  return fixture;
}

const ENV = { KIBI_HOOK_TELEMETRY: "0" } as NodeJS.ProcessEnv;

describe("a knowledge base written by a newer Kibi", () => {
  test("session start tells the agent to upgrade", async () => {
    const fixture = newerWorkspace();
    expect(
      await runHook(
        {
          hook_event_name: "SessionStart",
          session_id: "s1",
          cwd: fixture.root,
          source: "startup",
        },
        { pluginData: fixture.pluginData, env: ENV },
      ),
    ).toEqual({
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: MESSAGE,
      },
    });
  });

  test("the first prompt says it once when the session start did not", async () => {
    const fixture = newerWorkspace();
    const prompt = () =>
      runHook(
        {
          hook_event_name: "UserPromptSubmit",
          session_id: "s2",
          cwd: fixture.root,
          prompt: "We must never log tokens.",
        },
        { pluginData: fixture.pluginData, env: ENV },
      );
    expect(await prompt()).toEqual({
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: MESSAGE,
      },
    });
    expect(await prompt()).toEqual({});
  });

  test("a prompt after the session start stays quiet", async () => {
    const fixture = newerWorkspace();
    const options = { pluginData: fixture.pluginData, env: ENV };
    await runHook(
      { hook_event_name: "SessionStart", session_id: "s3", cwd: fixture.root },
      options,
    );
    expect(
      await runHook(
        {
          hook_event_name: "UserPromptSubmit",
          session_id: "s3",
          cwd: fixture.root,
          prompt: "We must never log tokens.",
        },
        options,
      ),
    ).toEqual({});
  });

  test("every other hook stays silent and builds nothing from the KB", async () => {
    const fixture = newerWorkspace();
    const before = snapshotTree(fixture.root);
    const file = path.join(fixture.root, "src/checkout.ts");
    expect(fs.readFileSync(file, "utf8")).toBe(CHECKOUT_SOURCE);
    for (const event of [
      {
        hook_event_name: "PreToolUse",
        tool_name: "Read",
        tool_input: { file_path: file },
      },
      {
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_input: { file_path: file, old_string: "a", new_string: "b" },
      },
      {
        hook_event_name: "PostToolUse",
        tool_name: "Edit",
        tool_input: { file_path: file },
      },
      { hook_event_name: "Stop" },
    ]) {
      expect(
        await runHook(
          { session_id: "s4", cwd: fixture.root, ...event },
          { pluginData: fixture.pluginData, env: ENV },
        ),
      ).toEqual({});
    }
    expect(snapshotTree(fixture.root)).toEqual(before);
    expect(snapshotTree(fixture.pluginData)).toEqual([]);
  });

  test("the refusal follows the manifest, so an upgraded KB gets its hooks back", async () => {
    const fixture = newerWorkspace();
    const start = () =>
      runHook(
        {
          hook_event_name: "SessionStart",
          session_id: "s5",
          cwd: fixture.root,
        },
        { pluginData: fixture.pluginData, env: ENV },
      );
    expect(JSON.stringify(await start())).toContain("Upgrade Kibi");
    write(
      fixture.root,
      ".kb/manifest.json",
      '{"manifestVersion":1,"schemaVersion":24,"semanticAdvisorBackfill":"not_applicable"}\n',
    );
    expect(JSON.stringify(await start())).not.toContain("Upgrade Kibi");
  });
});
