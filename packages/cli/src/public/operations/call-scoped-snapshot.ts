import type {
  GitPort,
  OperationContext,
  WorkspaceSnapshot,
} from "./runtime-types.js";

/**
 * The context with one read of the workspace snapshot per workspace root for
 * as long as the context lives. A snapshot hashes every file of the working
 * tree, and one operation asks for it in several steps; within one operation
 * the tree is the same, so the steps share the first read. A read that fails
 * is not kept: the next step asks again.
 */
export function withCallScopedSnapshot(
  context: OperationContext,
): OperationContext {
  const read = context.git?.workspaceSnapshot;
  // A reader exists only on a git port.
  if (read === undefined) return context;
  const git = context.git as GitPort;
  const reads = new Map<string, Promise<WorkspaceSnapshot>>();
  const shared = Object.create(git, {
    workspaceSnapshot: {
      value: (workspaceRoot: string): Promise<WorkspaceSnapshot> => {
        let pending = reads.get(workspaceRoot);
        if (pending === undefined) {
          const started = read.call(git, workspaceRoot);
          pending = started;
          reads.set(workspaceRoot, started);
          started.catch(() => reads.delete(workspaceRoot));
        }
        return pending;
      },
    },
  });
  return { ...context, git: shared };
}
