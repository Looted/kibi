import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { InputError, OperationError } from "../../../src/cli-errors.js";
import {
  type DeadLockHolder,
  WorkspaceMutationLockError,
  type WorkspaceMutationLockOptions,
  acquireWorkspaceMutationLock,
  classifySourceMutationFailure,
  findUnfinishedRecoveryJournals,
  markWorkspaceMutationLockRecoveryRequired,
  reclaimDeadSourceLockPolicy,
  releaseWorkspaceMutationLock,
  withWorkspaceMutationLock,
} from "../../../src/operations/mutation/workspace-mutation-lock.js";
import {
  type Memory,
  errno,
  failure,
  memoryFs,
  record,
  sleepingClock,
} from "./lock-fixtures.js";

const ROOT = "/ws";
const PARENT = "/ws/.kb/recovery";
const TARGET = "/ws/.kb/recovery/source-authoring.lock";
const OWNER = `${TARGET}/owner.json`;
const CLAIM = `${TARGET}.reclaim`;
const CLEANUP = `To clean it safely, verify no operation is active, inspect ${OWNER}, then run \`kibi engine janitor --apply\` (or remove ${TARGET})`;
const QUIESCE =
  "Quiesce all Kibi and source-mutating writers, then run `kibi engine janitor --apply` (or manually verify the owner metadata and remove the lock only after confirming no operation is active)";

function optionsFor(
  memory: Memory,
  extra: Partial<WorkspaceMutationLockOptions> = {},
) {
  const { now, sleep, sleeps } = sleepingClock();
  const options: WorkspaceMutationLockOptions = {
    timeoutMs: 100,
    now,
    sleep,
    fileSystem: memory.fileSystem,
    isProcessAlive: () => true,
    ...extra,
  };
  return { options, sleeps };
}

function held(memory: Memory, content?: string) {
  memory.dirs.add(TARGET);
  if (content !== undefined) memory.files.set(OWNER, content);
}

const recovery = (detail: string) => ({
  name: "OperationError",
  code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
  retryable: false,
  message: `workspace mutation lock at ${TARGET} requires operator recovery: ${detail}. ${QUIESCE}`,
});

const timeout = (blocker: string, ms = 100) => ({
  name: "OperationError",
  code: "SOURCE_MUTATION_LOCK_TIMEOUT",
  retryable: true,
  message: `workspace mutation lock is ${blocker}; acquisition timed out after ${ms}ms before this writer could take it; retry once the lock is free to avoid a lost update`,
});

async function acquireWith(
  memory: Memory,
  extra: Partial<WorkspaceMutationLockOptions> = {},
) {
  const { options, sleeps } = optionsFor(memory, extra);
  const outcome = await failure(() =>
    acquireWorkspaceMutationLock(ROOT, options),
  );
  return { outcome, sleeps };
}

describe("acquireWorkspaceMutationLock", () => {
  test("creates the lock and records its owner", async () => {
    const memory = memoryFs();
    const { options, sleeps } = optionsFor(memory);
    const handle = await acquireWorkspaceMutationLock(ROOT, options);
    expect(Object.keys(handle)).toStrictEqual(["release"]);
    expect(memory.calls).toStrictEqual([
      `mkdir ${PARENT}`,
      "  recursive",
      `mkdir ${TARGET}`,
      expect.stringMatching(/^write \S+\/owner\.json\.\S+\.tmp$/),
      '  {"encoding":"utf8","flag":"wx"}',
      expect.stringMatching(/^rename \S+\.tmp -> \S+\/owner\.json$/),
    ]);
    expect([...memory.files.keys()]).toStrictEqual([OWNER]);
    expect(sleeps).toStrictEqual([]);
    const owner = JSON.parse(memory.files.get(OWNER) as string);
    expect(Object.keys(owner)).toStrictEqual(["pid", "token", "acquiredAt"]);
    expect(owner.pid).toBe(process.pid);
    expect(owner.acquiredAt).toBe(1000);
    expect(owner.token).toMatch(
      new RegExp(`^${process.pid}-\\d{13}-[a-z0-9]{1,8}$`),
    );
    expect(memory.files.get(OWNER)).toEndWith("}\n");

    memory.calls.length = 0;
    handle.release();
    expect(memory.calls).toStrictEqual([
      `read ${OWNER}`,
      `unlink ${OWNER}`,
      `rmdir ${TARGET}`,
    ]);
    handle.release();
    expect(memory.calls).toHaveLength(3);
    expect([...memory.dirs]).toStrictEqual([PARENT]);
  });

  test("places the lock at a configured path", async () => {
    const memory = memoryFs();
    const { options } = optionsFor(memory, {
      lockFileRelative: path.join("x", "y.lock"),
    });
    await acquireWorkspaceMutationLock(ROOT, options);
    expect(memory.calls.slice(0, 3)).toStrictEqual([
      "mkdir /ws/x",
      "  recursive",
      "mkdir /ws/x/y.lock",
    ]);
  });

  test("refuses when the lock parent cannot be created", async () => {
    const memory = memoryFs();
    memory.fail(
      "mkdir",
      PARENT,
      errno("EBUSY"),
      errno("EBUSY"),
      errno("EBUSY"),
    );
    expect((await acquireWith(memory)).outcome).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to create workspace mutation lock parent at ${PARENT} after 3 attempt(s): EBUSY: EBUSY happened`,
    });
  });

  test("retries each transient error and gives up on others", async () => {
    for (const code of ["EBUSY", "EAGAIN", "EINTR", "EPERM"]) {
      const memory = memoryFs();
      memory.fail("mkdir", PARENT, errno(code), errno(code));
      expect((await acquireWith(memory)).outcome).toBe("ok");
    }
    for (const [error, detail] of [
      [errno("ENOSPC"), "ENOSPC: ENOSPC happened"],
      [new Error("plain"), "plain"],
      ["text", "text"],
      [null, "null"],
    ] as const) {
      const memory = memoryFs();
      memory.fail("mkdir", PARENT, error);
      expect((await acquireWith(memory)).outcome).toStrictEqual({
        name: "WorkspaceMutationLockError",
        message: `failed to create workspace mutation lock parent at ${PARENT} after 1 attempt(s): ${detail}`,
      });
    }
  });

  test("refuses a lock directory that fails other than by existing", async () => {
    const memory = memoryFs();
    memory.fail("mkdir", TARGET, errno("EACCES"));
    expect((await acquireWith(memory)).outcome).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to acquire workspace mutation lock directory at ${TARGET} after 1 attempt(s): EACCES: EACCES happened`,
    });
  });

  test("waits for a live holder until the deadline", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    const { outcome, sleeps } = await acquireWith(memory);
    expect(outcome).toStrictEqual(timeout("held by pid 42"));
    expect(sleeps).toStrictEqual([25, 25, 25]);
    const legacy = memoryFs();
    legacy.files.set(TARGET, record(7));
    expect((await acquireWith(legacy)).outcome).toStrictEqual(
      timeout("held by pid 7"),
    );
  });

  test("never tries once the deadline has passed", async () => {
    const memory = memoryFs();
    expect((await acquireWith(memory, { timeoutMs: 0 })).outcome).toStrictEqual(
      timeout("unknown", 0),
    );
  });

  test("waits for an owner record that is published late", async () => {
    const memory = memoryFs();
    held(memory);
    const { options, sleeps } = optionsFor(memory, { timeoutMs: 15_000 });
    const outcome = await failure(() =>
      acquireWorkspaceMutationLock(ROOT, {
        ...options,
        sleep: async (ms) => {
          await options.sleep?.(ms);
          // Published twelve seconds after the lock directory, then released.
          if (sleeps.length === 300) memory.files.set(OWNER, record(42));
          if (sleeps.length === 301) {
            memory.files.delete(OWNER);
            memory.dirs.delete(TARGET);
          }
        },
      }),
    );
    expect(outcome).toBe("ok");
    expect(sleeps).toHaveLength(301);
  });

  test("a missing owner for the whole window needs recovery", async () => {
    const memory = memoryFs();
    held(memory);
    const { outcome, sleeps } = await acquireWith(memory, {
      timeoutMs: 15_000,
    });
    // The clock moves 40 ms a sleep.
    expect(sleeps).toStrictEqual(Array(375).fill(25));
    expect(outcome).toHaveProperty(
      "code",
      "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
    );
    expect(outcome).toStrictEqual({
      name: "OperationError",
      code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      retryable: false,
      message: `workspace mutation lock at ${TARGET} requires operator recovery: lock owner metadata is missing for the whole acquisition window. ${QUIESCE}`,
    });
  });

  test("an owner that appears after a reread is a live holder again", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    memory.fail("read", OWNER, errno("ENOENT"));
    const { outcome, sleeps } = await acquireWith(memory);
    expect(outcome).toStrictEqual(timeout("held by pid 42"));
    expect(sleeps).toStrictEqual([25, 25, 25]);
  });

  test("an owner that cannot be read needs recovery", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    memory.fail("read", OWNER, errno("EIO"));
    expect((await acquireWith(memory)).outcome).toStrictEqual(
      recovery("lock owner metadata is missing or unverifiable"),
    );
  });

  test("corrupt metadata needs recovery", async () => {
    for (const content of [
      "{",
      "5",
      "null",
      JSON.stringify({ token: "t", acquiredAt: 1 }),
      JSON.stringify({ pid: "1", token: "t", acquiredAt: 1 }),
      JSON.stringify({ pid: 1, token: 2, acquiredAt: 1 }),
      JSON.stringify({ pid: 1, token: "t", acquiredAt: "1" }),
    ]) {
      const memory = memoryFs();
      held(memory, content);
      expect([content, (await acquireWith(memory)).outcome]).toStrictEqual([
        content,
        recovery("lock owner metadata is corrupt or unverifiable"),
      ]);
    }
    const legacy = memoryFs();
    legacy.files.set(TARGET, "[]");
    expect((await acquireWith(legacy)).outcome).toStrictEqual(
      recovery("legacy lock metadata is corrupt or unverifiable"),
    );
  });

  test("a holder that cannot be verified needs recovery", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    expect(
      (
        await acquireWith(memory, {
          isProcessAlive: () => {
            throw new Error("no");
          },
        })
      ).outcome,
    ).toStrictEqual(recovery("holder pid 42 could not be verified as live"));
    const odd = memoryFs();
    held(odd, record(1.5));
    expect(
      (await acquireWith(odd, { isProcessAlive: undefined })).outcome,
    ).toStrictEqual(recovery("holder pid 1.5 could not be verified as live"));
  });

  test("judges the holder with the real process table by default", async () => {
    const dead = spawnSync("true").pid as number;
    const memory = memoryFs();
    held(memory, record(dead));
    expect(
      (await acquireWith(memory, { isProcessAlive: undefined })).outcome,
    ).toStrictEqual(recovery(`holder pid ${dead} is not live`));
    const live = memoryFs();
    held(live, record(process.pid));
    expect(
      (await acquireWith(live, { isProcessAlive: undefined })).outcome,
    ).toStrictEqual(timeout(`held by pid ${process.pid}`));
  });

  test("a dead holder needs recovery unless reclaim is allowed", async () => {
    for (const extra of [
      {},
      { reclaimDeadHolder: () => false },
      {
        reclaimDeadHolder: () => true,
        fileSystem: { ...memoryFs().fileSystem, renameSync: undefined },
      },
    ]) {
      const memory = memoryFs();
      held(memory, record(42));
      const fileSystem =
        "fileSystem" in extra
          ? { ...memory.fileSystem, renameSync: undefined }
          : memory.fileSystem;
      expect(
        (
          await acquireWith(memory, {
            isProcessAlive: () => false,
            ...extra,
            fileSystem,
          })
        ).outcome,
      ).toStrictEqual(recovery("holder pid 42 is not live"));
    }
    const legacy = memoryFs();
    legacy.files.set(TARGET, record(7));
    const asked: DeadLockHolder[] = [];
    expect(
      (
        await acquireWith(legacy, {
          isProcessAlive: () => false,
          reclaimDeadHolder: (holder) => {
            asked.push(holder);
            return true;
          },
        })
      ).outcome,
    ).toStrictEqual(recovery("holder pid 7 is not live"));
    expect(asked).toStrictEqual([]);
  });
});

describe("reclaiming a dead holder's lock", () => {
  async function reclaim(
    memory: Memory,
    extra: Partial<WorkspaceMutationLockOptions> = {},
  ) {
    const asked: DeadLockHolder[] = [];
    const { options, sleeps } = optionsFor(memory, {
      isProcessAlive: (pid) => pid !== 42,
      reclaimDeadHolder: (holder) => {
        asked.push(holder);
        return true;
      },
      ...extra,
    });
    const outcome = await failure(async () => {
      const handle = await acquireWorkspaceMutationLock(ROOT, options);
      return handle;
    });
    return { outcome, sleeps, asked, options };
  }

  test("moves the lock aside, removes it and reports the holder", async () => {
    const memory = memoryFs();
    held(memory, record(42, "dead-token"));
    const asked: DeadLockHolder[] = [];
    const { options, sleeps } = optionsFor(memory, {
      isProcessAlive: () => false,
      reclaimDeadHolder: (holder) => {
        asked.push(holder);
        return true;
      },
    });
    const handle = await acquireWorkspaceMutationLock(ROOT, options);
    expect(asked).toStrictEqual([
      { pid: 42, token: "dead-token", acquiredAt: 1 },
    ]);
    expect(handle.reclaimed).toStrictEqual([
      {
        pid: 42,
        token: "dead-token",
        acquiredAt: 1,
        reclaimedAt: 1000,
        reclaimedByPid: process.pid,
      },
    ]);
    expect(sleeps).toStrictEqual([]);
    const token = JSON.parse(memory.files.get(OWNER) as string).token;
    const tombstone = `${TARGET}.reclaimed-${token}`;
    expect(memory.calls.slice(2, 13)).toStrictEqual([
      `mkdir ${TARGET}`,
      `read ${OWNER}`,
      `read ${OWNER}`,
      `mkdir ${CLAIM}`,
      `read ${OWNER}`,
      `rename ${TARGET} -> ${tombstone}`,
      `read ${tombstone}/owner.json`,
      `unlink ${tombstone}/owner.json`,
      `rmdir ${tombstone}`,
      `rmdir ${CLAIM}`,
      `mkdir ${TARGET}`,
    ]);
    expect([...memory.dirs].sort()).toStrictEqual([PARENT, TARGET]);
  });

  test("retries when another reclaimer moved the lock first", async () => {
    for (const code of ["ENOENT", "EEXIST", "ENOTEMPTY"]) {
      const memory = memoryFs();
      held(memory, record(42));
      memory.fail("rename", TARGET, errno(code));
      const { outcome, sleeps } = await reclaim(memory);
      expect([
        code,
        typeof outcome === "object" && "release" in outcome,
      ]).toStrictEqual([code, false]);
      expect(sleeps).toStrictEqual([25]);
    }
  });

  test("refuses when the lock cannot be moved", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    memory.fail("rename", TARGET, errno("EIO"));
    expect((await reclaim(memory)).outcome).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to reclaim workspace mutation lock at ${TARGET} from dead pid 42: EIO: EIO happened`,
    });
  });

  /** Each way the owner record can stop naming the dead holder. */
  const ownerChanges = [
    (memory: Memory) => memory.files.set(OWNER, record(43, "new")),
    (memory: Memory) => memory.files.delete(OWNER),
    (memory: Memory) => memory.files.set(OWNER, "{"),
  ];

  /** The lock writer 43 holds is released two sleeps later. */
  function releasedAfterTwoSleeps(memory: Memory, extra = {}) {
    const { options, sleeps } = optionsFor(memory, {
      timeoutMs: 1000,
      isProcessAlive: (pid) => pid !== 42,
      reclaimDeadHolder: () => true,
      ...extra,
    });
    const outcome = failure(() =>
      acquireWorkspaceMutationLock(ROOT, {
        ...options,
        sleep: async (ms) => {
          await options.sleep?.(ms);
          if (sleeps.length === 1) memory.files.set(OWNER, record(43, "new"));
          else {
            memory.files.delete(OWNER);
            memory.dirs.delete(TARGET);
          }
        },
      }),
    );
    return { outcome, sleeps };
  }

  test("leaves the next holder's lock when the probed holder had released", async () => {
    for (const change of ownerChanges) {
      const memory = memoryFs();
      held(memory, record(42));
      const { outcome, sleeps } = releasedAfterTwoSleeps(memory, {
        isProcessAlive: (pid: number) => {
          if (pid !== 42) return true;
          // Holder 42 releases and exits between the read and the probe.
          change(memory);
          return false;
        },
      });
      expect(await outcome).toBe("ok");
      expect(sleeps).toStrictEqual([25, 25]);
      expect(
        memory.calls.filter((call) => call.startsWith(`rename ${TARGET} `)),
      ).toStrictEqual([]);
    }
  });

  test("times out on a later writer when the deadline follows a release", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    const { outcome } = await acquireWith(memory, {
      timeoutMs: 30,
      reclaimDeadHolder: () => true,
      isProcessAlive: () => {
        memory.files.set(OWNER, record(43, "new"));
        return false;
      },
    });
    expect(outcome).toStrictEqual(timeout("held by a later writer", 30));
  });

  test("does not refuse a released holder for the next holder's journals", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    const { outcome } = releasedAfterTwoSleeps(memory, {
      reclaimDeadHolder: () => {
        // The next holder has the lock and an unfinished journal by now.
        memory.files.set(OWNER, record(43, "new"));
        return false;
      },
      deadHolderRefusalDetail: () => "unfinished journal",
    });
    expect(await outcome).toBe("ok");
  });

  test("fails closed when the moved lock is not the dead holder's", async () => {
    for (const change of ownerChanges) {
      const memory = memoryFs();
      held(memory, record(42));
      // Only an outside actor can change the lock under the claim.
      memory.fail("rename", TARGET, () => {
        change(memory);
      });
      const { outcome } = await reclaim(memory);
      const message = (outcome as { message: string }).message;
      const tombstone = message.slice(
        message.indexOf(`${TARGET} and `) + TARGET.length + 5,
        message.indexOf(" before removing"),
      );
      expect(tombstone).toStartWith(`${TARGET}.reclaimed-${process.pid}-`);
      expect(outcome).toStrictEqual({
        name: "OperationError",
        code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
        retryable: false,
        message: `workspace mutation lock at ${TARGET} changed owner while it was reclaimed from dead pid 42. Quiesce all Kibi and source-mutating writers, then verify ${TARGET} and ${tombstone} before removing either`,
      });
      expect([...memory.dirs].sort()).toStrictEqual([PARENT, tombstone]);
    }
  });

  test("ignores a moved owner file that is already gone", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    const { options } = optionsFor(memory, {
      isProcessAlive: () => false,
      reclaimDeadHolder: () => true,
      fileSystem: {
        ...memory.fileSystem,
        unlinkSync: (target) => {
          if (target.includes(".reclaimed-")) {
            memory.files.delete(target);
            throw errno("ENOENT");
          }
          memory.fileSystem.unlinkSync(target);
        },
      },
    });
    const handle = await acquireWorkspaceMutationLock(ROOT, options);
    expect(handle.reclaimed).toHaveLength(1);
  });

  test("refuses when the moved lock cannot be removed", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    const { options } = optionsFor(memory, {
      isProcessAlive: () => false,
      reclaimDeadHolder: () => true,
      fileSystem: {
        ...memory.fileSystem,
        rmdirSync: (target) => {
          if (target.includes(".reclaimed-")) throw errno("EIO");
          memory.fileSystem.rmdirSync(target);
        },
      },
    });
    const outcome = (await failure(() =>
      acquireWorkspaceMutationLock(ROOT, options),
    )) as { name: string; message: string };
    expect(outcome.name).toBe("WorkspaceMutationLockError");
    expect(outcome.message).toMatch(
      /^failed to remove workspace mutation lock directory at \S+\.reclaimed-\S+ after 1 attempt\(s\): EIO: EIO happened; lock remains fail-closed\. /,
    );
  });
});

/** A filesystem that cannot rename, so the owner record is written in place. */
function direct(memory: Memory): Partial<WorkspaceMutationLockOptions> {
  return { fileSystem: { ...memory.fileSystem, renameSync: undefined } };
}

/** A memory filesystem whose calls on the staged owner file can be changed. */
function onStaged(
  memory: Memory,
  outcomes: Partial<Record<"write" | "rename" | "unlink", unknown[]>>,
): Partial<WorkspaceMutationLockOptions> {
  const next = (op: "write" | "rename" | "unlink", target: string) => {
    if (!target.endsWith(".tmp")) return;
    const error = outcomes[op]?.shift();
    if (error !== undefined) throw error;
  };
  return {
    fileSystem: {
      ...memory.fileSystem,
      writeFileSync: (target, data, options) => {
        next("write", target);
        memory.fileSystem.writeFileSync(target, data, options);
      },
      renameSync: (from, to) => {
        next("rename", from);
        memory.fileSystem.renameSync(from, to);
      },
      unlinkSync: (target) => {
        next("unlink", target);
        memory.fileSystem.unlinkSync(target);
      },
    },
  };
}

describe("publishing the owner record", () => {
  test("writes the record in place when the filesystem cannot rename", async () => {
    const memory = memoryFs();
    const { options } = optionsFor(memory, direct(memory));
    const handle = await acquireWorkspaceMutationLock(ROOT, options);
    expect(memory.calls.slice(3)).toStrictEqual([
      `write ${OWNER}`,
      '  {"encoding":"utf8","flag":"wx"}',
    ]);
    handle.release();
    expect([...memory.dirs]).toStrictEqual([PARENT]);
  });

  test("retries a transient failure to write or move the staged record", async () => {
    for (const op of ["write", "rename"] as const) {
      const memory = memoryFs();
      const { outcome } = await acquireWith(
        memory,
        onStaged(memory, { [op]: [errno("EBUSY")] }),
      );
      expect(outcome).toBe("ok");
      expect([...memory.files.keys()]).toStrictEqual([OWNER]);
    }
  });

  test("leaves nothing behind when the record cannot be published", async () => {
    for (const op of ["write", "rename"] as const) {
      const memory = memoryFs();
      const { outcome } = await acquireWith(
        memory,
        onStaged(memory, { [op]: [errno("ENOSPC")] }),
      );
      expect(outcome).toStrictEqual({
        name: "WorkspaceMutationLockError",
        message: `failed to initialize workspace mutation lock owner at ${OWNER}: ENOSPC: ENOSPC happened; lock directory cleanup completed`,
      });
      expect([...memory.files.keys()]).toStrictEqual([]);
      expect([...memory.dirs]).toStrictEqual([PARENT]);
    }
  });

  test("reports a staged record that cannot be removed", async () => {
    const memory = memoryFs();
    const { outcome } = await acquireWith(
      memory,
      onStaged(memory, {
        rename: [errno("ENOSPC")],
        unlink: [errno("EIO")],
      }),
    );
    expect((outcome as { message: string }).message).toContain(
      `lock remains fail-closed at ${TARGET}; staged owner cleanup: failed to remove workspace mutation lock owner at ${OWNER}.`,
    );
  });
});

describe("waiting on another live writer", () => {
  test("waits while the owner file is still empty", async () => {
    for (const partial of ["", " \n"]) {
      const memory = memoryFs();
      held(memory, partial);
      const { options, sleeps } = optionsFor(memory, { timeoutMs: 1000 });
      const handle = await acquireWorkspaceMutationLock(ROOT, {
        ...options,
        sleep: async (ms) => {
          await options.sleep?.(ms);
          if (sleeps.length === 1) memory.files.set(OWNER, record(42));
          else {
            memory.files.delete(OWNER);
            memory.dirs.delete(TARGET);
          }
        },
      });
      expect(sleeps).toStrictEqual([25, 25]);
      handle.release();
    }
  });

  test("an owner file that stays empty needs recovery", async () => {
    const memory = memoryFs();
    held(memory, "");
    expect((await acquireWith(memory)).outcome).toStrictEqual(
      recovery("lock owner metadata is empty for the whole acquisition window"),
    );
    expect(memory.files.get(OWNER)).toBe("");
  });

  test("never adds up the brief missing windows of successive holders", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    // Every other observation finds no owner file, ten times over.
    let reads = 0;
    const { options, sleeps } = optionsFor(memory, { timeoutMs: 800 });
    const outcome = await failure(() =>
      acquireWorkspaceMutationLock(ROOT, {
        ...options,
        fileSystem: {
          ...memory.fileSystem,
          readFileSync: (target) => {
            if (target !== OWNER) throw errno("EISDIR");
            reads += 1;
            if (reads % 2 === 1) throw errno("ENOENT");
            return record(42);
          },
        },
      }),
    );
    expect(sleeps).toHaveLength(20);
    expect(outcome).toStrictEqual(timeout("held by pid 42", 800));
  });

  test("times out, not fails, when the deadline lands in a brief window", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    const { options } = optionsFor(memory);
    const outcome = await failure(() =>
      acquireWorkspaceMutationLock(ROOT, {
        ...options,
        sleep: async (ms) => {
          await options.sleep?.(ms);
          // The holder is releasing: its owner file is already gone.
          if ((options.now?.() ?? 0) >= 1080) memory.files.delete(OWNER);
        },
      }),
    );
    expect(outcome).toStrictEqual(timeout("held by pid 42"));
  });

  test("counts another user's holder process as live", async () => {
    const kill = spyOn(process, "kill").mockImplementation(() => {
      throw errno("EPERM");
    });
    try {
      const memory = memoryFs();
      held(memory, record(42));
      expect(
        (await acquireWith(memory, { isProcessAlive: undefined })).outcome,
      ).toStrictEqual(timeout("held by pid 42"));
      expect(kill).toHaveBeenCalledWith(42, 0);

      kill.mockImplementation(() => {
        throw errno("EINVAL");
      });
      expect(
        (await acquireWith(memory, { isProcessAlive: undefined })).outcome,
      ).toStrictEqual(recovery("holder pid 42 could not be verified as live"));
    } finally {
      kill.mockRestore();
    }
  });
});

describe("the owner record", () => {
  test("retries an owner write only while no owner file exists", async () => {
    const retried = memoryFs();
    retried.fail("write", OWNER, errno("EBUSY"));
    expect((await acquireWith(retried, direct(retried))).outcome).toBe("ok");
    expect(
      retried.calls.filter((call) => call === `write ${OWNER}`),
    ).toHaveLength(2);

    for (const left of [false, true]) {
      const memory = memoryFs();
      memory.fail("write", OWNER, errno("EBUSY"));
      if (left) memory.files.set(OWNER, "x");
      else memory.fail("read", OWNER, errno("EIO"));
      const { outcome } = await acquireWith(memory, direct(memory));
      expect((outcome as { message: string }).message).toStartWith(
        `failed to initialize workspace mutation lock owner at ${OWNER}: EBUSY: EBUSY happened; `,
      );
      expect(
        memory.calls.filter((call) => call === `write ${OWNER}`),
      ).toHaveLength(1);
    }
  });

  test("cleans up a lock whose owner cannot be written", async () => {
    const clean = memoryFs();
    clean.fail("write", OWNER, errno("ENOSPC"));
    expect((await acquireWith(clean, direct(clean))).outcome).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to initialize workspace mutation lock owner at ${OWNER}: ENOSPC: ENOSPC happened; lock directory cleanup completed`,
    });
    expect(clean.dirs.has(TARGET)).toBe(false);

    const stuck = memoryFs();
    stuck.fail("write", OWNER, errno("ENOSPC"));
    stuck.fail("unlink", OWNER, errno("EIO"));
    stuck.fail("rmdir", TARGET, errno("EIO"));
    expect((await acquireWith(stuck, direct(stuck))).outcome).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to initialize workspace mutation lock owner at ${OWNER}: ENOSPC: ENOSPC happened; lock remains fail-closed at ${TARGET}; owner cleanup: failed to remove workspace mutation lock owner at ${OWNER} after 1 attempt(s): EIO: EIO happened; lock remains fail-closed. ${CLEANUP}; directory cleanup: failed to remove workspace mutation lock directory at ${TARGET} after 1 attempt(s): EIO: EIO happened; lock remains fail-closed. ${CLEANUP}`,
    });
  });
});

describe("release", () => {
  async function acquired(memory: Memory) {
    const handle = await acquireWorkspaceMutationLock(
      ROOT,
      optionsFor(memory).options,
    );
    memory.calls.length = 0;
    return handle;
  }

  test("leaves another owner's lock alone, once", async () => {
    const memory = memoryFs();
    const handle = await acquired(memory);
    memory.files.set(OWNER, record(1, "someone-else"));
    handle.release();
    handle.release();
    expect(memory.calls).toStrictEqual([`read ${OWNER}`]);
  });

  test("refuses an unreadable or corrupt owner record", async () => {
    const unreadable = memoryFs();
    const first = await acquired(unreadable);
    unreadable.fail("read", OWNER, errno("EIO"));
    expect(await failure(() => first.release())).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to validate workspace mutation lock owner at ${OWNER} after 1 attempt(s): EIO: EIO happened; lock remains fail-closed. ${CLEANUP}`,
    });
    const corrupt = memoryFs();
    const second = await acquired(corrupt);
    corrupt.files.set(OWNER, "{}");
    expect(await failure(() => second.release())).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `refused to release workspace mutation lock with corrupt owner metadata at ${OWNER}; lock remains fail-closed. ${CLEANUP}`,
    });
  });

  test("refuses a missing owner file instead of ignoring it", async () => {
    const memory = memoryFs();
    const handle = await acquired(memory);
    memory.fail("unlink", OWNER, errno("ENOENT"));
    expect(await failure(() => handle.release())).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to remove workspace mutation lock owner at ${OWNER} after 1 attempt(s): ENOENT: ENOENT happened; lock remains fail-closed. ${CLEANUP}`,
    });
  });

  test("retries only the directory once the owner is gone", async () => {
    const memory = memoryFs();
    const handle = await acquired(memory);
    memory.fail("rmdir", TARGET, "stuck");
    expect(await failure(() => handle.release())).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to remove workspace mutation lock directory at ${TARGET} after 1 attempt(s): stuck; lock remains fail-closed. ${CLEANUP}`,
    });
    memory.calls.length = 0;
    handle.release();
    handle.release();
    expect(memory.calls).toStrictEqual([`rmdir ${TARGET}`]);
  });
});

describe("releaseWorkspaceMutationLock", () => {
  const failing = (error: unknown) => ({
    release: () => {
      throw error;
    },
  });

  test("does nothing without a handle", () => {
    expect(releaseWorkspaceMutationLock(undefined)).toBeUndefined();
  });

  test("reports a release failure after a committed mutation", async () => {
    expect(
      await failure(() =>
        releaseWorkspaceMutationLock(failing(errno("EIO")), undefined, true),
      ),
    ).toStrictEqual({
      name: "OperationError",
      code: "SOURCE_MUTATION_LOCK_RELEASE_FAILED",
      retryable: false,
      message:
        "Mutation committed, but workspace source lock release failed: EIO: EIO happened; do not retry the mutation until the lock is manually verified and released",
    });
  });

  test("joins a release failure to the operation's failure", async () => {
    const operation = new Error("operation");
    const release = new Error("release");
    expect(
      await failure(() =>
        releaseWorkspaceMutationLock(failing(release), { error: operation }),
      ),
    ).toStrictEqual({
      name: "AggregateError",
      message: "Operation failed and workspace mutation lock release failed",
      errors: [operation, release],
    });
    expect(
      await failure(() => releaseWorkspaceMutationLock(failing(release))),
    ).toStrictEqual({ name: "Error", message: "release" });
  });
});

describe("classifySourceMutationFailure", () => {
  test("keeps an uncommitted failure and typed failures", () => {
    const error = new Error("x");
    expect(classifySourceMutationFailure("Upsert", error, false)).toBe(error);
    const typed = new OperationError("C", "m");
    expect(classifySourceMutationFailure("Upsert", typed, true)).toBe(typed);
    const input = new InputError("C", "m");
    expect(classifySourceMutationFailure("Upsert", input, true)).toBe(input);
  });

  test("wraps any other committed failure as not retryable", async () => {
    for (const [error, detail] of [
      [new Error("disk full"), "disk full"],
      ["text", "text"],
    ] as const) {
      expect(
        await failure(() => {
          throw classifySourceMutationFailure("Upsert", error, true);
        }),
      ).toStrictEqual({
        name: "OperationError",
        code: "SOURCE_MUTATION_POST_COMMIT_FAILED",
        retryable: false,
        message: `Upsert committed, but a postcommit step failed: ${detail}; do not retry the original mutation; inspect the committed snapshot and recovery metadata before repairing`,
      });
    }
  });
});

describe("withWorkspaceMutationLock", () => {
  test("holds the lock around the operation", async () => {
    const memory = memoryFs();
    const seen: boolean[] = [];
    expect(
      await withWorkspaceMutationLock(
        ROOT,
        async () => {
          seen.push(memory.dirs.has(TARGET));
          return 7;
        },
        optionsFor(memory).options,
      ),
    ).toBe(7);
    expect(seen).toStrictEqual([true]);
    expect(memory.dirs.has(TARGET)).toBe(false);
  });

  test("releases after a failure and reports both failures", async () => {
    const error = new Error("operation");
    const memory = memoryFs();
    expect(
      await failure(() =>
        withWorkspaceMutationLock(
          ROOT,
          async () => {
            throw error;
          },
          optionsFor(memory).options,
        ),
      ),
    ).toStrictEqual({ name: "Error", message: "operation" });
    expect(memory.dirs.has(TARGET)).toBe(false);

    const stuck = memoryFs();
    stuck.fail("rmdir", TARGET, errno("EIO"));
    const outcome = (await failure(() =>
      withWorkspaceMutationLock(
        ROOT,
        async () => {
          throw error;
        },
        optionsFor(stuck).options,
      ),
    )) as { name: string; errors: unknown[] };
    expect(outcome.name).toBe("AggregateError");
    expect(outcome.errors[0]).toBe(error);
  });
});

describe("WorkspaceMutationLockError", () => {
  test("names itself", () => {
    expect(new WorkspaceMutationLockError("m").name).toBe(
      "WorkspaceMutationLockError",
    );
  });
});

describe("the real filesystem", () => {
  let root = "";
  beforeEach(() => {
    root = realpathSync(
      mkdtempSync(path.join(os.tmpdir(), "kibi-workspace-lock-")),
    );
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  test("creates, reads and removes the lock", async () => {
    const lock = path.join(root, ".kb", "recovery", "source-authoring.lock");
    const handle = await acquireWorkspaceMutationLock(root);
    expect(existsSync(path.join(lock, "owner.json"))).toBe(true);
    expect(
      await failure(() =>
        acquireWorkspaceMutationLock(root, { timeoutMs: 30 }),
      ),
    ).toStrictEqual(timeout(`held by pid ${process.pid}`, 30));
    handle.release();
    expect(existsSync(lock)).toBe(false);
  });

  test("reclaims a dead holder's lock by renaming it", async () => {
    const dead = spawnSync("true").pid as number;
    const recoveryDir = path.join(root, ".kb", "recovery");
    const lock = path.join(recoveryDir, "source-authoring.lock");
    mkdirSync(lock, { recursive: true });
    writeFileSync(path.join(lock, "owner.json"), record(dead));
    const handle = await acquireWorkspaceMutationLock(root, {
      reclaimDeadHolder: () => true,
    });
    expect(handle.reclaimed?.map((entry) => entry.pid)).toStrictEqual([dead]);
    expect(readdirSync(recoveryDir)).toStrictEqual(["source-authoring.lock"]);
    handle.release();
  });
});

describe("the dead-holder reclaim policy", () => {
  let root = "";
  let recoveryDir = "";
  beforeEach(() => {
    root = realpathSync(
      mkdtempSync(path.join(os.tmpdir(), "kibi-lock-policy-")),
    );
    recoveryDir = path.join(root, ".kb", "recovery");
  });
  afterEach(() => rmSync(root, { recursive: true, force: true }));

  function journal(name: string, content: string) {
    mkdirSync(recoveryDir, { recursive: true });
    writeFileSync(path.join(recoveryDir, name), content);
  }

  /** A dead holder's lock at the default path. */
  function deadLock(pid = spawnSync("true").pid as number) {
    const lock = path.join(recoveryDir, "source-authoring.lock");
    mkdirSync(lock, { recursive: true });
    writeFileSync(path.join(lock, "owner.json"), record(pid));
    return { lock, pid };
  }

  test("a workspace without a recovery directory has no journals", () => {
    expect(findUnfinishedRecoveryJournals(root)).toStrictEqual([]);
  });

  test("a recovery directory that cannot be listed counts as unfinished", () => {
    mkdirSync(path.join(root, ".kb"), { recursive: true });
    writeFileSync(recoveryDir, "not a directory");
    expect(findUnfinishedRecoveryJournals(root)).toStrictEqual([
      "<unreadable-recovery-dir>",
    ]);
  });

  test("only committed, rolled back and rejected journals are settled", () => {
    for (const state of ["committed", "rolled_back", "rejected"]) {
      journal(`settled-${state}.json`, JSON.stringify({ state }));
    }
    journal("notes.txt", "not a journal");
    journal("a.json", JSON.stringify({ state: "applying" }));
    journal("a-b.json", JSON.stringify({ state: 3 }));
    journal("corrupt.json", "{");
    journal("empty.json", "null");
    journal("z.json", "{}");
    const unfinished = ["a", "a-b", "corrupt", "empty", "z"];
    expect(findUnfinishedRecoveryJournals(root)).toStrictEqual(unfinished);
    expect(findUnfinishedRecoveryJournals(root, {})).toStrictEqual(unfinished);
    expect(
      findUnfinishedRecoveryJournals(root, { ignoreJournalId: "corrupt" }),
    ).toStrictEqual(["a", "a-b", "empty", "z"]);
  });

  test("allows a reclaim without journals and names those that block it", () => {
    const policy = reclaimDeadSourceLockPolicy(root, {
      ignoreJournalId: "own",
    });
    const holder = { pid: 1, token: "t", acquiredAt: 1 };
    journal("own.json", "{}");
    expect(policy.deadHolderRefusalDetail?.()).toBeUndefined();
    expect(policy.reclaimDeadHolder?.(holder)).toBe(true);
    expect(policy.deadHolderRefusalDetail?.()).toBeUndefined();
    journal("one.json", "{}");
    journal("two.json", "{}");
    expect(policy.reclaimDeadHolder?.(holder)).toBe(false);
    expect(policy.deadHolderRefusalDetail?.()).toBe(
      'Unfinished recovery journal(s) present: one, two. Resume or repair via kb_apply_plan({ recoveryJournalId: "one" }) before retrying.',
    );
  });

  test("a refused reclaim reports the blocking journals", async () => {
    const { lock, pid } = deadLock();
    journal("half.json", "{}");
    expect(
      await failure(() =>
        acquireWorkspaceMutationLock(root, reclaimDeadSourceLockPolicy(root)),
      ),
    ).toMatchObject({
      code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
      message: `workspace mutation lock at ${lock} requires operator recovery: holder pid ${pid} is not live. Unfinished recovery journal(s) present: half. Resume or repair via kb_apply_plan({ recoveryJournalId: "half" }) before retrying.`,
    });
  });

  test("a marked lock is never reclaimed and says why", async () => {
    const { lock, pid } = deadLock();
    const marker = path.join(lock, "recovery-required.json");
    const fallback = "explicit recovery-required marker is present";
    for (const [content, reason] of [
      [JSON.stringify({ reason: "  rollback failed  " }), "rollback failed"],
      [JSON.stringify({ reason: "   " }), fallback],
      [JSON.stringify({ reason: 5 }), fallback],
      ["{", fallback],
    ] as const) {
      writeFileSync(marker, content);
      expect(
        await failure(() =>
          acquireWorkspaceMutationLock(root, reclaimDeadSourceLockPolicy(root)),
        ),
      ).toMatchObject({
        code: "SOURCE_MUTATION_LOCK_RECOVERY_REQUIRED",
        message: `workspace mutation lock at ${lock} requires operator recovery: holder pid ${pid} left lock marked recovery-required (${reason}). Inspect ${marker} and reconcile any partial writes before removing ${lock} manually; kibi engine janitor keeps recovery-required locks intact`,
      });
    }
  });

  test("marks a held lock once with the writer and reason", () => {
    const { lock } = deadLock();
    const marker = path.join(lock, "recovery-required.json");
    const before = Date.now();
    markWorkspaceMutationLockRecoveryRequired(root, "rollback failed");
    markWorkspaceMutationLockRecoveryRequired(root, "a later reason");
    const written = JSON.parse(readFileSync(marker, "utf8"));
    expect(written).toStrictEqual({
      pid: process.pid,
      reason: "rollback failed",
      markedAt: expect.any(Number),
    });
    expect(written.markedAt).toBeGreaterThanOrEqual(before);
  });

  test("marking without a lock does nothing", () => {
    markWorkspaceMutationLockRecoveryRequired(root, "nothing held");
    expect(existsSync(recoveryDir)).toBe(false);
  });
});

describe("asking about a dead holder", () => {
  test("neither the policy nor its detail is consulted for other locks", async () => {
    for (const content of [record(42), "{"]) {
      const memory = memoryFs();
      held(memory, content);
      const asked: string[] = [];
      await acquireWith(memory, {
        reclaimDeadHolder: () => {
          asked.push("policy");
          return false;
        },
        deadHolderRefusalDetail: () => {
          asked.push("detail");
          return "journals";
        },
      });
      expect(asked).toStrictEqual([]);
    }
  });

  test("no staged record is removed when the filesystem cannot rename", async () => {
    const memory = memoryFs();
    memory.fail("write", OWNER, errno("EIO"));
    await failure(() => acquireWorkspaceMutationLock(ROOT, direct(memory)));
    expect(
      memory.calls.filter((call) => call.startsWith("unlink ")),
    ).toStrictEqual([`unlink ${OWNER}`]);
  });
});

describe("the reclaim claim", () => {
  const deadThenLive = {
    isProcessAlive: (pid: number) => pid !== 42,
    reclaimDeadHolder: () => true,
  };

  /** A memory filesystem whose claim directory was made at `madeAt`. */
  function aged(memory: Memory, madeAt: number) {
    return {
      ...memory.fileSystem,
      mtimeMs: (target: string) => {
        expect(target).toBe(CLAIM);
        return madeAt;
      },
      removeTreeSync: (target: string) => {
        memory.calls.push(`remove tree ${target}`);
        memory.dirs.delete(target);
      },
    };
  }

  function claimed() {
    const memory = memoryFs();
    held(memory, record(42));
    memory.dirs.add(CLAIM);
    return memory;
  }

  const reclaimCalls = (memory: Memory) =>
    memory.calls.filter(
      (call) =>
        call.startsWith(`rename ${TARGET} `) || call.endsWith(` ${CLAIM}`),
    );

  test("a claim another writer holds is waited for", async () => {
    const memory = claimed();
    const { outcome, sleeps } = await acquireWith(memory, {
      ...deadThenLive,
      fileSystem: aged(memory, 1000),
    });
    expect(outcome).toStrictEqual(
      timeout("left by dead pid 42 and not yet reclaimed"),
    );
    expect(sleeps).toStrictEqual([25, 25, 25]);
    expect(reclaimCalls(memory)).toStrictEqual(Array(3).fill(`mkdir ${CLAIM}`));
    expect([...memory.dirs].sort()).toStrictEqual([PARENT, TARGET, CLAIM]);
  });

  test("a claim is abandoned only once it is older than the bound", async () => {
    // The clock starts at 1000 and moves 40 ms a sleep.
    for (const [madeAt, sleepsBefore] of [
      [1000 - 30_001, 1],
      [1000 - 30_000, 2],
    ] as const) {
      const memory = claimed();
      const { options, sleeps } = optionsFor(memory, {
        ...deadThenLive,
        fileSystem: aged(memory, madeAt),
      });
      const handle = await acquireWorkspaceMutationLock(ROOT, options);
      expect(sleeps).toHaveLength(sleepsBefore);
      expect(handle.reclaimed).toHaveLength(1);
      expect(memory.dirs.has(CLAIM)).toBe(false);
    }
  });

  test("an abandoned claim that is not empty is removed with its content", async () => {
    const memory = claimed();
    memory.fail("rmdir", CLAIM, errno("ENOTEMPTY"));
    const { options } = optionsFor(memory, {
      ...deadThenLive,
      fileSystem: aged(memory, -40_000),
    });
    const handle = await acquireWorkspaceMutationLock(ROOT, options);
    expect(memory.calls).toContain(`remove tree ${CLAIM}`);
    expect(handle.reclaimed).toHaveLength(1);
  });

  test("a claim of unknown age is never taken as abandoned", async () => {
    for (const mtimeMs of [
      undefined,
      () => {
        throw errno("ENOENT");
      },
    ]) {
      const memory = claimed();
      const { outcome } = await acquireWith(memory, {
        ...deadThenLive,
        fileSystem: { ...memory.fileSystem, mtimeMs },
      });
      expect(outcome).toStrictEqual(
        timeout("left by dead pid 42 and not yet reclaimed"),
      );
      expect(memory.dirs.has(CLAIM)).toBe(true);
    }
  });

  test("refuses when the claim cannot be created", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    memory.fail("mkdir", CLAIM, errno("EACCES"));
    expect((await acquireWith(memory, deadThenLive)).outcome).toStrictEqual({
      name: "WorkspaceMutationLockError",
      message: `failed to claim the reclaim of the workspace mutation lock at ${CLAIM}: EACCES: EACCES happened`,
    });
  });

  test("retries transient claim failures and ignores a claim it cannot remove", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    memory.fail("mkdir", CLAIM, errno("EBUSY"));
    memory.fail("rmdir", CLAIM, errno("EBUSY"), errno("EIO"));
    const { options, sleeps } = optionsFor(memory, deadThenLive);
    const handle = await acquireWorkspaceMutationLock(ROOT, options);
    expect(sleeps).toStrictEqual([]);
    expect(handle.reclaimed).toHaveLength(1);
    expect(
      memory.calls.filter((call) => call === `rmdir ${CLAIM}`),
    ).toHaveLength(2);
    handle.release();
  });

  test("reads the owner again under the claim before moving the lock", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    // Another reclaimer finished between the reread and the claim.
    memory.fail("mkdir", CLAIM, () => {
      memory.files.set(OWNER, record(43, "new"));
    });
    const { options, sleeps } = optionsFor(memory, deadThenLive);
    const outcome = await failure(() =>
      acquireWorkspaceMutationLock(ROOT, options),
    );
    expect(outcome).toStrictEqual(timeout("held by pid 43"));
    expect(sleeps).not.toHaveLength(0);
    expect(reclaimCalls(memory)).toStrictEqual([
      `mkdir ${CLAIM}`,
      `rmdir ${CLAIM}`,
    ]);
  });

  test("releases the claim when the reclaim fails", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    memory.fail("rename", TARGET, errno("EIO"));
    await acquireWith(memory, deadThenLive);
    expect(memory.dirs.has(CLAIM)).toBe(false);
  });

  test("a second reclaimer cannot move the lock the first one creates", async () => {
    const memory = memoryFs();
    held(memory, record(42));
    const second = optionsFor(memory, { ...deadThenLive, timeoutMs: 10_000 });
    let secondHandle:
      | ReturnType<typeof acquireWorkspaceMutationLock>
      | undefined;
    const first = optionsFor(memory, {
      ...deadThenLive,
      fileSystem: {
        ...memory.fileSystem,
        renameSync: (from, to) => {
          // The second writer arrives just before the first moves the lock.
          if (from === TARGET) {
            secondHandle = acquireWorkspaceMutationLock(ROOT, {
              ...second.options,
              sleep: async (ms) => {
                await second.options.sleep?.(ms);
                if (second.sleeps.length === 2) firstHandle.release();
              },
            });
          }
          memory.fileSystem.renameSync(from, to);
        },
      },
    });
    const firstHandle = await acquireWorkspaceMutationLock(ROOT, first.options);
    const handle = await (secondHandle as NonNullable<typeof secondHandle>);
    expect(second.sleeps).toHaveLength(2);
    expect(handle.reclaimed).toBeUndefined();
    expect(
      memory.calls.filter((call) => call.startsWith(`rename ${TARGET} `)),
    ).toHaveLength(1);
    handle.release();
    expect([...memory.dirs]).toStrictEqual([PARENT]);
  });

  test("an abandoned claim on disk is removed with its content", async () => {
    const root = realpathSync(
      mkdtempSync(path.join(os.tmpdir(), "kibi-lock-claim-")),
    );
    try {
      const recoveryDir = path.join(root, ".kb", "recovery");
      const lock = path.join(recoveryDir, "source-authoring.lock");
      mkdirSync(lock, { recursive: true });
      writeFileSync(
        path.join(lock, "owner.json"),
        record(spawnSync("true").pid as number),
      );
      mkdirSync(`${lock}.reclaim`);
      writeFileSync(path.join(`${lock}.reclaim`, "left"), "");
      utimesSync(`${lock}.reclaim`, 1, 1);
      const handle = await acquireWorkspaceMutationLock(root, {
        reclaimDeadHolder: () => true,
      });
      expect(handle.reclaimed).toHaveLength(1);
      expect(readdirSync(recoveryDir)).toStrictEqual(["source-authoring.lock"]);
      handle.release();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
