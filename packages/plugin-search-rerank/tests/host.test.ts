// executable_for TEST-search-rerank-shared-scorer
import { afterEach, describe, expect, spyOn, test } from "bun:test";
import { ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";

import {
  FIRST_BATCH_ESTIMATE_MS,
  QUEUE_SHARE,
  SCORER_IDENTITY,
  type ScoreReply,
  type ScorerHost,
  type ScorerHostOptions,
  createScorerHost,
  serveScoring,
} from "../src/index.js";

const ENTRY = fileURLToPath(
  new URL("./fixtures/scorer-child.ts", import.meta.url),
);

const hosts: ScorerHost[] = [];
const host = (options: Partial<ScorerHostOptions> = {}): ScorerHost => {
  const made = createScorerHost({
    timeoutMs: 60_000,
    entry: ENTRY,
    ...options,
  });
  hosts.push(made);
  return made;
};
afterEach(() => {
  for (const made of hosts.splice(0)) made.close();
});

const ask = (query: string) => ({
  identity: SCORER_IDENTITY,
  modelDirectory: "/models/m",
  runtimeDirectory: "/runtimes/r",
  query,
  documents: ["a"],
});
const parts = (reply: ScoreReply) => {
  const [answered, pid] = (reply as { scores: number[] }).scores;
  return { answered: answered as number, pid: pid as number };
};
const alive = (pid: number) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
};
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("the scoring process of a host", () => {
  test("is one process that scores the batches in turn", async () => {
    const score = host();
    const order: string[] = [];
    const replies = await Promise.all(
      ["slow:100", "quick"].map(async (query) => {
        const reply = await score(ask(query));
        order.push(query);
        return parts(reply);
      }),
    );
    expect(order).toEqual(["slow:100", "quick"]);
    expect(replies.map(({ answered }) => answered)).toEqual([1, 2]);
    expect(replies[0]?.pid).toBe(replies[1]?.pid as number);
    expect(replies[0]?.pid).not.toBe(process.pid);
  }, 30_000);

  test("keeps the host's thread free while a batch runs", async () => {
    const score = host();
    let ticks = 0;
    const ticking = setInterval(() => {
      ticks += 1;
    }, 10);
    await score(ask("slow:200"));
    clearInterval(ticking);
    expect(ticks).toBeGreaterThan(5);
  }, 30_000);

  test("fails only the batch that ends the process, and starts another", async () => {
    const score = host();
    const first = parts(await score(ask("quick")));
    const crashed = score(ask("crash"));
    const waiting = score(ask("quick"));
    // The signal that ended it, as the runtime's fault would.
    await expect(crashed).rejects.toThrow(
      /the scoring process ended \(SIG[A-Z]+\)/,
    );
    const next = parts(await waiting);
    expect(next.answered).toBe(1);
    expect(next.pid).not.toBe(first.pid);
  }, 30_000);

  test("reports what a batch threw", async () => {
    const score = host();
    await expect(score(ask("fail"))).rejects.toThrow("no score");
    await expect(score(ask("throw"))).rejects.toThrow("not an error");
    expect(parts(await score(ask("quick"))).answered).toBe(1);
  }, 30_000);

  test("fails a batch whose process never starts", async () => {
    const score = host({ entry: `${ENTRY}.missing` });
    await expect(score(ask("quick"))).rejects.toThrow("the scoring process");
  }, 30_000);

  test("fails a batch whose process cannot be started at all", async () => {
    const score = host({ entry: "\0" });
    await expect(score(ask("quick"))).rejects.toThrow(
      "the scoring process failed",
    );
  }, 30_000);

  test("says why a process could not be spawned", async () => {
    const node = process.execPath;
    process.execPath = `${node}.missing`;
    try {
      const score = host({ stuckMs: 10_000 });
      await expect(score(ask("quick"))).rejects.toThrow(
        "the scoring process failed: ",
      );
    } finally {
      process.execPath = node;
    }
  }, 30_000);

  test("ends the process a batch could not be sent to", async () => {
    const score = host();
    const first = parts(await score(ask("quick")));
    // The channel cannot carry a bigint.
    await expect(score({ ...ask("quick"), unsendable: 1n })).rejects.toThrow(
      "the scoring process failed",
    );
    expect(parts(await score(ask("quick"))).pid).not.toBe(first.pid);
  }, 30_000);

  test("keeps the process's output out of its host's", async () => {
    const reply = await host()(ask("stdout"));
    expect(reply).toEqual({ scores: [1] });
  }, 30_000);

  test("does not end the process while a batch runs in it", async () => {
    const score = host({ idleMs: 200 });
    const first = parts(await score(ask("quick")));
    expect(parts(await score(ask("slow:500"))).pid).toBe(first.pid);
  }, 30_000);

  test("leaves no idle timer behind once closed", async () => {
    const started = spyOn(globalThis, "setTimeout");
    const cleared = spyOn(globalThis, "clearTimeout");
    try {
      const score = host({ idleMs: 12_345 });
      await score(ask("quick"));
      const timers = started.mock.results
        .filter((_, at) => started.mock.calls[at]?.[1] === 12_345)
        .map((result) => result.value);
      // Waiting out the idle time does not hold the process.
      for (const timer of timers)
        expect((timer as { hasRef(): boolean }).hasRef()).toBe(false);
      score.close();
      const handles: unknown[] = cleared.mock.calls.map(([handle]) => handle);
      expect(timers.length).toBeGreaterThan(0);
      for (const timer of timers) expect(handles).toContain(timer);
    } finally {
      started.mockRestore();
      cleared.mockRestore();
    }
  }, 30_000);

  test("does not hold a finished batch to its time limit", async () => {
    const score = host({ stuckMs: 1_000 });
    const first = parts(await score(ask("quick")));
    await wait(1_300);
    expect(parts(await score(ask("quick"))).pid).toBe(first.pid);
  }, 30_000);

  test("lets its host end while the process lives", async () => {
    const unref = spyOn(ChildProcess.prototype, "unref");
    try {
      await host()(ask("quick"));
      expect(unref).toHaveBeenCalled();
    } finally {
      unref.mockRestore();
    }
  }, 30_000);

  test("does not keep its host's process alive", () => {
    const index = fileURLToPath(new URL("../src/index.ts", import.meta.url));
    const done = Bun.spawnSync(
      [
        process.execPath,
        "-e",
        `const { createScorerHost } = await import(${JSON.stringify(index)});
const score = createScorerHost({ timeoutMs: 60000, entry: ${JSON.stringify(ENTRY)} });
await score(${JSON.stringify(ask("quick"))});
console.log("scored");`,
      ],
      // Far less than the idle time and the process's own life.
      { timeout: 20_000 },
    );
    expect(done.stdout.toString()).toBe("scored\n");
    expect(done.exitCode).toBe(0);
  }, 30_000);

  test("ends a process that never answers", async () => {
    const score = host({ stuckMs: 2_000 });
    const first = parts(await score(ask("quick")));
    await expect(score(ask("hang"))).rejects.toThrow("did not answer");
    expect(parts(await score(ask("quick"))).pid).not.toBe(first.pid);
  }, 30_000);

  test("ends the process, and so the model, after the idle time", async () => {
    const score = host({ idleMs: 300 });
    const first = parts(await score(ask("quick")));
    expect(parts(await score(ask("quick"))).pid).toBe(first.pid);
    await wait(600);
    expect(alive(first.pid)).toBe(false);
    expect(parts(await score(ask("quick"))).pid).not.toBe(first.pid);
  }, 30_000);

  test("fails what runs and waits when it closes", async () => {
    const score = host();
    const { pid } = parts(await score(ask("quick")));
    const running = expect(score(ask("hang"))).rejects.toThrow("closed");
    const waiting = expect(score(ask("quick"))).rejects.toThrow("closed");
    score.close();
    await running;
    await waiting;
    await wait(200);
    expect(alive(pid)).toBe(false);
  }, 30_000);
});

describe("the queue of the scoring process", () => {
  /** A host whose askers wait for `ahead` untimed batches and one more. */
  const deep = (ahead: number) =>
    host({
      timeoutMs: ((ahead + 1) * FIRST_BATCH_ESTIMATE_MS) / QUEUE_SHARE,
    });

  test("refuses at once a batch it could not score in time", async () => {
    const score = deep(2);
    const taken = ["hang", "quick", "quick"].map((query) =>
      score(ask(query)).catch((error: Error) => error.message),
    );
    await expect(score(ask("quick"))).rejects.toThrow("too many batches");
    score.close();
    expect(await Promise.all(taken)).toEqual(
      Array.from({ length: 3 }, () => "the scorer here is closed"),
    );
  }, 30_000);

  test("always takes a batch when none waits", async () => {
    const score = host({ timeoutMs: 1 });
    expect(parts(await score(ask("quick"))).answered).toBe(1);
  }, 30_000);

  test("learns what a batch costs from those after the model's load", async () => {
    const score = deep(1);
    // The first batch is slower than an asker waits: it loads the model.
    await score(ask(`slow:${2 * FIRST_BATCH_ESTIMATE_MS}`));
    const untimed = [score(ask("quick")), score(ask("quick"))];
    await expect(score(ask("quick"))).rejects.toThrow("too many batches");
    await Promise.all(untimed);
    // Two quick batches have been timed, so many now fit.
    const many = await Promise.all(
      Array.from({ length: 10 }, () => score(ask("quick"))),
    );
    expect(many).toHaveLength(10);
  }, 30_000);

  test("takes a batch to cost the mean of the ones it has timed", async () => {
    // Room for three batches of 400 ms, but not for four.
    const score = host({ timeoutMs: 1_400 / QUEUE_SHARE });
    await score(ask("quick"));
    await score(ask("slow:200"));
    await score(ask("slow:600"));
    const outcomes = await Promise.allSettled(
      Array.from({ length: 4 }, () => score(ask("quick"))),
    );
    expect(outcomes.map((outcome) => outcome.status)).toEqual([
      "fulfilled",
      "fulfilled",
      "fulfilled",
      "rejected",
    ]);
  }, 30_000);

  test("refuses another build's batch without waiting for those ahead", async () => {
    const score = host();
    const ahead = score(ask("hang")).catch((error: Error) => error.message);
    await expect(
      score({ ...ask("quick"), identity: "0.0.0/old" }),
    ).rejects.toThrow("another build");
    await expect(score(undefined)).rejects.toThrow("another build");
    score.close();
    expect(await ahead).toBe("the scorer here is closed");
  }, 30_000);

  test("does not score a batch nobody waits for", async () => {
    const score = host();
    const first = score(ask("slow:100"));
    const leaving = new AbortController();
    const left = score(ask("quick"), leaving.signal);
    const last = score(ask("quick"));
    leaving.abort();
    await expect(left).rejects.toThrow("nobody waits");
    expect(parts(await first).answered).toBe(1);
    expect(parts(await last).answered).toBe(2);
    await expect(score(ask("quick"), leaving.signal)).rejects.toThrow(
      "nobody waits",
    );
  }, 30_000);

  test("finishes a batch whose asker left while it ran", async () => {
    const score = host();
    const leaving = new AbortController();
    const running = score(ask("slow:100"), leaving.signal);
    leaving.abort();
    expect(parts(await running).answered).toBe(1);
  }, 30_000);

  test("learns nothing from a batch the process refused", async () => {
    const score = deep(1);
    await score(ask("quick"));
    // Timed, these would make a batch look free and let any number wait.
    await expect(score(ask("fail"))).rejects.toThrow("no score");
    await expect(score(ask("fail"))).rejects.toThrow("no score");
    const untimed = [score(ask("quick")), score(ask("quick"))];
    await expect(score(ask("quick"))).rejects.toThrow("too many batches");
    await Promise.all(untimed);
  }, 30_000);
});

describe("the process that holds the model", () => {
  test("runs the scoring service of this build", async () => {
    // No entry named: the real process, which finds no runtime there.
    const score = createScorerHost({ timeoutMs: 60_000 });
    hosts.push(score);
    await expect(score(ask("quick"))).rejects.toThrow(
      /onnxruntime-node|runtimes\/r/,
    );
    await expect(
      score({ ...ask("quick"), identity: "0.0.0/old" }),
    ).rejects.toThrow("another build");
    await expect(score({ identity: SCORER_IDENTITY })).rejects.toThrow(
      "malformed",
    );
  }, 30_000);

  test("answers over its channel and ends with its host", async () => {
    const listeners = new Map<string, (value?: unknown) => unknown>();
    const sent: unknown[] = [];
    const exit = spyOn({ exit: (_?: number) => {} }, "exit");
    serveScoring(
      {
        on: (event: string, listener: (value?: unknown) => unknown) =>
          listeners.set(event, listener),
        send: (message) => sent.push(message),
        exit,
      },
      async (request) => {
        if (request === "no") throw new Error("refused");
        return { scores: [1] };
      },
    );
    await listeners.get("message")?.("yes");
    await listeners.get("message")?.("no");
    listeners.get("disconnect")?.();
    expect(sent).toEqual([{ reply: { scores: [1] } }, { error: "refused" }]);
    expect(exit).toHaveBeenCalledWith(0);
  });

  test("serves the process node was started with it", async () => {
    const before = {
      message: process.listeners("message"),
      disconnect: process.listeners("disconnect"),
    };
    const startedWith = process.argv[1] as string;
    process.argv[1] = fileURLToPath(
      new URL("../src/scorer-process.ts", import.meta.url),
    );
    try {
      // A query makes a second copy, which reads argv again.
      const served = "../src/scorer-process.ts?served";
      await import(served);
      expect(process.listenerCount("message")).toBe(before.message.length + 1);
    } finally {
      process.argv[1] = startedWith;
      for (const event of ["message", "disconnect"] as const)
        for (const listener of process.listeners(event))
          if (!before[event].includes(listener as never))
            process.removeListener(event, listener as () => void);
    }
  });

  test("serves nothing when it is only imported", async () => {
    const before = process.listenerCount("message");
    await import("../src/scorer-process.js");
    expect(process.listenerCount("message")).toBe(before);
  });
});
