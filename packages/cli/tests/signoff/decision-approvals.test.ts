import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  APPROVED_BY_PLACEHOLDER,
  REF_PLACEHOLDER,
  approvalFor,
  approvalMatches,
  decisionApprovalInput,
  decisionApprovalPath,
  decisionKeyOf,
  parseDecisionApproval,
  parseDecisionApprovalsInput,
  readApprovals,
  readIndexApprovals,
  readWorkspaceApprovals,
  serializeDecisionApproval,
  writeDecisionApprovals,
} from "../../src/signoff/decision-approvals.js";
import type { SignoffDecision } from "../../src/signoff/model.js";

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0).reverse()) cleanup();
});

function workspace(): string {
  const root = mkdtempSync(path.join(os.tmpdir(), "kibi-approvals-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

const NOW = new Date("2026-12-18T10:00:00.000Z");

const level: SignoffDecision = {
  kind: "level",
  from: "test",
  to: "remember",
  setting: "kibi.level in package.json",
};
const evidence: SignoffDecision = {
  kind: "evidence",
  requirementId: "REQ-a",
  title: "A",
  from: "tested",
  to: "asserted",
};

const approval = (extra: Record<string, unknown> = {}) => ({
  kind: "evidence",
  requirementId: "REQ-a",
  from: "tested",
  to: "asserted",
  approvedBy: "Ann",
  ref: "yes, drop it to asserted",
  ...extra,
});

describe("decision keys and paths", () => {
  test("a decision's key names its kind, requirement and both ends", () => {
    expect(decisionKeyOf(level)).toStrictEqual({
      kind: "level",
      from: "test",
      to: "remember",
    });
    expect(decisionKeyOf(evidence)).toStrictEqual({
      kind: "evidence",
      requirementId: "REQ-a",
      from: "tested",
      to: "asserted",
    });
  });

  test("an approval answers only the decision with the same key", () => {
    const key = decisionKeyOf(evidence);
    expect(approvalMatches(key, key)).toBe(true);
    for (const other of [
      { ...key, kind: "level" as const },
      { ...key, requirementId: "REQ-b" },
      { ...key, from: "proved" },
      { ...key, to: "unverified" },
    ])
      expect(approvalMatches(other, key)).toBe(false);
    const record = parseDecisionApprovalsInput(
      JSON.stringify({ approvals: [approval()] }),
      NOW,
    );
    expect(approvalFor(record, evidence)).toBe(record[0]);
    expect(approvalFor(record, level)).toBeUndefined();
  });

  test("the record lives under .kb/decision-approvals, named for the decision", () => {
    const path1 = decisionApprovalPath(decisionKeyOf(level));
    const path2 = decisionApprovalPath(decisionKeyOf(evidence));
    expect(path1).toMatch(
      /^\.kb\/decision-approvals\/level--[0-9a-f]{16}\.json$/,
    );
    expect(path2).toMatch(
      /^\.kb\/decision-approvals\/evidence-REQ-a--[0-9a-f]{16}\.json$/,
    );
    // The same decision, the same file; another move, another file.
    expect(decisionApprovalPath(decisionKeyOf(level))).toBe(path1);
    expect(
      decisionApprovalPath({ ...decisionKeyOf(level), to: "other" }),
    ).not.toBe(path1);
    expect(
      decisionApprovalPath({ ...decisionKeyOf(evidence), from: "proved" }),
    ).not.toBe(path2);
  });
});

describe("parseDecisionApprovalsInput", () => {
  test("reads an object or an array and stamps the time", () => {
    const [one] = parseDecisionApprovalsInput(
      JSON.stringify({ approvals: [approval()] }),
      NOW,
    );
    expect(one).toStrictEqual({
      version: 1,
      kind: "evidence",
      requirementId: "REQ-a",
      from: "tested",
      to: "asserted",
      approvedBy: "Ann",
      ref: "yes, drop it to asserted",
      recordedAt: "2026-12-18T10:00:00.000Z",
    });
    const [lvl] = parseDecisionApprovalsInput(
      JSON.stringify([
        {
          kind: "level",
          from: "test",
          to: "remember",
          approvedBy: "Ann",
          ref: "ok",
        },
      ]),
      NOW,
    );
    expect(lvl).toStrictEqual({
      version: 1,
      kind: "level",
      from: "test",
      to: "remember",
      approvedBy: "Ann",
      ref: "ok",
      recordedAt: "2026-12-18T10:00:00.000Z",
    });
  });

  test("flattens the whitespace of the person's words", () => {
    const [one] = parseDecisionApprovalsInput(
      JSON.stringify([approval({ ref: "  yes,\n  go ahead " })]),
      NOW,
    );
    expect(one?.ref).toBe("yes, go ahead");
  });

  test("refuses an approval without the person's name or words", () => {
    for (const bad of [
      approval({ approvedBy: "" }),
      approval({ approvedBy: "   " }),
      approval({ approvedBy: undefined }),
      approval({ approvedBy: 4 }),
      approval({ approvedBy: APPROVED_BY_PLACEHOLDER }),
      approval({ ref: "" }),
      approval({ ref: undefined }),
      approval({ ref: REF_PLACEHOLDER }),
    ])
      expect(() =>
        parseDecisionApprovalsInput(JSON.stringify([bad]), NOW),
      ).toThrow(/is required/);
    expect(() =>
      parseDecisionApprovalsInput(JSON.stringify([approval({ ref: "" })]), NOW),
    ).toThrow(
      "approvals[0].ref is required: the person's own words that approved it, quoted. Ask the person; never write it for them.",
    );
    expect(() =>
      parseDecisionApprovalsInput(
        JSON.stringify([approval({ approvedBy: "" })]),
        NOW,
      ),
    ).toThrow(
      "approvals[0].approvedBy is required: the name of the person who approved the change.",
    );
  });

  test("refuses input that is not a list of well-formed approvals", () => {
    const fail = (raw: string, message: string | RegExp) =>
      expect(() => parseDecisionApprovalsInput(raw, NOW)).toThrow(message);
    fail("{", /not valid JSON/);
    fail("null", /must be \{"approvals":\[\.\.\.\]\}/);
    fail("{}", /at least one approval/);
    fail("[]", /at least one approval/);
    fail("[3]", "approvals[0] must be an object");
    fail("[[]]", "approvals[0] must be an object");
    fail(
      JSON.stringify([approval({ kind: "other" })]),
      "approvals[0].kind must be level or evidence",
    );
    fail(
      JSON.stringify([approval({ requirementId: undefined })]),
      /approvals\[0\]\.requirementId is required/,
    );
    fail(
      JSON.stringify([approval({ requirementId: "not-an-id" })]),
      "approvals[0].requirementId must be a requirement id (REQ-...)",
    );
    fail(
      JSON.stringify([approval({ from: "" })]),
      /approvals\[0\]\.from is required/,
    );
    fail(
      JSON.stringify([approval({ to: undefined })]),
      /approvals\[0\]\.to is required/,
    );
  });

  test("a level approval ignores a requirement id", () => {
    const [lvl] = parseDecisionApprovalsInput(
      JSON.stringify([
        approval({
          kind: "level",
          requirementId: "REQ-a",
          from: "test",
          to: "remember",
        }),
      ]),
      NOW,
    );
    expect(lvl).not.toHaveProperty("requirementId");
  });
});

describe("parseDecisionApproval", () => {
  const record = () =>
    JSON.parse(
      serializeDecisionApproval(
        parseDecisionApprovalsInput(
          JSON.stringify([approval()]),
          NOW,
        )[0] as never,
      ),
    ) as Record<string, unknown>;

  test("reads back what was written", () => {
    const text = JSON.stringify(record());
    expect(parseDecisionApproval(text)).toStrictEqual(record() as never);
    expect(
      serializeDecisionApproval(parseDecisionApproval(text) as never),
    ).toBe(`${JSON.stringify(record(), null, 2)}\n`);
  });

  test("rejects a file that is not a well-formed approval", () => {
    for (const bad of [
      undefined,
      "",
      "{",
      "null",
      "[]",
      JSON.stringify({ ...record(), version: 2 }),
      JSON.stringify({ ...record(), kind: "other" }),
      JSON.stringify({ ...record(), requirementId: undefined }),
      JSON.stringify({ ...record(), requirementId: "x" }),
      JSON.stringify({ ...record(), from: " " }),
      JSON.stringify({ ...record(), to: 3 }),
      JSON.stringify({ ...record(), approvedBy: "" }),
      JSON.stringify({ ...record(), ref: undefined }),
      JSON.stringify({ ...record(), recordedAt: undefined }),
    ])
      expect(parseDecisionApproval(bad)).toBeUndefined();
  });

  test("a level record carries no requirement", () => {
    const parsed = parseDecisionApproval(
      JSON.stringify({
        ...record(),
        kind: "level",
        requirementId: "REQ-ignored",
        from: "test",
        to: "remember",
      }),
    );
    expect(parsed).not.toHaveProperty("requirementId");
    expect(parsed?.kind).toBe("level");
  });
});

describe("writing and reading approvals", () => {
  test("writes one file per approval and reads them back in order", () => {
    const root = workspace();
    const approvals = parseDecisionApprovalsInput(
      JSON.stringify([
        approval(),
        {
          kind: "level",
          from: "test",
          to: "remember",
          approvedBy: "Ann",
          ref: "ok",
        },
      ]),
      NOW,
    );
    const written = writeDecisionApprovals(root, approvals);
    expect(written).toStrictEqual(
      approvals.map((a) => decisionApprovalPath(a)),
    );
    for (const file of written)
      expect(existsSync(path.join(root, file))).toBe(true);
    const read = readWorkspaceApprovals(root);
    expect(read).toHaveLength(2);
    expect(read.map((a) => a.kind).sort()).toStrictEqual(["evidence", "level"]);
    // The same decision answered again rewrites its file.
    writeDecisionApprovals(root, [{ ...approvals[0]!, approvedBy: "Bo" }]);
    expect(readWorkspaceApprovals(root)).toHaveLength(2);
    expect(
      readWorkspaceApprovals(root).find((a) => a.kind === "evidence")
        ?.approvedBy,
    ).toBe("Bo");
  });

  test("a workspace without approvals, or with unreadable files, reads none", () => {
    const root = workspace();
    expect(readWorkspaceApprovals(root)).toStrictEqual([]);
    const dir = path.join(root, ".kb", "decision-approvals");
    mkdirSync(path.join(dir, "folder.json"), { recursive: true });
    writeFileSync(path.join(dir, "bad.json"), "{");
    writeFileSync(path.join(dir, "notes.md"), "text");
    expect(readWorkspaceApprovals(root)).toStrictEqual([]);
  });

  test("readApprovals skips what is not a .json approval", () => {
    const text = serializeDecisionApproval(
      parseDecisionApprovalsInput(
        JSON.stringify([approval()]),
        NOW,
      )[0] as never,
    );
    expect(
      readApprovals(["b.json", "a.json", "c.md"], (name) =>
        name === "c.md" ? text : name === "a.json" ? text : undefined,
      ),
    ).toHaveLength(1);
  });

  test("readIndexApprovals lists and shows the files git holds", () => {
    const text = serializeDecisionApproval(
      parseDecisionApprovalsInput(
        JSON.stringify([approval()]),
        NOW,
      )[0] as never,
    );
    const calls: string[] = [];
    const git = (args: readonly string[]) => {
      calls.push(args.join(" "));
      if (args[0] === "ls-files")
        return ".kb/decision-approvals/a.json\n.kb/decision-approvals/gone.json\n";
      if (args[1] === ":.kb/decision-approvals/gone.json")
        throw new Error("gone");
      return text;
    };
    expect(readIndexApprovals(git)).toHaveLength(1);
    expect(calls).toStrictEqual([
      "ls-files -- .kb/decision-approvals",
      "show :.kb/decision-approvals/a.json",
      "show :.kb/decision-approvals/gone.json",
    ]);
    expect(
      readIndexApprovals(() => {
        throw new Error("no git");
      }),
    ).toStrictEqual([]);
  });
});

describe("the input an approval is recorded from", () => {
  test("names the decision and leaves the person's words to fill", () => {
    expect(decisionApprovalInput(level)).toStrictEqual({
      kind: "level",
      from: "test",
      to: "remember",
      approvedBy: APPROVED_BY_PLACEHOLDER,
      ref: REF_PLACEHOLDER,
    });
    // Sent as it stands, it is refused: nothing is approved by a placeholder.
    expect(() =>
      parseDecisionApprovalsInput(
        JSON.stringify({ approvals: [decisionApprovalInput(evidence)] }),
        NOW,
      ),
    ).toThrow(/approvedBy is required/);
  });
});
