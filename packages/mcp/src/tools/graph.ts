import { executeGraph } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import { engineOneShotMode } from "./discovery-adapter.js";

type ReportingProlog = Pick<PrologProcess, "query">;

export interface GraphArgs {
  seedIds: string[];
  relationships?: string[];
  direction?: "outgoing" | "incoming" | "both";
  depth?: number;
  entityTypes?: string[];
  maxNodes?: number;
  maxEdges?: number;
}

export interface GraphResult {
  readonly content: readonly {
    readonly type: string;
    readonly text?: string;
  }[];
  structuredContent?: {
    readonly nodes: readonly Readonly<Record<string, unknown>>[];
    readonly edges: readonly Readonly<Record<string, unknown>>[];
    readonly truncated: boolean;
    readonly meta?: Readonly<Record<string, unknown>>;
  };
}

export async function handleKbGraph(
  prolog: ReportingProlog,
  args: GraphArgs,
): Promise<GraphResult> {
  return executeGraph(
    { ...args },
    {
      workspaceRoot: process.cwd(),
      signal: new AbortController().signal,
      clock: () => new Date(),
      prolog: {
        query: (goal) => prolog.query(goal),
        oneShotMode: engineOneShotMode(prolog),
        nextSolution: async () => null,
        save: () => prolog.query("kb_save"),
      },
    },
  );
}
