import {
  REVIEW_FIRM_EDIT_DEPS,
  type ReviewFirmEditDeps,
  firmVerdictGuidance,
} from "../operations/firm-edit-review.js";
import {
  type FirmEditGateOptions,
  type FirmEditVerdictAdvice,
  createFirmEditGateDiagnostics,
} from "./firm-edit-gate.js";

/**
 * The firm-edit gate's findings with the verdicts kb_review_firm_edit accepts
 * now named for each symbol, so the agent reads them before it writes. The
 * verdicts are advice: a symbol that cannot be judged gets none, and the
 * gate's findings and what blocks are the same either way.
 */
export async function firmEditDiagnosticsWithVerdicts(
  workspaceRoot: string,
  options: FirmEditGateOptions,
  deps: ReviewFirmEditDeps = REVIEW_FIRM_EDIT_DEPS,
) {
  const key = (...named: [string, string, string]) => named.join("\0");
  const plain = createFirmEditGateDiagnostics(options);
  const verdicts = new Map<string, FirmEditVerdictAdvice>();
  for (const { id, evidence } of plain) {
    if (id !== "firm_edit_unreviewed" && id !== "firm_edit_breaks_rule")
      continue;
    const { requirement, reviews, reviewInput } = evidence as {
      requirement: string;
      reviews: readonly { sourceFile: string; symbol: string }[];
      reviewInput: { staged?: boolean };
    };
    for (const { sourceFile, symbol } of reviews) {
      const guidance = await firmVerdictGuidance(
        workspaceRoot,
        { requirementId: requirement, sourceFile, symbol },
        reviewInput.staged === true,
        deps,
      ).catch(() => undefined);
      if (guidance !== undefined)
        verdicts.set(key(requirement, sourceFile, symbol), {
          allowedVerdicts: guidance.allowedVerdicts,
          why: guidance.why,
        });
    }
  }
  return verdicts.size === 0
    ? plain
    : createFirmEditGateDiagnostics({
        ...options,
        verdictFor: (...named) => verdicts.get(key(...named)),
      });
}
