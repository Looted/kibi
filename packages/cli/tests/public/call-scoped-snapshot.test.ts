import { describe, expect, test } from "bun:test";
import { withCallScopedSnapshot } from "../../src/public/operations/call-scoped-snapshot.js";
import type {
  OperationContext,
  WorkspaceSnapshot,
} from "../../src/public/operations/runtime-types.js";

function snapshotOf(hash: string): WorkspaceSnapshot {
  return {
    version: "kibi.workspace-snapshot.v2",
    hash,
    dirty: false,
    fileCount: 1,
    changes: [],
    changeCount: 0,
    changesTruncated: false,
  };
}

function contextWith(
  workspaceSnapshot: ((root: string) => Promise<WorkspaceSnapshot>) | undefined,
  extra: Record<string, unknown> = {},
): OperationContext {
  return {
    workspaceRoot: "/repo",
    signal: new AbortController().signal,
    clock: () => new Date(0),
    git: { ...extra, ...(workspaceSnapshot ? { workspaceSnapshot } : {}) },
  } as unknown as OperationContext;
}

describe("withCallScopedSnapshot", () => {
  test("a context without git or without a snapshot reader is returned as it is", () => {
    const bare = {
      workspaceRoot: "/repo",
      signal: new AbortController().signal,
      clock: () => new Date(0),
    } as OperationContext;
    expect(withCallScopedSnapshot(bare)).toBe(bare);
    const noReader = contextWith(undefined);
    expect(withCallScopedSnapshot(noReader)).toBe(noReader);
  });

  test("steps asking for one root share a single read and get the same snapshot as without the wrapper", async () => {
    const reads: string[] = [];
    const host = contextWith(async (root) => {
      reads.push(root);
      return snapshotOf(`hash-of-${root}`);
    });
    const scoped = withCallScopedSnapshot(host);
    const first = await scoped.git?.workspaceSnapshot?.("/repo");
    const second = await scoped.git?.workspaceSnapshot?.("/repo");
    const direct = await host.git?.workspaceSnapshot?.("/repo");
    expect(second).toBe(first);
    expect(first).toEqual(direct as WorkspaceSnapshot);
    // Two scoped asks and one direct ask: the scoped pair read once.
    expect(reads).toEqual(["/repo", "/repo"]);
  });

  test("concurrent steps share the read in flight", async () => {
    let reads = 0;
    const scoped = withCallScopedSnapshot(
      contextWith(async () => {
        reads += 1;
        await Promise.resolve();
        return snapshotOf("h");
      }),
    );
    const [left, right] = await Promise.all([
      scoped.git?.workspaceSnapshot?.("/repo"),
      scoped.git?.workspaceSnapshot?.("/repo"),
    ]);
    expect(left).toBe(right as WorkspaceSnapshot);
    expect(reads).toBe(1);
  });

  test("another root reads on its own", async () => {
    const reads: string[] = [];
    const scoped = withCallScopedSnapshot(
      contextWith(async (root) => {
        reads.push(root);
        return snapshotOf(root);
      }),
    );
    await scoped.git?.workspaceSnapshot?.("/a");
    await scoped.git?.workspaceSnapshot?.("/b");
    await scoped.git?.workspaceSnapshot?.("/a");
    expect(reads).toEqual(["/a", "/b"]);
  });

  test("a read that fails is not kept, so the next step reads again", async () => {
    let calls = 0;
    const scoped = withCallScopedSnapshot(
      contextWith(async () => {
        calls += 1;
        if (calls === 1) throw new Error("git is busy");
        return snapshotOf("second");
      }),
    );
    await expect(scoped.git?.workspaceSnapshot?.("/repo")).rejects.toThrow(
      "git is busy",
    );
    // Let the removal that follows the failure run.
    await Promise.resolve();
    expect((await scoped.git?.workspaceSnapshot?.("/repo"))?.hash).toBe(
      "second",
    );
    expect(calls).toBe(2);
  });

  test("the other git operations and the rest of the context stay reachable", () => {
    const host = contextWith(async () => snapshotOf("h"), {
      revParse: async () => "abc",
    });
    const scoped = withCallScopedSnapshot(host);
    expect(scoped.workspaceRoot).toBe("/repo");
    expect(scoped.clock).toBe(host.clock);
    expect(scoped.git?.revParse).toBe(host.git?.revParse);
  });
});
