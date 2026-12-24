import { executeDeriveTestPlan } from "@getkibi/runtime";
import type { DeriveTestPlanArgs, PrologProcess } from "@getkibi/runtime";

export type { DeriveTestPlanArgs };

export async function handleKbDeriveTestPlan(
  prolog: Pick<PrologProcess, "rpc">,
  args: DeriveTestPlanArgs,
): Promise<Awaited<ReturnType<typeof executeDeriveTestPlan>>> {
  return executeDeriveTestPlan(args, { prolog });
}
