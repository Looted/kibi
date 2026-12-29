import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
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
  assumptionFileHash,
  assumptionPath,
  serializeAssumption,
} from "@getkibi/agent-core/assumptions";
import { firmEditStatementHash } from "@getkibi/agent-core/firm-edit-review";
import {
  assumptionGuardCommand,
  assumptionGuardRefusal,
  defaultBranches,
} from "../../src/commands/assumption-guard.js";
import { installGitHooks } from "../../src/commands/init-helpers.js";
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
    // A branch that is gone is not a default branch the clone records.
    expect(defaultBranches(root)).toEqual(["main", "master"]);
    git("update-ref", "refs/remotes/origin/dev", "HEAD");
    expect(defaultBranches(root)).toEqual(["dev"]);
    git(
      "symbolic-ref",
      "refs/remotes/fork/HEAD",
      "refs/remotes/fork/feature/trunk",
    );
    git("update-ref", "refs/remotes/fork/feature/trunk", "HEAD");
    expect(defaultBranches(root, "fork")).toEqual(["feature/trunk"]);
  });

  test("holds main while origin/HEAD is missing or names a branch gone", () => {
    assume();
    const head = commit("assume");
    git("update-ref", "refs/remotes/origin/master", "HEAD~1");
    expect(push(head)).toContain("nothing is pushed to main");
    expect(assumptionGuardRefusal(root, "pre-merge-commit")).toContain("main");
    git("symbolic-ref", "refs/remotes/origin/HEAD", "refs/remotes/origin/gone");
    git("update-ref", "refs/remotes/origin/main", "HEAD~1");
    expect(push(head)).toContain("nothing is pushed to main");
    expect(push(head, "refs/heads/gone")).toBeUndefined();
    expect(assumptionGuardRefusal(root, "pre-merge-commit")).toContain("main");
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

  test("lets a push through when the assumption's work was reversed by file hash", () => {
    const baseText = "export const mode = 'inline';\n";
    const workText = "export const mode = 'attachment';\n";
    write("src/serve.ts", baseText);
    commit("add serve");
    git("checkout", "-q", "-b", "feature");
    write("src/serve.ts", workText);
    write(
      assumptionPath(ID, "code_contradiction", "src/serve.ts", "mode") as string,
      serializeAssumption({
        version: 1,
        kind: "code_contradiction",
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        question: "Stay attachments?",
        recommendation: "Yes.",
        rollback: [],
        recordedAt: "2026-01-01",
        sourceFile: "src/serve.ts",
        symbol: "mode",
        behaviourCommit: "abc1234",
        side: "keep_code",
        baseFileHash: assumptionFileHash(baseText),
        workFileHash: assumptionFileHash(workText),
      }),
    );
    const openCommit = commit("assume");
    expect(push(openCommit)).toContain("Stay attachments?");

    // Restore the file to baseFileHash on the branch.
    write("src/serve.ts", baseText);
    const reversedCommit = commit("reverse work");
    // Pushing HEAD does not resurrect the reversed assumption.
    expect(push(reversedCommit)).toBeUndefined();
    // Pushing feature:main from main also sees the reversal in the pushed commit.
    git("checkout", "-q", "main");
    expect(push(reversedCommit)).toBeUndefined();
    // Pushing the unreversed commit from main is still refused.
    expect(push(openCommit)).toContain("Stay attachments?");
  });

  test("does not treat equal base and work hashes or a missing file as reversed", () => {
    const text = "export const mode = 'inline';\n";
    write("src/serve.ts", text);
    commit("add serve");
    git("checkout", "-q", "-b", "feature");
    write(
      assumptionPath(ID, "code_contradiction", "src/serve.ts", "mode") as string,
      serializeAssumption({
        version: 1,
        kind: "code_contradiction",
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        question: "Same hash?",
        recommendation: "Yes.",
        rollback: [],
        recordedAt: "2026-01-01",
        sourceFile: "src/serve.ts",
        symbol: "mode",
        behaviourCommit: "abc1234",
        side: "keep_code",
        baseFileHash: assumptionFileHash(text),
        workFileHash: assumptionFileHash(text),
      }),
    );
    const sameHashCommit = commit("assume same hash");
    git("checkout", "-q", "main");
    expect(push(sameHashCommit)).toContain("Same hash?");

    git("checkout", "-q", "-b", "missing-file");
    write(
      assumptionPath(
        ID,
        "code_contradiction",
        "src/gone.ts",
        "mode",
      ) as string,
      serializeAssumption({
        version: 1,
        kind: "code_contradiction",
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        question: "Missing file?",
        recommendation: "Yes.",
        rollback: [],
        recordedAt: "2026-01-01",
        sourceFile: "src/gone.ts",
        symbol: "mode",
        behaviourCommit: "abc1234",
        side: "keep_code",
        baseFileHash: assumptionFileHash(text),
        workFileHash: assumptionFileHash("other\n"),
      }),
    );
    const missingCommit = commit("assume missing file");
    git("checkout", "-q", "main");
    expect(push(missingCommit)).toContain("Missing file?");
  });

  test("lets a push through when rollback commits were reverted in the pushed commit", () => {
    git("checkout", "-q", "-b", "feature");
    write("src/work.ts", "export const x = 1;\n");
    const workCommit = commit("do work");
    write(
      assumptionPath(ID, "rule_change") as string,
      serializeAssumption({
        version: 1,
        kind: "rule_change",
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        question: "Stay attachments?",
        recommendation: "Yes.",
        rollback: [workCommit],
        recordedAt: "2026-01-01",
      }),
    );
    const openCommit = commit("assume with rollback");
    git("checkout", "-q", "main");
    expect(push(openCommit)).toContain("Stay attachments?");

    git("checkout", "-q", "feature");
    git("revert", "--no-edit", workCommit);
    const revertedCommit = git("rev-parse", "HEAD");
    // Pushing HEAD sees the revert.
    expect(push(revertedCommit)).toBeUndefined();
    // Pushing feature:main from main also sees the revert in revertedCommit's history.
    git("checkout", "-q", "main");
    expect(push(revertedCommit)).toBeUndefined();
    // Pushing the pre-revert commit is still refused.
    expect(push(openCommit)).toContain("Stay attachments?");
  });

  test("lets a push through when the requirement is rejected, deprecated, or removed", () => {
    for (const status of ["deprecated", "rejected"] as const) {
      git("checkout", "-q", "-B", `retire-${status}`, "main");
      assume();
      const openCommit = commit(`assume ${status}`);
      write(
        `.kb/requirements/${ID}.md`,
        `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: ${status}\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
      );
      const retiredCommit = commit(`mark ${status}`);
      // Pushing HEAD does not resurrect the closed assumption.
      expect(push(retiredCommit)).toBeUndefined();
      // Pushing from main checks the requirement status in the pushed commit.
      git("checkout", "-q", "main");
      expect(push(retiredCommit)).toBeUndefined();
      expect(push(openCommit)).toContain("Stay attachments?");
    }

    git("checkout", "-q", "-B", "remove-req", "main");
    assume();
    git("rm", "-q", `.kb/requirements/${ID}.md`);
    const removedCommit = commit("remove req");
    git("checkout", "-q", "main");
    expect(push(removedCommit)).toBeUndefined();
  });

  test("reads superseding requirements from the pushed commit rather than the working tree", () => {
    // Branch 1: open assumption, no superseding requirement.
    git("checkout", "-q", "-B", "feature", "main");
    assume();
    const openCommit = commit("assume on feature");

    // Branch 2: supersedes REQ-inline via frontmatter link.
    git("checkout", "-q", "-B", "feat-supersede", "feature");
    write(
      `.kb/requirements/${ID}-v2.md`,
      `---\nid: ${ID}-v2\ntitle: Inline v2\ntype: req\nstatus: open\nlinks:\n  - type: supersedes\n    target: ${ID}\n---\n\nAttachments are required.\n`,
    );
    const supersededCommit = commit("supersede via frontmatter");

    // Checked out on main (not superseded in worktree): pushing feat-supersede:main succeeds (no false refusal).
    git("checkout", "-q", "main");
    expect(push(supersededCommit)).toBeUndefined();

    // Checked out on feat-supersede (superseded in worktree): pushing feature:main is still refused (no gate bypass).
    git("checkout", "-q", "feat-supersede");
    expect(push(openCommit)).toContain("Stay attachments?");

    // Also supports superseding recorded in a relationship shard, and ignores retired successors.
    git("checkout", "-q", "-B", "feat-shard", "feature");
    write(
      `.kb/requirements/${ID}-v3.md`,
      `---\nid: ${ID}-v3\ntitle: Inline v3\ntype: req\nstatus: open\n---\n\nAttachments are required.\n`,
    );
    write(
      ".kb/relationships/shard.yaml",
      `relationships:\n  - type: supersedes\n    from: ${ID}-v3\n    to: ${ID}\n`,
    );
    const shardSupersededCommit = commit("supersede via shard");
    git("checkout", "-q", "main");
    expect(push(shardSupersededCommit)).toBeUndefined();

    git("checkout", "-q", "-B", "feat-retired-successor", "feature");
    write(
      `.kb/requirements/${ID}-retired.md`,
      `---\nid: ${ID}-retired\ntitle: Retired\ntype: req\nstatus: deprecated\nlinks:\n  - type: supersedes\n    target: ${ID}\n---\n\nRetired.\n`,
    );
    const retiredSuccessorCommit = commit("retired successor");
    git("checkout", "-q", "main");
    expect(push(retiredSuccessorCommit)).toContain("Stay attachments?");
  });

  test("pre-merge-commit sees a revert commit on MERGE_HEAD and via GITHEAD_<oid> on clean git merge --no-ff", () => {
    git("checkout", "-q", "-B", "feature-revert", "main");
    write("src/work.ts", "export const x = 1;\n");
    const workCommit = commit("do work");
    write(
      assumptionPath(ID, "rule_change") as string,
      serializeAssumption({
        version: 1,
        kind: "rule_change",
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        question: "Stay attachments?",
        recommendation: "Yes.",
        rollback: [workCommit],
        recordedAt: "2026-01-01",
      }),
    );
    commit("assume with rollback");
    git("revert", "--no-edit", workCommit);
    write("src/followup.ts", "export const y = 2;\n");
    commit("follow-up edit");
    git("checkout", "-q", "main");
    git("merge", "-q", "--no-ff", "--no-commit", "feature-revert");
    expect(assumptionGuardRefusal(root, "pre-merge-commit")).toBeUndefined();
    git("merge", "--abort");

    // Live Git reproduction: on a clean `git merge --no-ff`, Git invokes the
    // installed pre-merge-commit hook BEFORE writing .git/MERGE_HEAD, passing
    // GITHEAD_<40-hex-oid> in the environment instead.
    installGitHooks(path.join(root, ".git", "hooks"), { log: () => {} });
    const cliBinDir = path.resolve(import.meta.dir, "../../bin");
    const merged = spawnSync(
      "git",
      ["-C", root, "merge", "--no-ff", "--no-edit", "feature-revert"],
      {
        encoding: "utf8",
        env: {
          ...process.env,
          PATH: `${cliBinDir}:${process.env.PATH ?? ""}`,
        },
      },
    );
    expect(merged.status, merged.stderr).toBe(0);
  }, 30_000);

  test("handles requirements whose filename stem differs from their id", () => {
    const discountId = "REQ-discount";
    const discountStatement = "Discounts must never exceed 50 percent.";
    git("checkout", "-q", "-B", "feat-discount", "main");
    write(
      ".kb/requirements/discount-policy.md",
      `---\nid: ${discountId}\ntitle: Discount policy\ntype: req\nstatus: open\nsemantic_text: ${discountStatement}\n---\n\n${discountStatement}\n`,
    );
    write(
      assumptionPath(discountId, "rule_change") as string,
      serializeAssumption({
        version: 1,
        kind: "rule_change",
        requirementId: discountId,
        statementHash: firmEditStatementHash(discountStatement),
        question: "Cap discounts at 50%?",
        recommendation: "Yes.",
        rollback: [],
        recordedAt: "2026-01-01",
      }),
    );
    const openCommit = commit("add discount assumption");
    // open-assumption check and pre-push both see the non-matching filename requirement.
    const [finding] = collectOpenAssumptionViolations(
      new Set(["open-assumption"]),
      root,
    );
    expect(finding?.description).toContain("Cap discounts at 50%?");
    expect(push(openCommit)).toContain("Cap discounts at 50%?");
    git("checkout", "-q", "main");
    expect(push(openCommit)).toContain("Cap discounts at 50%?");

    // Superseding requirement stored under a non-matching filename closes it on pre-push.
    git("checkout", "-q", "-B", "feat-discount-v2", "feat-discount");
    write(
      ".kb/requirements/discount-policy-v2.md",
      `---\nid: ${discountId}-v2\ntitle: Discount policy v2\ntype: req\nstatus: open\n---\n\nDiscounts must never exceed 60 percent.\n`,
    );
    write(
      ".kb/relationships/discount.yaml",
      `relationships:\n  - type: supersedes\n    from: ${discountId}-v2\n    to: ${discountId}\n`,
    );
    const supersededCommit = commit("supersede discount policy");
    git("checkout", "-q", "main");
    expect(push(supersededCommit)).toBeUndefined();
  });

  test("ignores non-markdown, malformed frontmatter, and unparseable relationship shards in pushed commits", () => {
    git("checkout", "-q", "-B", "feat-malformed", "main");
    assume();
    write(".kb/requirements/notes.txt", "ignored\n");
    write(".kb/requirements/scalar-front.md", "---\njust-a-string\n---\n");
    write(".kb/requirements/broken-front.md", "---\n: [unclosed\n---\n");
    write(".kb/relationships/notes.txt", "supersedes\n");
    write(".kb/relationships/non-array.yaml", 'relationships: "supersedes"\n');
    write(".kb/relationships/broken.yaml", "supersedes: [unclosed\n");
    const malformedCommit = commit("add malformed kb files");
    git("checkout", "-q", "main");
    expect(push(malformedCommit)).toContain("Stay attachments?");
  });

  test("falls back cleanly when a subdirectory tree cannot be listed in a pushed commit", () => {
    git("checkout", "-q", "-B", "feat-unreadable-tree", "main");
    assume();
    write(".kb/relationships/shard.yaml", "relationships: []\n");
    const brokenTreeCommit = commit("add relationships shard");
    const relTreeOid = git(
      "rev-parse",
      `${brokenTreeCommit}:.kb/relationships`,
    );
    git("checkout", "-q", "main");
    rmSync(
      path.join(
        root,
        ".git",
        "objects",
        relTreeOid.slice(0, 2),
        relTreeOid.slice(2),
      ),
      { force: true },
    );
    expect(push(brokenTreeCommit)).toContain("Stay attachments?");
  });

  test("refuses a push for open level and evidence assumptions in the pushed commit", () => {
    git("checkout", "-q", "-B", "feat-level", "main");
    write(".kb/manifest.json", JSON.stringify({ level: "light" }));
    write(
      assumptionPath(undefined, "level", "", "", {
        from: "strict",
        to: "light",
      }) as string,
      serializeAssumption({
        version: 1,
        kind: "level",
        change: { from: "strict", to: "light" },
        question: "Lower Kibi level to light?",
        recommendation: "Keep strict.",
        rollback: [],
        recordedAt: "2026-01-01",
      }),
    );
    const levelCommit = commit("lower level");
    git("checkout", "-q", "main");
    expect(push(levelCommit)).toContain("Lower Kibi level to light?");

    git("checkout", "-q", "-B", "feat-evidence", "main");
    write(
      `.kb/requirements/${ID}.md`,
      `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nrequired_evidence: tested\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
    );
    write(
      assumptionPath(ID, "evidence") as string,
      serializeAssumption({
        version: 1,
        kind: "evidence",
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        change: { from: "proved", to: "tested" },
        question: "Lower required evidence to tested?",
        recommendation: "Keep proved.",
        rollback: [],
        recordedAt: "2026-01-01",
      }),
    );
    const evidenceCommit = commit("lower evidence");
    git("checkout", "-q", "main");
    expect(push(evidenceCommit)).toContain("Lower required evidence to tested?");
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
