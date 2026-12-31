import { afterEach, describe, expect, test } from "bun:test";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";

import { MISSING_HOOKS_NOTE } from "@getkibi/agent-core/checkout-hooks";
import {
  captureReminder,
  ruleCaptureTemplate,
  rulePromptNote,
} from "@getkibi/agent-core/decision-guard";
import {
  FIRM_EDIT_RECEIPT_VERSION,
  firmEditCodeHash,
  firmEditReceiptPath,
  firmEditStatementHash,
  serializeFirmEditReceipt,
} from "@getkibi/agent-core/firm-edit-review";
import { MAX_SNIPPET_CHARS } from "@getkibi/agent-core/snippets";
import {
  hashTelemetryId,
  workspaceSessionHash,
} from "@getkibi/agent-core/usage-telemetry";
import { type HookResult, runHook } from "../src/hook-runner";
import {
  loadHookState,
  resolvePluginDataDir,
  resolveWorkspaceStateDir,
} from "../src/hook-state";
import { CODEX_SESSION_NOTE, impactCheckReminder } from "../src/messages";

function createTempRoot(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function optInWorkspace(root: string): void {
  // Inside Git, so the session brief carries no no-Git advisory.
  if (!fs.existsSync(path.join(root, ".git")))
    fs.mkdirSync(path.join(root, ".git"));
  fs.mkdirSync(path.join(root, ".kb"), { recursive: true });
  fs.writeFileSync(path.join(root, ".kb", "manifest.json"), "{}");
}

const tempRoots: string[] = [];

async function recordKbUpsert(cwd: string, pluginData: string): Promise<void> {
  await runHook(
    {
      event: "PostToolUse",
      cwd,
      toolName: "CallMcpTool",
      toolInput: { toolName: "kb_upsert", arguments: {} },
    },
    { pluginData },
  );
}

afterEach(() => {
  for (const root of tempRoots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

describe("Codex hook runner workspace opt-in", () => {
  test("every hook event stays silent in an unconfigured workspace", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);

    for (const event of ["SessionStart", "PreToolUse", "PostToolUse", "Stop"]) {
      const result = await runHook(
        {
          event,
          cwd,
          toolName: "Write",
          toolInput: { file_path: ".kb/requirements/REQ-1.md" },
        },
        { pluginData },
      );

      expect(result).toEqual({ continue: true });
      expect(result.systemMessage).toBeUndefined();
    }
  });

  test("unconfigured hooks neither track edits nor write state", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);

    await runHook(
      {
        event: "PostToolUse",
        cwd,
        toolName: "Edit",
        toolInput: { file_path: "src/hook-runner.ts" },
      },
      { pluginData },
    );
    await runHook({ event: "Stop", cwd }, { pluginData });

    expect(fs.existsSync(path.join(pluginData, "workspaces"))).toBe(false);
    expect(fs.existsSync(path.join(cwd, ".kb"))).toBe(false);
  });

  test("a nested repository with its own .git does not inherit opt-in", async () => {
    const enclosing = createTempRoot("kibi-codex-enclosing-");
    optInWorkspace(enclosing);
    const nested = path.join(enclosing, "vendored");
    fs.mkdirSync(path.join(nested, ".git"), { recursive: true });
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(nested, pluginData);

    const result = await runHook(
      {
        event: "SessionStart",
        cwd: nested,
      },
      { pluginData },
    );

    expect(result).toEqual({ continue: true });
    expect(result.systemMessage).toBeUndefined();
  });

  test("SessionStart opens an opted-in workspace with the shared session brief", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);

    expect(
      await runHook({ event: "SessionStart", cwd }, { pluginData }),
    ).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: sessionBriefWith([CODEX_SESSION_NOTE]),
      },
    });
  });

  test("SessionStart tells the agent when the checkout has no Kibi hooks", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    spawnSync("git", ["init", "-q"], { cwd });
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);

    expect(
      await runHook({ event: "SessionStart", cwd }, { pluginData }),
    ).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: sessionBriefWith([
          CODEX_SESSION_NOTE,
          MISSING_HOOKS_NOTE,
        ]),
      },
    });
  });

  test("PreToolUse keeps the direct .kb edit warning in opted-in workspaces", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);

    const result = await runHook(
      {
        event: "PreToolUse",
        cwd,
        toolName: "Write",
        toolInput: { file_path: ".kb/config.json" },
      },
      { pluginData },
    );

    expect(result.continue).toBe(true);
    expect(result.systemMessage).toContain("Avoid direct edits to .kb/");
  });

  test("PreToolUse notes a source edit no symbol links, once, and ignores other edits", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);
    const write = (file_path: string) =>
      runHook(
        {
          event: "PreToolUse",
          session_id: "s1",
          cwd,
          toolName: "Write",
          toolInput: { file_path },
        },
        { pluginData },
      );

    const first = await write("src/hook-runner.ts");
    expect(first.systemMessage).toBeUndefined();
    expect(JSON.stringify(first)).toContain(
      "no symbol in src/hook-runner.ts is linked to a requirement yet",
    );
    expect(await write("src/hook-runner.ts")).toEqual({ continue: true });
    expect(await write("docs/guide.md")).toEqual({ continue: true });
    expect(await write("tests/hook-runner.test.ts")).toEqual({
      continue: true,
    });
  });

  test("PostToolUse tracks explicit meaningful paths in opted-in workspaces", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);

    await runHook(
      {
        event: "PostToolUse",
        cwd,
        toolName: "Edit",
        toolInput: { file_path: "src/hook-runner.ts" },
      },
      { pluginData },
    );

    const workspaceDataRoot = path.join(pluginData, "workspaces");
    const workspaceDirs = fs.readdirSync(workspaceDataRoot);
    expect(workspaceDirs).toHaveLength(1);
    const state = loadHookState(
      path.join(workspaceDataRoot, workspaceDirs[0] as string),
    );
    expect(state.dirtyPaths).toEqual(["src/hook-runner.ts"]);
  });

  test("Stop keeps freshness reminders scoped to the edited workspace", async () => {
    const workspaceA = createTempRoot("kibi-codex-a-");
    optInWorkspace(workspaceA);
    const workspaceB = createTempRoot("kibi-codex-b-");
    optInWorkspace(workspaceB);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(workspaceA, workspaceB, pluginData);

    await runHook(
      {
        event: "PostToolUse",
        cwd: workspaceA,
        toolName: "Write",
        toolInput: { file_path: "docs/a.md" },
      },
      { pluginData },
    );

    // Activity in workspace B must not be visible from workspace A.
    await runHook(
      {
        event: "PostToolUse",
        cwd: workspaceB,
        toolName: "Write",
        toolInput: { file_path: "docs/b.md" },
      },
      { pluginData },
    );
    const stopA = await runHook(
      { event: "Stop", cwd: workspaceA },
      { pluginData },
    );
    expect(stopA.decision).toBe("block");
    expect(stopA.reason).toContain("docs/a.md");
    expect(stopA.reason).not.toContain("docs/b.md");
  });

  test("invocation from a subdirectory maps to the repository workspace state", async () => {
    const workspace = createTempRoot("kibi-codex-root-");
    optInWorkspace(workspace);
    const subdir = path.join(workspace, "packages", "codex");
    fs.mkdirSync(subdir, { recursive: true });
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(workspace, pluginData);

    await runHook(
      {
        event: "PostToolUse",
        cwd: subdir,
        toolName: "Write",
        toolInput: { file_path: "docs/subdir.md" },
      },
      { pluginData },
    );
    const stopFromRoot = await runHook(
      { event: "Stop", cwd: workspace },
      { pluginData },
    );

    expect(stopFromRoot.reason).toContain("docs/subdir.md");
    expect(loadHookStateFromPluginData(pluginData).dirtyPaths).toEqual([]);
  });

  test("git worktrees keep separate hook state from the main checkout", async () => {
    const mainCheckout = createTempRoot("kibi-codex-main-");
    optInWorkspace(mainCheckout);
    const worktree = createTempRoot("kibi-codex-wt-");
    optInWorkspace(worktree);
    // A linked worktree has a .git file, not a directory.
    fs.rmSync(path.join(worktree, ".git"), { recursive: true });
    fs.writeFileSync(
      path.join(worktree, ".git"),
      "gitdir: elsewhere/kibi/.git/worktrees/wt\n",
    );
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(mainCheckout, worktree, pluginData);

    await runHook(
      {
        event: "PostToolUse",
        cwd: worktree,
        toolName: "Write",
        toolInput: { file_path: "docs/wt.md" },
      },
      { pluginData },
    );
    const stopMain = await runHook(
      { event: "Stop", cwd: mainCheckout },
      { pluginData },
    );

    expect(stopMain).toEqual({ continue: true });
  });

  test("Stop keeps the impact-check reminder after unverified source edits", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);
    await runHook(
      {
        event: "PostToolUse",
        cwd,
        toolName: "Edit",
        toolInput: { file_path: "src/hook-runner.ts" },
      },
      { pluginData },
    );
    await runHook(
      {
        event: "PostToolUse",
        cwd,
        toolName: "CallMcpTool",
        toolInput: { toolName: "kb_check" },
      },
      { pluginData },
    );
    await recordKbUpsert(cwd, pluginData);

    const result = await runHook({ event: "Stop", cwd }, { pluginData });

    // systemMessage reaches only the person; the agent gets `reason`.
    expect(result).toMatchObject({ continue: true, decision: "block" });
    expect(result.systemMessage).toBeUndefined();
    expect(result.reason).toContain("kb_check({changed:true");
    expect(result.reason).toContain("src/hook-runner.ts");
  });

  test("Stop stays quiet after an impact-enabled kb_check covers source edits", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);
    await runHook(
      {
        event: "PostToolUse",
        cwd,
        toolName: "Edit",
        toolInput: { file_path: "src/hook-runner.ts" },
      },
      { pluginData },
    );
    await runHook(
      {
        event: "PostToolUse",
        cwd,
        toolName: "CallMcpTool",
        toolInput: {
          toolName: "kb_check",
          arguments: {
            sourceFiles: ["src/hook-runner.ts"],
            includeImpactDiagnostics: true,
            includeWorkingTreeDiff: true,
          },
        },
      },
      { pluginData },
    );
    await recordKbUpsert(cwd, pluginData);

    expect(await runHook({ event: "Stop", cwd }, { pluginData })).toEqual({
      continue: true,
    });
  });

  test.each([
    { changed: true, base: "origin/develop" },
    { changed: true, staged: true },
  ])(
    "Stop still reminds after a kb_check of %o, which judges none of the edit",
    async (elsewhere) => {
      const cwd = createTempRoot("kibi-codex-cwd-");
      optInWorkspace(cwd);
      const pluginData = createTempRoot("kibi-codex-data-");
      tempRoots.push(cwd, pluginData);
      await runHook(
        {
          event: "PostToolUse",
          cwd,
          toolName: "Edit",
          toolInput: { file_path: "src/hook-runner.ts" },
        },
        { pluginData },
      );
      await runHook(
        {
          event: "PostToolUse",
          cwd,
          toolName: "CallMcpTool",
          toolInput: {
            toolName: "kb_check",
            arguments: { ...elsewhere, sourceFiles: ["src/hook-runner.ts"] },
          },
        },
        { pluginData },
      );
      await recordKbUpsert(cwd, pluginData);

      expect(
        await runHook({ event: "Stop", cwd }, { pluginData }),
      ).toMatchObject({ decision: "block" });
    },
  );

  test("hooks fall back to the process cwd when the payload omits it", async () => {
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);

    // In this dogfood repository the process cwd resolves to an opted-in
    // workspace, so the event must keep working without an explicit cwd.
    const result = await runHook({ event: "Stop" }, { pluginData });

    expect(result.continue).toBe(true);
  });

  test("unknown hook events continue without messages", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);

    expect(
      await runHook({ event: "FutureHookEvent", cwd }, { pluginData }),
    ).toEqual({ continue: true });
  });
});

function loadHookStateFromPluginData(pluginData: string) {
  const workspaceDirs = fs.readdirSync(path.join(pluginData, "workspaces"));
  expect(workspaceDirs).toHaveLength(1);
  return loadHookState(
    path.join(pluginData, "workspaces", workspaceDirs[0] as string),
  );
}

describe("Codex hook runner workspace stamp", () => {
  test("PreToolUse names the session workspace on a Kibi MCP call that carries none", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);
    optInWorkspace(cwd);
    fs.mkdirSync(path.join(cwd, "src"));
    const result = await runHook(
      {
        hook_event_name: "PreToolUse",
        cwd: path.join(cwd, "src"),
        tool_name: "mcp__kibi__kb_search",
        tool_input: { query: "checkout", limit: 5 },
      },
      { pluginData },
    );
    // Codex applies updatedInput only with an allow decision; that decision
    // does not override the server's own tool approval mode.
    expect(result).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "allow",
        updatedInput: { query: "checkout", limit: 5, workspaceRoot: cwd },
      },
    });
  });

  test("PreToolUse leaves a Kibi MCP call that names a workspace alone", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    const worktree = createTempRoot("kibi-codex-worktree-");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, worktree, pluginData);
    optInWorkspace(cwd);
    // The agent's workspace is not replaced by the session's, so the call
    // still reaches the worktree the agent asked for.
    expect(
      await runHook(
        {
          hook_event_name: "PreToolUse",
          cwd,
          tool_name: "mcp__kibi__kb_search",
          tool_input: { query: "checkout", workspaceRoot: worktree },
        },
        { pluginData },
      ),
    ).toEqual({ continue: true });
  });

  test("other tools and unconfigured workspaces are left alone", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    const plain = createTempRoot("kibi-codex-plain-");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, plain, pluginData);
    optInWorkspace(cwd);
    expect(
      await runHook(
        {
          hook_event_name: "PreToolUse",
          cwd,
          tool_name: "mcp__other__kb_search",
          tool_input: {},
        },
        { pluginData },
      ),
    ).toEqual({ continue: true });
    expect(
      await runHook(
        {
          hook_event_name: "PreToolUse",
          cwd: plain,
          tool_name: "mcp__kibi__kb_search",
          tool_input: {},
        },
        { pluginData },
      ),
    ).toEqual({ continue: true });
  });
});

function writeFile(root: string, relativePath: string, content: string): void {
  const target = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
}

/** Opted-in workspace whose checkout code implements a grounded requirement. */
function linkedWorkspace(requirementStatus = "open"): string {
  const root = createTempRoot("kibi-codex-linked-");
  tempRoots.push(root);
  optInWorkspace(root);
  writeFile(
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
      "      - type: covered_by",
      "        target: TEST-checkout-rounding",
      "",
    ].join("\n"),
  );
  writeFile(
    root,
    ".kb/requirements/REQ-checkout-rounding.md",
    `---\nid: REQ-checkout-rounding\ntitle: Checkout totals round to cents\nstatus: ${requirementStatus}\nlinks:\n  - type: constrains\n    target: FACT-checkout-total\n  - type: requires_property\n    target: FACT-total-rounding-cents\n  - ADR-money-as-decimal\nrationale: Finance reconciles every order to the cent.\norigin:\n  kind: human\n  recorded_at: '2026-10-01T00:00:00Z'\n---\n`,
  );
  writeFile(
    root,
    ".kb/facts/FACT-total-rounding-cents.md",
    "---\nid: FACT-total-rounding-cents\ntitle: Totals round half up to two decimals\nstatus: active\n---\n",
  );
  writeFile(
    root,
    ".kb/adr/ADR-money-as-decimal.md",
    "---\nid: ADR-money-as-decimal\ntitle: Money is computed as decimal cents\nstatus: accepted\n---\n",
  );
  writeFile(root, "src/checkout.ts", "export const computeTotal = 1;\n");
  return root;
}

const CHECKOUT_PATCH = [
  "*** Begin Patch",
  "*** Update File: src/checkout.ts",
  "@@",
  "-export const computeTotal = 1;",
  "+export const computeTotal = 2;",
  "*** End Patch",
].join("\n");

describe("Codex pre-edit knowledge", () => {
  async function preEdit(
    cwd: string,
    pluginData: string,
    sessionId = "codex-session-1",
  ) {
    return runHook(
      {
        hook_event_name: "PreToolUse",
        session_id: sessionId,
        cwd,
        tool_name: "apply_patch",
        tool_input: { command: CHECKOUT_PATCH },
      },
      { pluginData },
    );
  }

  test("an apply_patch to linked code names what its requirement must keep true and why", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);

    const result = await preEdit(cwd, pluginData);
    const specific = result.hookSpecificOutput;
    // The first edit of firm code is held once: its context is the reason.
    expect(specific).toMatchObject({ permissionDecision: "deny" });
    const context =
      specific && "permissionDecisionReason" in specific
        ? specific.permissionDecisionReason
        : "";
    expect(result.hookSpecificOutput?.hookEventName).toBe("PreToolUse");
    expect(result.systemMessage).toBeUndefined();
    expect(context).toContain(
      "Kibi knowledge for src/checkout.ts (symbol manifest):\n- REQ-checkout-rounding [firm: ask before changing]: Checkout totals round to cents — computeTotal",
    );
    expect(context).toContain(
      "REQ-checkout-rounding must keep true: Totals round half up to two decimals.",
    );
    expect(context).toContain(
      "Decision: ADR-money-as-decimal [firm: ask before changing]: Money is computed as decimal cents.",
    );
    expect(context).toContain("Covered by: TEST-checkout-rounding.");
  });

  test("the snippet is shown once per file per session", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);

    expect((await preEdit(cwd, pluginData)).hookSpecificOutput).toBeDefined();
    expect(await preEdit(cwd, pluginData)).toEqual({ continue: true });
    expect(
      (await preEdit(cwd, pluginData, "codex-session-2")).hookSpecificOutput,
    ).toBeDefined();
  });

  test("a superseded lead requirement is not presented as something to keep true", async () => {
    const cwd = linkedWorkspace("superseded");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);

    const result = await preEdit(cwd, pluginData);
    const context =
      result.hookSpecificOutput &&
      "additionalContext" in result.hookSpecificOutput
        ? result.hookSpecificOutput.additionalContext
        : "";
    expect(context).toContain(
      "- REQ-checkout-rounding (superseded): Checkout totals round to cents",
    );
    expect(context).not.toContain("must keep true");
    expect(context).not.toContain("Decision:");
  });

  test("an unlinked source file gets the discovery note once per session", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const write = (sessionId: string) =>
      runHook(
        {
          hook_event_name: "PreToolUse",
          session_id: sessionId,
          cwd,
          tool_name: "Write",
          tool_input: { file_path: "src/other.ts" },
        },
        { pluginData },
      );
    const first = await write("s1");
    expect(first.hookSpecificOutput).toEqual({
      hookEventName: "PreToolUse",
      additionalContext: [
        "Kibi: no symbol in src/other.ts is linked to a requirement yet; that does not mean no recorded rule covers the behavior it implements.",
        "No requirement title matches this file, so nothing recorded is known to cover it.",
        'kb_search({query:"<behavior being changed>", sourceLocations:[{path:"src/other.ts"}]}) finds a rule recorded under other words. A decision this change makes for this code (a rule the person states, a limit, who may do what) is recorded with kb_record (statement, why, who said it, code) before the work is reported done.',
      ].join("\n"),
    });
    expect(await write("s1")).toEqual({ continue: true });
    expect((await write("s2")).hookSpecificOutput).toBeDefined();
  });

  test("an unreadable manifest is reported once instead of calling files unlinked", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    writeFile(
      cwd,
      ".kb/symbols.yaml",
      "symbols: [ { id: SYM-computeTotal, sourceFile: src/checkout.ts\n",
    );
    const write = (file_path: string) =>
      runHook(
        {
          hook_event_name: "PreToolUse",
          session_id: "s1",
          cwd,
          tool_name: "Write",
          tool_input: { file_path },
        },
        { pluginData },
      );
    const first = JSON.stringify(await write("src/checkout.ts"));
    expect(first).toContain("could not read .kb/symbols.yaml");
    expect(first).not.toContain("is linked to a requirement yet");
    expect(await write("src/other.ts")).toEqual({ continue: true });
  });
});

/**
 * Replay of a hook trace recorded on a test project during an evaluation,
 * with the project's paths rewritten to this fixture.
 */
describe("Codex evaluation trace replay", () => {
  const UNLINKED_PATCH = [
    "*** Begin Patch",
    "*** Update File: src/guard.ts",
    "@@",
    "-export const guard = () => true;",
    "+export const guard = () => true; // probe",
    "*** End Patch",
  ].join("\n");

  test("an apply_patch to an unlinked file gets the note, and Stop reminds of the impact check once", async () => {
    const cwd = linkedWorkspace();
    writeFile(cwd, "src/guard.ts", "export const guard = () => true;\n");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const event = (payload: Record<string, unknown>) =>
      runHook({ session_id: "b4", cwd, ...payload }, { pluginData });

    expect(
      await event({ hook_event_name: "SessionStart", source: "startup" }),
    ).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: sessionBriefWith([CODEX_SESSION_NOTE]),
      },
    });
    const linkedEdit = await event({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: { input: CHECKOUT_PATCH },
    });
    expect(JSON.stringify(linkedEdit)).toContain("must keep true");

    const unlinkedEdit = await event({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: { input: UNLINKED_PATCH },
    });
    expect(unlinkedEdit.hookSpecificOutput).toMatchObject({
      hookEventName: "PreToolUse",
      additionalContext: expect.stringContaining(
        "Kibi: no symbol in src/guard.ts is linked to a requirement yet; that does not mean no recorded rule covers the behavior it implements.\nNo requirement title matches this file, so nothing recorded is known to cover it.\nkb_search(",
      ),
    });
    expect(
      await event({
        hook_event_name: "PostToolUse",
        tool_name: "apply_patch",
        tool_input: { input: UNLINKED_PATCH },
      }),
    ).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: expect.stringContaining(
          'kb_check({changed:true, sourceFiles:["src/guard.ts"]})',
        ),
      },
    });

    const stop = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(stop.continue).toBe(true);
    expect(stop.decision).toBe("block");
    expect(stop.reason).toContain("recorded nothing in the knowledge base");
    expect(stop.reason).toContain(
      'kb_check({changed:true, sourceFiles:["src/guard.ts"]})',
    );
    expect(
      await event({ hook_event_name: "Stop", stop_hook_active: false }),
    ).toEqual({ continue: true });
  });

  test("an apply_patch to .kb/ gets the direct-edit warning", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const result = await runHook(
      {
        hook_event_name: "PreToolUse",
        cwd,
        tool_name: "apply_patch",
        tool_input: {
          input:
            "*** Begin Patch\n*** Update File: .kb/requirements/REQ-checkout-rounding.md\n@@\n-a\n+b\n*** End Patch",
        },
      },
      { pluginData },
    );
    expect(result.systemMessage).toContain("Avoid direct edits to .kb/");
  });
});

describe("Codex decision guard", () => {
  const FIRM_NOTICE =
    "which implements a firm requirement, a rule the person set";
  const GUARD_PATCH = [
    "*** Begin Patch",
    "*** Update File: src/guard.ts",
    "@@",
    "-export const guard = () => true;",
    "+export const guard = () => false;",
    "*** End Patch",
  ].join("\n");

  function contextOf(result: HookResult): string {
    const specific = result.hookSpecificOutput;
    if (specific && "permissionDecisionReason" in specific)
      return specific.permissionDecisionReason;
    return specific && "additionalContext" in specific
      ? specific.additionalContext
      : "";
  }

  function session(env: NodeJS.ProcessEnv = {}) {
    const cwd = linkedWorkspace();
    writeFile(cwd, "src/guard.ts", "export const guard = () => true;\n");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    return (payload: Record<string, unknown>, sessionId = "guard-1") =>
      runHook({ session_id: sessionId, cwd, ...payload }, { pluginData, env });
  }

  test("an edit of code implementing a firm requirement is denied once per requirement per session, with the rule and what to do as the reason", async () => {
    const event = session();
    const patch = {
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: { command: CHECKOUT_PATCH },
    };

    const denied = await event(patch);
    expect(denied.hookSpecificOutput).toMatchObject({
      hookEventName: "PreToolUse",
      permissionDecision: "deny",
    });
    const first = contextOf(denied);
    expect(first).toStartWith(
      "Kibi: this edit changes computeTotal in src/checkout.ts, which implements a firm requirement, a rule the person set: REQ-checkout-rounding: Checkout totals round to cents.\nThis edit was held and has not been applied. Unless the edit keeps the rule, make the change you recommend and record it as an assumption (kb_review_firm_edit): the person settles it before the pull request, and it is rolled back if they decline. Make the same edit again and it goes through.",
    );
    expect(first).toContain("kb_review_firm_edit");
    expect(first).not.toContain("already applied");
    expect(first).toContain("Kibi knowledge for src/checkout.ts");
    // The requirement's whole statement, with the version a keeps review carries.
    expect(first).toContain("- REQ-checkout-rounding [statement version ");
    // The same edit made again goes through.
    const retry = await event(patch);
    expect(contextOf(retry)).not.toContain(FIRM_NOTICE);
    expect(JSON.stringify(retry)).not.toContain("permissionDecision");
    // Another session is held again.
    expect(contextOf(await event(patch, "guard-2"))).toContain(FIRM_NOTICE);
  });

  test("the deny output has the shape Codex accepts: a non-empty reason and no other decision fields", async () => {
    const event = session();
    const denied = await event({
      hook_event_name: "PreToolUse",
      tool_name: "Write",
      tool_input: {
        file_path: "src/checkout.ts",
        content: "export const computeTotal = 1;\n",
      },
    });
    expect(Object.keys(denied).sort()).toEqual([
      "continue",
      "hookSpecificOutput",
    ]);
    expect(denied.continue).toBe(true);
    const specific = denied.hookSpecificOutput as Record<string, unknown>;
    expect(Object.keys(specific).sort()).toEqual([
      "hookEventName",
      "permissionDecision",
      "permissionDecisionReason",
    ]);
    expect(String(specific.permissionDecisionReason).length).toBeGreaterThan(0);
  });

  test("an edit of code with no firm requirement, and tools that edit nothing, are never denied", async () => {
    const event = session();
    const denies = (result: HookResult) =>
      JSON.stringify(result).includes('"deny"');
    // Code that implements no firm requirement.
    expect(
      denies(
        await event({
          hook_event_name: "PreToolUse",
          tool_name: "apply_patch",
          tool_input: { command: GUARD_PATCH },
        }),
      ),
    ).toBe(false);
    // Tools that do not edit, on the firm file itself.
    for (const call of [
      { tool_name: "Read", tool_input: { file_path: "src/checkout.ts" } },
      { tool_name: "Grep", tool_input: { pattern: "computeTotal" } },
      { tool_name: "Bash", tool_input: { command: "cat src/checkout.ts" } },
      { tool_name: "Bash", tool_input: { command: "ls src" } },
      {
        tool_name: "mcp__kibi__kb_query",
        tool_input: { type: "req" },
      },
    ]) {
      expect(
        denies(await event({ hook_event_name: "PreToolUse", ...call })),
      ).toBe(false);
    }
  });

  test("a firm edit is not held when the session cannot remember that it was, so it is never held twice", async () => {
    const cwd = linkedWorkspace();
    const blocker = createTempRoot("kibi-codex-data-");
    tempRoots.push(blocker);
    // A plugin-data path below a file: no state can be written there.
    const pluginData = path.join(blocker, "file", "data");
    fs.writeFileSync(path.join(blocker, "file"), "");
    const result = await runHook(
      {
        session_id: "no-state",
        cwd,
        hook_event_name: "PreToolUse",
        tool_name: "apply_patch",
        tool_input: { command: CHECKOUT_PATCH },
      },
      { pluginData },
    );
    expect(JSON.stringify(result)).not.toContain("permissionDecision");
  });

  test("a held edit writes nothing to .kb, and neither does the retry", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const snapshot = (): Record<string, string> => {
      const files: Record<string, string> = {};
      const walk = (dir: string) => {
        for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
          const full = path.join(dir, entry.name);
          if (entry.isDirectory()) walk(full);
          else files[path.relative(cwd, full)] = fs.readFileSync(full, "utf8");
        }
      };
      walk(path.join(cwd, ".kb"));
      return files;
    };
    const before = snapshot();
    const decisions: unknown[] = [];
    for (const sessionId of ["held-1", "held-1", "held-2"]) {
      const result = await runHook(
        {
          session_id: sessionId,
          cwd,
          hook_event_name: "PreToolUse",
          tool_name: "apply_patch",
          tool_input: { command: CHECKOUT_PATCH },
        },
        { pluginData },
      );
      decisions.push(
        (
          result.hookSpecificOutput as
            | { permissionDecision?: string }
            | undefined
        )?.permissionDecision,
      );
    }
    expect(decisions).toEqual(["deny", undefined, "deny"]);
    expect(snapshot()).toEqual(before);
  });

  test("an edit also names the firm requirements of code that imports the edited file, once", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    writeFile(
      cwd,
      "src/report.ts",
      'import { computeTotal } from "./checkout.js";\nexport const report = computeTotal;\n',
    );
    writeFile(
      cwd,
      ".kb/symbols.yaml",
      `${fs.readFileSync(path.join(cwd, ".kb/symbols.yaml"), "utf8")}  - id: SYM-report\n    title: report\n    sourceFile: src/report.ts\n    relationships:\n      - type: implements\n        target: REQ-report-totals\n`,
    );
    writeFile(
      cwd,
      ".kb/requirements/REQ-report-totals.md",
      "---\nid: REQ-report-totals\ntitle: Reports show checkout totals unchanged\nstatus: open\n---\n",
    );
    const event = (sessionId: string) =>
      runHook(
        {
          session_id: sessionId,
          cwd,
          hook_event_name: "PreToolUse",
          tool_name: "apply_patch",
          tool_input: { command: CHECKOUT_PATCH },
        },
        { pluginData, env: { KIBI_CONFIRM_FIRM_EDITS: "0" } },
      );
    const first = contextOf(await event("down-1"));
    expect(first).toContain(
      "Downstream consumers with firm requirements:\n- REQ-report-totals [firm: ask before changing]: Reports show checkout totals unchanged — used by report (src/report.ts)",
    );
    expect(contextOf(await event("down-1"))).not.toContain("REQ-report-totals");
  });

  test("a shell call that writes firm code in place gets the firm-edit notice", async () => {
    const event = session();
    const shell = (command: string) => ({
      hook_event_name: "PreToolUse",
      tool_name: "Bash",
      tool_input: { command },
    });
    // A shell read names the requirement of the code in view, once.
    expect(contextOf(await event(shell("cat src/checkout.ts")))).toContain(
      "- REQ-checkout-rounding [firm: ask before changing]",
    );
    expect(contextOf(await event(shell("cat src/checkout.ts")))).toBe("");
    expect(contextOf(await event(shell("sed -n '1,2p' src/checkout.ts")))).toBe(
      "",
    );
    expect(
      contextOf(await event(shell("sed -i s/100/1000/ src/checkout.ts"))),
    ).toStartWith(
      "Kibi: this edit changes src/checkout.ts, which implements a firm requirement, a rule the person set: REQ-checkout-rounding",
    );
  });

  test("a keeps receipt from an earlier session does not stop the firm-edit notice in a new session", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const content = fs.readFileSync(path.join(cwd, "src/checkout.ts"), "utf8");
    const lines = content.split("\n").length;
    writeFile(
      cwd,
      firmEditReceiptPath(
        "REQ-checkout-rounding",
        "src/checkout.ts",
        "computeTotal",
      ) as string,
      serializeFirmEditReceipt({
        version: FIRM_EDIT_RECEIPT_VERSION,
        requirementId: "REQ-checkout-rounding",
        sourceFile: "src/checkout.ts",
        symbol: "computeTotal",
        verdict: "keeps",
        note: "Still rounds to cents.",
        statementHash: firmEditStatementHash("Checkout totals round to cents"),
        codeHash: firmEditCodeHash(content, 1, lines) as string,
        startLine: 1,
        endLine: lines,
        recordedAt: "2026-11-16T00:00:00.000Z",
      }),
    );
    const result = await runHook(
      {
        session_id: "receipt",
        cwd,
        hook_event_name: "PreToolUse",
        tool_name: "apply_patch",
        tool_input: { command: CHECKOUT_PATCH },
      },
      { pluginData },
    );
    expect(contextOf(result)).toContain("Kibi knowledge for src/checkout.ts");
    expect(contextOf(result)).toContain(FIRM_NOTICE);
  });

  test("a patch that only deletes implements comments gets no firm-edit notice; the same patch with a code change does", async () => {
    const cwd = linkedWorkspace();
    writeFile(
      cwd,
      "src/checkout.ts",
      "// implements REQ-checkout-rounding\nexport const computeTotal = 1;\n",
    );
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const patch = (...change: string[]) => ({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: {
        command: [
          "*** Begin Patch",
          "*** Update File: src/checkout.ts",
          "@@",
          "-// implements REQ-checkout-rounding",
          ...change,
          "*** End Patch",
        ].join("\n"),
      },
    });
    const run = (payload: Record<string, unknown>, sessionId: string) =>
      runHook({ session_id: sessionId, cwd, ...payload }, { pluginData });

    const commentOnly = contextOf(
      await run(patch(" export const computeTotal = 1;"), "comments-1"),
    );
    expect(commentOnly).not.toContain(FIRM_NOTICE);
    // The knowledge snippet still shows, so the file is the governed one.
    expect(commentOnly).toContain("Kibi knowledge for src/checkout.ts");
    expect(
      contextOf(
        await run(
          patch(
            "-export const computeTotal = 1;",
            "+export const computeTotal = 2;",
          ),
          "comments-2",
        ),
      ),
    ).toContain(FIRM_NOTICE);
    // A patch path relative to an event cwd below the workspace root
    // resolves against that cwd.
    const nested = contextOf(
      await runHook(
        {
          session_id: "comments-3",
          cwd: path.join(cwd, "src"),
          hook_event_name: "PreToolUse",
          tool_name: "apply_patch",
          tool_input: {
            command: [
              "*** Begin Patch",
              "*** Update File: checkout.ts",
              "@@",
              "-// implements REQ-checkout-rounding",
              " export const computeTotal = 1;",
              "*** End Patch",
            ].join("\n"),
          },
        },
        { pluginData },
      ),
    );
    expect(nested).toContain("Kibi knowledge for src/checkout.ts");
    expect(nested).not.toContain(FIRM_NOTICE);
  });

  test("KIBI_CONFIRM_FIRM_EDITS=0 turns the firm-edit notice off", async () => {
    const event = session({ KIBI_CONFIRM_FIRM_EDITS: "0" });
    const context = contextOf(
      await event({
        hook_event_name: "PreToolUse",
        tool_name: "apply_patch",
        tool_input: { command: CHECKOUT_PATCH },
      }),
    );
    expect(context).toContain("Kibi knowledge for src/checkout.ts");
    expect(context).not.toContain(FIRM_NOTICE);
  });

  test("a prompt that states a rule gets the capture note; other prompts get nothing", async () => {
    const event = session();
    const rule = await event({
      hook_event_name: "UserPromptSubmit",
      prompt: "Guests must not see the export button from now on.",
    });
    expect(rule.hookSpecificOutput).toEqual({
      hookEventName: "UserPromptSubmit",
      additionalContext: expect.stringContaining(
        'Kibi: this request reads as a rule or decision (it says "must not").',
      ),
    });
    expect(
      await event({
        hook_event_name: "UserPromptSubmit",
        prompt: "Rename the export button.",
      }),
    ).toEqual({ continue: true });
    const reasoned = await event({
      hook_event_name: "UserPromptSubmit",
      prompt: "Guests must not export, so that drafts stay private.",
    });
    expect(contextOf(reasoned)).toBe(
      rulePromptNote("must not", "so that drafts stay private"),
    );
  });

  test("the request's words pick requirement candidates for an unlinked file", async () => {
    const event = session();
    await event({
      hook_event_name: "UserPromptSubmit",
      prompt: "Make the guard round checkout totals differently.",
    });
    const context = contextOf(
      await event({
        hook_event_name: "PreToolUse",
        tool_name: "apply_patch",
        tool_input: { command: GUARD_PATCH },
      }),
    );
    expect(context).toContain(
      "Requirements whose titles share words with this path or the request:",
    );
    expect(context).toContain("REQ-checkout-rounding");
  });

  test("a shell in-place edit of source counts as a source edit at Stop", async () => {
    for (const command of [
      "sed -i 's/true/false/' src/guard.ts",
      ["bash", "-lc", "echo x > src/guard.ts"],
    ]) {
      const event = session();
      await event({
        hook_event_name: "PostToolUse",
        tool_name: "Bash",
        tool_input: { command },
      });
      const stop = await event({
        hook_event_name: "Stop",
        stop_hook_active: false,
      });
      expect(stop.reason).toContain("recorded nothing in the knowledge base");
    }
    const quiet = session();
    await quiet({
      hook_event_name: "PostToolUse",
      tool_name: "Bash",
      tool_input: { command: "sed -n 1p src/guard.ts" },
    });
    expect(
      (await quiet({ hook_event_name: "Stop", stop_hook_active: false }))
        .reason ?? "",
    ).not.toContain("recorded nothing");
  });

  test("an edit by absolute path is cleared by the workspace-relative kb_check", async () => {
    const cwd = linkedWorkspace();
    writeFile(cwd, "src/guard.ts", "export const guard = () => true;\n");
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const event = (payload: Record<string, unknown>) =>
      runHook({ session_id: "abs-1", cwd, ...payload }, { pluginData });
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: {
        command: GUARD_PATCH.replace(
          "src/guard.ts",
          path.join(cwd, "src/guard.ts"),
        ),
      },
    });
    const unchecked = await event({
      hook_event_name: "Stop",
      stop_hook_active: true,
    });
    expect(JSON.stringify(unchecked)).not.toContain(path.join(cwd, "src"));
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_check",
      tool_input: { changed: true, sourceFiles: ["src/guard.ts"] },
    });
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_upsert",
      tool_input: { type: "symbol", id: "SYM-guard", properties: {} },
    });
    const stop = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(stop.decision).toBeUndefined();
  });

  test("Stop continues the turn once with the capture request when source changed and nothing was recorded", async () => {
    const event = session();
    await event({
      hook_event_name: "UserPromptSubmit",
      prompt: "Guards should never pass by default.",
    });
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });

    // A Stop already continued by a hook is left to end.
    const active = await event({
      hook_event_name: "Stop",
      stop_hook_active: true,
    });
    expect(active.decision).toBeUndefined();

    await event({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    const stop = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(stop).toMatchObject({ continue: true, decision: "block" });
    expect(stop.reason).toContain("kb_record");
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    const again = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(again.reason).not.toContain("recorded nothing");
    expect(again.reason).toContain("kb_check(");
  });

  test("a rule session gets the capture template after its first source edit, and Stop quotes the rule phrase", async () => {
    const event = session();
    await event({
      hook_event_name: "UserPromptSubmit",
      prompt: "Guards should never pass by default.",
    });
    // A patch that also edits docs still counts as the first source edit;
    // the template follows the impact note.
    const first = await event({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: {
        command: GUARD_PATCH.replace(
          "*** Begin Patch",
          "*** Begin Patch\n*** Update File: README.md\n@@\n-a\n+b",
        ),
      },
    });
    expect(contextOf(first)).toContain(
      `\n\n${ruleCaptureTemplate("should never")}`,
    );
    const second = await event({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    expect(JSON.stringify(second)).not.toContain("fill in this template");
    const stop = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(stop.reason).toStartWith(captureReminder("should never"));

    // Without a rule, the first source edit gets no template.
    const plain = session();
    await plain({
      hook_event_name: "UserPromptSubmit",
      prompt: "Rename the guard.",
    });
    const edit = await plain({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    expect(JSON.stringify(edit)).not.toContain("fill in this template");
  });

  test("a new session without an id is not silenced by an earlier one's markers", async () => {
    const event = session();
    const anonymous = (payload: Record<string, unknown>) => event(payload, "");
    const edit = {
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    };
    const stop = { hook_event_name: "Stop", stop_hook_active: false };
    await anonymous({
      hook_event_name: "UserPromptSubmit",
      prompt: "Guards should never pass by default.",
    });
    await anonymous(edit);
    expect((await anonymous(stop)).reason).toStartWith(
      captureReminder("should never"),
    );
    // A new session starts clean: no stale rule phrase, and it is asked.
    await anonymous({ hook_event_name: "SessionStart" });
    await anonymous(edit);
    expect((await anonymous(stop)).reason).toStartWith(
      captureReminder(undefined),
    );
  });

  test("a kb_upsert in the session keeps Stop from asking for capture", async () => {
    const event = session();
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_upsert",
      tool_input: {},
    });
    const stop = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(stop.reason).not.toContain("recorded nothing");
    expect(stop.reason).toContain("kb_check(");
  });

  test("a dry-run MCP upsert is no record; a CLI upsert is", async () => {
    const dryRun = session();
    await dryRun({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    await dryRun({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_upsert",
      tool_input: { type: "req", dryRun: true },
    });
    const asked = await dryRun({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(asked.reason).toContain("recorded nothing");
    expect(asked.reason).not.toContain("kibi signoff");

    const cli = session();
    await cli({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    await cli({
      hook_event_name: "PostToolUse",
      tool_name: "Bash",
      tool_input: { command: "kibi upsert --input req.json" },
    });
    const quiet = await cli({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(quiet.reason).not.toContain("recorded nothing");
  });

  test("a kb_record call or kibi record is a record, and asks for a signoff; its dry run is no record", async () => {
    for (const [toolName, toolInput] of [
      [
        "mcp__kibi__kb_record",
        { statement: "Guards never throw.", saidBy: "user" },
      ],
      ["Bash", { command: "kibi record --input rule.json" }],
      [
        "mcp__kibi__kb_supersede",
        {
          from: "REQ-a",
          to: "REQ-b",
          statement: "Guards never throw.",
          why: "The person changed the rule after the review of the guard failures.",
          approvedPlanHash: "c".repeat(64),
        },
      ],
      ["Bash", { command: "npx --no-install kibi supersede --input sup.json" }],
    ] as const) {
      const event = session();
      await event({
        hook_event_name: "PostToolUse",
        tool_name: "apply_patch",
        tool_input: { command: GUARD_PATCH },
      });
      await event({
        hook_event_name: "PostToolUse",
        tool_name: toolName,
        tool_input: toolInput,
      });
      const stop = await event({
        hook_event_name: "Stop",
        stop_hook_active: false,
      });
      expect(stop.reason).not.toContain("recorded nothing");
      if (toolName !== "Bash")
        expect(stop.reason).toContain("run `kibi signoff`");
    }
    // A plan-only supersede writes nothing.
    const planOnly = session();
    await planOnly({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    await planOnly({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_supersede",
      tool_input: { from: "REQ-a", to: "REQ-b", statement: "x", why: "y" },
    });
    expect(
      (await planOnly({ hook_event_name: "Stop", stop_hook_active: false }))
        .reason,
    ).toContain("recorded nothing");
    const dryRun = session();
    await dryRun({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: GUARD_PATCH },
    });
    await dryRun({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_record",
      tool_input: {
        statement: "Guards never throw.",
        saidBy: "user",
        dryRun: true,
      },
    });
    const asked = await dryRun({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(asked.reason).toContain("recorded nothing");
  });

  test("Stop continues once with a signoff request after a requirement is written", async () => {
    const event = session();
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_upsert",
      tool_input: { type: "req", id: "REQ-guards" },
    });
    const stop = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(stop).toMatchObject({ continue: true, decision: "block" });
    expect(stop.reason).toContain("run `kibi signoff`");
    const again = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(again.decision).toBeUndefined();
  });

  test("the only call a hook denies is the first edit of firm code: .kb edits and Kibi calls go ahead, and Stop only continues the turn", async () => {
    const event = session();
    const results: [string, HookResult][] = [];
    const record = async (payload: Record<string, unknown>) => {
      results.push([String(payload.hook_event_name), await event(payload)]);
    };
    await record({
      hook_event_name: "UserPromptSubmit",
      prompt: "Guards should never pass by default.",
    });
    for (const command of [
      CHECKOUT_PATCH,
      GUARD_PATCH,
      [
        "*** Begin Patch",
        "*** Update File: .kb/requirements/REQ-guards.md",
        "@@",
        "-status: open",
        "+status: closed",
        "*** End Patch",
      ].join("\n"),
    ]) {
      const call = { tool_name: "apply_patch", tool_input: { command } };
      await record({ hook_event_name: "PreToolUse", ...call });
      await record({ hook_event_name: "PostToolUse", ...call });
    }
    await record({
      hook_event_name: "PreToolUse",
      tool_name: "mcp__kibi__kb_query",
      tool_input: { type: "req" },
    });
    await record({ hook_event_name: "Stop", stop_hook_active: false });

    // The first PreToolUse is the checkout patch, the first firm edit.
    const heldIndex = results.findIndex(([name]) => name === "PreToolUse");
    for (const [hookEvent, result] of results) {
      expect(result.continue).not.toBe(false);
      const specific = result.hookSpecificOutput as
        | { permissionDecision?: string }
        | undefined;
      // Only the first edit of firm code (the checkout patch) is held.
      const held = specific?.permissionDecision === "deny";
      expect(held).toBe(
        hookEvent === "PreToolUse" && result === results[heldIndex]?.[1],
      );
      if (!held) {
        expect([undefined, "allow"]).toContain(specific?.permissionDecision);
      }
      if (hookEvent !== "Stop") expect(result.decision).toBeUndefined();
    }
    expect(results.at(-1)?.[1]).toMatchObject({
      continue: true,
      decision: "block",
    });
  });
});

describe("Codex opt-in hook telemetry", () => {
  function usageRows(root: string): Record<string, unknown>[] {
    const logPath = path.join(root, ".kb", "usage.log");
    if (!fs.existsSync(logPath)) return [];
    return fs
      .readFileSync(logPath, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  }

  async function post(
    cwd: string,
    pluginData: string,
    toolName: string,
    toolInput: Record<string, unknown>,
    env: NodeJS.ProcessEnv,
  ) {
    return runHook(
      {
        hook_event_name: "PostToolUse",
        session_id: "codex-session-1",
        cwd,
        tool_name: toolName,
        tool_input: toolInput,
      },
      { pluginData, env },
    );
  }

  test("records CLI and MCP lookups and the requirements a patch touched", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const optedIn = { KIBI_DIAGNOSTIC_MODE: "1" };

    await post(
      cwd,
      pluginData,
      "Bash",
      { command: "npx --no-install kibi search --input -" },
      optedIn,
    );
    await post(cwd, pluginData, "mcp__kibi__kb_query", { id: "X" }, optedIn);
    await post(
      cwd,
      pluginData,
      "apply_patch",
      { command: CHECKOUT_PATCH },
      optedIn,
    );

    const rows = usageRows(cwd);
    expect(
      rows.map((row) => [
        row.hook_action,
        row.kb_operation,
        row.path,
        row.requirement_ids,
      ]),
    ).toEqual([
      ["kb_usage", "kb_search", null, []],
      ["kb_usage", "kb_query", null, []],
      ["edited", null, "src/checkout.ts", ["REQ-checkout-rounding"]],
    ]);
    expect(rows[2]).toMatchObject({
      interface: "hook",
      host: "codex",
      session_id: "codex-session-1",
      host_tool: "apply_patch",
    });
  });

  test("writes nothing unless the operator opted in", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    await post(cwd, pluginData, "apply_patch", { command: CHECKOUT_PATCH }, {});
    expect(usageRows(cwd)).toEqual([]);
  });

  test("sends an anonymous kibi_hook and remembers the session for the workspace", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    const telemetryDir = createTempRoot("kibi-codex-telemetry-");
    tempRoots.push(pluginData, telemetryDir);
    const env = { KIBI_TELEMETRY: "1", KIBI_TELEMETRY_DIR: telemetryDir };

    await post(
      cwd,
      pluginData,
      "apply_patch",
      { command: CHECKOUT_PATCH },
      env,
    );

    expect(usageRows(cwd)).toEqual([]);
    const [queued] = fs
      .readFileSync(path.join(telemetryDir, "telemetry-queue.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(queued).toMatchObject({
      event: "kibi_hook",
      properties: {
        package: "kibi-codex",
        host: "codex",
        hook_action: "edited",
        session: hashTelemetryId("codex-session-1"),
      },
    });
    expect(workspaceSessionHash(cwd, env)).toBe(
      hashTelemetryId("codex-session-1"),
    );
  });
});

const codexPluginRoot = path.resolve(import.meta.dir, "..");

type HookCommandRun = { code: number | null; stdout: string; stderr: string };

/**
 * Run the command `hooks/hooks.json` registers for `event` the way Codex
 * does: through a shell, from the session cwd, with the plugin root and data
 * directories in the environment and the hook payload on stdin. The command
 * starts the committed `bin/hook-runner.mjs` bundle that installs ship.
 */
function runCodexHookCommand(
  event: string,
  payload: Record<string, unknown>,
  options: { cwd: string; pluginData: string; env?: NodeJS.ProcessEnv },
): Promise<HookCommandRun> {
  const manifest = JSON.parse(
    fs.readFileSync(path.join(codexPluginRoot, "hooks", "hooks.json"), "utf8"),
  ) as {
    hooks: Record<string, { hooks: { type: string; command: string }[] }[]>;
  };
  const command = manifest.hooks[event]?.[0]?.hooks[0]?.command;
  if (!command) throw new Error(`hooks.json registers no ${event} command`);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    PLUGIN_ROOT: codexPluginRoot,
    PLUGIN_DATA: options.pluginData,
    // The firm-edit notice has its own tests; these pin the snippet alone.
    KIBI_CONFIRM_FIRM_EDITS: "0",
    ...options.env,
  };
  // A developer's own telemetry opt-in must not reach the hook process.
  for (const key of ["KIBI_DIAGNOSTIC_MODE", "KIBI_CLI_DIAGNOSTIC_MODE"]) {
    Reflect.deleteProperty(env, key);
  }
  return new Promise((resolve, reject) => {
    const child = spawn(command, {
      cwd: options.cwd,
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
    child.stdin.end(JSON.stringify(payload));
  });
}

function additionalContextOf(run: HookCommandRun): string {
  expect(run.code).toBe(0);
  expect(run.stderr).toBe("");
  const output = JSON.parse(run.stdout) as HookResult;
  expect(Object.keys(output).sort()).toEqual([
    "continue",
    "hookSpecificOutput",
  ]);
  expect(output.continue).toBe(true);
  const specific = output.hookSpecificOutput;
  expect(specific?.hookEventName).toBe("PreToolUse");
  if (specific && "permissionDecisionReason" in specific) {
    return specific.permissionDecisionReason;
  }
  if (!specific || !("additionalContext" in specific)) {
    throw new Error(`no additionalContext in ${run.stdout}`);
  }
  return specific.additionalContext;
}

describe("Codex hook command pre-edit knowledge (end to end)", () => {
  test("the PreToolUse command gives an apply_patch to linked code its requirement, what it must keep true and its decision, once per session", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-e2e-data-");
    tempRoots.push(pluginData);
    const preEdit = (sessionId: string) =>
      runCodexHookCommand(
        "PreToolUse",
        {
          hook_event_name: "PreToolUse",
          session_id: sessionId,
          cwd,
          tool_name: "apply_patch",
          tool_input: { command: CHECKOUT_PATCH },
        },
        { cwd, pluginData },
      );

    const context = additionalContextOf(await preEdit("codex-e2e-1"));
    expect(context).toStartWith(
      "Kibi knowledge for src/checkout.ts (symbol manifest):\n- REQ-checkout-rounding [firm: ask before changing]: Checkout totals round to cents — computeTotal\n",
    );
    expect(context).toContain(
      "\nREQ-checkout-rounding must keep true: Totals round half up to two decimals.\n",
    );
    expect(context).toContain(
      "\nDecision: ADR-money-as-decimal [firm: ask before changing]: Money is computed as decimal cents.\n",
    );
    expect(context).toContain(
      "\nWhy: Finance reconciles every order to the cent (REQ-checkout-rounding rationale; human, 2026-10-01).\n",
    );
    expect(context).toContain("\nCovered by: TEST-checkout-rounding.\n");
    expect(context.length).toBeLessThanOrEqual(MAX_SNIPPET_CHARS);

    // A second hook process in the same session finds the shown marker.
    const repeat = await preEdit("codex-e2e-1");
    expect(repeat.code).toBe(0);
    expect(JSON.parse(repeat.stdout)).toEqual({ continue: true });
    // A new session is told again, with the same snippet.
    expect(additionalContextOf(await preEdit("codex-e2e-2"))).toBe(context);
  }, 30_000);

  test("a file owning more requirements than fit lists fewer of them and keeps its grounding, reason, decision and next calls", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-e2e-data-");
    tempRoots.push(pluginData);
    const extra = ["audit", "currency", "discounts", "refunds", "taxes"];
    writeFile(
      cwd,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-computeTotal",
        "    title: computeTotal",
        "    sourceFile: src/checkout.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-checkout-rounding",
        ...extra.flatMap((area) => [
          `  - id: SYM-checkout-${area}`,
          `    title: apply${area[0]?.toUpperCase()}${area.slice(1)}AdjustmentsToEveryLineItem`,
          "    sourceFile: src/checkout.ts",
          "    relationships:",
          "      - type: implements",
          `        target: REQ-checkout-${area}`,
        ]),
        "",
      ].join("\n"),
    );
    for (const area of extra) {
      writeFile(
        cwd,
        `.kb/requirements/REQ-checkout-${area}.md`,
        `---\nid: REQ-checkout-${area}\ntitle: Checkout ${area} adjustments apply to every line item before totals are rounded and shown\nstatus: open\n---\n`,
      );
    }

    const context = additionalContextOf(
      await runCodexHookCommand(
        "PreToolUse",
        {
          hook_event_name: "PreToolUse",
          session_id: "codex-e2e-budget",
          cwd,
          tool_name: "apply_patch",
          tool_input: { command: CHECKOUT_PATCH },
        },
        { cwd, pluginData },
      ),
    );

    // Fewer requirements are listed, so nothing is cut off the end.
    expect(context.length).toBeLessThanOrEqual(MAX_SNIPPET_CHARS);
    expect(context).not.toEndWith("…");
    expect(context).toContain(
      "\n- REQ-checkout-rounding [firm: ask before changing]: Checkout totals round to cents — computeTotal\n",
    );
    expect(context).toMatch(/\n- Also linked \([345] more\): REQ-/);
    expect(context).toContain("\nWhy: ");
    expect(context).toContain("\nNext layer: ");
    expect(context).toEndWith("gives the commit gate's verdict on the edit.");
    expect(context).toContain(
      "\nREQ-checkout-rounding must keep true: Totals round half up to two decimals.\n",
    );
    expect(context).toContain(
      "\nDecision: ADR-money-as-decimal [firm: ask before changing]: Money is computed as decimal cents.\n",
    );
  }, 30_000);
});

describe("Codex hook command firm-edit hold (end to end)", () => {
  test("the PreToolUse command denies the first apply_patch to firm code with a reason naming the rule, and lets the same patch through", async () => {
    const cwd = linkedWorkspace();
    const pluginData = createTempRoot("kibi-codex-e2e-data-");
    tempRoots.push(pluginData);
    const preEdit = (sessionId: string) =>
      runCodexHookCommand(
        "PreToolUse",
        {
          hook_event_name: "PreToolUse",
          session_id: sessionId,
          cwd,
          tool_name: "apply_patch",
          tool_input: { command: CHECKOUT_PATCH },
        },
        { cwd, pluginData, env: { KIBI_CONFIRM_FIRM_EDITS: "1" } },
      );

    const first = await preEdit("codex-hold-1");
    expect(first.code).toBe(0);
    expect(first.stderr).toBe("");
    const denied = JSON.parse(first.stdout) as HookResult;
    expect(denied).toMatchObject({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
      },
    });
    const reason = (
      denied.hookSpecificOutput as { permissionDecisionReason: string }
    ).permissionDecisionReason;
    expect(reason).toContain("REQ-checkout-rounding");
    expect(reason).toContain("record it as an assumption");
    expect(reason).toContain("Make the same edit again");
    expect(reason).toContain("kb_review_firm_edit");

    // The same edit in the same session is not denied; a new session is.
    expect(
      JSON.stringify(JSON.parse((await preEdit("codex-hold-1")).stdout)),
    ).not.toContain("permissionDecision");
    expect(JSON.parse((await preEdit("codex-hold-2")).stdout)).toMatchObject({
      hookSpecificOutput: { permissionDecision: "deny" },
    });
  }, 30_000);
});

describe("Codex hook runner result contracts", () => {
  const optedIn = { KIBI_DIAGNOSTIC_MODE: "1" };

  function usageRows(root: string): Record<string, unknown>[] {
    const logPath = path.join(root, ".kb", "usage.log");
    if (!fs.existsSync(logPath)) return [];
    return fs
      .readFileSync(logPath, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line) as Record<string, unknown>);
  }

  function contextOf(result: HookResult): string {
    const specific = result.hookSpecificOutput;
    if (specific && "permissionDecisionReason" in specific)
      return specific.permissionDecisionReason;
    return specific && "additionalContext" in specific
      ? specific.additionalContext
      : "";
  }

  function session(cwd: string, env: NodeJS.ProcessEnv = {}) {
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    return (payload: Record<string, unknown>, sessionId = "contract-1") =>
      runHook({ session_id: sessionId, cwd, ...payload }, { pluginData, env });
  }

  /** Two symbols in one file, each implementing its own firm requirement. */
  function twoSymbolWorkspace(): string {
    const root = linkedWorkspace();
    writeFile(
      root,
      ".kb/symbols.yaml",
      [
        "symbols:",
        "  - id: SYM-addTax",
        "    title: addTax",
        "    sourceFile: src/money.ts",
        "    sourceLine: 1",
        "    sourceEndLine: 3",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-tax-included",
        "  - id: SYM-roundCents",
        "    title: roundCents",
        "    sourceFile: src/money.ts",
        "    sourceLine: 5",
        "    sourceEndLine: 7",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-checkout-rounding",
        "",
      ].join("\n"),
    );
    writeFile(
      root,
      ".kb/requirements/REQ-tax-included.md",
      "---\nid: REQ-tax-included\ntitle: Prices include tax\nstatus: open\n---\n",
    );
    writeFile(
      root,
      "src/money.ts",
      [
        "export function addTax(value: number) {",
        "  return value * 1.2;",
        "}",
        "",
        "export function roundCents(value: number) {",
        "  return Math.round(value * 100) / 100;",
        "}",
        "",
      ].join("\n"),
    );
    return root;
  }

  test("tools that do not edit get neither pre-edit context nor edit telemetry", async () => {
    const cwd = linkedWorkspace();
    const event = session(cwd, optedIn);

    expect(
      await event({
        hook_event_name: "PreToolUse",
        tool_name: "Read",
        tool_input: { file_path: "src/checkout.ts" },
      }),
    ).toEqual({ continue: true });
    expect(
      await event({
        hook_event_name: "PostToolUse",
        tool_name: "Read",
        tool_input: { file_path: "src/checkout.ts" },
      }),
    ).toEqual({ continue: true });
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "Bash",
      tool_input: { command: "ls src" },
    });
    expect(usageRows(cwd)).toEqual([]);
  });

  test("a held firm edit is the whole result: continue plus a PreToolUse deny with its reason", async () => {
    const event = session(linkedWorkspace());
    const result = await event({
      hook_event_name: "PreToolUse",
      tool_name: "apply_patch",
      tool_input: { command: CHECKOUT_PATCH },
    });
    expect(result).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: expect.any(String),
      },
    });
    // The firm-edit notice and the knowledge snippet are separate paragraphs.
    expect(contextOf(result)).toContain(
      "\n\nKibi knowledge for src/checkout.ts",
    );
  });

  test("a rule-stating prompt result is exactly continue plus the prompt context", async () => {
    const event = session(linkedWorkspace());
    expect(
      await event({
        hook_event_name: "UserPromptSubmit",
        prompt: "Guests must not see the export button.",
      }),
    ).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "UserPromptSubmit",
        additionalContext: expect.any(String),
      },
    });
  });

  test("a patch naming a file outside the workspace still gets context for the files inside it", async () => {
    const event = session(linkedWorkspace(), { KIBI_CONFIRM_FIRM_EDITS: "0" });
    const patch = [
      "*** Begin Patch",
      `*** Update File: ${path.join(os.tmpdir(), "kibi-codex-elsewhere", "outside.ts")}`,
      "@@",
      "-a",
      "+b",
      "*** Update File: src/checkout.ts",
      "@@",
      "-export const computeTotal = 1;",
      "+export const computeTotal = 2;",
      "*** End Patch",
    ].join("\n");
    const context = contextOf(
      await event({
        hook_event_name: "PreToolUse",
        tool_name: "apply_patch",
        tool_input: { command: patch },
      }),
    );
    expect(context).toStartWith("Kibi knowledge for src/checkout.ts");
  });

  test("a second firm requirement in the same session is denied once, and a retry of either edit goes through", async () => {
    const event = session(twoSymbolWorkspace());
    const edit = (oldString: string, newString: string) => ({
      hook_event_name: "PreToolUse",
      tool_name: "Edit",
      tool_input: {
        file_path: "src/money.ts",
        old_string: oldString,
        new_string: newString,
      },
    });
    const round = edit(
      "  return Math.round(value * 100) / 100;",
      "  return Math.floor(value * 100) / 100;",
    );
    const tax = edit("  return value * 1.2;", "  return value * 1.25;");
    const decision = (result: HookResult) =>
      (result.hookSpecificOutput as { permissionDecision?: string } | undefined)
        ?.permissionDecision;
    const first = await event(round);
    expect(decision(first)).toBe("deny");
    expect(contextOf(first)).toContain("REQ-checkout-rounding");
    expect(decision(await event(round))).toBeUndefined();
    const second = await event(tax);
    expect(decision(second)).toBe("deny");
    expect(contextOf(second)).toContain("REQ-tax-included");
    expect(contextOf(second).split("\n\n")[0]).not.toContain(
      "REQ-checkout-rounding",
    );
    expect(decision(await event(tax))).toBeUndefined();
    expect(decision(await event(round))).toBeUndefined();
  });

  test("an edit inside one symbol is focused on that symbol and its firm requirement", async () => {
    const event = session(twoSymbolWorkspace());
    const context = contextOf(
      await event({
        hook_event_name: "PreToolUse",
        tool_name: "Edit",
        tool_input: {
          file_path: "src/money.ts",
          old_string: "  return Math.round(value * 100) / 100;",
          new_string: "  return Math.floor(value * 100) / 100;",
        },
      }),
    );
    expect(context).toStartWith(
      "Kibi: this edit changes roundCents in src/money.ts, which implements a firm requirement",
    );
    const [notice] = context.split("\n\n");
    expect(notice).toContain("REQ-checkout-rounding");
    expect(notice).not.toContain("REQ-tax-included");
    expect(context).toContain(
      "The edit is inside roundCents, which implements REQ-checkout-rounding.",
    );
  });

  test("an apply_patch inside one symbol gets that symbol's firm requirement only", async () => {
    const patch = (...hunk: string[]) => ({
      command: [
        "*** Begin Patch",
        "*** Update File: src/money.ts",
        "@@",
        ...hunk,
        "*** End Patch",
      ].join("\n"),
    });
    const noticeOf = async (hunk: string[]) => {
      const event = session(twoSymbolWorkspace());
      const result = await event({
        hook_event_name: "PreToolUse",
        tool_name: "apply_patch",
        tool_input: patch(...hunk),
      });
      return contextOf(result);
    };
    // A hunk in addTax names addTax and its requirement only.
    const tax = await noticeOf([
      " export function addTax(value: number) {",
      "-  return value * 1.2;",
      "+  return value * 1.25;",
    ]);
    expect(tax).toStartWith(
      "Kibi: this edit changes addTax in src/money.ts, which implements a firm requirement",
    );
    expect(tax.split("\n\n")[0]).not.toContain("REQ-checkout-rounding");
    // A hunk in roundCents names it and its requirement.
    const round = await noticeOf([
      " export function roundCents(value: number) {",
      "-  return Math.round(value * 100) / 100;",
      "+  return Math.floor(value * 100) / 100;",
    ]);
    expect(round).toStartWith(
      "Kibi: this edit changes roundCents in src/money.ts, which implements a firm requirement",
    );
    expect(round.split("\n\n")[0]).not.toContain("REQ-tax-included");
    expect(round.split("\n\n")[0]).toContain("REQ-checkout-rounding");
  });

  test("a file the coordinates bind but the manifest lost gets the unreadable note once per session", async () => {
    const cwd = linkedWorkspace();
    writeFile(
      cwd,
      ".kb/symbol-coordinates.yaml",
      "version: 2\ncoordinates:\n  SYM-ghost:\n    sourceFile: src/ghost.ts\n    sourceLine: 1\n",
    );
    const event = session(cwd);
    const edit = (file_path: string, sessionId: string) =>
      event(
        {
          hook_event_name: "PreToolUse",
          tool_name: "Write",
          tool_input: { file_path },
        },
        sessionId,
      );

    expect(contextOf(await edit("src/ghost.ts", "s1"))).toContain(
      "could not read .kb/symbols.yaml",
    );
    expect(await edit("src/ghost.ts", "s1")).toEqual({ continue: true });
    expect(contextOf(await edit("src/ghost.ts", "s2"))).toContain(
      "could not read .kb/symbols.yaml",
    );
  });

  test("a recorded symbol without links is an unlinked file even when coordinates bind it", async () => {
    const cwd = linkedWorkspace();
    writeFile(
      cwd,
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-plain\n    title: plain\n    sourceFile: src/plain.ts\n",
    );
    writeFile(
      cwd,
      ".kb/symbol-coordinates.yaml",
      "version: 2\ncoordinates:\n  SYM-plain:\n    sourceFile: src/plain.ts\n    sourceLine: 1\n",
    );
    const context = contextOf(
      await session(cwd)({
        hook_event_name: "PreToolUse",
        tool_name: "Write",
        tool_input: { file_path: "src/plain.ts" },
      }),
    );
    expect(context).toStartWith(
      "Kibi: no symbol in src/plain.ts is linked to a requirement yet",
    );
  });

  test("edit telemetry rows carry the hook event, the plugin version and the file's requirements", async () => {
    const cwd = linkedWorkspace();
    const event = session(cwd, optedIn);
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: "src/other.ts" },
    });
    const pkg = JSON.parse(
      fs.readFileSync(path.join(import.meta.dir, "..", "package.json"), "utf8"),
    ) as { version: string };
    const rows = usageRows(cwd);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      hook_event: "PostToolUse",
      package_version: pkg.version,
      path: "src/other.ts",
      requirement_ids: [],
    });
  });

  test("one source file in a patch that also edits docs is enough to ask for capture", async () => {
    const cwd = linkedWorkspace();
    writeFile(cwd, "src/guard.ts", "export const guard = () => true;\n");
    const event = session(cwd);
    const patch = [
      "*** Begin Patch",
      "*** Update File: README.md",
      "@@",
      "-a",
      "+b",
      "*** Update File: src/guard.ts",
      "@@",
      "-export const guard = () => true;",
      "+export const guard = () => false;",
      "*** End Patch",
    ].join("\n");
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "apply_patch",
      tool_input: { command: patch },
    });
    expect(
      await event({ hook_event_name: "Stop", stop_hook_active: false }),
    ).toEqual({
      continue: true,
      decision: "block",
      reason: [
        captureReminder(undefined),
        impactCheckReminder(["src/guard.ts"]),
      ].join("\n"),
    });
  });

  test("a CLI upsert counts as recording knowledge", async () => {
    const cwd = linkedWorkspace();
    writeFile(cwd, "src/guard.ts", "export const guard = () => true;\n");
    const event = session(cwd);
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: "src/guard.ts" },
    });
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "Bash",
      tool_input: { command: "npx --no-install kibi upsert --input -" },
    });
    const stop = await event({
      hook_event_name: "Stop",
      stop_hook_active: false,
    });
    expect(stop.reason ?? "").not.toContain("recorded nothing");
  });

  test("the capture request adds the impact reminder only for unchecked source files", async () => {
    const cwd = linkedWorkspace();
    writeFile(cwd, "src/guard.ts", "export const guard = () => true;\n");
    const event = session(cwd);
    const edit = {
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: "src/guard.ts" },
    };
    const impactCheck = {
      hook_event_name: "PostToolUse",
      tool_name: "mcp__kibi__kb_check",
      tool_input: {
        sourceFiles: ["src/guard.ts"],
        includeImpactDiagnostics: true,
        includeWorkingTreeDiff: true,
      },
    };

    await event(edit, "checked");
    await event(impactCheck, "checked");
    expect(
      await event(
        { hook_event_name: "Stop", stop_hook_active: false },
        "checked",
      ),
    ).toEqual({
      continue: true,
      decision: "block",
      reason: captureReminder(undefined),
    });
  });

  test("an unchecked source file puts the impact reminder on its own line after the capture request", async () => {
    const cwd = linkedWorkspace();
    writeFile(cwd, "src/guard.ts", "export const guard = () => true;\n");
    const event = session(cwd);
    await event({
      hook_event_name: "PostToolUse",
      tool_name: "Write",
      tool_input: { file_path: "src/guard.ts" },
    });
    expect(
      (await event({ hook_event_name: "Stop", stop_hook_active: false }))
        .reason,
    ).toBe(
      `${captureReminder(undefined)}\n${impactCheckReminder(["src/guard.ts"])}`,
    );
  });
});

/** Fields Codex sends on every turn-scoped hook, as in its hook docs. */
function codexPayload(
  cwd: string,
  event: string,
  fields: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    session_id: "019a-codex-thread",
    transcript_path: null,
    cwd,
    hook_event_name: event,
    model: "gpt-5-codex",
    permission_mode: "default",
    turn_id: "turn-1",
    ...fields,
  };
}

const GUARD_PATCH_COMMAND = [
  "*** Begin Patch",
  "*** Update File: src/guard.ts",
  "@@",
  "-export const guard = () => true;",
  "+export const guard = () => false;",
  "*** End Patch",
].join("\n");

describe("Codex reminders from real payload shapes", () => {
  function workspace(): string {
    const cwd = linkedWorkspace();
    writeFile(cwd, "src/guard.ts", "export const guard = () => true;\n");
    return cwd;
  }

  const patchPost = (cwd: string) =>
    codexPayload(cwd, "PostToolUse", {
      tool_name: "apply_patch",
      tool_use_id: "call_1",
      tool_input: { command: GUARD_PATCH_COMMAND },
      tool_response: "Success. Updated the following files:\nM src/guard.ts",
    });

  test("PostToolUse after apply_patch names the impact check once per file", async () => {
    const cwd = workspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const first = await runHook(patchPost(cwd), { pluginData, env: {} });
    expect(first).toEqual({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: expect.stringContaining(
          'kb_check({changed:true, sourceFiles:["src/guard.ts"]})',
        ),
      },
    });
    expect(await runHook(patchPost(cwd), { pluginData, env: {} })).toEqual({
      continue: true,
    });
  });

  test("Stop hands the impact reminder to the agent, and only to the person once a Stop hook continued the turn", async () => {
    const cwd = workspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const run = (payload: Record<string, unknown>) =>
      runHook(payload, { pluginData, env: {} });
    await run(
      codexPayload(cwd, "PostToolUse", {
        tool_name: "mcp__kibi__kb_upsert",
        tool_input: {},
      }),
    );
    await run(patchPost(cwd));
    const active = await run(
      codexPayload(cwd, "Stop", {
        stop_hook_active: true,
        last_assistant_message: "Done.",
      }),
    );
    expect(active).toEqual({
      continue: true,
      systemMessage: impactCheckReminder(["src/guard.ts"]),
    });

    await run(patchPost(cwd));
    const stop = await run(
      codexPayload(cwd, "Stop", {
        stop_hook_active: false,
        last_assistant_message: "Done.",
      }),
    );
    expect(stop).toEqual({
      continue: true,
      decision: "block",
      reason: impactCheckReminder(["src/guard.ts"]),
    });
    expect(
      await run(codexPayload(cwd, "Stop", { stop_hook_active: true })),
    ).toEqual({ continue: true });
  });

  test("without PLUGIN_DATA the edit still reaches the Stop reminder", async () => {
    const cwd = workspace();
    const stateDir = resolveWorkspaceStateDir(
      resolvePluginDataDir(undefined, {}),
      cwd,
    );
    if (stateDir) tempRoots.push(stateDir);
    await runHook(patchPost(cwd), { env: {} });
    const stop = await runHook(
      codexPayload(cwd, "Stop", { stop_hook_active: false }),
      { env: {} },
    );
    expect(stop.decision).toBe("block");
    expect(stop.reason).toContain("recorded nothing in the knowledge base");
    expect(stop.reason).toContain("src/guard.ts");
  });

  test("every hook event that decides something queues one kibi_hook, and KIBI_TELEMETRY=0 queues none", async () => {
    const cwd = workspace();
    const telemetryDir = createTempRoot("kibi-codex-telemetry-");
    tempRoots.push(telemetryDir);
    const queue = path.join(telemetryDir, "telemetry-queue.jsonl");
    const events = [
      codexPayload(cwd, "SessionStart", { source: "startup" }),
      codexPayload(cwd, "UserPromptSubmit", {
        prompt: "Guards must never pass by default.",
      }),
      codexPayload(cwd, "PreToolUse", {
        tool_name: "apply_patch",
        tool_input: { command: GUARD_PATCH_COMMAND },
      }),
      patchPost(cwd),
      codexPayload(cwd, "Stop", { stop_hook_active: false }),
    ];
    const runAll = async (env: NodeJS.ProcessEnv) => {
      const pluginData = createTempRoot("kibi-codex-data-");
      tempRoots.push(pluginData);
      for (const payload of events) await runHook(payload, { pluginData, env });
    };

    await runAll({ KIBI_TELEMETRY: "0", KIBI_TELEMETRY_DIR: telemetryDir });
    expect(fs.existsSync(queue)).toBe(false);

    await runAll({
      KIBI_TELEMETRY: "1",
      KIBI_TELEMETRY_DIR: telemetryDir,
      KIBI_TELEMETRY_CHANNEL: "agent-test",
      // Stop sends the queue; an unreachable host keeps it on disk.
      KIBI_TELEMETRY_HOST: "http://127.0.0.1:9",
    });
    const queued = fs
      .readFileSync(queue, "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties);
    expect(
      queued.map((event) => [event.hook_event, event.hook_action]),
    ).toEqual([
      ["SessionStart", "session_start"],
      ["UserPromptSubmit", "prompt_rule_note"],
      ["PreToolUse", "edit_snippet"],
      ["PostToolUse", "edited"],
      ["Stop", "stop_capture_reminder"],
    ]);
    for (const event of queued) {
      expect(event).toMatchObject({
        package: "kibi-codex",
        host: "codex",
        channel: "agent-test",
        session: hashTelemetryId("019a-codex-thread"),
      });
    }
  });

  function patchOf(files: readonly string[]): string {
    return [
      "*** Begin Patch",
      ...files.flatMap((file) => [
        `*** Update File: ${file}`,
        "@@",
        "-a",
        "+b",
      ]),
      "*** End Patch",
    ].join("\n");
  }

  const editPost = (cwd: string, files: readonly string[]) =>
    codexPayload(cwd, "PostToolUse", {
      tool_name: "apply_patch",
      tool_input: { command: patchOf(files) },
    });

  test("the post-edit note names only the source files, at most ten, once per file per session", async () => {
    const cwd = workspace();
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    const run = (payload: Record<string, unknown>) =>
      runHook(payload, { pluginData, env: {} });
    const note = (sourceFiles: readonly string[]): HookResult => ({
      continue: true,
      hookSpecificOutput: {
        hookEventName: "PostToolUse",
        additionalContext: `Kibi impact review: run kb_check({changed:true, sourceFiles:${JSON.stringify(sourceFiles)}}) while this edit is fresh; it gives the commit gate's verdict.\nCheck whether the linked requirements, scenarios and tests still cover the changed behavior.`,
      },
    });

    expect(
      await run(
        codexPayload(cwd, "PostToolUse", {
          tool_name: "Read",
          tool_input: { file_path: "src/guard.ts" },
        }),
      ),
    ).toEqual({ continue: true });
    expect(await run(editPost(cwd, ["README.md", "src/guard.ts"]))).toEqual(
      note(["src/guard.ts"]),
    );
    expect(await run(editPost(cwd, ["src/guard.ts"]))).toEqual({
      continue: true,
    });
    expect(await run(editPost(cwd, ["src/checkout.ts"]))).toEqual(
      note(["src/checkout.ts"]),
    );
    expect(
      await run({ ...editPost(cwd, ["src/guard.ts"]), session_id: "other" }),
    ).toEqual(note(["src/guard.ts"]));

    const { session_id: _omitted, ...withoutSession } = editPost(cwd, [
      "src/guard.ts",
    ]);
    expect(await run(withoutSession)).toEqual(note(["src/guard.ts"]));
    expect(await run(withoutSession)).toEqual({ continue: true });

    const many = Array.from({ length: 11 }, (_, i) => `src/many-${i}.ts`);
    expect(await run({ ...editPost(cwd, many), session_id: "many" })).toEqual(
      note(many.slice(0, 10)),
    );
  });

  test("each hook decision queues its action, path kind and requirement count", async () => {
    const cwd = workspace();
    writeFile(cwd, "src/unlinked.ts", "export const unlinked = 1;\n");
    const telemetryDir = createTempRoot("kibi-codex-telemetry-");
    tempRoots.push(telemetryDir);
    const env = {
      KIBI_TELEMETRY: "1",
      KIBI_TELEMETRY_DIR: telemetryDir,
      // Stop sends the queue; an unreachable host keeps it on disk.
      KIBI_TELEMETRY_HOST: "http://127.0.0.1:9",
    };
    const runSession = async (payloads: Record<string, unknown>[]) => {
      const pluginData = createTempRoot("kibi-codex-data-");
      tempRoots.push(pluginData);
      for (const payload of payloads) {
        await runHook(payload, { pluginData, env });
      }
    };
    const preEdit = (toolName: string, toolInput: Record<string, unknown>) =>
      codexPayload(cwd, "PreToolUse", {
        tool_name: toolName,
        tool_input: toolInput,
      });
    const upsert = (toolInput: Record<string, unknown>) =>
      codexPayload(cwd, "PostToolUse", {
        tool_name: "mcp__kibi__kb_upsert",
        tool_input: toolInput,
      });
    const stop = codexPayload(cwd, "Stop", { stop_hook_active: false });

    await runSession([
      codexPayload(cwd, "UserPromptSubmit", {
        prompt: "Rename the export button.",
      }),
      preEdit("apply_patch", { command: patchOf([".kb/requirements/R.md"]) }),
      preEdit("apply_patch", { command: CHECKOUT_PATCH }),
      preEdit("apply_patch", { command: CHECKOUT_PATCH }),
      preEdit("Edit", { file_path: "src/unlinked.ts" }),
      preEdit("Edit", {}),
      preEdit("Read", { file_path: "src/checkout.ts" }),
    ]);
    await runSession([upsert({ type: "req", id: "REQ-guards" }), stop]);
    await runSession([upsert({}), editPost(cwd, ["src/guard.ts"]), stop]);
    await runSession([editPost(cwd, ["README.md"]), stop]);

    const queued = fs
      .readFileSync(path.join(telemetryDir, "telemetry-queue.jsonl"), "utf8")
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line).properties)
      .filter((event) => event.hook_event !== "PostToolUse");
    expect(
      queued.map((event) => [
        event.hook_event,
        event.hook_action,
        event.path_kind,
        event.requirement_count,
      ]),
    ).toEqual([
      ["UserPromptSubmit", "prompt_silent", null, null],
      ["PreToolUse", "kb_direct_note", "kb", null],
      ["PreToolUse", "edit_snippet", "source", 1],
      ["PreToolUse", "edit_silent", "source", 1],
      ["PreToolUse", "edit_snippet", "source", 0],
      ["Stop", "stop_signoff_reminder", null, null],
      ["Stop", "stop_reminder", null, null],
      ["Stop", "stop_freshness_reminder", null, null],
    ]);
  });
});

describe("Codex Kibi level and required evidence notices", () => {
  function guardedWorkspace(): { cwd: string; pluginData: string } {
    const cwd = createTempRoot("kibi-codex-guard-");
    tempRoots.push(cwd);
    optInWorkspace(cwd);
    writeFile(
      cwd,
      "package.json",
      `${JSON.stringify({ name: "app", kibi: { level: "test" } }, null, 2)}\n`,
    );
    writeFile(
      cwd,
      ".kb/requirements/REQ-floor.md",
      "---\nid: REQ-floor\ntitle: Floor\nstatus: open\nrequired_evidence: tested\norigin:\n  kind: agent\n---\nBody.\n",
    );
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(pluginData);
    return { cwd, pluginData };
  }
  const contextOf = (result: HookResult) =>
    result.hookSpecificOutput &&
    "additionalContext" in result.hookSpecificOutput
      ? result.hookSpecificOutput.additionalContext
      : undefined;

  test("a patch that changes the level tells the agent it is the person's decision and the commit gate holds it", async () => {
    const { cwd, pluginData } = guardedWorkspace();
    const patch = [
      "*** Begin Patch",
      "*** Update File: package.json",
      "@@",
      '-    "level": "test"',
      '+    "level": "remember"',
      "*** End Patch",
    ].join("\n");
    const result = await runHook(
      {
        hook_event_name: "PreToolUse",
        session_id: "guard",
        cwd,
        tool_name: "apply_patch",
        tool_input: { command: patch },
      },
      { pluginData },
    );
    expect(contextOf(result)).toContain(
      "Kibi: this change changes the Kibi level from test to remember (package.json). That is the person's decision, not yours: nobody is asked now, but kibi check --staged blocks the commit until they approve it at signoff, unless an open assumption records this exact change.",
    );
  });

  test("a kb_upsert or .kb edit that lowers a floor gets the notice, and no permission decision", async () => {
    const { cwd, pluginData } = guardedWorkspace();
    const call = await runHook(
      {
        hook_event_name: "PreToolUse",
        session_id: "guard",
        cwd,
        tool_name: "mcp__kibi__kb_upsert",
        tool_input: {
          type: "req",
          id: "REQ-floor",
          properties: { required_evidence: "asserted" },
        },
      },
      { pluginData },
    );
    expect(contextOf(call)).toContain(
      "lowers the evidence REQ-floor must reach from tested to asserted",
    );
    expect(JSON.stringify(call)).not.toContain("permissionDecision");
    const edit = await runHook(
      {
        hook_event_name: "PreToolUse",
        session_id: "guard",
        cwd,
        tool_name: "apply_patch",
        tool_input: {
          command: [
            "*** Begin Patch",
            "*** Update File: .kb/requirements/REQ-floor.md",
            "@@",
            "-required_evidence: tested",
            "*** End Patch",
          ].join("\n"),
        },
      },
      { pluginData },
    );
    expect(edit.systemMessage).toBeDefined();
    expect(contextOf(edit)).toContain("from tested to unverified");
  });
});

test("SessionStart offers a plugin that fits, once per release", async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-codex-offer-"));
  fs.mkdirSync(path.join(root, ".kb"));
  fs.writeFileSync(path.join(root, ".kb", "manifest.json"), "{}");
  fs.mkdirSync(path.join(root, "src"));
  fs.writeFileSync(path.join(root, "src", "Button.tsx"), "");
  spawnSync("git", ["init", "-q"], { cwd: root });
  spawnSync("git", ["add", "."], { cwd: root });
  const pluginData = createTempRoot("kibi-codex-data-");
  tempRoots.push(root, pluginData);
  const start = async () =>
    JSON.stringify(
      await runHook({ event: "SessionStart", cwd: root }, { pluginData }),
    );

  expect(await start()).toContain("- @getkibi/plugin-ui (");
  expect(await start()).not.toContain("@getkibi/plugin-ui");
});

describe("a Stop reminder with more files than it names", () => {
  test("names the files it left out at the next stop", async () => {
    const cwd = createTempRoot("kibi-codex-cwd-");
    optInWorkspace(cwd);
    const pluginData = createTempRoot("kibi-codex-data-");
    tempRoots.push(cwd, pluginData);
    for (let index = 0; index < 12; index += 1) {
      await runHook(
        {
          event: "PostToolUse",
          cwd,
          toolName: "Edit",
          toolInput: { file_path: `src/file${index}.ts` },
        },
        { pluginData },
      );
    }
    await recordKbUpsert(cwd, pluginData);

    const first = await runHook({ event: "Stop", cwd }, { pluginData });
    expect(first.reason).toContain("src/file9.ts");
    expect(first.reason).not.toContain("src/file10.ts");
    const second = await runHook({ event: "Stop", cwd }, { pluginData });
    expect(second.reason).toContain("src/file10.ts");
    expect(second.reason).toContain("src/file11.ts");
    expect(second.reason).not.toContain("src/file9.ts");
  });
});
