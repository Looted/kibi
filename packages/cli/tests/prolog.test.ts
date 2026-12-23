/// <reference types="bun-types" />
import {
  afterAll,
  afterEach,
  beforeAll,
  describe,
  expect,
  test,
} from "bun:test";
import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrologProcess, PrologProcessTerminatedError } from "../src/prolog";

const importMetaDir = path.dirname(fileURLToPath(import.meta.url));

describe("PrologProcess", () => {
  let prolog: PrologProcess | null = null;
  let sharedProlog: PrologProcess;

  beforeAll(async () => {
    sharedProlog = new PrologProcess({ oneShot: false });
    await sharedProlog.start();
  });

  afterAll(async () => {
    await sharedProlog.terminate();
  });

  afterEach(async () => {
    if (prolog) {
      await prolog.terminate();
      prolog = null;
    }
  });

  test("spawns swipl successfully", async () => {
    expect(sharedProlog.isRunning()).toBe(true);
  });

  test("loads kb module from packages/core/src/kb.pl", async () => {
    const result = await sharedProlog.query("current_module(kb)");
    expect(result.success).toBe(true);
  });

  test("handles simple arithmetic query", async () => {
    const result = await sharedProlog.query("X = 42");
    expect(result.success).toBe(true);
    expect(result.bindings).toHaveProperty("X");
    expect(result.bindings.X).toBe("42");
  });

  test("preserves multiline quoted bindings in long-lived sessions", async () => {
    prolog = new PrologProcess({ oneShot: false });
    await prolog.start();

    const result = await prolog.query(
      'JsonString = "{\\n  \\"count\\": 1\\n}"',
    );

    expect(result.success).toBe(true);
    // The binding is the quoted Prolog string: a JSON document in it parses
    // back after one unquoting, line breaks intact.
    expect(JSON.parse(result.bindings.JsonString as string)).toBe(
      '{\n  "count": 1\n}',
    );
  });

  test("translates existence_error to friendly message", async () => {
    const result = await sharedProlog.query("nonexistent_predicate(foo)");
    expect(result.success).toBe(false);
    expect(result.error).toContain("not found");
    expect(result.error).not.toContain("ERROR:");
    expect(result.error).not.toContain("existence_error");
  });

  test("translates syntax_error to friendly message", async () => {
    const result = await sharedProlog.query("this is invalid syntax !");
    expect(result.success).toBe(false);
    expect(result.error).toContain("syntax");
    expect(result.error).not.toContain("ERROR:");
  });

  test("handles timeout for infinite loop", async () => {
    prolog = new PrologProcess({ timeout: 500, oneShot: true });
    await prolog.start();
    await expect(prolog.query("repeat, fail")).rejects.toThrow("timeout");
  }, 5000);

  test("reports the last commit stage when a one-shot query times out", async () => {
    prolog = new PrologProcess({ timeout: 500, oneShot: true });
    await prolog.start();
    await expect(
      prolog.query(
        "format(user_error, '__KIBI_STAGE__:audit_sync~n', []), repeat, fail",
      ),
    ).rejects.toThrow(/Query timeout after .*stage=audit_sync/);
  }, 5000);

  test("gracefully terminates process", async () => {
    const terminatingProlog = new PrologProcess({ oneShot: false });
    await terminatingProlog.start();
    const pid = terminatingProlog.getPid();
    expect(pid).toBeGreaterThan(0);

    await terminatingProlog.terminate();
    expect(terminatingProlog.isRunning()).toBe(false);

    try {
      process.kill(pid, 0);
      throw new Error("Process should be terminated");
    } catch (err: unknown) {
      expect((err as NodeJS.ErrnoException).code).toBe("ESRCH");
    }
  });

  test("rejects reads after interactive termination and restarts with fresh state", async () => {
    prolog = new PrologProcess({ oneShot: false });
    await prolog.start();
    const goal = "current_prolog_flag(double_quotes, Value)";
    const initial = await prolog.query(goal);
    expect(initial.success).toBe(true);
    const changedValue =
      initial.bindings.Value === "codes" ? "string" : "codes";
    expect(
      (await prolog.query(`(set_prolog_flag(double_quotes, ${changedValue}))`))
        .success,
    ).toBe(true);
    const changed = await prolog.query(goal);
    expect(changed.bindings.Value).toBe(changedValue);
    expect(await prolog.query(goal)).toBe(changed);

    await prolog.terminate();
    await expect(prolog.query(goal)).rejects.toBeInstanceOf(
      PrologProcessTerminatedError,
    );
    await expect(prolog.query("X = 42")).rejects.toBeInstanceOf(
      PrologProcessTerminatedError,
    );

    await prolog.start();
    const restarted = await prolog.query(goal);
    expect(restarted.success).toBe(true);
    expect(restarted.bindings.Value).toBe(initial.bindings.Value);
    expect(restarted).not.toBe(changed);
    expect((await prolog.query("X = 42")).bindings.X).toBe("42");
  });

  test("rejects subsequent queries after output overflow and permits a fresh start", async () => {
    prolog = new PrologProcess({ oneShot: false });
    await prolog.start();
    expect((await prolog.query("X = 7")).bindings.X).toBe("7");
    const overflow = await prolog.query(
      "findall(Chunk, (between(1, 16, _), format(string(Chunk), '~*c', [589824, 120])), Chunks), atomics_to_string(Chunks, S), atom_string(X, S)",
    );
    expect(overflow.success).toBe(false);
    expect(overflow.error).toContain("ENOBUFS");
    expect(prolog.isRunning()).toBe(false);
    await expect(prolog.query("Y = 8")).rejects.toBeInstanceOf(
      PrologProcessTerminatedError,
    );
    await expect(prolog.query("X = 7")).rejects.toBeInstanceOf(
      PrologProcessTerminatedError,
    );

    await prolog.start();
    expect((await prolog.query("Y = 8")).bindings.Y).toBe("8");
  });

  test("rejects cached reads after the interactive child exits externally", async () => {
    prolog = new PrologProcess({ oneShot: false });
    await prolog.start();
    expect((await prolog.query("X = 9")).bindings.X).toBe("9");
    process.kill(prolog.getPid(), "SIGTERM");
    const deadline = Date.now() + 2000;
    while (prolog.isRunning() && Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
    expect(prolog.isRunning()).toBe(false);
    await expect(prolog.query("X = 9")).rejects.toBeInstanceOf(
      PrologProcessTerminatedError,
    );
    await expect(prolog.query("Y = 10")).rejects.toBeInstanceOf(
      PrologProcessTerminatedError,
    );
  });

  for (const oneShot of [true, false]) {
    test(`preserves ${oneShot ? "explicit" : "never-started"} one-shot queries`, async () => {
      prolog = new PrologProcess({ oneShot });
      if (oneShot) await prolog.start();
      expect((await prolog.query("X = 11")).bindings.X).toBe("11");
      expect(prolog.isRunning()).toBe(oneShot);
      await prolog.terminate();
      expect((await prolog.query("Y = 12")).bindings.Y).toBe("12");
      expect(prolog.isRunning()).toBe(false);
    });
  }

  test("handles multiple queries in sequence", async () => {
    const result1 = await sharedProlog.query("X = 1");
    expect(result1.success).toBe(true);

    const result2 = await sharedProlog.query("Y = 2");
    expect(result2.success).toBe(true);

    const result3 = await sharedProlog.query("Z = 3");
    expect(result3.success).toBe(true);
  });

  test("answers a finished query as soon as its frame arrives, not on the next poll", async () => {
    // Compound goals bypass the result cache, so each one is a real round
    // trip. Waiting out a 50 ms poll per answer would take at least 1 s.
    const queries = 20;
    const startedAt = performance.now();
    for (let index = 0; index < queries; index += 1) {
      const result = await sharedProlog.query(`(X = ${index})`);
      expect(result.bindings.X).toBe(String(index));
    }
    expect(performance.now() - startedAt).toBeLessThan(queries * 50);
  });

  test("resumes the caller promptly while Bun waits on the query from a nested promise wait", async () => {
    // expect().resolves drives the event loop from inside the matcher. In
    // that loop Bun leaves microtasks queued by setImmediate callbacks
    // undrained until a timer fires, so an answer delivered from an
    // immediate resumed its caller up to a second late.
    const queries = 10;
    const run = async (): Promise<number> => {
      const startedAt = performance.now();
      for (let index = 0; index < queries; index += 1) {
        const result = await sharedProlog.query(`(X = nested_${index})`);
        expect(result.bindings.X).toBe(`nested_${index}`);
      }
      return performance.now() - startedAt;
    };
    let elapsed = Number.POSITIVE_INFINITY;
    await expect(
      run().then((ms) => {
        elapsed = ms;
        return ms;
      }),
    ).resolves.toBeGreaterThanOrEqual(0);
    expect(elapsed).toBeLessThan(queries * 50);
  });

  test("still classifies an error reported before its answer frame", async () => {
    const result = await sharedProlog.query("(atom_length(X, _))");
    expect(result.success).toBe(false);
    expect(result.error).toBeDefined();
    // The session keeps answering after the error.
    expect((await sharedProlog.query("(Y = ok)")).bindings.Y).toBe("ok");
  });

  test("caches successful query results and supports invalidation", async () => {
    const first = await sharedProlog.query("X = 99");
    const cached = await sharedProlog.query("X = 99");
    expect(cached).toBe(first);

    sharedProlog.invalidateCache();

    const afterInvalidation = await sharedProlog.query("X = 99");
    expect(afterInvalidation.success).toBe(true);
    expect(afterInvalidation.bindings.X).toBe("99");
    expect(afterInvalidation).not.toBe(first);
  });

  test("does not cache compound goals to preserve read-after-write consistency", async () => {
    const first = await sharedProlog.query("(X = 7)");
    const second = await sharedProlog.query("(X = 7)");
    expect(first.success).toBe(true);
    expect(second.success).toBe(true);
    expect(second.bindings.X).toBe("7");
    expect(second).not.toBe(first);
  });

  test("executes batch goals and returns bindings", async () => {
    const result = await sharedProlog.query(["X = 10", "Y is X + 5"]);
    expect(result.success).toBe(true);
    expect(result.bindings.X).toBe("10");
    expect(result.bindings.Y).toBe("15");
  });

  test("runs batched KB writes in one transaction", async () => {
    const tempKbDir = mkdtempSync(path.join(os.tmpdir(), "kibi-batch-kb-"));
    try {
      const attachResult = await sharedProlog.query(
        `kb_attach('${tempKbDir}')`,
      );
      expect(attachResult.success).toBe(true);

      const batchResult = await sharedProlog.query([
        'kb_assert_entity(req, [id=\'REQ-BATCH-001\', title="Batch Entity 1", status=active, created_at="2026-02-19T00:00:00Z", updated_at="2026-02-19T00:00:00Z", source="https://example.com/req-batch-1"])',
        'kb_assert_entity(req, [id=\'REQ-BATCH-002\', title="Batch Entity 2", status=active, created_at="2026-02-19T00:00:00Z", updated_at="2026-02-19T00:00:00Z", source="https://example.com/req-batch-2"])',
        "kb_save",
      ]);
      expect(batchResult.success).toBe(true);

      const entity1 = await sharedProlog.query(
        "kb_entity('REQ-BATCH-001', _, _)",
      );
      const entity2 = await sharedProlog.query(
        "kb_entity('REQ-BATCH-002', _, _)",
      );
      expect(entity1.success).toBe(true);
      expect(entity2.success).toBe(true);
    } finally {
      await sharedProlog.query("kb_detach");
      if (existsSync(tempKbDir)) {
        rmSync(tempKbDir, { recursive: true, force: true });
      }
    }
  });

  test("rolls back batched KB writes when one goal fails", async () => {
    const tempKbDir = mkdtempSync(path.join(os.tmpdir(), "kibi-batch-kb-"));
    try {
      const attachResult = await sharedProlog.query(
        `kb_attach('${tempKbDir}')`,
      );
      expect(attachResult.success).toBe(true);

      const failedBatch = await sharedProlog.query([
        'kb_assert_entity(req, [id=\'REQ-BATCH-ROLLBACK\', title="Should Roll Back", status=active, created_at="2026-02-19T00:00:00Z", updated_at="2026-02-19T00:00:00Z", source="https://example.com/req-batch-rollback"])',
        'kb_assert_entity(invalid_type, [id=\'REQ-BATCH-INVALID\', title="Invalid Type", status=active, created_at="2026-02-19T00:00:00Z", updated_at="2026-02-19T00:00:00Z", source="https://example.com/req-batch-invalid"])',
        "kb_save",
      ]);
      expect(failedBatch.success).toBe(false);

      const rolledBackEntity = await sharedProlog.query(
        "kb_entity('REQ-BATCH-ROLLBACK', _, _)",
      );
      expect(rolledBackEntity.success).toBe(false);
    } finally {
      await sharedProlog.query("kb_detach");
      if (existsSync(tempKbDir)) {
        rmSync(tempKbDir, { recursive: true, force: true });
      }
    }
  });

  test("one-shot attached read queries do not create kb.rdf", async () => {
    const tempKbDir = mkdtempSync(path.join(os.tmpdir(), "kibi-readonly-kb-"));
    prolog = new PrologProcess({ oneShot: true });
    await prolog.start();

    try {
      const attachResult = await prolog.query(`kb_attach('${tempKbDir}')`);
      expect(attachResult.success).toBe(true);

      const result = await prolog.query("X = 42");
      expect(result.success).toBe(true);
      expect(result.bindings.X).toBe("42");

      expect(existsSync(path.join(tempKbDir, "kb.rdf"))).toBe(false);
    } finally {
      await prolog.query("kb_detach");
      if (existsSync(tempKbDir)) {
        rmSync(tempKbDir, { recursive: true, force: true });
      }
    }
  });

  test("one-shot attached writes persist atomically", async () => {
    const tempKbDir = mkdtempSync(path.join(os.tmpdir(), "kibi-write-kb-"));
    prolog = new PrologProcess({ oneShot: true });
    await prolog.start();

    try {
      const attachResult = await prolog.query(`kb_attach('${tempKbDir}')`);
      expect(attachResult.success).toBe(true);

      const writeResult = await prolog.query(
        `kb_assert_entity(req, [id='REQ-ONE-SHOT-001', title="One Shot Entity", status=open, created_at="2026-02-20T00:00:00Z", updated_at="2026-02-20T00:00:00Z", source="one-shot-test"])`,
      );
      expect(writeResult.success).toBe(true);

      const saveResult = await prolog.query("kb_save");
      expect(saveResult.success).toBe(true);

      const rdfPath = path.join(tempKbDir, "kb.rdf");
      expect(existsSync(rdfPath)).toBe(true);
      const rdf = readFileSync(rdfPath, "utf8");
      expect(rdf).toContain("REQ-ONE-SHOT-001");
      expect(rdf.trimEnd().endsWith("</rdf:RDF>")).toBe(true);
      expect(rdf.includes("\u0000")).toBe(false);
    } finally {
      await prolog.query("kb_detach");
      if (existsSync(tempKbDir)) {
        rmSync(tempKbDir, { recursive: true, force: true });
      }
    }
  });

  test("one-shot commit persists RDF, relationships, audits, and snapshot", async () => {
    const tempKbDir = mkdtempSync(path.join(os.tmpdir(), "kibi-commit-kb-"));
    prolog = new PrologProcess({ timeout: 5000, oneShot: true });
    await prolog.start();

    try {
      const quote = String.fromCharCode(39);
      const attachResult = await prolog.query(
        `kb_attach(${quote}${tempKbDir}${quote})`,
      );
      expect(attachResult.success).toBe(true);
      const source = await prolog.query(
        'kb_assert_entity(req, [id=\'REQ-COMMIT-SOURCE\', title="Source", status=open, created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z", source="test"])',
      );
      const target = await prolog.query(
        'kb_assert_entity(test, [id=\'TEST-COMMIT-TARGET\', title="Target", status=passing, created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z", source="test"])',
      );
      expect(source.success).toBe(true);
      expect(target.success).toBe(true);

      const commit = await prolog.query(
        'kb_commit_upsert(req, [id=\'REQ-COMMIT-NEW\', title="Committed", status=open, created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z", source="test"], [rel(verified_by, \'REQ-COMMIT-NEW\', \'TEST-COMMIT-TARGET\', [])], false, ChangeKind)',
      );
      expect(commit).toMatchObject({
        success: true,
        bindings: { ChangeKind: "created" },
      });

      const rdfPath = path.join(tempKbDir, "kb.rdf");
      const auditPath = path.join(tempKbDir, "audit.log");
      expect(readFileSync(rdfPath, "utf8")).toContain("REQ-COMMIT-NEW");
      expect(readFileSync(rdfPath, "utf8")).toContain("TEST-COMMIT-TARGET");
      const audit = readFileSync(auditPath, "utf8");
      expect(audit).toContain("'REQ-COMMIT-NEW'");
      expect(audit).toContain("upsert_rel");
    } finally {
      await prolog.query("kb_detach");
      if (existsSync(tempKbDir)) {
        rmSync(tempKbDir, { recursive: true, force: true });
      }
    }
  });

  test("fails before RDF mutation when a stale writer holds audit.log", async () => {
    const tempKbDir = mkdtempSync(
      path.join(os.tmpdir(), "kibi-audit-lock-kb-"),
    );
    prolog = new PrologProcess({ timeout: 1000, oneShot: true });
    await prolog.start();
    let staleWriter: ReturnType<typeof spawn> | null = null;
    let staleWriterClosed: Promise<void> | null = null;

    try {
      const quote = String.fromCharCode(39);
      expect(
        (await prolog.query(`kb_attach(${quote}${tempKbDir}${quote})`)).success,
      ).toBe(true);
      await prolog.query(
        'kb_assert_entity(req, [id=\'REQ-AUDIT-LOCK-TARGET\', title="Target", status=open, created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z", source="test"])',
      );

      staleWriter = spawn(
        "swipl",
        [
          "-q",
          "-g",
          `open(${quote}${path.join(tempKbDir, "audit.log")}${quote}, append, Stream, [lock(write)]), writeln('LOCK_READY'), flush_output, read_line_to_string(user_input, _), close(Stream)`,
          "-t",
          "halt",
        ],
        { stdio: ["pipe", "pipe", "pipe"] },
      );
      const writer = staleWriter;
      staleWriterClosed = new Promise((resolve) =>
        writer.once("close", () => resolve()),
      );
      // Observe the acquired lock instead of guessing startup time. The holder
      // waits on stdin without consuming CPU until the test terminates it.
      await new Promise<void>((resolve, reject) => {
        let output = "";
        let errors = "";
        const finish = (error?: Error) => {
          clearTimeout(timer);
          writer.stdout?.off("data", onData);
          writer.stderr?.off("data", onStderr);
          writer.off("error", onError);
          writer.off("exit", onExit);
          if (error) reject(error);
          else resolve();
        };
        const onData = (chunk: Buffer) => {
          output += chunk.toString();
          if (/LOCK_READY\r?\n/.test(output)) finish();
        };
        const onStderr = (chunk: Buffer) => {
          errors += chunk.toString();
        };
        const onError = (error: Error) => finish(error);
        const onExit = (code: number | null) =>
          finish(new Error(`Audit lock holder exited ${code}: ${errors}`));
        const timer = setTimeout(
          () => finish(new Error(`Audit lock holder was not ready: ${errors}`)),
          1000,
        );
        writer.stdout?.on("data", onData);
        writer.stderr?.on("data", onStderr);
        writer.once("error", onError);
        writer.once("exit", onExit);
      });

      const result = await prolog.query(
        'kb_commit_upsert(req, [id=\'REQ-AUDIT-LOCK-NEW\', title="Blocked", status=open, created_at="2026-01-01T00:00:00Z", updated_at="2026-01-01T00:00:00Z", source="test"], [], false, ChangeKind)',
      );
      expect(result.success).toBe(false);
      expect(result.error).toContain("Audit journal is locked");
      expect(
        readFileSync(path.join(tempKbDir, "kb.rdf"), "utf8"),
      ).not.toContain("REQ-AUDIT-LOCK-NEW");
    } finally {
      staleWriter?.kill("SIGKILL");
      await staleWriterClosed;
      await prolog.query("kb_detach");
      if (existsSync(tempKbDir)) {
        rmSync(tempKbDir, { recursive: true, force: true });
      }
    }
  }, 10000);
});

describe("CLI", () => {
  test("shows version matching package.json", () => {
    const output = execFileSync(
      process.execPath,
      ["packages/cli/bin/kibi", "--version"],
      {
        encoding: "utf-8",
        cwd: path.join(importMetaDir, "../../.."),
      },
    );
    expect(output.trim()).toMatch(
      /^Kibi \d{4}\.\d{1,2}\.\d+ \(@getkibi\/cli \d+\.\d+\.\d+\)$/,
    );
    // Read expected version from package.json
    const pkgJson = JSON.parse(
      require("node:fs").readFileSync(
        path.join(importMetaDir, "../package.json"),
        "utf-8",
      ),
    );
    const release = JSON.parse(
      require("node:fs").readFileSync(
        path.join(importMetaDir, "../../core/release.json"),
        "utf-8",
      ),
    );
    expect(output.trim()).toBe(
      `Kibi ${release.release} (@getkibi/cli ${pkgJson.version})`,
    );
  });

  test("shows help with all required commands", () => {
    const output = execFileSync(
      process.execPath,
      ["packages/cli/bin/kibi", "--help"],
      {
        encoding: "utf-8",
        cwd: path.join(importMetaDir, "../../.."),
      },
    );
    expect(output).toContain("init");
    expect(output).toContain("sync");
    expect(output).toContain("query");
    expect(output).toContain("check");
    expect(output).toContain("gc");
    expect(output).toContain("doctor");
  });

  test("shows helpful error if swipl not found", () => {
    const prolog = new PrologProcess({ swiplPath: "/nonexistent/swipl" });
    expect(async () => {
      await prolog.start();
    }).toThrow();
  });
});

describe("PrologProcess framing of awkward text", () => {
  test("round-trips carriage returns, line ends, non-ASCII text and large answers", async () => {
    const prolog = new PrologProcess({
      oneShot: false,
      timeout: 60_000,
    });
    try {
      await prolog.start();
      // CRLF between the tokens of the goal and inside a quoted string.
      const crlf = await prolog.query('X = "a\r\nb é😀",\r\nY = 2\r\n');
      expect(crlf.success).toBe(true);
      expect(crlf.bindings.Y).toBe("2");
      expect(JSON.parse(String(crlf.bindings.X))).toBe("a\r\nb é😀");
      // A quoted atom holding CR LF is written back with escapes, and the
      // goal after it still arrives whole.
      const raw = await prolog.query("X = 'p\r\nq'");
      expect(raw.bindings.X).toBe(String.raw`'p\r\nq'`);
      expect((await prolog.query("X = after")).bindings.X).toBe("after");
      // A multi-byte answer of about 2 MB is framed by bytes, not characters.
      const large = await prolog.query(
        "length(L, 1000000), maplist(=('é'), L), atomic_list_concat(L, A)",
      );
      expect(large.success).toBe(true);
      expect(String(large.bindings.A)).toHaveLength(1_000_000);
    } finally {
      await prolog.terminate().catch(() => undefined);
    }
  }, 120_000);
});

describe("PrologProcess answers where the toplevel's text was awkward", () => {
  // The toplevel printed `A = B, B = 1` as one text and unbound variables as
  // '$VAR'('Y'). No caller reads either: they all name the variables a goal
  // fills with strings or lists. These pin what the server answers instead.
  test("gives each variable its own value, names unbound ones _N and keeps goal output out of the answer", async () => {
    const prolog = new PrologProcess({ oneShot: false, timeout: 30_000 });
    try {
      await prolog.start();
      const shared = await prolog.query("A = B, B = 1");
      expect(shared.bindings).toStrictEqual({ A: "1", B: "1" });
      const open = await prolog.query("X = f(Y), Z = 3");
      expect(String(open.bindings.X)).toMatch(/^f\(_\d+\)$/);
      expect(open.bindings.Z).toBe("3");
      const alias = await prolog.query("Y = Z, Z = W");
      expect(alias.bindings).toStrictEqual({});
      const loud = await prolog.query(
        "write(noise), nl, format(user_output, 'more~n', []), X = 1",
      );
      expect(loud.bindings).toStrictEqual({ X: "1" });
      expect((await prolog.query("X = after")).bindings.X).toBe("after");
    } finally {
      await prolog.terminate().catch(() => undefined);
    }
  });
});
