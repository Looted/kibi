/** Which file is an approval, which decision it answers, and the order read. */
import { expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type DecisionKey,
  approvalMatches,
  parseDecisionApproval,
  readApprovals,
  readWorkspaceApprovals,
} from "../src/decision-approvals.js";

const EVIDENCE = {
  version: 1,
  kind: "evidence",
  requirementId: "REQ-a",
  from: "tested",
  to: "asserted",
  approvedBy: "Ana",
  ref: "yes, lower it",
  recordedAt: "2026-01-01T00:00:00.000Z",
} as const;

const read = (value: unknown) => parseDecisionApproval(JSON.stringify(value));

test("an approval answers only the decision with the same four parts", () => {
  const key: DecisionKey = {
    kind: "evidence",
    requirementId: "REQ-a",
    from: "tested",
    to: "asserted",
  };
  expect(approvalMatches(EVIDENCE, key)).toBe(true);
  for (const other of [
    { kind: "level" },
    { requirementId: "REQ-b" },
    { from: "proven" },
    { to: "unverified" },
  ] as const)
    expect(approvalMatches(EVIDENCE, { ...key, ...other })).toBe(false);
});

test("only a whole approval is one", () => {
  expect(read(EVIDENCE)).toStrictEqual(EVIDENCE);
  expect(parseDecisionApproval(undefined)).toBeUndefined();
  expect(parseDecisionApproval("not json")).toBeUndefined();
  for (const value of [null, "text", 3, []])
    expect(read(value)).toBeUndefined();
  for (const part of [
    { version: 2 },
    { kind: "other" },
    { from: " " },
    { to: "" },
    { approvedBy: 4 },
    { ref: undefined },
    { recordedAt: undefined },
    { requirementId: undefined },
    { requirementId: "XREQ-a" },
    { requirementId: "REQ-a b" },
  ])
    expect([part, read({ ...EVIDENCE, ...part })]).toEqual([part, undefined]);
});

test("a level approval names no requirement", () => {
  const level = {
    ...EVIDENCE,
    kind: "level" as const,
    from: "test",
    to: "remember",
  };
  const { requirementId, ...expected } = level;
  expect(requirementId).toBe("REQ-a");
  expect(read(level)).toStrictEqual(expected);
});

test("approval files are read in name order, and only JSON ones", () => {
  const text = (ref: string) => JSON.stringify({ ...EVIDENCE, ref });
  const files: Record<string, string> = {
    "b.json": text("second"),
    "a.json": text("first"),
    "c.txt": text("not read"),
    "d.json": "{}",
  };
  expect(
    readApprovals(Object.keys(files), (name) => files[name]).map(
      (each) => each.ref,
    ),
  ).toEqual(["first", "second"]);
});

test("the workspace's folder is read, and an unreadable entry skipped", () => {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-approvals-"));
  try {
    expect(readWorkspaceApprovals(root)).toEqual([]);
    const directory = path.join(root, ".kb/decision-approvals");
    mkdirSync(path.join(directory, "a.json"), { recursive: true });
    writeFileSync(path.join(directory, "b.json"), JSON.stringify(EVIDENCE));
    expect(readWorkspaceApprovals(root)).toStrictEqual([EVIDENCE]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
