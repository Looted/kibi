import { afterEach, describe, expect, test } from "bun:test";
import * as fs from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  type WorkspaceMutationLockFileSystem,
  acquireWorkspaceMutationLock,
  findUnfinishedRecoveryJournals,
  markWorkspaceMutationLockRecoveryRequired,
  reclaimDeadSourceLockPolicy,
  releaseWorkspaceMutationLock,
} from "../../src/operations/mutation/workspace-mutation-lock.js";

const workspaces: string[] = [];

afterEach(() => {
  for (const workspace of workspaces.splice(0))
    fs.rmSync(workspace, { recursive: true, force: true });
});

function workspace(): string {
  const root = fs.mkdtempSync(path.join(tmpdir(), "kibi-source-lock-"));
  fs.mkdirSync(path.join(root, ".kb"), { recursive: true });
  workspaces.push(root);
  return root;
}

function advancingClock(timeoutMs = 20): {
  timeoutMs: number;
  now: () => number;
  sleep: () => Promise<void>;
} {
  let current = 100;
  return {
    timeoutMs,
    now: () => current,
    sleep: async () => {
      current += 10;
    },
  };
}

function lockRecord(pid: number, token: string): string {
  return `${JSON.stringify({ pid, token, acquiredAt: 0 })}\n`;
}

describe("portable workspace mutation lock", () => {
  test("serializes interleaving Kibi writers until the owner releases", async () => {
    const root = workspace();
    const first = await acquireWorkspaceMutationLock(root);
    expect(
      fs.existsSync(
        path.join(
          root,
          ".kb",
          "recovery",
          "source-authoring.lock.acquire-guard",
        ),
      ),
    ).toBe(false);
    const second = acquireWorkspaceMutationLock(root, advancingClock());
    await expect(second).rejects.toMatchObject({
      code: "SOURCE_MUTATION_LOCK_TIMEOUT",
      retryable: true,
    });
    first.release();
    const replacement = await acquireWorkspaceMutationLock(root);
    replacement.release();
    expect(
      fs.existsSync(
        path.join(root, ".kb", "recovery", "source-authoring.lock"),
      ),
    ).toBe(false);
    expect(
      fs.existsSync(
        path.join(
          root,
          ".kb",
          "recovery",
          "source-authoring.lock.acquire-guard",
        ),
      ),
    ).toBe(false);
  });

  test("fails closed without mutating a dead lock", async () => {
    const root = workspace();
    const lockPath = path.join(
      root,
      ".kb",
      "recovery",
      "source-authoring.lock",
    );
    const ownerPath = path.join(lockPath, "owner.json");
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    fs.mkdirSync(lockPath);
    const original = lockRecord(99999999, "dead-owner");
    fs.writeFileSync(ownerPath, original);
    let unlinkCalls = 0;
    let rmdirCalls = 0;
    const fileSystem: WorkspaceMutationLockFileSystem = {
      mkdirSync: (target, options) => fs.mkdirSync(target, options),
      readFileSync: (target) => fs.readFileSync(target, "utf8"),
      writeFileSync: (target, data, options) =>
        fs.writeFileSync(target, data, options),
      unlinkSync: (target) => {
        unlinkCalls += 1;
        fs.unlinkSync(target);
      },
      rmdirSync: (target) => {
        rmdirCalls += 1;
        fs.rmdirSync(target);
      },
    };
    let thrown: unknown;
    try {
      await acquireWorkspaceMutationLock(root, {
        fileSystem,
        isProcessAlive: () => false,
      });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toMatchObject({
      code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      retryable: false,
    });
    expect(unlinkCalls).toBe(0);
    expect(rmdirCalls).toBe(0);
    expect(fs.readFileSync(ownerPath, "utf8")).toBe(original);
    expect(fs.existsSync(lockPath)).toBe(true);
  });

  test("fails closed without mutating corrupt, empty, or replacement locks", async () => {
    const root = workspace();
    const lockPath = path.join(
      root,
      ".kb",
      "recovery",
      "source-authoring.lock",
    );
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    for (const content of ["not-json", ""] as const) {
      fs.mkdirSync(lockPath);
      const ownerPath = path.join(lockPath, "owner.json");
      fs.writeFileSync(ownerPath, content);
      let unlinkCalls = 0;
      let rmdirCalls = 0;
      const fileSystem: WorkspaceMutationLockFileSystem = {
        mkdirSync: (target, options) => fs.mkdirSync(target, options),
        readFileSync: (target) => fs.readFileSync(target, "utf8"),
        writeFileSync: (target, data, options) =>
          fs.writeFileSync(target, data, options),
        unlinkSync: () => {
          unlinkCalls += 1;
        },
        rmdirSync: () => {
          rmdirCalls += 1;
        },
      };
      // A clock that reaches the acquisition deadline without waiting.
      let clock = 0;
      await expect(
        acquireWorkspaceMutationLock(root, {
          fileSystem,
          isProcessAlive: () => false,
          now: () => clock,
          sleep: async () => {
            clock += 1000;
          },
        }),
      ).rejects.toMatchObject({
        code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
        retryable: false,
      });
      expect(unlinkCalls).toBe(0);
      expect(rmdirCalls).toBe(0);
      expect(fs.readFileSync(ownerPath, "utf8")).toBe(content);
      expect(fs.existsSync(lockPath)).toBe(true);
      fs.rmSync(lockPath, { recursive: true, force: true });
    }

    fs.writeFileSync(lockPath, lockRecord(99999999, "old-owner"));
    const replacement = lockRecord(99999998, "replacement-owner");
    let replaced = false;
    let unlinkCalls = 0;
    let rmdirCalls = 0;
    const fileSystem: WorkspaceMutationLockFileSystem = {
      mkdirSync: (target, options) => fs.mkdirSync(target, options),
      readFileSync: (target) => {
        const value = fs.readFileSync(target, "utf8");
        if (!replaced && target === lockPath) {
          replaced = true;
          fs.writeFileSync(lockPath, replacement);
        }
        return value;
      },
      writeFileSync: (target, data, options) =>
        fs.writeFileSync(target, data, options),
      unlinkSync: () => {
        unlinkCalls += 1;
      },
      rmdirSync: () => {
        rmdirCalls += 1;
      },
    };
    await expect(
      acquireWorkspaceMutationLock(root, {
        fileSystem,
        isProcessAlive: () => false,
      }),
    ).rejects.toMatchObject({
      code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      retryable: false,
    });
    expect(unlinkCalls).toBe(0);
    expect(rmdirCalls).toBe(0);
    expect(fs.readFileSync(lockPath, "utf8")).toBe(replacement);
  });

  test("reports committed release failure as non-retryable", async () => {
    const root = workspace();
    const base: WorkspaceMutationLockFileSystem = {
      mkdirSync: (target, options) => fs.mkdirSync(target, options),
      readFileSync: (target) => fs.readFileSync(target, "utf8"),
      writeFileSync: (target, data, options) =>
        fs.writeFileSync(target, data, options),
      unlinkSync: (target) => fs.unlinkSync(target),
      rmdirSync: () => {
        const error = Object.assign(new Error("busy"), { code: "EBUSY" });
        throw error;
      },
    };
    const handle = await acquireWorkspaceMutationLock(root, {
      fileSystem: base,
    });
    expect(() => releaseWorkspaceMutationLock(handle, undefined, true)).toThrow(
      /do not retry/,
    );
    try {
      releaseWorkspaceMutationLock(handle);
    } catch {
      // The lock intentionally remains fail-closed for operator cleanup.
    }
  });

  test("rereads a briefly missing owner through publish and release windows", async () => {
    const root = workspace();
    const lockPath = path.join(
      root,
      ".kb",
      "recovery",
      "source-authoring.lock",
    );
    const ownerPath = path.join(lockPath, "owner.json");
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    // Simulate another holder caught between mkdir and owner publish.
    fs.mkdirSync(lockPath);
    let ownerReads = 0;
    let sleeps = 0;
    const fileSystem: WorkspaceMutationLockFileSystem = {
      mkdirSync: (target, options) => fs.mkdirSync(target, options),
      readFileSync: (target) => {
        if (target === ownerPath) {
          ownerReads += 1;
          if (ownerReads === 1) {
            throw Object.assign(new Error("missing"), { code: "ENOENT" });
          }
        }
        return fs.readFileSync(target, "utf8");
      },
      writeFileSync: (target, data, options) =>
        fs.writeFileSync(target, data, options),
      unlinkSync: (target) => fs.unlinkSync(target),
      rmdirSync: (target) => fs.rmdirSync(target),
    };
    const handle = await acquireWorkspaceMutationLock(root, {
      fileSystem,
      isProcessAlive: () => true,
      timeoutMs: 1000,
      sleep: async () => {
        sleeps += 1;
        if (sleeps === 1) {
          // The concurrent holder finishes publishing its owner metadata.
          fs.writeFileSync(ownerPath, lockRecord(999999, "publisher"));
        }
        if (sleeps === 2) {
          // ...and then releases: owner unlinked, directory not yet removed.
          fs.rmSync(lockPath, { recursive: true, force: true });
        }
      },
    });
    expect(sleeps).toBeGreaterThanOrEqual(2);
    handle.release();
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  test("fails closed when owner metadata stays missing for the whole acquisition window", async () => {
    const root = workspace();
    const lockPath = path.join(
      root,
      ".kb",
      "recovery",
      "source-authoring.lock",
    );
    fs.mkdirSync(path.dirname(lockPath), { recursive: true });
    fs.mkdirSync(lockPath);
    let unlinkCalls = 0;
    let rmdirCalls = 0;
    let rereads = 0;
    let clock = 0;
    const fileSystem: WorkspaceMutationLockFileSystem = {
      mkdirSync: (target, options) => fs.mkdirSync(target, options),
      readFileSync: () => {
        rereads += 1;
        throw Object.assign(new Error("missing"), { code: "ENOENT" });
      },
      writeFileSync: (target, data, options) =>
        fs.writeFileSync(target, data, options),
      unlinkSync: () => {
        unlinkCalls += 1;
      },
      rmdirSync: () => {
        rmdirCalls += 1;
      },
    };
    await expect(
      acquireWorkspaceMutationLock(root, {
        fileSystem,
        timeoutMs: 15_000,
        now: () => clock,
        sleep: async () => {
          clock += 1000;
        },
      }),
    ).rejects.toMatchObject({
      code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      retryable: false,
      message: expect.stringContaining(
        "is missing for the whole acquisition window",
      ),
    });
    expect(rereads).toBeGreaterThanOrEqual(6);
    expect(unlinkCalls).toBe(0);
    expect(rmdirCalls).toBe(0);
    expect(fs.existsSync(lockPath)).toBe(true);
  });

  test("reclaimDeadSourceLockPolicy reclaims a dead-PID lock when no unfinished recovery journal exists", async () => {
    const root = workspace();
    const recoveryDir = path.join(root, ".kb", "recovery");
    const lockPath = path.join(recoveryDir, "source-authoring.lock");
    fs.mkdirSync(lockPath, { recursive: true });
    fs.writeFileSync(
      path.join(lockPath, "owner.json"),
      JSON.stringify({ pid: 2_147_000_000, token: "dead-tok", acquiredAt: 1 }),
    );
    fs.writeFileSync(
      path.join(recoveryDir, "bootstrap-done.json"),
      JSON.stringify({ state: "committed" }),
    );
    fs.writeFileSync(
      path.join(recoveryDir, "source-writes-rolledback.json"),
      JSON.stringify({ state: "rolled_back" }),
    );
    fs.writeFileSync(
      path.join(recoveryDir, "bootstrap-rejected.json"),
      JSON.stringify({ state: "rejected" }),
    );

    const handle = await acquireWorkspaceMutationLock(root, {
      ...reclaimDeadSourceLockPolicy(root),
      isProcessAlive: () => false,
    });
    try {
      expect(handle.reclaimed).toHaveLength(1);
      expect(handle.reclaimed?.[0]?.pid).toBe(2_147_000_000);
    } finally {
      handle.release();
    }
    expect(fs.existsSync(lockPath)).toBe(false);
  });

  test("reclaimDeadSourceLockPolicy refuses reclaim when an unfinished recovery journal exists", async () => {
    const root = workspace();
    const recoveryDir = path.join(root, ".kb", "recovery");
    const lockPath = path.join(recoveryDir, "source-authoring.lock");
    fs.mkdirSync(lockPath, { recursive: true });
    fs.writeFileSync(
      path.join(lockPath, "owner.json"),
      JSON.stringify({ pid: 2_147_000_000, token: "dead-tok", acquiredAt: 1 }),
    );
    fs.writeFileSync(
      path.join(recoveryDir, "plan-apply-abc.json"),
      JSON.stringify({ state: "repair_required" }),
    );

    expect(findUnfinishedRecoveryJournals(root)).toEqual(["plan-apply-abc"]);
    expect(
      findUnfinishedRecoveryJournals(root, {
        ignoreJournalId: "plan-apply-abc",
      }),
    ).toEqual([]);
    await expect(
      acquireWorkspaceMutationLock(root, {
        ...reclaimDeadSourceLockPolicy(root),
        isProcessAlive: () => false,
      }),
    ).rejects.toMatchObject({
      code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      retryable: false,
      message: expect.stringContaining('recoveryJournalId: "plan-apply-abc"'),
    });
    expect(fs.existsSync(lockPath)).toBe(true);
  });

  test("findUnfinishedRecoveryJournals fails closed when recovery path is unreadable", () => {
    const root = workspace();
    const kbDir = path.join(root, ".kb");
    fs.mkdirSync(kbDir, { recursive: true });
    fs.writeFileSync(path.join(kbDir, "recovery"), "not-a-directory");
    expect(findUnfinishedRecoveryJournals(root)).toEqual([
      "<unreadable-recovery-dir>",
    ]);

    const root2 = workspace();
    const recoveryDir = path.join(root2, ".kb", "recovery");
    fs.mkdirSync(recoveryDir, { recursive: true });
    fs.writeFileSync(path.join(recoveryDir, "corrupt-journal.json"), "{");
    expect(findUnfinishedRecoveryJournals(root2)).toEqual(["corrupt-journal"]);
  });

  test("refuses automatic reclaim when lock is explicitly marked recovery-required", async () => {
    const root = workspace();
    const lockPath = path.join(
      root,
      ".kb",
      "recovery",
      "source-authoring.lock",
    );
    fs.mkdirSync(lockPath, { recursive: true });
    fs.writeFileSync(
      path.join(lockPath, "owner.json"),
      JSON.stringify({ pid: 2_147_000_000, token: "dead-tok", acquiredAt: 1 }),
    );
    markWorkspaceMutationLockRecoveryRequired(root, "rollback failed");

    await expect(
      acquireWorkspaceMutationLock(root, {
        ...reclaimDeadSourceLockPolicy(root),
        isProcessAlive: () => false,
      }),
    ).rejects.toMatchObject({
      code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      retryable: false,
      message: expect.stringContaining("rollback failed"),
    });
    expect(fs.existsSync(lockPath)).toBe(true);

    // Malformed recovery-required marker also stays fail-closed.
    fs.writeFileSync(path.join(lockPath, "recovery-required.json"), "{");
    await expect(
      acquireWorkspaceMutationLock(root, {
        ...reclaimDeadSourceLockPolicy(root),
        isProcessAlive: () => false,
      }),
    ).rejects.toMatchObject({
      code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      retryable: false,
      message: expect.stringContaining("explicit recovery-required marker"),
    });
  });
});
