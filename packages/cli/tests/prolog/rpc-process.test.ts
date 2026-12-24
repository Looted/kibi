import { describe, expect, test } from "bun:test";
import type { ChildProcess } from "node:child_process";
import { EventEmitter } from "node:events";
import { PrologProcess } from "../../src/prolog.js";

/** Private state the tests put a PrologProcess into without spawning swipl. */
type Internals = {
  process: ChildProcess | null;
  interactiveStarted: boolean;
  errorBuffer: string;
  errorBufferBytes: number;
  terminationReason: string | null;
  cache: Map<string, unknown>;
  pendingQueries: Map<
    number,
    {
      answer: (frame: { segments: readonly string[] }) => void;
      fail: (kind: "overflow" | "lost") => void;
    }
  >;
};

const internals = (prolog: PrologProcess): Internals =>
  prolog as unknown as Internals;

/** A running child whose stdin only records what it is given. */
function fakeChild(): { child: ChildProcess; written: string[] } {
  const written: string[] = [];
  const child = Object.assign(new EventEmitter(), {
    pid: 4242,
    exitCode: null as number | null,
    signalCode: null,
    killed: false,
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
    stdin: Object.assign(new EventEmitter(), {
      write: (chunk: Buffer) => {
        written.push(chunk.toString("utf8"));
        return true;
      },
      end: () => undefined,
    }),
    kill: () => {
      child.killed = true;
      child.exitCode = 1;
      queueMicrotask(() => child.emit("close", 1, null));
      return true;
    },
  });
  return { child: child as unknown as ChildProcess, written };
}

function attached(
  options: { timeout?: number; readConnections?: number } = {},
) {
  const prolog = new PrologProcess({ oneShot: false, ...options });
  const fake = fakeChild();
  internals(prolog).process = fake.child;
  internals(prolog).interactiveStarted = true;
  return { prolog, ...fake };
}

/** Wait for the request to be queued, then hand it to the test. */
async function pending(prolog: PrologProcess) {
  for (;;) {
    const [entry] = internals(prolog).pendingQueries.values();
    if (entry) return entry;
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
}

async function answeredWith(segments: readonly string[]) {
  const { prolog } = attached();
  const reply = prolog.rpc("ping", {});
  (await pending(prolog)).answer({ segments });
  return reply;
}

describe("PrologProcess.rpc without a live SWI-Prolog", () => {
  test("is refused on a one-shot process", async () => {
    const reply = await new PrologProcess({ oneShot: true }).rpc("ping", {});
    expect(reply).toEqual({
      ok: false,
      error: {
        code: "internal_error",
        message: "Typed JSON-RPC requires an interactive PrologProcess",
        details: { method: "ping" },
      },
    });
  });

  test("is refused before start()", async () => {
    const reply = await new PrologProcess({ oneShot: false }).rpc("ping", {});
    expect(reply).toEqual({
      ok: false,
      error: {
        code: "interrupted",
        message: "PrologProcess is not running; call start() before rpc()",
        details: { method: "ping" },
      },
    });
  });

  test("throws once a started process is lost", async () => {
    const { prolog } = attached();
    internals(prolog).process = null;
    await expect(prolog.rpc("ping", {})).rejects.toThrow();
  });

  test("throws when the process is lost while the request waits its turn", async () => {
    const { prolog } = attached();
    const first = prolog.rpc("save", {});
    const second = prolog.rpc("save", {});
    const running = await pending(prolog);
    internals(prolog).process = null;
    internals(prolog).terminationReason = "gone while queued";
    running.answer({ segments: ["", "json", '{"ok":true,"result":{}}'] });
    await first;
    await expect(second).rejects.toThrow("gone while queued");
  });

  test("writes reads to a read connection and writes to connection 0", async () => {
    const { prolog, written } = attached({ readConnections: 2 });
    for (const [method, options] of [
      ["ping", undefined],
      ["ping", { readOnly: false }],
      ["save", { readOnly: true }],
    ] as const) {
      const reply = prolog.rpc(method, {}, options);
      (await pending(prolog)).answer({
        segments: ["", "json", '{"ok":true,"result":{}}'],
      });
      await reply;
    }
    expect(written.map((frame) => frame.split(" ")[1])).toEqual([
      "1",
      "0",
      "0",
    ]);
  });

  test("sends a read to connection 0 when there are no read connections", async () => {
    const { prolog, written } = attached({ readConnections: 0 });
    const reply = prolog.rpc("ping", {});
    (await pending(prolog)).fail("lost");
    await reply;
    expect(written.map((frame) => frame.split(" ")[1])).toEqual(["0"]);
  });

  test("runs one write at a time and numbers the frames upwards", async () => {
    const { prolog, written } = attached();
    const first = prolog.rpc("save", {});
    const second = prolog.rpc("save", {});
    const running = await pending(prolog);
    await new Promise((resolve) => setTimeout(resolve, 5));
    expect(written).toHaveLength(1);
    running.answer({ segments: ["", "json", '{"ok":true,"result":{}}'] });
    await first;
    (await pending(prolog)).answer({
      segments: ["", "json", '{"ok":true,"result":{}}'],
    });
    await second;
    const ids = written.map((frame) => Number(frame.split(" ")[2]));
    expect(ids).toEqual([1, 2]);
  });

  test("clears old error output only when no other request is waiting", async () => {
    const { prolog } = attached({ readConnections: 2 });
    internals(prolog).errorBuffer = "old";
    const first = prolog.rpc("ping", {});
    await pending(prolog);
    expect(internals(prolog).errorBuffer).toBe("");
    internals(prolog).errorBuffer = "of the first request";
    const second = prolog.rpc("ping", {});
    while (internals(prolog).pendingQueries.size < 2) {
      await new Promise((resolve) => setTimeout(resolve, 1));
    }
    expect(internals(prolog).errorBuffer).toBe("of the first request");
    for (const entry of internals(prolog).pendingQueries.values()) {
      entry.fail("lost");
    }
    await Promise.all([first, second]);
  });

  test("returns the result, and only a write drops the query cache", async () => {
    const { prolog } = attached();
    for (const [method, cached] of [
      ["ping", 1],
      ["save", 0],
    ] as const) {
      internals(prolog).cache.set("goal", {});
      const reply = prolog.rpc(method, {});
      (await pending(prolog)).answer({
        segments: ["", "json", '{"ok":true,"result":{"n":1}}'],
      });
      expect(await reply).toEqual({ ok: true, result: { n: 1 } } as never);
      expect(internals(prolog).cache.size).toBe(cached);
    }
  });

  test("an answered request leaves no timer behind", async () => {
    const { prolog, child } = attached({ timeout: 30 });
    const reply = prolog.rpc("ping", {});
    (await pending(prolog)).answer({
      segments: ["", "json", '{"ok":true,"result":{}}'],
    });
    await reply;
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(child.killed).toBe(false);
  });

  test.each([
    ["a bare number", ["", "json", "5"]],
    ["null", ["", "json", "null"]],
  ])("rejects %s as an envelope", async (_name, segments) => {
    expect(await answeredWith(segments)).toEqual({
      ok: false,
      error: {
        code: "internal_error",
        message: "Unexpected JSON-RPC envelope for ping",
        details: { method: "ping" },
      },
    });
  });

  test.each([
    '{"ok":false}',
    '{"ok":false,"error":{"details":null}}',
    '{"ok":false,"error":{"message":7,"details":"text"}}',
  ])("fills in a whole error for %s", async (json) => {
    expect(await answeredWith(["", "json", json])).toEqual({
      ok: false,
      error: {
        code: "internal_error",
        message: "RPC method failed: ping",
        details: {},
      },
    });
  });

  test.each([
    ["unparseable JSON", ["", "json", "{"], "Malformed JSON-RPC response"],
    ["no json segment", [""], "Unexpected JSON-RPC envelope"],
    ["no ok field", ["", "json", "{}"], "Unexpected JSON-RPC envelope"],
  ])("reports %s as internal_error", async (_name, segments, message) => {
    const reply = await answeredWith(segments);
    expect(reply.ok).toBe(false);
    if (reply.ok) return;
    expect(reply.error.code).toBe("internal_error");
    expect(reply.error.message).toContain(message);
    expect(reply.error.details).toEqual({ method: "ping" });
  });

  test("keeps a structured error and fills in what is missing or unknown", async () => {
    expect(
      await answeredWith([
        "",
        "json",
        '{"ok":false,"error":{"code":"stale_snapshot","message":"stale","details":{"a":1}}}',
      ]),
    ).toEqual({
      ok: false,
      error: { code: "stale_snapshot", message: "stale", details: { a: 1 } },
    });
    expect(
      await answeredWith(["", "json", '{"ok":false,"error":{"code":"nope"}}']),
    ).toEqual({
      ok: false,
      error: {
        code: "internal_error",
        message: "RPC method failed: ping",
        details: {},
      },
    });
  });

  test.each([
    ["overflow", "overflow", "output overflow (ENOBUFS): rpc:ping"],
    ["lost", "interrupted", "process exited during rpc: ping"],
  ] as const)(
    "answers %s with its code and remembers why the session ended",
    async (kind, code, reason) => {
      const { prolog } = attached();
      const reply = prolog.rpc("ping", {});
      (await pending(prolog)).fail(kind);
      expect(await reply).toMatchObject({
        ok: false,
        error: { code, details: { method: "ping" } },
      });
      expect(internals(prolog).pendingQueries.size).toBe(0);
      internals(prolog).process = null;
      await expect(prolog.rpc("ping", {})).rejects.toThrow(reason);
    },
  );

  test("ends the session when a request times out", async () => {
    const { prolog, child } = attached({ timeout: 20 });
    await expect(prolog.rpc("ping", {})).rejects.toThrow(
      "RPC timeout after 0.02s (method=ping, pid=4242)",
    );
    expect(child.killed).toBe(true);
    expect(internals(prolog).pendingQueries.size).toBe(0);
    await expect(prolog.rpc("ping", {})).rejects.toThrow("rpc timeout: ping");
  });
});
