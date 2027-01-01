import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readdirSync,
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
  type CodeContradiction,
  codeContradictionPath,
  parseCodeContradiction,
  serializeCodeContradiction,
} from "../src/code-contradictions.js";
import {
  contradictedCodeNote,
  editTouchesStatement,
} from "../src/code-drift.js";
import {
  awaitsPerson,
  claimDecisionFlag,
  claimStopDecisionNote,
  claimWaitingNote,
  describeContradiction,
  firmStatementLines,
  waitingContradictions,
} from "../src/decision-guard.js";
import {
  firmEditReceiptPath,
  firmEditStatementHash,
} from "../src/firm-edit-review.js";
import { readEntitySummary } from "../src/knowledge-index.js";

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
  extra: Partial<CodeContradiction> = {},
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

describe("a contradiction record", () => {
  test("is refused when its question or commit is not text", () => {
    const record = {
      version: 1,
      requirementId: ID,
      sourceFile: "src/serve.ts",
      symbol: "serve",
      note: "Attachment.",
      statementHash: "sha256:a",
      codeHash: "sha256:b",
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-01-01",
    } as const;
    const asked = { ...record, conflictQuestion: "Which?" };
    expect(parseCodeContradiction(serializeCodeContradiction(asked))).toEqual(
      asked,
    );
    for (const field of ["conflictQuestion", "behaviourSubject"])
      expect(
        parseCodeContradiction(JSON.stringify({ ...record, [field]: 7 })),
      ).toBeUndefined();
  });

  test("keeps a commit only when it is an object id, as Git reads it", () => {
    const record = {
      version: 1,
      requirementId: ID,
      sourceFile: "src/serve.ts",
      symbol: "serve",
      note: "Attachment.",
      statementHash: "sha256:a",
      codeHash: "sha256:b",
      startLine: 1,
      endLine: 3,
      recordedAt: "2026-01-01",
    } as const;
    const read = (behaviourCommit: unknown) =>
      parseCodeContradiction(
        JSON.stringify({
          ...record,
          behaviourCommit,
          behaviourSubject: "fix: attach",
        }),
      );
    for (const commit of ["abc1", "ABC1234", "0".repeat(64)])
      expect(read(commit)).toEqual({
        ...record,
        behaviourCommit: commit,
        behaviourSubject: "fix: attach",
      });
    for (const commit of [
      "--output=pwned",
      "-abc1234",
      "abc1234..HEAD",
      "abc1234 ",
      "HEAD",
      "abc",
      "0".repeat(65),
      7,
      ["abc1234"],
    ])
      expect(read(commit)).toStrictEqual({ ...record });
  });
});

describe("an assumption record", () => {
  test("is refused when any part is missing or of another kind", () => {
    expect(parseAssumption(JSON.stringify(conflict))).toEqual(conflict);
    expect(
      parseAssumption(JSON.stringify({ ...conflict, side: "make_change" })),
    ).toBeDefined();
    // Contradicted code in no commit has no commit behind it to name.
    const { behaviourCommit: _none, ...uncommitted } = conflict;
    expect(
      parseAssumption(JSON.stringify({ ...uncommitted, side: "keep_code" })),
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
    expect(assumptionRollbackText(assumption({ rollback: ["a1", "b2"] }))).toBe(
      "Kibi cannot tell which commits are the work, so it names none",
    );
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
  // Each contradiction's own line: where, the commit behind it, the note.
  const lines = (...ids: string[]) =>
    ids.map((id) => expect.stringContaining(`- ${id}: serve in src/serve.ts`));
  const assumedLines = () => [
    "End your final message with each assumption: the question, what you recommend and did, and how to roll it back. No pull request opens until they answer.",
    ...openAssumptions(root).map((each) => `- ${describeAssumption(each)}`),
  ];

  test("speak of contradictions, assumptions, or both", () => {
    requirement(OTHER);
    contradict(ID, "serve");
    const said = (sessionId: string) =>
      claimWaitingNote(session(sessionId), root)?.split("\n");
    expect(said("one")).toEqual([HEAD, unassumed(ID, "it"), ...lines(ID)]);
    contradict(OTHER, "serve");
    expect(said("two")).toEqual([
      HEAD,
      unassumed(`${ID}, ${OTHER}`, "them"),
      ...lines(ID, OTHER),
    ]);
    save(conflict);
    expect(said("mixed")).toEqual([
      HEAD,
      ...assumedLines(),
      unassumed(OTHER, "it"),
      ...lines(OTHER),
    ]);
    contradict(OTHER, "serve", {
      confirmed: { quote: "Keep.", recordedAt: "2026-01-02" },
    });
    const only = session("only");
    expect(claimWaitingNote(only, root)).toBe(
      [HEAD, ...assumedLines()].join("\n"),
    );
    expect(claimWaitingNote(only, root)).toBeUndefined();
    // The signoff view is never asked for while a choice waits.
    expect(claimStopDecisionNote(only, root)).toBeUndefined();
    // Said again beside whatever else a stop says.
    expect(claimWaitingNote(only, root, true)).toBe(
      [HEAD, ...assumedLines()].join("\n"),
    );
    // Without a state directory nothing can be remembered, so nothing is said.
    expect(
      claimWaitingNote({ ...session("nowhere"), stateDir: "" }, root),
    ).toBeUndefined();
    // The session keeps its other flags apart from that one.
    expect(claimDecisionFlag(only, "requirement-recorded")).toBe(true);
    // Though the session now has a requirement to show, not while one waits.
    expect(claimStopDecisionNote(only, root)).toBeUndefined();
  });

  test("ask about each contradicted symbol until its own answer", () => {
    contradict(ID, "serve", {
      conflictQuestion: "Inline or\n  attached?",
      behaviourCommit: "abc1234",
      behaviourSubject: "fix: attach",
    });
    contradict(ID, "send", { behaviourCommit: "def5678" });
    // With no assumption at all, an open contradiction alone waits for the
    // person, so the stop asks for no signoff view though one is due.
    expect(awaitsPerson(root)).toBe(true);
    const due = session("due");
    expect(claimDecisionFlag(due, "requirement-recorded")).toBe(true);
    expect(claimStopDecisionNote(due, root)).toBeUndefined();
    // An assumption about an edit of that code answers no contradiction.
    save(assumption({ sourceFile: "src/serve.ts", symbol: "send" }));
    expect(waitingContradictions(root, openAssumptions(root))).toHaveLength(2);
    // Nor does one about the same symbol in another file.
    save({ ...conflict, sourceFile: "src/other.ts", symbol: "send" });
    expect(waitingContradictions(root, openAssumptions(root))).toHaveLength(2);
    // An assumption about one symbol leaves the other one waiting.
    save(conflict);
    expect(
      waitingContradictions(root, openAssumptions(root)).map(
        (record) => record.symbol,
      ),
    ).toEqual(["send"]);
    const note = claimWaitingNote(session("asked"), root) as string;
    expect(note).toContain(
      `- ${ID}: send in src/serve.ts (contradicted behaviour from def5678 ""): Attachment.`,
    );
    expect(claimWaitingNote(session("asked"), root)).toBeUndefined();
    const second = waitingContradictions(root, [])[1] as CodeContradiction;
    expect(describeContradiction(root, second)).toContain(
      "(question for the person: Inline or attached?)",
    );
    // A superseded requirement leaves nothing to ask.
    requirement(OTHER);
    write(
      `.kb/requirements/${OTHER}.md`,
      `---\nid: ${OTHER}\ntitle: New\ntype: req\nstatus: open\nlinks:\n  - type: supersedes\n    target: ${ID}\n---\n`,
    );
    expect(waitingContradictions(root, [])).toEqual([]);
    expect(awaitsPerson(root)).toBe(false);
    expect(claimWaitingNote(session("after"), root)).toBeUndefined();
  });

  test("say the choices again when a question changes, not otherwise", () => {
    const asked = session("changes");
    const said = () => claimWaitingNote(asked, root);
    const marker = () =>
      readdirSync(path.join(root, ".kb/recovery/state"), {
        recursive: true,
      }).filter((name) => String(name).endsWith("waiting-said"));
    mkdirSync(path.join(root, ".kb/recovery/state"), { recursive: true });
    // Nothing is open, so nothing is said or remembered.
    expect(said()).toBeUndefined();
    expect(marker()).toEqual([]);
    contradict(ID, "serve", { conflictQuestion: "Inline or attached?" });
    expect(said()).toContain("Inline or attached?");
    expect(said()).toBeUndefined();
    contradict(ID, "serve", { conflictQuestion: "Keep it inline?" });
    expect(said()).toContain("Keep it inline?");
    save(conflict);
    expect(said()).toContain(conflict.question);
    save({ ...conflict, question: "Attach every document?" });
    expect(said()).toContain("Attach every document?");
    // Every choice answered: nothing to say, and a choice opened again is said.
    rmSync(path.join(root, ".kb"), { recursive: true, force: true });
    mkdirSync(path.join(root, ".kb/recovery/state"), { recursive: true });
    requirement(ID);
    contradict(ID, "serve", { conflictQuestion: "Keep it inline?" });
    expect(said()).toContain("Keep it inline?");
    contradict(ID, "serve", {
      confirmed: { quote: "Keep.", recordedAt: "2026-01-02" },
    });
    expect(said()).toBeUndefined();
    contradict(ID, "serve", { conflictQuestion: "Keep it inline?" });
    expect(said()).toContain("Keep it inline?");
  });

  test("say nothing that cannot be remembered", () => {
    contradict(ID, "serve");
    write("state-file", "");
    expect(
      claimWaitingNote(
        { stateDir: path.join(root, "state-file"), sessionId: "s" },
        root,
      ),
    ).toBeUndefined();
  });

  test("words a contradiction with its commit, note and question", () => {
    write("src/serve.ts", "attach\n");
    const made = commit("fix: attach");
    contradict(ID, "serve", {
      note: "  Sends\n\n  attachment.  ",
      conflictQuestion: "  Inline  or\n attached?  ",
      behaviourCommit: made,
      behaviourSubject: "fix: attach",
    });
    const [record] = waitingContradictions(root, []) as [CodeContradiction];
    const asked = " (question for the person: Inline or attached?)";
    const note = ` (current behaviour from ${made} "fix: attach")`;
    expect(describeContradiction(root, record)).toBe(
      `${ID}: serve in src/serve.ts${note}: Sends attachment.${asked}`,
    );
    expect(readEntitySummary(root, ID).contradicted).toEqual({
      symbol: "serve",
      sourceFile: "src/serve.ts",
      note: "  Sends\n\n  attachment.  ",
      conflictQuestion: "  Inline  or\n attached?  ",
      madeBy: note,
    });
    // A commit elsewhere leaves it current; one to the file does not.
    write("src/other.ts", "x\n");
    commit("elsewhere");
    expect(contradictedCodeNote(root, record)).toBe(note);
    write("src/serve.ts", "inline\n");
    commit("fix: inline");
    expect(contradictedCodeNote(root, record)).toBe(
      ` (contradicted behaviour from ${made} "fix: attach")`,
    );
    expect(
      contradictedCodeNote(root, { ...record, behaviourSubject: undefined }),
    ).toBe(` (contradicted behaviour from ${made} "")`);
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
