import { describe, expect, test } from "bun:test";
import { ReadWriteQueue, type TaskKind } from "../src/read-write-queue.js";

function gate() {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { open, opened };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("ReadWriteQueue", () => {
  test("rejects a reader bound that is not a positive integer", () => {
    for (const bad of [0, -1, 1.5, Number.NaN]) {
      expect(() => new ReadWriteQueue(bad)).toThrow(RangeError);
    }
  });

  test("runs reads side by side up to the bound, in lowest-slot order", async () => {
    const queue = new ReadWriteQueue(2);
    const gates = [gate(), gate(), gate()];
    const started: number[] = [];
    const runs = gates.map((g, index) =>
      queue.run("read", async (slot) => {
        started.push(index * 10 + slot);
        await g.opened;
        return index;
      }),
    );
    await tick();
    expect(started).toStrictEqual([0, 11]);
    expect([queue.activeReads, queue.queued]).toStrictEqual([2, 1]);
    gates[0]?.open();
    await tick();
    // The freed slot 0 goes to the third read.
    expect(started).toStrictEqual([0, 11, 20]);
    gates[1]?.open();
    gates[2]?.open();
    expect(await Promise.all(runs)).toStrictEqual([0, 1, 2]);
    expect([queue.activeReads, queue.queued]).toStrictEqual([0, 0]);
  });

  test("runs a write alone: it waits for reads and holds back later tasks", async () => {
    const queue = new ReadWriteQueue(4);
    const log: string[] = [];
    const read1 = gate();
    const write = gate();
    const tasks: Promise<unknown>[] = [];
    const submit = (
      kind: TaskKind,
      name: string,
      g?: ReturnType<typeof gate>,
    ) =>
      tasks.push(
        queue.run(kind, async () => {
          log.push(`start ${name}`);
          await g?.opened;
          log.push(`end ${name}`);
        }),
      );
    submit("read", "r1", read1);
    submit("write", "w", write);
    submit("read", "r2");
    submit("read", "r3");
    await tick();
    expect(log).toStrictEqual(["start r1"]);
    expect(queue.activeWrite).toBe(false);
    read1.open();
    await tick();
    expect(log).toStrictEqual(["start r1", "end r1", "start w"]);
    expect(queue.activeWrite).toBe(true);
    write.open();
    await Promise.all(tasks);
    expect(log.slice(3, 5)).toStrictEqual(["end w", "start r2"]);
    expect(queue.activeWrite).toBe(false);
  });

  test("runs consecutive writes one at a time", async () => {
    const queue = new ReadWriteQueue(2);
    let running = 0;
    let peak = 0;
    await Promise.all(
      [1, 2, 3].map(() =>
        queue.run("write", async () => {
          running += 1;
          peak = Math.max(peak, running);
          await tick();
          running -= 1;
        }),
      ),
    );
    expect(peak).toBe(1);
  });

  test("a failing task frees its place and rejects its own promise only", async () => {
    const queue = new ReadWriteQueue(1);
    const failing = queue.run("read", async () => {
      throw new Error("boom");
    });
    const throwing = queue.run("write", () => {
      throw new Error("sync boom");
    });
    const after = queue.run("read", async () => "fine");
    const settled = await Promise.allSettled([failing, throwing, after]);
    expect(
      settled.map((result) =>
        result.status === "rejected"
          ? (result.reason as Error).message
          : result.value,
      ),
    ).toStrictEqual(["boom", "sync boom", "fine"]);
    expect([queue.activeReads, queue.activeWrite]).toStrictEqual([0, false]);
  });
});
