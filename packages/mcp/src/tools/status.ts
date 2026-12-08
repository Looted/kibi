import { statusSpec } from "@getkibi/runtime";
import type {
  OperationResult,
  StatusInput,
  StatusPayload,
} from "@getkibi/runtime";
import type { OperationContext } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import { createDiscoveryContext } from "./discovery-adapter.js";

export type StatusArgs = StatusInput;
export type StatusResult = OperationResult<StatusPayload>;
export type { StatusPayload };

export async function handleKbStatus(
  prolog: PrologProcess,
  args: StatusArgs,
  context?: OperationContext,
): Promise<StatusResult> {
  // Freshness is read-after-write sensitive: invalidate the PrologProcess query
  // cache so kb_status always reflects the current workspace state rather than
  // a stale earlier-in-session result.
  prolog.invalidateCache();
  return statusSpec.execute(args, createDiscoveryContext(prolog, context));
}
