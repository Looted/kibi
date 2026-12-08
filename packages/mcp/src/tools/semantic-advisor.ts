import { executeSemanticAdvisor } from "@getkibi/runtime";
import type {
  OperationContext,
  SemanticAdvisorArgs,
  SemanticAdvisorOperationResult,
} from "@getkibi/runtime";

export type { SemanticAdvisorArgs } from "@getkibi/runtime";
export type SemanticAdvisorResult = SemanticAdvisorOperationResult;

export async function handleKbSemanticAdvisor(
  args: SemanticAdvisorArgs,
  context?: OperationContext,
): Promise<SemanticAdvisorResult> {
  return executeSemanticAdvisor(args, context);
}
