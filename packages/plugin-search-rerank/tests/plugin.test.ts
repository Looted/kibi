// executable_for TEST-search-rerank-gating
import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

import type {
  SearchRerankCandidate,
  SearchRerankInput,
} from "@getkibi/plugin-sdk";
import { validateKibiPlugin } from "@getkibi/plugin-sdk";

import * as agentCore from "../../agent-core/src/usage-telemetry.js";

import {
  BAND_FEATURES,
  BAND_PARAMS_FILE,
  type BandParams,
  type SearchRerankOptions,
  createSearchRerank,
  kibiPlugin,
  mayDownload,
  modelDirectory,
  rerankOffReason,
  runtimeDirectory,
  startWorker,
} from "../src/index.js";
import { DOWNLOAD_LOCK } from "../src/store.js";
import { scoreNullJob } from "../src/worker.js";
import { installFake } from "./fake-runtime.js";

const candidate = (id: string, score = 0.03): SearchRerankCandidate => ({
  id,
  text: id,
  score,
  coverage: 0.1,
  scope: "in",
  nearFile: false,
  superseded: false,
});
const input = (
  overrides: Partial<SearchRerankInput> = {},
): SearchRerankInput => ({
  query: "q",
  candidates: [candidate("a"), candidate("b", 0.0299)],
  corpusFingerprint: "kb-1",
  candidatesFor: async (query) => [candidate(`probe ${query}`)],
  ...overrides,
});
/** A clear first stage: it leads and covers the question. */
const clear = input({
  candidates: [
    { ...candidate("a", 0.03), coverage: 0.9 },
    candidate("b", 0.02),
  ],
});

const PARAMS: BandParams = {
  version: "kibi.a1-bands.v1",
  features: BAND_FEATURES,
  scaler: { mean: Array(7).fill(0), scale: Array(7).fill(1) },
  coef: Array(7).fill(0),
  intercept: -5,
  thresholds: { t_low: 0.3, t_high: 0.7 },
  probes: ["moon"],
};

let cache: string;
beforeEach(() => {
  cache = mkdtempSync(path.join(os.tmpdir(), "rerank-plugin-"));
});
afterEach(() => rmSync(cache, { recursive: true, force: true }));

function setup(options: SearchRerankOptions = {}) {
  const started: string[][] = [];
  const scored: string[][] = [];
  const plugin = createSearchRerank({
    env: { XDG_CACHE_HOME: cache },
    bands: null,
    modelPresent: () => true,
    runtimePresent: () => true,
    scorer: async () => async (_, documents) => {
      scored.push([...documents]);
      return documents.map((document) => (document === "b" ? 5 : -5));
    },
    runtime: () => ({}),
    start: (args) => started.push([...args]),
    ...options,
  });
  return { plugin, started, scored };
}

describe("where the reranker runs", () => {
  test("is on by default and off by environment or in test runs", () => {
    expect(rerankOffReason({})).toBeUndefined();
    expect(rerankOffReason({ KIBI_SEARCH_RERANK: " OFF " })).toBe(
      "KIBI_SEARCH_RERANK=off",
    );
    expect(rerankOffReason({ NODE_ENV: "test" })).toBe("test environment");
    expect(rerankOffReason({ NODE_ENV: "production" })).toBeUndefined();
    expect(rerankOffReason({ VITEST: "true" })).toBe("test environment");
    expect(rerankOffReason({ VITEST: "false" })).toBeUndefined();
    expect(
      rerankOffReason({ NODE_ENV: "test", KIBI_SEARCH_RERANK: "1" }),
    ).toBeUndefined();
  });

  test("reads the CI and test-run variables that Kibi itself reads", () => {
    const source = readFileSync(
      new URL("../src/index.ts", import.meta.url),
      "utf8",
    );
    const copied = (name: string) => {
      const list = source.split(`const ${name} = [`)[1]?.split("] as const")[0];
      return [...(list ?? "").matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    };
    expect(copied("CI_ENV_KEYS")).toEqual([...agentCore.CI_ENV_KEYS]);
    expect(copied("TEST_ENV_KEYS")).toEqual([...agentCore.TEST_ENV_KEYS]);
  });

  test("never downloads in CI unless asked to", () => {
    expect(mayDownload({})).toBe(true);
    expect(mayDownload({ CI: "true" })).toBe(false);
    expect(mayDownload({ CI: "false" })).toBe(true);
    expect(mayDownload({ CI: "true", KIBI_SEARCH_RERANK: "on" })).toBe(true);
  });

  test("answers as before while the model is missing and starts one download", async () => {
    const directory = modelDirectory({ XDG_CACHE_HOME: cache });
    const runtime = runtimeDirectory({ XDG_CACHE_HOME: cache });
    const { plugin, started, scored } = setup({ modelPresent: () => false });
    expect(await plugin.rerank(input())).toEqual({
      state: "unavailable",
      reason: "the model is not downloaded",
    });
    expect(started).toEqual([["download", directory, runtime]]);
    expect(scored).toEqual([]);

    mkdirSync(directory, { recursive: true });
    writeFileSync(path.join(directory, DOWNLOAD_LOCK), "1");
    await plugin.rerank(input());
    expect((await plugin.status()).state).toBe("downloading");
    rmSync(path.join(directory, DOWNLOAD_LOCK));
    writeFileSync(
      path.join(directory, "download-failed.json"),
      JSON.stringify({ at: Date.now(), reason: "offline" }),
    );
    await plugin.rerank(input());
    expect(started).toHaveLength(1);
    expect(await plugin.status()).toEqual({
      state: "model-missing",
      detail: "offline",
    });
  });

  test("starts no download in CI", async () => {
    const { plugin, started } = setup({
      env: { XDG_CACHE_HOME: cache, CI: "1" },
      modelPresent: () => false,
    });
    await plugin.rerank(input());
    expect(started).toEqual([]);
    expect((await plugin.status()).detail).toBe(
      "the first search downloads it",
    );
  });

  test("does nothing when turned off", async () => {
    const { plugin, started } = setup({ env: { KIBI_SEARCH_RERANK: "0" } });
    expect((await plugin.rerank(input())).state).toBe("unavailable");
    expect(started).toEqual([]);
    expect((await plugin.status()).state).toBe("disabled");
  });

  test("falls back when the runtime cannot load, and says why", async () => {
    let loads = 0;
    const { plugin } = setup({
      scorer: async () => {
        loads += 1;
        throw new Error("no binding");
      },
      runtime: () => {
        throw new Error("no binding");
      },
    });
    for (let at = 0; at < 2; at += 1)
      expect(await plugin.rerank(input())).toEqual({
        state: "unavailable",
        reason: "Error: no binding",
      });
    expect(loads).toBe(1);
    expect(await plugin.status()).toEqual({
      state: "runtime-unavailable",
      detail: "Error: no binding",
    });
  });

  test("scores with the runtime loaded from its cache directory", async () => {
    const asked: string[] = [];
    const directory = modelDirectory({ XDG_CACHE_HOME: cache });
    const plugin = createSearchRerank({
      env: { XDG_CACHE_HOME: cache },
      platform: "linux-arm64",
      bands: null,
      modelPresent: () => true,
      runtimePresent: () => true,
      runtime: (from) => {
        asked.push(from);
        throw new Error("from the cache");
      },
      start: () => {},
    });
    mkdirSync(directory, { recursive: true });
    expect(await plugin.rerank(input())).toEqual({
      state: "unavailable",
      reason: "Error: from the cache",
    });
    expect(asked).toEqual([
      runtimeDirectory({ XDG_CACHE_HOME: cache }, "linux-arm64"),
    ]);
  });

  test("downloads a missing runtime and uses it once installed", async () => {
    const env = { XDG_CACHE_HOME: cache };
    const runtime = runtimeDirectory(env, "linux-arm64");
    const started: string[][] = [];
    const plugin = createSearchRerank({
      env,
      platform: "linux-arm64",
      bands: null,
      modelPresent: () => true,
      scorer: async () => async (_, documents) => documents.map(() => 0),
      start: (args) => started.push([...args]),
    });
    expect(await plugin.rerank(input())).toEqual({
      state: "unavailable",
      reason: "the ONNX runtime is not downloaded",
    });
    expect(started).toEqual([["download", modelDirectory(env), runtime]]);
    expect(await plugin.status()).toEqual({
      state: "runtime-missing",
      detail: "the first search downloads it",
    });
    mkdirSync(modelDirectory(env), { recursive: true });
    const lock = path.join(modelDirectory(env), DOWNLOAD_LOCK);
    writeFileSync(lock, "1");
    expect((await plugin.status()).state).toBe("downloading");
    rmSync(lock);
    installFake(runtime, "linux-arm64");
    expect((await plugin.rerank(input())).state).toBe("reranked");
    expect(await plugin.status()).toEqual({
      state: "ready",
      detail: modelDirectory(env),
    });
  });

  test("neither downloads nor loads on a platform without a build", async () => {
    const { plugin, started, scored } = setup({
      platform: "darwin-x64",
      modelPresent: () => false,
    });
    const reason = "onnxruntime-node 1.31.1 has no build for darwin-x64";
    expect(await plugin.rerank(input())).toEqual({
      state: "unavailable",
      reason,
    });
    expect(await plugin.status()).toEqual({
      state: "runtime-unavailable",
      detail: reason,
    });
    expect(started).toEqual([]);
    expect(scored).toEqual([]);
  });

  test("reports ready with the model and runtime present", async () => {
    expect((await setup().plugin.status()).state).toBe("ready");
  });
});

describe("reranking", () => {
  test("reorders an unclear first stage", async () => {
    const { plugin, scored } = setup();
    expect(await plugin.rerank(input())).toEqual({
      state: "reranked",
      order: ["b", "a"],
    });
    expect(scored).toEqual([["a", "b"]]);
  });

  test("keeps a clear first stage without loading the model", async () => {
    const { plugin, scored } = setup();
    expect(await plugin.rerank(clear)).toEqual({
      state: "kept",
      order: ["a", "b"],
    });
    expect(await plugin.rerank(input({ candidates: [] }))).toEqual({
      state: "kept",
      order: [],
    });
    expect(scored).toEqual([]);
  });

  test("labels an answer once the knowledge base's null scores exist", async () => {
    const { plugin, started, scored } = setup({ bands: PARAMS });
    // The first search starts the null scoring and gives no label.
    expect(await plugin.rerank(input())).toEqual({
      state: "reranked",
      order: ["b", "a"],
    });
    expect(started).toHaveLength(1);
    const [command, jobFile] = started[0] as [string, string];
    expect(command).toBe("nulls");
    expect(JSON.parse(readFileSync(jobFile, "utf8")).probes).toEqual([
      { query: "moon", documents: ["probe moon"] },
    ]);
    // A job in progress is not started twice.
    await plugin.rerank(input());
    expect(started).toHaveLength(1);
    await scoreNullJob(jobFile, async () => async () => [-3]);
    expect(await plugin.rerank(input())).toMatchObject({
      confidence: "governing",
      order: ["b", "a"],
    });
    // A clear first stage keeps its order and is still labelled.
    scored.length = 0;
    expect(await plugin.rerank(clear)).toEqual({
      state: "kept",
      order: ["a", "b"],
      confidence: "governing",
    });
    expect(scored).toHaveLength(1);
    // A changed knowledge base computes its own statistics.
    await plugin.rerank(input({ corpusFingerprint: "kb-2" }));
    expect(started).toHaveLength(2);
  });

  test("releases the null job's lock when preparing it fails", async () => {
    const { plugin, started } = setup({ bands: PARAMS });
    const failing = input({
      candidatesFor: async () => {
        throw new Error("no stage one");
      },
    });
    expect((await plugin.rerank(failing)).state).toBe("reranked");
    await plugin.rerank(input());
    expect(started).toHaveLength(1);
  });

  test("keeps only the newest null results", async () => {
    const nulls = path.join(modelDirectory({ XDG_CACHE_HOME: cache }), "nulls");
    mkdirSync(nulls, { recursive: true });
    for (let at = 0; at < 25; at += 1) {
      const file = path.join(nulls, `old-${at}.json`);
      writeFileSync(file, "{}");
      utimesSync(file, new Date(at * 1000), new Date(at * 1000));
    }
    await setup({ bands: PARAMS }).plugin.rerank(input());
    expect(existsSync(path.join(nulls, "old-0.json"))).toBe(false);
    expect(existsSync(path.join(nulls, "old-24.json"))).toBe(true);
    expect(readdirSync(nulls).length).toBeLessThan(25);
  });
});

describe("the plugin", () => {
  test("discloses network access and is a valid searchRerank provider", () => {
    const plugin = validateKibiPlugin(kibiPlugin);
    expect(plugin.permissions.network).toBe(true);
    expect(plugin.capabilities.searchRerank?.model).toBe(
      "mixedbread-ai/mxbai-rerank-xsmall-v1@b5c6e9da73ab/int8",
    );
  });

  test("starts its worker as a detached process", () => {
    const calls: unknown[][] = [];
    const events: string[] = [];
    startWorker({ A: "1" }, ["download", "/d"], ((...args: unknown[]) => {
      calls.push(args);
      return {
        on: (event: string, listener: () => void) => {
          events.push(event);
          listener();
        },
        unref: () => events.push("unref"),
      };
    }) as never);
    const [command, args, options] = calls[0] as [
      string,
      string[],
      { detached: boolean; env: Record<string, string> },
    ];
    expect(command).toBe(process.execPath);
    expect(path.basename(args[0] as string)).toBe("worker.ts");
    expect(args.slice(1)).toEqual(["download", "/d"]);
    expect(options).toEqual({
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: { A: "1", NODE_USE_ENV_PROXY: "1" },
    } as never);
    expect(events).toEqual(["error", "unref"]);
  });
});

describe("the plugin's details", () => {
  const nullsOf = () =>
    path.join(modelDirectory({ XDG_CACHE_HOME: cache }), "nulls");
  const many = Array.from({ length: 20 }, (_, at) =>
    candidate(`c${at}`, 0.03 - at / 100000),
  );
  /** Labels depend on how far the best score is above the null scores. */
  const SENSITIVE: BandParams = {
    ...PARAMS,
    coef: [1, 0, 0, 0, 0, 0, 0],
    intercept: 0,
  };

  test("ships its parameters beside the code and asks nothing more", () => {
    expect(BAND_PARAMS_FILE).toEndWith(path.join("assets", "a1-bands.json"));
    expect(validateKibiPlugin(kibiPlugin).permissions).toEqual({
      network: true,
      metered: false,
      secrets: [],
    });
  });

  test("uses the shipped parameters unless told otherwise", async () => {
    const started: string[][] = [];
    const plugin = createSearchRerank({
      env: { XDG_CACHE_HOME: cache },
      modelPresent: () => true,
      runtimePresent: () => true,
      scorer: async () => async (_, documents) => documents.map(() => 0),
      start: (args) => started.push([...args]),
    });
    await plugin.rerank(input());
    expect(started.map(([command]) => command)).toEqual(["nulls"]);
  });

  test("starts its own worker when no starter is given", async () => {
    const plugin = createSearchRerank({
      env: { XDG_CACHE_HOME: cache },
      bands: PARAMS,
      modelPresent: () => true,
      runtimePresent: () => true,
      scorer: async () => async (_, documents) => documents.map(() => 0),
    });
    await plugin.rerank(input());
    // The worker finds no model, gives up and clears the job and its lock.
    for (let at = 0; at < 200 && readdirSync(nullsOf()).length > 0; at += 1)
      await new Promise((resolve) => setTimeout(resolve, 50));
    expect(readdirSync(nullsOf())).toEqual([]);
  }, 20000);

  test("writes a private job of the first fifteen candidates", async () => {
    const { plugin, started } = setup({ bands: PARAMS });
    await plugin.rerank(input({ candidatesFor: async () => many }));
    const jobFile = (started[0] as string[])[1] as string;
    expect(statSync(jobFile).mode & 0o777).toBe(0o600);
    const job = JSON.parse(readFileSync(jobFile, "utf8"));
    expect(job.probes[0].documents).toEqual(
      many.slice(0, 15).map((entry) => entry.text),
    );
    expect(path.basename(job.output)).toMatch(/^[0-9a-f]{24}\.json$/);
  });

  test("keeps exactly the twenty newest null results", async () => {
    mkdirSync(nullsOf(), { recursive: true });
    for (let at = 0; at < 25; at += 1) {
      const file = path.join(nullsOf(), `old-${at}.json`);
      writeFileSync(file, "{}");
      utimesSync(file, new Date(at * 1000), new Date(at * 1000));
    }
    await setup({ bands: PARAMS }).plugin.rerank(input());
    expect(
      readdirSync(nullsOf())
        .filter((name) => name.startsWith("old-"))
        .sort(),
    ).toEqual(
      // The new job's lock is the twentieth file kept.
      Array.from({ length: 19 }, (_, at) => `old-${at + 6}.json`).sort(),
    );
  });

  test("scores only the leading ten without a label", async () => {
    const { plugin, scored } = setup();
    await plugin.rerank(input({ candidates: many }));
    expect(scored.map((batch) => batch.length)).toEqual([10]);
  });

  test("labels from the scores, and a question with no card from none", async () => {
    const { plugin, started, scored } = setup({ bands: SENSITIVE });
    await plugin.rerank(input());
    const jobFile = (started[0] as string[])[1] as string;
    await scoreNullJob(jobFile, async () => async () => [-3]);
    // The best score of "b" is far above the null scores.
    expect(await plugin.rerank(input())).toMatchObject({
      confidence: "low confidence",
    });
    scored.length = 0;
    expect(await plugin.rerank(input({ candidates: [] }))).toEqual({
      state: "kept",
      order: [],
      confidence: "governing",
    });
    expect(scored).toEqual([]);
  });
});
