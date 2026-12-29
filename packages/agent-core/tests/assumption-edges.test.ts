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
  assumptionUnanswered,
  describeAssumption,
  openAssumptions,
  parseAssumption,
  pullRequestRefusal,
  readAssumptions,
  serializeAssumption,
  toolOpensPullRequest,
} from "../src/assumptions.js";
import { commandOpensPullRequest } from "../src/bash-command.js";
import {
  codeContradictionPath,
  serializeCodeContradiction,
} from "../src/code-contradictions.js";
import { editTouchesStatement } from "../src/code-drift.js";
import {
  claimDecisionFlag,
  claimStopDecisionNote,
  firmStatementLines,
} from "../src/decision-guard.js";
import {
  firmEditReceiptPath,
  firmEditStatementHash,
} from "../src/firm-edit-review.js";

const ID = "REQ-inline";
const OTHER = "REQ-other";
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
  git("commit", "-q", "--allow-empty", "-m", message);
  return git("rev-parse", "--short", "HEAD");
}

function requirement(id: string, status = "open"): void {
  write(
    `.kb/requirements/${id}.md`,
    `---\nid: ${id}\ntitle: ${id}\ntype: req\nstatus: ${status}\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
}

function assumption(extra: Partial<Assumption> = {}): Assumption {
  return {
    version: 1,
    kind: "rule_change",
    requirementId: ID,
    statementHash: firmEditStatementHash(STATEMENT),
    question: "Stay attachments?",
    recommendation: "Keep them.",
    rollback: [],
    recordedAt: "2026-01-01T00:00:00.000Z",
    ...extra,
  };
}

const conflict = assumption({
  kind: "code_contradiction",
  sourceFile: "src/serve.ts",
  symbol: "serve",
  behaviourCommit: "abc1234",
  behaviourSubject: "fix: attach",
  side: "keep_code",
});

function save(record: Assumption, name?: string): void {
  const file = assumptionPath(
    record.requirementId,
    record.kind,
    record.sourceFile,
    record.symbol,
  ) as string;
  write(
    name ? path.join(path.dirname(file), name) : file,
    serializeAssumption(record),
  );
}

function contradict(
  id: string,
  symbol: string,
  extra: { confirmed?: { quote: string; recordedAt: string } } = {},
): void {
  write(
    codeContradictionPath(id, "src/serve.ts", symbol) as string,
    serializeCodeContradiction({
      version: 1,
      requirementId: id,
      sourceFile: "src/serve.ts",
      symbol,
      note: "Attachment.",
      statementHash: firmEditStatementHash(STATEMENT),
      codeHash: "sha256:x",
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-01-01",
      ...extra,
    }),
  );
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-edges-"));
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  requirement(ID);
  write("src/serve.ts", "old\n");
  commit("first");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("an assumption record", () => {
  test("is refused when any part is missing or of another kind", () => {
    expect(parseAssumption(JSON.stringify(conflict))).toEqual(conflict);
    expect(
      parseAssumption(JSON.stringify({ ...conflict, side: "make_change" })),
    ).toBeDefined();
    const broken: Array<Record<string, unknown>> = [
      { version: 2 },
      { kind: "" },
      { kind: 4 },
      { requirementId: "" },
      { requirementId: "not an id" },
      { statementHash: "" },
      { question: "" },
      { recommendation: "" },
      { recordedAt: 4 },
      { rollback: "abc" },
      { rollback: [""] },
      { symbol: "" },
      { sourceFile: "" },
      { behaviourCommit: "" },
      { side: "other" },
    ];
    for (const part of broken)
      expect([
        part,
        parseAssumption(JSON.stringify({ ...conflict, ...part })),
      ]).toEqual([part, undefined]);
  });

  test("lies where the receipt of its code would, named by its kind without code", () => {
    const named = (file: string, symbol: string) =>
      `.kb/assumptions/${ID}/${path.basename(firmEditReceiptPath(ID, file, symbol) as string)}`;
    expect(assumptionPath(ID, "rule_change")).toBe(
      named("rule_change", "rule_change"),
    );
    expect(assumptionPath(ID, "rule_change", "src/a.ts", "a")).toBe(
      named("rule_change:src/a.ts", "a"),
    );
  });

  test("is read from the .json files alone, and only when whole", () => {
    save(assumption(), "kept.json");
    save(assumption({ question: "A note?" }), "note.txt");
    write(`.kb/assumptions/${ID}/broken.json`, "{}");
    expect(readAssumptions(root)).toEqual([assumption()]);
  });

  test("is listed in the order of its path", () => {
    const names = ["m", "c", "x", "a", "t", "e", "k", "b"];
    for (const name of names)
      save(assumption({ question: `${name}?` }), `${name}.json`);
    expect(readAssumptions(root).map((each) => each.question)).toEqual(
      [...names].sort().map((name) => `${name}?`),
    );
  });

  test("hashes a file's text", () => {
    expect(assumptionFileHash("x")).toBe(
      "sha256:2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881",
    );
  });

  test("is told with its code and commit only where it has them", () => {
    expect(describeAssumption(assumption())).toBe(
      `${ID} changed by an edit. Question: Stay attachments? Recommendation: Keep them. Roll back: ${assumptionRollbackText(assumption())}.`,
    );
    expect(describeAssumption(conflict)).toBe(
      `${ID}, serve in src/serve.ts (code from abc1234 "fix: attach"). Question: Stay attachments? Recommendation: Keep them. Roll back: ${assumptionRollbackText(conflict)}.`,
    );
    expect(
      assumptionRollbackText(assumption({ rollback: ["a1", "b2"] })),
    ).toContain("git revert a1 b2");
  });

  test("stays unanswered only while its rule stands as it was", () => {
    expect(assumptionUnanswered(assumption(), STATEMENT, undefined)).toBe(true);
    expect(assumptionUnanswered(assumption(), STATEMENT, "REQ-new")).toBe(
      false,
    );
    expect(assumptionUnanswered(assumption(), undefined, undefined)).toBe(
      false,
    );
  });
});

describe("reversed work", () => {
  const record = (extra: Partial<Assumption>) =>
    assumption({ sourceFile: "src/serve.ts", symbol: "serve", ...extra });

  test("work that changed nothing is not reversed by the file as it was", () => {
    const hash = assumptionFileHash("old\n");
    expect(
      assumptionReversed(
        root,
        record({ baseFileHash: hash, workFileHash: hash }),
      ),
    ).toBe(false);
  });

  test("needs every commit it names to be reverted", () => {
    write("src/serve.ts", "one\n");
    const one = commit("one");
    write("src/serve.ts", "two\n");
    const two = commit("two");
    git("revert", "--no-edit", two);
    expect(assumptionReversed(root, assumption({ rollback: [two] }))).toBe(
      true,
    );
    expect(assumptionReversed(root, assumption({ rollback: [one, two] }))).toBe(
      false,
    );
  });

  test("a retired requirement closes it", () => {
    save(assumption());
    expect(openAssumptions(root)).toHaveLength(1);
    requirement(ID, "deprecated");
    expect(openAssumptions(root)).toEqual([]);
  });

  test("outside Git the record carries only the commits it names", () => {
    save(assumption({ rollback: [] }));
    rmSync(path.join(root, ".git"), { recursive: true });
    expect(openAssumptions(root)[0]?.rollback).toEqual([]);
  });
});

describe("the pull request refusal", () => {
  test("names each open assumption and what to do", () => {
    save(conflict);
    const call = { command: "gh pr create" };
    const [one] = openAssumptions(root);
    expect(pullRequestRefusal(root, "Bash", call)).toBe(
      `Kibi: no pull request is opened or marked ready while the person has not answered an assumption this change was made on:\n- ${describeAssumption(one as Assumption)}\nPut these to the person and wait. ${ASSUMPTION_ANSWER_STEPS}`,
    );
    save(assumption());
    const two = openAssumptions(root);
    expect(pullRequestRefusal(root, "Bash", call)).toBe(
      `Kibi: no pull request is opened or marked ready while the person has not answered 2 assumptions this change was made on:\n${two.map((each) => `- ${describeAssumption(each)}`).join("\n")}\nPut these to the person and wait. ${ASSUMPTION_ANSWER_STEPS}`,
    );
  });

  test("a tool call with no input opens nothing", () => {
    expect(toolOpensPullRequest("update_pull_request", undefined)).toBe(false);
  });

  test("reads a shell command as gh would", () => {
    const opens = [
      "FOO=1 gh pr create",
      "gh --repo o/r pr create",
      "gh --hostname ghe.test pr create",
      "gh api repos/owner/repo/pulls -f title=x",
      "gh api -XPOST repos/owner/repo/pulls",
      "gh api -X POST repos/owner/repo/pulls",
      "gh api repos/owner/repo/pulls/42 -F draft=false",
      "gh api -X PATCH repos/owner/repo/pulls/42 -F draft=false",
    ];
    for (const command of opens)
      expect([command, commandOpensPullRequest(command)]).toEqual([
        command,
        true,
      ]);
    const others = [
      "FOO=1",
      "hub pr create",
      "gh api repos/owner/repo-fork/pulls",
      "gh api repos/owner/repo/pulls/42/reviews -F draft=false",
      "gh api repos/owner/repo/issues -X PATCH -F draft=false",
      "gh api -X GET repos/owner/repo/pulls/42 -F draft=false",
      "gh api -X DELETE repos/owner/repo/pulls/42 -F draft=false",
    ];
    for (const command of others)
      expect([command, commandOpensPullRequest(command)]).toEqual([
        command,
        false,
      ]);
  });
});

describe("an edit that only renames", () => {
  test("touches no rule, but a line it removes beside the rename does", () => {
    const before = "const document = 1;\nsend(document);";
    expect(
      editTouchesStatement(
        before,
        "const payload = 1;\nsend(payload);",
        STATEMENT,
      ),
    ).toBe(false);
    expect(
      editTouchesStatement(
        "keep(document);\nkeep(document);",
        "keep(document);",
        STATEMENT,
      ),
    ).toBe(true);
  });
});

describe("notes while choices are open", () => {
  const session = (sessionId: string) => ({
    stateDir: path.join(root, ".kb/recovery/state"),
    sessionId,
  });
  const HEAD =
    "Kibi: the person has not decided something this work depends on. Ask for no signoff and offer no one-line approval yet.";
  const unassumed = (ids: string, them: string) =>
    `${ids}: the code is recorded as contradicting ${them}. Record the side you recommend with kb_review_firm_edit verdict "assumption", or end your final message with the question.`;
  const assumedLines = () => [
    "End your final message with each assumption: the question, what you recommend and did, and how to roll it back. No pull request opens until they answer.",
    ...openAssumptions(root).map((each) => `- ${describeAssumption(each)}`),
  ];

  test("speak of contradictions, assumptions, or both", () => {
    requirement(OTHER);
    contradict(ID, "serve");
    expect(claimStopDecisionNote(session("one"), root)).toBe(
      [HEAD, unassumed(ID, "it")].join("\n"),
    );
    contradict(OTHER, "serve");
    expect(claimStopDecisionNote(session("two"), root)).toBe(
      [HEAD, unassumed(`${ID}, ${OTHER}`, "them")].join("\n"),
    );
    save(conflict);
    expect(claimStopDecisionNote(session("mixed"), root)).toBe(
      [HEAD, ...assumedLines(), unassumed(OTHER, "it")].join("\n"),
    );
    contradict(OTHER, "serve", {
      confirmed: { quote: "Keep.", recordedAt: "2026-01-02" },
    });
    const only = session("only");
    expect(claimStopDecisionNote(only, root)).toBe(
      [HEAD, ...assumedLines()].join("\n"),
    );
    expect(claimDecisionFlag(only, "assumption-asked")).toBe(false);
    // The session keeps its other flags apart from that one.
    expect(claimDecisionFlag(only, "requirement-recorded")).toBe(true);
  });

  test("lead the edit note with every requirement in doubt", () => {
    requirement(OTHER);
    contradict(ID, "serve");
    expect(firmStatementLines(root, [ID, OTHER])[0]).toStartWith(
      `First: ${ID} is in doubt`,
    );
    contradict(OTHER, "serve");
    expect(firmStatementLines(root, [ID, OTHER])[0]).toStartWith(
      `First: ${ID}, ${OTHER} are in doubt`,
    );
  });
});
