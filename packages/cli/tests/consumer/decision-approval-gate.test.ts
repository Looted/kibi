import { afterEach, describe, expect, test } from "bun:test";
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "../helpers/isolated-env.js";
import {
  type ConsumerWorkspace,
  KIBI_CLI,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * Consumer view of the commit gate for the decisions only the person makes:
 * the built binary, run as `kibi check --staged` and `kibi signoff`, in a
 * repository whose staged change moves the Kibi level or lowers a
 * requirement's evidence floor. The commit stays blocked until an approval
 * record that quotes the person is staged or committed.
 */

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const env = { ...process.env, KIBI_TELEMETRY: "0" };

const requirement = (evidence: string) =>
  `---\nid: REQ-keys\ntitle: Keys expire\nstatus: open\nsemantic_text: Keys expire after ninety days.\nrequired_evidence: ${evidence}\n---\n\nKeys expire after ninety days.\n`;

function workspaceAtTest(): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-decision-approval-");
  ws = workspace;
  workspace.write(".kb/requirements/REQ-keys.md", requirement("tested"));
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "base");
  return workspace;
}

type Finding = { id: string; blocking: boolean; message: string };

function staged(workspace: ConsumerWorkspace) {
  const run = workspace.kibi(["check", "--staged", "--format", "json"], {
    env,
  });
  const content = (JSON.parse(run.stdout) as { structuredContent: object })
    .structuredContent as { qualityDiagnostics?: Finding[] };
  return {
    status: run.status,
    findings: (content.qualityDiagnostics ?? []).filter(
      (finding) => finding.id === "decision_unapproved",
    ),
  };
}

function approve(workspace: ConsumerWorkspace, approvals: unknown[]) {
  return spawnSync("node", [KIBI_CLI, "signoff", "--approve", "-"], {
    cwd: workspace.root,
    encoding: "utf8",
    input: JSON.stringify({ approvals }),
    env,
  });
}

describe("kibi check --staged: a requirement document that moves", () => {
  test("blocks a lowered floor moved with the document, and not a plain move", () => {
    const workspace = createConsumerWorkspace("kibi-decision-move-");
    ws = workspace;
    workspace.sync();
    workspace.json(["upsert"], {
      type: "req",
      id: "REQ-keys",
      properties: {
        title: "Keys expire",
        status: "open",
        priority: "should",
        required_evidence: "tested",
        semantic_text: "Keys expire after ninety days.",
      },
    });
    workspace.git("add", "-A");
    workspace.git("commit", "-q", "-m", "base", "--no-verify");
    workspace.write(".kb/requirements/math/.keep", "");
    workspace.git(
      "mv",
      ".kb/requirements/REQ-keys.md",
      ".kb/requirements/math/REQ-keys.md",
    );
    workspace.git("add", "-A");
    expect(staged(workspace).findings).toStrictEqual([]);
    const file = path.join(workspace.root, ".kb/requirements/math/REQ-keys.md");
    writeFileSync(
      file,
      readFileSync(file, "utf8").replace(
        "required_evidence: tested",
        "required_evidence: asserted",
      ),
    );
    workspace.git("add", "-A");
    const lowered = staged(workspace);
    expect(lowered.status).toBe(1);
    expect(lowered.findings).toHaveLength(1);
    expect(lowered.findings[0]?.message).toContain("REQ-keys");
  }, 120_000);
});

describe("kibi check --staged: a decision only the person makes", () => {
  test("signoff lists a lowered floor when the document moves, and nothing for a plain move", () => {
    const workspace = workspaceAtTest();
    workspace.write(".kb/requirements/math/.keep", "");
    workspace.git(
      "mv",
      ".kb/requirements/REQ-keys.md",
      ".kb/requirements/math/REQ-keys.md",
    );
    workspace.git("add", "-A");
    const plain = workspace.kibi(["signoff", "--staged"], { env });
    expect(plain.stdout).not.toContain("from tested to asserted");
    workspace.write(
      ".kb/requirements/math/REQ-keys.md",
      requirement("asserted"),
    );
    workspace.git("add", "-A");
    const lowered = workspace.kibi(["signoff", "--staged"], { env });
    expect(lowered.stdout).toContain("from tested to asserted");
  }, 120_000);

  test("blocks a lowered floor until an approval that quotes the person is staged", () => {
    const workspace = workspaceAtTest();
    workspace.write(".kb/requirements/REQ-keys.md", requirement("asserted"));
    workspace.git("add", "-A");
    const blocked = staged(workspace);
    expect(blocked.status).toBe(1);
    expect(blocked.findings).toHaveLength(1);
    expect(blocked.findings[0]).toMatchObject({
      blocking: true,
      message:
        "The change lowers the evidence REQ-keys (Keys expire) must reach from tested to asserted, a decision only the person makes, and no approval of it is recorded.",
    });

    // The agent may not approve with words that are not the person's.
    const refused = approve(workspace, [
      {
        kind: "evidence",
        requirementId: "REQ-keys",
        from: "tested",
        to: "asserted",
        approvedBy: "Ann",
        ref: "",
      },
    ]);
    expect(refused.status).not.toBe(0);
    expect(refused.stderr).toContain("approvals[0].ref is required");

    // An approval that is written but not staged does not clear the commit.
    const recorded = approve(workspace, [
      {
        kind: "evidence",
        requirementId: "REQ-keys",
        from: "tested",
        to: "asserted",
        approvedBy: "Ann",
        ref: "asserted is enough for keys",
      },
    ]);
    expect(recorded.status).toBe(0);
    expect(recorded.stdout).toContain("Recorded 1 approval:");
    expect(staged(workspace).findings).toHaveLength(1);

    workspace.git("add", ".kb/decision-approvals");
    const cleared = staged(workspace);
    expect(cleared.status).toBe(0);
    expect(cleared.findings).toStrictEqual([]);

    // Signoff shows the person's answer.
    const view = workspace.text(["signoff", "--staged", "--no-proof"]);
    expect(view).toContain('Approved by Ann: "asserted is enough for keys"');
    expect(view).not.toContain("Waiting for your answer");

    // Committed, the approval still answers the decision it was for.
    workspace.git("commit", "-q", "-m", "lower keys");
    workspace.write(".kb/requirements/REQ-keys.md", requirement("unverified"));
    workspace.git("add", "-A");
    expect(staged(workspace).findings).toHaveLength(1);
  }, 120_000);

  test("an approval without a name or the person's words is refused and writes nothing", () => {
    const workspace = workspaceAtTest();
    workspace.write(".kb/requirements/REQ-keys.md", requirement("asserted"));
    workspace.git("add", "-A");
    const move = {
      kind: "evidence",
      requirementId: "REQ-keys",
      from: "tested",
      to: "asserted",
    };
    const noName = approve(workspace, [
      { ...move, approvedBy: "", ref: "asserted is enough for keys" },
    ]);
    expect(noName.status).not.toBe(0);
    expect(noName.stderr).toContain("approvals[0].approvedBy is required");
    const noWords = approve(workspace, [
      { ...move, approvedBy: "Ann", ref: " " },
    ]);
    expect(noWords.status).not.toBe(0);
    expect(noWords.stderr).toContain("approvals[0].ref is required");
    workspace.git("add", "-A");
    expect(staged(workspace).findings).toHaveLength(1);
  }, 120_000);

  test("blocks a moved Kibi level, and an approval of another move does not clear it", () => {
    const workspace = workspaceAtTest();
    workspace.write(
      ".kb/setup.json",
      workspace.read(".kb/setup.json").replace('"test"', '"remember"'),
    );
    workspace.git("add", "-A");
    const blocked = staged(workspace);
    expect(blocked.status).toBe(1);
    expect(blocked.findings[0]?.message).toContain(
      "moves the Kibi level from test to remember (level in .kb/setup.json)",
    );
    approve(workspace, [
      {
        kind: "level",
        from: "remember",
        to: "test",
        approvedBy: "Ann",
        ref: "back to test",
      },
    ]);
    workspace.git("add", ".kb/decision-approvals");
    expect(staged(workspace).findings).toHaveLength(1);
    approve(workspace, [
      {
        kind: "level",
        from: "test",
        to: "remember",
        approvedBy: "Ann",
        ref: "remember is fine for this project",
      },
    ]);
    workspace.git("add", ".kb/decision-approvals");
    const cleared = staged(workspace);
    expect(cleared.status).toBe(0);
    expect(cleared.findings).toStrictEqual([]);
  }, 120_000);

  test("a raised floor and an unchanged level need no approval", () => {
    const workspace = workspaceAtTest();
    workspace.write(".kb/requirements/REQ-keys.md", requirement("proved"));
    workspace.git("add", "-A");
    expect(staged(workspace).findings).toStrictEqual([]);
  }, 120_000);

  test("signoff lists a decision nobody approved as waiting", () => {
    const workspace = workspaceAtTest();
    workspace.write(".kb/requirements/REQ-keys.md", requirement("asserted"));
    workspace.git("add", "-A");
    expect(workspace.text(["signoff", "--staged", "--no-proof"])).toContain(
      "Waiting for your answer: until you approve it, kibi check --staged blocks the commit, or, where it is recorded as an assumption, no pull request opens.",
    );
  });
});
