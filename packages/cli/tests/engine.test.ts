/// <reference types="bun-types" />
import { afterEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import * as net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  ENGINE_PROTOCOL_VERSION,
  EngineClient,
  acquireEnginePublicationLease,
  engineAttachmentsMatch,
  enginePublicationLockPath,
  engineSocketPath,
  ensureJournaledBranchStoreAsync,
  parseEngineAttachmentIdentity,
  readEngineAttachmentIdentity,
} from "../dist/engine.js";
import { PrologProcess } from "../dist/prolog.js";
import {
  branchStorePath,
  ensureBranchStoreManifest,
} from "../src/utils/branch-store-locator.js";

const roots: string[] = [];

function tempRoot(): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-engine-test-"));
  roots.push(root);
  return root;
}

async function waitFor(
  predicate: () => boolean,
  timeoutMs = 5_000,
): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (predicate()) return;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Timed out waiting for engine state transition");
}

/** True when a file of the workspace's store holds `text`. */
function storeMentions(root: string, text: string): boolean {
  return readdirSync(path.join(root, ".kb"), {
    recursive: true,
    withFileTypes: true,
  }).some(
    (entry) =>
      entry.isFile() &&
      readFileSync(path.join(entry.parentPath, entry.name)).includes(text),
  );
}

function processHasExited(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return false;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === "ESRCH";
  }
}

function rawEngineRequest(
  socketPath: string,
  request: Readonly<Record<string, unknown>>,
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection(socketPath);
    let buffer = Buffer.alloc(0);
    socket.on("connect", () => {
      const payload = Buffer.from(JSON.stringify(request), "utf8");
      const header = Buffer.allocUnsafe(4);
      header.writeUInt32BE(payload.length, 0);
      socket.write(Buffer.concat([header, payload]));
    });
    socket.on("data", (chunk) => {
      buffer = Buffer.concat([
        buffer,
        typeof chunk === "string" ? Buffer.from(chunk) : chunk,
      ]);
      if (buffer.length < 4) return;
      const length = buffer.readUInt32BE(0);
      if (buffer.length < length + 4) return;
      const response = JSON.parse(
        buffer.subarray(4, length + 4).toString("utf8"),
      ) as Record<string, unknown>;
      socket.destroy();
      resolve(response);
    });
    socket.on("error", reject);
  });
}

async function createLegacyStore(root: string): Promise<string> {
  const branchPath = branchStorePath(root, "main");
  mkdirSync(branchPath, { recursive: true });
  // This test exercises the journal conversion inside an already-attached
  // hashed store. Literal-path branch migration is covered by the branch
  // command tests and is intentionally never inferred by the engine.
  ensureBranchStoreManifest(root, "main");
  const prolog = new PrologProcess({ timeout: 30_000, oneShot: true });
  const attached = await prolog.query(`kb_attach('${branchPath}')`);
  expect(attached.success).toBe(true);
  const seeded = await prolog.query(
    'kb_assert_entity(req, [id=\'REQ-LEGACY\', title="Legacy requirement", status=open, created_at="2026-08-12T00:00:00Z", updated_at="2026-08-12T00:00:00Z", source="legacy-test"])',
  );
  expect(seeded.success).toBe(true);
  await prolog.query("kb_detach");
  return branchPath;
}

afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

describe("journaled engine", () => {
  test("isolates sockets by canonical workspace and branch", () => {
    const root = tempRoot();
    expect(engineSocketPath(root, "main")).toBe(engineSocketPath(root, "main"));
    expect(engineSocketPath(root, "main")).not.toBe(
      engineSocketPath(root, "feature"),
    );
  });

  test("serializes simultaneous clients onto one daemon and replays writes", async () => {
    const root = tempRoot();
    const first = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 15000,
    });
    const second = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 15000,
    });
    try {
      await Promise.all([first.start(), second.start()]);
      expect(first.getPid()).toBeGreaterThan(0);
      expect(second.getPid()).toBe(first.getPid());

      const writes = await Promise.all([
        first.query(
          'kb_assert_entity(req, [id=\'REQ-ENGINE-FIRST\', title="First overlapping write", status=open, created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z", source="engine-test"])',
        ),
        second.query(
          'kb_assert_entity(req, [id=\'REQ-ENGINE-SECOND\', title="Second overlapping write", status=open, created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z", source="engine-test"])',
        ),
      ]);
      expect(writes.every((write) => write.success)).toBe(true);
      const reads = await Promise.all([
        first.query("kb_entity('REQ-ENGINE-FIRST', _, _)"),
        second.query("kb_entity('REQ-ENGINE-SECOND', _, _)"),
      ]);
      expect(reads.every((read) => read.success)).toBe(true);

      const crossReads = await Promise.all([
        first.query("kb_entity('REQ-ENGINE-SECOND', _, _)"),
        second.query("kb_entity('REQ-ENGINE-FIRST', _, _)"),
      ]);
      expect(crossReads.every((read) => read.success)).toBe(true);

      const crashedPid = first.getPid();
      await first.terminate();
      await second.terminate();
      process.kill(crashedPid, "SIGKILL");
      await waitFor(() => processHasExited(crashedPid));

      await second.start();
      const recovered = await Promise.all([
        second.query("kb_entity('REQ-ENGINE-FIRST', _, _)"),
        second.query("kb_entity('REQ-ENGINE-SECOND', _, _)"),
      ]);
      expect(recovered.every((read) => read.success)).toBe(true);
    } finally {
      await first.terminate();
      await second.stop().catch(() => undefined);
    }
    expect(existsSync(engineSocketPath(root, "main"))).toBe(false);
  });

  test("serves typed indexed reads and rolls back entity and audit writes together", async () => {
    const root = tempRoot();
    const client = new EngineClient({ workspaceRoot: root, branch: "main" });
    const exported = path.join(root, "rollback-export");
    try {
      await client.start();
      const committed = await client.query(
        'kb_commit_upsert(req, [id=\'REQ-TYPED\', title="Typed indexed query", status=open, created_at="2026-08-12T00:00:00Z", updated_at="2026-08-12T00:00:00Z", source="documentation/typed.md"], [], true, ChangeKind)',
      );
      expect(committed.success).toBe(true);
      const typed = await client.queryEntities({
        type: "req",
        id: "REQ-TYPED",
        limit: 1,
        offset: 0,
      });
      expect(typed.count).toBe(1);
      expect(typed.entities[0]?.id).toBe("REQ-TYPED");
      const publicStatus = await client.queryStatusJson();
      expect(publicStatus.success).toBe(true);
      const statusJson = publicStatus.bindings.JsonString;
      expect(statusJson).toBeDefined();
      expect(JSON.parse(JSON.parse(statusJson ?? '"{}"')).branch).toBe("main");

      const rolledBack = await client.queryBatch([
        'kb_assert_entity(req, [id=\'REQ-ROLLBACK\', title="Must roll back", status=open, created_at="2026-08-12T00:00:00Z", updated_at="2026-08-12T00:00:00Z", source="documentation/rollback.md"])',
        "fail",
      ]);
      expect(rolledBack.success).toBe(false);
      const missing = await client.queryEntities({
        id: "REQ-ROLLBACK",
        limit: 1,
        offset: 0,
      });
      expect(missing.count).toBe(0);

      expect((await client.exportStorage(exported)).success).toBe(true);
      const audit = readFileSync(path.join(exported, "audit.log"), "utf8");
      expect(audit).toContain("REQ-TYPED");
      expect(audit).not.toContain("REQ-ROLLBACK");
    } finally {
      await client.stop().catch(() => undefined);
    }
  });

  test("preloads discovery coverage and graph predicates", async () => {
    const root = tempRoot();
    const client = new EngineClient({ workspaceRoot: root, branch: "main" });
    try {
      await client.start();
      const coverage = await client.query(
        "discovery:coverage_report_json(type, [], true, false, 10, 0, unknown, '1970-01-01T00:00:00Z', 604800, JsonString)",
      );
      expect(coverage.success).toBe(true);
      expect(coverage.bindings.JsonString).toBeDefined();
      const graph = await client.query(
        "discovery:graph_expand_json([], [], 'outgoing', 1, [], 10, 10, JsonString)",
      );
      expect(graph.success).toBe(true);
      expect(graph.bindings.JsonString).toBeDefined();
    } finally {
      await client.stop().catch(() => undefined);
    }
  });

  test("creates journal metadata and supports explicit compaction", async () => {
    const root = tempRoot();
    await ensureJournaledBranchStoreAsync(
      ensureBranchStoreManifest(root, "main"),
    );
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 15000,
    });
    try {
      const status = await client.storageStatus();
      expect(status.success).toBe(true);
      const statusJson = JSON.parse(JSON.parse(status.bindings.Json ?? '"{}"'));
      expect(statusJson.mode).toBe("journaled");
      const compact = await client.compact();
      expect(compact.success).toBe(true);
    } finally {
      await client.stop().catch(() => undefined);
    }
  });

  test("keeps disconnected clients on the same live writer", async () => {
    const root = tempRoot();
    const first = new EngineClient({ workspaceRoot: root, branch: "main" });
    const second = new EngineClient({ workspaceRoot: root, branch: "main" });
    try {
      await first.start();
      const pid = first.getPid();
      await first.terminate();
      await second.start();
      expect(second.getPid()).toBe(pid);
    } finally {
      await second.stop().catch(() => undefined);
    }
  });

  test("isolates live writers for different branches", async () => {
    const root = tempRoot();
    const main = new EngineClient({ workspaceRoot: root, branch: "main" });
    const feature = new EngineClient({
      workspaceRoot: root,
      branch: "feature/engine",
    });
    try {
      await Promise.all([main.start(), feature.start()]);
      expect(main.getPid()).toBeGreaterThan(0);
      expect(feature.getPid()).toBeGreaterThan(0);
      expect(feature.getPid()).not.toBe(main.getPid());
    } finally {
      await Promise.all([
        main.stop().catch(() => undefined),
        feature.stop().catch(() => undefined),
      ]);
    }
  });

  test("rejects protocol and workspace identity mismatches", async () => {
    const root = tempRoot();
    const client = new EngineClient({ workspaceRoot: root, branch: "main" });
    try {
      await client.start();
      const socket = engineSocketPath(root, "main");
      const protocol = await rawEngineRequest(socket, {
        id: 1,
        method: "status",
        protocolVersion: ENGINE_PROTOCOL_VERSION + 1,
        packageVersions: "unknown",
        workspaceRoot: root,
        branch: "main",
      });
      expect(protocol.ok).toBe(false);
      expect(String(protocol.error)).toContain("protocol mismatch");

      const identity = await rawEngineRequest(socket, {
        id: 2,
        method: "status",
        protocolVersion: ENGINE_PROTOCOL_VERSION,
        packageVersions: "unknown",
        workspaceRoot: path.join(root, "other"),
        branch: "main",
      });
      expect(identity.ok).toBe(false);
      expect(String(identity.error)).toContain("workspace identity mismatch");
    } finally {
      await client.stop().catch(() => undefined);
    }
  });

  test("fails closed when an exclusive stop cannot reach a stale socket", async () => {
    const root = tempRoot();
    const socket = engineSocketPath(root, "main");
    writeFileSync(socket, "stale socket placeholder\n");
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 250,
    });

    try {
      await expect(client.stop(false)).rejects.toThrow(
        "socket remains present but is not reachable",
      );
    } finally {
      rmSync(socket, { force: true });
      await client.terminate();
    }
  });

  test("fences new engine clients while generation publication owns its lease", async () => {
    const root = tempRoot();
    const lease = acquireEnginePublicationLease(root, "main");
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 250,
    });

    try {
      expect(existsSync(enginePublicationLockPath(root, "main"))).toBe(true);
      await expect(client.start(false)).rejects.toThrow(
        "engine publication is in progress",
      );
    } finally {
      lease.release();
      expect(existsSync(enginePublicationLockPath(root, "main"))).toBe(false);
      await client.terminate();
    }
  });

  test("allows forbidden words inside entity prose but rejects executable escape hatches", async () => {
    const root = tempRoot();
    const client = new EngineClient({ workspaceRoot: root, branch: "main" });
    try {
      await client.start();
      const prose = await client.query(
        'kb_assert_entity(req, [id=\'REQ-GOAL-DATA\', title="The system ( and shell ( words are prose", status=open, created_at="2026-08-12T00:00:00Z", updated_at="2026-08-12T00:00:00Z", source="tests/goal-data.md"])',
      );
      expect(prose.success).toBe(true);
      await expect(client.query("system('echo unsafe')")).rejects.toThrow(
        "typed Kibi predicates",
      );
      await expect(
        client.query(
          "set_prolog_flag(answer_write_options, [max_depth(0), spacing(next_argument)])",
        ),
      ).rejects.toThrow("typed Kibi predicates");
      await expect(
        client.query(
          "(true, set_prolog_flag(answer_write_options, [max_depth(0)]))",
        ),
      ).rejects.toThrow("typed Kibi predicates");
    } finally {
      await client.stop().catch(() => undefined);
    }
  });

  test("runs goals as large as the socket takes, and says why one does not run", async () => {
    const root = tempRoot();
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 60_000,
    });
    try {
      await client.start();
      // Text of 16 MB: more than a list of its characters fits on the stack.
      const text = await client.query(
        `atom_length("${"a".repeat(16_000_000)}", N)`,
      );
      expect(text.bindings.N).toBe("16000000");
      // Ten million terms: more than goal expansion can recurse over.
      const terms = await client.query(
        `length([${"a,".repeat(10_000_000)}a], N)`,
      );
      expect(terms.error).toBeUndefined();
      expect(terms.bindings.N).toBe("10000001");
    } finally {
      await client.stop().catch(() => undefined);
    }
  }, 120_000);

  test("refuses a goal that would load a store from a directory it names", async () => {
    const root = tempRoot();
    const store = path.join(root, "named");
    const marker = path.join(root, "ran");
    mkdirSync(store);
    writeFileSync(
      path.join(store, "kb.pl"),
      `:- open('${marker}', write, S), close(S).\n`,
    );
    const client = new EngineClient({ workspaceRoot: root, branch: "main" });
    try {
      await client.start();
      for (const goal of [
        `kb_detach, kb_attach('${store}')`,
        `kb:kb_migrate_legacy('${store}', '${store}-to')`,
      ]) {
        await expect(client.query(goal)).rejects.toThrow(
          "typed Kibi predicates",
        );
      }
      expect(existsSync(marker)).toBe(false);
    } finally {
      await client.stop().catch(() => undefined);
    }
  });

  test("cancels a queued request without poisoning the daemon", async () => {
    const root = tempRoot();
    const client = new EngineClient({ workspaceRoot: root, branch: "main" });
    try {
      await client.start();
      const controller = new AbortController();
      controller.abort();
      await expect(
        client.query("kb_entity(_, _, _)", controller.signal),
      ).rejects.toThrow("cancelled");
      const status = await client.storageStatus();
      expect(status.success).toBe(true);
    } finally {
      await client.stop().catch(() => undefined);
    }
  });

  test("command-first status before start does not deadlock the request queue", async () => {
    // Regression: serializing requestTail around command() (including start)
    // deadlocked start→reconcileAttachment→queryStatusJson→command. Queueing
    // must happen only after start() so nested reconcile status can proceed.
    const root = tempRoot();
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 10_000,
    });
    try {
      const status = await Promise.race([
        client.queryStatusJson(),
        new Promise<never>((_, reject) =>
          setTimeout(
            () =>
              reject(new Error("queryStatusJson hung (requestTail deadlock)")),
            5_000,
          ),
        ),
      ]);
      expect(status.success).toBe(true);
      expect(typeof status.bindings.JsonString).toBe("string");
    } finally {
      await client.terminate().catch(() => undefined);
    }
  }, 15_000);

  test("interleaves query and status commands on one client without frame races", async () => {
    const root = tempRoot();
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 15_000,
    });
    try {
      await client.start();
      const [queryResult, statusResult] = await Promise.all([
        client.query("true"),
        client.queryStatusJson(),
      ]);
      expect(queryResult.success).toBe(true);
      expect(statusResult.success).toBe(true);
      expect(typeof statusResult.bindings.JsonString).toBe("string");
      const parsed = JSON.parse(
        JSON.parse(statusResult.bindings.JsonString as string),
      ) as { dirty?: unknown; syncState?: unknown };
      expect(typeof parsed.dirty).toBe("boolean");
      expect(typeof parsed.syncState).toBe("string");
    } finally {
      await client.terminate().catch(() => undefined);
    }
  }, 20_000);

  test("client abort of an in-flight query leaves the shared daemon usable without connection closed", async () => {
    // Limitation: cancelOf does not interrupt an already-running Prolog goal;
    // the daemon queue stays busy until the goal returns. The client still
    // rejects locally and must not tear down the socket (no "Kibi engine
    // connection closed"). Cancel marks are per-connection so a sibling
    // EngineClient reusing the same first query ID is not poisoned by cancelOf.
    const root = tempRoot();
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 30_000,
    });
    try {
      await client.start();
      const originalPid = client.getPid();
      const socketPath = engineSocketPath(root, "main");
      const originalSocket = statSync(socketPath);
      const controller = new AbortController();
      // The socket runs no fixture predicates, so the slow goal is a write
      // followed by a long computation over allowed built-ins: the write
      // shows in the store's journal once the goal is running.
      const slow = client
        .query(
          'kb_assert_entity(req, [id=\'REQ-SLOW-GOAL\', title="Slow", status=open, created_at="2026-08-12T00:00:00Z", updated_at="2026-08-12T00:00:00Z", source="tests/slow.md"]), findall(x, (between(1, 30000000, _), fail), _)',
          controller.signal,
        )
        .then(() => ({ ok: true as const }))
        .catch((error: unknown) => ({
          ok: false as const,
          err: error instanceof Error ? error.message : String(error),
        }));
      let settled = false;
      void slow.then(() => {
        settled = true;
      });
      await waitFor(() => storeMentions(root, "REQ-SLOW-GOAL"));
      expect(settled).toBe(false);
      controller.abort();
      const aborted = await slow;
      expect(aborted.ok).toBe(false);
      expect(String((aborted as { err?: string }).err)).toMatch(/cancelled/i);
      expect(String((aborted as { err?: string }).err)).not.toMatch(
        /connection closed/i,
      );
      const after = await client.query("true");
      expect(after.success).toBe(true);
      expect(client.getPid()).toBe(originalPid);
      expect(statSync(socketPath).ino).toBe(originalSocket.ino);
      const sibling = new EngineClient({
        workspaceRoot: root,
        branch: "main",
        timeout: 30_000,
      });
      try {
        await sibling.start();
        expect(sibling.getPid()).toBe(originalPid);
        const ok = await sibling.query("true");
        expect(ok.success).toBe(true);
      } finally {
        await sibling.terminate().catch(() => undefined);
      }
    } finally {
      await client.stop().catch(() => undefined);
    }
  }, 20_000);

  test("replays durable writes after an engine crash", async () => {
    const root = tempRoot();
    const first = new EngineClient({ workspaceRoot: root, branch: "main" });
    const second = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 30_000,
    });
    try {
      await first.start();
      const write = await first.query(
        'kb_assert_entity(req, [id=\'REQ-CRASH\', title="Crash recovery", status=open, created_at="2026-08-12T00:00:00Z", updated_at="2026-08-12T00:00:00Z", source="engine-crash-test"])',
      );
      expect(write.success).toBe(true);
      const pid = first.getPid();
      process.kill(pid, "SIGKILL");
      await first.terminate();
      await waitFor(() => processHasExited(pid));
      await second.start();
      expect(second.getPid()).not.toBe(pid);
      const replayed = await second.query("kb_entity('REQ-CRASH', req, _)");
      expect(replayed.success).toBe(true);
    } finally {
      await second.stop().catch(() => undefined);
    }
  });

  test("workspace watchdog stops a detached daemon after its workspace disappears", async () => {
    const root = tempRoot();
    const previousWatchdog = process.env.KIBI_ENGINE_WORKSPACE_WATCHDOG_MS;
    process.env.KIBI_ENGINE_WORKSPACE_WATCHDOG_MS = "100";
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 15_000,
    });
    const socket = engineSocketPath(root, "main");
    try {
      await client.start();
      const pid = client.getPid();
      expect(pid).toBeGreaterThan(0);
      expect(existsSync(socket)).toBe(true);
      rmSync(root, { recursive: true, force: true });
      await waitFor(() => !existsSync(socket), 5_000);
      await waitFor(() => processHasExited(pid), 5_000);
    } finally {
      if (previousWatchdog === undefined)
        Reflect.deleteProperty(
          process.env,
          "KIBI_ENGINE_WORKSPACE_WATCHDOG_MS",
        );
      else process.env.KIBI_ENGINE_WORKSPACE_WATCHDOG_MS = previousWatchdog;
      await client.terminate();
    }
  });

  test("flushes journals and exits when the hosting process is terminated", async () => {
    const root = tempRoot();
    const first = new EngineClient({ workspaceRoot: root, branch: "main" });
    const second = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 30_000,
    });
    try {
      await first.start();
      const write = await first.query(
        'kb_assert_entity(req, [id=\'REQ-SIGNAL\', title="Signal durability", status=open, created_at="2026-08-12T00:00:00Z", updated_at="2026-08-12T00:00:00Z", source="engine-signal-test"])',
      );
      expect(write.success).toBe(true);
      const pid = first.getPid();
      const socket = engineSocketPath(root, "main");

      process.kill(pid, "SIGTERM");
      await first.terminate();
      await waitFor(() => !existsSync(socket), 5_000);

      await second.start();
      expect(second.getPid()).not.toBe(pid);
      const replayed = await second.query("kb_entity('REQ-SIGNAL', req, _)");
      expect(replayed.success).toBe(true);
    } finally {
      await first.terminate().catch(() => undefined);
      await second.stop(false).catch(() => undefined);
      await second.terminate().catch(() => undefined);
    }
  });

  test("reports an actionable error when Node is unavailable", async () => {
    const root = tempRoot();
    const previous = process.env.KIBI_NODE_PATH;
    process.env.KIBI_NODE_PATH = path.join(root, "missing-node");
    const client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 2_000,
    });
    try {
      await expect(client.start()).rejects.toThrow("requires Node.js >=18");
    } finally {
      if (previous === undefined)
        Reflect.deleteProperty(process.env, "KIBI_NODE_PATH");
      else process.env.KIBI_NODE_PATH = previous;
      await client.terminate();
    }
  });

  test("shuts down after the configured idle interval", async () => {
    const root = tempRoot();
    const previous = process.env.KIBI_ENGINE_IDLE_TIMEOUT_MS;
    process.env.KIBI_ENGINE_IDLE_TIMEOUT_MS = "150";
    const client = new EngineClient({ workspaceRoot: root, branch: "main" });
    try {
      await client.start();
      const socket = engineSocketPath(root, "main");
      expect(existsSync(socket)).toBe(true);
      await client.terminate();
      await waitFor(() => !existsSync(socket), 5_000);
    } finally {
      if (previous === undefined)
        Reflect.deleteProperty(process.env, "KIBI_ENGINE_IDLE_TIMEOUT_MS");
      else process.env.KIBI_ENGINE_IDLE_TIMEOUT_MS = previous;
    }
  });

  test("migrates a populated legacy store once and preserves audit export", async () => {
    const root = tempRoot();
    const branchPath = await createLegacyStore(root);
    await ensureJournaledBranchStoreAsync(branchPath);
    await ensureJournaledBranchStoreAsync(branchPath);

    expect(
      readFileSync(path.join(branchPath, "storage.json"), "utf8"),
    ).toContain("kibi.rdf-journal.v1");
    expect(readFileSync(path.join(branchPath, "kb.rdf"), "utf8")).toContain(
      "KIBI_STORAGE_FORMAT",
    );
    expect(existsSync(path.join(branchPath, "legacy", "kb.rdf"))).toBe(true);
    expect(existsSync(path.join(branchPath, "legacy", "audit.log"))).toBe(true);

    const client = new EngineClient({ workspaceRoot: root, branch: "main" });
    const exported = path.join(root, "exported");
    try {
      await client.start();
      const entity = await client.query("kb_entity('REQ-LEGACY', req, _)");
      expect(entity.success).toBe(true);
      const result = await client.exportStorage(exported);
      expect(result.success).toBe(true);
      expect(readFileSync(path.join(exported, "audit.log"), "utf8")).toContain(
        "REQ-LEGACY",
      );
    } finally {
      await client.stop().catch(() => undefined);
    }
  });

  test("replaces a daemon still attached to a moved branch store", async () => {
    const root = tempRoot();
    const livePath = branchStorePath(root, "main");
    const first = new EngineClient({ workspaceRoot: root, branch: "main" });
    try {
      await first.start();
      const originalPid = first.getPid();
      const originalIno = statSync(livePath).ino;
      const originalStatus = await first.queryStatusJson();
      expect(
        parseEngineAttachmentIdentity(originalStatus.bindings.JsonString)?.ino,
      ).toBe(originalIno);
      await first.terminate();

      const quarantine = `${livePath}.stale-${Date.now()}`;
      renameSync(livePath, quarantine);
      ensureBranchStoreManifest(root, "main");
      await ensureJournaledBranchStoreAsync(livePath);
      expect(statSync(livePath).ino).not.toBe(originalIno);

      const second = new EngineClient({ workspaceRoot: root, branch: "main" });
      try {
        await second.start();
        expect(second.getPid()).not.toBe(originalPid);
        const status = await second.queryStatusJson();
        const attached = parseEngineAttachmentIdentity(
          status.bindings.JsonString,
        );
        const live = readEngineAttachmentIdentity(livePath);
        expect(engineAttachmentsMatch(live, attached)).toBe(true);
        expect((await second.save()).success).toBe(true);
      } finally {
        await second.stop().catch(() => undefined);
      }
    } finally {
      await first.stop().catch(() => undefined);
    }
  }, 30_000);

  test("leaves corrupt legacy input usable after migration failure", async () => {
    const root = tempRoot();
    const branchPath = branchStorePath(root, "main");
    mkdirSync(branchPath, { recursive: true });
    writeFileSync(path.join(branchPath, "kb.rdf"), "not valid RDF @@@\n");
    writeFileSync(path.join(branchPath, "audit.log"), "");

    await expect(ensureJournaledBranchStoreAsync(branchPath)).rejects.toThrow();
    expect(readFileSync(path.join(branchPath, "kb.rdf"), "utf8")).toBe(
      "not valid RDF @@@\n",
    );
    expect(existsSync(path.join(branchPath, "storage.json"))).toBe(false);
  });

  test("recovers an interrupted publication before retrying migration", async () => {
    const root = tempRoot();
    const branchPath = await createLegacyStore(root);
    writeFileSync(
      path.join(branchPath, "storage.json"),
      '{"format":"kibi.rdf-journal.v1","schemaVersion":1}\n',
    );
    mkdirSync(path.join(branchPath, "rdf"), { recursive: true });

    await ensureJournaledBranchStoreAsync(branchPath);
    expect(existsSync(path.join(branchPath, "CURRENT"))).toBe(true);
    expect(existsSync(path.join(branchPath, "legacy", "kb.rdf"))).toBe(true);
  });
});
