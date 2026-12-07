import { type OperationContext, modelRequirementSpec } from "@getkibi/runtime";
import {
  estimateNormativeSignalConfidence,
  extractRequirementClaim,
  getWorkspaceMigrationWarning,
  strictWriteSetToApplyPlan,
  writeSetPrimaryEntityId,
} from "@getkibi/runtime";
import type {
  ModelRequirementArgs,
  ModelRequirementResult,
} from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import { resolveWorkspaceRoot } from "../workspace.js";

export type { ModelRequirementArgs, ModelRequirementResult };
export {
  estimateNormativeSignalConfidence,
  extractRequirementClaim,
  getWorkspaceMigrationWarning,
  strictWriteSetToApplyPlan,
  writeSetPrimaryEntityId,
};

export async function handleKbModelRequirement(
  _prolog: PrologProcess,
  args: ModelRequirementArgs,
  context?: OperationContext,
): Promise<ModelRequirementResult> {
  const resolved: OperationContext = context ?? {
    workspaceRoot: resolveWorkspaceRoot(),
    signal: new AbortController().signal,
    clock: () => new Date(),
  };
  return modelRequirementSpec.execute(args, resolved);
}
