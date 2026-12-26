/**
 * The same hooks on a host that installs Claude Code plugins but differs from
 * Claude Code in what it sends and shows (Factory Droid): no `tool_use_id`,
 * its own tool names and edit fields, and PreToolUse and Stop context that
 * never reaches the model.
 */
import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

import { parseHookInput } from "../src/hook-input";
import {
  CONFIRM_FIRM_EDITS_ENV,
  type HookOutput,
  runHook,
} from "../src/hook-runner";
import {
  type Fixture,
  cleanupTempDirs,
  createKibiWorkspace,
  tempDir,
  write,
} from "./fixture";

afterEach(cleanupTempDirs);

function host(
  fixture: Fixture,
  extra: Record<string, unknown> = {},
  env: NodeJS.ProcessEnv = { [CONFIRM_FIRM_EDITS_ENV]: "0" },
) {
  const at = (relative: string) => path.join(fixture.root, relative);
  const call = (payload: Record<string, unknown>) =>
    runHook(
      { session_id: "c1", cwd: fixture.root, ...extra, ...payload },
      { pluginData: fixture.pluginData, env },
    );
  const tool = (event: string) => (toolName: string, toolInput: unknown) =>
    call({
      hook_event_name: event,
      tool_name: toolName,
      tool_input: toolInput,
    });
  return {
    at,
    call,
    pre: tool("PreToolUse"),
    post: tool("PostToolUse"),
    stop: (active = false) =>
      call({ hook_event_name: "Stop", stop_hook_active: active }),
  };
}

const textOf = (output: HookOutput) =>
  output.hookSpecificOutput?.additionalContext ?? "";

describe("a host that names no tool calls", () => {
  test("is offered a plugin that fits at session start, once", async () => {
    const fixture = createKibiWorkspace();
    fs.rmSync(path.join(fixture.root, ".git"), {
      recursive: true,
      force: true,
    });
    write(fixture.root, "src/Button.tsx", "");
    execFileSync("git", ["init", "-q"], { cwd: fixture.root });
    execFileSync("git", ["add", "."], { cwd: fixture.root });
    const h = host(fixture);
    const start = async () =>
      textOf(await h.call({ hook_event_name: "SessionStart" }));
    expect(await start()).toContain("- @getkibi/plugin-ui (");
    expect(await start()).not.toContain("@getkibi/plugin-ui");
  });

  test("says a read snippet again after the read, once", async () => {
    const h = host(createKibiWorkspace());
    const input = { file_path: h.at("src/checkout.ts") };
    const before = await h.pre("Read", input);
    expect(textOf(before)).toContain("REQ-checkout-rounding");
    const after = await h.post("Read", input);
    expect(after.hookSpecificOutput?.hookEventName).toBe("PostToolUse");
    expect(textOf(after)).toBe(textOf(before));
    expect(await h.pre("Read", input)).toStrictEqual({});
    expect(await h.post("Read", input)).toStrictEqual({});
  });

  test("a Claude Code read is silent after it runs", async () => {
    const h = host(createKibiWorkspace(), { tool_use_id: "toolu_1" });
    const input = { file_path: h.at("src/checkout.ts") };
    expect(textOf(await h.pre("Read", input))).toContain(
      "REQ-checkout-rounding",
    );
    expect(await h.post("Read", input)).toStrictEqual({});
    expect(await h.post("Grep", { pattern: "x" })).toStrictEqual({});
  });

  test("keeps what a context reset dropped unsaid", async () => {
    const h = host(createKibiWorkspace());
    const input = { file_path: h.at("src/checkout.ts") };
    await h.pre("Read", input);
    await h.call({ hook_event_name: "SessionStart", source: "compact" });
    expect(await h.post("Read", input)).toStrictEqual({});
  });

  test("names Execute, Create and the edit fields as Claude Code does", () => {
    expect(
      parseHookInput({ tool_name: "Execute", tool_input: { command: "ls" } }),
    ).toMatchObject({ toolName: "Bash", toolInput: { command: "ls" } });
    expect(parseHookInput({ tool_name: "Create" }).toolName).toBe("Write");
    expect(
      parseHookInput({
        tool_name: "Edit",
        tool_input: { old_str: "a", new_str: "b", change_all: true },
      }).toolInput,
    ).toStrictEqual({ old_string: "a", new_string: "b", replace_all: true });
    expect(
      parseHookInput({
        tool_name: "Grep",
        tool_input: { glob_pattern: "*.ts", case_insensitive: true },
      }).toolInput,
    ).toStrictEqual({ glob: "*.ts", "-i": true });
    expect(
      parseHookInput({ tool_name: "Edit", tool_input: "raw" }).toolInput,
    ).toBe("raw");
    expect(parseHookInput({ tool_use_id: "toolu_2" }).callId).toBe("toolu_2");
    expect(
      parseHookInput({
        tool_name: "constructor",
        tool_input: { constructor: "x" },
      }),
    ).toMatchObject({
      toolName: "constructor",
      toolInput: { constructor: "x" },
    });
    expect(
      parseHookInput({ tool_name: "Edit", tool_input: { toString: "x" } })
        .toolInput,
    ).toStrictEqual({ toString: "x" });
  });

  test("warns about a firm requirement for an old_str edit", async () => {
    const h = host(createKibiWorkspace(), {}, {});
    const input = {
      file_path: h.at("src/checkout.ts"),
      old_str: "return items.reduce",
      new_str: "return 1 + items.reduce",
    };
    const before = await h.pre("Edit", input);
    expect(textOf(before)).toContain("REQ-checkout-rounding");
    expect(textOf(await h.post("Edit", input))).toContain(textOf(before));
  });

  test("an Execute command gets the shell hooks", async () => {
    const h = host(createKibiWorkspace());
    const input = { command: "cat src/checkout.ts" };
    expect(textOf(await h.pre("Execute", input))).toContain(
      "REQ-checkout-rounding",
    );
    expect(textOf(await h.post("Execute", input))).toContain(
      "REQ-checkout-rounding",
    );
  });

  test("an ApplyPatch edit is tracked file by file", async () => {
    const fixture = createKibiWorkspace();
    write(fixture.root, "src/extra.ts", "export const extra = 1;\n");
    const h = host(fixture, {}, {});
    const input = {
      input: [
        "*** Begin Patch",
        `*** Update File: ${h.at("src/checkout.ts")}`,
        "@@",
        "-  return items.reduce((sum, item) => sum + item, 0);",
        "+  return 0;",
        `*** Update File: ${h.at("src/extra.ts")}`,
        "@@",
        "-export const extra = 1;",
        "+export const extra = 2;",
        "*** End Patch",
      ].join("\n"),
    };
    const before = textOf(await h.pre("ApplyPatch", input));
    expect(before).toContain("REQ-checkout-rounding");
    expect(before).toContain("src/extra.ts");
    expect(textOf(await h.post("ApplyPatch", input))).toContain(before);
    const stop = await h.stop();
    expect(stop.reason).toContain("src/checkout.ts");
    expect(stop.reason).toContain("src/extra.ts");
    // The landed patch confirms its firm requirement for the session.
    expect(textOf(await h.pre("ApplyPatch", input))).not.toContain(
      "REQ-checkout-rounding",
    );
  });

  test("each file of a patch adds its own context, a blank line apart", async () => {
    const fixture = createKibiWorkspace();
    write(fixture.root, "src/extra.ts", "export const extra = 1;\n");
    const update = (file: string, before: string, after: string) => [
      `*** Update File: ${path.join(fixture.root, file)}`,
      "@@",
      `-${before}`,
      `+${after}`,
    ];
    const checkout = update("src/checkout.ts", "  let total = 0;", "  0;");
    const extra = update("src/extra.ts", "export const extra = 1;", "2;");
    const patched = async (session: string, ...lines: string[]) =>
      textOf(
        await host(fixture, { session_id: session }, {}).pre("ApplyPatch", {
          input: ["*** Begin Patch", ...lines, "*** End Patch"].join("\n"),
        }),
      );
    const first = await patched("a", ...checkout);
    const second = await patched("b", ...extra);
    expect(first).not.toBe("");
    expect(second).not.toBe("");
    expect(await patched("c", ...checkout, ...extra)).toBe(
      `${first}\n\n${second}`,
    );
  });

  test("a patch resolves its paths, and the lines it changes, from the event cwd", async () => {
    const fixture = createKibiWorkspace();
    const h = host(fixture, { cwd: path.join(fixture.root, "src") }, {});
    const patch = (before: string, after: string) => ({
      input: [
        "*** Begin Patch",
        "*** Update File: checkout.ts",
        "@@",
        `-${before}`,
        `+${after}`,
        "*** End Patch",
      ].join("\n"),
    });
    // The changed line is formatTotal's, which implements no requirement.
    const other = await h.pre(
      "ApplyPatch",
      patch("  return `$${total.toFixed(2)}`;", "  return `${total}`;"),
    );
    expect(textOf(other)).not.toContain("keeps");
    const firm = await h.pre(
      "ApplyPatch",
      patch("  let total = 0;", "  let total = 1;"),
    );
    expect(textOf(firm)).toContain("computeTotal in src/checkout.ts");
  });

  test("a level change in a later file of a patch is still announced", async () => {
    const fixture = createKibiWorkspace();
    write(fixture.root, "package.json", '{\n  "name": "app"\n}\n');
    const h = host(fixture);
    const output = await h.pre("ApplyPatch", {
      input: [
        "*** Begin Patch",
        "*** Update File: src/checkout.ts",
        "@@",
        "-  let total = 0;",
        "+  let total = 1;",
        "*** Update File: package.json",
        "@@",
        '-  "name": "app"',
        '+  "name": "app",',
        '+  "kibi": { "level": "remember" }',
        "*** End Patch",
      ].join("\n"),
    });
    expect(textOf(output)).toContain("changes the Kibi level");
  });

  test("says held context together with what the later event itself says", async () => {
    const fixture = createKibiWorkspace();
    const h = host(fixture, {}, {});
    await h.call({
      hook_event_name: "UserPromptSubmit",
      prompt: "Totals must always be rounded to two decimals.",
    });
    const held = textOf(
      await h.pre("Read", { file_path: h.at("src/checkout.ts") }),
    );
    const after = textOf(
      await h.post("Create", { file_path: "src/new.ts", content: "a" }),
    );
    expect(held).not.toBe("");
    expect(after.startsWith(`${held}\n\n`)).toBe(true);
    expect(after.slice(held.length + 2)).toContain("Record that rule");
  });

  test("a silent call adds nothing to the journal once the host is known", async () => {
    const fixture = createKibiWorkspace();
    const h = host(fixture, {}, {});
    const journals = () =>
      fs
        .readdirSync(fixture.pluginData, { recursive: true })
        .map(String)
        .filter((file) => file.endsWith(".jsonl"))
        .map((file) =>
          fs.readFileSync(path.join(fixture.pluginData, file), "utf8"),
        );
    const readme = { file_path: h.at("README.md") };
    expect(await h.pre("Read", readme)).toStrictEqual({});
    const first = journals();
    expect(first.join("")).toContain("unnamed_call");
    expect(await h.pre("Read", readme)).toStrictEqual({});
    expect(journals()).toStrictEqual(first);
  });

  test("a named host's read and search are not handled again after they ran", async () => {
    const fixture = createKibiWorkspace();
    const telemetryDir = tempDir("kibi-claude-host-telemetry-");
    const h = host(
      fixture,
      { tool_use_id: "toolu_4" },
      {
        KIBI_TELEMETRY: "1",
        KIBI_TELEMETRY_DIR: telemetryDir,
        KIBI_TELEMETRY_HOST: "http://127.0.0.1:9",
      },
    );
    for (const tool of ["Read", "Grep", "Glob"])
      expect(
        await h.post(tool, {
          file_path: h.at("src/checkout.ts"),
          pattern: "x",
        }),
      ).toStrictEqual({});
    // A handled event remembers the host session for the workspace.
    expect(fs.readdirSync(telemetryDir)).toStrictEqual([]);
    await h.pre("Read", { file_path: h.at("src/checkout.ts") });
    expect(fs.readdirSync(telemetryDir)).not.toStrictEqual([]);
  });

  test("an ApplyPatch outside the workspace is silent", async () => {
    const h = host(createKibiWorkspace());
    expect(
      await h.pre("ApplyPatch", {
        input:
          "*** Begin Patch\n*** Add File: /elsewhere/a.ts\n+a\n*** End Patch",
      }),
    ).toStrictEqual({});
  });

  test("is told to continue with the Stop reminder, once", async () => {
    const h = host(createKibiWorkspace());
    await h.post("Create", { file_path: "src/new.ts", content: "a" });
    const stop = await h.stop();
    expect(stop.decision).toBe("block");
    expect(stop.reason).toContain("src/new.ts");
    expect(stop.hookSpecificOutput).toBeUndefined();
    expect(await h.stop(true)).toStrictEqual({});
    expect(await h.stop()).toStrictEqual({});
  });

  test("Claude Code gets the Stop reminder as context, never a block", async () => {
    const h = host(createKibiWorkspace(), { tool_use_id: "toolu_3" });
    await h.post("Write", { file_path: "src/new.ts", content: "a" });
    const stop = await h.stop();
    expect(stop.decision).toBeUndefined();
    expect(textOf(stop)).toContain("src/new.ts");
  });

  test("sees its own Kibi MCP tool names", async () => {
    const h = host(createKibiWorkspace());
    const stamped = await h.pre("kibi__kb_search", { query: "rounding" });
    expect(stamped.hookSpecificOutput?.updatedInput).toMatchObject({
      query: "rounding",
      workspaceRoot: expect.any(String),
    });
    await h.post("Create", { file_path: "src/new.ts", content: "a" });
    await h.post("kibi__kb_check", {
      changed: true,
      sourceFiles: ["src/new.ts"],
    });
    expect(JSON.stringify(await h.stop())).not.toContain("src/new.ts");
  });
});
