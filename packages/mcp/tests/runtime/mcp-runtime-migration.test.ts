import { afterEach, describe, expect, spyOn, test } from "bun:test";
import * as kibiRuntime from "@getkibi/runtime";
import type { PrologPort } from "@getkibi/runtime";

import { createMcpRuntime } from "../../src/runtime/mcp-runtime.js";

const spies: { mockRestore: () => void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

const port: PrologPort = {
  query: async () => ({ success: true, bindings: {} }),
  nextSolution: async () => null,
  save: async () => ({ success: true, bindings: {} }),
};

function runtimeWith(attachment: unknown) {
  spies.push(
    spyOn(kibiRuntime, "resolveBranchAttachment").mockReturnValue(
      attachment as never,
    ),
  );
  const warnings: unknown[][] = [];
  spies.push(
    spyOn(console, "warn").mockImplementation((...args) => {
      warnings.push(args);
    }),
  );
  const prolog = { id: "engine" };
  const runtime = createMcpRuntime({
    workspaceRoot: "/ws",
    attachedBranchKbPath: () => null,
    ensureProlog: async () => prolog,
    adaptProlog: () => port,
    refreshAttachedBranchStamp: async () => {},
    plugins: {} as never,
  });
  return { runtime, warnings, prolog };
}

const legacy = {
  gitBranch: "feature",
  kbBranch: "main",
  storePath: "/ws/.kb/branches/main",
  kind: "legacy_compat",
  migrationRequired: true,
};

const read = {
  name: "kb_status",
  effects: ["kb-read"],
  requiresProlog: false,
} as never;
const write = {
  name: "kb_upsert",
  effects: ["kb-write"],
  requiresProlog: true,
} as never;

describe("legacy branch attachments", () => {
  test("a read warns how to migrate and keeps the attachment", async () => {
    const { runtime, warnings } = runtimeWith(legacy);
    const context = await runtime.open(read);
    expect(warnings).toStrictEqual([
      [
        "[KIBI-MCP] Legacy branch attachment: Git 'feature' is reading KB 'main'. Run 'kibi branch migrate --from main --to feature' to preview it, then add '--apply --approval-hash <hash>'; writes are blocked until then.",
      ],
    ]);
    expect(context.branchAttachment).toStrictEqual(legacy as never);
  });

  test("an engine operation is refused until migration", async () => {
    const { runtime } = runtimeWith(legacy);
    await expect(runtime.open(write)).rejects.toThrow(
      new Error(
        "Legacy branch attachment requires explicit migration before 'kb_upsert'; run kibi branch migrate --from main --to feature to preview it, then add --apply --approval-hash <hash>",
      ),
    );
  });

  test("the plan apply that migrates it opens without the engine", async () => {
    const { runtime, prolog } = runtimeWith(legacy);
    const context = await runtime.open({
      name: "kb_apply_plan",
      effects: ["kb-read", "kb-write"],
      requiresProlog: true,
    } as never);
    expect(context.branchAttachment).toStrictEqual(legacy as never);
    expect(context.prolog).toBeUndefined();
    expect(runtime.sessionProlog(context)).toBeUndefined();
    // While the store is still legacy, the engine would create an empty
    // hashed store beside it, so the apply may not open it.
    await expect(context.ensureProlog?.()).rejects.toThrow(
      new Error(
        "Legacy branch store for 'feature' is not migrated yet; approve its legacy_branch_storage action so it runs first.",
      ),
    );
    expect(runtime.sessionProlog(context)).toBeUndefined();
    // Once the store is migrated, the apply reads it back through the engine.
    spies.push(
      spyOn(kibiRuntime, "resolveBranchAttachment").mockReturnValue({
        ...legacy,
        kbBranch: "feature",
        kind: "exact",
        migrationRequired: false,
      } as never),
    );
    expect(await context.ensureProlog?.()).toBe(port);
    expect(runtime.sessionProlog(context)).toBe(prolog);
  });

  test("the migrating plan apply opens the engine when attachment resolution fails", async () => {
    const { runtime, prolog } = runtimeWith(legacy);
    const context = await runtime.open({
      name: "kb_apply_plan",
      effects: ["kb-read", "kb-write"],
      requiresProlog: true,
    } as never);
    spies.push(
      spyOn(kibiRuntime, "resolveBranchAttachment").mockReturnValue({
        error: "no branch",
        code: "NO_BRANCH",
        migrationRequired: true,
        gitBranch: "feature",
        kbBranch: "main",
      } as never),
    );
    expect(await context.ensureProlog?.()).toBe(port);
    expect(runtime.sessionProlog(context)).toBe(prolog);
  });

  test("the plan apply opens the engine at once when the attachment is not legacy", async () => {
    const { runtime, prolog } = runtimeWith({
      ...legacy,
      kbBranch: "feature",
      kind: "exact",
      migrationRequired: false,
    });
    spies.push(
      spyOn(kibiRuntime, "ensureBranchStoreCompiled").mockResolvedValue(
        undefined as never,
      ),
    );
    const context = await runtime.open({
      name: "kb_apply_plan",
      effects: ["kb-read", "kb-write"],
      requiresProlog: true,
    } as never);
    expect(context.ensureProlog).toBeUndefined();
    expect(runtime.sessionProlog(context)).toBe(prolog);
  });

  test("an attachment error is never treated as a legacy attachment", async () => {
    const failure = {
      error: "no branch",
      code: "NO_BRANCH",
      migrationRequired: true,
      gitBranch: "feature",
      kbBranch: "main",
    };
    const { runtime, warnings, prolog } = runtimeWith(failure);
    const context = await runtime.open(read);
    expect(warnings).toStrictEqual([]);
    expect(context.branchAttachment).toBeUndefined();
    const engineContext = await runtime.open(write);
    expect(runtime.sessionProlog(engineContext)).toBe(prolog);
    // Not even the plan apply that migrates a legacy store waits on it.
    const applyContext = await runtime.open({
      name: "kb_apply_plan",
      effects: ["kb-read", "kb-write"],
      requiresProlog: true,
    } as never);
    expect(applyContext.ensureProlog).toBeUndefined();
    expect(runtime.sessionProlog(applyContext)).toBe(prolog);
  });

  test("a lazy engine is recorded against its context", async () => {
    const { runtime, prolog } = runtimeWith({
      ...legacy,
      migrationRequired: false,
    });
    const context = await runtime.open(read);
    expect(runtime.sessionProlog(context)).toBeUndefined();
    expect(await context.ensureProlog?.()).toBe(port);
    expect(runtime.sessionProlog(context)).toBe(prolog);
    expect(await context.ensureProlog?.()).toBe(port);
  });

  test("a lazy engine of a read does not wait for a migration", async () => {
    const { runtime, prolog } = runtimeWith({
      ...legacy,
      migrationRequired: false,
    });
    const context = await runtime.open(read);
    // The store went legacy after the read opened: only the migrating plan
    // apply waits for it.
    spies.push(
      spyOn(kibiRuntime, "resolveBranchAttachment").mockReturnValue(
        legacy as never,
      ),
    );
    expect(await context.ensureProlog?.()).toBe(port);
    expect(runtime.sessionProlog(context)).toBe(prolog);
  });
});
