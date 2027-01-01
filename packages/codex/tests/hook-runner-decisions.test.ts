import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  codeContradictionPath,
  serializeCodeContradiction,
} from "@getkibi/agent-core/code-contradictions";
import {
  captureReminder,
  rulePromptNote,
} from "@getkibi/agent-core/decision-guard";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import {
  type HookResult,
  guardedNotice,
  runHook,
  shellReadRows,
} from "../src/hook-runner";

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
function linkedWorkspace(schemaVersion?: number): string {
  const root = tempRoot("kibi-codex-decisions-ws-");
  fs.mkdirSync(path.join(root, ".git"));
  write(
    root,
    ".kb/manifest.json",
    schemaVersion === undefined
      ? "{}"
      : JSON.stringify({ manifestVersion: 1, schemaVersion }),
  );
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
  write(root, "src/guard.ts", "export const guard = () => true;\n");
  write(root, "src/sub/keep.txt", "x\n");
  return root;
}

const ROW = "- REQ-checkout-rounding [firm: ask before changing]";
const FIRM_START =
  "Kibi: this edit changes src/checkout.ts, which implements a firm requirement";
const FLOOR_PATCH = [
  "*** Begin Patch",
  "*** Update File: .kb/requirements/REQ-checkout-rounding.md",
  "@@",
  "-required_evidence: tested",
  "+required_evidence: asserted",
  "*** End Patch",
].join("\n");
const LEVEL_PATCH = [
  "*** Begin Patch",
  "*** Update File: package.json",
  "@@",
  '-{"name":"app"}',
  '+{"name":"app","kibi":{"level":"remember"}}',
  "*** End Patch",
].join("\n");

function contextOf(result: HookResult): string {
  const specific = result.hookSpecificOutput;
  if (specific && "permissionDecisionReason" in specific) {
    return specific.permissionDecisionReason;
  }
  return specific && "additionalContext" in specific
    ? specific.additionalContext
    : "";
}

function session(workspace: string, env: NodeJS.ProcessEnv = {}) {
  const pluginData = tempRoot("kibi-codex-decisions-data-");
  const event = (payload: Record<string, unknown>, sessionId = "decisions") =>
    runHook(
      { session_id: sessionId, cwd: workspace, ...payload },
      { pluginData, env },
    );
  return { event, pluginData };
}

/** The decisions a run queued as telemetry, in order. */
function telemetrySession(workspace: string) {
  const telemetryDir = tempRoot("kibi-codex-decisions-telemetry-");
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

describe("Codex level and evidence notices by tool", () => {
  test("each kind of change is told apart in the decision's action", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    const level = await event({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: { command: LEVEL_PATCH },
    });
    expect(contextOf(level)).toContain(
      "changes the Kibi level from test to remember",
    );
    const evidence = await event({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: { command: FLOOR_PATCH },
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
    const call = await event({
      hook_event_name: "PreToolUse",
      tool_name: "mcp__kibi__kb_upsert",
      tool_input: {
        type: "req",
        id: "REQ-checkout-rounding",
        properties: { required_evidence: "asserted" },
      },
    });
    expect(contextOf(call)).toContain("from tested to asserted");
    expect(queued().map((row) => [row.hook_event, row.hook_action])).toEqual([
      ["PreToolUse", "level_change_notice"],
      ["PreToolUse", "evidence_lowering_notice"],
      ["PreToolUse", "level_change_notice"],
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

  test("a patch is judged on every file it touches, not only the first", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const result = await event({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: {
        command: [
          "*** Begin Patch",
          "*** Update File: src/sub/keep.txt",
          "@@",
          "-x",
          "+y",
          FLOOR_PATCH.split("\n").slice(1).join("\n"),
        ].join("\n"),
      },
    });
    expect(contextOf(result)).toContain("from tested to asserted");
  });

  test("a notice with no change to name is nothing, and a Kibi call and a .kb patch keep their shape", async () => {
    const workspace = linkedWorkspace();
    const unchanged = guardedNotice(
      workspace,
      {
        event: "PreToolUse",
        toolName: "Bash",
        toolInput: { command: "kibi init --level test" },
      } as Parameters<typeof guardedNotice>[1],
      {},
    );
    expect(unchanged).toBeUndefined();
    const { event } = session(workspace);
    const call = await event({
      hook_event_name: "PreToolUse",
      tool_name: "mcp__kibi__kb_upsert",
      tool_input: {
        type: "req",
        id: "REQ-checkout-rounding",
        properties: { required_evidence: "asserted" },
      },
    });
    expect(call).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        additionalContext: expect.stringContaining("from tested to asserted"),
      },
    });
    const patch = await event({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: { command: FLOOR_PATCH },
    });
    expect(patch).toEqual({
      continue: true,
      systemMessage: expect.stringContaining(".kb"),
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        additionalContext: expect.stringContaining("from tested to asserted"),
      },
    });
  });

  test("a notice for the level leads the firm notice of code edited with it", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const result = await event({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: {
        command: [
          LEVEL_PATCH.split("\n").slice(0, -1).join("\n"),
          "*** Update File: src/checkout.ts",
          "@@",
          "-  return Math.round(total * 100) / 100;",
          "+  return total;",
          "*** End Patch",
        ].join("\n"),
      },
    });
    expect(result.hookSpecificOutput).toMatchObject({
      permissionDecision: "deny",
    });
    expect(contextOf(result)).toStartWith(
      "Kibi: this change changes the Kibi level from test to remember (package.json).",
    );
    expect(contextOf(result)).toContain(
      "the check.\n\nKibi: this edit changes computeTotal in src/checkout.ts",
    );
  });

  test("a KB written by a newer Kibi gets no notice, guard or row from any tool", async () => {
    const workspace = linkedWorkspace(25);
    const { event } = session(workspace);
    for (const payload of [
      { tool_name: "apply_patch", tool_input: { command: LEVEL_PATCH } },
      {
        tool_name: "Bash",
        tool_input: { command: "sed -i s/100/1000/ src/checkout.ts" },
      },
      { tool_name: "Bash", tool_input: { command: "cat src/checkout.ts" } },
    ]) {
      expect(
        await event({ hook_event_name: "PreToolUse", ...payload }),
      ).toEqual({ continue: true });
    }
  });
});

describe("Codex shell reads and in-place edits", () => {
  test("a shell read names the requirement of the code in view, told apart in the action", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    const read = await event({
      hook_event_name: "PreToolUse",
      cwd: path.join(workspace, "src", "sub"),
      tool_name: "Bash",
      tool_input: { command: "cat ../checkout.ts" },
    });
    expect(contextOf(read)).toContain(ROW);
    expect(queued().map((row) => row.hook_action)).toEqual(["read_snippet"]);
  });

  test("only source files are described by a read", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    expect(
      await event({
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command: "cat src/checkout.test.ts" },
      }),
    ).toEqual({ continue: true });
  });

  test("a shell read that puts no requirement in view has no rows", () => {
    const workspace = linkedWorkspace();
    const { pluginData } = session(workspace);
    const trace: { action?: string } = {};
    for (const command of ["ls", "cat src/sub/keep.txt"]) {
      expect(
        shellReadRows(
          workspace,
          pluginData,
          {
            event: "PreToolUse",
            toolName: "Bash",
            toolInput: { command },
            sessionId: "none",
          } as Parameters<typeof shellReadRows>[2],
          trace,
        ),
      ).toBeUndefined();
    }
    expect(trace).toEqual({});
  });

  for (const [name, command] of [
    [
      "a shell patch",
      "apply_patch <<'EOF'\n*** Begin Patch\n*** Update File: src/checkout.ts\n@@\n-100\n+1000\n*** End Patch\nEOF",
    ],
    ["git rm", "git rm src/checkout.ts"],
  ] as const) {
    test(`${name} of firm code holds the call once`, async () => {
      const { event } = session(linkedWorkspace());
      const call = {
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command },
      };
      const held = await event(call);
      expect(held.hookSpecificOutput).toMatchObject({
        permissionDecision: "deny",
      });
      expect((await event(call)).hookSpecificOutput ?? {}).not.toMatchObject({
        permissionDecision: "deny",
      });
    });
  }

  test("untracking a file of firm code with git rm --cached is not an edit", async () => {
    const { event } = session(linkedWorkspace());
    const untracked = await event({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command: "git rm --cached src/checkout.ts" },
    });
    expect(untracked.hookSpecificOutput ?? {}).not.toMatchObject({
      permissionDecision: "deny",
    });
  });

  test("a shell in-place edit of firm code holds the call once with the firm notice, from the call's directory", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const subdirectory = path.join(workspace, "src", "sub");
    const held = await event({
      hook_event_name: "PreToolUse",
      cwd: subdirectory,
      tool_name: "Bash",
      tool_input: { command: "sed -i s/100/1000/ ../checkout.ts" },
    });
    expect(held.hookSpecificOutput).toMatchObject({
      permissionDecision: "deny",
    });
    expect(contextOf(held)).toStartWith(FIRM_START);
  });

  test("a shell edit of a file outside the workspace does not hide the firm notice of one inside", async () => {
    const workspace = linkedWorkspace();
    const outside = tempRoot("kibi-codex-decisions-outside-");
    write(outside, "other.txt", "x\n");
    const { event } = session(workspace);
    const held = await event({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: {
        command: `sed -i s/x/y/ ${path.join(outside, "other.txt")} src/checkout.ts`,
      },
    });
    expect(contextOf(held)).toStartWith(FIRM_START);
  });

  test("the call's environment can silence the firm notice", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace, { KIBI_CONFIRM_FIRM_EDITS: "0" });
    expect(
      await event({
        hook_event_name: "PreToolUse",
        tool_name: "Bash",
        tool_input: { command: "sed -i s/100/1000/ src/checkout.ts" },
      }),
    ).toEqual({ continue: true });
  });
});

describe("Codex shell edits after the call", () => {
  const post = (command: string, cwd?: string) => ({
    hook_event_name: "PostToolUse",
    ...(cwd === undefined ? {} : { cwd }),
    tool_name: "Bash",
    tool_input: { command },
  });
  const stop = { hook_event_name: "Stop", stop_hook_active: false };

  test("a shell edit by a path relative to the call's directory counts as an edit of that file", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    await event(
      post("sed -i s/true/false/ ../guard.ts", path.join(workspace, "src/sub")),
    );
    expect((await event(stop)).reason).toContain("src/guard.ts");
  });

  test("a shell edit of a file outside the workspace is not tracked", async () => {
    const workspace = linkedWorkspace();
    const outside = tempRoot("kibi-codex-decisions-outside-");
    write(outside, "other.txt", "x\n");
    const { event } = session(workspace);
    expect(
      await event(post(`sed -i s/x/y/ ${path.join(outside, "other.txt")}`)),
    ).toEqual({ continue: true });
    expect((await event(stop)).reason ?? "").not.toContain("other.txt");
  });

  test("a call that is not an edit does not make its path an edit of source", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "Read",
      tool_input: { file_path: "src/guard.ts" },
    });
    expect((await event(stop)).reason ?? "").not.toContain(
      "recorded nothing in the knowledge base",
    );
  });
});

describe("Codex prompts", () => {
  test("a prompt that only restates a current requirement states no rule", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    const restated = await event({
      hook_event_name: "UserPromptSubmit",
      prompt: "Totals must round half up to two decimals.",
    });
    expect(restated).toEqual({ continue: true });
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

describe("the first stop after a source edit with a contradiction open", () => {
  test("is the waiting note, then the capture reminder, and nothing else", async () => {
    const statement = "Totals must round half up to two decimals.";
    const run = async (contradicted: boolean) => {
      const workspace = linkedWorkspace();
      if (contradicted)
        write(
          workspace,
          codeContradictionPath(
            "REQ-checkout-rounding",
            "src/checkout.ts",
            "computeTotal",
          ) as string,
          serializeCodeContradiction({
            version: 1,
            requirementId: "REQ-checkout-rounding",
            sourceFile: "src/checkout.ts",
            symbol: "computeTotal",
            note: "Rounds half to even.",
            statementHash: firmEditStatementHash(statement),
            codeHash: "sha256:x",
            startLine: 3,
            endLine: 7,
            recordedAt: "2026-01-01",
          }),
        );
      const { event } = session(workspace);
      await event({
        hook_event_name: "PostToolUse",
        tool_name: "Bash",
        tool_input: { command: "sed -i s/true/false/ src/guard.ts" },
      });
      const stopped = await event({ hook_event_name: "Stop" });
      return (stopped.reason ?? "").split("\n");
    };
    const alone = await run(false);
    expect(alone[0]).toBe(captureReminder(undefined).split("\n")[0] as string);
    const both = await run(true);
    expect(both[0]).toStartWith("Kibi: the person has not decided something");
    expect(both.slice(-alone.length)).toEqual(alone);
    expect(both.slice(0, -alone.length).filter((line) => line === "")).toEqual(
      [],
    );
    expect(both.join("\n")).not.toContain("Stryker");
    expect(alone.join("\n")).not.toContain("Stryker");
  });
});
