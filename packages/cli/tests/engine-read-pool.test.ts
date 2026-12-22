import { afterAll, afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { EngineClient } from "../src/engine.js";
import { PROLOG_INTERRUPTED_ERROR, PrologProcess } from "../src/prolog.js";
import { ensureBranchStoreManifest } from "../src/utils/branch-store-locator.js";

// Real SWI-Prolog processes: the pool's promises (reads side by side, a write
// alone, one lost connection not taking the others down) only show up against
// the real server.

describe("PrologProcess read connections", () => {
  const processes: PrologProcess[] = [];

  async function started(readConnections: number): Promise<PrologProcess> {
    const prolog = new PrologProcess({
      oneShot: false,
      readConnections,
      timeout: 30_000,
    });
    processes.push(prolog);
    await prolog.start();
    return prolog;
  }

  afterEach(async () => {
    for (const prolog of processes.splice(0)) {
      await prolog.terminate().catch(() => undefined);
    }
  });

  test("runs reads side by side on their own threads", async () => {
    const prolog = await started(3);
    const startedAt = Date.now();
    const answers = await Promise.all(
      [1, 2, 3].map((n) =>
        prolog.queryRead(`sleep(0.5), thread_self(Me), N = ${n}`),
      ),
    );
    // Three half-second sleeps one after another would take 1.5 s.
    expect(Date.now() - startedAt).toBeLessThan(1_200);
    expect(answers.map((answer) => answer.bindings.N)).toStrictEqual([
      "1",
      "2",
      "3",
    ]);
    const threads = answers.map((answer) => answer.bindings.Me);
    expect(new Set(threads).size).toBe(3);
  });

  test("runs reads one after another when there are no read connections", async () => {
    const prolog = await started(0);
    const startedAt = Date.now();
    await Promise.all(
      [1, 2].map((n) => prolog.queryRead(`sleep(0.4), N = ${n}`)),
    );
    expect(Date.now() - startedAt).toBeGreaterThanOrEqual(750);
  });

  test("lets a write wait for running reads and hold back later reads", async () => {
    const prolog = await started(3);
    const stamp = "get_time(T)";
    const early = prolog.queryRead(`${stamp}, sleep(0.4), get_time(End)`);
    const write = prolog.query(`${stamp}, sleep(0.3), get_time(End)`);
    const late = prolog.queryRead(`${stamp}, get_time(End)`);
    const [first, second, third] = await Promise.all([early, write, late]);
    const at = (answer: { bindings: Record<string, string> }, key: string) =>
      Number(answer.bindings[key]);
    // The write starts once the earlier read ended; the later read starts
    // once the write ended.
    expect(at(second, "T")).toBeGreaterThanOrEqual(at(first, "End") - 0.001);
    expect(at(third, "T")).toBeGreaterThanOrEqual(at(second, "End") - 0.001);
  });

  test("answers errors and failures per query without disturbing the others", async () => {
    const prolog = await started(2);
    const [error, failure, good, again] = await Promise.all([
      prolog.queryRead("X is 1/0"),
      prolog.queryRead("fail"),
      prolog.queryRead("X = 'héllo wörld ✓'"),
      prolog.queryRead("X = 2"),
    ]);
    expect(error.success).toBe(false);
    expect(error.error).toContain("zero_divisor");
    expect(failure.success).toBe(false);
    expect(good.bindings.X).toBe("'héllo wörld ✓'");
    expect(again.bindings.X).toBe("2");
  });

  test("keeps serving after one connection's thread dies", async () => {
    const prolog = await started(2);
    const lost = await prolog.queryRead("thread_self(Me), thread_exit(Me)");
    expect(lost.success).toBe(false);
    expect(lost.error).toContain("stopped before it answered");
    expect(prolog.needsRestart()).toBe(false);
    const answers = await Promise.all([
      prolog.queryRead("X = a"),
      prolog.queryRead("X = b"),
      prolog.query("X = c"),
    ]);
    expect(answers.map((answer) => answer.bindings.X)).toStrictEqual([
      "a",
      "b",
      "c",
    ]);
  });

  test("handles rapid repeated thread exits without alias collision or existence_error", async () => {
    const prolog = await started(1);
    for (let round = 0; round < 5; round += 1) {
      const lost = await prolog.queryRead("thread_self(Me), thread_exit(Me)");
      expect(lost.success).toBe(false);
      expect(lost.error).toContain("stopped before it answered");
      const next = await prolog.queryRead(`X = ok_${round}`);
      expect(next.success).toBe(true);
      expect(next.bindings.X).toBe(`ok_${round}`);
    }
    expect(prolog.needsRestart()).toBe(false);
  });

  test("ends every query in flight when the session stops", async () => {
    const prolog = await started(3);
    const running = [
      prolog.queryRead("sleep(5)"),
      prolog.queryRead("sleep(5)"),
      prolog.query("sleep(5)"),
    ].map((query) =>
      query.then(
        (answer) => answer,
        (error: unknown) => ({ success: false, error: String(error) }),
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 300));
    await prolog.terminate();
    const answers = await Promise.all(running);
    for (const answer of answers) {
      expect(answer.success).toBe(false);
      expect(String(answer.error)).toMatch(
        new RegExp(`${PROLOG_INTERRUPTED_ERROR}|no longer running`),
      );
    }
  });

  test("frames awkward text and a large answer on a read connection", async () => {
    const prolog = await started(2);
    // CRLF between the tokens of the goal and inside a quoted string.
    const crlf = await prolog.queryRead('X = "a\r\nb é😀",\r\nY = 2\r\n');
    expect(crlf.success).toBe(true);
    expect(crlf.bindings.Y).toBe("2");
    expect(JSON.parse(String(crlf.bindings.X))).toBe("a\r\nb é😀");
    // A multi-byte answer of about 2 MB is framed by bytes, not characters.
    const large = await prolog.queryRead(
      "length(L, 1000000), maplist(=('é'), L), atomic_list_concat(L, A)",
    );
    expect(large.success).toBe(true);
    expect(String(large.bindings.A)).toHaveLength(1_000_000);
    // Both the read connection and the main one still answer.
    expect((await prolog.queryRead("X = after")).bindings.X).toBe("after");
    expect((await prolog.query("X = main")).bindings.X).toBe("main");
  });
});

describe("engine read pool", () => {
  const roots: string[] = [];
  const clients: EngineClient[] = [];
  const previous = process.env.KIBI_ENGINE_READ_CONNECTIONS;
  const previousIdle = process.env.KIBI_ENGINE_IDLE_TIMEOUT_MS;

  afterEach(async () => {
    for (const client of clients.splice(0)) {
      try {
        await client.stop(false);
      } finally {
        await client.terminate();
      }
    }
    for (const root of roots.splice(0)) {
      rmSync(root, { recursive: true, force: true });
    }
  });

  afterAll(() => {
    for (const [name, value] of [
      ["KIBI_ENGINE_READ_CONNECTIONS", previous],
      ["KIBI_ENGINE_IDLE_TIMEOUT_MS", previousIdle],
    ] as const) {
      if (value === undefined) Reflect.deleteProperty(process.env, name);
      else process.env[name] = value;
    }
  });

  function entityGoal(id: string): string {
    return `kb_commit_upsert(req, [id='${id}', title="Pool requirement ${id}", status=open, created_at="2026-08-12T00:00:00Z", updated_at="2026-08-12T00:00:00Z", source="documentation/pool.md", tags=[pool]], [], true, _)`;
  }

  async function startEngine(connections: number): Promise<EngineClient> {
    process.env.KIBI_ENGINE_READ_CONNECTIONS = String(connections);
    process.env.KIBI_ENGINE_IDLE_TIMEOUT_MS = "120000";
    const root = mkdtempSync(path.join(tmpdir(), "kibi-read-pool-"));
    roots.push(root);
    ensureBranchStoreManifest(root, "main");
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 60_000,
      readLimits: null,
    });
    clients.push(client);
    await client.start();
    return client;
  }

  async function seed(client: EngineClient, count: number): Promise<void> {
    for (let index = 0; index < count; index += 1) {
      const id = `REQ-POOL-${String(index).padStart(3, "0")}`;
      const result = await client.query(entityGoal(id));
      expect(result.success).toBe(true);
    }
  }

  function readers(client: EngineClient): Array<() => Promise<string>> {
    const pages = [0, 10, 20, 30].map(
      (offset) => async () =>
        JSON.stringify(
          await client.queryEntities({ type: "req", limit: 10, offset }),
        ),
    );
    const searches = ["Pool", "REQ-POOL-007", "nothing-matches-this"].map(
      (query) => async () =>
        JSON.stringify(
          await client.searchEntities({ query, limit: 20, offset: 0 }),
        ),
    );
    const ones = ["REQ-POOL-001", "REQ-POOL-039"].map(
      (id) => async () =>
        JSON.stringify(await client.queryEntities({ id, limit: 1, offset: 0 })),
    );
    const goals = [
      "findall(Id, kb_entity(Id, req, _), Ids), length(Ids, Count)",
    ].map((goal) => async () => JSON.stringify(await client.query(goal)));
    return [...pages, ...searches, ...ones, ...goals];
  }

  test("answers a burst of parallel reads exactly like the same reads one by one", async () => {
    const client = await startEngine(4);
    await seed(client, 40);
    const reads = readers(client);
    const serial: string[] = [];
    for (const read of reads) serial.push(await read());
    for (let round = 0; round < 3; round += 1) {
      const parallel = await Promise.all(
        reads.flatMap((read) => [read(), read(), read()]),
      );
      expect(parallel).toStrictEqual(
        serial.flatMap((answer) => [answer, answer, answer]),
      );
    }
  }, 120_000);

  test("answers parallel reads the same on a single read connection", async () => {
    const wide = await startEngine(4);
    await seed(wide, 12);
    const wideAnswers = await Promise.all(readers(wide).map((read) => read()));
    await wide.stop(false);
    const narrow = await startEngine(0);
    await seed(narrow, 12);
    const narrowAnswers = await Promise.all(
      readers(narrow).map((read) => read()),
    );
    expect(wideAnswers).toStrictEqual(narrowAnswers);
  }, 120_000);

  test("lets reads mixed with writes see whole states only", async () => {
    const client = await startEngine(4);
    await seed(client, 10);
    const writes = Array.from({ length: 12 }, (_, index) =>
      client.query(entityGoal(`REQ-MIX-${String(index).padStart(2, "0")}`)),
    );
    const reads = Array.from({ length: 36 }, (_, index) =>
      index % 3 === 0
        ? client.searchEntities({ query: "Pool", limit: 100, offset: 0 })
        : client.queryEntities({ type: "req", limit: 100, offset: 0 }),
    );
    const [written, seen] = await Promise.all([
      Promise.all(writes),
      Promise.all(reads),
    ]);
    expect(written.every((result) => result.success)).toBe(true);
    for (const page of seen) {
      // Whole states: the count is a state between "before" and "after the
      // last write", and the page holds as many rows as the count says.
      expect(page.count).toBeGreaterThanOrEqual(10);
      expect(page.count).toBeLessThanOrEqual(22);
      expect(page.entities).toHaveLength(page.count);
    }
    const final = await client.queryEntities({
      type: "req",
      limit: 100,
      offset: 0,
    });
    expect(final.count).toBe(22);
    // A read asked for after a write was asked for sees that write.
    const ordered = await Promise.all([
      client.query(entityGoal("REQ-LAST")),
      client.queryEntities({ id: "REQ-LAST", limit: 1, offset: 0 }),
    ]);
    expect(ordered[0].success).toBe(true);
    expect(ordered[1].count).toBe(1);
  }, 120_000);

  test("keeps answering while a long read runs beside quick ones", async () => {
    const client = await startEngine(2);
    await seed(client, 5);
    const slow = client.query(
      "findall(X, (between(1, 400000, X), X < 0), _), kb_entity(_, req, _)",
    );
    const startedAt = Date.now();
    const quick = await client.queryEntities({ limit: 5, offset: 0 });
    expect(quick.count).toBe(5);
    await slow;
    expect(Date.now() - startedAt).toBeLessThan(30_000);
  }, 120_000);

  test("holds concurrent reads behind withExclusiveBootstrap until setup completes", async () => {
    const prolog = new PrologProcess({
      oneShot: false,
      readConnections: 2,
      timeout: 30_000,
    });
    const order: string[] = [];
    let releaseSetup!: () => void;
    const setupPaused = new Promise<void>((resolve) => {
      releaseSetup = resolve;
    });
    let startedResolve!: () => void;
    const childStarted = new Promise<void>((resolve) => {
      startedResolve = resolve;
    });
    const bootPromise = prolog.withExclusiveBootstrap(async (query) => {
      await prolog.start();
      order.push("started");
      startedResolve();
      await setupPaused;
      const res = await query("X = bootstrapped");
      expect(res.success).toBe(true);
      order.push("bootstrapped");
    });
    await childStarted;
    // Start a read while boot is paused between start() and its setup queries.
    const readPromise = prolog.queryRead("Y = read_after_boot").then((res) => {
      order.push("read");
      return res;
    });
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(order).toStrictEqual(["started"]);
    releaseSetup();
    await bootPromise;
    const readResult = await readPromise;
    expect(readResult.success).toBe(true);
    expect(readResult.bindings.Y).toBe("read_after_boot");
    expect(order).toStrictEqual(["started", "bootstrapped", "read"]);
    await prolog.terminate();
  }, 30_000);

  test("populates kb_property_fact_index/7 safely under concurrent checks", async () => {
    const client = await startEngine(4);
    await seed(client, 6);
    // Load checks.pl (exclusive write) and run parallel check_all_json reads
    // that populate kb_property_fact_index/7 from scratch on first access.
    const loadChecks = await client.query(
      "module_property(kb, file(KbFile)), file_directory_name(KbFile, KbDir), directory_file_path(KbDir, 'checks.pl', ChecksFile), use_module(ChecksFile)",
    );
    expect(loadChecks.success).toBe(true);
    const results = await Promise.all(
      Array.from({ length: 8 }, () =>
        client.query("checks:check_all_json(JsonString)"),
      ),
    );
    for (const res of results) {
      expect(res.success).toBe(true);
      expect(res.bindings.JsonString).toBe(results[0]?.bindings.JsonString);
    }
  }, 120_000);

  test("serves storageStatus and command status concurrently on the read pool", async () => {
    const client = await startEngine(3);
    await seed(client, 3);
    const [s1, s2] = await Promise.all([
      client.storageStatus(),
      client.queryStatusJson(),
    ]);
    expect(s1.success).toBe(true);
    expect(s2.success).toBe(true);
  }, 120_000);
});
