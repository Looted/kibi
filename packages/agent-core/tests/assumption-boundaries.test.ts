/**
 * The exact record each reader accepts, the exact file each record is kept in,
 * and the values that keep or close an assumption.
 */
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type Assumption,
  EVIDENCE_KIND,
  LEVEL_KIND,
  RULE_CHANGE_KIND,
  SUPERSEDE_KIND,
  assumedMove,
  assumptionApproved,
  assumptionFile,
  assumptionPath,
  assumptionSubject,
  assumptionUnanswered,
  openAssumptions,
  parseAssumption,
  serializeAssumption,
} from "../src/assumptions.js";
import type { DecisionApproval } from "../src/decision-approvals.js";
import {
  firmEditReceiptPath,
  firmEditStatementHash,
} from "../src/firm-edit-review.js";
import { currentEvidenceFloor } from "../src/level-guard.js";

const ID = "REQ-inline";
const HASH = firmEditStatementHash("A document file must be served inline.");

let root: string;

function write(file: string, text: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), text);
}

function assumption(extra: Partial<Assumption> = {}): Assumption {
  return {
    version: 1,
    kind: "rule_change",
    requirementId: ID,
    statementHash: HASH,
    question: "Which?",
    recommendation: "This one.",
    rollback: [],
    recordedAt: "2026-01-01T00:00:00.000Z",
    ...extra,
  };
}

const open = () => openAssumptions(root).map((each) => each.kind);
const save = (record: Assumption) =>
  write(assumptionFile(record), serializeAssumption(record));
const read = (record: object) => parseAssumption(JSON.stringify(record));

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), "kibi-assumption-bounds-"));
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

test("the kinds are the words written into a record", () => {
  expect([LEVEL_KIND, EVIDENCE_KIND]).toEqual(["level", "evidence"]);
  expect([RULE_CHANGE_KIND, SUPERSEDE_KIND]).toEqual([
    "rule_change",
    "supersede",
  ]);
});

describe("the move a record names", () => {
  test("needs both ends", () => {
    expect(assumedMove({ change: { from: "a", to: "b" } })).toEqual({
      from: "a",
      to: "b",
    });
    expect(assumedMove({ change: { from: "a" } })).toBeUndefined();
    expect(assumedMove({ change: { to: "b" } })).toBeUndefined();
    expect(assumedMove({})).toBeUndefined();
  });
});

describe("where a record is kept", () => {
  const file = (name: string, symbol: string) =>
    `.kb/assumptions/${ID}/${path.basename(
      firmEditReceiptPath(ID, name, symbol) as string,
    )}`;

  test("a level move is filed by a hash of both ends", () => {
    const hash = createHash("sha256")
      .update("test\0remember")
      .digest("hex")
      .slice(0, 32);
    expect(
      assumptionPath(undefined, "level", "", "", {
        from: "test",
        to: "remember",
      }),
    ).toBe(`.kb/assumptions/_level/${hash}.json`);
    expect(assumptionPath(undefined, "level")).toBeUndefined();
  });

  test("a contradiction is filed by its symbol, another kind apart from it", () => {
    expect(assumptionPath(ID, "code_contradiction", "src/a.ts", "f")).toBe(
      file("src/a.ts", "f"),
    );
    expect(assumptionPath(ID, "rule_change", "src/a.ts", "f")).toBe(
      file("rule_change:src/a.ts", "f"),
    );
    expect(assumptionPath(ID, "rule_change")).toBe(
      file("rule_change", "rule_change"),
    );
    expect(assumptionPath(ID, "code_contradiction")).toBe(
      file("code_contradiction", "code_contradiction"),
    );
    expect(assumptionPath(undefined, "rule_change")).toBeUndefined();
  });
});

describe("what is read as a record", () => {
  test("another version, or a kind that names nothing, is not one", () => {
    expect(read(assumption())).toBeDefined();
    expect(read({ ...assumption(), version: 2 })).toBeUndefined();
    expect(read({ ...assumption(), kind: "" })).toBeUndefined();
  });

  test("a record about a requirement names it and its statement", () => {
    for (const part of [
      { requirementId: "" },
      { requirementId: "ADR-inline" },
      { statementHash: "" },
    ])
      expect(read({ ...assumption(), ...part })).toBeUndefined();
  });
});

describe("what answers a record", () => {
  test("a move waits only for the person, whatever the requirement says", () => {
    for (const kind of ["level", "evidence"]) {
      const record = assumption({ kind });
      expect(assumptionUnanswered(record, undefined, "REQ-next")).toBe(true);
      expect(
        assumptionUnanswered(
          { ...record, confirmed: { quote: "yes", recordedAt: "2026-01-02" } },
          undefined,
          undefined,
        ),
      ).toBe(false);
    }
  });

  test("only an approval of a level or evidence move approves a record", () => {
    const approvals = (kind: string, extra: object = {}) =>
      [{ kind, ...extra }] as unknown as DecisionApproval[];
    const move = { from: "a", to: "b" };
    expect(
      assumptionApproved(
        assumption({ kind: "level", change: move }),
        approvals("level", move),
      ),
    ).toBe(true);
    expect(
      assumptionApproved(
        assumption({ kind: "supersede", change: move }),
        approvals("supersede", move),
      ),
    ).toBe(false);
    expect(
      assumptionApproved(assumption({ kind: "level" }), approvals("level")),
    ).toBe(false);
  });

  test("a lowered floor with no move to compare stays open", () => {
    write(
      `.kb/requirements/${ID}.md`,
      `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nrequired_evidence: proved\n---\n\nText.\n`,
    );
    save(
      assumption({
        kind: "evidence",
        statementHash: firmEditStatementHash("Text."),
      }),
    );
    expect(open()).toEqual(["evidence"]);
  });

  test("a lowered floor stays open while the requirement shows no floor", () => {
    save(
      assumption({ kind: "evidence", change: { from: "none", to: "less" } }),
    );
    expect(open()).toEqual(["evidence"]);
  });

  test("another kind that names a move is not closed by any floor", () => {
    write(
      `.kb/requirements/${ID}.md`,
      `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nrequired_evidence: tested\n---\n\nText.\n`,
    );
    save(
      assumption({
        change: { from: "x", to: "y" },
        statementHash: firmEditStatementHash("Text."),
      }),
    );
    expect(open()).toEqual(["rule_change"]);
  });
});

test("a record of another kind that names a move stays open above its floor", () => {
  write(
    `.kb/requirements/${ID}.md`,
    `---\nid: ${ID}\ntitle: Inline\ntype: req\nstatus: open\nrequired_evidence: proved\n---\n\nText.\n`,
  );
  save(
    assumption({
      change: { from: "asserted", to: "unverified" },
      statementHash: firmEditStatementHash("Text."),
    }),
  );
  expect(open()).toEqual(["rule_change"]);
});

test("a requirement with no document has no evidence floor", () => {
  expect(currentEvidenceFloor(root, "REQ-none")).toBeUndefined();
});

describe("what a record is about", () => {
  const move = { from: "tested", to: "asserted" };

  test("a level record with no move is still named", () => {
    expect(assumptionSubject(assumption({ kind: "level" }))).toBe(
      "Kibi level undefined to undefined",
    );
  });

  test("names the move only for an evidence record that has one", () => {
    expect(
      assumptionSubject(assumption({ kind: "evidence", change: move })),
    ).toBe(`${ID} required_evidence tested to asserted`);
    expect(assumptionSubject(assumption({ kind: "evidence" }))).toBe(ID);
    expect(assumptionSubject(assumption({ change: move }))).toBe(
      `${ID} changed by an edit`,
    );
  });

  test("quotes a proposed statement on one line, only for a supersede", () => {
    const change = { proposedStatement: "  Served \n\n as  a file. " };
    expect(assumptionSubject(assumption({ kind: "supersede", change }))).toBe(
      `${ID} proposed as "Served as a file."`,
    );
    expect(assumptionSubject(assumption({ kind: "supersede" }))).toBe(ID);
    expect(assumptionSubject(assumption({ kind: "other", change }))).toBe(ID);
  });
});
