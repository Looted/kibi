// executable_for TEST-search-rerank-shared-scorer
import {
  afterEach,
  describe,
  expect,
  jest,
  setSystemTime,
  test,
} from "bun:test";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  IDLE_RELEASE_MS,
  MAX_LENGTH,
  MAX_QUERY_TOKENS,
  MODEL_REVISION,
  QueryTooLongError,
  RUNTIME_VERSION,
  SCORER_IDENTITY,
  SHARED_RETRY_MS,
  type ScoreRequest,
  type Scorer,
  buildDigest,
  createScorerPool,
  createScoringService,
  createSearchRerank,
  modelDirectory,
  runtimeDirectory,
  withSharedScorer,
} from "../src/index.js";
import { installFake } from "./fake-runtime.js";
import { isolateHome } from "./isolate-home.js";

isolateHome();
afterEach(() => {
  jest.useRealTimers();
  setSystemTime();
});

const request = (overrides: Partial<ScoreRequest> = {}): ScoreRequest => ({
  identity: SCORER_IDENTITY,
  modelDirectory: "/models/m",
  runtimeDirectory: "/runtimes/r",
  query: "labels",
  documents: ["a", "bbb"],
  ...overrides,
});
/** Scores that have no short decimal form. */
const scorer: Scorer = async (query, documents) =>
  documents.map((document) =>
    Math.fround((query.length + 1) / (document.length * 3)),
  );
/** What a socket does to a value. */
const wire = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

describe("the identity of a scorer", () => {
  test("names everything that can change a score", () => {
    const { version } = JSON.parse(
      readFileSync(new URL("../package.json", import.meta.url), "utf8"),
    ) as { version: string };
    expect(SCORER_IDENTITY).toBe(
      [
        version,
        buildDigest(new URL("../src", import.meta.url).pathname),
        MODEL_REVISION,
        RUNTIME_VERSION,
        MAX_LENGTH,
        MAX_QUERY_TOKENS,
      ].join("/"),
    );
  });

  test("reads the files in name order, whatever order they are listed in", () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "rerank-order-"));
    // Enough files that a file system which lists by name hash, as ext4 does,
    // will not happen to list them in name order.
    const files = [..."abcdefghijklmnop"].map((name) => `${name}.js`);
    try {
      const expected = createHash("sha256");
      for (const file of files) {
        writeFileSync(path.join(directory, file), file);
        expected.update(`${file}\0${file.length}\0`).update(file);
      }
      expect(buildDigest(directory)).toBe(expected.digest("hex").slice(0, 12));
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  test("tells two builds apart by the names and contents of their code", () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "rerank-build-"));
    const write = (file: string, content: string) =>
      writeFileSync(path.join(directory, file), content);
    try {
      write("b.js", "two");
      write("a.ts", "one");
      // Pinned: the digest of the two files, in the order of their names.
      const built = createHash("sha256")
        .update("a.ts\u00003\u0000one")
        .update("b.js\u00003\u0000two")
        .digest("hex")
        .slice(0, 12);
      expect(buildDigest(directory)).toBe(built);
      // Declarations, maps and data do not score.
      write("a.d.ts", "declare");
      write("b.js.map", "{}");
      write("b.json", "{}");
      expect(buildDigest(directory)).toBe(built);
      write("b.js", "TWO");
      expect(buildDigest(directory)).not.toBe(built);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("the scoring service", () => {
  test("gives, through a socket, the bits of the scorer it holds", async () => {
    const loads: string[][] = [];
    const service = createScoringService({
      create: async (model, runtime) => {
        loads.push([model, runtime]);
        return scorer;
      },
    });
    const local = await scorer("labels", ["a", "bbb"]);
    const reply = wire(await service(wire(request()))) as { scores: number[] };
    expect(reply.scores).toHaveLength(2);
    reply.scores.forEach((score, at) =>
      expect(Object.is(score, local[at])).toBe(true),
    );
    await service(request());
    // One load per model and runtime directory.
    await service(request({ runtimeDirectory: "/runtimes/next" }));
    await service(request({ modelDirectory: "/models/next" }));
    expect(loads).toEqual([
      ["/models/m", "/runtimes/r"],
      ["/models/m", "/runtimes/next"],
      ["/models/next", "/runtimes/r"],
    ]);
  });

  test("refuses another version and a malformed request without loading", async () => {
    let loads = 0;
    const service = createScoringService({
      create: async () => {
        loads += 1;
        return scorer;
      },
    });
    await expect(service(request({ identity: "0.0.0/old" }))).rejects.toThrow(
      "another build",
    );
    await expect(service(undefined)).rejects.toThrow("another build");
    for (const overrides of [
      { modelDirectory: 1 },
      { runtimeDirectory: undefined },
      { query: null },
      { documents: "a" },
      { documents: ["a", 2] },
    ])
      await expect(
        service(request(overrides as unknown as Partial<ScoreRequest>)),
      ).rejects.toThrow("malformed");
    expect(loads).toBe(0);
  });

  test("says a question is too long and passes on any other failure", async () => {
    const service = createScoringService({
      create: async () => async (query) => {
        if (query === "long") throw new QueryTooLongError();
        throw new Error("out of memory");
      },
    });
    expect(await service(request({ query: "long" }))).toEqual({
      tooLong: true,
    });
    await expect(service(request())).rejects.toThrow("out of memory");
  });

  test("loads the runtime from the directory it is given", async () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "rerank-shared-"));
    try {
      installFake(directory, undefined, "throw new Error('this runtime');");
      await expect(
        createScoringService()(
          request({
            modelDirectory: path.join(directory, "none"),
            runtimeDirectory: directory,
          }),
        ),
      ).rejects.toThrow("this runtime");
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
  });
});

describe("a pool of loaded models", () => {
  test("releases an idle model and loads it again when asked", async () => {
    jest.useFakeTimers();
    let loads = 0;
    let released = 0;
    const score = createScorerPool(async () => {
      loads += 1;
      return Object.assign(async () => [1], {
        release: async () => {
          released += 1;
        },
      });
    });
    await score("k", "q", ["d"]);
    jest.advanceTimersByTime(IDLE_RELEASE_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(released).toBe(1);
    await score("k", "q", ["d"]);
    expect(loads).toBe(2);
  });
});

describe("scoring through another process", () => {
  const local = async () => [9, 9];
  const directories = { model: "/m", runtime: "/r" };
  const fresh = () => ({ failedAt: Number.NEGATIVE_INFINITY });

  test("sends the identity and the directories and takes its scores", async () => {
    const asked: ScoreRequest[] = [];
    const score = withSharedScorer(
      async (sent) => {
        asked.push(sent);
        return { scores: [1, 2] };
      },
      local,
      directories,
      fresh(),
    );
    expect(await score("q", ["a", "b"])).toEqual([1, 2]);
    expect(asked).toEqual([
      {
        identity: SCORER_IDENTITY,
        modelDirectory: "/m",
        runtimeDirectory: "/r",
        query: "q",
        documents: ["a", "b"],
      },
    ]);
  });

  test("keeps the question-too-long answer of the other process", async () => {
    const state = fresh();
    const score = withSharedScorer(
      async () => ({ tooLong: true }),
      local,
      directories,
      state,
    );
    await expect(score("q", ["a", "b"])).rejects.toBeInstanceOf(
      QueryTooLongError,
    );
    expect(state).toEqual(fresh());
  });

  test("scores itself on a failure or an unreadable answer, then leaves it alone a while", async () => {
    for (const answer of [
      async () => {
        throw new Error("gone");
      },
      async () => undefined,
      async () => null,
      async () => ({ scores: "12" }),
      async () => ({ scores: [1] }),
      async () => ({ scores: [1, 2, 3] }),
      // What a socket makes of a score that is no number.
      async () => wire({ scores: [1, Number.NaN] }),
      async () => ({ scores: [1, Number.POSITIVE_INFINITY] }),
    ]) {
      setSystemTime(new Date(1_000_000));
      let asked = 0;
      const state = fresh();
      const score = withSharedScorer(
        async () => {
          asked += 1;
          return answer();
        },
        local,
        directories,
        state,
      );
      expect(await score("q", ["a", "b"])).toEqual([9, 9]);
      expect(state.failedAt).toBe(1_000_000);
      setSystemTime(new Date(1_000_000 + SHARED_RETRY_MS - 1));
      expect(await score("q", ["a", "b"])).toEqual([9, 9]);
      expect(asked).toBe(1);
      setSystemTime(new Date(1_000_000 + SHARED_RETRY_MS));
      await score("q", ["a", "b"]);
      expect(asked).toBe(2);
    }
  });
});

describe("the plugin with a shared scorer", () => {
  const candidate = (id: string) => ({
    id,
    text: id,
    score: 0.03,
    coverage: 0.1,
    scope: "in" as const,
    nearFile: false,
    superseded: false,
  });
  const input = {
    query: "q",
    candidates: [candidate("a"), candidate("b")],
    corpusFingerprint: "kb",
    workspaceRoot: "/repo",
    requirements: () => [],
  };
  const plugin = (shared?: (sent: ScoreRequest) => Promise<unknown>) => {
    const env = { XDG_CACHE_HOME: "/nowhere" };
    let local = 0;
    const rerank = createSearchRerank({
      env,
      bands: null,
      modelPresent: () => true,
      runtimePresent: () => true,
      scorer: async () => async (_, documents) => {
        local += 1;
        return documents.map((document) => (document === "b" ? 5 : -5));
      },
      ...(shared ? { shared } : {}),
    });
    return { rerank, env, local: () => local };
  };

  test("answers the same with the model held elsewhere and here", async () => {
    const service = createScoringService({
      create: async () => async (_, documents) =>
        documents.map((document) => (document === "b" ? 5 : -5)),
    });
    const sent: ScoreRequest[] = [];
    const held = plugin(async (asked) => {
      sent.push(asked);
      return wire(await service(wire(asked)));
    });
    const here = plugin();
    expect(await held.rerank.rerank(input)).toEqual(
      await here.rerank.rerank(input),
    );
    expect([held.local(), here.local()]).toEqual([0, 1]);
    expect(
      sent.map((asked) => [asked.modelDirectory, asked.runtimeDirectory]),
    ).toEqual([[modelDirectory(held.env), runtimeDirectory(held.env)]]);
  });

  test("answers the same when the other process is gone", async () => {
    const broken = plugin(async () => {
      throw new Error("no engine");
    });
    expect(await broken.rerank.rerank(input)).toEqual(
      await plugin().rerank.rerank(input),
    );
    expect(broken.local()).toBe(1);
  });
});
