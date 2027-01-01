// executable_for TEST-search-rerank-gating
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  jest,
  setSystemTime,
  spyOn,
  test,
} from "bun:test";
import { createHash } from "node:crypto";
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
  SearchRerankRequirement,
} from "@getkibi/plugin-sdk";
import { validateKibiPlugin } from "@getkibi/plugin-sdk";

import * as agentCore from "../../agent-core/src/usage-telemetry.js";

import {
  BAND_FEATURES,
  BAND_PARAMS_FILE,
  type BandParams,
  DOWNLOAD_SPAWN_GRACE_MS,
  FAILURE_RETRY_MS,
  IDLE_RELEASE_MS,
  MODEL_REVISION,
  QueryTooLongError,
  type SearchRerankOptions,
  createSearchRerank,
  kibiPlugin,
  mayDownload,
  modelDirectory,
  pseudoNulls,
  readBandParams,
  rerankOffReason,
  runtimeDirectory,
  startWorker,
} from "../src/index.js";
import { DOWNLOAD_LOCK } from "../src/store.js";
import { scoreNullJob } from "../src/worker.js";
import { installFake } from "./fake-runtime.js";
import { isolateHome } from "./isolate-home.js";

isolateHome();

const candidate = (id: string, score = 0.03): SearchRerankCandidate => ({
  id,
  text: id,
  score,
  coverage: 0.1,
  scope: "in",
  nearFile: false,
  superseded: false,
});
const requirement = (
  id: string,
  title: string,
  sourceFiles: string[] = [],
): SearchRerankRequirement => ({
  id,
  title,
  statement: "",
  status: "open",
  subjects: [],
  supersedes: [],
  sourceFiles,
});
/** Twelve areas of one requirement each: enough probes to calibrate on. */
const knowledgeBase = [
  "alpha",
  "bravo",
  "charlie",
  "delta",
  "echo",
  "foxtrot",
  "golf",
  "hotel",
  "india",
  "juliett",
  "kilo",
  "lima",
].map((area) =>
  requirement(`REQ-${area}-one`, `${area} export writes ledger files`),
);
const input = (
  overrides: Partial<SearchRerankInput> = {},
): SearchRerankInput => ({
  query: "q",
  candidates: [candidate("a"), candidate("b", 0.0299)],
  corpusFingerprint: "kb-1",
  workspaceRoot: "/repo",
  requirements: () => knowledgeBase,
  ...overrides,
});
/** A clear first stage: it leads and covers the question. */
const clear = input({
  candidates: [
    { ...candidate("a", 0.03), coverage: 0.9 },
    candidate("b", 0.02),
  ],
});

/** Every score is governing: the intercept leaves no doubt. */
const PARAMS: BandParams = {
  version: "kibi.s4-bands.v1",
  provenance: { frozenAtUtc: "2026-01-01T00:00:00Z", configSha256: "abc" },
  features: BAND_FEATURES,
  stdFloor: 0.25,
  emptyDefaultLogit: -10,
  freshKbNull: { mean: 0, std: 1, p90: 0 },
  scaler: { mean: Array(5).fill(0), scale: Array(5).fill(1) },
  coef: Array(5).fill(0),
  intercept: -5,
  thresholds: { t_low: 0.3, t_high: 0.7 },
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

  test("starts no download soon after one failed", async () => {
    const directory = modelDirectory({ XDG_CACHE_HOME: cache });
    mkdirSync(directory, { recursive: true });
    writeFileSync(
      path.join(directory, "download-failed.json"),
      JSON.stringify({ at: Date.now(), reason: "offline" }),
    );
    const { plugin, started } = setup({ modelPresent: () => false });
    await plugin.rerank(input());
    expect(started).toEqual([]);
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
    // A failed load is not kept: each later search tries again.
    expect(loads).toBe(2);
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

  test("reads a clear first stage again when meaning disputes it", async () => {
    const { plugin, scored } = setup();
    expect(await plugin.rerank({ ...clear, contested: true })).toMatchObject({
      state: "reranked",
      order: ["b", "a"],
    });
    expect(scored).toEqual([["a", "b"]]);
  });

  test("labels from the prior at once and from the knowledge base later", async () => {
    // Only how far the best score stands above the null scores counts.
    const bands: BandParams = {
      ...PARAMS,
      coef: [1, 0, 0, 0, 0],
      intercept: 0,
    };
    const { plugin, started, scored } = setup({ bands });
    // The best score, 5, stands far above the prior: the logit is high.
    expect(await plugin.rerank(input())).toEqual({
      state: "reranked",
      order: ["b", "a"],
      confidence: "low confidence",
    });
    expect(started).toHaveLength(1);
    const [command, jobFile] = started[0] as [string, string];
    expect(command).toBe("nulls");
    expect(JSON.parse(readFileSync(jobFile, "utf8")).probes).toEqual(
      pseudoNulls(input().requirements()),
    );
    // A job in progress is not started twice, and the prior still labels.
    expect((await plugin.rerank(input())) as object).toMatchObject({
      confidence: "low confidence",
    });
    expect(started).toHaveLength(1);
    // Against its own null scores the same best score is low.
    await scoreNullJob(jobFile, async () => async () => [20]);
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

  test("keeps the prior while there are too few pseudo-null scores", async () => {
    // Two close scores once made a far better best score look far from any
    // rule: -3 came out governing and +8 weak.
    const shipped = readBandParams(BAND_PARAMS_FILE) as BandParams;
    const best = { value: 0 };
    const { plugin, started } = setup({
      bands: shipped,
      scorer: async () => async (_, documents) =>
        documents.map((_, at) => best.value - at),
    });
    const labels = async () => {
      const found: (string | undefined)[] = [];
      for (const value of [-3, 8]) {
        best.value = value;
        const result = await plugin.rerank(input());
        found.push(
          result.state === "unavailable" ? undefined : result.confidence,
        );
      }
      return found;
    };
    const fromPrior = await labels();
    expect(fromPrior).toEqual(["weak", "governing"]);
    const jobFile = (started[0] as string[])[1] as string;
    const job = JSON.parse(readFileSync(jobFile, "utf8"));
    writeFileSync(
      jobFile,
      JSON.stringify({ ...job, probes: job.probes.slice(0, 2) }),
    );
    const scores = [-2, -2.1];
    await scoreNullJob(jobFile, async () => async () => [
      scores.shift() as number,
    ]);
    expect(await labels()).toEqual(fromPrior);
    expect(started).toHaveLength(1);
  });

  test("survives a start failure reported after the job folder is gone", async () => {
    const nulls = path.join(modelDirectory({ XDG_CACHE_HOME: cache }), "nulls");
    rmSync(nulls, { recursive: true, force: true });
    let report: ((error: unknown) => void) | undefined;
    const { plugin } = setup({
      bands: PARAMS,
      start: (_, failed) => {
        report = failed;
      },
    });
    await plugin.rerank(input());
    rmSync(nulls, { recursive: true, force: true });
    expect(() => report?.(new Error("spawn ENOENT"))).not.toThrow();
    expect(existsSync(nulls)).toBe(false);
  });

  test("releases the lock and backs off when the worker cannot start", async () => {
    setSystemTime(new Date(1_000_000));
    const nulls = path.join(modelDirectory({ XDG_CACHE_HOME: cache }), "nulls");
    let starts = 0;
    try {
      for (const fails of ["later", "at once"]) {
        rmSync(nulls, { recursive: true, force: true });
        starts = 0;
        setSystemTime(new Date(1_000_000));
        const { plugin } = setup({
          bands: PARAMS,
          start: (_, failed) => {
            starts += 1;
            const error = new Error("spawn ENOENT");
            if (fails === "at once") throw error;
            failed(error);
          },
        });
        await plugin.rerank(input());
        const names = readdirSync(nulls);
        expect(names).toHaveLength(1);
        expect(
          statSync(path.join(nulls, names[0] as string)).mode & 0o777,
        ).toBe(0o600);
        expect(
          JSON.parse(
            readFileSync(path.join(nulls, names[0] as string), "utf8"),
          ),
        ).toEqual({ failedAt: 1_000_000, reason: "Error: spawn ENOENT" });
        setSystemTime(new Date(999_999 + FAILURE_RETRY_MS));
        await plugin.rerank(input());
        expect(starts).toBe(1);
        setSystemTime(new Date(1_000_000 + FAILURE_RETRY_MS));
        await plugin.rerank(input());
        expect(starts).toBe(2);
      }
    } finally {
      setSystemTime();
    }
  });

  test("releases the null job's lock when preparing it fails", async () => {
    const { plugin, started } = setup({ bands: PARAMS });
    const failing = input({
      requirements: () => {
        throw new Error("no corpus");
      },
    });
    expect(await plugin.rerank(failing)).toMatchObject({
      state: "reranked",
      confidence: "governing",
    });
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

describe("the code anchor of an answer", () => {
  /** Every answer lands in the named band. */
  const forced = (intercept: number): BandParams => ({
    ...PARAMS,
    intercept,
  });
  const linked = (id: string, file: string) =>
    input({
      requirements: () => [requirement(id, id, [file])],
      contextPaths: ["./src/a.ts"],
    });

  test("reads named files from the workspace root", async () => {
    const { plugin } = setup({ bands: forced(5) });
    const named = (file: string) =>
      plugin.rerank({ ...linked("a", "src/a.ts"), contextPaths: [file] });
    expect(await named("/repo/src/a.ts")).toMatchObject({
      confidence: "weak",
    });
    for (const file of ["a.ts", "/elsewhere/src/a.ts", "SRC/A.ts"])
      expect(await named(file)).toMatchObject({
        confidence: "low confidence",
      });
  });

  test("ignores the case of a named file on Windows", async () => {
    const { plugin } = setup({ bands: forced(5), platform: "win32-x64" });
    expect(
      await plugin.rerank({
        ...linked("a", "src/a.ts"),
        workspaceRoot: "C:\\repo",
        contextPaths: ["C:\\Repo\\SRC\\A.ts"],
      }),
    ).toMatchObject({ confidence: "weak" });
  });

  test("reads the cards in their new order", async () => {
    // Weak, leaning to governing; "b" leads after reranking.
    const { plugin } = setup({ bands: forced(-0.2) });
    expect(await plugin.rerank(linked("b", "src/a.ts"))).toMatchObject({
      order: ["b", "a"],
      confidence: "governing",
    });
    expect(await plugin.rerank(linked("a", "src/a.ts"))).toMatchObject({
      confidence: "weak",
    });
  });

  test("lifts low confidence for a linked leading card only", async () => {
    const { plugin } = setup({ bands: forced(5) });
    expect(await plugin.rerank(linked("a", "src/a.ts"))).toMatchObject({
      confidence: "weak",
    });
    expect(await plugin.rerank(linked("a", "src/other.ts"))).toMatchObject({
      confidence: "low confidence",
    });
    expect(
      await plugin.rerank({ ...linked("a", "src/a.ts"), contextPaths: [""] }),
    ).toMatchObject({ confidence: "low confidence" });
  });

  test("anchors on edited files beside the named ones, only raising", async () => {
    const { plugin } = setup({ bands: forced(5) });
    const edited = (named: string[] | undefined, ...files: string[]) => {
      const { contextPaths: _, ...base } = linked("a", "src/a.ts");
      return plugin.rerank({
        ...base,
        ...(named ? { contextPaths: named } : {}),
        editedPaths: async () => files,
      });
    };
    expect(await edited(undefined, "src/a.ts")).toMatchObject({
      confidence: "weak",
    });
    expect(await edited(["src/other.ts"], "src/a.ts")).toMatchObject({
      confidence: "weak",
    });
    expect(await edited(["src/a.ts"], "src/other.ts")).toMatchObject({
      confidence: "weak",
    });
    for (const files of [[], ["src/other.ts"], ["a.ts"]])
      expect(await edited(undefined, ...files)).toMatchObject({
        confidence: "low confidence",
      });
  });

  test("labels without edited files a host cannot list", async () => {
    const { plugin } = setup({ bands: forced(5) });
    const answer = await plugin.rerank({
      ...input(),
      editedPaths: () => Promise.reject(new Error("no git")),
    });
    expect(answer).toMatchObject({ confidence: "low confidence" });
  });

  test("reads no requirements when the search names no file", async () => {
    const { plugin } = setup({ bands: forced(5) });
    await plugin.rerank(input());
    let reads = 0;
    await plugin.rerank(
      input({
        requirements: () => {
          reads += 1;
          return [];
        },
      }),
    );
    expect(reads).toBe(0);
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
    const failures: unknown[] = [];
    startWorker(
      { A: "1" },
      ["download", "/d"],
      ((...args: unknown[]) => {
        calls.push(args);
        return {
          on: (event: string, listener: (error: unknown) => void) => {
            events.push(event);
            listener("no such file");
          },
          unref: () => events.push("unref"),
        };
      }) as never,
      (error) => failures.push(error),
    );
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
    expect(failures).toEqual(["no such file"]);
  });
});

describe("the plugin's details", () => {
  const nullsOf = () =>
    path.join(modelDirectory({ XDG_CACHE_HOME: cache }), "nulls");
  const many = Array.from({ length: 20 }, (_, at) =>
    candidate(`c${at}`, 0.03 - at / 100000),
  );

  test("ships its parameters beside the code and asks nothing more", () => {
    expect(BAND_PARAMS_FILE).toEndWith(path.join("assets", "s4-bands.json"));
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
    // The worker finds no model, records that and clears the job and its lock.
    const done = () => {
      const names = readdirSync(nullsOf());
      return names.length === 1 && names[0]?.endsWith(".json") === true;
    };
    for (let at = 0; at < 200 && !done(); at += 1)
      await new Promise((resolve) => setTimeout(resolve, 50));
    const [name] = readdirSync(nullsOf()) as [string];
    expect(done()).toBe(true);
    expect(
      JSON.parse(readFileSync(path.join(nullsOf(), name), "utf8")).reason,
    ).toContain("Cannot find module");
  }, 20000);

  test("writes a private job named after the knowledge base", async () => {
    const { plugin, started } = setup({ bands: PARAMS });
    await plugin.rerank(input());
    const jobFile = (started[0] as string[])[1] as string;
    expect(statSync(jobFile).mode & 0o777).toBe(0o600);
    const job = JSON.parse(readFileSync(jobFile, "utf8"));
    const name = createHash("sha256")
      .update(
        JSON.stringify(["kb-1", MODEL_REVISION, "kibi.cross-area-nulls.v2"]),
      )
      .digest("hex")
      .slice(0, 24);
    expect(path.basename(job.output)).toBe(`${name}.json`);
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
      Array.from({ length: 20 }, (_, at) => `old-${at + 5}.json`).sort(),
    );
  });

  test("prunes no other job's lock, job or working file", async () => {
    mkdirSync(nullsOf(), { recursive: true });
    const others = ["x.json.lock", "x.json.job", "x.json.7.tmp"];
    for (const name of others) {
      writeFileSync(path.join(nullsOf(), name), "");
      utimesSync(path.join(nullsOf(), name), new Date(1), new Date(1));
    }
    for (let at = 0; at < 25; at += 1)
      writeFileSync(path.join(nullsOf(), `new-${at}.json`), "{}");
    await setup({ bands: PARAMS }).plugin.rerank(input());
    const names = readdirSync(nullsOf());
    for (const name of others) expect(names).toContain(name);
    expect(names.filter((name) => name.startsWith("new-"))).toHaveLength(20);
  });

  test("scores only the leading ten without a label", async () => {
    const { plugin, scored } = setup();
    await plugin.rerank(input({ candidates: many }));
    expect(scored.map((batch) => batch.length)).toEqual([10]);
  });

  test("labels with the fifteen leading scores, and none for no card", async () => {
    const { plugin, scored } = setup({ bands: PARAMS });
    await plugin.rerank(input({ candidates: many }));
    expect(scored.map((batch) => batch.length)).toEqual([10, 5]);
    scored.length = 0;
    expect(await plugin.rerank(input({ candidates: [] }))).toEqual({
      state: "kept",
      order: [],
      confidence: "governing",
    });
    expect(scored).toEqual([]);
  });
});

describe("searches that run together or keep failing", () => {
  const nullsOf = () =>
    path.join(modelDirectory({ XDG_CACHE_HOME: cache }), "nulls");
  afterEach(() => {
    jest.useRealTimers();
    setSystemTime();
  });

  test("start one download however many searches need it", async () => {
    setSystemTime(new Date(1_000_000));
    const { plugin, started } = setup({ modelPresent: () => false });
    await Promise.all([1, 2, 3].map(() => plugin.rerank(input())));
    expect(started).toHaveLength(1);
    // A worker that never took its lock is started again after a while.
    setSystemTime(new Date(999_999 + DOWNLOAD_SPAWN_GRACE_MS));
    await plugin.rerank(input());
    expect(started).toHaveLength(1);
    setSystemTime(new Date(1_000_000 + DOWNLOAD_SPAWN_GRACE_MS));
    await plugin.rerank(input());
    expect(started).toHaveLength(2);
  });

  test("leave a question that is too long as it was, unlabelled", async () => {
    let asked = 0;
    const { plugin } = setup({
      bands: PARAMS,
      scorer: async () => async () => {
        asked += 1;
        throw new QueryTooLongError();
      },
    });
    for (const search of [input(), clear])
      expect(await plugin.rerank(search)).toEqual({
        state: "unavailable",
        reason: "query_too_long",
      });
    expect(asked).toBe(2);
  });

  test("keep the prior when the knowledge base gives no pair", async () => {
    const { plugin, started } = setup({ bands: PARAMS });
    let read = 0;
    const lone = input({
      requirements: () => {
        read += 1;
        return [];
      },
    });
    await plugin.rerank(lone);
    await scoreNullJob(
      (started[0] as string[])[1] as string,
      async () => async () => [1],
    );
    for (let at = 0; at < 2; at += 1)
      expect(await plugin.rerank(lone)).toEqual({
        state: "reranked",
        order: ["b", "a"],
        confidence: "governing",
      });
    expect(started).toHaveLength(1);
    expect(read).toBe(1);
  });

  test("do not start a failed null job again before its retry time", async () => {
    setSystemTime(new Date(1_000_000));
    const { plugin, started } = setup({ bands: PARAMS });
    await plugin.rerank(input());
    await expect(
      scoreNullJob((started[0] as string[])[1] as string, async () => {
        throw new Error("broken scorer");
      }),
    ).rejects.toThrow("broken scorer");
    setSystemTime(new Date(999_999 + FAILURE_RETRY_MS));
    expect(await plugin.rerank(input())).toEqual({
      state: "reranked",
      order: ["b", "a"],
      confidence: "governing",
    });
    expect(started).toHaveLength(1);
    setSystemTime(new Date(1_000_000 + FAILURE_RETRY_MS));
    await plugin.rerank(input());
    expect(started).toHaveLength(2);
    expect(readdirSync(nullsOf()).some((name) => name.endsWith(".lock"))).toBe(
      true,
    );
  });

  test("load the model again after a failed load", async () => {
    let loads = 0;
    const { plugin } = setup({
      scorer: async () => {
        loads += 1;
        if (loads === 1) throw new Error("busy disk");
        return async (_, documents) => documents.map(() => 0);
      },
    });
    expect((await plugin.rerank(input())).state).toBe("unavailable");
    expect((await plugin.rerank(input())).state).toBe("reranked");
    expect((await plugin.rerank(input())).state).toBe("reranked");
    expect(loads).toBe(2);
  });

  test("release a model after ten idle minutes", () => {
    expect(IDLE_RELEASE_MS).toBe(600_000);
  });

  test("release a model that has idled and load it on the next use", async () => {
    jest.useFakeTimers();
    let loads = 0;
    let released = 0;
    const { plugin } = setup({
      scorer: async () => {
        loads += 1;
        return Object.assign(
          async (_: string, documents: readonly string[]) =>
            documents.map(() => 0),
          {
            release: async () => {
              released += 1;
            },
          },
        );
      },
    });
    await plugin.rerank(input());
    jest.advanceTimersByTime(IDLE_RELEASE_MS - 1);
    // Scoring starts the idle time over.
    await plugin.rerank(input());
    jest.advanceTimersByTime(IDLE_RELEASE_MS - 1);
    await Promise.resolve();
    expect([loads, released]).toEqual([1, 0]);
    jest.advanceTimersByTime(1);
    await Promise.resolve();
    await Promise.resolve();
    expect(released).toBe(1);
    await plugin.rerank(input());
    expect(loads).toBe(2);
  });

  test("keep a model while it scores, and survive one that cannot be freed", async () => {
    jest.useFakeTimers();
    let finish = () => {};
    let calls = 0;
    let released = 0;
    const { plugin } = setup({
      scorer: async () =>
        Object.assign(
          async (_: string, documents: readonly string[]) => {
            calls += 1;
            if (calls === 2)
              await new Promise<void>((resolve) => {
                finish = resolve;
              });
            return documents.map(() => 0);
          },
          {
            release: async () => {
              released += 1;
              throw new Error("already gone");
            },
          },
        ),
    });
    await plugin.rerank(input());
    const running = plugin.rerank(input());
    while (calls < 2) await Promise.resolve();
    jest.advanceTimersByTime(IDLE_RELEASE_MS * 2);
    await Promise.resolve();
    expect(released).toBe(0);
    finish();
    await running;
    jest.advanceTimersByTime(IDLE_RELEASE_MS);
    await Promise.resolve();
    await Promise.resolve();
    expect(released).toBe(1);
  });

  test("start no idle time while another search still scores", async () => {
    jest.useFakeTimers();
    let finish = () => {};
    let calls = 0;
    let released = 0;
    const { plugin } = setup({
      scorer: async () =>
        Object.assign(
          async (_: string, documents: readonly string[]) => {
            calls += 1;
            if (calls === 1)
              await new Promise<void>((resolve) => {
                finish = resolve;
              });
            return documents.map(() => 0);
          },
          {
            release: async () => {
              released += 1;
            },
          },
        ),
    });
    const running = plugin.rerank(input());
    while (calls < 1) await Promise.resolve();
    await plugin.rerank(input());
    jest.advanceTimersByTime(IDLE_RELEASE_MS * 2);
    await Promise.resolve();
    await Promise.resolve();
    expect(released).toBe(0);
    finish();
    await running;
  });

  test("keep the model loaded after a failed load for its full time", async () => {
    jest.useFakeTimers();
    let loads = 0;
    const { plugin } = setup({
      scorer: async () => {
        loads += 1;
        if (loads === 1) throw new Error("busy disk");
        return async (_, documents) => documents.map(() => 0);
      },
    });
    await plugin.rerank(input());
    jest.advanceTimersByTime(IDLE_RELEASE_MS / 2);
    await plugin.rerank(input());
    // The failed load's own idle time would end here.
    jest.advanceTimersByTime(IDLE_RELEASE_MS / 2);
    await plugin.rerank(input());
    expect(loads).toBe(2);
  });

  test("let the process end while a model idles", async () => {
    const real = globalThis.setTimeout;
    const idle: ReturnType<typeof setTimeout>[] = [];
    const spy = spyOn(globalThis, "setTimeout").mockImplementation(((
      run: () => void,
      delay?: number,
    ) => {
      const timer = real(run, delay);
      if (delay === IDLE_RELEASE_MS) idle.push(timer);
      return timer;
    }) as typeof setTimeout);
    try {
      await setup().plugin.rerank(input());
    } finally {
      spy.mockRestore();
    }
    expect(idle.map((timer) => timer.hasRef())).toEqual([false]);
    for (const timer of idle) clearTimeout(timer);
  });
});
