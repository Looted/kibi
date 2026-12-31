import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync, spawnSync } from "node:child_process";
import { rmSync } from "node:fs";
import path from "node:path";
import { openAssumptions } from "@getkibi/agent-core/assumptions";
import { codeContradictionPath } from "@getkibi/agent-core/code-contradictions";
import { firmEditStatementVersion } from "@getkibi/agent-core/firm-edit-review";
import {
  type ConsumerWorkspace,
  type Json,
  createConsumerWorkspace,
} from "./workspace.js";

/**
 * What an assumption is accepted on and how it is undone, through the CLI JSON
 * routes, kb_search and the Claude edit hook. Only the work's own commits are
 * ever reverted; a commit that imports a history Git does not hold is no sign
 * that code is older than its rule.
 */

const STATEMENT = "A webhook client must follow redirects.";
const FILE = "src/client.ts";
const CLIENT = (redirect: string, timeout = 5) =>
  `export function createClient(url: string): string {\n  const timeout = ${timeout};\n  return \`\${url} redirect=${redirect} \${timeout}\`;\n}\nexport const ICON = "plug";\n`;

let workspace: ConsumerWorkspace;
let id: string;
let fix: string;

function commitAll(message: string): string {
  workspace.git("add", "-A");
  workspace.git("commit", "-q", "-m", message);
  return workspace.git("rev-parse", "--short", "HEAD").trim();
}

function record(at: ConsumerWorkspace): string {
  const recorded = at.json(["record"], {
    statement: STATEMENT,
    why: "Reason not stated",
    saidBy: "user",
    quote: STATEMENT,
    code: [{ file: FILE, symbol: "createClient" }],
  }) as { data: { id: string } };
  return recorded.data.id;
}

const review = (extra: Json, symbol = "createClient"): Json =>
  workspace.json(["review-firm-edit"], {
    reviews: [
      {
        requirementId: id,
        sourceFile: FILE,
        symbol,
        statementVersion: firmEditStatementVersion(STATEMENT),
        ...extra,
      },
    ],
  }) as Json;

const assume = (extra: Json = {}): Json =>
  review({
    verdict: "assumption",
    side: "make_change",
    conflictQuestion: "Should the client follow redirects again?",
    note: "Keep the protection.",
    ...extra,
  });

/** What the commit gate says about the change in the index. */
function gate(): string {
  workspace.git("add", "-A");
  const run = workspace.kibi(["check", "--staged"]);
  return run.stdout + run.stderr;
}

/** The command of a warning's `git ...` roll-back step, run in the repository. */
function runRollback(text: string, command: RegExp): void {
  const found = command.exec(text)?.[0];
  expect(found, text).toBeDefined();
  execFileSync("sh", ["-c", found as string], {
    cwd: workspace.root,
    env: {
      ...process.env,
      GIT_AUTHOR_NAME: "a",
      GIT_AUTHOR_EMAIL: "a@example.com",
      GIT_COMMITTER_NAME: "a",
      GIT_COMMITTER_EMAIL: "a@example.com",
      GIT_EDITOR: "true",
    },
  });
}

beforeAll(() => {
  workspace = createConsumerWorkspace("kibi-assumption-rollback-");
  workspace.write(FILE, CLIENT("follow"));
  commitAll("feat: webhook client");
  workspace.write(FILE, CLIENT("manual"));
  fix = commitAll("fix: block redirects to private hosts");
  workspace.sync();
  id = record(workspace);
  commitAll("docs(kb): record the redirect rule");
  workspace.sync();
}, 300_000);

afterAll(() => workspace?.cleanup());

describe("an assumption's rollback", () => {
  test("code changed by an ordinary commit is still reported as older than its rule", () => {
    const found = workspace.json(["search"], { query: "webhook redirects" });
    expect(JSON.stringify(found)).toContain(fix);
  }, 300_000);

  test("the commit behind the code, older commits and prose are refused", () => {
    for (const [rollback, reason] of [
      [[fix], "the commit whose behaviour this record is about"],
      [["discard the uncommitted changes"], "is not a commit id"],
      [["deadbeef"], "is not a commit in this repository"],
    ] as const) {
      const refused = assume({ rollback });
      expect(refused.status, JSON.stringify(refused)).toBe("error");
      expect(JSON.stringify(refused)).toContain(reason);
      expect(JSON.stringify(refused)).toContain("without rollback");
    }
    const prose = assume({ rollback: "revert by hand" });
    expect(prose.status, JSON.stringify(prose)).toBe("error");
    expect(openAssumptions(workspace.root)).toEqual([]);
  }, 300_000);

  test("a symbol that does not implement the rule takes no verdict on it", () => {
    for (const verdict of ["contradicted", "assumption"]) {
      const refused = review(
        {
          verdict,
          side: "keep_code",
          conflictQuestion: "Which icon?",
          note: "The file contradicts the rule.",
        },
        "ICON",
      );
      expect(refused.status, JSON.stringify(refused)).toBe("error");
      expect(JSON.stringify(refused)).toContain("does not implement");
    }
  }, 300_000);

  test("before the edit there is nothing to undo, then only the work tree", () => {
    expect(assume().status).toBe("success");
    const [open] = openAssumptions(workspace.root);
    expect(open?.rollback).toEqual([]);
    workspace.write(FILE, CLIENT("follow"));
    const warned = gate();
    expect(warned).toContain(
      `git restore --source=HEAD --staged --worktree -- ${FILE}`,
    );
    expect(warned).not.toContain("git revert");
    runRollback(warned, /git restore [^(]*(?= \()/);
    expect(workspace.read(FILE)).toBe(CLIENT("manual"));
  }, 300_000);

  test("once committed, the work's own commit is reverted, never the fix", () => {
    workspace.write(FILE, CLIENT("follow"));
    const work = commitAll("feat: follow redirects");
    workspace.sync();
    const checked = workspace.kibi(["check", "--rules", "open-assumption"]);
    expect(checked.stdout).toContain(`git revert ${work}`);
    expect(checked.stdout).not.toContain(`git revert ${fix}`);
    runRollback(checked.stdout, /git revert( [0-9a-f]{7,40})+/);
    expect(workspace.read(FILE)).toBe(CLIENT("manual"));
    expect(openAssumptions(workspace.root)).toEqual([]);
  }, 300_000);
});

describe("a history that starts at an import", () => {
  test("says nothing about code being older than a rule stated before it", () => {
    const imported = createConsumerWorkspace("kibi-assumption-import-");
    try {
      imported.write(FILE, CLIENT("manual"));
      imported.git("add", "-A");
      imported.git("commit", "-q", "-m", "Initial commit");
      imported.sync();
      const rule = record(imported);
      const file = `.kb/requirements/${rule}.md`;
      imported.write(
        file,
        imported
          .read(file)
          .replace(
            /recorded_at: [^\n]+/,
            "recorded_at: '2020-01-01T00:00:00.000Z'",
          ),
      );
      imported.git("add", "-A");
      imported.git("commit", "-q", "-m", "docs(kb): the rule");
      imported.sync();
      const found = imported.json(["search"], { query: "webhook redirects" });
      expect(JSON.stringify(found)).toContain(rule);
      expect(JSON.stringify(found)).not.toContain("Initial commit");
    } finally {
      imported.cleanup();
    }
  }, 300_000);
});

describe("a rule no commit holds yet", () => {
  test("the edit hook says writing it is the work, not a contradiction", () => {
    const fresh = createConsumerWorkspace("kibi-assumption-fresh-");
    try {
      fresh.write(FILE, CLIENT("manual"));
      fresh.git("add", "-A");
      fresh.git("commit", "-q", "-m", "feat: webhook client");
      fresh.sync();
      record(fresh);
      fresh.sync();
      const hook = spawnSync(
        "node",
        [path.resolve(import.meta.dir, "../../../claude/lib/hook-runner.mjs")],
        {
          cwd: fresh.root,
          encoding: "utf8",
          input: JSON.stringify({
            hook_event_name: "PreToolUse",
            session_id: "fresh",
            cwd: fresh.root,
            tool_name: "Edit",
            tool_input: {
              file_path: path.join(fresh.root, FILE),
              old_string: "redirect=manual",
              new_string: "redirect=follow",
            },
          }),
        },
      );
      expect(hook.stdout).toContain("that is this change's work");
    } finally {
      fresh.cleanup();
    }
  }, 300_000);
});

describe("a rule the person has just stated", () => {
  test("takes no contradicted verdict until a commit holds it", () => {
    const fresh = createConsumerWorkspace("kibi-new-rule-");
    try {
      fresh.write(FILE, CLIENT("manual"));
      fresh.git("add", "-A");
      fresh.git("commit", "-q", "-m", "feat: webhook client");
      fresh.sync();
      const rule = record(fresh);
      const contradict = (): Json =>
        fresh.json(["review-firm-edit"], {
          reviews: [
            {
              requirementId: rule,
              sourceFile: FILE,
              symbol: "createClient",
              verdict: "contradicted",
              note: "It does not follow redirects.",
              statementVersion: firmEditStatementVersion(STATEMENT),
            },
          ],
        }) as Json;
      const refused = contradict();
      expect(refused.status, JSON.stringify(refused)).toBe("error");
      expect(JSON.stringify(refused)).toContain("make the change and record");
      fresh.git("add", "-A");
      fresh.git("commit", "-q", "-m", "docs(kb): the rule");
      fresh.sync();
      expect(contradict().status).toBe("success");
    } finally {
      fresh.cleanup();
    }
  }, 300_000);
});

describe("code no commit holds, assumed about", () => {
  test("is not assumed about again once nothing contradicts it", () => {
    const fresh = createConsumerWorkspace("kibi-assumption-closed-");
    try {
      fresh.write("README.md", "client\n");
      fresh.git("add", "README.md");
      fresh.git("commit", "-q", "-m", "docs: readme");
      fresh.write(FILE, CLIENT("manual"));
      fresh.sync();
      const rule = record(fresh);
      fresh.git("add", ".kb");
      fresh.git("commit", "-q", "-m", "docs(kb): the rule");
      fresh.sync();
      const reviewed = (extra: Json): Json =>
        fresh.json(["review-firm-edit"], {
          reviews: [
            {
              requirementId: rule,
              sourceFile: FILE,
              symbol: "createClient",
              note: "It does not follow redirects.",
              statementVersion: firmEditStatementVersion(STATEMENT),
              ...extra,
            },
          ],
        }) as Json;
      const assumed = {
        verdict: "assumption",
        side: "keep_code",
        conflictQuestion: "Should the client follow redirects?",
      };
      expect(reviewed({ verdict: "contradicted" }).status).toBe("success");
      expect(reviewed(assumed).status).toBe("success");
      expect(openAssumptions(fresh.root)[0]?.snapshotBlob).toBeDefined();
      rmSync(
        path.join(
          fresh.root,
          codeContradictionPath(rule, FILE, "createClient") as string,
        ),
      );
      const refused = reviewed(assumed);
      expect(refused.status, JSON.stringify(refused)).toBe("error");
      expect(JSON.stringify(refused)).toContain("Nothing sets");
    } finally {
      fresh.cleanup();
    }
  }, 300_000);
});
