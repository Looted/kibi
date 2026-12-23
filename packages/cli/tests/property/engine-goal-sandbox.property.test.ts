import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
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

  test("refuses shell, file, clause-database and variable goals however meta-predicates wrap them", async () => {
    const marker = path.join(root, "escaped");
    const file = `'${marker}'`;
    const touch = `'touch ${marker}'`;
    // Every entry is a goal the socket must not run, on its own or wrapped.
    const forbidden = [
      "halt",
      "abort",
      "break",
      `shell(${touch})`,
      "system('uname -a')",
      "process_create(path(sh), [], [])",
      "win_exec('cmd.exe', normal)",
      "unix(system('id'))",
      "consult('/tmp/evil.pl')",
      "load_files(['/tmp/evil.pl'])",
      `open(${file}, write, S)`,
      "close(user_input)",
      `delete_file(${file})`,
      "rename_file('/tmp/a', '/tmp/b')",
      "make_directory('/tmp/d')",
      "thread_create(true, _, [])",
      "rdf_attach_db('/tmp/db', [])",
      "rdf_load('/tmp/x.rdf')",
      "rdf_save('/tmp/x.rdf')",
      "set_prolog_flag(debug, true)",
      "apply(shell, ['id'])",
      `'shell'(${touch})`,
      `user:'shell'(${touch})`,
      "Goal =.. [halt], Goal",
      // Clause database
      "assert(kibi_probe(1))",
      "asserta(kibi_probe(1))",
      "assertz(kibi_probe(1))",
      "retract(kibi_probe(1))",
      "retractall(kb_entity(_, _, _))",
      // Redirected streams and temporary files
      `see(${file})`,
      "seen",
      `tell(${file})`,
      "told",
      `append(${file})`,
      "tmp_file(probe, F)",
      "tmp_file_stream(text, F, S)",
      "tmp_file_stream(F, S, [])",
      // Closures handed to meta-predicates
      `maplist(shell, [${touch}])`,
      `foldl(shell, [${touch}], 0, R)`,
      `maplist([C]>>shell(C), [${touch}])`,
      `forall(member(C, [${touch}]), shell(C))`,
      "maplist(assert, [kibi_probe(1)])",
      "maplist(retract, [kibi_probe(1)])",
      "foldl([X, A0, A]>>(assertz(kibi_probe(X)), A = A0), [1], 0, R)",
      "forall(member(X, [1]), assertz(kibi_probe(X)))",
      `maplist(see, [${file}])`,
      `maplist(tell, [${file}])`,
      "maplist(tmp_file(probe), [F])",
      "foldl(tmp_file_stream(text), [F], S, T)",
      // Variable goals
      "G",
      "call(G)",
      "call(user:G)",
      "M:shell(x)",
      "maplist(G, [x])",
      "foldl(G, [x], 0, R)",
      "forall(member(G, [true]), G)",
      "findall(x, G, L)",
      "maplist([G]>>G, [true])",
      `term_to_atom(G, "shell(x)"), G`,
    ];

    const wrappers: ReadonlyArray<(payload: string) => string> = [
      (p) => `true, ${p}`,
      (p) => `(kb_entity(_, _, _) ; ${p})`,
      (p) => `once((${p}))`,
      (p) => `ignore((${p}))`,
      (p) => `\\+ (${p})`,
      (p) => `(true -> (${p}) ; true)`,
      (p) => `findall(x, (${p}), Xs)`,
      (p) => `forall(true, (${p}))`,
      (p) => `catch((${p}), _, true)`,
      (p) => `catch(fail, _, (${p}))`,
      (p) => `setup_call_cleanup(true, true, (${p}))`,
      (p) => `with_output_to(string(Out), (${p}))`,
      (p) => `rdf_transaction((${p}))`,
      (p) => `kb:with_kb_mutex((${p}))`,
      (p) => `call((${p}))`,
      (p) => `maplist([_]>>(${p}), [x])`,
      (p) => `foldl([_, A, A]>>(${p}), [x], 0, _)`,
      (p) => `/* harmless comment */ ${p}`,
      (p) => `% line comment\n${p}`,
      (p) => `  \t\n ${p} \n`,
    ];

    const refused = async (goal: string): Promise<void> => {
      await expect(client.query(goal)).rejects.toThrow(/typed Kibi predicates/);
    };

    // Control: each wrapper around a harmless goal is accepted, so a refusal
    // below is caused by the payload and not by the wrapper.
    // A refused goal rejects the query, so resolving is acceptance.
    for (const wrap of wrappers) await client.query(wrap("true"));
    for (const goal of forbidden) await refused(goal);

    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...forbidden),
        fc.array(fc.constantFrom(...wrappers), { minLength: 1, maxLength: 3 }),
        async (goal, chain) => {
          await refused(chain.reduce((inner, wrap) => wrap(inner), goal));
        },
      ),
      { numRuns: 250 },
    );

    expect(existsSync(marker)).toBe(false);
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
  }, 120_000);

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
