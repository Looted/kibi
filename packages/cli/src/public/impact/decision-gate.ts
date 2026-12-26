import {
  type Assumption,
  assumedMove,
  assumptionUnanswered,
  describeAssumption,
} from "@getkibi/agent-core/assumptions";
import {
  type DecisionApproval,
  approvalFor,
  approvalMatches,
  decisionApprovalInput,
  decisionKeyOf,
} from "../../signoff/decision-approvals.js";
import type { SignoffDecision } from "../../signoff/model.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";

/**
 * One blocking diagnostic per decision only the person makes (a moved Kibi
 * level, a lowered `required_evidence`) that no staged or committed approval
 * answers. The hooks only warn the agent while it works and `kibi signoff`
 * lists the decisions at the end; this is where the commit stops until the
 * person has approved each one and the agent has recorded their answer. A
 * decision the change records as an open assumption is a warning instead: the
 * person decides it before the pull request.
 */
export function createDecisionGateDiagnostics(
  decisions: readonly SignoffDecision[],
  approvals: readonly DecisionApproval[],
  assumptions: readonly Assumption[] = [],
): KibiImpactDiagnostic[] {
  return decisions
    .filter((decision) => approvalFor(approvals, decision) === undefined)
    .map((decision) => {
      const input = { approvals: [decisionApprovalInput(decision)] };
      const what =
        decision.kind === "level"
          ? `moves the Kibi level from ${decision.from} to ${decision.to} (${decision.setting})`
          : `lowers the evidence ${decision.requirementId} (${decision.title}) must reach from ${decision.from} to ${decision.to}`;
      const assumed = assumptionFor(assumptions, decision);
      if (assumed !== undefined)
        return {
          id: "decision_unapproved",
          severity: "warning",
          blocking: false,
          category: "requirement",
          ...(decision.kind === "evidence"
            ? { entityId: decision.requirementId }
            : {}),
          files: [],
          docs: ["docs/entity-schema.md"],
          message: `The change ${what} on an assumption the person has not answered: ${describeAssumption(assumed)}`,
          suggestion: `Commit goes through. End your final message with the question, the recommendation and how to roll it back; no pull request opens until the person approves. Record their answer with their words: pipe ${JSON.stringify(input)} to kibi signoff --approve -.`,
          evidence: { decision, approvalInput: input },
        } satisfies KibiImpactDiagnostic;
      return {
        id: "decision_unapproved",
        severity: "error",
        blocking: true,
        category: "requirement",
        ...(decision.kind === "evidence"
          ? { entityId: decision.requirementId }
          : {}),
        files: [],
        docs: ["docs/entity-schema.md"],
        message: `The change ${what}, a decision only the person makes, and no approval of it is recorded.`,
        suggestion: `Do not stop to wait. If you recommend this change, record it as an assumption (kibi signoff --assume -) and stage its file: the commit goes through and the person decides before the pull request. Never approve it yourself, and do not undo it and redo it another way to get past this check. If they approve, record their answer with their own words quoted, then stage the record it writes: pipe ${JSON.stringify(input)} to kibi signoff --approve - with approvedBy and ref filled in. If they decline, revert the change.`,
        evidence: { decision, approvalInput: input },
      } satisfies KibiImpactDiagnostic;
    });
}

/** The open assumption that records exactly this decision, if one does. */
function assumptionFor(
  assumptions: readonly Assumption[],
  decision: SignoffDecision,
): Assumption | undefined {
  const key = decisionKeyOf(decision);
  return assumptions.find((record) => {
    const move = assumedMove(record);
    return (
      move !== undefined &&
      (record.kind === "level" || record.kind === "evidence") &&
      assumptionUnanswered(record, undefined, undefined) &&
      approvalMatches(
        {
          kind: record.kind,
          ...(record.requirementId === undefined
            ? {}
            : { requirementId: record.requirementId }),
          ...move,
        },
        key,
      )
    );
  });
}
