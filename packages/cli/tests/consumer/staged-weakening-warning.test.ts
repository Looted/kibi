import { afterEach, describe, expect, test } from "bun:test";
import { chmodSync, writeFileSync } from "node:fs";
import path from "node:path";
import { spawnSync } from "../helpers/isolated-env.js";
import {
  type ReplayCase,
  replayBaseFiles,
  replayHeadFiles,
} from "../helpers/replay-base-repo.js";
import {
  type ConsumerWorkspace,
  KIBI_CLI,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * Consumer view of the commit-time warning about a weakened test: the built
 * binary, run as `kibi check --staged` and as a real pre-commit hook, in a
 * repository whose staged change edits the test of a firm requirement
 * together with the code the test covers. The warning never changes the
 * exit code.
 */

let ws: ConsumerWorkspace | undefined;
afterEach(() => {
  ws?.cleanup();
  ws = undefined;
});

const CASES: readonly ReplayCase[] = [
  // The assertion is dropped and the old check fails on the new code.
  {
    name: "dropped",
    baseTest: "grep -q 1 src/dropped.txt\n",
    headTest: "true\n",
  },
  // A rewrite that keeps its check.
  {
    name: "rewritten",
    baseTest: "grep -q . src/rewritten.txt\n",
    headTest: "grep -q . src/rewritten.txt # tightened wording\n",
  },
  // The assertion is dropped but the old check still holds on the new code.
  {
    name: "redundant",
    baseTest: "grep -q . src/redundant.txt\n",
    headTest: "true\n",
  },
];

type Advisory = {
  id: string;
  blocks: string;
  blocking: boolean;
  testId: string;
  requirementIds: string[];
  evidence: string[];
  message: string;
  suggestion: string;
};

function workspaceStaging(cases: readonly ReplayCase[]): ConsumerWorkspace {
  const workspace = createConsumerWorkspace("kibi-staged-weakening-");
  ws = workspace;
  for (const [file, content] of Object.entries(replayBaseFiles(cases)))
    workspace.write(file, content);
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", "base");
  for (const [file, content] of Object.entries(replayHeadFiles(cases)))
    workspace.write(file, content);
  workspace.git("add", "-A");
  return workspace;
}

function staged(workspace: ConsumerWorkspace, env?: NodeJS.ProcessEnv) {
  const run = workspace.kibi(["check", "--staged", "--format", "json"], {
    env: { ...process.env, KIBI_TELEMETRY: "0", ...env },
  });
  const content = (JSON.parse(run.stdout) as { structuredContent: object })
    .structuredContent as { advisories?: Advisory[]; messages: string[] };
  return { status: run.status, content };
}

describe("kibi check --staged: a test that lost checks", () => {
  test("warns about a dropped assertion the old test would catch, and still exits zero", () => {
    const workspace = workspaceStaging(CASES);
    // The check compiles the branch store on first use; that is not the
    // warning's doing, so the comparison leaves .kb/ out.
    const tree = () =>
      workspace
        .git("status", "--porcelain", "--ignored")
        .split("\n")
        .filter((line) => !line.includes(".kb/"))
        .join("\n");
    const before = tree();
    const { status, content } = staged(workspace);
    expect(status).toBe(0);
    // Only the test whose old check fails on the new code is warned about:
    // the rewrite keeps its check, the redundant drop is confirmed harmless.
    expect(content.advisories?.map((entry) => entry.testId)).toStrictEqual([
      "TEST-dropped",
    ]);
    const [warning] = content.advisories as Advisory[];
    expect(warning).toMatchObject({
      id: "test_weakened",
      blocks: "none",
      blocking: false,
      requirementIds: ["REQ-dropped"],
    });
    expect(warning?.evidence.join("\n")).toContain("assertions 1 -> 0");
    expect(warning?.suggestion).toContain("supersede the requirement");
    expect(content.messages.join("\n")).toContain(
      "Warning (does not block the commit): TEST-dropped",
    );
    // No receipt, file, worktree or index change.
    expect(tree()).toBe(before);
    expect(workspace.git("worktree", "list").split("\n")).toHaveLength(1);
  });

  test("a rewrite that keeps its checks draws no warning", () => {
    const workspace = workspaceStaging([CASES[1] as ReplayCase]);
    const { status, content } = staged(workspace);
    expect(status).toBe(0);
    expect(content.advisories).toBeUndefined();
    expect(content.messages.join("\n")).not.toContain("Warning (does not");
  });

  test("a dropped assertion the old test still passes draws no warning", () => {
    const workspace = workspaceStaging([CASES[2] as ReplayCase]);
    const { status, content } = staged(workspace);
    expect(status).toBe(0);
    expect(content.advisories).toBeUndefined();
  });

  test("KIBI_STAGED_WEAKENING_WARNING=0 turns the warning off", () => {
    const workspace = workspaceStaging([CASES[0] as ReplayCase]);
    const { status, content } = staged(workspace, {
      KIBI_STAGED_WEAKENING_WARNING: "0",
    });
    expect(status).toBe(0);
    expect(content.advisories).toBeUndefined();
  });

  test("says it could not confirm when the replay cannot run, and still exits zero", () => {
    const workspace = workspaceStaging([CASES[0] as ReplayCase]);
    // A broken integration leaves the old test with nothing to run it.
    workspace.write(".kb/proof/integrations.json", "{ not json");
    workspace.git("add", "-A");
    const { status, content } = staged(workspace);
    expect(status).toBe(0);
    expect(content.advisories?.map((entry) => entry.id)).toStrictEqual([
      "test_weakening_unconfirmed",
    ]);
  });

  test("the pre-commit hook prints the warning and the commit goes through", () => {
    const workspace = workspaceStaging([CASES[0] as ReplayCase]);
    const hook = path.join(workspace.root, ".git", "hooks", "pre-commit");
    writeFileSync(hook, `#!/bin/sh\nexec node "${KIBI_CLI}" check --staged\n`);
    chmodSync(hook, 0o755);
    const commit = spawnSync(
      "git",
      [
        "-c",
        "user.email=consumer@example.com",
        "-c",
        "user.name=Kibi Consumer",
        "-c",
        "commit.gpgsign=false",
        "commit",
        "-q",
        "-m",
        "weaken the test",
      ],
      {
        cwd: workspace.root,
        encoding: "utf8",
        timeout: 120_000,
        env: { ...process.env, KIBI_TELEMETRY: "0" },
      },
    );
    expect(commit.status).toBe(0);
    expect(`${commit.stdout}${commit.stderr}`).toContain(
      "Warning (does not block the commit): TEST-dropped",
    );
    expect(workspace.git("log", "-1", "--format=%s")).toBe("weaken the test");
    // The replay never touched the real index: nothing is left staged and
    // the committed tree is the one that was staged.
    expect(workspace.git("diff", "--cached", "--name-only")).toBe("");
    expect(workspace.git("diff", "HEAD", "--name-only")).toBe("");
  });
});
