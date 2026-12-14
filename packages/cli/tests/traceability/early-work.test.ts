import { describe, expect, test } from "bun:test";
import { createEarlyWork } from "../../src/traceability/early-work.js";

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe("createEarlyWork", () => {
  test("starts the work at once and hands its outcome to the taker", async () => {
    const early = createEarlyWork();
    const started: string[] = [];
    const discarded: string[] = [];
    const take = early.start(
      async () => {
        started.push("run");
        return "value";
      },
      async (value) => {
        discarded.push(value);
      },
    );
    expect(started).toStrictEqual(["run"]);
    expect(await take()).toBe("value");
    await early.settle();
    expect(discarded).toStrictEqual([]);
  });

  test("discards the outcome nobody took, once it has finished", async () => {
    const early = createEarlyWork();
    const gate = deferred<string>();
    const discarded: string[] = [];
    early.start(
      () => gate.promise,
      async (value) => {
        discarded.push(value);
      },
    );
    let settled = false;
    const done = early.settle().then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    gate.resolve("late");
    await done;
    expect(discarded).toStrictEqual(["late"]);
  });

  test("discards every untaken outcome and keeps the taken one", async () => {
    const early = createEarlyWork();
    const discarded: number[] = [];
    const discard = async (value: number) => {
      discarded.push(value);
    };
    early.start(async () => 1, discard);
    const take = early.start(async () => 2, discard);
    early.start(async () => 3, discard);
    expect(await take()).toBe(2);
    await early.settle();
    expect(discarded).toStrictEqual([1, 3]);
  });

  test("a failed run is neither discarded nor an unhandled rejection", async () => {
    const early = createEarlyWork();
    const discarded: unknown[] = [];
    early.start(
      async () => {
        throw new Error("boom");
      },
      async (value) => {
        discarded.push(value);
      },
    );
    await early.settle();
    expect(discarded).toStrictEqual([]);
  });

  test("a failed run still fails for the taker", async () => {
    const early = createEarlyWork();
    const take = early.start(
      async () => {
        throw new Error("boom");
      },
      async () => undefined,
    );
    await expect(take()).rejects.toThrow("boom");
    await early.settle();
  });

  test("a discard that fails does not stop the other discards", async () => {
    const early = createEarlyWork();
    const discarded: number[] = [];
    early.start(
      async () => 1,
      async () => {
        throw new Error("cleanup failed");
      },
    );
    early.start(
      async () => 2,
      async (value) => {
        discarded.push(value);
      },
    );
    await early.settle();
    expect(discarded).toStrictEqual([2]);
  });

  test("settles at once when nothing was started", async () => {
    await createEarlyWork().settle();
  });
});
