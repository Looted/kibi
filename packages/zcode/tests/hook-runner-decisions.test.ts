import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { rulePromptNote } from "@getkibi/agent-core/decision-guard";
import {
  type HookResult,
  guardedNotice,
  readRows,
  runHook,
} from "../src/hook-runner";
import { SESSION_START_CONTEXT } from "../src/messages";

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

function write(root: string, relativePath: string, content: string): void {
  const target = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

const CHECKOUT_SOURCE = [
  "// checkout",
  "",
  "export function computeTotal(items: number[]): number {",
  "  let total = 0;",
  "  for (const item of items) total += item;",
  "  return Math.round(total * 100) / 100;",
  "}",
  "",
].join("\n");

/**
 * A Kibi workspace whose checkout code implements a firm requirement, with a
 * package.json (the Kibi level) and a requirement carrying an evidence floor.
 */
function linkedWorkspace(): string {
  const root = tempRoot("kibi-zcode-decisions-ws-");
  fs.mkdirSync(path.join(root, ".git"));
  write(root, ".kb/manifest.json", "{}");
  write(
    root,
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-computeTotal",
      "    title: computeTotal",
      "    sourceFile: src/checkout.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-checkout-rounding",
      "  - id: SYM-totalSpec",
      "    title: totalSpec",
      "    sourceFile: src/checkout.test.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-checkout-rounding",
      "",
    ].join("\n"),
  );
  write(
    root,
    ".kb/symbol-coordinates.yaml",
    "version: 1\ncoordinates:\n  SYM-computeTotal:\n    sourceFile: src/checkout.ts\n    sourceLine: 3\n    sourceEndLine: 7\n  SYM-totalSpec:\n    sourceFile: src/checkout.test.ts\n    sourceLine: 3\n    sourceEndLine: 7\n",
  );
  write(
    root,
    ".kb/requirements/REQ-checkout-rounding.md",
    "---\nid: REQ-checkout-rounding\ntitle: Checkout totals round to cents\nstatus: open\nrequired_evidence: tested\nsemantic_text: Totals must round half up to two decimals.\norigin:\n  kind: person\n---\n\nTotals round half up to two decimals.\n",
  );
  write(root, "package.json", `${JSON.stringify({ name: "app" })}\n`);
  write(root, "src/checkout.ts", CHECKOUT_SOURCE);
  write(root, "src/checkout.test.ts", CHECKOUT_SOURCE);
  write(root, "src/sub/keep.txt", "x\n");
  return root;
}

const ROW = "- REQ-checkout-rounding [firm: ask before changing]";

function contextOf(result: HookResult): string {
  const specific = result.hookSpecificOutput;
  return specific && "additionalContext" in specific
    ? (specific.additionalContext ?? "")
    : "";
}

function session(workspace: string, env: NodeJS.ProcessEnv = {}) {
  const pluginData = tempRoot("kibi-zcode-decisions-data-");
  let counter = 0;
  const event = (payload: Record<string, unknown>, sessionId?: string) =>
    runHook(
      {
        session_id: sessionId ?? `decisions-${++counter}`,
        cwd: workspace,
        ...payload,
      },
      { pluginData, env },
    );
  return { event, pluginData };
}

/** The decisions a run queued as telemetry, in order. */
function telemetrySession(workspace: string) {
  const telemetryDir = tempRoot("kibi-zcode-decisions-telemetry-");
  const run = session(workspace, {
    KIBI_TELEMETRY: "1",
    KIBI_TELEMETRY_DIR: telemetryDir,
  });
  const queued = () => {
    const queue = path.join(telemetryDir, "telemetry-queue.jsonl");
    if (!fs.existsSync(queue)) return [];
    return fs
      .readFileSync(queue, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties as Record<string, unknown>);
  };
  return { ...run, queued };
}

describe("ZCode level and evidence notices by tool", () => {
  test("each kind of change is told apart in the decision's action", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    const level = await event({
      hook_event_name: "PreToolUse",
      tool_name: "Write",
      tool_input: {
        file_path: "package.json",
        content: JSON.stringify({ name: "app", kibi: { level: "remember" } }),
      },
    });
    expect(contextOf(level)).toContain(
      "changes the Kibi level from test to remember",
    );
    const evidence = await event({
      hook_event_name: "PreToolUse",
      tool_name: "Edit",
      tool_input: {
        file_path: ".kb/requirements/REQ-checkout-rounding.md",
        old_string: "required_evidence: tested",
        new_string: "required_evidence: asserted",
      },
    });
    expect(contextOf(evidence)).toContain("from tested to asserted");
    const shell = await event({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "npx kibi init --level remember" },
    });
    expect(contextOf(shell)).toContain(
      "changes the Kibi level from test to remember (package.json)",
    );
    const shellEvidence = await event({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: {
        command:
          "sed -i 's/required_evidence: tested/required_evidence: asserted/' .kb/requirements/REQ-checkout-rounding.md",
      },
    });
    expect(contextOf(shellEvidence)).toContain("lowers the evidence");
    const call = await event({
      hook_event_name: "PreToolUse",
      tool_name: "mcp__kibi__kb_upsert",
      tool_input: {
        type: "req",
        id: "REQ-checkout-rounding",
        properties: { required_evidence: "asserted" },
      },
    });
    expect(call.hookSpecificOutput).toMatchObject({
      hookEventName: "PreToolUse",
      additionalContext: expect.stringContaining("from tested to asserted"),
    });
    expect(queued().map((row) => [row.hook_event, row.hook_action])).toEqual([
      ["PreToolUse", "level_change_notice"],
      ["PreToolUse", "evidence_lowering_notice"],
      ["PreToolUse", "level_change_notice"],
      ["PreToolUse", "evidence_lowering_notice"],
      ["PreToolUse", "evidence_lowering_notice"],
    ]);
  });

  test("a shell command's relative path is judged from the call's directory", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const result = await event({
      hook_event_name: "PreToolUse",
      cwd: path.join(workspace, "src", "sub"),
      tool_name: "Bash",
      tool_input: {
        command: `sed -i 's/"name": "app"/"kibi": {"level": "remember"}/' ../../package.json`,
      },
    });
    expect(contextOf(result)).toContain(
      "changes the Kibi level from test to remember (package.json)",
    );
  });

  test("a tool that edits nothing is never judged as a Kibi call", () => {
    const workspace = linkedWorkspace();
    const input = (toolName: string) =>
      ({
        event: "PreToolUse",
        toolName,
        toolInput: {
          type: "req",
          id: "REQ-checkout-rounding",
          properties: { required_evidence: "asserted" },
        },
      }) as Parameters<typeof guardedNotice>[1];
    expect(
      guardedNotice(workspace, input("mcp__kibi__kb_upsert"), {}),
    ).toBeDefined();
    // A tool that is not a Kibi MCP call is judged by its edits only.
    for (const toolName of ["kb_upsert", "Read", "Grep"]) {
      expect(guardedNotice(workspace, input(toolName), {})).toBeUndefined();
    }
  });
});

describe("ZCode read windows and search options", () => {
  function reads() {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const read = (input: Record<string, unknown>) =>
      event({
        hook_event_name: "PreToolUse",
        tool_name: "Read",
        tool_input: { file_path: "src/checkout.ts", ...input },
      });
    return { read, event, workspace };
  }

  test("a Read window is the lines from offset for limit, and a missing side is open", async () => {
    const { read } = reads();
    // computeTotal spans lines 3-7.
    expect(contextOf(await read({ offset: 4 }))).toContain(ROW);
    expect(contextOf(await read({ limit: 5 }))).toContain(ROW);
    expect(contextOf(await read({ offset: 1, limit: 5 }))).toContain(ROW);
    expect(contextOf(await read({ offset: 1, limit: 3 }))).toContain(ROW);
    expect(await read({ offset: 1, limit: 2 })).toEqual({ continue: true });
    expect(await read({ offset: 2 })).toEqual({ continue: true });
    expect(await read({ limit: 2 })).toEqual({ continue: true });
  });

  test("an offset or limit that is not a number is ignored", async () => {
    const { read } = reads();
    expect(contextOf(await read({ offset: "20", limit: 100 }))).toContain(ROW);
    expect(await read({ offset: 1, limit: "5" })).toEqual({ continue: true });
  });

  test("a Read without a file path reads nothing, and a whole file is read whole", async () => {
    const { event, workspace } = reads();
    for (const tool_input of [{ file_path: 5, offset: 1, limit: 9 }, {}]) {
      expect(
        await event({
          hook_event_name: "PreToolUse",
          tool_name: "Read",
          tool_input,
        }),
      ).toEqual({ continue: true });
    }
    expect(
      contextOf(
        await event({
          hook_event_name: "PreToolUse",
          tool_name: "Read",
          tool_input: { file_path: path.join(workspace, "src/checkout.ts") },
        }),
      ),
    ).toContain(ROW);
  });

  test("a search is case sensitive unless it says otherwise, and takes only a text glob", async () => {
    const { event } = reads();
    const grep = (tool_input: Record<string, unknown>) =>
      event({ hook_event_name: "PreToolUse", tool_name: "Grep", tool_input });
    expect(await grep({ pattern: "MATH.ROUND" })).toEqual({ continue: true });
    expect(await grep({ pattern: "MATH.ROUND", "-i": "yes" })).toEqual({
      continue: true,
    });
    expect(
      contextOf(await grep({ pattern: "round", glob: ["*.js"] })),
    ).toContain(ROW);
    expect(await grep({ path: "nowhere" })).toEqual({ continue: true });
  });

  test("a call from a subdirectory reads relative to it, and only source files are described", async () => {
    const { event } = reads();
    const from = path.join(linkedWorkspace(), "src", "sub");
    const here = await runHook(
      {
        session_id: "sub",
        cwd: from,
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command: "cat ../checkout.ts" },
      },
      { pluginData: tempRoot("kibi-zcode-decisions-data-"), env: {} },
    );
    expect(contextOf(here)).toContain(ROW);
    expect(
      await event({
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command: "cat src/checkout.test.ts" },
      }),
    ).toEqual({ continue: true });
  });

  test("a read that puts no requirement in view has no rows, and a read with rows is told apart in the action", async () => {
    const workspace = linkedWorkspace();
    const { event, pluginData, queued } = telemetrySession(workspace);
    const trace: { action?: string } = {};
    expect(
      readRows(
        workspace,
        pluginData,
        {
          event: "PreToolUse",
          toolName: "Bash",
          toolInput: { command: "cat src/sub/keep.txt" },
          sessionId: "none",
        } as Parameters<typeof readRows>[2],
        trace,
      ),
    ).toBeUndefined();
    expect(trace).toEqual({});
    // A call that names nothing readable reads nothing, and says so quietly.
    for (const [toolName, toolInput] of [
      ["Read", { file_path: 5, offset: 1, limit: 9 }],
      ["Read", {}],
      ["Grep", {}],
      ["Grep", { pattern: "round", path: "nowhere" }],
    ] as const) {
      expect(
        readRows(
          workspace,
          pluginData,
          {
            event: "PreToolUse",
            toolName,
            toolInput,
            sessionId: "none",
          } as Parameters<typeof readRows>[2],
          trace,
        ),
      ).toBeUndefined();
    }
    await event({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "cat src/checkout.ts" },
    });
    expect(queued().map((row) => row.hook_action)).toEqual(["read_snippet"]);
  });
});

describe("ZCode session start and prompts", () => {
  test("a session start in a checkout with its hooks gives the brief alone", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    expect(await event({ hook_event_name: "SessionStart" }, "start-1")).toEqual(
      {
        continue: true,
        hookSpecificOutput: {
          hookEventName: "SessionStart",
          additionalContext: SESSION_START_CONTEXT,
        },
      },
    );
  });

  test("a prompt that only restates a current requirement states no rule", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    expect(
      await event({
        hook_event_name: "UserPromptSubmit",
        prompt: "Totals must round half up to two decimals.",
      }),
    ).toEqual({ continue: true });
    const rule = await event({
      hook_event_name: "UserPromptSubmit",
      prompt: "Totals must never round at all.",
    });
    expect(contextOf(rule)).toStartWith(rulePromptNote("must", undefined));
    expect(queued().map((row) => row.hook_action)).toEqual([
      "prompt_silent",
      "prompt_rule_note",
    ]);
  });
});
