import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  assumptionPath,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import {
  assumptionGuardCommand,
  assumptionGuardRefusal,
  defaultBranches,
} from "../../src/commands/assumption-guard.js";
import {
  collectOpenAssumptionViolations,
  reportOpenAssumptionsToCi,
} from "../../src/public/operations/code-contradictions.js";

const ID = "REQ-inline";
const STATEMENT = "A document file must be served inline.";

let root: string;
const cwd = process.cwd();

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function git(...args: string[]): string {
  return execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
  }).trim();
}

function commit(message: string): string {
  git("add", "-A");
  git("commit", "-q", "-m", message);
  return git("rev-parse", "HEAD");
}

function assume(): void {
  const hash = firmEditStatementHash(STATEMENT);
  write(
    assumptionPath(ID, "rule_change") as string,
    serializeAssumption({
      version: 1,
      kind: "rule_change",
      requirementId: ID,
      statementHash: hash,
      question: "Stay attachments?",
      recommendation: "Yes.",
      rollback: [],
      recordedAt: "2026-01-01",
    }),
  );
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-guard-"));
  git("init", "-q", "-b", "main");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  commit("first");
});

afterEach(() => {
  process.chdir(cwd);
  rmSync(root, { recursive: true, force: true });
});

const push = (commitId: string, ref = "refs/heads/main") =>
  assumptionGuardRefusal(root, "pre-push", {
    input: `refs/heads/x ${commitId} ${ref} ${"0".repeat(40)}\n`,
    env: {},
  });

describe("assumption guard", () => {
  test("reads the default branch from the remote, else main and master", () => {
    expect(defaultBranches(root)).toEqual(["main", "master"]);
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/dev");
    expect(defaultBranches(root)).toEqual(["dev"]);
  });

  test("goes ahead with nothing open", () => {
    expect(assumptionGuardRefusal(root, "pre-merge-commit")).toBeUndefined();
    expect(push(git("rev-parse", "HEAD"))).toBeUndefined();
  });

  test("refuses a merge commit and a push on the default branch only", () => {
    assume();
    const head = commit("assume");
    expect(assumptionGuardRefusal(root, "pre-merge-commit")).toContain(
      "no merge commit is made on main",
    );
    expect(push(head)).toContain("nothing is pushed to main");
    expect(push(head, "refs/heads/topic")).toBeUndefined();
    expect(push("0".repeat(40))).toBeUndefined();
    expect(
      assumptionGuardRefusal(root, "pre-push", {
        env: {
          PRE_COMMIT_REMOTE_BRANCH: "refs/heads/main",
          PRE_COMMIT_TO_REF: head,
          PRE_COMMIT_REMOTE_NAME: "origin",
        },
      }),
    ).toContain("Stay attachments?");
    expect(
      assumptionGuardRefusal(root, "pre-push", { env: {} }),
    ).toBeUndefined();
    git("checkout", "-q", "-b", "topic");
    expect(assumptionGuardRefusal(root, "pre-merge-commit")).toBeUndefined();
    // The pushed commit's own records count from another branch too.
    expect(push(head)).toContain("Stay attachments?");
    git("checkout", "-q", "--detach");
    expect(assumptionGuardRefusal(root, "pre-merge-commit")).toBeUndefined();
  });

  test("the command answers with an exit code", async () => {
    process.chdir(root);
    const errors = spyOn(console, "error").mockImplementation(() => {});
    try {
      expect(await assumptionGuardCommand("pre-rebase")).toEqual({
        exitCode: 2,
      });
      expect(await assumptionGuardCommand("pre-merge-commit")).toEqual({
        exitCode: 0,
      });
      assume();
      expect(await assumptionGuardCommand("pre-merge-commit")).toEqual({
        exitCode: 1,
      });
    } finally {
      errors.mockRestore();
    }
  });
});

describe("open assumptions in the whole-KB check", () => {
  test("are findings only when the rule runs", () => {
    assume();
    expect(collectOpenAssumptionViolations(new Set(), root)).toEqual([]);
    const [finding] = collectOpenAssumptionViolations(
      new Set(["open-assumption"]),
      root,
    );
    expect(finding?.description).toContain("Stay attachments?");
  });

  test("reach the CI job summary and annotations", () => {
    const summary = path.join(root, "summary.md");
    const lines: string[] = [];
    const found = [{ rule: "open-assumption", description: "100% sure?\nyes" }];
    reportOpenAssumptionsToCi(found, {}, (line) => lines.push(line));
    expect(lines).toEqual([]);
    reportOpenAssumptionsToCi(found, { GITHUB_ACTIONS: "true" }, (line) =>
      lines.push(line),
    );
    reportOpenAssumptionsToCi(
      found,
      { GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: summary },
      (line) => lines.push(line),
    );
    expect(lines).toEqual(
      Array(2).fill("::error title=Open assumption::100%25 sure?%0Ayes"),
    );
    expect(readFileSync(summary, "utf8")).toContain("100% sure?");
    reportOpenAssumptionsToCi(
      found,
      { GITHUB_ACTIONS: "true", GITHUB_STEP_SUMMARY: root },
      () => {},
    );
  });
});

describe("an unapproved requirement of the branch", () => {
  const unapproved = () => {
    write(".kb/manifest.json", JSON.stringify({ schemaVersion: 23 }));
    commit("manifest");
    git("checkout", "-q", "-b", "work");
    write(
      ".kb/requirements/REQ-new.md",
      "---\nid: REQ-new\ntitle: New\nstatus: open\npriority: must\norigin: {kind: agent}\n---\n\nNew.\n",
    );
    write(
      ".kb/symbols.yaml",
      "symbols:\n  - id: SYM-a\n    title: a\n    sourceFile: src/a.ts\n    relationships:\n      - type: implements\n        target: REQ-new\n",
    );
    return commit("record");
  };

  test("refuses a push of its commit to the default branch, once", () => {
    const sha = unapproved();
    expect(push(sha)).toContain("an assumption this change");
    git("checkout", "-q", "main");
    expect(push(sha)).toContain("Do you approve REQ-new");
    expect(push(git("rev-parse", "HEAD"))).toBeUndefined();
  });

  test("is a finding of the whole-KB check", () => {
    unapproved();
    expect(
      collectOpenAssumptionViolations(new Set(["open-assumption"]), root),
    ).toMatchObject([{ rule: "open-assumption", entityId: "REQ-new" }]);
  });
});
