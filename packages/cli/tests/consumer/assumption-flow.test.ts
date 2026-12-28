import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  openAssumptions,
  pullRequestRefusal,
} from "@getkibi/agent-core/assumptions";
import { claimStopDecisionNote } from "@getkibi/agent-core/decision-guard";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import { boot, fakeAgent } from "../../../dsh/tests/dsh-host.js";
import { gateway } from "../../../openclaw/tests/fixtures.js";
import { createDecisionHooks } from "../../../opencode/src/decision-hooks.js";
import { createPiHarness } from "../../../pi/tests/harness.js";
import { assumptionGuardRefusal } from "../../src/commands/assumption-guard.js";
import { reportOpenAssumptionsToCi } from "../../src/public/operations/code-contradictions.js";
import {
  type ConsumerWorkspace,
  type Json,
  KIBI_CLI,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * An agent meets a firm requirement newer than the code it describes. It goes
 * ahead on the side it recommends and records that as an assumption: the
 * commit passes, and the pull request and the default branch wait for the
 * person.
 */

const STATEMENT = "A document file must be served inline to the browser.";
const QUESTION = "Should documents stay attachments despite the inline rule?";
const RECOMMENDATION = "Keep attachments: inline documents allow XSS.";
const SERVE = (disposition: string, type = "file") =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; ${type}name=\${name}\`;\n}\n`;

let workspace: ConsumerWorkspace;
let id: string;
let main: string;

function commitAll(message: string): void {
  workspace.git("add", "-A");
  workspace.git(
    "-c",
    "core.hooksPath=/dev/null",
    "commit",
    "-q",
    "-m",
    message,
  );
}

const review = (extra: Json): Json =>
  workspace.json(["review-firm-edit"], {
    reviews: [
      {
        requirementId: id,
        sourceFile: "src/serve.ts",
        symbol: "serveDocument",
        statementVersion: firmEditStatementVersion(STATEMENT),
        ...extra,
      },
    ],
  }) as Json;

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-assumption-flow-");
  workspace.write("src/serve.ts", SERVE("inline"));
  commitAll("feat(files): serve documents inline");
  workspace.write("src/serve.ts", SERVE("attachment"));
  commitAll("fix(files): serve documents as attachments to stop XSS");
  workspace.sync();
  const recorded = workspace.json(["record"], {
    statement: STATEMENT,
    why: "Reason not stated",
    saidBy: "user",
    quote: STATEMENT,
    code: [{ file: "src/serve.ts", symbol: "serveDocument" }],
  }) as { data: { id: string } };
  id = recorded.data.id;
  commitAll("docs(kb): record the inline rule");
  workspace.sync();
  main = workspace.git("rev-parse", "--abbrev-ref", "HEAD").trim();
  workspace.git("checkout", "-q", "-b", "feature/names");
  workspace.write("src/serve.ts", SERVE("attachment", "download-"));
}, 300_000);

afterAll(() => workspace?.cleanup());

const prCommand = { command: "gh pr create --fill" };

/** The assumption the flow records; a test run alone records it first. */
function assume(): Json | undefined {
  if (openAssumptions(workspace.root).length > 0) return undefined;
  return review({
    verdict: "assumption",
    side: "keep_code",
    conflictQuestion: QUESTION,
    note: RECOMMENDATION,
  });
}

/** The assumption, with the branch's work committed. */
function assumeAndCommit(): void {
  assume();
  if (workspace.git("status", "--porcelain").trim() === "") return;
  commitAll("fix(files): name downloads");
  workspace.sync();
}

describe("an assumption on a contested firm requirement", () => {
  test("nothing is refused while there is none", () => {
    expect(openAssumptions(workspace.root)).toEqual([]);
    expect(
      pullRequestRefusal(workspace.root, "Bash", prCommand),
    ).toBeUndefined();
  });

  test("keeps is refused and points to the assumption", () => {
    const work = workspace.read("src/serve.ts");
    // This edit changes a line that names what the rule speaks about.
    workspace.write("src/serve.ts", SERVE("attachment; document", "download-"));
    const result = review({ verdict: "keeps", note: "Only the header." });
    workspace.write("src/serve.ts", work);
    expect(result.status, JSON.stringify(result)).toBe("error");
    expect(JSON.stringify(result)).toContain('verdict \\"assumption\\"');
    expect(openAssumptions(workspace.root)).toEqual([]);
  }, 300_000);

  test("it is recorded with its question and recommendation", () => {
    const result = assume() as Json;
    expect(result.status, JSON.stringify(result)).toBe("success");
    const [open] = openAssumptions(workspace.root);
    expect(open).toMatchObject({
      kind: "code_contradiction",
      requirementId: id,
      symbol: "serveDocument",
      side: "keep_code",
      question: QUESTION,
      recommendation: RECOMMENDATION,
    });
    expect(open?.behaviourCommit).toBeDefined();
  }, 300_000);

  test("the commit gate warns and lets the change commit", () => {
    assume();
    workspace.git("add", "-A");
    const gate = workspace.kibi(["check", "--staged"]);
    expect(gate.stdout + gate.stderr).toContain(QUESTION);
    expect(gate.stdout + gate.stderr).not.toContain(
      "firm_requirement_contradicted]",
    );
    commitAll("fix(files): name downloads");
    workspace.sync();
  }, 300_000);

  test("the whole-KB check blocks and lists the question", () => {
    assumeAndCommit();
    const checked = workspace.kibi(["check", "--rules", "open-assumption"]);
    expect(checked.status).toBe(1);
    expect(checked.stdout).toContain(QUESTION);
    expect(checked.stdout).toContain("git revert");
  }, 300_000);

  test("CI gets an annotation and a job summary", () => {
    const summary = path.join(workspace.root, "..summary.md");
    const lines: string[] = [];
    reportOpenAssumptionsToCi(
      [{ rule: "open-assumption", description: "100% sure?\nyes" }],
      { GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: summary },
      (line) => lines.push(line),
    );
    expect(lines).toEqual([
      "::error title=Open assumption::100%25 sure?%0Ayes",
    ]);
    expect(readFileSync(summary, "utf8")).toContain("100% sure?");
  });

  test("no pull request is opened or marked ready", () => {
    assumeAndCommit();
    for (const [tool, input] of [
      ["Bash", prCommand],
      ["Bash", { command: "gh pr ready 4" }],
      ["mcp__github__create_pull_request", { title: "t" }],
      ["mcp__github__update_pull_request", { draft: false }],
    ] as const)
      expect(pullRequestRefusal(workspace.root, tool, input)).toContain(
        QUESTION,
      );
    expect(
      pullRequestRefusal(workspace.root, "Bash", { command: "gh pr view 4" }),
    ).toBeUndefined();
  }, 300_000);

  test("each host's own hook refuses the pull request", async () => {
    assumeAndCommit();
    const root = workspace.root;
    const command = prCommand.command;
    const call = { tool_name: "Bash", tool_input: { command }, cwd: root };
    const hosts: ReadonlyArray<readonly [string, Json]> = [
      [
        "claude/lib/hook-runner.mjs",
        { ...call, hook_event_name: "PreToolUse", session_id: "c" },
      ],
      [
        "codex/bin/hook-runner.mjs",
        { ...call, hook_event_name: "PreToolUse", session_id: "x" },
      ],
      [
        "zcode/bin/hook-runner.mjs",
        { ...call, hook_event_name: "PreToolUse", session_id: "z" },
      ],
      [
        "cursor/bin/hook-runner.mjs",
        {
          ...call,
          tool_name: "Shell",
          hook_event_name: "preToolUse",
          workspace_roots: [root],
          conversation_id: "u",
        },
      ],
      [
        "antigravity/bin/hook-runner.mjs",
        {
          hookEventName: "PreToolUse",
          cwd: root,
          workspacePaths: [root],
          conversationId: "a",
          toolCall: {
            id: "t",
            name: "run_command",
            args: { CommandLine: command },
          },
        },
      ],
      [
        "vibe/bin/hooks/kibi-firm-edit.mjs",
        {
          ...call,
          tool_name: "bash",
          hook_event_name: "pre_tool",
          session_id: "v",
        },
      ],
      [
        "cursor/agent-plugin/bin/hook-runner.mjs",
        {
          ...call,
          tool_name: "RunCommand",
          tool_input: { cmd: command },
          tool_profile: { name: "shell", input: { command } },
          hook_event_name: "PreToolUse",
          session_id: "p",
        },
      ],
    ];
    for (const [runner, payload] of hosts) {
      const out = execFileSync(
        "node",
        [path.resolve(import.meta.dir, "../../..", runner)],
        { cwd: root, input: JSON.stringify(payload), encoding: "utf8" },
      );
      expect([runner, out.includes("no pull request is opened")]).toEqual([
        runner,
        true,
      ]);
    }
    // The plugin hosts, each through the entry point its host loads.
    const state = path.join(root, ".kb/recovery/state");
    const pi = createPiHarness({ cwd: root, stateRoot: state });
    expect((await pi.toolCall("bash", { command }))?.reason).toContain(
      "no pull request is opened",
    );
    const openclaw = gateway();
    expect(
      openclaw.before({
        toolName: "exec",
        params: { command, workdir: root },
      })?.blockReason,
    ).toContain("no pull request is opened");
    const dsh = await boot();
    const { agent } = fakeAgent(root);
    await dsh.created(agent);
    const decision = await dsh.events.waterfall(
      "tools/pre-execute",
      { agent, name: "bash", arguments: { command }, callId: "pr" },
      async () => ({ kind: "allow" }),
    );
    expect(JSON.stringify(decision)).toContain("no pull request is opened");
    const opencode = createDecisionHooks({ workspaceRoot: root });
    expect(() =>
      opencode.beforeTool("bash", "o", { command: prCommand.command }),
    ).toThrow("no pull request is opened");
  }, 300_000);

  test("the stop asks for no signoff and says to end with the question", () => {
    assumeAndCommit();
    const session = {
      stateDir: path.join(workspace.root, ".kb/recovery/state"),
      sessionId: "s",
    };
    expect(claimStopDecisionNote(session, workspace.root)).toContain(QUESTION);
    expect(claimStopDecisionNote(session, workspace.root)).toBeUndefined();
  }, 300_000);

  test("signoff lists it first, with a way to answer", () => {
    assumeAndCommit();
    const view = workspace.kibi(["signoff"]);
    expect(view.status, view.stderr).toBe(0);
    expect(view.stdout).toContain("Assumptions waiting for you (1)");
    expect(view.stdout).toContain(`Recommendation: ${RECOMMENDATION}`);
    expect(view.stdout).toContain("Reverse: git revert");
  }, 300_000);

  test("only the default branch refuses a merge commit or a push", () => {
    assumeAndCommit();
    expect(
      assumptionGuardRefusal(workspace.root, "pre-merge-commit"),
    ).toBeUndefined();
    const head = workspace.git("rev-parse", "HEAD").trim();
    const push = (ref: string) =>
      assumptionGuardRefusal(workspace.root, "pre-push", {
        args: ["origin"],
        input: `refs/heads/x ${head} ${ref} ${"0".repeat(40)}\n`,
        env: {},
      });
    expect(push("refs/heads/feature/names")).toBeUndefined();
    expect(push(`refs/heads/${main}`)).toContain(QUESTION);
    workspace.git("checkout", "-q", main);
    // Pushing the branch's commit from the default branch is refused too.
    expect(push(`refs/heads/${main}`)).toContain(QUESTION);
    // The installed pre-push Git hook itself fires even when main has no .kb/assumptions.
    expect(existsSync(path.join(workspace.root, ".kb/assumptions"))).toBe(
      false,
    );
    const bareRemote = mkdtempSync(path.join(os.tmpdir(), "kibi-remote-"));
    try {
      execFileSync("git", ["init", "-q", "--bare", bareRemote], {
        encoding: "utf8",
      });
      workspace.git("remote", "add", "origin", bareRemote);
      const hookEnv = {
        ...process.env,
        PATH: `${path.dirname(KIBI_CLI)}:${process.env.PATH ?? ""}`,
      };
      const pushedDefault = spawnSync(
        "git",
        ["push", "origin", `feature/names:${main}`],
        { cwd: workspace.root, env: hookEnv, encoding: "utf8" },
      );
      expect(pushedDefault.status).not.toBe(0);
      expect(pushedDefault.stderr).toContain(QUESTION);
      const pushedTopic = spawnSync(
        "git",
        ["push", "origin", "feature/names:feature/names"],
        { cwd: workspace.root, env: hookEnv, encoding: "utf8" },
      );
      expect(pushedTopic.status, pushedTopic.stderr).toBe(0);
    } finally {
      try {
        workspace.git("remote", "remove", "origin");
      } catch {
        // Ignore if remote was not added.
      }
      rmSync(bareRemote, { recursive: true, force: true });
    }
    workspace.git(
      "-c",
      "core.hooksPath=/dev/null",
      "merge",
      "-q",
      "--no-ff",
      "--no-commit",
      "feature/names",
    );
    expect(
      assumptionGuardRefusal(workspace.root, "pre-merge-commit"),
    ).toContain(QUESTION);
    commitAll("merge for the test");
  }, 300_000);

  test("the person's words close it", () => {
    assumeAndCommit();
    const answered = review({
      verdict: "holds",
      conflictQuestion: QUESTION,
      requestQuote: "Yes, keep attachments for now, the rule still holds.",
      note: "The person confirmed.",
    });
    expect(answered.status, JSON.stringify(answered)).toBe("success");
    expect(openAssumptions(workspace.root)).toEqual([]);
    expect(
      pullRequestRefusal(workspace.root, "Bash", prCommand),
    ).toBeUndefined();
  }, 300_000);
});
