import { searchSpec } from "@getkibi/runtime";
import type {
  OperationContext,
  OperationResult,
  SearchInput,
  SearchPayload,
} from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import { createDiscoveryContext } from "./discovery-adapter.js";

export type SearchArgs = SearchInput;
export type SearchResult = OperationResult<SearchPayload>;

export async function handleKbSearch(
  prolog: PrologProcess,
  args: SearchArgs,
  context?: OperationContext,
): Promise<SearchResult> {
  // The runtime context carries the branch attachment the answer layer
  // names as the branch it answered from.
  return searchSpec.execute(args, createDiscoveryContext(prolog, context));
}
