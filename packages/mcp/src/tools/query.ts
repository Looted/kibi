import { VALID_ENTITY_TYPES, querySpec } from "@getkibi/runtime";
import type { QueryInput, QueryPayload } from "@getkibi/runtime";
import type { OperationContext, OperationResult } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import { createDiscoveryContext } from "./discovery-adapter.js";

export { VALID_ENTITY_TYPES };
export type QueryArgs = QueryInput;
export type QueryResult = OperationResult<QueryPayload>;

export async function handleKbQuery(
  prolog: PrologProcess,
  args: QueryArgs,
  context?: OperationContext,
): Promise<QueryResult> {
  // The runtime context carries the branch attachment; without it an empty
  // page from a never-compiled store cannot name the store state.
  return querySpec.execute(args, createDiscoveryContext(prolog, context));
}
