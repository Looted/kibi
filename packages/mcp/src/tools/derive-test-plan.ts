import { executeDeriveTestPlan } from "@getkibi/runtime";
import type { DeriveTestPlanArgs, PrologProcess } from "@getkibi/runtime";
import { engineOneShotMode } from "./discovery-adapter.js";

export type { DeriveTestPlanArgs };

type PlanningProlog = Pick<PrologProcess, "query" | "rpc">;

export async function handleKbDeriveTestPlan(
  prolog: PlanningProlog,
  args: DeriveTestPlanArgs,
): Promise<Awaited<ReturnType<typeof executeDeriveTestPlan>>> {
  return executeDeriveTestPlan(args, {
    workspaceRoot: process.cwd(),
    signal: new AbortController().signal,
    clock: () => new Date(),
    prolog: {
      query: (goal) => prolog.query(goal),
      oneShotMode: engineOneShotMode(prolog),
      nextSolution: async () => null,
      save: () => prolog.query("kb_save"),
      rpc: (method, params) => prolog.rpc(method, params),
    },
  });
}
