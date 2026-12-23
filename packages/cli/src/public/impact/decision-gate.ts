import {
  type DecisionApproval,
  approvalFor,
  decisionApprovalInput,
} from "../../signoff/decision-approvals.js";
import type { SignoffDecision } from "../../signoff/model.js";
import type { KibiImpactDiagnostic } from "../../traceability/staged-diagnostics.js";

/**
 * One blocking diagnostic per decision only the person makes (a moved Kibi
 * level, a lowered `required_evidence`) that no staged or committed approval
 * answers. The hooks only warn the agent while it works and `kibi signoff`
 * lists the decisions at the end; this is where the commit stops until the
 * person has approved each one and the agent has recorded their answer.
 */
export function createDecisionGateDiagnostics(
  decisions: readonly SignoffDecision[],
  approvals: readonly DecisionApproval[],
): KibiImpactDiagnostic[] {
  return decisions
    .filter((decision) => approvalFor(approvals, decision) === undefined)
    .map((decision) => {
      const input = { approvals: [decisionApprovalInput(decision)] };
      const what =
        decision.kind === "level"
          ? `moves the Kibi level from ${decision.from} to ${decision.to} (${decision.setting})`
          : `lowers the evidence ${decision.requirementId} (${decision.title}) must reach from ${decision.from} to ${decision.to}`;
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
        suggestion: `Ask the person at signoff (kibi signoff --questions) whether to keep this change. Never decide it yourself, and do not undo it and redo it another way to get past this check. If they approve, record their answer with their own words quoted, then stage the record it writes: pipe ${JSON.stringify(input)} to kibi signoff --approve - with approvedBy and ref filled in. If they decline, revert the change.`,
        evidence: { decision, approvalInput: input },
      } satisfies KibiImpactDiagnostic;
    });
}
