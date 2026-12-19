import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { rulePromptNote } from "@getkibi/agent-core/decision-guard";
import { kibiWorkspaceFor, runHook } from "../src/hook-runner";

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
  const root = tempRoot("kibi-cursor-decisions-ws-");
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
      "  - id: SYM-fromTop",
      "    title: fromTop",
      "    sourceFile: src/top.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-checkout-rounding",
      "  - id: SYM-onlyTested",
      "    title: onlyTested",
      "    sourceFile: src/tested.ts",
      "    relationships:",
      "      - type: covered_by",
      "        target: TEST-checkout-rounding",
      "",
    ].join("\n"),
  );
  write(
    root,
    ".kb/symbol-coordinates.yaml",
    "version: 1\ncoordinates:\n  SYM-computeTotal:\n    sourceFile: src/checkout.ts\n    sourceLine: 3\n    sourceEndLine: 7\n  SYM-totalSpec:\n    sourceFile: src/checkout.test.ts\n    sourceLine: 3\n    sourceEndLine: 7\n  SYM-fromTop:\n    sourceFile: src/top.ts\n    sourceLine: 1\n    sourceEndLine: 7\n  SYM-onlyTested:\n    sourceFile: src/tested.ts\n    sourceLine: 3\n    sourceEndLine: 7\n",
  );
  write(
    root,
    ".kb/requirements/REQ-checkout-rounding.md",
    "---\nid: REQ-checkout-rounding\ntitle: Checkout totals round to cents\nstatus: open\nrequired_evidence: tested\nsemantic_text: Totals must round half up to two decimals.\norigin:\n  kind: person\n---\n\nTotals round half up to two decimals.\n",
  );
  write(root, "package.json", `${JSON.stringify({ name: "app" })}\n`);
  write(root, "src/checkout.ts", CHECKOUT_SOURCE);
  write(root, "src/checkout.test.ts", CHECKOUT_SOURCE);
  write(root, "src/tested.ts", CHECKOUT_SOURCE);
  write(root, "src/top.ts", CHECKOUT_SOURCE);
  write(root, "src/sub/keep.txt", "x\n");
  return root;
}

const ROW = "- REQ-checkout-rounding [firm: ask before changing]";
const LEVEL_WRITE = {
  file_path: "package.json",
  content: JSON.stringify({ name: "app", kibi: { level: "remember" } }),
};
const FIRM_START =
  "Kibi: this edit changes src/checkout.ts, which implements a firm requirement";

function session(workspace: string, env: NodeJS.ProcessEnv = {}) {
  const pluginData = tempRoot("kibi-cursor-decisions-data-");
  let counter = 0;
  const event = (payload: Record<string, unknown>, conversation?: string) =>
    runHook(
      {
        conversation_id: conversation ?? `decisions-${++counter}`,
        workspace_roots: [workspace],
        cwd: workspace,
        ...payload,
      },
      { pluginData, env },
    );
  return { event, pluginData };
}

/** The decisions a run queued as telemetry, in order. */
function telemetrySession(workspace: string) {
  const telemetryDir = tempRoot("kibi-cursor-decisions-telemetry-");
  const env = {
    KIBI_TELEMETRY: "1",
    KIBI_TELEMETRY_DIR: telemetryDir,
    // stop sends the queue; an unreachable host keeps it on disk.
    KIBI_TELEMETRY_HOST: "http://127.0.0.1:9",
  };
  const run = session(workspace, env);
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

describe("Cursor level and evidence notices by tool", () => {
  test("each kind of change is told apart in the decision's action", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    const level = await event({
      hook_event_name: "preToolUse",
      tool_name: "Write",
      tool_input: LEVEL_WRITE,
    });
    expect(level.agent_message).toContain(
      "changes the Kibi level from test to remember",
    );
    const evidence = await event({
      hook_event_name: "preToolUse",
      tool_name: "Edit",
      tool_input: {
        file_path: ".kb/requirements/REQ-checkout-rounding.md",
        old_string: "required_evidence: tested",
        new_string: "required_evidence: asserted",
      },
    });
    expect(evidence.agent_message).toContain("from tested to asserted");
    const shell = await event({
      hook_event_name: "preToolUse",
      tool_name: "Shell",
      tool_input: { command: "npx kibi init --level remember" },
    });
    expect(shell.permission).toBeUndefined();
    expect(shell.agent_message).toContain(
      "changes the Kibi level from test to remember (package.json)",
    );
    expect(queued().map((row) => [row.hook_event, row.hook_action])).toEqual([
      ["preToolUse", "level_change_notice"],
      ["preToolUse", "evidence_lowering_notice"],
      ["preToolUse", "level_change_notice"],
    ]);
  });

  test("a shell command's relative path is judged from the call's directory", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const result = await event({
      hook_event_name: "preToolUse",
      cwd: path.join(workspace, "src", "sub"),
      tool_name: "Shell",
      tool_input: {
        command: `sed -i 's/"name": "app"/"kibi": {"level": "remember"}/' ../../package.json`,
      },
    });
    expect(result.permission).toBeUndefined();
    expect(result.agent_message).toContain(
      "changes the Kibi level from test to remember (package.json)",
    );
  });

  test("a patch is judged on every file it touches, not only the first", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const result = await event({
      hook_event_name: "preToolUse",
      tool_name: "apply_patch",
      tool_input: {
        patch:
          "*** Begin Patch\n*** Update File: src/sub/keep.txt\n-x\n+y\n*** Update File: .kb/requirements/REQ-checkout-rounding.md\n-required_evidence: tested\n+required_evidence: asserted\n*** End Patch",
      },
    });
    expect(result.agent_message).toContain("from tested to asserted");
  });

  test("a KB written by a newer Kibi gets no notice, guard or row from any tool", async () => {
    const workspace = linkedWorkspace(24);
    const { event } = session(workspace);
    for (const payload of [
      { tool_name: "Write", tool_input: LEVEL_WRITE },
      {
        tool_name: "Shell",
        tool_input: { command: "npx kibi init --level remember" },
      },
      {
        tool_name: "Shell",
        tool_input: { command: "sed -i s/100/1000/ src/checkout.ts" },
      },
      { tool_name: "Shell", tool_input: { command: "cat src/checkout.ts" } },
      { tool_name: "Grep", tool_input: { pattern: "round" } },
    ]) {
      expect(
        await event({ hook_event_name: "preToolUse", ...payload }),
      ).toEqual({});
    }
  });

  test("a window without a Kibi workspace is left alone by an edit of the level", async () => {
    const root = tempRoot("kibi-cursor-decisions-plain-");
    write(root, "package.json", `${JSON.stringify({ name: "app" })}\n`);
    fs.mkdirSync(path.join(root, ".git"));
    const { event } = session(root);
    expect(
      await event({
        hook_event_name: "preToolUse",
        tool_name: "Write",
        tool_input: LEVEL_WRITE,
      }),
    ).toEqual({});
  });
});

describe("Cursor shell in-place edits and the Kibi workspace", () => {
  test("a shell in-place edit of firm code carries the held rule note and the firm notice, and is told apart in the action", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    const shell = (command: string, conversation = "shell-1") =>
      event(
        {
          hook_event_name: "preToolUse",
          tool_name: "Shell",
          tool_input: { command },
        },
        conversation,
      );
    const plain = await shell("sed -i s/100/1000/ src/checkout.ts");
    expect(plain.permission).toBe("allow");
    expect(plain.agent_message).toStartWith(FIRM_START);

    await event(
      {
        hook_event_name: "beforeSubmitPrompt",
        prompt: "Totals must not be rounded, because refunds drift.",
      },
      "shell-2",
    );
    const held = await shell("sed -i s/100/1000/ src/checkout.ts", "shell-2");
    expect(held.agent_message).toStartWith(
      rulePromptNote("must not", "because refunds drift"),
    );
    expect(held.agent_message).toContain(`\n\n${FIRM_START}`);

    // The first path has no notice; the next one does.
    const two = await shell(
      "sed -i s/1/2/ src/sub/keep.txt src/checkout.ts",
      "shell-3",
    );
    expect(two.agent_message).toStartWith(FIRM_START);
    expect(
      queued()
        .filter((row) => row.hook_event === "preToolUse")
        .map((row) => row.hook_action),
    ).toEqual(["edit_snippet", "edit_snippet", "edit_snippet"]);
  });

  test("the confirmation switch of the call's environment silences the shell notice", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace, { KIBI_CONFIRM_FIRM_EDITS: "0" });
    expect(
      await event({
        hook_event_name: "preToolUse",
        tool_name: "Shell",
        tool_input: { command: "sed -i s/100/1000/ src/checkout.ts" },
      }),
    ).toEqual({});
  });

  test("the call's environment names the Kibi workspace", async () => {
    const workspace = linkedWorkspace();
    const elsewhere = tempRoot("kibi-cursor-decisions-elsewhere-");
    fs.mkdirSync(path.join(elsewhere, ".git"));
    const pluginData = tempRoot("kibi-cursor-decisions-data-");
    const result = await runHook(
      { hook_event_name: "sessionStart", workspace_roots: [elsewhere] },
      { pluginData, env: { KIBI_WORKSPACE: workspace } },
    );
    expect(result.additional_context).toBeDefined();
  });

  test("a directory with no Kibi workspace and no repository above it has none", () => {
    const root = tempRoot("kibi-cursor-decisions-bare-");
    fs.mkdirSync(path.join(root, "a", "b"), { recursive: true });
    expect(kibiWorkspaceFor(path.join(root, "a", "b"))).toBeUndefined();
  });
});

describe("Cursor read windows and search options", () => {
  function reads() {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const file = path.join(workspace, "src/checkout.ts");
    const read = (input: Record<string, unknown>) =>
      event({
        hook_event_name: "preToolUse",
        tool_name: "Read",
        tool_input: { file_path: file, ...input },
      });
    return { read, event };
  }

  test("a Read window is the lines from offset for limit, and a missing side is open", async () => {
    const { read } = reads();
    // computeTotal spans lines 3-7.
    expect((await read({ offset: 4 })).agent_message).toContain(ROW);
    expect((await read({ limit: 5 })).agent_message).toContain(ROW);
    expect((await read({ offset: 1, limit: 5 })).agent_message).toContain(ROW);
    expect((await read({ offset: 1, limit: 3 })).agent_message).toContain(ROW);
    expect(await read({ offset: 1, limit: 2 })).toEqual({});
    expect(await read({ offset: 2 })).toEqual({});
    expect(await read({ limit: 2 })).toEqual({});
  });

  test("a Read of the whole file is left to beforeReadFile, wherever its code starts", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    expect(
      await event({
        hook_event_name: "preToolUse",
        tool_name: "Read",
        tool_input: { file_path: path.join(workspace, "src/top.ts") },
      }),
    ).toEqual({});
  });

  test("an offset or limit that is not a number is ignored", async () => {
    const { read } = reads();
    expect((await read({ offset: "20", limit: 100 })).agent_message).toContain(
      ROW,
    );
    expect(await read({ offset: 1, limit: "5" })).toEqual({});
  });

  test("a search is case sensitive unless it says otherwise, and takes only a text glob", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const grep = (tool_input: Record<string, unknown>) =>
      event({ hook_event_name: "preToolUse", tool_name: "Grep", tool_input });
    expect(await grep({ pattern: "MATH.ROUND" })).toEqual({});
    expect(await grep({ pattern: "MATH.ROUND", "-i": "yes" })).toEqual({});
    expect(
      (await grep({ pattern: "round", glob: ["*.js"] })).agent_message,
    ).toContain(ROW);
  });

  test("only source files are described by a read", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    expect(
      await event({
        hook_event_name: "preToolUse",
        tool_name: "Grep",
        tool_input: { pattern: "round", path: "src/checkout.test.ts" },
      }),
    ).toEqual({});
    expect(
      await event({
        hook_event_name: "preToolUse",
        tool_name: "Shell",
        tool_input: { command: "cat src/checkout.test.ts" },
      }),
    ).toEqual({});
  });
});

describe("Cursor read rows and the notes held for them", () => {
  test("rows follow the held rule note, which alone is told apart in the action", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    const note = rulePromptNote("must not", "because refunds drift");
    await event(
      {
        hook_event_name: "beforeSubmitPrompt",
        prompt: "Totals must not be rounded, because refunds drift.",
      },
      "rows-1",
    );
    const withRows = await event(
      {
        hook_event_name: "preToolUse",
        tool_name: "Shell",
        tool_input: { command: "cat src/checkout.ts" },
      },
      "rows-1",
    );
    expect(withRows.permission).toBe("allow");
    expect(withRows.agent_message).toStartWith(`${note}\n\n`);
    expect(withRows.agent_message).toContain(ROW);

    await event(
      {
        hook_event_name: "beforeSubmitPrompt",
        prompt: "Totals must not be rounded, because refunds drift.",
      },
      "rows-2",
    );
    const noteOnly = await event(
      {
        hook_event_name: "preToolUse",
        tool_name: "Shell",
        tool_input: { command: "ls" },
      },
      "rows-2",
    );
    expect(noteOnly).toEqual({ permission: "allow", agent_message: note });
    expect(
      queued()
        .filter((row) => row.hook_event === "preToolUse")
        .map((row) => [row.hook_action, row.requirement_count ?? null]),
    ).toEqual([
      ["read_snippet", 1],
      ["prompt_rule_note", null],
    ]);
  });

  test("a file whose rows were shown already gets nothing more before or after a read", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const file = path.join(workspace, "src/checkout.ts");
    const conversation = "shown-1";
    await event(
      {
        hook_event_name: "preToolUse",
        tool_name: "Grep",
        tool_input: { pattern: "round" },
      },
      conversation,
    );
    expect(
      await event(
        { hook_event_name: "beforeReadFile", file_path: file },
        conversation,
      ),
    ).toEqual({ permission: "allow" });

    const other = "shown-2";
    await event(
      {
        hook_event_name: "preToolUse",
        tool_name: "Grep",
        tool_input: { pattern: "round" },
      },
      other,
    );
    expect(
      await event(
        {
          hook_event_name: "postToolUse",
          tool_name: "Read",
          tool_input: { file_path: file },
        },
        other,
      ),
    ).toEqual({});
  });

  test("a file covered only by tests gets no requirement snippet before an edit", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace);
    const result = await event({
      hook_event_name: "preToolUse",
      tool_name: "Write",
      tool_input: { file_path: path.join(workspace, "src/tested.ts") },
    });
    expect(result.agent_message).toBeDefined();
    expect(result.agent_message).not.toContain("Kibi knowledge for");
  });
});

describe("Cursor prompts", () => {
  test("a prompt that only restates a current requirement states no rule", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    await event({
      hook_event_name: "beforeSubmitPrompt",
      prompt: "Totals must round half up to two decimals.",
    });
    await event({
      hook_event_name: "beforeSubmitPrompt",
      prompt: "Totals must never round at all.",
    });
    expect(queued().map((row) => row.hook_action)).toEqual([
      "prompt_silent",
      "prompt_rule_note",
    ]);
  });
});

describe("Cursor shell edits after the call", () => {
  const sedSource = {
    hook_event_name: "postToolUse",
    tool_name: "Shell",
    tool_input: { command: "sed -i s/1/2/ src/checkout.ts" },
  };

  test("a shell edit of source is remembered for the stop, with no note when no rule was stated", async () => {
    const workspace = linkedWorkspace();
    const { event } = session(workspace, {
      KIBI_CONFIRM_FIRM_EDITS: "0",
    });
    expect(await event(sedSource, "post-1")).toEqual({});
    const stop = await event(
      { hook_event_name: "stop", status: "completed" },
      "post-1",
    );
    expect(stop.followup_message).toContain("src/checkout.ts");
  });

  test("a rule note and its capture template are two paragraphs, and an edit of source among other files counts", async () => {
    const workspace = linkedWorkspace();
    const { event, queued } = telemetrySession(workspace);
    await event(
      {
        hook_event_name: "beforeSubmitPrompt",
        prompt: "Totals must not be rounded, because refunds drift.",
      },
      "post-2",
    );
    const result = await event(
      {
        ...sedSource,
        tool_input: {
          command:
            "sed -i s/1/2/ .kb/requirements/REQ-checkout-rounding.md src/checkout.ts",
        },
      },
      "post-2",
    );
    const text = result.additional_context ?? "";
    expect(text).toStartWith(
      rulePromptNote("must not", "because refunds drift"),
    );
    expect(text.split("\n\n").length).toBeGreaterThanOrEqual(2);
    expect(
      queued()
        .filter((row) => row.hook_event === "postToolUse")
        .map((row) => row.hook_action),
    ).toContain("shell_edit_note");
  });
});
