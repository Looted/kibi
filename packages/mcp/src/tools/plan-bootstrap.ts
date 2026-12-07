import {
  type PlanBootstrapArgs,
  type PlanBootstrapResult,
  executePlanBootstrap,
} from "@getkibi/runtime";
import { nodeFilesystem, nodeGit } from "@getkibi/runtime";
import type { OperationContext } from "@getkibi/runtime";

import { resolveWorkspaceRoot } from "../workspace.js";

export type {
  BootstrapContext,
  PlanBootstrapArgs,
  PlanBootstrapResult,
} from "@getkibi/runtime";

function isOperationContext(value: unknown): value is OperationContext {
  return (
    value !== null &&
    typeof value === "object" &&
    "workspaceRoot" in value &&
    "signal" in value
  );
}

export async function handleKbPlanBootstrap(
  input: PlanBootstrapArgs,
  context: OperationContext,
): Promise<PlanBootstrapResult> {
  if (!isOperationContext(context))
    throw new TypeError("Invalid bootstrap adapter invocation");
  return executePlanBootstrap(input, {
    ...context,
    workspaceRoot: context.workspaceRoot || resolveWorkspaceRoot(),
    fs: context.fs ?? nodeFilesystem,
    git: context.git ?? nodeGit,
  });
}
