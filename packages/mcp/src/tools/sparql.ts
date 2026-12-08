import { type OperationContext, sparqlRemoteSpec } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";

export type SparqlArgs = Readonly<Record<string, unknown>> & {
  readonly endpoint: string;
  readonly query: string;
  readonly timeoutMs?: number;
};

export type SparqlResult = Awaited<ReturnType<typeof sparqlRemoteSpec.execute>>;

export async function handleSparql(
  prologOrArgs: PrologProcess | SparqlArgs,
  legacyArgs?: SparqlArgs,
): Promise<SparqlResult> {
  const args =
    legacyArgs ?? ("endpoint" in prologOrArgs ? prologOrArgs : undefined);
  if (args === undefined) {
    throw new Error("SPARQL endpoint is required");
  }
  const context: OperationContext = {
    workspaceRoot: process.cwd(),
    signal: new AbortController().signal,
    clock: () => new Date(),
    net: { fetch: (input, init) => globalThis.fetch(input, init) },
  };
  return sparqlRemoteSpec.execute(args, context);
}
