import { deleteSpec } from "@getkibi/runtime";
import type { DeleteInput } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";

import { createMutationContext } from "./mutation-context.js";

export interface DeleteArgs extends DeleteInput {}
export type DeleteResult = Awaited<ReturnType<typeof deleteSpec.execute>>;

export async function handleKbDelete(
  prolog: PrologProcess,
  args: DeleteArgs,
): Promise<DeleteResult> {
  return deleteSpec.execute(args, createMutationContext(prolog));
}
