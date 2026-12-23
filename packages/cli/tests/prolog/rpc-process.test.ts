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
    expect(reply).toMatchObject({
      ok: false,
      error: { code: "internal_error", details: { method: "ping" } },
    });
  });

  test("is refused before start()", async () => {
    const reply = await new PrologProcess({ oneShot: false }).rpc("ping", {});
    expect(reply).toMatchObject({ ok: false, error: { code: "interrupted" } });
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
    running.answer({ segments: ["", "json", '{"ok":true,"result":{}}'] });
    await first;
    await expect(second).rejects.toThrow();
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

  test("answers overflow and lost-process failures with their codes", async () => {
    for (const [kind, code] of [
      ["overflow", "overflow"],
      ["lost", "interrupted"],
    ] as const) {
      const { prolog } = attached();
      const reply = prolog.rpc("ping", {});
      (await pending(prolog)).fail(kind);
      expect(await reply).toMatchObject({ ok: false, error: { code } });
    }
  });

  test("ends the session when a request times out", async () => {
    const { prolog, child } = attached({ timeout: 20 });
    await expect(prolog.rpc("ping", {})).rejects.toThrow(
      "RPC timeout after 0.02s (method=ping, pid=4242)",
    );
    expect(child.killed).toBe(true);
  });
});
