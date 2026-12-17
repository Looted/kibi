import {
  readEntitySummary,
  workspaceKnowledgeIndex,
} from "@getkibi/agent-core/knowledge-index";
import {
  type OtherRule,
  describeOtherRules,
  otherRulesOnCodePath,
  otherRulesQuestion,
} from "@getkibi/agent-core/read-context";

/** The next action that asks the person once about every rule listed. */
export type OtherRulesAction = {
  readonly operation: "ask_person";
  readonly input: { readonly requirementIds: readonly string[] };
  readonly reason: string;
  readonly required: false;
};

/**
 * The question as the next action says it for a result that already lists
 * every id in `requirementIds` and in `otherRules`: the sentence of
 * `otherRulesQuestion` with the other rules' ids left to `requirementIds`,
 * where they follow the firm requirement.
 */
export const OTHER_RULES_QUESTION_BY_INPUT =
  "Ask the person one question that names every requirement here the change touches (the rest of requirementIds), together with the firm one; not one question per rule.";

/** What kb_query, kb_search and kb_review_firm_edit add beside a firm requirement. */
export type OtherRules = {
  readonly rules: readonly OtherRule[];
  /** The listing and the question, as text for the result's digest. */
  readonly text: string;
  /** The next action that asks the person once about every rule listed. */
  readonly nextAction: OtherRulesAction;
};

/**
 * The other current requirements linked to the same code path as the firm
 * requirements `firmIds` (see `otherRulesOnCodePath`), with the text and the
 * next action that ask the person one question naming every one the change
 * touches. Undefined when there are none, nothing is linked, or the symbol
 * index cannot be read: a result then carries no section.
 */
export function otherRulesOf(
  workspaceRoot: string,
  firmIds: readonly string[],
  options: { readonly questionByInput?: boolean } = {},
): OtherRules | undefined {
  if (firmIds.length === 0) return undefined;
  try {
    const index = workspaceKnowledgeIndex(workspaceRoot);
    if (index === undefined) return undefined;
    const summaries = new Map<string, ReturnType<typeof readEntitySummary>>();
    const rules = otherRulesOnCodePath({
      workspaceRoot,
      requirementIds: firmIds,
      files: index.files,
      // Doubt reads Git history per requirement; the listing needs only the record.
      summarize: (id) => {
        let summary = summaries.get(id);
        if (summary === undefined) {
          summary = readEntitySummary(workspaceRoot, id, { doubt: false });
          summaries.set(id, summary);
        }
        return summary;
      },
    });
    if (rules.length === 0) return undefined;
    return {
      rules,
      text: describeOtherRules(rules),
      nextAction: {
        operation: "ask_person",
        input: {
          requirementIds: [...firmIds, ...rules.map((rule) => rule.id)],
        },
        reason: options.questionByInput
          ? OTHER_RULES_QUESTION_BY_INPUT
          : otherRulesQuestion(rules),
        required: false,
      },
    };
  } catch {
    return undefined;
  }
}
