import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { codeContradictionPath } from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * An agent finds that code older than a firm requirement contradicts it,
 * records that with its question, and carries on. The question must still
 * reach the person: at the end of the turn and in the signoff view.
 */

const STATEMENT = "Webhooks never follow redirects.";
const QUESTION = "Should deliveries follow redirects after all?";
const DELIVER = (mode: string) =>
  `export function deliver(url: string) {\n  return fetch(url, { redirect: "${mode}" });\n}\n`;
const HOOK_RUNNER = path.resolve(
  import.meta.dir,
  "../../../claude/lib/hook-runner.mjs",
);

let workspace: ConsumerWorkspace;
let id: string;
let behaviour: string;
let data: string;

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

/** One Claude Code hook event, through the runner the plugin ships. */
function hook(event: Json): string {
  const result = spawnSync("node", [HOOK_RUNNER], {
    cwd: workspace.root,
    env: { ...process.env, CLAUDE_PLUGIN_DATA: data },
    input: JSON.stringify({
      cwd: workspace.root,
      session_id: "contradiction",
      ...event,
    }),
    encoding: "utf8",
  });
  expect(result.status, result.stderr).toBe(0);
  return result.stdout;
}

beforeAll(() => {
  data = mkdtempSync(path.join(os.tmpdir(), "kibi-contradiction-data-"));
  workspace = createConsumerWorkspace("kibi-contradiction-question-");
  workspace.write("src/webhooks.ts", DELIVER("follow"));
  commitAll("add webhook delivery");
  workspace.write("src/webhooks.ts", DELIVER("manual"));
  commitAll("stop following webhook redirects");
  behaviour = workspace.git("rev-parse", "--short", "HEAD").trim();
  workspace.sync();
  const recorded = workspace.json(["record"], {
    statement: STATEMENT,
    why: "A redirect could send a signed payload elsewhere.",
    saidBy: "user",
    quote: STATEMENT,
    code: [{ file: "src/webhooks.ts", symbol: "deliver" }],
  }) as { data: { id: string } };
  id = recorded.data.id;
  commitAll("record the redirect rule");
  workspace.sync();
}, 300_000);

afterAll(() => {
  workspace?.cleanup();
  if (data) rmSync(data, { recursive: true, force: true });
});

describe("a contradicted firm requirement", () => {
  test("keeps the question, and names the old commit after the edit", () => {
    const reviewed = workspace.json(["review-firm-edit"], {
      reviews: [
        {
          requirementId: id,
          sourceFile: "src/webhooks.ts",
          symbol: "deliver",
          verdict: "contradicted",
          note: "The code sends redirect manual.",
          conflictQuestion: QUESTION,
          statementVersion: firmEditStatementVersion(STATEMENT),
        },
      ],
    }) as Json;
    expect(reviewed.status, JSON.stringify(reviewed)).toBe("success");
    expect(JSON.stringify(reviewed)).not.toContain("conflictQuestion ignored");
    hook({
      hook_event_name: "PostToolUse",
      tool_name: "Edit",
      tool_use_id: "t1",
      tool_input: {
        file_path: path.join(workspace.root, "src/webhooks.ts"),
        old_string: "manual",
        new_string: "follow",
      },
      tool_response: {},
    });
    workspace.write("src/webhooks.ts", DELIVER("follow"));
    commitAll("follow webhook redirects");
    workspace.sync();
    const check = workspace.kibi(["check"]);
    expect(check.status).not.toBe(0);
    expect(check.stdout).toContain(QUESTION);
    expect(check.stdout).toContain(
      `contradicted behaviour from ${behaviour} "stop following webhook redirects"`,
    );
  }, 300_000);

  test("signoff lists it instead of showing nothing to decide", () => {
    const view = workspace.kibi(["signoff"]);
    expect(view.status, view.stderr).toBe(0);
    expect(view.stdout).toContain("Contradictions waiting for you (1)");
    expect(view.stdout).toContain(QUESTION);
    expect(view.stdout).toContain(behaviour);
  }, 300_000);

  test("the first stop says the question before the capture reminder", () => {
    const said = hook({ hook_event_name: "Stop" });
    expect(said).toContain(QUESTION);
    expect(said).toContain("recorded nothing in the knowledge base");
    expect(said.indexOf(QUESTION)).toBeLessThan(
      said.indexOf("recorded nothing in the knowledge base"),
    );
  }, 300_000);

  test("a stored commit that is a Git option is never run", () => {
    const stored = path.join(
      workspace.root,
      codeContradictionPath(id, "src/webhooks.ts", "deliver") as string,
    );
    writeFileSync(
      stored,
      JSON.stringify({
        ...JSON.parse(readFileSync(stored, "utf8")),
        behaviourCommit: "--output=pwned",
      }),
    );
    workspace.sync();
    expect(workspace.kibi(["signoff"]).stdout).toContain(behaviour);
    workspace.kibi(["check"]);
    hook({ hook_event_name: "Stop", session_id: "option" });
    expect(
      readdirSync(workspace.root).filter((name) => name.startsWith("pwned")),
    ).toEqual([]);
  }, 300_000);
});
