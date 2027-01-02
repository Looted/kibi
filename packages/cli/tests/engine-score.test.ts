// executable_for TEST-kibi-engine-scoring
import { afterAll, beforeAll, describe, expect, spyOn, test } from "bun:test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import * as net from "node:net";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  SCORER_IDENTITY,
  type ScoreRequest,
  createScorerHost,
  createScoringService,
  createSearchRerank,
} from "@getkibi/plugin-search-rerank";
import { PARAMS } from "../../plugin-search-rerank/tests/params.js";
import {
  ENGINE_SCORE_TIMEOUT_MS,
  EngineClient,
  type EngineScoring,
  engineSocketPath,
  runEngineDaemon,
  scoreThroughEngine,
} from "../src/engine.js";
import { ensureBranchStoreManifest } from "../src/utils/branch-store-locator.js";

const BRANCH = "main";
const roots: string[] = [];
const workspace = (): string => {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-engine-score-"));
  execFileSync("git", ["init", "-q", "-b", BRANCH], { cwd: root });
  roots.push(root);
  return root;
};
// The workspaces here are on their own branch. A KIBI_BRANCH set around the
// run, as the proof job sets one, would send every asker to another engine.
const inheritedBranch = process.env.KIBI_BRANCH;
beforeAll(() => {
  Reflect.deleteProperty(process.env, "KIBI_BRANCH");
});
afterAll(() => {
  if (inheritedBranch !== undefined) process.env.KIBI_BRANCH = inheritedBranch;
});

const appear = async (socketPath: string) => {
  const deadline = Date.now() + 30_000;
  while (!existsSync(socketPath) && Date.now() < deadline)
    await new Promise((resolve) => setTimeout(resolve, 25));
};

// A daemon adds signal handlers and exits the process when it stops.
const signals = {
  term: process.listeners("SIGTERM").slice(),
  int: process.listeners("SIGINT").slice(),
};
const exit = spyOn(process, "exit").mockImplementation((() => {
  return undefined as never;
}) as typeof process.exit);
/** The engine of a workspace, scoring with what `load` gives. */
async function engineFor(at: string, load: () => Promise<EngineScoring>) {
  ensureBranchStoreManifest(at, BRANCH);
  const socketPath = engineSocketPath(at, BRANCH);
  const running = runEngineDaemon({
    workspaceRoot: at,
    branch: BRANCH,
    socketPath,
    scoring: load,
  });
  await appear(socketPath);
  return {
    async close() {
      await new EngineClient({ workspaceRoot: at, branch: BRANCH }).stop();
      await running;
    },
  };
}

let root: string;
let daemon: Awaited<ReturnType<typeof engineFor>>;
let loads = 0;
let failLoad = true;
let held: () => void = () => {};
/** What the answerer told the service about the asker of its latest batch. */
let askerGone: AbortSignal | undefined;

beforeAll(async () => {
  root = workspace();
  daemon = await engineFor(root, async () => {
    loads += 1;
    if (failLoad) {
      failLoad = false;
      throw new Error("no runtime yet");
    }
    return async (request, gone) => {
      askerGone = gone;
      if (request === "hang")
        await new Promise<void>((resolve) => {
          held = resolve;
        });
      if (request === "fail") throw "no score";
      return { echoed: request };
    };
  });
});

afterAll(async () => {
  await daemon.close();
  await new Promise((resolve) => setTimeout(resolve, 150));
  exit.mockRestore();
  process.removeAllListeners("SIGTERM");
  process.removeAllListeners("SIGINT");
  for (const listener of signals.term)
    process.on("SIGTERM", listener as () => void);
  for (const listener of signals.int)
    process.on("SIGINT", listener as () => void);
  for (const directory of roots)
    rmSync(directory, { recursive: true, force: true });
});

describe("scoring through the running engine", () => {
  test("loads the service on the first batch and again after a failed load", async () => {
    await expect(scoreThroughEngine(root, "a")).rejects.toThrow(
      "no runtime yet",
    );
    expect(await scoreThroughEngine(root, "a")).toEqual({ echoed: "a" });
    expect(await scoreThroughEngine(root, "b")).toEqual({ echoed: "b" });
    expect(loads).toBe(2);
  }, 30_000);

  test("answers concurrent askers each with its own batch", async () => {
    const batches = Array.from({ length: 20 }, (_, at) => `batch-${at}`);
    expect(
      await Promise.all(
        batches.map((batch) => scoreThroughEngine(root, batch)),
      ),
    ).toEqual(batches.map((batch) => ({ echoed: batch })));
  }, 30_000);

  test("reads the branch once, not once for every batch", async () => {
    await scoreThroughEngine(root, "a");
    const before = process.env.KIBI_BRANCH;
    // A second read of the branch would name an engine that does not run.
    process.env.KIBI_BRANCH = "elsewhere";
    try {
      expect(await scoreThroughEngine(root, "e")).toEqual({ echoed: "e" });
    } finally {
      if (before === undefined)
        Reflect.deleteProperty(process.env, "KIBI_BRANCH");
      else process.env.KIBI_BRANCH = before;
    }
  }, 30_000);

  test("reads the branch again when its engine is gone", async () => {
    const other = workspace();
    const engineOn = async (branch: string) => {
      const socketPath = engineSocketPath(other, branch);
      if (process.platform !== "win32")
        mkdirSync(path.dirname(socketPath), { recursive: true, mode: 0o700 });
      const server = net.createServer((socket) => {
        socket.once("data", () => {
          const payload = Buffer.from(
            JSON.stringify({ ok: true, result: branch }),
          );
          const header = Buffer.alloc(4);
          header.writeUInt32BE(payload.length, 0);
          socket.write(Buffer.concat([header, payload]));
        });
      });
      await new Promise<void>((resolve) => server.listen(socketPath, resolve));
      return () => new Promise((resolve) => server.close(resolve));
    };
    const switchTo = (branch: string) =>
      execFileSync("git", ["symbolic-ref", "HEAD", `refs/heads/${branch}`], {
        cwd: other,
      });

    const stopFirst = await engineOn(BRANCH);
    expect(await scoreThroughEngine(other, "a")).toBe(BRANCH);
    await stopFirst();
    switchTo("second");
    const stopSecond = await engineOn("second");
    expect(await scoreThroughEngine(other, "a")).toBe("second");
    await stopSecond();

    // A socket left behind by an engine that died: the connect fails once.
    if (process.platform !== "win32") {
      writeFileSync(engineSocketPath(other, "second"), "");
      switchTo("third");
      const stopThird = await engineOn("third");
      await expect(scoreThroughEngine(other, "a")).rejects.toThrow();
      expect(await scoreThroughEngine(other, "a")).toBe("third");
      await stopThird();
      rmSync(engineSocketPath(other, "second"), { force: true });
    }
  }, 30_000);

  test("does not tell the service that an answered asker is gone", async () => {
    await scoreThroughEngine(root, "a");
    // The asker has its answer and has closed its connection.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(askerGone?.aborted).toBe(false);
  }, 30_000);

  test("asks a Windows pipe of the branch it already read", async () => {
    await scoreThroughEngine(root, "a");
    const platform = Object.getOwnPropertyDescriptor(process, "platform");
    const before = process.env.KIBI_BRANCH;
    process.env.KIBI_BRANCH = "not..a..branch";
    Object.defineProperty(process, "platform", {
      ...platform,
      value: "win32",
    });
    try {
      // No pipe listens here, but the branch was not read again.
      const refused = scoreThroughEngine(root, "a");
      await expect(refused).rejects.toThrow();
      await expect(refused).rejects.not.toThrow("Invalid branch name");
    } finally {
      Object.defineProperty(process, "platform", platform as object);
      if (before === undefined)
        Reflect.deleteProperty(process.env, "KIBI_BRANCH");
      else process.env.KIBI_BRANCH = before;
    }
  }, 30_000);

  test("reports a failed batch", async () => {
    await expect(scoreThroughEngine(root, "fail")).rejects.toThrow("no score");
  }, 30_000);

  test("gives up on a late answer and leaves the engine's session alone", async () => {
    const errors = spyOn(console, "error");
    await expect(scoreThroughEngine(root, "hang", 100)).rejects.toThrow(
      "did not score in time",
    );
    // The daemon sees the client go: an engine request would be interrupted.
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(askerGone?.aborted).toBe(true);
    held();
    expect(await scoreThroughEngine(root, "c")).toEqual({ echoed: "c" });
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  }, 30_000);

  test("refuses an answer it cannot read", async () => {
    const other = workspace();
    const socketPath = engineSocketPath(other, BRANCH);
    if (process.platform !== "win32")
      mkdirSync(path.dirname(socketPath), { recursive: true, mode: 0o700 });
    const server = net.createServer((socket) => {
      socket.once("data", () => {
        const payload = Buffer.from("not json");
        const header = Buffer.alloc(4);
        header.writeUInt32BE(payload.length, 0);
        socket.write(Buffer.concat([header, payload]));
      });
    });
    await new Promise<void>((resolve) => server.listen(socketPath, resolve));
    try {
      await expect(scoreThroughEngine(other, "a")).rejects.toThrow("JSON");
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }, 30_000);

  test("starts no engine where none runs", async () => {
    const other = workspace();
    await expect(scoreThroughEngine(other, "a")).rejects.toThrow(
      "no Kibi engine is running",
    );
    expect(existsSync(engineSocketPath(other, BRANCH))).toBe(false);
  });

  test("connects to a Windows pipe without looking for a file", async () => {
    const other = workspace();
    const platform = Object.getOwnPropertyDescriptor(process, "platform");
    Object.defineProperty(process, "platform", {
      ...platform,
      value: "win32",
    });
    try {
      const pipe = engineSocketPath(other, BRANCH);
      const refused = scoreThroughEngine(other, "a");
      // The pipe of the checkout's own branch.
      await expect(refused).rejects.toThrow(pipe);
      await expect(refused).rejects.not.toThrow("no Kibi engine is running");
    } finally {
      Object.defineProperty(process, "platform", platform as object);
    }
  });

  test("says why a workspace has no branch to ask for", async () => {
    const other = workspace();
    const before = process.env.KIBI_BRANCH;
    process.env.KIBI_BRANCH = "not..a..branch";
    try {
      await expect(scoreThroughEngine(other, "a")).rejects.toThrow(
        "Invalid branch name",
      );
    } finally {
      if (before === undefined)
        Reflect.deleteProperty(process.env, "KIBI_BRANCH");
      else process.env.KIBI_BRANCH = before;
    }
  });

  test("says that an engine closed the connection", async () => {
    const other = workspace();
    const socketPath = engineSocketPath(other, BRANCH);
    if (process.platform !== "win32")
      mkdirSync(path.dirname(socketPath), { recursive: true, mode: 0o700 });
    const server = net.createServer((socket) => {
      socket.once("data", () => socket.end());
    });
    await new Promise<void>((resolve) => server.listen(socketPath, resolve));
    try {
      await expect(scoreThroughEngine(other, "a", 2_000)).rejects.toThrow(
        "closed the connection",
      );
    } finally {
      await new Promise((resolve) => server.close(resolve));
    }
  }, 30_000);

  test("leaves no timer behind once answered", async () => {
    const started = spyOn(globalThis, "setTimeout");
    const cleared = spyOn(globalThis, "clearTimeout");
    try {
      await scoreThroughEngine(root, "d", 12_345);
      const timer = started.mock.results.find(
        (_, at) => started.mock.calls[at]?.[1] === 12_345,
      )?.value;
      expect(timer).toBeDefined();
      const handles: unknown[] = cleared.mock.calls.map(([handle]) => handle);
      expect(handles).toContain(timer);
    } finally {
      started.mockRestore();
      cleared.mockRestore();
    }
  }, 30_000);

  test("has no engine to ask outside a branch", async () => {
    const bare = mkdtempSync(path.join(tmpdir(), "kibi-engine-score-bare-"));
    roots.push(bare);
    await expect(scoreThroughEngine(bare, "a")).rejects.toThrow();
  });
});

describe("an engine whose scorer runs in its own process", () => {
  let own: string;
  let running: Awaited<ReturnType<typeof engineFor>>;
  const ask = (query: string, timeoutMs = 20_000) =>
    scoreThroughEngine(
      own,
      {
        identity: SCORER_IDENTITY,
        modelDirectory: "/models/m",
        runtimeDirectory: "/runtimes/r",
        query,
        documents: ["a"],
      },
      timeoutMs,
    );

  beforeAll(async () => {
    own = workspace();
    const host = createScorerHost({
      timeoutMs: ENGINE_SCORE_TIMEOUT_MS,
      entry: fileURLToPath(
        new URL(
          "../../plugin-search-rerank/tests/fixtures/scorer-child.ts",
          import.meta.url,
        ),
      ),
    });
    running = await engineFor(own, async () => host);
  });

  afterAll(async () => {
    await running.close();
  });

  test("stays up when the scorer's process crashes", async () => {
    await expect(ask("crash")).rejects.toThrow("the scoring process ended");
    expect(await ask("quick")).toMatchObject({ scores: expect.any(Array) });
  }, 30_000);

  test("refuses at once a batch it could not score in time", async () => {
    await ask("quick");
    // Two batches after the model's load tell the queue what one costs.
    await ask("slow:600");
    await ask("slow:600");
    const refusedAfter: number[] = [];
    const started = Date.now();
    // More than the queue takes in the time an asker waits.
    await Promise.all(
      Array.from({ length: 12 }, () =>
        ask("slow:600").catch((error: Error) => {
          expect(error.message).toContain("too many batches");
          refusedAfter.push(Date.now() - started);
        }),
      ),
    );
    expect(refusedAfter.length).toBeGreaterThan(0);
    // Refused while the first batch still runs, not after the queue.
    expect(Math.max(...refusedAfter)).toBeLessThan(600);
  }, 30_000);
});

describe("a search beside an engine that cannot answer it", () => {
  /** The model of both sides: the second card is the better one. */
  const model = async (_: string, documents: readonly string[]) =>
    documents.map((document) => (document === "b" ? 5 : -5));
  /** What the running engine is: this build, another one, or one that hangs. */
  let engine: "same" | "other build" | "silent" = "same";
  let release: () => void = () => {};
  let own: string;
  let running: Awaited<ReturnType<typeof engineFor>>;

  beforeAll(async () => {
    own = workspace();
    const service = createScoringService({ create: async () => model });
    running = await engineFor(own, async () => async (request) => {
      if (engine === "silent")
        await new Promise<void>((resolve) => {
          release = resolve;
        });
      const asked = request as ScoreRequest;
      // A service of another build sees the asker's identity as foreign.
      return service(
        engine === "other build"
          ? { ...asked, identity: `${asked.identity}/other` }
          : asked,
      );
    });
  });

  afterAll(async () => {
    release();
    await running.close();
  });

  /** One search, scored here only when `shared` does not score it. */
  const search = async (shared: boolean) => {
    let here = 0;
    const started = Date.now();
    const answer = await createSearchRerank({
      env: { XDG_CACHE_HOME: workspace() },
      bands: PARAMS,
      modelPresent: () => true,
      runtimePresent: () => true,
      start: () => {},
      scorer: async () => async (query, documents) => {
        here += 1;
        return model(query, documents);
      },
      ...(shared
        ? { shared: (request) => scoreThroughEngine(own, request) }
        : {}),
    }).rerank({
      query: "q",
      candidates: ["a", "b"].map((id) => ({
        id,
        text: id,
        score: 0.03,
        coverage: 0.1,
        scope: "in" as const,
        nearFile: false,
        superseded: false,
      })),
      corpusFingerprint: "kb",
      workspaceRoot: own,
      requirements: () => [],
    });
    return { answer, here, took: Date.now() - started };
  };

  test("gets the same order and label from the engine as by itself", async () => {
    engine = "same";
    const alone = await search(false);
    const served = await search(true);
    expect(alone.answer).toMatchObject({
      state: "reranked",
      order: ["b", "a"],
      confidence: expect.any(String),
    });
    expect(served.answer).toEqual(alone.answer);
    expect(alone.here).toBeGreaterThan(0);
    expect(served.here).toBe(0);
    expect(SCORER_IDENTITY.split("/")).toHaveLength(6);
  }, 60_000);

  test("scores in its own process when the engine has another plugin build", async () => {
    engine = "other build";
    const alone = await search(false);
    const served = await search(true);
    expect(served.answer).toEqual(alone.answer);
    expect(served.here).toBe(alone.here);
  }, 60_000);

  test("scores in its own process when the engine gives no answer in five seconds", async () => {
    engine = "silent";
    const alone = await search(false);
    const served = await search(true);
    expect(served.answer).toEqual(alone.answer);
    expect(served.here).toBe(alone.here);
    // The engine is waited for once, then left alone for the rest of the search.
    expect(ENGINE_SCORE_TIMEOUT_MS).toBe(5000);
    expect(served.took).toBeGreaterThanOrEqual(ENGINE_SCORE_TIMEOUT_MS - 50);
    expect(served.took).toBeLessThan(2 * ENGINE_SCORE_TIMEOUT_MS);
    engine = "same";
  }, 60_000);
});
