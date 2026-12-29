/**
 * The assumptions that no contradiction raises: a changed verdict, a moved
 * Kibi level, a lowered evidence floor and a firm rule the agent would
 * supersede.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type Assumption,
  assumedMove,
  assumptionApproved,
  assumptionFile,
  assumptionPath,
  assumptionSubject,
  assumptionUnanswered,
  assumptionWaiting,
  openAssumptions,
  parseAssumption,
  serializeAssumption,
} from "../src/assumptions.js";
import {
  parseDecisionApproval,
  readApprovals,
  readWorkspaceApprovals,
} from "../src/decision-approvals.js";
import { firmEditStatementHash } from "../src/firm-edit-review.js";

const ID = "REQ-inline";
const STATEMENT = "A document file must be served inline.";
const HASH = firmEditStatementHash(STATEMENT);

let root: string;

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function requirement(floor: string): void {
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nrequired_evidence: ${floor}\nsemantic_text: ${STATEMENT}\n---\n\n${STATEMENT}\n`,
  );
}

const level = (kibi: string) =>
  write("package.json", `${JSON.stringify({ kibi: { level: kibi } })}\n`);

function assumption(extra: Partial<Assumption>): Assumption {
  return {
    version: 1,
    kind: "level",
    question: "Which?",
    recommendation: "This one.",
    rollback: [],
    recordedAt: "2026-01-01T00:00:00.000Z",
    ...extra,
  };
}

const moved = assumption({ change: { from: "test", to: "remember" } });
const lowered = assumption({
  kind: "evidence",
  requirementId: ID,
  statementHash: HASH,
  change: { from: "tested", to: "asserted" },
});
const superseding = assumption({
  kind: "supersede",
  requirementId: ID,
  statementHash: HASH,
  change: { proposedStatement: "A document file is an attachment." },
});

const save = (record: Assumption) =>
  write(assumptionFile(record), serializeAssumption(record));
const open = () => openAssumptions(root).map((each) => each.kind);

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-kinds-"));
  requirement("tested");
  level("test");
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

describe("where each kind is kept", () => {
  test("a level move has no requirement and is named by its move", () => {
    expect(assumptionFile(moved)).toStartWith(".kb/assumptions/_level/");
    expect(
      assumptionPath(undefined, "level", "", "", {
        from: "remember",
        to: "test",
      }),
    ).not.toBe(assumptionFile(moved));
    expect(assumptionPath(undefined, "level")).toBeUndefined();
    expect(assumptionPath(undefined, "supersede")).toBeUndefined();
  });

  test("a rule change and a contradiction of one symbol do not share a file", () => {
    expect(assumptionPath(ID, "rule_change", "src/a.ts", "a")).not.toBe(
      assumptionPath(ID, "code_contradiction", "src/a.ts", "a"),
    );
  });

  test("only a level record may name no requirement", () => {
    const parsed = (record: Assumption) =>
      parseAssumption(serializeAssumption(record));
    expect(parsed(moved)).toEqual(moved);
    expect(parsed(superseding)).toEqual(superseding);
    expect(parsed(assumption({}))).toBeUndefined();
    expect(parsed(assumption({ kind: "evidence" }))).toBeUndefined();
    expect(assumedMove(moved)).toEqual({ from: "test", to: "remember" });
    expect(assumedMove(superseding)).toBeUndefined();
  });

  test("names what each changes", () => {
    expect(assumptionSubject(moved)).toContain("remember");
    expect(assumptionSubject(lowered)).toContain("asserted");
    expect(assumptionSubject(superseding)).toContain(ID);
  });
});

describe("what keeps each kind open", () => {
  test("a level move waits until the level is back or approved", () => {
    save(moved);
    // The level is still the one before the move: nothing to decide.
    expect(open()).toEqual([]);
    level("remember");
    expect(open()).toEqual(["level"]);
    write(
      ".kb/decision-approvals/level.json",
      `${JSON.stringify({ version: 1, kind: "level", from: "test", to: "remember", approvedBy: "Ann", ref: "yes", recordedAt: "2026-01-02T00:00:00.000Z" })}\n`,
    );
    expect(assumptionApproved(moved, readWorkspaceApprovals(root))).toBe(true);
    expect(open()).toEqual([]);
  });

  test("a lowered floor waits until the floor is as high again", () => {
    save(lowered);
    expect(open()).toEqual([]);
    requirement("asserted");
    expect(open()).toEqual(["evidence"]);
    expect(assumptionApproved(lowered, [])).toBe(false);
    expect(assumptionApproved(superseding, [])).toBe(false);
  });

  test("only a firm superseding requirement closes a lowered floor", () => {
    save(lowered);
    requirement("asserted");
    const supersede = (firmness: string) => {
      write(
        ".kb/requirements/REQ-new.md",
        `---\nid: REQ-new\ntitle: New\ntype: req\nstatus: open\nfirmness: ${firmness}\n---\n\nNew.\n`,
      );
      write(
        ".kb/relationships/00.yaml",
        `relationships:\n  - id: rel-1\n    type: supersedes\n    from: REQ-new\n    to: ${ID}\n    created_at: 2026-01-01T00:00:00.000Z\n    created_by: t\n    source: t\n`,
      );
    };
    supersede("default");
    expect(open()).toEqual(["evidence"]);
    supersede("firm");
    expect(open()).toEqual([]);
  });

  test("a move is not answered by rewording the rule; a proposal is", () => {
    expect(assumptionUnanswered(lowered, "Other words.", "REQ-new")).toBe(true);
    expect(assumptionUnanswered(superseding, STATEMENT, undefined)).toBe(true);
    expect(assumptionUnanswered(superseding, "Other words.", undefined)).toBe(
      false,
    );
    expect(assumptionUnanswered(superseding, STATEMENT, "REQ-new")).toBe(false);
    save(superseding);
    expect(open()).toEqual(["supersede"]);
  });
});

describe("approval records", () => {
  const approval = {
    version: 1,
    kind: "evidence",
    requirementId: ID,
    from: "tested",
    to: "asserted",
    approvedBy: "Ada",
    ref: "yes, lower it",
    recordedAt: "2026-01-02T00:00:00.000Z",
  };
  const file = `.kb/decision-approvals/${ID}.json`;

  test("only a well-formed approval is read", () => {
    expect(parseDecisionApproval(JSON.stringify(approval))).toEqual(
      approval as never,
    );
    for (const bad of [
      undefined,
      "{",
      "null",
      "[]",
      JSON.stringify({ ...approval, ref: " " }),
      JSON.stringify({ ...approval, requirementId: "nope" }),
      JSON.stringify({ ...approval, kind: "other" }),
    ])
      expect(parseDecisionApproval(bad)).toBeUndefined();
    expect(
      readApprovals(["b.txt", "a.json"], () => JSON.stringify(approval)),
    ).toHaveLength(1);
  });

  test("an approval in the workspace answers the record it matches", () => {
    expect(readWorkspaceApprovals(root)).toEqual([]);
    requirement("asserted");
    expect(assumptionWaiting(root, lowered)).toBe(true);
    write(file, JSON.stringify(approval));
    mkdirSync(path.join(root, ".kb/decision-approvals/folder.json"));
    expect(readWorkspaceApprovals(root)).toHaveLength(1);
    expect(assumptionWaiting(root, lowered)).toBe(false);
  });
});
