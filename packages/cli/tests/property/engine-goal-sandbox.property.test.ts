import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import * as fc from "fast-check";

import { EngineClient, engineSocketPath } from "../../src/engine.js";
import { toPrologString } from "../../src/prolog/codec.js";
import { loadEntities } from "../../src/public/operations/discovery-entities.js";
import { execFileSync } from "../helpers/isolated-env.js";

const CLI_BIN = path.resolve(import.meta.dir, "..", "..", "dist", "cli.js");

function encodeFrame(payload: unknown): Buffer {
  const body = Buffer.from(JSON.stringify(payload), "utf8");
  const header = Buffer.allocUnsafe(4);
  header.writeUInt32BE(body.byteLength, 0);
  return Buffer.concat([header, body]);
}

function readResponses(
  socket: net.Socket,
  expectedCount: number,
): Promise<Array<Record<string, unknown>>> {
  return new Promise((resolve, reject) => {
    const received: Array<Record<string, unknown>> = [];
    let buffer: Buffer = Buffer.alloc(0);
    const onData = (chunk: Buffer): void => {
      buffer = Buffer.concat([buffer, chunk]);
      let cursor = 0;
      while (buffer.byteLength - cursor >= 4) {
        const length = buffer.readUInt32BE(cursor);
        if (buffer.byteLength - cursor - 4 < length) break;
        const raw = buffer
          .subarray(cursor + 4, cursor + 4 + length)
          .toString("utf8");
        received.push(JSON.parse(raw) as Record<string, unknown>);
        cursor += 4 + length;
      }
      buffer = buffer.subarray(cursor);
      if (received.length >= expectedCount) {
        cleanup();
        resolve(received);
      }
    };
    const onError = (err: Error): void => {
      cleanup();
      reject(err);
    };
    const cleanup = (): void => {
      socket.off("data", onData);
      socket.off("error", onError);
    };
    socket.on("data", onData);
    socket.on("error", onError);
  });
}

describe("engine goal sandbox grammar fuzzing and socket frame boundary fuzzing", () => {
  let root = "";
  let client: EngineClient;
  let daemonPid = 0;

  beforeAll(async () => {
    root = mkdtempSync(path.join(os.tmpdir(), "kibi-prop-sandbox-"));
    client = new EngineClient({
      workspaceRoot: root,
      branch: "main",
      timeout: 30_000,
    });
    await client.start();
    daemonPid = client.getPid();
  });

  afterAll(async () => {
    await client?.stop().catch(() => undefined);
    if (root) rmSync(root, { recursive: true, force: true });
  });

  test("rejects 100% of adversarial executable escape goals while keeping the daemon healthy", async () => {
    const forbiddenCallArb = fc.oneof(
      fc.constantFrom(
        "halt",
        "abort",
        "break",
        "shell('id')",
        "system('uname -a')",
        "process_create(path(sh), [], [])",
        "win_exec('cmd.exe', normal)",
        "unix(system('id'))",
        "consult('/tmp/evil.pl')",
        "load_files(['/tmp/evil.pl'])",
        "open('/etc/passwd', read, S)",
        "close(user_input)",
        "delete_file('/tmp/x')",
        "rename_file('/tmp/a', '/tmp/b')",
        "make_directory('/tmp/d')",
        "thread_create(true, _, [])",
        "rdf_attach_db('/tmp/db', [])",
        "rdf_load('/tmp/x.rdf')",
        "rdf_save('/tmp/x.rdf')",
        "assertz(evil(1))",
        "asserta(evil(1))",
        "retractall(kb_entity(_,_,_))",
        "set_prolog_flag(debug, true)",
        "apply(shell, ['id'])",
      ),
      // Univ (=..) dynamic goal construction
      fc
        .constantFrom("shell", "open", "halt", "delete_file")
        .map((fn) => `Goal =.. [${fn}, x], kb_entity(_, _, _)`),
      // Single-quoted callable functor evasion
      fc.constantFrom(
        "'shell'('id')",
        "'system'('id')",
        "'open'('/etc/passwd', read, S)",
        "'halt'(0)",
        "user:'shell'('id')",
      ),
      // Unqualified or disallowed-module call/1
      fc.constantFrom("call(G)", "call(user:true)", "call(system:shell('id'))"),
    );

    const wrapperArb = fc.constantFrom<(payload: string) => string>(
      (p) => p,
      (p) => `(true, ${p})`,
      (p) => `(kb_entity(_, _, _) ; ${p})`,
      (p) => `once((${p}))`,
      (p) => `findall(X, (${p}), Xs)`,
      (p) => `/* harmless comment */ ${p}`,
      (p) => `% line comment\n${p}`,
      (p) => `  \t\n ${p} \n`,
    );

    await fc.assert(
      fc.asyncProperty(
        forbiddenCallArb,
        wrapperArb,
        async (escapeGoal, wrap) => {
          const adversarial = wrap(escapeGoal);
          await expect(client.query(adversarial)).rejects.toThrow(
            /typed Kibi predicates/,
          );
        },
      ),
      { numRuns: 60 },
    );

    // Daemon PID and query responsiveness remain completely intact.
    const alive = await client.query("true");
    expect(alive.success).toBe(true);
    expect(client.getPid()).toBe(daemonPid);
    const cliProbe = execFileSync(
      process.execPath,
      [CLI_BIN, "status", "--schema"],
      { cwd: root, encoding: "utf8" },
    );
    expect(cliProbe).toContain("properties");
  }, 30_000);

  test("accepts valid Kibi goals whose string and atom literals embed forbidden keywords, comments, and operators", async () => {
    const dangerousProseArb = fc
      .tuple(
        fc.constantFrom(
          "shell('rm -rf /')",
          "halt, abort, break",
          "Goal =.. [open, '/etc/passwd', read, S]",
          "set_prolog_flag(answer_write_options, [])",
          "call(user:system('id')) /* block */ % line",
          "'quoted_callable'(1)",
        ),
        fc.stringMatching(/^[A-Za-z0-9 _:-]{0,20}$/),
      )
      .map(([token, suffix]) => `${token} :: ${suffix}`);

    let idx = 0;
    await fc.assert(
      fc.asyncProperty(dangerousProseArb, async (prose) => {
        idx += 1;
        const id = `REQ-SANDBOX-PROSE-${idx}`;
        const goal = `kb_assert_entity(req, [id='${id}', title=${toPrologString(prose)}, status=open, created_at="2026-12-20T00:00:00Z", updated_at="2026-12-20T00:00:00Z", source="tests/sandbox.md"])`;
        const res = await client.query(goal);
        expect(res.success).toBe(true);

        const rows = await loadEntities(client, { id, type: "req" });
        expect(rows).toHaveLength(1);
        expect(rows[0]?.title).toBe(prose);
      }),
      { numRuns: 25 },
    );
  }, 30_000);

  test("reassembles arbitrarily split and coalesced length-prefixed socket frames and survives >64 MiB frame rejection", async () => {
    const socketPath = engineSocketPath(root, "main");

    // Property A: Arbitrary chunk splits across pipelined request batches.
    await fc.assert(
      fc.asyncProperty(
        fc.integer({ min: 2, max: 6 }),
        fc.array(fc.integer({ min: 1, max: 19 }), {
          minLength: 1,
          maxLength: 20,
        }),
        async (requestCount, splitSizes) => {
          const requests = Array.from({ length: requestCount }, (_, i) => ({
            id: 1000 + i,
            protocolVersion: 1,
            workspaceRoot: root,
            branch: "main",
            method: "handshake",
          }));
          const wire = Buffer.concat(requests.map(encodeFrame));

          const socket = net.createConnection(socketPath);
          await new Promise<void>((resolve, reject) => {
            socket.once("connect", () => resolve());
            socket.once("error", reject);
          });

          try {
            const responsesPromise = readResponses(socket, requestCount);
            let offset = 0;
            let step = 0;
            while (offset < wire.byteLength) {
              const chunkLen =
                splitSizes[step % splitSizes.length] ?? wire.byteLength;
              const slice = wire.subarray(
                offset,
                Math.min(wire.byteLength, offset + chunkLen),
              );
              socket.write(slice);
              offset += slice.byteLength;
              step += 1;
            }

            const responses = await responsesPromise;
            expect(responses.map((r) => r.id)).toEqual(
              requests.map((r) => r.id),
            );
            for (const response of responses) {
              expect(response.ok).toBe(true);
            }
          } finally {
            socket.destroy();
          }
        },
      ),
      { numRuns: 15 },
    );

    // Property B: Oversized (> 64 MiB) length header closes the offending socket without killing the daemon.
    const badSocket = net.createConnection(socketPath);
    await new Promise<void>((resolve, reject) => {
      badSocket.once("connect", () => resolve());
      badSocket.once("error", reject);
    });
    const closedPromise = new Promise<void>((resolve) => {
      badSocket.once("close", () => resolve());
      badSocket.once("error", () => resolve());
    });
    const oversizedHeader = Buffer.allocUnsafe(4);
    oversizedHeader.writeUInt32BE(65 * 1024 * 1024, 0);
    badSocket.write(oversizedHeader);
    await closedPromise;

    const stillHealthy = await client.query("true");
    expect(stillHealthy.success).toBe(true);
    expect(client.getPid()).toBe(daemonPid);
  }, 30_000);
});
