import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ASSUMPTION_ANSWER_STEPS,
  type Assumption,
  assumptionFileHash,
  assumptionPath,
  assumptionReversed,
  assumptionRollbackText,
  describeAssumption,
  firmEditAssumed,
  openAssumptions,
  parseAssumption,
  pullRequestRefusal,
  readAssumptions,
  serializeAssumption,
  toolOpensPullRequest,
} from "../src/assumptions.js";
import { firmEditStatementHash } from "../src/firm-edit-review.js";

const ID = "REQ-inline";
const STATEMENT = "A document file must be served inline.";

let root: string;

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
  return git("rev-parse", "--short", "HEAD");
}

function requirement(status = "open"): void {
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: ${status}\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
}

function assumption(extra: Partial<Assumption> = {}): Assumption {
  return {
    version: 1,
    kind: "rule_change",
    requirementId: ID,
    statementHash: firmEditStatementHash(STATEMENT),
    question: "Should documents stay attachments?",
    recommendation: "Keep attachments.",
    rollback: [],
    recordedAt: "2026-01-01T00:00:00.000Z",
    ...extra,
  };
}

function save(record: Assumption): void {
  const file = assumptionPath(
    record.requirementId,
    record.kind,
    record.sourceFile,
    record.symbol,
    record.change,
  ) as string;
  write(file, serializeAssumption(record));
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-assumptions-"));
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  requirement();
  write("src/serve.ts", "old\n");
  commit("first");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("assumption records", () => {
  test("only a whole record is read, and a code contradiction needs its parts", () => {
    expect(parseAssumption(undefined)).toBeUndefined();
    expect(parseAssumption("not json")).toBeUndefined();
    expect(parseAssumption("{}")).toBeUndefined();
    expect(
      parseAssumption(
        JSON.stringify(assumption({ kind: "code_contradiction" })),
      ),
    ).toBeUndefined();
    const change = assumption({ change: { from: "a", to: "b" } });
    expect(parseAssumption(serializeAssumption(change))).toEqual(change);
    expect(assumptionPath("nope", "rule_change")).toBeUndefined();
  });

  test("an empty or unreadable folder holds none", () => {
    expect(readAssumptions(root)).toEqual([]);
    mkdirSync(path.join(root, `.kb/assumptions/${ID}/a.json`), {
      recursive: true,
    });
    write(`.kb/assumptions/${ID}/notes.txt`, "x");
    expect(readAssumptions(root)).toEqual([]);
  });
});

describe("open assumptions", () => {
  test("every kind is listed with the commit that carries it", () => {
    save(assumption());
    const added = commit("assume");
    const [open] = openAssumptions(root);
    expect(open?.rollback).toEqual([added]);
    expect(describeAssumption(open as Assumption)).toContain(
      `Roll back: git revert ${added}.`,
    );
  });

  test("an answer, a changed statement or a retired requirement closes it", () => {
    save(assumption({ confirmed: { quote: "yes", recordedAt: "2026-01-02" } }));
    expect(openAssumptions(root)).toEqual([]);
    save(assumption({ statementHash: "sha256:other" }));
    expect(openAssumptions(root)).toEqual([]);
    save(assumption());
    expect(openAssumptions(root)).toHaveLength(1);
    requirement("rejected");
    expect(openAssumptions(root)).toEqual([]);
  });

  test("reversed work closes it", () => {
    const record = assumption({
      sourceFile: "src/serve.ts",
      symbol: "serve",
      baseFileHash: assumptionFileHash("old\n"),
      workFileHash: assumptionFileHash("new\n"),
    });
    write("src/serve.ts", "new\n");
    expect(assumptionReversed(root, record)).toBe(false);
    write("src/serve.ts", "old\n");
    expect(assumptionReversed(root, record)).toBe(true);
    unlinkSync(path.join(root, "src/serve.ts"));
    expect(assumptionReversed(root, record)).toBe(false);

    write("src/serve.ts", "new\n");
    const work = commit("work");
    const named = assumption({ rollback: [work] });
    expect(assumptionReversed(root, named)).toBe(false);
    expect(
      assumptionReversed(root, assumption({ rollback: ["0000000"] })),
    ).toBe(false);
    git("revert", "--no-edit", work);
    expect(assumptionReversed(root, named)).toBe(true);
  });

  test("sees a revert commit on MERGE_HEAD during a merge", () => {
    const base = git("rev-parse", "--abbrev-ref", "HEAD");
    git("checkout", "-q", "-b", "topic");
    write("src/work.ts", "export const x = 1;\n");
    const work = commit("work");
    const named = assumption({ rollback: [work] });
    save(named);
    commit("assume");
    git("revert", "--no-edit", work);
    const topicHead = git("rev-parse", "HEAD");
    git("checkout", "-q", base);
    // Clean `git merge --no-ff` runs pre-merge-commit before writing MERGE_HEAD,
    // exporting GITHEAD_<40-hex-oid> instead.
    const prefixKey = `X_GITHEAD_${topicHead}`;
    const suffixKey = `GITHEAD_${topicHead}_EXTRA`;
    process.env[prefixKey] = "topic";
    process.env[suffixKey] = "topic";
    try {
      expect(assumptionReversed(root, named)).toBe(false);
    } finally {
      delete process.env[prefixKey];
      delete process.env[suffixKey];
    }
    const envKey = `GITHEAD_${topicHead}`;
    process.env[envKey] = "topic";
    try {
      expect(assumptionReversed(root, named)).toBe(true);
    } finally {
      delete process.env[envKey];
    }
    git("merge", "-q", "--no-ff", "--no-commit", "topic");
    expect(assumptionReversed(root, named)).toBe(true);
    git("merge", "--abort");
  });

  test("finds a requirement whose filename stem differs from its id", () => {
    const discountId = "REQ-discount";
    const discountStatement = "Discounts must never exceed 50 percent.";
    write(
      ".kb/a-decoy.md",
      `---\nid: ${discountId}\nsemantic_text: Wrong folder.\n---\n`,
    );
    write(
      ".kb/requirements/notes.txt",
      `---\nid: ${discountId}\nsemantic_text: Wrong file.\n---\n`,
    );
    write(
      ".kb/requirements/a-no-frontmatter.md",
      `plain text\n---\nid: ${discountId}\nsemantic_text: Not frontmatter.\n---\n`,
    );
    write(
      ".kb/requirements/nested/discount-policy.md",
      `---\nid: ${discountId}\ntitle: Discount policy\ntype: req\nstatus: open\nsemantic_text: ${discountStatement}\n---\n\n${discountStatement}\n`,
    );
    save(
      assumption({
        requirementId: discountId,
        statementHash: firmEditStatementHash(discountStatement),
      }),
    );
    expect(openAssumptions(root).map((each) => each.requirementId)).toEqual([
      discountId,
    ]);
    // Superseding via another non-matching filename closes the assumption.
    write(
      ".kb/requirements/nested/discount-policy-v2.md",
      `---\nid: ${discountId}-v2\ntitle: Discount policy v2\ntype: req\nstatus: open\nlinks:\n  - type: supersedes\n    target: ${discountId}\n---\n\nDiscounts must never exceed 60 percent.\n`,
    );
    expect(openAssumptions(root)).toEqual([]);
    // Removing the superseding file reopens it, and retiring the original closes it.
    unlinkSync(
      path.join(root, ".kb/requirements/nested/discount-policy-v2.md"),
    );
    expect(openAssumptions(root).map((each) => each.requirementId)).toEqual([
      discountId,
    ]);
    write(
      ".kb/requirements/nested/discount-policy.md",
      `---\nid: ${discountId}\ntitle: Discount policy\ntype: req\nstatus: deprecated\nsemantic_text: ${discountStatement}\n---\n\n${discountStatement}\n`,
    );
    expect(openAssumptions(root)).toEqual([]);
  });

  test("the line names the code and how to undo uncommitted work", () => {
    const record = assumption({
      sourceFile: "src/serve.ts",
      symbol: "serve",
      behaviourCommit: "abc1234",
    });
    expect(assumptionRollbackText(record)).toBe("undo the uncommitted edit");
    expect(describeAssumption(record)).toContain(
      "serve in src/serve.ts (code from abc1234).",
    );
    expect(
      describeAssumption({ ...record, behaviourSubject: "stop XSS" }),
    ).toContain('(code from abc1234 "stop XSS")');
  });
});

describe("the pull request gate", () => {
  test("knows the calls that open a pull request or mark one ready", () => {
    expect(
      parseAssumption(
        serializeAssumption(assumption({ requirementId: "xREQ-1" })),
      ),
    ).toBeUndefined();
    expect(
      parseAssumption(
        serializeAssumption(assumption({ requirementId: "REQ-1!" })),
      ),
    ).toBeUndefined();
    for (const [tool, input] of [
      ["Bash", { command: "gh pr create --fill" }],
      ["run_command", { CommandLine: "gh pr ready 4" }],
      ["create_pull_request", {}],
      ["mark_pull_request_ready", {}],
      ["mark_pull_request_ready_for_review", {}],
      ["mcp__github__create_pull_request", {}],
      ["mcp__github__update_pull_request", { draft: false }],
      [
        "call_mcp_tool",
        { ToolName: "create_pull_request", Arguments: { title: "t" } },
      ],
      [
        undefined,
        { toolName: "update_pull_request", arguments: { draft: false } },
      ],
    ] as const)
      expect([tool, toolOpensPullRequest(tool, input)]).toEqual([tool, true]);
    for (const [tool, input] of [
      ["Bash", { command: "gh pr view 4" }],
      ["xcreate_pull_request", {}],
      ["create_pull_request_x", {}],
      ["update_pull_request_x", { draft: false }],
      ["mcp__github__update_pull_request", { draft: true }],
      ["Read", undefined],
      [undefined, { note: 1 }],
    ] as const)
      expect([tool, toolOpensPullRequest(tool, input)]).toEqual([tool, false]);
  });

  test("refuses only while an assumption is open", () => {
    const call = { command: "gh pr create" };
    expect(pullRequestRefusal(root, "Bash", call)).toBeUndefined();
    save(assumption());
    const refused = pullRequestRefusal(root, "Bash", call);
    expect(refused).toContain("has not answered an assumption");
    expect(refused).toContain(ASSUMPTION_ANSWER_STEPS);
    save(
      assumption({ kind: "level", change: { from: "remember", to: "test" } }),
    );
    expect(pullRequestRefusal(root, "Bash", call)).toContain(
      "has not answered 2 assumptions",
    );
    expect(pullRequestRefusal(root, "Bash", { command: "ls" })).toBeUndefined();
  });
});

describe("firmEditAssumed", () => {
  const at = Date.parse("2026-01-01T00:00:00.000Z");
  const reviewed = (asked: number | undefined, title = "serve") =>
    firmEditAssumed(root, "src/serve.ts", () => asked)(ID, { title });

  beforeEach(() => {
    save(
      assumption({
        kind: "rule_change",
        sourceFile: "src/serve.ts",
        symbol: "serve",
      }),
    );
  });

  test("an assumption recorded at or after the ask covers the symbol", () => {
    expect(reviewed(at)).toBe(true);
    expect(reviewed(at - 1)).toBe(true);
  });

  test("one about another file or requirement does not cover it", () => {
    const covers = firmEditAssumed(root, "src/other.ts", () => at);
    expect(covers(ID, { title: "serve" })).toBe(false);
    expect(
      firmEditAssumed(
        root,
        "src/serve.ts",
        () => at,
      )("REQ-other", {
        title: "serve",
      }),
    ).toBe(false);
  });

  test("an earlier one, another symbol, or no ask does not", () => {
    expect(reviewed(at + 1)).toBe(false);
    expect(reviewed(at, "other")).toBe(false);
    expect(reviewed(undefined)).toBe(false);
  });

  test("an answered assumption no longer covers it", () => {
    save(
      assumption({
        kind: "rule_change",
        sourceFile: "src/serve.ts",
        symbol: "serve",
        confirmed: {
          quote: "Keep it.",
          recordedAt: "2026-01-02T00:00:00.000Z",
        },
      }),
    );
    expect(reviewed(at)).toBe(false);
  });
});
