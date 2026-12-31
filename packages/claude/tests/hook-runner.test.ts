import { afterEach, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  FIRM_EDIT_RECEIPT_VERSION,
  type FirmEditCode,
  firmEditCode,
  firmEditReceiptPath,
  firmEditStatementHash,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";

import {
  CONFIRM_FIRM_EDITS_ENV,
  type HookOutput,
  runHook,
} from "../src/hook-runner";
import { sessionDir, workspaceDataDir } from "../src/session-state";
import {
  MAX_SNIPPET_CHARS,
  captureReminder,
  ruleCaptureTemplate,
} from "../src/snippets";
import {
  CHECKOUT_SOURCE,
  COORDINATES_YAML,
  type Fixture,
  cleanupTempDirs,
  createKibiWorkspace,
  snapshotTree,
  tempDir,
  write,
} from "./fixture";

afterEach(cleanupTempDirs);

/** Turns the fixture into a real git work tree with everything committed. */
function commitAll(fixture: Fixture): void {
  fs.rmSync(path.join(fixture.root, ".git"), { recursive: true });
  const git = (...args: string[]) => {
    const result = spawnSync("git", args, {
      cwd: fixture.root,
      encoding: "utf8",
    });
    expect(result.status, result.stderr).toBe(0);
  };
  write(fixture.root, ".gitignore", ".kb/usage.log\n");
  git("init", "-q");
  git("add", "-A");
  git(
    "-c",
    "user.email=dev@example.test",
    "-c",
    "user.name=Dev",
    "commit",
    "-qm",
    "fixture",
  );
}
/** Relationship shard holding a `from` id's records, as the Kibi writer names it. */
function shardOf(entityId: string): string {
  return createHash("sha256").update(entityId).digest("hex").slice(0, 2);
}

/** Keys Claude Code accepts on these events' hook output. */
const ALLOWED_TOP_LEVEL = new Set(["hookSpecificOutput"]);
const ALLOWED_SPECIFIC = new Set(["hookEventName", "additionalContext"]);

function contextOf(output: HookOutput, event: string): string | undefined {
  for (const key of Object.keys(output)) {
    expect(ALLOWED_TOP_LEVEL.has(key), `unexpected key ${key}`).toBe(true);
  }
  const specific = output.hookSpecificOutput;
  if (!specific) return undefined;
  for (const key of Object.keys(specific)) {
    expect(ALLOWED_SPECIFIC.has(key), `unexpected key ${key}`).toBe(true);
  }
  expect(specific.hookEventName).toBe(event as never);
  // Context events always carry text; only the workspace stamp omits it.
  const text = specific.additionalContext ?? "";
  expect(text.length).toBeGreaterThan(0);
  expect(text.length).toBeLessThanOrEqual(MAX_SNIPPET_CHARS);
  return text;
}

/**
 * The fixture's requirements are firm (no agent origin), so edit snippets
 * are tested with the firm-edit confirmation off; its own tests turn it on.
 */
const NO_FIRM_CONFIRM = { [CONFIRM_FIRM_EDITS_ENV]: "0" };

function session(
  fixture: Fixture,
  sessionId = "s1",
  env: NodeJS.ProcessEnv = NO_FIRM_CONFIRM,
) {
  // An explicit env keeps a developer's own telemetry opt-in out of the run.
  const call = (payload: Record<string, unknown>) =>
    runHook(
      {
        session_id: sessionId,
        cwd: fixture.root,
        // Claude Code names every tool call.
        tool_use_id: "toolu_test",
        ...payload,
      },
      { pluginData: fixture.pluginData, env },
    );
  const pre = async (toolName: string, toolInput: Record<string, unknown>) =>
    contextOf(
      await call({
        hook_event_name: "PreToolUse",
        tool_name: toolName,
        tool_input: toolInput,
      }),
      "PreToolUse",
    );
  const post = (toolName: string, toolInput: Record<string, unknown>) =>
    call({
      hook_event_name: "PostToolUse",
      tool_name: toolName,
      tool_input: toolInput,
    });
  const stop = async (stopHookActive = false) =>
    contextOf(
      await call({
        hook_event_name: "Stop",
        stop_hook_active: stopHookActive,
      }),
      "Stop",
    );
  return { call, pre, post, stop };
}

describe("workspace opt-in", () => {
  test("every event is silent and stateless outside a Kibi workspace", async () => {
    const root = tempDir("kibi-claude-plain-");
    const pluginData = tempDir("kibi-claude-plain-data-");
    write(root, ".git/HEAD", "ref: refs/heads/main\n");
    write(root, "src/app.ts", "export const x = 1;\n");
    const events = [
      { hook_event_name: "SessionStart", source: "startup" },
      {
        hook_event_name: "PreToolUse",
        tool_name: "Read",
        tool_input: { file_path: path.join(root, "src/app.ts") },
      },
      {
        hook_event_name: "PreToolUse",
        tool_name: "Grep",
        tool_input: { pattern: "x" },
      },
      {
        hook_event_name: "PostToolUse",
        tool_name: "Edit",
        tool_input: { file_path: path.join(root, "src/app.ts") },
      },
      { hook_event_name: "Stop" },
    ];
    for (const event of events) {
      expect(
        await runHook({ session_id: "s", cwd: root, ...event }, { pluginData }),
      ).toEqual({});
    }
    expect(snapshotTree(pluginData)).toEqual([]);
  });
});

describe("session start", () => {
  test("summarizes the knowledge base and the operations", async () => {
    const fixture = createKibiWorkspace();
    const text = contextOf(
      await session(fixture).call({
        hook_event_name: "SessionStart",
        source: "startup",
      }),
      "SessionStart",
    );
    expect(text).toContain("the 1 linked source files");
    expect(text).toContain("is the person's decision");
    expect(text).toContain("kb_search");
    expect(text).toContain("kibi-usage");
  });
});

describe("pre-read snippets", () => {
  test("a linked file shows one row per current requirement, once", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    const text = await pre("Read", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
    });
    expect(text).toBe(
      [
        "Kibi requirements linked to the code in view:",
        "- REQ-checkout-rounding [firm: ask before changing]: Checkout totals round to cents — computeTotal; why: Finance reconciles every order to the cent",
        'These are the rules of the code in view, not every rule of the task: kb_search the task for the others. kb_query({id:"<id>", includeBody:true}) gives a requirement\'s full text and why it exists.',
      ].join("\n"),
    );
    // A superseded requirement no longer governs the code.
    expect(text).not.toContain("REQ-currency-display");

    expect(
      await pre("Read", {
        file_path: path.join(fixture.root, "src/checkout.ts"),
      }),
    ).toBeUndefined();
  });

  test("a read window names only the requirements of the symbol in view", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    // formatTotal implements only a superseded requirement.
    expect(
      await pre("Read", { file_path: "src/checkout.ts", offset: 9, limit: 3 }),
    ).toBeUndefined();
    const text = await pre("Read", {
      file_path: "src/checkout.ts",
      offset: 4,
      limit: 2,
    });
    expect(text?.split("\n")[1]).toBe(
      "- REQ-checkout-rounding [firm: ask before changing]: Checkout totals round to cents — computeTotal; why: Finance reconciles every order to the cent",
    );
  });

  test("unlinked, generated, and non-code files stay silent on read", async () => {
    const fixture = createKibiWorkspace();
    write(fixture.root, "dist/checkout.js", "x");
    write(fixture.root, "README.md", "x");
    const { pre } = session(fixture);
    for (const file of ["src/helper.ts", "dist/checkout.js", "README.md"]) {
      expect(await pre("Read", { file_path: file })).toBeUndefined();
    }
  });

  test("test code that implements no requirement stays silent", async () => {
    const fixture = createKibiWorkspace();
    const text = await session(fixture).pre("Read", {
      file_path: "tests/checkout.test.ts",
    });
    expect(text).toBeUndefined();
  });

  test("a file the agent already explored through Kibi stays silent", async () => {
    const fixture = createKibiWorkspace();
    const { pre, post } = session(fixture);
    await post("mcp__plugin_kibi-claude_kibi__kb_query", {
      sourceFile: "src/checkout.ts",
    });
    expect(await pre("Read", { file_path: "src/checkout.ts" })).toBeUndefined();
  });

  test("a file whose requirements were already opened stays silent", async () => {
    const fixture = createKibiWorkspace();
    const { pre, post } = session(fixture);
    await post("mcp__kibi__kb_query", { id: "REQ-checkout-rounding" });
    await post("mcp__kibi__kb_query", { id: "REQ-currency-display" });
    expect(await pre("Read", { file_path: "src/checkout.ts" })).toBeUndefined();
  });
});

describe("search and shell read rows", () => {
  const ROW =
    "- REQ-checkout-rounding [firm: ask before changing]: Checkout totals round to cents — computeTotal; why: Finance reconciles every order to the cent";

  test("a Grep whose matches fall in a linked symbol names its requirement and skips the tip", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    const text = await pre("Grep", { pattern: "MATH\\.ROUND", "-i": true });
    expect(text?.split("\n")[1]).toBe(ROW);
    // The tip would only repeat that the code is governed.
    expect(await pre("Grep", { pattern: "nothing-here" })).toBeUndefined();
  });

  test("a Grep limited by path and glob searches only those files", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    expect(await pre("Grep", { pattern: "total", glob: "*.js" })).toContain(
      "Kibi tip",
    );
    expect(
      await pre("Grep", { pattern: "total", path: "src/checkout.ts" }),
    ).toContain(ROW);
  });

  test("a Grep outside the workspace, without a pattern or matching nothing linked, gets no rows", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture, "g2");
    expect(
      await pre("Grep", { pattern: "total", path: os.tmpdir() }),
    ).toContain("Kibi tip");
    const other = session(fixture, "g3");
    expect(await other.pre("Grep", {})).toContain("Kibi tip");
    expect(
      await session(fixture, "g4").pre("Glob", { pattern: "**/*.ts" }),
    ).toContain("Kibi tip");
  });

  test("a shell range read focuses the rows; every named file is described", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    // formatTotal (lines 9-11) implements only a superseded requirement.
    expect(
      await pre("Bash", { command: "sed -n '9,11p' src/checkout.ts" }),
    ).toBeUndefined();
    const text = await pre("Bash", {
      command: "cat src/helper.ts src/checkout.ts",
    });
    expect(text).toContain(ROW);
  });

  test("a shell grep names the requirements of the symbols it matches", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    expect(
      await pre("Bash", { command: "grep -rn 'Math.round' src" }),
    ).toContain(ROW);
    expect(
      await session(fixture, "g5").pre("Bash", {
        command: "grep -rn toFixed src",
      }),
    ).toContain("Kibi tip");
  });
});

describe("pre-edit snippets", () => {
  test("a first edit names the edited symbol and the impact check", async () => {
    const fixture = createKibiWorkspace();
    const text = await session(fixture).pre("Edit", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
      old_string: "  return Math.round(total * 100) / 100;",
      new_string: "  return total;",
    });
    expect(text).toContain(
      "The edit is inside computeTotal, which implements REQ-checkout-rounding.",
    );
    expect(text).toContain('symbol:"computeTotal"');
    expect(text).toContain(
      'kb_check({changed:true, sourceFiles:["src/checkout.ts"]})',
    );
  });

  /** A second source file that imports the checkout module and owns a firm rule. */
  function addCheckoutConsumer(fixture: Fixture) {
    write(
      fixture.root,
      "src/report.ts",
      'import { computeTotal } from "./checkout.js";\nexport const report = computeTotal;\n',
    );
    write(
      fixture.root,
      ".kb/symbols.yaml",
      `${fs.readFileSync(path.join(fixture.root, ".kb/symbols.yaml"), "utf8")}  - id: SYM-report
    title: report
    sourceFile: src/report.ts
    relationships:
      - type: implements
        target: REQ-report-totals
`,
    );
    write(
      fixture.root,
      ".kb/requirements/REQ-report-totals.md",
      "---\nid: REQ-report-totals\ntitle: Reports show checkout totals unchanged\nstatus: open\n---\n\nReports repeat the checkout total.\n",
    );
  }

  test("a first edit also names the firm requirements of code that imports the file, once", async () => {
    const fixture = createKibiWorkspace();
    addCheckoutConsumer(fixture);
    const { pre, call } = session(fixture);
    const edit = {
      file_path: path.join(fixture.root, "src/checkout.ts"),
      old_string: "  return Math.round(total * 100) / 100;",
      new_string: "  return total;",
    };
    const text = await pre("Edit", edit);
    expect(text).toContain(
      "Downstream consumers with firm requirements:\n- REQ-report-totals [firm: ask before changing]: Reports show checkout totals unchanged — used by report (src/report.ts)",
    );
    // A second edit of the same file does not repeat the row.
    const again = await call({
      hook_event_name: "PreToolUse",
      tool_name: "Edit",
      tool_input: { ...edit, old_string: "  let total = 0;" },
    });
    expect(JSON.stringify(again)).not.toContain("REQ-report-totals");
  });

  test("a read of the file names the same consumer row, and the edit then leaves it out", async () => {
    const fixture = createKibiWorkspace();
    addCheckoutConsumer(fixture);
    const { pre } = session(fixture);
    const rows = await pre("Read", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
    });
    expect(rows).toContain(
      "- REQ-report-totals [firm: ask before changing]: Reports show checkout totals unchanged — used by report (report.ts)",
    );
    const text = await pre("Edit", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
      old_string: "  return Math.round(total * 100) / 100;",
      new_string: "  return total;",
    });
    expect(text).not.toContain("REQ-report-totals");
  });

  test("a first edit names what the owning requirement must keep true and why", async () => {
    const fixture = createKibiWorkspace();
    const text = await session(fixture).pre("Edit", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
      old_string: "  return Math.round(total * 100) / 100;",
      new_string: "  return total;",
    });
    expect(text).toContain(
      "REQ-checkout-rounding must keep true: Totals round half up to two decimals.",
    );
    expect(text).toContain(
      "Decision: ADR-money-as-decimal [firm: ask before changing]: Money is computed as decimal cents.",
    );
  });

  test("grounding stored only in relationship shards reaches the edit snippet", async () => {
    const fixture = createKibiWorkspace();
    write(
      fixture.root,
      ".kb/requirements/REQ-checkout-rounding.md",
      "---\nid: REQ-checkout-rounding\ntitle: Checkout totals round to cents\nstatus: open\n---\n",
    );
    write(
      fixture.root,
      `.kb/relationships/${shardOf("REQ-checkout-rounding")}.yaml`,
      [
        "relationships:",
        "  - id: rel-a",
        "    type: requires_property",
        "    from: REQ-checkout-rounding",
        "    to: FACT-total-rounding-cents",
        "  - to: ADR-money-as-decimal",
        "    from: REQ-checkout-rounding",
        "    type: relates_to",
        "",
      ].join("\n"),
    );
    const text = await session(fixture).pre("Edit", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
      old_string: "  return Math.round(total * 100) / 100;",
      new_string: "  return total;",
    });
    expect(text).toContain(
      "REQ-checkout-rounding must keep true: Totals round half up to two decimals.",
    );
    expect(text).toContain(
      "Decision: ADR-money-as-decimal [firm: ask before changing]: Money is computed as decimal cents.",
    );
  });

  test("a superseded lead requirement is not presented as something to keep true", async () => {
    const fixture = createKibiWorkspace();
    write(
      fixture.root,
      `.kb/relationships/${shardOf("REQ-currency-display")}.yaml`,
      "relationships:\n  - type: constrains\n    from: REQ-currency-display\n    to: FACT-total-rounding-cents\n",
    );
    const text = await session(fixture).pre("Edit", {
      file_path: "src/checkout.ts",
      old_string: "  return `$${total.toFixed(2)}`;",
      new_string: "  return `${total}`;",
    });
    expect(text?.split("\n")[1]).toContain(
      "REQ-currency-display (superseded): Totals display with a currency symbol",
    );
    expect(text).not.toContain("must keep true");
    expect(text).not.toContain("Decision:");
  });

  test("after a read, the first edit adds what must stay true and the impact check without repeating the read", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    await pre("Read", { file_path: "src/checkout.ts" });

    const first = await pre("Edit", {
      file_path: "src/checkout.ts",
      old_string: "let total = 0;",
      new_string: "let total = 1;",
    });
    expect(first?.split("\n")).toEqual([
      "Kibi: this edit to src/checkout.ts is inside computeTotal, which implements REQ-checkout-rounding.",
      "REQ-checkout-rounding must keep true: Totals round half up to two decimals.",
      "Why: Finance reconciles every order to the cent (REQ-checkout-rounding context section).",
      "Decision: ADR-money-as-decimal [firm: ask before changing]: Money is computed as decimal cents.",
      'Behavior changes here are traced to these requirements; kb_check({changed:true, sourceFiles:["src/checkout.ts"]}) gives the commit gate\'s verdict on the edit.',
    ]);
    // Same symbol again: nothing new to say.
    expect(
      await pre("Edit", {
        file_path: "src/checkout.ts",
        old_string: "return Math.round",
        new_string: "return Math.floor",
      }),
    ).toBeUndefined();
    // A different symbol is new information.
    expect(
      await pre("MultiEdit", {
        file_path: "src/checkout.ts",
        edits: [{ old_string: "toFixed(2)", new_string: "toFixed(3)" }],
      }),
    ).toContain("inside formatTotal");
  });

  test("after a read, a whole-file write still names what must stay true", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    await pre("Read", { file_path: "src/checkout.ts" });
    const text = await pre("Write", {
      file_path: "src/checkout.ts",
      content: "export {};\n",
    });
    expect(text).toStartWith(
      "Kibi: this edit to src/checkout.ts changes code that implements REQ-checkout-rounding, REQ-currency-display.",
    );
    expect(text).toContain("REQ-checkout-rounding must keep true:");
    expect(text).toContain(
      'kb_check({changed:true, sourceFiles:["src/checkout.ts"]',
    );
    expect(text).not.toContain("Kibi knowledge for");
  });

  test("an unowned source file's note names requirements sharing its path words", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    const text = await pre("Write", {
      file_path: "src/checkout/checkout-summary.ts",
      content: "export {}",
    });
    expect(text).toContain("that does not mean no recorded rule covers");
    expect(text).toContain(
      "Requirements whose titles share words with this path or the request: REQ-checkout-rounding: Checkout totals round to cents",
    );
    // A superseded requirement is not a candidate.
    expect(text).not.toContain("REQ-currency-display");
  });

  test("an unowned source file's note names closed requirements last and leaves out replaced ones", async () => {
    const fixture = createKibiWorkspace();
    write(
      fixture.root,
      ".kb/requirements/REQ-checkout-summary-v1.md",
      "---\nid: REQ-checkout-summary-v1\ntitle: Checkout summary lists checkout lines\nstatus: closed\n---\n",
    );
    write(
      fixture.root,
      ".kb/requirements/REQ-checkout-summary-done.md",
      "---\nid: REQ-checkout-summary-done\ntitle: Checkout summary shows the checkout total\nstatus: closed\n---\n",
    );
    write(
      fixture.root,
      ".kb/requirements/REQ-checkout-summary-v2.md",
      "---\nid: REQ-checkout-summary-v2\ntitle: Checkout lines are grouped by seller\nstatus: open\n---\n",
    );
    // The successor's supersedes link lives in its relationship shard.
    write(
      fixture.root,
      `.kb/relationships/${shardOf("REQ-checkout-summary-v2")}.yaml`,
      "relationships:\n  - type: supersedes\n    from: REQ-checkout-summary-v2\n    to: REQ-checkout-summary-v1\n",
    );
    const { pre } = session(fixture);
    const text = await pre("Write", {
      file_path: "src/checkout/checkout-summary.ts",
      content: "export {}",
    });
    expect(text).toContain(
      "Requirements whose titles share words with this path or the request: REQ-checkout-rounding: Checkout totals round to cents; REQ-checkout-summary-v2: Checkout lines are grouped by seller; REQ-checkout-summary-done: Checkout summary shows the checkout total.",
    );
    expect(text).not.toContain("REQ-checkout-summary-v1");
  });

  test("an unowned source file gets one discovery note", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    const text = await pre("Write", {
      file_path: "src/new-feature.ts",
      content: "export {}",
    });
    expect(text).toContain("no symbol in src/new-feature.ts is linked");
    expect(text).toContain('kb_search({query:"<behavior being changed>"');
    expect(
      await pre("Write", { file_path: "src/new-feature.ts", content: "" }),
    ).toBeUndefined();
    // Unowned test code is not nagged.
    expect(
      await pre("Write", { file_path: "tests/new.test.ts", content: "" }),
    ).toBeUndefined();
  });

  test("a manifest written as one flow sequence still yields edit snippets", async () => {
    const fixture = createKibiWorkspace();
    // The pre-2.18.0 writer appended to `symbols: []`, so every symbol sat
    // on this one line and the hook announced the files as unowned.
    const flow =
      "# symbols.yaml\nsymbols: [ { id: SYM-computeTotal, title: computeTotal, sourceFile: src/checkout.ts, relationships: [ { type: implements, target: REQ-checkout-rounding }, { type: covered_by, target: TEST-checkout-rounding } ] }, { id: SYM-formatTotal, title: formatTotal, sourceFile: src/checkout.ts, links: [REQ-currency-display] } ]\n";
    fs.writeFileSync(path.join(fixture.root, ".kb/symbols.yaml"), flow);
    const { pre } = session(fixture);
    const text = await pre("Edit", {
      file_path: "src/checkout.ts",
      old_string: "let total = 0;",
      new_string: "let total = 1;",
    });
    expect(text).toContain("REQ-checkout-rounding");
    expect(text).not.toContain("no symbol in src/checkout.ts is linked");
  });

  test("an unreadable manifest is reported once instead of calling files unowned", async () => {
    const fixture = createKibiWorkspace();
    fs.writeFileSync(
      path.join(fixture.root, ".kb/symbols.yaml"),
      "symbols: [ { id: SYM-computeTotal, sourceFile: src/checkout.ts\n",
    );
    const { pre } = session(fixture);
    const text = await pre("Edit", {
      file_path: "src/checkout.ts",
      old_string: "let total = 0;",
      new_string: "let total = 1;",
    });
    expect(text).toContain("could not read .kb/symbols.yaml");
    expect(text).toContain('kb_query({sourceFile:"src/checkout.ts"})');
    expect(text).not.toContain("is linked to a requirement yet");
    // Once per session, whatever file is edited next.
    expect(
      await pre("Write", { file_path: "src/new-feature.ts", content: "" }),
    ).toBeUndefined();
  });

  test("a coordinate-bound file whose record was not indexed is not called unowned", async () => {
    const fixture = createKibiWorkspace();
    // helper.ts has a manifest record without a link and a coordinate entry:
    // the discovery note is right. sealed.ts has a coordinate entry but no
    // readable record: the manifest, not the file, is the problem.
    fs.writeFileSync(
      path.join(fixture.root, ".kb/symbol-coordinates.yaml"),
      `${COORDINATES_YAML}  SYM-unlinked:\n    sourceFile: src/helper.ts\n    sourceLine: 1\n  SYM-sealed:\n    sourceFile: src/sealed.ts\n    sourceLine: 1\n`,
    );
    write(fixture.root, "src/sealed.ts", "export const sealed = 1;\n");
    const { pre } = session(fixture);
    expect(
      await pre("Edit", {
        file_path: "src/helper.ts",
        old_string: "helper = 1",
        new_string: "helper = 2",
      }),
    ).toContain("no symbol in src/helper.ts is linked");
    const sealed = await pre("Edit", {
      file_path: "src/sealed.ts",
      old_string: "sealed = 1",
      new_string: "sealed = 2",
    });
    expect(sealed).toContain("could not read .kb/symbols.yaml");
    expect(sealed).not.toContain("is linked to a requirement yet");
    expect(
      await pre("Write", { file_path: "src/new-feature.ts", content: "" }),
    ).toContain("no symbol in src/new-feature.ts is linked");
  });

  test("direct .kb access gets one note per session", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    expect(
      await pre("Read", {
        file_path: ".kb/requirements/REQ-checkout-rounding.md",
      }),
    ).toContain(".kb/ holds Kibi-managed knowledge");
    expect(
      await pre("Edit", { file_path: ".kb/symbols.yaml", old_string: "a" }),
    ).toBeUndefined();
  });
});

/**
 * Replays of hook traces recorded on a test project during an evaluation,
 * with the project's paths rewritten to this fixture. Each asserts the
 * observable output the evaluation found missing.
 */
describe("evaluation trace replays", () => {
  const linked = (fixture: Fixture) =>
    path.join(fixture.root, "src/checkout.ts");

  test("Read, then Edit of the same linked file: the edit names what must stay true and the impact check", async () => {
    const fixture = createKibiWorkspace();
    const { call, pre, post } = session(fixture, "b1");
    await call({ hook_event_name: "SessionStart", source: "startup" });
    await pre("Grep", { pattern: "nothing-here" });
    const read = await pre("Read", { file_path: linked(fixture) });
    expect(read).toContain("- REQ-checkout-rounding");
    expect(read).not.toContain("must keep true");

    const edit = await pre("Edit", {
      file_path: linked(fixture),
      old_string: "  return Math.round(total * 100) / 100;",
      new_string: "  return Math.round(total * 100) / 100; // probe",
    });
    expect(edit).toContain(
      "this edit to src/checkout.ts is inside computeTotal, which implements REQ-checkout-rounding.",
    );
    expect(edit).toContain("REQ-checkout-rounding must keep true: ");
    expect(edit).toContain(
      'kb_check({changed:true, sourceFiles:["src/checkout.ts"]})',
    );
    // What the Read already showed is not repeated.
    expect(edit).not.toContain("Kibi knowledge for");
    expect(edit).not.toContain("Covered by");
    expect(edit).not.toContain("Next layer");
    expect(await post("Edit", { file_path: linked(fixture) })).toEqual({});

    // A later edit of the same symbol has nothing new to add.
    expect(
      await pre("Edit", {
        file_path: linked(fixture),
        old_string: "let total = 0;",
        new_string: "let total = 1;",
      }),
    ).toBeUndefined();
  });

  test("a SessionStart after compaction shows the linked file's snippet again", async () => {
    const fixture = createKibiWorkspace();
    const { call, pre } = session(fixture, "b1");
    await call({ hook_event_name: "SessionStart", source: "startup" });
    expect(await pre("Read", { file_path: linked(fixture) })).toContain(
      "- REQ-checkout-rounding",
    );
    expect(await pre("Read", { file_path: linked(fixture) })).toBeUndefined();

    const compact = contextOf(
      await call({ hook_event_name: "SessionStart", source: "compact" }),
      "SessionStart",
    );
    expect(compact).toContain("the 1 linked source files");
    const again = await pre("Read", { file_path: linked(fixture) });
    expect(again).toContain("- REQ-checkout-rounding");
    expect(again).toContain('kb_query({id:"<id>", includeBody:true})');
    // Deduplication resumes from the reset.
    expect(await pre("Read", { file_path: linked(fixture) })).toBeUndefined();
  });

  test("a resume keeps the transcript, so nothing is shown twice", async () => {
    const fixture = createKibiWorkspace();
    const { call, pre, post } = session(fixture, "b1");
    await pre("Read", { file_path: linked(fixture) });
    await pre("Grep", { pattern: "nothing-here" });
    await call({ hook_event_name: "SessionStart", source: "resume" });
    expect(await pre("Read", { file_path: linked(fixture) })).toBeUndefined();
    expect(await pre("Grep", { pattern: "nothing-here" })).toBeUndefined();

    // Pending edits survive a reset: the Stop reminder is about work, not context.
    await post("Edit", { file_path: linked(fixture) });
    await call({ hook_event_name: "SessionStart", source: "compact" });
    expect(await pre("Grep", { pattern: "nothing-here" })).toContain(
      "Kibi tip",
    );
    expect(await session(fixture, "b1").stop()).toContain("src/checkout.ts");
  });
});

describe("search tip", () => {
  test("appears once and only before the agent uses Kibi", async () => {
    const fixture = createKibiWorkspace();
    const first = session(fixture, "a");
    expect(await first.pre("Grep", { pattern: "nothing-here" })).toContain(
      "Kibi tip",
    );
    expect(await first.pre("Glob", { pattern: "**/*.ts" })).toBeUndefined();

    const second = session(fixture, "b");
    await second.post("Bash", {
      command: `printf '%s\\n' '{"query":"totals"}' | npx --no-install kibi search --input -`,
    });
    expect(
      await second.pre("Grep", { pattern: "nothing-here" }),
    ).toBeUndefined();
  });
});

/** The stop reminder's wording for edits without a later impact check. */
const IMPACT_REMINDER = "without a Kibi impact check";

describe("stop reminders", () => {
  test("the Stop reminder uses the documented non-error continuation, never a block", async () => {
    const fixture = createKibiWorkspace();
    const { call, post } = session(fixture);
    await post("Edit", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
    });
    const output = await call({
      hook_event_name: "Stop",
      stop_hook_active: false,
      last_assistant_message: "Done.",
      background_tasks: [],
      session_crons: [],
    });
    expect(output).toEqual({
      hookSpecificOutput: {
        hookEventName: "Stop",
        additionalContext: expect.stringContaining("src/checkout.ts"),
      },
    });
    expect(
      await call({ hook_event_name: "Stop", stop_hook_active: true }),
    ).toEqual({});
  });

  test("unchecked source edits are reminded once, then the agent may stop", async () => {
    const fixture = createKibiWorkspace();
    const { post, stop } = session(fixture);
    await post("Edit", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
    });
    await post("Write", { file_path: "src/helper.ts" });
    await post("Edit", { file_path: "tests/checkout.test.ts" });
    await post("Read", { file_path: "src/other.ts" });

    const text = await stop();
    expect(text).toContain("2 source files changed");
    expect(text).toContain('sourceFiles:["src/checkout.ts","src/helper.ts"]');
    expect(await stop(true)).toBeUndefined();
    expect(await stop()).toBeUndefined();

    // A new edit to a reminded path makes it pending again.
    await post("Edit", { file_path: "src/helper.ts" });
    expect(await stop()).toContain("1 source file changed");
  });

  test("a host-prefixed kb_check naming the file acknowledges it", async () => {
    const fixture = createKibiWorkspace();
    const { post, stop } = session(fixture);
    await post("Edit", { file_path: "src/checkout.ts" });
    await post("Edit", { file_path: "src/helper.ts" });
    await post("mcp__plugin_kibi-claude_kibi__kb_check", {
      sourceFiles: ["src/checkout.ts"],
      includeImpactDiagnostics: true,
      includeWorkingTreeDiff: true,
    });
    const text = await stop();
    expect(text).toContain("src/helper.ts");
    expect(text).not.toContain("src/checkout.ts");
  });

  test("a working-tree check or CLI check acknowledges every edit", async () => {
    for (const acknowledge of [
      [
        "mcp__kibi__kb_check",
        { includeImpactDiagnostics: true, includeWorkingTreeDiff: true },
      ],
      ["Bash", { command: "npx --no-install kibi check" }],
    ] as const) {
      const fixture = createKibiWorkspace();
      const { post, stop } = session(fixture);
      await post("Edit", { file_path: "src/checkout.ts" });
      await post(acknowledge[0], acknowledge[1]);
      expect((await stop()) ?? "").not.toContain(IMPACT_REMINDER);
    }
  });

  test("a commit through Kibi's pre-commit gate acknowledges pending edits", async () => {
    const gated = createKibiWorkspace();
    write(
      gated.root,
      ".git/hooks/pre-commit",
      "#!/bin/sh\nnpx --no-install kibi check --staged\n",
    );
    const withGate = session(gated);
    await withGate.post("Edit", { file_path: "src/checkout.ts" });
    await withGate.post("Bash", { command: "git add -A && git commit -m fix" });
    expect((await withGate.stop()) ?? "").not.toContain(IMPACT_REMINDER);

    // Skipping the hook, or a repository without the gate, proves nothing.
    const bypass = session(gated, "bypass");
    await bypass.post("Edit", { file_path: "src/checkout.ts" });
    await bypass.post("Bash", { command: "git commit --no-verify -m fix" });
    expect(await bypass.stop()).toContain("src/checkout.ts");

    const ungated = createKibiWorkspace();
    const withoutGate = session(ungated);
    await withoutGate.post("Edit", { file_path: "src/checkout.ts" });
    await withoutGate.post("Bash", { command: "git commit -m fix" });
    expect(await withoutGate.stop()).toContain("src/checkout.ts");
  });

  test("an edit after a check makes the path pending again", async () => {
    const fixture = createKibiWorkspace();
    const { post, stop } = session(fixture);
    await post("Edit", { file_path: "src/checkout.ts" });
    await post("mcp__kibi__kb_check", { sourceFiles: ["src/checkout.ts"] });
    await post("Edit", { file_path: "src/checkout.ts" });
    expect(await stop()).toContain("src/checkout.ts");
  });

  test("sessions do not share pending work", async () => {
    const fixture = createKibiWorkspace();
    await session(fixture, "a").post("Edit", { file_path: "src/checkout.ts" });
    expect(await session(fixture, "b").stop()).toBeUndefined();
    expect(await session(fixture, "a").stop()).toContain("src/checkout.ts");
  });
});

describe("shell commands", () => {
  /** Sets a file's modification time `seconds` in the past. */
  function age(fixture: Fixture, relativePath: string, seconds: number): void {
    const past = new Date(Date.now() - seconds * 1000);
    fs.utimesSync(path.join(fixture.root, relativePath), past, past);
  }

  test("a command that reads a linked file gets the read snippet once", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    const text = await pre("Bash", {
      command: "cd src && sed -n 1,20p checkout.ts | head",
    });
    expect(text).toContain("- REQ-checkout-rounding");
    expect(text).toContain('kb_query({id:"<id>", includeBody:true})');
    expect(await pre("Bash", { command: "cat src/checkout.ts" })).toBe(
      undefined,
    );
    expect(await pre("Read", { file_path: "src/checkout.ts" })).toBe(undefined);
  });

  test("reading .kb/ or searching the tree from the shell gets the same notes as the tools", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture);
    expect(
      await pre("Bash", {
        command: "cat .kb/requirements/REQ-checkout-rounding.md",
      }),
    ).toContain(".kb/ holds Kibi-managed knowledge");
    // A search that matches no linked symbol gets the tip, once.
    expect(
      await pre("Bash", { command: "grep -rn 'nothing-here' src | head -20" }),
    ).toContain("Kibi tip");
    expect(await pre("Grep", { pattern: "nothing-here" })).toBeUndefined();
    expect(await pre("Bash", { command: "ls src" })).toBeUndefined();
  });

  test("a linked file the command changed gets the edit snippet and a stop reminder", async () => {
    const fixture = createKibiWorkspace();
    commitAll(fixture);
    const { pre, post, stop } = session(fixture);
    await pre("Bash", { command: "python3 rewrite.py" });
    write(fixture.root, "src/checkout.ts", `${CHECKOUT_SOURCE}// changed\n`);
    const text = contextOf(
      await post("Bash", { command: "python3 rewrite.py" }),
      "PostToolUse",
    );
    expect(text).toContain("REQ-checkout-rounding");
    expect(text).toContain("must keep true");
    expect(text).toContain(
      'kb_check({changed:true, sourceFiles:["src/checkout.ts"]',
    );
    expect(await stop()).toContain("src/checkout.ts");
  });

  test("a new or changed source file no requirement owns gets the discovery note", async () => {
    const fixture = createKibiWorkspace();
    commitAll(fixture);
    const { pre, post } = session(fixture);
    await pre("Bash", { command: "cat > src/report.ts <<'EOF'" });
    write(fixture.root, "src/report.ts", "export const report = 1;\n");
    const text = contextOf(
      await post("Bash", { command: "cat > src/report.ts <<'EOF'" }),
      "PostToolUse",
    );
    expect(text).toContain("no symbol in src/report.ts is linked");
    // The note is shown once per file.
    await pre("Bash", { command: "echo more >> src/report.ts" });
    write(fixture.root, "src/report.ts", "export const report = 2;\n");
    expect(
      await post("Bash", { command: "echo more >> src/report.ts" }),
    ).toEqual({});
  });

  test("a command that writes a linked file in place says what must stay true before it runs", async () => {
    const fixture = createKibiWorkspace();
    commitAll(fixture);
    const { pre, post, stop } = session(fixture);
    const command = "sed -i s/total/sum/ src/checkout.ts";
    const before = await pre("Bash", { command });
    expect(before).toContain("REQ-checkout-rounding");
    expect(before).toContain("must keep true");
    expect(before).toContain(
      'kb_check({changed:true, sourceFiles:["src/checkout.ts"]',
    );
    write(fixture.root, "src/checkout.ts", `${CHECKOUT_SOURCE}// sed\n`);
    // Already said before the edit: not repeated after it.
    expect(await post("Bash", { command })).toEqual({});
    expect(await stop()).toContain("src/checkout.ts");
  });

  test("an in-place write after a shell read adds what must stay true; a redirect elsewhere stays a read", async () => {
    const fixture = createKibiWorkspace();
    commitAll(fixture);
    const { pre } = session(fixture);
    // Output redirected away from the linked file: still a read.
    const read = await pre("Bash", {
      command: "grep -n total src/checkout.ts > /tmp/kibi-hook-out.txt",
    });
    expect(read).toContain("REQ-checkout-rounding");
    expect(read).not.toContain("must keep true");
    const edit = await pre("Bash", {
      command: "cd src && perl -pi -e 's/total/sum/' checkout.ts",
    });
    expect(edit).toContain("must keep true");
    expect(
      await pre("Bash", { command: "printf '//x\\n' >> src/checkout.ts" }),
    ).toBeUndefined();
  });

  test("a sed script with | or ; inside quotes is still an in-place write, after a read too", async () => {
    const fixture = createKibiWorkspace();
    commitAll(fixture);
    const { pre } = session(fixture);
    const read = await pre("Bash", { command: "sed -n 1,40p src/checkout.ts" });
    expect(read).not.toContain("must keep true");
    const edit = await pre("Bash", {
      command:
        "sed -i 's|total(): number {|total(): number { // x|' src/checkout.ts",
    });
    expect(edit).toContain("REQ-checkout-rounding");
    expect(edit).toContain("must keep true");
    const fresh = session(fixture, "s-semicolon");
    expect(
      await fresh.pre("Bash", {
        command: 'sed -i "s;total;sum;" src/checkout.ts',
      }),
    ).toContain("must keep true");
  });

  test("tee -a and >> on a linked file each say what must stay true before they run", async () => {
    const fixture = createKibiWorkspace();
    commitAll(fixture);
    for (const [id, command] of [
      ["s-tee", "echo '// x' | tee -a src/checkout.ts"],
      ["s-append", "echo '// x' >> src/checkout.ts"],
    ] as const) {
      const { pre } = session(fixture, id);
      expect(await pre("Bash", { command })).toContain("must keep true");
    }
    // A quoted '>' is text, not a redirection: the command only reads.
    const { pre } = session(fixture, "s-quoted");
    const quoted = await pre("Bash", {
      command: "echo 'total > src/checkout.ts' && cat src/checkout.ts",
    });
    expect(quoted).toContain("REQ-checkout-rounding");
    expect(quoted).not.toContain("must keep true");
  });

  test("files left dirty before the command are not attributed to it", async () => {
    const fixture = createKibiWorkspace();
    commitAll(fixture);
    write(fixture.root, "src/checkout.ts", `${CHECKOUT_SOURCE}// earlier\n`);
    age(fixture, "src/checkout.ts", 60);
    const { pre, post, stop } = session(fixture);
    await pre("Bash", { command: "npm test" });
    expect(await post("Bash", { command: "npm test" })).toEqual({});
    expect(await stop()).toBeUndefined();
  });

  test("a shell edit of a linked file is an edit row for the lookup-before-edit metric", async () => {
    const fixture = createKibiWorkspace();
    commitAll(fixture);
    const { pre, post } = session(fixture, "s-bash", {
      ...NO_FIRM_CONFIRM,
      KIBI_DIAGNOSTIC_MODE: "1",
    });
    await pre("Bash", { command: "sed -i s/total/sum/ src/checkout.ts" });
    write(fixture.root, "src/checkout.ts", `${CHECKOUT_SOURCE}// sed\n`);
    await post("Bash", { command: "sed -i s/total/sum/ src/checkout.ts" });
    const rows = fs
      .readFileSync(path.join(fixture.root, ".kb", "usage.log"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, unknown>);
    expect(rows.at(-1)).toMatchObject({
      host_tool: "Bash",
      hook_action: "edited",
      path: "src/checkout.ts",
      requirement_ids: ["REQ-checkout-rounding", "REQ-currency-display"],
      kb_used_before: false,
    });
  });
});

describe("session memory fallback", () => {
  test("without CLAUDE_PLUGIN_DATA, snippets still show once per session", async () => {
    const fixture = createKibiWorkspace();
    const saved = {
      data: process.env.CLAUDE_PLUGIN_DATA,
      tmp: process.env.TMPDIR,
    };
    Reflect.deleteProperty(process.env, "CLAUDE_PLUGIN_DATA");
    process.env.TMPDIR = tempDir("kibi-claude-tmp-");
    try {
      const read = () =>
        runHook({
          hook_event_name: "PreToolUse",
          session_id: "fallback",
          cwd: fixture.root,
          tool_name: "Read",
          tool_input: { file_path: "src/checkout.ts" },
        });
      expect(contextOf(await read(), "PreToolUse")).toContain(
        "REQ-checkout-rounding",
      );
      expect(await read()).toEqual({});
    } finally {
      if (saved.data === undefined)
        Reflect.deleteProperty(process.env, "CLAUDE_PLUGIN_DATA");
      else process.env.CLAUDE_PLUGIN_DATA = saved.data;
      if (saved.tmp === undefined)
        Reflect.deleteProperty(process.env, "TMPDIR");
      else process.env.TMPDIR = saved.tmp;
    }
  });
});

describe("firm requirement notice", () => {
  /** Whether the output warns the agent about a firm requirement's code. */
  const firmNotice = (output: HookOutput): boolean =>
    /which implements firm requirements?|which implements a firm requirement/.test(
      output.hookSpecificOutput?.additionalContext ?? "",
    );
  /** Raw PreToolUse output with the confirmation on. */
  function firmSession(
    fixture: Fixture,
    sessionId = "firm",
    env: NodeJS.ProcessEnv = {},
  ) {
    const base = session(fixture, sessionId, env);
    const raw = (toolName: string, toolInput: Record<string, unknown>) =>
      base.call({
        hook_event_name: "PreToolUse",
        tool_name: toolName,
        tool_input: toolInput,
      });
    return { ...base, raw };
  }
  const editTotal = {
    file_path: "src/checkout.ts",
    old_string: "let total = 0;",
  };
  const SHELL_EDIT = "sed -i s/total/sum/ src/checkout.ts";

  test("an edit inside a firm requirement's symbol warns the agent and asks nobody", async () => {
    const fixture = createKibiWorkspace();
    const { raw } = firmSession(fixture);
    const output = await raw("Edit", editTotal);
    const specific = output.hookSpecificOutput;
    // No permission is asked: the commit gate is what blocks.
    expect(JSON.stringify(output)).not.toMatch(
      /permissionDecision|"(?:ask|deny|allow)"/,
    );
    // The agent gets the edit snippet and the warning naming the rule.
    expect(specific?.additionalContext).toContain(
      "Kibi knowledge for src/checkout.ts",
    );
    expect(specific?.additionalContext).toContain(
      "Kibi: this edit changes computeTotal in src/checkout.ts, which implements a firm requirement, a rule the person set: REQ-checkout-rounding: Checkout totals round to cents.",
    );
    expect(specific?.additionalContext).toContain(
      "kibi check --staged blocks the commit until each has a current keeps receipt, unless an open assumption covers that requirement and symbol.",
    );
  });

  test("deleting implements comments Kibi no longer reads gets no warning", async () => {
    const fixture = createKibiWorkspace();
    const { raw } = firmSession(fixture);
    const file = path.join(fixture.root, "src/checkout.ts");
    fs.writeFileSync(
      file,
      fs
        .readFileSync(file, "utf8")
        .replace(
          "let total = 0;",
          "// implements REQ-checkout-rounding\n  let total = 0;",
        ),
    );
    const removal = {
      file_path: "src/checkout.ts",
      old_string: "  // implements REQ-checkout-rounding\n  let total = 0;",
      new_string: "  let total = 0;",
    };
    expect(firmNotice(await raw("Edit", removal))).toBe(false);
    // The same edit with a code change in it is still warned about.
    expect(
      firmNotice(
        await raw("Edit", { ...removal, new_string: "  let total = 1;" }),
      ),
    ).toBe(true);
  });

  test("a keeps receipt silences only the retry of the edit this session was warned about", async () => {
    const fixture = createKibiWorkspace();
    const { raw, post } = firmSession(fixture);
    const content = fs.readFileSync(
      path.join(fixture.root, "src/checkout.ts"),
      "utf8",
    );
    const lines = content.split("\n").length;
    const receiptPath = path.join(
      fixture.root,
      firmEditReceiptPath(
        "REQ-checkout-rounding",
        "src/checkout.ts",
        "computeTotal",
      ) as string,
    );
    // A whole-file record, as the review writes it: plain `// ` comments are
    // left out of the hash from the first declaration (line 3) on, so the
    // header comment above it stays part of the code.
    const reviewed = firmEditCode(content, 1, lines, {
      path: "src/checkout.ts",
      stripFrom: 3,
    }) as FirmEditCode;
    const record = (recordedAt: string) => {
      fs.mkdirSync(path.dirname(receiptPath), { recursive: true });
      fs.writeFileSync(
        receiptPath,
        serializeFirmEditReceipt({
          version: FIRM_EDIT_RECEIPT_VERSION,
          requirementId: "REQ-checkout-rounding",
          sourceFile: "src/checkout.ts",
          symbol: "computeTotal",
          verdict: "keeps",
          note: "Still rounds to cents.",
          statementHash: firmEditStatementHash(
            "Totals round half up to two decimals.",
          ),
          codeHash: reviewed.hash,
          startLine: 1,
          endLine: lines,
          ...(reviewed.lines === lines ? {} : { codeLines: reviewed.lines }),
          ...(reviewed.stripFrom === 0
            ? {}
            : { stripFrom: reviewed.stripFrom }),
          recordedAt,
        }),
      );
    };
    // A receipt committed before this session asked about the edit (an
    // earlier session's judgment) does not skip the question.
    record("2026-11-16T00:00:00.000Z");
    expect(firmNotice(await raw("Edit", editTotal))).toBe(true);
    // Recorded after the question, it lets the retried edit through.
    record(new Date(Date.now() + 1000).toISOString());
    expect(firmNotice(await raw("Edit", editTotal))).toBe(false);
    // The retried edit lands, but the receipt passed it, not the person, so
    // it judged only the code before that edit: another edit of the same
    // symbol, a whole-file write and a shell edit are asked about.
    await post("Edit", editTotal);
    expect(
      firmNotice(
        await raw("Edit", { ...editTotal, new_string: "  let total = 2;" }),
      ),
    ).toBe(true);
    expect(
      firmNotice(
        await raw("Write", {
          file_path: "src/checkout.ts",
          content: "export {};\n",
        }),
      ),
    ).toBe(true);
    expect(firmNotice(await raw("Bash", { command: SHELL_EDIT }))).toBe(true);
    // A new session editing the symbol is asked again.
    expect(
      firmNotice(await firmSession(fixture, "later").raw("Edit", editTotal)),
    ).toBe(true);
  });

  test("once an edit landed the requirement is not warned about again; an edit that did not land is warned again", async () => {
    const fixture = createKibiWorkspace();
    const { raw, post } = firmSession(fixture);
    expect(firmNotice(await raw("Edit", editTotal))).toBe(true);
    // Declined: no PostToolUse, so the next attempt asks again.
    expect(firmNotice(await raw("Edit", editTotal))).toBe(true);
    await post("Edit", editTotal);
    expect(
      firmNotice(
        await raw("Edit", { ...editTotal, old_string: "return Math.round" }),
      ),
    ).toBe(false);
  });

  test("an edit that did not land is not settled by another edit of the same file landing", async () => {
    const fixture = createKibiWorkspace();
    // A real work tree, so the shell edit's changed file is seen.
    commitAll(fixture);
    const { raw, post } = firmSession(fixture);
    expect(firmNotice(await raw("Edit", editTotal))).toBe(true);
    // Declined; then an edit that changes no firm code lands in the file.
    await post("Edit", {
      file_path: "src/checkout.ts",
      old_string: "return `$${total.toFixed(2)}`;",
    });
    expect(firmNotice(await raw("Edit", editTotal))).toBe(true);
    // An allowed shell edit confirms the requirements its question named.
    const shell = { command: SHELL_EDIT };
    expect(firmNotice(await raw("Bash", shell))).toBe(true);
    const file = path.join(fixture.root, "src/checkout.ts");
    fs.writeFileSync(
      file,
      fs.readFileSync(file, "utf8").replaceAll("total", "sum"),
    );
    await post("Bash", shell);
    expect(
      firmNotice(
        await raw("Edit", { ...editTotal, old_string: "let sum = 0;" }),
      ),
    ).toBe(false);
  });

  test("edits outside firm current requirements get no warning", async () => {
    const fixture = createKibiWorkspace();
    // formatTotal implements only a superseded requirement.
    expect(
      firmNotice(
        await firmSession(fixture).raw("Edit", {
          file_path: "src/checkout.ts",
          old_string: "return `$${total.toFixed(2)}`;",
        }),
      ),
    ).toBe(false);
    // An agent-written requirement is a default decision, not a firm one.
    const agentWritten = createKibiWorkspace();
    const requirement = path.join(
      agentWritten.root,
      ".kb/requirements/REQ-checkout-rounding.md",
    );
    fs.writeFileSync(
      requirement,
      fs
        .readFileSync(requirement, "utf8")
        .replace("status: open\n", "status: open\norigin:\n  kind: agent\n"),
    );
    expect(
      firmNotice(await firmSession(agentWritten).raw("Edit", editTotal)),
    ).toBe(false);
    // The operator opted out.
    expect(
      firmNotice(
        await firmSession(fixture, "opt-out", NO_FIRM_CONFIRM).raw(
          "Edit",
          editTotal,
        ),
      ),
    ).toBe(false);
  });

  test("a whole-file write and an in-place shell write are warned about too", async () => {
    const fixture = createKibiWorkspace();
    const write = await firmSession(fixture, "w").raw("Write", {
      file_path: "src/checkout.ts",
      content: "export {};\n",
    });
    expect(write.hookSpecificOutput?.additionalContext).toContain(
      "this edit changes src/checkout.ts, which implements a firm requirement",
    );
    const shell = await firmSession(fixture, "sh").raw("Bash", {
      command: "sed -i s/total/sum/ src/checkout.ts",
    });
    expect(firmNotice(shell)).toBe(true);
    expect(shell.hookSpecificOutput?.permissionDecision).toBeUndefined();
    // A shell command that puts the file back is not an edit of it.
    const undone = await firmSession(fixture, "undone").raw("Bash", {
      command:
        "cp src/checkout.ts /tmp/checkout.orig && sed -i s/total/sum/ src/checkout.ts && bun test; cp /tmp/checkout.orig src/checkout.ts",
    });
    expect(firmNotice(undone)).toBe(false);
  });
});

describe("decision capture", () => {
  const prompt = (fixture: Fixture, text: string, sessionId = "s1") =>
    runHook(
      {
        session_id: sessionId,
        cwd: fixture.root,
        hook_event_name: "UserPromptSubmit",
        prompt: text,
      },
      { pluginData: fixture.pluginData, env: NO_FIRM_CONFIRM },
    );

  test("a new session without an id is not silenced by an earlier one's state", async () => {
    const fixture = createKibiWorkspace();
    const anonymous = session(fixture, "");
    await prompt(fixture, "Totals must never be negative.", "");
    await anonymous.post("Edit", { file_path: "src/checkout.ts" });
    expect(await anonymous.stop()).toContain(captureReminder("must"));
    // A resume or compact is the same session: it was asked already.
    for (const source of ["resume", "compact"]) {
      await anonymous.call({ hook_event_name: "SessionStart", source });
      await anonymous.post("Edit", { file_path: "src/checkout.ts" });
      expect((await anonymous.stop()) ?? "").not.toContain("recorded nothing");
    }
    // A new session starts clean: no stale rule phrase, and it is asked.
    await anonymous.call({
      hook_event_name: "SessionStart",
      source: "startup",
    });
    await anonymous.post("Edit", { file_path: "src/checkout.ts" });
    expect(await anonymous.stop()).toContain(captureReminder(undefined));

    // A prompt after an idle spell starts the session afresh too.
    const journal = path.join(
      sessionDir(
        workspaceDataDir(fixture.pluginData, fixture.root),
        "",
      ) as string,
      "session.jsonl",
    );
    await prompt(fixture, "Rename the helper.", "");
    expect(await anonymous.stop()).toBeUndefined();
    const idle = new Date(Date.now() - 3 * 60 * 60 * 1000);
    fs.utimesSync(journal, idle, idle);
    await prompt(fixture, "Rename the helper.", "");
    await anonymous.post("Edit", { file_path: "src/checkout.ts" });
    expect(await anonymous.stop()).toContain(captureReminder(undefined));
  });

  test("a request that reads as a rule is told, before the work, that recording it is part of the change", async () => {
    const fixture = createKibiWorkspace();
    const text = contextOf(
      await prompt(fixture, "From now on API keys must expire after 90 days."),
      "UserPromptSubmit",
    );
    expect(text).toContain(
      'Kibi: this request reads as a rule or decision (it says "from now on").',
    );
    expect(text).toContain("recorded with kb_record");
    expect(text).toContain("as part of this change, not after it");
    expect(await prompt(fixture, "Rename the helper to sum.")).toEqual({});
  });

  test("an unlinked file's note ranks requirements by the request's words too", async () => {
    const fixture = createKibiWorkspace();
    await prompt(
      fixture,
      "Change how checkout totals are rounded for refunds.",
    );
    const text = await session(fixture).pre("Write", {
      file_path: "src/refunds.ts",
      content: "export {}",
    });
    expect(text).toContain(
      "Requirements whose titles share words with this path or the request: REQ-checkout-rounding",
    );
    const other = await session(fixture, "s2").pre("Write", {
      file_path: "src/refunds.ts",
      content: "export {}",
    });
    expect(other).toContain("nothing recorded is known to cover it");
  });

  test("a rule session that changed source and recorded nothing is asked once at stop for the rule, quoting its phrase, with no way out", async () => {
    const fixture = createKibiWorkspace();
    await prompt(fixture, "Totals must never be negative.");
    const { post, stop } = session(fixture);
    await post("Edit", { file_path: "src/checkout.ts" });
    const text = await stop();
    expect(text).toStartWith(
      [
        'Kibi: the person\'s request said "must", this session changed source files, and nothing was recorded in the knowledge base.',
        'Record the rule behind "must" with kb_record (statement, why, who said it and the code that implements it) before the work is reported done, or say in the final report why "must" is not a rule.',
      ].join("\n"),
    );
    expect(text).not.toContain("when there was none");
    expect(text).toContain(IMPACT_REMINDER);
    expect(await stop()).toBeUndefined();

    const plain = createKibiWorkspace();
    await prompt(plain, "Rename the helper to sum.");
    const noRule = session(plain);
    await noRule.post("Edit", { file_path: "src/checkout.ts" });
    expect(await noRule.stop()).toStartWith(
      "Kibi: this session changed source files and recorded nothing in the knowledge base.\nA decision the person stated or this change made",
    );

    const recorded = createKibiWorkspace();
    const withRecord = session(recorded);
    await withRecord.post("Edit", { file_path: "src/checkout.ts" });
    await withRecord.post("mcp__kibi__kb_upsert", {
      type: "scenario",
      id: "SCEN-x",
    });
    await withRecord.post("mcp__kibi__kb_check", {
      includeImpactDiagnostics: true,
      includeWorkingTreeDiff: true,
    });
    expect(await withRecord.stop()).toBeUndefined();
  });

  test("the first source edit of a rule session gets the kb_record capture template once", async () => {
    const fixture = createKibiWorkspace();
    await prompt(fixture, "Totals must never be negative.");
    const { post } = session(fixture);
    expect(await post("Edit", { file_path: "README.md" })).toEqual({});
    const first = contextOf(
      await post("Edit", { file_path: "src/checkout.ts" }),
      "PostToolUse",
    );
    expect(first).toBe(ruleCaptureTemplate("must"));
    expect(await post("Edit", { file_path: "src/checkout.ts" })).toEqual({});

    // A reason the prompt gave is asked for in the template's why.
    const reasoned = createKibiWorkspace();
    await prompt(
      reasoned,
      "Totals must never be negative, because refunds break.",
      "s-why",
    );
    expect(
      contextOf(
        await session(reasoned, "s-why").post("Edit", {
          file_path: "src/checkout.ts",
        }),
        "PostToolUse",
      ),
    ).toBe(ruleCaptureTemplate("must", "because refunds break"));

    // A shell write is a source edit too.
    const shell = createKibiWorkspace();
    commitAll(shell);
    await prompt(shell, "Totals must never be negative.", "s-sh");
    const viaShell = session(shell, "s-sh");
    await viaShell.pre("Bash", { command: "sed -i s/a/b/ src/refunds.ts" });
    write(shell.root, "src/refunds.ts", "export const refund = 1;\n");
    // The unlinked file's note comes first; the template waits for the next
    // source edit, so one context stays within the budget.
    const unlinked = contextOf(
      await viaShell.post("Bash", {
        command: "sed -i s/a/b/ src/refunds.ts",
      }),
      "PostToolUse",
    );
    expect(unlinked).toContain("src/refunds.ts");
    expect(unlinked).not.toContain("fill in this template");
    await viaShell.pre("Bash", { command: "sed -i s/b/c/ src/refunds.ts" });
    write(shell.root, "src/refunds.ts", "export const refund = 2;\n");
    expect(
      contextOf(
        await viaShell.post("Bash", {
          command: "sed -i s/b/c/ src/refunds.ts",
        }),
        "PostToolUse",
      ),
    ).toBe(ruleCaptureTemplate("must"));

    // A shell command that changes a test file and a source file, or runs
    // a Kibi lookup that is not a write, still gets the template.
    for (const command of [
      "sed -i s/a/b/ tests/checkout.test.ts src/checkout.ts",
      "npx --no-install kibi search --input q.json && sed -i s/a/b/ src/checkout.ts",
    ]) {
      const mixed = createKibiWorkspace();
      commitAll(mixed);
      await prompt(mixed, "Totals must never be negative.", "s-mix");
      const run = session(mixed, "s-mix");
      // The files' knowledge was shown before the edit, so the shell edit
      // has no note of its own.
      await run.pre("Edit", { file_path: "src/checkout.ts" });
      await run.pre("Edit", { file_path: "tests/checkout.test.ts" });
      await run.pre("Bash", { command });
      write(mixed.root, "tests/checkout.test.ts", "// changed\n");
      write(mixed.root, "src/checkout.ts", `${CHECKOUT_SOURCE}// mixed\n`);
      expect(
        contextOf(await run.post("Bash", { command }), "PostToolUse"),
      ).toContain(ruleCaptureTemplate("must"));
    }

    // No template without a rule, or once something is recorded.
    const plain = createKibiWorkspace();
    await prompt(plain, "Rename the helper to sum.");
    expect(
      await session(plain).post("Edit", { file_path: "src/checkout.ts" }),
    ).toEqual({});
    // A dry-run upsert records nothing: the template and the stop
    // reminder still come.
    const dry = createKibiWorkspace();
    await prompt(dry, "Totals must never be negative.");
    const withDryRun = session(dry);
    await withDryRun.post("mcp__kibi__kb_upsert", {
      type: "req",
      id: "REQ-x",
      dryRun: true,
    });
    expect(
      contextOf(
        await withDryRun.post("Edit", { file_path: "src/checkout.ts" }),
        "PostToolUse",
      ),
    ).toBe(ruleCaptureTemplate("must"));
    expect(await withDryRun.stop()).toContain(
      'the person\'s request said "must"',
    );
    const recorded = createKibiWorkspace();
    await prompt(recorded, "Totals must never be negative.");
    const withRecord = session(recorded);
    await withRecord.post("mcp__kibi__kb_upsert", { type: "req", id: "REQ-x" });
    expect(
      await withRecord.post("Edit", { file_path: "src/checkout.ts" }),
    ).toEqual({});
    // A shell command that records and edits at once is not sent the template.
    const both = createKibiWorkspace();
    commitAll(both);
    await prompt(both, "Totals must never be negative.", "s-both");
    const together = session(both, "s-both");
    const command =
      "sed -i s/a/b/ src/checkout.ts && npx --no-install kibi upsert --input req.json";
    await together.pre("Bash", { command });
    write(both.root, "src/checkout.ts", `${CHECKOUT_SOURCE}// both\n`);
    expect(
      contextOf(await together.post("Bash", { command }), "PostToolUse") ?? "",
    ).not.toContain("fill in this template");
  });

  test("a session that wrote a requirement is asked once at stop for a signoff view, unless kibi signoff ran since", async () => {
    const fixture = createKibiWorkspace();
    const { post, stop } = session(fixture);
    await post("mcp__kibi__kb_upsert", { type: "req", id: "REQ-x" });
    const text = await stop();
    expect(text).toStartWith(
      "Kibi: this session recorded or changed requirements, and the person has not seen them as a signoff view.",
    );
    expect(text).toContain("run `kibi signoff`");
    expect(await stop()).toBeUndefined();

    const dryRun = createKibiWorkspace();
    const preview = session(dryRun);
    await preview.post("mcp__kibi__kb_upsert", {
      type: "req",
      id: "REQ-x",
      dryRun: true,
    });
    expect(await preview.stop()).toBeUndefined();

    // kb_record writes a requirement through kb_upsert; its dry run does not.
    const recorded = createKibiWorkspace();
    const viaRecord = session(recorded);
    await viaRecord.post("mcp__kibi__kb_record", {
      statement: "Totals stay positive.",
      saidBy: "user",
    });
    expect(await viaRecord.stop()).toContain("run `kibi signoff`");
    const recordPreview = session(createKibiWorkspace());
    await recordPreview.post("mcp__kibi__kb_record", {
      statement: "Totals stay positive.",
      saidBy: "user",
      dryRun: true,
    });
    expect(await recordPreview.stop()).toBeUndefined();

    const shown = createKibiWorkspace();
    const withView = session(shown);
    await withView.post("mcp__kibi__kb_upsert", { type: "req", id: "REQ-x" });
    const latest = path.join(shown.root, ".kb", "briefs", "signoff");
    fs.mkdirSync(latest, { recursive: true });
    const later = new Date(Date.now() + 60_000);
    fs.writeFileSync(path.join(latest, "latest.json"), "{}");
    fs.utimesSync(path.join(latest, "latest.json"), later, later);
    expect(await withView.stop()).toBeUndefined();
  });
});

describe("advisory boundary", () => {
  test("hooks never deny, rewrite input, or touch the workspace", async () => {
    const fixture = createKibiWorkspace();
    const before = snapshotTree(fixture.root);
    const { call, pre, post, stop } = session(fixture);
    await call({ hook_event_name: "SessionStart", source: "startup" });
    for (const [tool, input] of [
      ["Read", { file_path: "src/checkout.ts" }],
      ["Edit", { file_path: ".kb/symbols.yaml", old_string: "x" }],
      ["Edit", { file_path: "src/checkout.ts", old_string: "total" }],
      ["Grep", { pattern: "x" }],
    ] as const) {
      const output = await call({
        hook_event_name: "PreToolUse",
        tool_name: tool,
        tool_input: input,
      });
      expect(JSON.stringify(output)).not.toContain("permissionDecision");
      expect(JSON.stringify(output)).not.toContain("updatedInput");
      await pre(tool, input);
    }
    await post("Edit", { file_path: "src/checkout.ts" });
    await stop();
    expect(snapshotTree(fixture.root)).toEqual(before);
  });
});

describe("usage telemetry", () => {
  const optedIn = { ...NO_FIRM_CONFIRM, KIBI_DIAGNOSTIC_MODE: "1" };

  function usageRows(fixture: Fixture): Record<string, unknown>[] {
    const logPath = path.join(fixture.root, ".kb", "usage.log");
    if (!fs.existsSync(logPath)) return [];
    return fs
      .readFileSync(logPath, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  }

  test("writes no rows unless the operator opted in", async () => {
    const fixture = createKibiWorkspace();
    const { pre, post } = session(fixture);
    await pre("Read", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
    });
    await post("Edit", {
      file_path: path.join(fixture.root, "src/checkout.ts"),
    });
    expect(usageRows(fixture)).toEqual([]);
  });

  test("records whether the agent consulted Kibi before reading and editing", async () => {
    const fixture = createKibiWorkspace();
    const { pre, post } = session(fixture, "s-telemetry", optedIn);
    const source = path.join(fixture.root, "src/checkout.ts");

    await pre("Grep", { pattern: "nothing-here" });
    await pre("Read", { file_path: source });
    await post("Edit", { file_path: source });
    await post("mcp__plugin_kibi-claude_kibi__kb_search", {
      query: "rounding",
    });
    await post("Edit", { file_path: source });

    const rows = usageRows(fixture);
    expect(rows.map((row) => [row.hook_action, row.kb_used_before])).toEqual([
      ["search_tip", false],
      ["read_snippet", false],
      ["edited", false],
      ["kb_usage", false],
      ["edited", true],
    ]);
    expect(rows[1]).toMatchObject({
      interface: "hook",
      host: "claude-code",
      session_id: "s-telemetry",
      workspace_root: fixture.root,
      host_tool: "Read",
      path: "src/checkout.ts",
      path_kind: "source",
      requirement_ids: ["REQ-checkout-rounding"],
    });
    expect(rows[3]).toMatchObject({ kb_operation: "kb_search" });
    // Edit rows name the requirements the edited file implements, which is
    // what lets the acceptance report judge lookup-before-first-edit.
    expect(rows[2]).toMatchObject({
      host_tool: "Edit",
      path: "src/checkout.ts",
      requirement_ids: ["REQ-checkout-rounding", "REQ-currency-display"],
    });
  });

  test("records CLI lookups and unlinked edits for the lookup-before-edit metric", async () => {
    const fixture = createKibiWorkspace();
    const { post } = session(fixture, "s-cli", optedIn);
    await post("Bash", {
      command: `printf '%s\\n' '{"query":"rounding"}' | npx --no-install kibi search --input -`,
    });
    await post("Edit", { file_path: path.join(fixture.root, "src/helper.ts") });

    expect(
      usageRows(fixture).map((row) => [
        row.hook_action,
        row.kb_operation,
        row.requirement_ids,
      ]),
    ).toEqual([
      ["kb_usage", "kb_search", []],
      ["edited", null, []],
    ]);
  });

  test("records suppressed context as silent instead of dropping the call", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture, "s-silent", optedIn);
    const source = path.join(fixture.root, "src/checkout.ts");
    await pre("Read", { file_path: source });
    await pre("Read", { file_path: source });
    expect(usageRows(fixture).map((row) => row.hook_action)).toEqual([
      "read_snippet",
      "read_silent",
    ]);
  });

  test("ignores tool calls on files outside the knowledge surface", async () => {
    const fixture = createKibiWorkspace();
    const { pre } = session(fixture, "s-other", optedIn);
    await pre("Read", { file_path: path.join(fixture.root, "README.md") });
    expect(usageRows(fixture)).toEqual([]);
  });
});

describe("workspace stamp", () => {
  test("PreToolUse names the session workspace on a Kibi MCP call that carries none", async () => {
    const fixture = createKibiWorkspace();
    const result = await runHook(
      {
        session_id: "s-stamp",
        cwd: path.join(fixture.root, "src"),
        hook_event_name: "PreToolUse",
        tool_name: "mcp__plugin_kibi-claude_kibi__kb_search",
        tool_input: { query: "rounding" },
      },
      { pluginData: fixture.pluginData, env: {} },
    );
    // No permission decision: Claude Code's permission flow still applies.
    expect(result).toEqual({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        updatedInput: { query: "rounding", workspaceRoot: fixture.root },
      },
    });
  });

  test("PreToolUse leaves a Kibi MCP call that names a workspace alone", async () => {
    const fixture = createKibiWorkspace();
    const worktree = tempDir("kibi-claude-worktree-");
    // The agent's workspace is not replaced by the session's, so the call
    // still reaches the worktree the agent asked for.
    expect(
      await runHook(
        {
          session_id: "s-stamp",
          cwd: path.join(fixture.root, "src"),
          hook_event_name: "PreToolUse",
          tool_name: "mcp__plugin_kibi-claude_kibi__kb_search",
          tool_input: { query: "rounding", workspaceRoot: worktree },
        },
        { pluginData: fixture.pluginData, env: {} },
      ),
    ).toEqual({});
  });

  test("a Kibi call outside any Kibi workspace is left alone", async () => {
    const root = tempDir("kibi-claude-plain-");
    const pluginData = tempDir("kibi-claude-plain-data-");
    write(root, ".git/HEAD", "ref: refs/heads/main\n");
    const result = await runHook(
      {
        session_id: "s-stamp",
        cwd: root,
        hook_event_name: "PreToolUse",
        tool_name: "mcp__plugin_kibi-claude_kibi__kb_search",
        tool_input: { query: "rounding" },
      },
      { pluginData, env: {} },
    );
    expect(result).toEqual({});
  });
});

const claudePluginRoot = path.resolve(import.meta.dir, "..");

type HookCommandRun = { code: number | null; stdout: string; stderr: string };

/**
 * Run the command `hooks/hooks.json` registers for `event` the way Claude
 * Code does for a tool call its matcher selects: through a shell, from the
 * session cwd, with the plugin root and data directories in the environment
 * and the hook payload on stdin. The command starts the committed
 * `lib/hook-runner.mjs` bundle that installs ship.
 */
function runClaudeHookCommand(
  event: string,
  toolName: string,
  payload: Record<string, unknown>,
  fixture: Fixture,
): Promise<HookCommandRun> {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(claudePluginRoot, "hooks", "hooks.json"), "utf8"),
  ) as {
    hooks: Record<
      string,
      { matcher?: string; hooks: { type: string; command: string }[] }[]
    >;
  };
  const group = manifest.hooks[event]?.find(
    (candidate) =>
      candidate.matcher === undefined ||
      new RegExp(`^(?:${candidate.matcher})$`).test(toolName),
  );
  const command = group?.hooks[0]?.command;
  if (!command) throw new Error(`hooks.json routes no ${event} ${toolName}`);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    CLAUDE_PLUGIN_ROOT: claudePluginRoot,
    CLAUDE_PLUGIN_DATA: fixture.pluginData,
  };
  // A developer's own telemetry opt-in must not reach the hook process.
  for (const key of ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"]) {
    Reflect.deleteProperty(env, key);
  }
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd: fixture.root,
      env,
      shell: true,
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.setEncoding("utf8").on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", reject);
    child.on("close", (code) => resolve({ code, stdout, stderr }));
    child.stdin.end(
      JSON.stringify({
        ...payload,
        hook_event_name: event,
        tool_name: toolName,
      }),
    );
  });
}

describe("hook command pre-edit snippet (end to end)", () => {
  test("the PreToolUse command gives a first Edit of linked code its requirement, what it must keep true and its decision within the snippet budget", async () => {
    const fixture = createKibiWorkspace();
    const edit = () =>
      runClaudeHookCommand(
        "PreToolUse",
        "Edit",
        {
          session_id: "e2e-edit",
          cwd: fixture.root,
          tool_input: {
            file_path: path.join(fixture.root, "src/checkout.ts"),
            old_string: "  return Math.round(total * 100) / 100;",
            new_string: "  return total;",
          },
        },
        fixture,
      );

    const run = await edit();
    expect(run.code).toBe(0);
    expect(run.stderr).toBe("");
    const output = JSON.parse(run.stdout) as HookOutput;
    // The requirement is firm, so the agent is also warned; nobody is asked.
    expect(output.hookSpecificOutput?.permissionDecision).toBeUndefined();
    const [text = "", firmContext] = (
      output.hookSpecificOutput?.additionalContext ?? ""
    ).split("\n\n");
    expect(firmContext).toStartWith(
      "Kibi: this edit changes computeTotal in src/checkout.ts, which implements a firm requirement, a rule the person set: REQ-checkout-rounding: Checkout totals round to cents.",
    );
    expect(text).toStartWith(
      "Kibi knowledge for src/checkout.ts (symbol manifest):\n- REQ-checkout-rounding [firm: ask before changing]: Checkout totals round to cents — computeTotal\n",
    );
    expect(text).toContain(
      "\nREQ-checkout-rounding must keep true: Totals round half up to two decimals.\n",
    );
    expect(text).toContain(
      "\nDecision: ADR-money-as-decimal [firm: ask before changing]: Money is computed as decimal cents.\n",
    );
    expect(text).toContain(
      "\nThe edit is inside computeTotal, which implements REQ-checkout-rounding.\n",
    );
    expect(text.length).toBeLessThanOrEqual(MAX_SNIPPET_CHARS);

    // The session already has the snippet; an edit that has not landed is
    // still warned about, without repeating the snippet.
    const repeat = await edit();
    expect(repeat.code).toBe(0);
    const again = JSON.parse(repeat.stdout) as HookOutput;
    expect(again.hookSpecificOutput?.permissionDecision).toBeUndefined();
    expect(again.hookSpecificOutput?.additionalContext).toStartWith(
      "Kibi: this edit changes computeTotal in src/checkout.ts, which implements a firm requirement",
    );
  }, 30_000);
});

describe("Kibi level and required evidence warning", () => {
  const requirementDoc = (evidence: string) =>
    `---\nid: REQ-floor\ntitle: Floor\nstatus: open\nrequired_evidence: ${evidence}\norigin:\n  kind: agent\n---\nBody.\n`;

  function guarded() {
    const fixture = createKibiWorkspace();
    fs.writeFileSync(
      path.join(fixture.root, "package.json"),
      `${JSON.stringify({ name: "app" })}\n`,
    );
    fs.writeFileSync(
      path.join(fixture.root, ".kb/requirements/REQ-floor.md"),
      requirementDoc("tested"),
    );
    const { call } = session(fixture, "guard");
    const raw = (toolName: string, toolInput: Record<string, unknown>) =>
      call({
        hook_event_name: "PreToolUse",
        tool_name: toolName,
        tool_input: toolInput,
      });
    return { fixture, raw };
  }

  test("an edit tool call with no usable path is not a guarded change", async () => {
    const { raw } = guarded();
    for (const toolInput of [{}, { file_path: "" }]) {
      const specific = (await raw("Write", toolInput)).hookSpecificOutput;
      expect(specific?.permissionDecision).toBeUndefined();
      expect(specific?.additionalContext ?? "").not.toContain("Kibi level");
    }
  });

  test("an edit that changes the level warns the agent every time and asks nobody", async () => {
    const { raw } = guarded();
    const write = {
      file_path: "package.json",
      content: JSON.stringify({ name: "app", kibi: { level: "remember" } }),
    };
    for (let attempt = 0; attempt < 2; attempt++) {
      const specific = (await raw("Write", write)).hookSpecificOutput;
      expect(specific?.permissionDecision).toBeUndefined();
      expect(specific?.permissionDecisionReason).toBeUndefined();
      expect(specific?.additionalContext).toContain(
        "this change changes the Kibi level from test to remember (package.json). That is the person's decision, not yours: nobody is asked now, but kibi check --staged blocks the commit until they approve it at signoff, unless an open assumption records this exact change.",
      );
    }
    // An edit that keeps the level is not warned about.
    expect(
      (
        await raw("Write", {
          file_path: "package.json",
          content: JSON.stringify({ name: "renamed" }),
        })
      ).hookSpecificOutput?.additionalContext,
    ).toBeUndefined();
  });

  test("an edit of a requirement that lowers its floor warns the agent", async () => {
    const { raw } = guarded();
    const specific = (
      await raw("Edit", {
        file_path: ".kb/requirements/REQ-floor.md",
        old_string: "required_evidence: tested",
        new_string: "required_evidence: asserted",
      })
    ).hookSpecificOutput;
    expect(specific?.permissionDecision).toBeUndefined();
    expect(specific?.additionalContext).toContain(
      "lowers the evidence REQ-floor must reach from tested to asserted",
    );
  });

  test("a shell command that moves the level warns the agent", async () => {
    const { raw } = guarded();
    const specific = (
      await raw("Bash", {
        command: "kibi init --level remember",
      })
    ).hookSpecificOutput;
    expect(specific?.permissionDecision).toBeUndefined();
    expect(specific?.additionalContext).toContain(
      "the Kibi level from test to remember",
    );
  });

  test("a kb_upsert that lowers a floor warns the agent, with the workspace still stamped", async () => {
    const { fixture, raw } = guarded();
    const specific = (
      await raw("mcp__kibi__kb_upsert", {
        type: "req",
        id: "REQ-floor",
        properties: { required_evidence: "unverified" },
      })
    ).hookSpecificOutput;
    expect(specific?.permissionDecision).toBeUndefined();
    expect(specific?.additionalContext).toContain(
      "lowers the evidence REQ-floor must reach from tested to unverified",
    );
    expect(specific?.updatedInput?.workspaceRoot).toBe(fixture.root);
    const raised = (
      await raw("mcp__kibi__kb_upsert", {
        type: "req",
        id: "REQ-floor",
        properties: { required_evidence: "proved" },
        workspaceRoot: fixture.root,
      })
    ).hookSpecificOutput;
    expect(raised).toBeUndefined();
  });
});

describe("a Stop reminder with more files than it names", () => {
  test("names the files it left out at the next stop", async () => {
    const fixture = createKibiWorkspace();
    const { post, stop } = session(fixture);
    const files = Array.from({ length: 10 }, (_, i) => `src/file${i}.ts`);
    for (const file of files) {
      await post("Edit", { file_path: path.join(fixture.root, file) });
    }
    const first = await stop();
    expect(first).toContain("src/file7.ts");
    expect(first).not.toContain("src/file8.ts");
    const second = await stop();
    expect(second).toContain("src/file8.ts");
    expect(second).toContain("src/file9.ts");
    expect(second).not.toContain("src/file7.ts");
  });
});
