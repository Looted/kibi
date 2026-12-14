import { afterEach, describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { engineStopCommand } from "../../src/commands/engine.js";
import { initCommand } from "../../src/commands/init.js";
import { SyncError, syncCommand } from "../../src/commands/sync.js";
import { readSyncCache } from "../../src/commands/sync/cache.js";
import { readSourceQuarantine } from "../../src/commands/sync/quarantine.js";
import { writePendingSourceReceipt } from "../../src/operations/mutation/source-authoring.js";
import { branchStorePath } from "../../src/utils/branch-store-locator.js";
import {
  captureIo,
  createGitWorkspace,
  git,
  isolateKibiEnv,
  removeTempDir,
  restoreWorkspaceCwd,
  withCwd,
} from "../helpers/in-process-workspace.js";

const roots: string[] = [];
const restores: Array<() => void> = [];

afterEach(async () => {
  for (const restore of restores.splice(0)) restore();
  restoreWorkspaceCwd();
  for (const root of roots.splice(0)) {
    try {
      await withCwd(root, () => engineStopCommand());
    } catch {
      // Fixtures that never started an engine, or already stopped one.
    }
    removeTempDir(root);
  }
});

async function workspace(): Promise<string> {
  restores.push(isolateKibiEnv());
  const cwd = createGitWorkspace();
  roots.push(cwd);
  await withCwd(cwd, () => initCommand({}));
  return cwd;
}

function writeRequirement(
  cwd: string,
  id: string,
  extra: { status?: string; body?: string } = {},
): string {
  const relative = `.kb/requirements/${id}.md`;
  mkdirSync(path.dirname(path.join(cwd, relative)), { recursive: true });
  writeFileSync(
    path.join(cwd, relative),
    `---
id: ${id}
title: Quarantine ${id}
status: ${extra.status ?? "open"}
type: req
---

${extra.body ?? "Must remain independently testable."}
`,
  );
  return relative;
}

function writeScenario(cwd: string, id: string): string {
  const relative = `.kb/scenarios/${id}.md`;
  mkdirSync(path.dirname(path.join(cwd, relative)), { recursive: true });
  writeFileSync(
    path.join(cwd, relative),
    `---
id: ${id}
title: Quarantine ${id}
status: active
type: scenario
---

Given a source, when it compiles, then it is in the store.
`,
  );
  return relative;
}

function commit(cwd: string, message: string): void {
  git(cwd, "add .kb");
  git(cwd, `commit --no-verify -m ${message}`);
}

function cache(cwd: string) {
  return readSyncCache(
    path.join(branchStorePath(cwd, "main"), "sync-cache.json"),
  );
}

describe("sync quarantines a source instead of refusing the sync", () => {
  test("a requirement that fails ingestion is quarantined while every other source compiles", async () => {
    const cwd = await workspace();
    writeRequirement(cwd, "REQ-QUARANTINE-OLD");
    commit(cwd, "baseline");
    expect((await syncCommand({ workspaceRoot: cwd })).quarantined).toBe(
      undefined,
    );

    writeRequirement(cwd, "REQ-QUARANTINE-NEW");
    writeScenario(cwd, "SCEN-QUARANTINE-FINE");
    commit(cwd, "new");
    const io = captureIo();
    restores.push(io.restore);
    const result = await syncCommand({ workspaceRoot: cwd });

    expect(result.success).toBe(true);
    expect(result.published).toBe(true);
    expect(result.exitCode).toBe(0);
    expect(result.quarantineCount).toBe(1);
    expect(result.quarantined).toEqual([
      expect.objectContaining({
        source: ".kb/requirements/REQ-QUARANTINE-NEW.md",
        code: "INVENTORY_INGESTION_FAILED",
        message: expect.stringContaining("Proposition-complete ingestion"),
        fix: expect.stringContaining("kibi migrate"),
      }),
    ]);
    const warned = io.warns.join("\n");
    expect(warned).toContain("1 source(s) quarantined");
    expect(warned).toContain("[INVENTORY_INGESTION_FAILED]");
    expect(warned).toContain("Fix: Run 'kibi migrate'");
    const stored = cache(cwd);
    expect(
      stored.sourceEntityIds?.[".kb/requirements/REQ-QUARANTINE-NEW.md"],
    ).toBeUndefined();
    expect(
      stored.sourceEntityIds?.[".kb/scenarios/SCEN-QUARANTINE-FINE.md"],
    ).toEqual(["SCEN-QUARANTINE-FINE"]);
    expect(stored.quarantined).toEqual({
      ".kb/requirements/REQ-QUARANTINE-NEW.md": expect.objectContaining({
        code: "INVENTORY_INGESTION_FAILED",
        blockedRelationships: 0,
      }),
    });
    const holds = readSourceQuarantine(cwd, branchStorePath(cwd, "main"));
    expect(holds.map(({ source }) => source)).toEqual([
      ".kb/requirements/REQ-QUARANTINE-NEW.md",
    ]);

    // The next sync judges the same source again and says so.
    const again = await syncCommand({ workspaceRoot: cwd });
    expect(again.quarantineCount).toBe(1);

    // Removing the source lifts the quarantine.
    rmSync(path.join(cwd, ".kb/requirements/REQ-QUARANTINE-NEW.md"));
    commit(cwd, "drop");
    const lifted = await syncCommand({ workspaceRoot: cwd });
    expect(lifted.quarantined).toBeUndefined();
    expect(cache(cwd).quarantined).toEqual({});
  }, 120_000);

  test("a source that compiled before keeps its last compiled entities while quarantined", async () => {
    const cwd = await workspace();
    const relative = writeRequirement(cwd, "REQ-QUARANTINE-KEEP");
    commit(cwd, "baseline");
    await syncCommand({ workspaceRoot: cwd });
    expect(cache(cwd).sourceEntityIds?.[relative]).toEqual([
      "REQ-QUARANTINE-KEEP",
    ]);

    writeRequirement(cwd, "REQ-QUARANTINE-KEEP", { status: "wip" });
    commit(cwd, "break");
    const result = await syncCommand({ workspaceRoot: cwd });
    expect(result.quarantined).toEqual([
      expect.objectContaining({
        source: relative,
        code: "SOURCE_EXTRACTION_FAILED",
      }),
    ]);
    const stored = cache(cwd);
    expect(stored.sourceEntityIds?.[relative]).toEqual(["REQ-QUARANTINE-KEEP"]);
    expect(stored.entityHashes?.["REQ-QUARANTINE-KEEP"]).toBeDefined();

    // Fixing the file lifts it on the next sync.
    // Restoring the prose it last compiled with is not new authoring.
    writeRequirement(cwd, "REQ-QUARANTINE-KEEP");
    commit(cwd, "fix");
    const fixed = await syncCommand({ workspaceRoot: cwd });
    expect(fixed.quarantined).toBeUndefined();
  }, 120_000);

  test("a pending source that drifted is quarantined and staging it lifts the quarantine", async () => {
    const cwd = await workspace();
    writeRequirement(cwd, "REQ-QUARANTINE-BASE");
    commit(cwd, "baseline");
    await syncCommand({ workspaceRoot: cwd });

    const relative = writeScenario(cwd, "SCEN-QUARANTINE-PENDING");
    writePendingSourceReceipt(cwd, relative, "d".repeat(64));
    const result = await syncCommand({ workspaceRoot: cwd });
    expect(result.exitCode).toBe(0);
    expect(result.quarantined).toEqual([
      expect.objectContaining({
        source: relative,
        code: "PENDING_SOURCE_HASH_DRIFT",
        fix: expect.stringContaining(`git add ${relative}`),
      }),
    ]);
    const store = branchStorePath(cwd, "main");
    expect(readSourceQuarantine(cwd, store)).toHaveLength(1);

    git(cwd, `add ${relative}`);
    // Git tracks the bytes now, so the recorded quarantine no longer holds.
    expect(readSourceQuarantine(cwd, store)).toHaveLength(0);
    const lifted = await syncCommand({ workspaceRoot: cwd });
    expect(lifted.quarantined).toBeUndefined();
    expect(cache(cwd).sourceEntityIds?.[relative]).toEqual([
      "SCEN-QUARANTINE-PENDING",
    ]);
  }, 120_000);

  test("a pending source whose file is gone is quarantined and keeps what it compiled", async () => {
    const cwd = await workspace();
    writeRequirement(cwd, "REQ-QUARANTINE-BASE");
    commit(cwd, "baseline");
    const relative = ".kb/requirements/REQ-QUARANTINE-LOST.md";
    writePendingSourceReceipt(cwd, relative, "e".repeat(64));
    const result = await syncCommand({ workspaceRoot: cwd });
    expect(result.quarantined).toEqual([
      expect.objectContaining({
        source: relative,
        code: "PENDING_SOURCE_MISSING",
        fix: expect.stringContaining("kibi branch recover --apply"),
      }),
    ]);
    expect(
      readSourceQuarantine(cwd, branchStorePath(cwd, "main")).map(
        ({ code }) => code,
      ),
    ).toEqual(["PENDING_SOURCE_MISSING"]);
  }, 120_000);

  test("a relationship into a quarantined source is counted on the quarantine, not reported as dangling", async () => {
    const cwd = await workspace();
    writeRequirement(cwd, "REQ-QUARANTINE-LINKED");
    commit(cwd, "baseline");
    await syncCommand({ workspaceRoot: cwd });

    writeRequirement(cwd, "REQ-QUARANTINE-BLOCKER");
    mkdirSync(path.join(cwd, ".kb/relationships"), { recursive: true });
    writeFileSync(
      path.join(cwd, ".kb/relationships/aa.yaml"),
      "relationships:\n  - id: rel-1\n    type: relates_to\n    from: REQ-QUARANTINE-LINKED\n    to: REQ-QUARANTINE-BLOCKER\n    created_at: '2026-01-01T00:00:00Z'\n    created_by: test\n    source: test\n",
    );
    commit(cwd, "link");
    const io = captureIo();
    restores.push(io.restore);
    const result = await syncCommand({ workspaceRoot: cwd });
    expect(result.quarantined).toEqual([
      expect.objectContaining({
        source: ".kb/requirements/REQ-QUARANTINE-BLOCKER.md",
        blockedRelationships: 1,
      }),
    ]);
    expect(io.warns.join("\n")).not.toContain("dangling relationship");
    expect(io.warns.join("\n")).toContain("Blocks 1 relationship(s)");
  }, 120_000);

  test("validate-only still refuses a requirement that fails ingestion", async () => {
    const cwd = await workspace();
    writeRequirement(cwd, "REQ-QUARANTINE-OLD");
    commit(cwd, "baseline");
    await syncCommand({ workspaceRoot: cwd });
    writeRequirement(cwd, "REQ-QUARANTINE-NEW");
    commit(cwd, "new");
    const failure = await syncCommand({
      validateOnly: true,
      workspaceRoot: cwd,
    }).catch((error: unknown) => error);
    expect(failure).toBeInstanceOf(SyncError);
    expect((failure as SyncError).code).toBe("INVENTORY_INGESTION_FAILED");
    expect((failure as SyncError).message).toContain(
      ".kb/requirements/REQ-QUARANTINE-NEW.md",
    );
  }, 120_000);
});

describe("quarantine of a no-op sync", () => {
  test("a sync with nothing changed still reports the quarantine it keeps", async () => {
    const cwd = await workspace();
    writeRequirement(cwd, "REQ-QUARANTINE-OLD");
    commit(cwd, "baseline");
    await syncCommand({ workspaceRoot: cwd });
    writeRequirement(cwd, "REQ-QUARANTINE-NEW");
    commit(cwd, "new");
    await syncCommand({ workspaceRoot: cwd });
    const io = captureIo();
    restores.push(io.restore);
    const again = await syncCommand({ workspaceRoot: cwd });
    expect(again.published).toBe(false);
    expect(again.quarantineCount).toBe(1);
    expect(io.logText()).toMatch(/no changes/);
    expect(io.warns.join("\n")).toContain("quarantined");
    expect(
      createHash("sha256")
        .update(readFileSync(path.join(cwd, ".kb/manifest.json")))
        .digest("hex"),
    ).toHaveLength(64);
  }, 120_000);
});
