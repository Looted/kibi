import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  assumptionPath,
  parseAssumption,
  serializeAssumption,
} from "../src/assumptions.js";
import { commandOpensPullRequest } from "../src/bash-command.js";
import {
  codeContradictionPath,
  serializeCodeContradiction,
} from "../src/code-contradictions.js";
import {
  codeOriginOf,
  contradictedCodeNote,
  describeCodeOrigin,
  editTouchesStatement,
} from "../src/code-drift.js";
import {
  claimStopDecisionNote,
  markDecisionFlag,
} from "../src/decision-guard.js";
import { firmEditStatementHash } from "../src/firm-edit-review.js";
import {
  codePredatingRecord,
  readEntitySummary,
} from "../src/knowledge-index.js";

const ID = "REQ-inline";
const STATEMENT = "A document file must be served inline to the browser.";
const SERVE = (disposition: string) =>
  `export function serveDocument(name: string): string {\n  return \`${disposition}; filename=\${name}\`;\n}\n`;

let root: string;
let behaviour: string;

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

const record = {
  version: 1 as const,
  kind: "code_contradiction",
  requirementId: ID,
  statementHash: firmEditStatementHash(STATEMENT),
  question: "Stay attachments?",
  recommendation: "Yes.",
  rollback: [],
  recordedAt: "2026-01-01",
  sourceFile: "src/serve.ts",
  symbol: "serveDocument",
  behaviourCommit: "abc1234",
  side: "keep_code" as const,
};

beforeAll(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-reading-"));
  git("init", "-q");
  git("config", "user.email", "t@example.com");
  git("config", "user.name", "t");
  write("src/serve.ts", SERVE("inline"));
  commit("feat: serve documents inline");
  write("src/serve.ts", SERVE("attachment"));
  behaviour = commit("fix: serve documents as attachments");
  write(".kb/manifest.json", "{}\n");
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
  write(
    ".kb/symbols.yaml",
    `symbols:\n  - id: SYM-serve-document\n    title: serveDocument\n    sourceFile: src/serve.ts\n    relationships:\n      - type: implements\n        target: ${ID}\n`,
  );
  commit("docs: record the inline rule");
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("code older than a firm record", () => {
  test("is found with the commit that gave it its behaviour", () => {
    const summary = readEntitySummary(root, ID, { doubt: true });
    expect(codePredatingRecord(root, summary)?.commit).toBe(behaviour);
    expect(
      codePredatingRecord(root, { ...summary, id: "ADR-1" }),
    ).toBeUndefined();
    const origin = codeOriginOf(root, "src/serve.ts", [], STATEMENT);
    expect(describeCodeOrigin(origin as NonNullable<typeof origin>)).toContain(
      behaviour,
    );
    expect(codeOriginOf(root, " ", [], STATEMENT)).toBeUndefined();
    const code = { requirementId: ID, startLine: 1, endLine: 3 };
    expect(
      contradictedCodeNote(root, { ...code, sourceFile: "src/serve.ts" }),
    ).toContain(behaviour);
    expect(
      contradictedCodeNote(root, { ...code, sourceFile: "src/none.ts" }),
    ).toBe("");
  });

  test("an edit touches the rule when a changed code line names it", () => {
    expect(
      editTouchesStatement("const a = 1;", "const b = 2;", STATEMENT),
    ).toBe(false);
    expect(
      editTouchesStatement("const a = 1;", "const document = 1;", STATEMENT),
    ).toBe(true);
    expect(
      editTouchesStatement(
        "const document = 1;",
        "// served\nconst document = 1;",
        STATEMENT,
      ),
    ).toBe(false);
    expect(
      editTouchesStatement(SERVE("attachment"), SERVE("inline"), STATEMENT),
    ).toBe(true);
  });
});

describe("the stop while a choice is open", () => {
  const session = (sessionId: string) => ({
    stateDir: path.join(root, ".kb/recovery/state"),
    sessionId,
  });

  test("names a contradiction with no assumption, then the assumption", () => {
    expect(claimStopDecisionNote(session("none"), root)).toBeUndefined();
    write(
      codeContradictionPath(ID, "src/serve.ts", "serveDocument") as string,
      serializeCodeContradiction({
        version: 1,
        requirementId: ID,
        statementHash: firmEditStatementHash(STATEMENT),
        sourceFile: "src/serve.ts",
        symbol: "serveDocument",
        startLine: 1,
        endLine: 3,
        note: "Attachment.",
        codeHash: "sha256:x",
        recordedAt: "2026-01-01",
      }),
    );
    expect(claimStopDecisionNote(session("a"), root)).toContain(
      "recorded as contradicting it",
    );
    // An assumption about something else of the requirement does not answer it.
    const other = { ...record, kind: "rule_change", question: "Widen it?" };
    const otherFile = assumptionPath(
      ID,
      other.kind,
      other.sourceFile,
      other.symbol,
    ) as string;
    write(otherFile, serializeAssumption(other));
    const both = claimStopDecisionNote(session("other"), root);
    expect(both).toContain("Widen it?");
    expect(both).toContain(`${ID}: the code is recorded as contradicting it`);
    rmSync(path.join(root, otherFile));
    write(
      assumptionPath(
        ID,
        record.kind,
        record.sourceFile,
        record.symbol,
      ) as string,
      serializeAssumption(record),
    );
    const answered = claimStopDecisionNote(session("b"), root);
    expect(answered).toContain("Stay attachments?");
    expect(answered).not.toContain("recorded as contradicting");
    expect(claimStopDecisionNote(session("b"), root)).toBeUndefined();
  });

  test("a whole code contradiction assumption is read", () => {
    expect(parseAssumption(serializeAssumption(record))).toEqual(record);
    expect(
      parseAssumption(JSON.stringify({ ...record, side: "other" })),
    ).toBeUndefined();
  });
});

describe("the stop with nothing open", () => {
  test("asks for the signoff view once after a requirement is written", () => {
    const bare = mkdtempSync(path.join(tmpdir(), "kibi-stop-signoff-"));
    const session = { stateDir: path.join(bare, "state"), sessionId: "w" };
    try {
      expect(claimStopDecisionNote(session, bare)).toBeUndefined();
      markDecisionFlag(session, "requirement-recorded");
      expect(claimStopDecisionNote(session, bare)).toContain("kibi signoff");
      expect(claimStopDecisionNote(session, bare)).toBeUndefined();
    } finally {
      rmSync(bare, { recursive: true, force: true });
    }
  });
});

describe("gh api calls that open a pull request or mark one ready", () => {
  test("are told from the ones that only read or edit", () => {
    for (const command of [
      "gh api repos/o/r/pulls -f title=x",
      "gh api -X POST /repos/o/r/pulls --input body.json",
      "gh api -X PATCH repos/o/r/pulls/4 -F draft=false",
      "gh api graphql -f query='mutation { createPullRequest }'",
      "bash -c 'gh pr create --fill'",
      "gh -R o/r pr ready 4",
    ])
      expect([command, commandOpensPullRequest(command)]).toEqual([
        command,
        true,
      ]);
    for (const command of [
      "gh api repos/o/r/pulls",
      "gh api repos/o/r/pulls/4",
      "gh api repos/o/r/issues -f title=x",
      "gh api -X PATCH repos/o/r/pulls/4 -f title=x",
      "gh pr ready 4 --undo",
      "echo 'gh pr create'",
      "gh issue create",
    ])
      expect([command, commandOpensPullRequest(command)]).toEqual([
        command,
        false,
      ]);
  });
});
