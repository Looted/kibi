import { describe, expect, test } from "bun:test";
import { createDecisionGateDiagnostics } from "../../../src/public/impact/decision-gate.js";
import { parseDecisionApprovalsInput } from "../../../src/signoff/decision-approvals.js";
import type { SignoffDecision } from "../../../src/signoff/model.js";

const level: SignoffDecision = {
  kind: "level",
  from: "test",
  to: "remember",
  setting: "kibi.level in package.json",
};
const lowered: SignoffDecision = {
  kind: "evidence",
  requirementId: "REQ-a",
  title: "A rule",
  from: "tested",
  to: "asserted",
};

const approvals = (...items: Record<string, unknown>[]) =>
  parseDecisionApprovalsInput(
    JSON.stringify(
      items.map((item) => ({ approvedBy: "Ann", ref: "yes", ...item })),
    ),
    new Date("2026-12-18T10:00:00.000Z"),
  );

describe("createDecisionGateDiagnostics", () => {
  test("blocks each decision no approval answers", () => {
    const found = createDecisionGateDiagnostics([level, lowered], []);
    expect(found.map((d) => [d.id, d.severity, d.blocking])).toStrictEqual([
      ["decision_unapproved", "error", true],
      ["decision_unapproved", "error", true],
    ]);
    expect(found[0]?.message).toBe(
      "The change moves the Kibi level from test to remember (kibi.level in package.json), a decision only the person makes, and no approval of it is recorded.",
    );
    expect(found[1]?.message).toBe(
      "The change lowers the evidence REQ-a (A rule) must reach from tested to asserted, a decision only the person makes, and no approval of it is recorded.",
    );
    expect(found[0]).not.toHaveProperty("entityId");
    expect(found[1]?.entityId).toBe("REQ-a");
  });

  test("tells the agent to ask the person at signoff and record their quoted answer", () => {
    const [finding] = createDecisionGateDiagnostics([lowered], []);
    expect(finding?.suggestion).toContain("Ask the person at signoff");
    expect(finding?.suggestion).toContain("kibi signoff --approve -");
    expect(finding?.suggestion).toContain("their own words quoted");
    expect(finding?.suggestion).toContain(
      '{"approvals":[{"kind":"evidence","requirementId":"REQ-a","from":"tested","to":"asserted","approvedBy":"<the person\'s name>","ref":"<the person\'s own words, quoted>"}]}',
    );
    expect(finding?.evidence).toMatchObject({
      decision: lowered,
      approvalInput: {
        approvals: [
          {
            kind: "evidence",
            requirementId: "REQ-a",
            from: "tested",
            to: "asserted",
          },
        ],
      },
    });
  });

  test("an approval that matches the decision lets it through", () => {
    expect(
      createDecisionGateDiagnostics(
        [level, lowered],
        approvals(
          { kind: "level", from: "test", to: "remember" },
          {
            kind: "evidence",
            requirementId: "REQ-a",
            from: "tested",
            to: "asserted",
          },
        ),
      ),
    ).toStrictEqual([]);
  });

  test("an approval of another move, requirement or kind does not", () => {
    const found = createDecisionGateDiagnostics(
      [level, lowered],
      approvals(
        { kind: "level", from: "test", to: "other" },
        { kind: "level", from: "remember", to: "test" },
        {
          kind: "evidence",
          requirementId: "REQ-b",
          from: "tested",
          to: "asserted",
        },
        {
          kind: "evidence",
          requirementId: "REQ-a",
          from: "proved",
          to: "asserted",
        },
        {
          kind: "evidence",
          requirementId: "REQ-a",
          from: "tested",
          to: "unverified",
        },
      ),
    );
    expect(found).toHaveLength(2);
  });

  test("no decision, no finding", () => {
    expect(createDecisionGateDiagnostics([], [])).toStrictEqual([]);
  });
});
