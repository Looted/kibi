import type { ErrorObject } from "ajv";

import type { InputRecovery } from "../../public/operations/input-recovery.js";

/** The schema rules that together say which of the call's fields it needs. */
function isChoiceError(error: ErrorObject): boolean {
  return ["oneOf", "anyOf", "not", "required"].includes(error.keyword)
    ? error.instancePath === ""
    : false;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * kb_apply_plan's refusals say which value to pass. No retry: the plan and
 * the approval of its hash are not Kibi's to fill in.
 */
export const applyPlanInputRecovery: InputRecovery = {
  noRetry: true,
  explain: (input, errors) => {
    const lines: string[] = [];
    const resumes = Object.hasOwn(input, "recoveryJournalId");
    const unhashed = !resumes && !Object.hasOwn(input, "approvedPlanHash");
    if (unhashed)
      lines.push(
        "Pass approvedPlanHash: the planHash of the plan you approved, as the call that made the plan returned it (with plan, it equals plan.planHash). To resume an interrupted application pass recoveryJournalId alone.",
      );
    if (Object.hasOwn(input, "plan") && !isRecord(input.plan))
      lines.push(
        "plan takes the plan object itself, not a string or another value. For a compiled plan leave plan out and pass approvedPlanHash alone.",
      );
    return {
      lines,
      // The hash stays named as required; the other alternatives would read as
      // further fields to send.
      hidden: unhashed
        ? errors.filter(
            (error) =>
              isChoiceError(error) &&
              error.params.missingProperty !== "approvedPlanHash",
          )
        : [],
    };
  },
};
