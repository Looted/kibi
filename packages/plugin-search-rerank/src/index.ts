/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * kibi.search-rerank.v1 — a cross-encoder reorders the leading decision cards
 * of kb_search when the first stage is not clear. It is on wherever the native
 * ONNX runtime has a build; the first search starts the download of that runtime
 * and the model into the user's cache and answers as before.
 */

import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  KIBI_PLUGIN_API_VERSION,
  type SearchRerankCandidate,
  type SearchRerankInput,
  type SearchRerankResult,
  type SearchRerankStatus,
  type SearchRerankV1,
  defineKibiPlugin,
} from "@getkibi/plugin-sdk";

import {
  type BandParams,
  type NullStats,
  bandOf,
  nullStats,
  readBandParams,
} from "./bands.js";
import {
  BAND_CANDIDATES,
  MODEL_LABEL,
  MODEL_REVISION,
  RERANK_TOP_K,
} from "./config.js";
import { bandScores, isClear, rerankOrder } from "./policy.js";
import {
  HOST_PLATFORM,
  isRuntimePresent,
  runtimeDirectory,
  unsupportedPlatform,
} from "./runtime-store.js";
import {
  type OrtModule,
  type Scorer,
  createScorer,
  loadOrt,
} from "./runtime.js";
import {
  DOWNLOAD_LOCK,
  acquireLock,
  isLocked,
  isModelPresent,
  modelDirectory,
  recentFailure,
} from "./store.js";
import type { NullJob } from "./worker.js";

export * from "./bands.js";
export * from "./config.js";
export * from "./policy.js";
export * from "./runtime-store.js";
export * from "./runtime.js";
export * from "./store.js";

const packageJson = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

/** `0` turns the reranker off, `1` also turns it on in CI and test runs. */
export const SEARCH_RERANK_ENV = "KIBI_SEARCH_RERANK";

/** The file the fitted confidence parameters ship in. */
export const BAND_PARAMS_FILE = fileURLToPath(
  new URL("../assets/a1-bands.json", import.meta.url),
);

/** Null probe results kept, newest first. */
const KEPT_NULL_FILES = 20;

type Env = Readonly<Record<string, string | undefined>>;

export type SearchRerankOptions = Readonly<{
  env?: Env;
  /** The confidence parameters; `null` gives no label. */
  bands?: BandParams | null;
  /** The files a complete model has. */
  modelPresent?: (directory: string) => boolean;
  scorer?: (directory: string) => Promise<Scorer>;
  /** The files an installed runtime has. */
  runtimePresent?: (directory: string) => boolean;
  /** Loads the native runtime from its directory. */
  runtime?: (directory: string) => unknown;
  /** Such as `linux-x64`. */
  platform?: string;
  /** Starts the detached worker. */
  start?: (args: readonly string[]) => void;
}>;

const flag = (value: string | undefined) =>
  String(value ?? "")
    .trim()
    .toLowerCase();
const OFF = ["0", "false", "no", "off"];
const ON = ["1", "true", "yes", "on"];

// The lists @getkibi/agent-core reads. The plugin depends only on the plugin SDK
// and agent-core on neither, so they are copied; a test fails if they differ.
/** Variables CI providers set; any non-false value marks a CI run. */
const CI_ENV_KEYS = [
  "CI",
  "CONTINUOUS_INTEGRATION",
  "GITHUB_ACTIONS",
  "GITLAB_CI",
  "BUILDKITE",
  "CIRCLECI",
  "TRAVIS",
  "TF_BUILD",
  "JENKINS_URL",
  "TEAMCITY_VERSION",
  "BITBUCKET_BUILD_NUMBER",
  "CODEBUILD_BUILD_ID",
  "DRONE",
  "APPVEYOR",
  "SEMAPHORE",
  "BUILDKITE_BUILD_ID",
  "CF_BUILD_ID",
  "HEROKU_TEST_RUN_ID",
] as const;

/** Variables test runners set for the code under test (`NAME=value` must match). */
const TEST_ENV_KEYS = [
  "NODE_ENV=test",
  "JEST_WORKER_ID",
  "VITEST",
  "VITEST_WORKER_ID",
  "NODE_TEST_CONTEXT",
] as const;

function isSet(env: Env, keys: readonly string[]): boolean {
  return keys.some((key) => {
    const [name, expected] = key.split("=") as [string, string | undefined];
    const value = flag(env[name]);
    return expected === undefined
      ? value !== "" && !OFF.includes(value)
      : value === expected;
  });
}

/** Why the reranker is off here, or undefined when it runs. */
export function rerankOffReason(env: Env): string | undefined {
  const setting = flag(env[SEARCH_RERANK_ENV]);
  if (OFF.includes(setting)) return `${SEARCH_RERANK_ENV}=${setting}`;
  if (!ON.includes(setting) && isSet(env, TEST_ENV_KEYS))
    return "test environment";
  return undefined;
}

/**
 * Whether a search may start the model download. CI runs never fetch it, so
 * their answers do not depend on when a download ends.
 */
export function mayDownload(env: Env): boolean {
  return ON.includes(flag(env[SEARCH_RERANK_ENV])) || !isSet(env, CI_ENV_KEYS);
}

export function startWorker(
  env: Env,
  args: readonly string[],
  run: typeof spawn = spawn,
): void {
  const module = fileURLToPath(import.meta.url);
  const worker = path.join(
    path.dirname(module),
    `worker${path.extname(module)}`,
  );
  const child = run(process.execPath, [worker, ...args], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
    // Node reads the proxy variables only when asked to.
    env: { ...env, NODE_USE_ENV_PROXY: "1" },
  });
  child.on("error", () => {});
  child.unref();
}

function digest(value: unknown): string {
  return createHash("sha256")
    .update(JSON.stringify(value))
    .digest("hex")
    .slice(0, 24);
}

function readNullStats(file: string): NullStats | undefined {
  try {
    const { values } = JSON.parse(readFileSync(file).toString()) as {
      values: number[];
    };
    return nullStats(values);
  } catch {
    // No result yet, or a damaged one.
  }
  return undefined;
}

function prune(directory: string): void {
  const files = readdirSync(directory)
    .map((name) => path.join(directory, name))
    .map((file) => ({ file, at: statSync(file).mtimeMs }))
    .sort((a, b) => b.at - a.at);
  for (const { file } of files.slice(KEPT_NULL_FILES)) unlinkSync(file);
}

export function createSearchRerank(
  options: SearchRerankOptions = {},
): SearchRerankV1 {
  const env = options.env ?? process.env;
  const present = options.modelPresent ?? isModelPresent;
  const platform = options.platform ?? HOST_PLATFORM;
  const installed =
    options.runtimePresent ??
    ((directory: string) => isRuntimePresent(directory, platform));
  const runtime = runtimeDirectory(env, platform);
  const load = options.runtime ?? loadOrt;
  const start =
    options.start ?? ((args: readonly string[]) => startWorker(env, args));
  const bands =
    options.bands === undefined
      ? readBandParams(BAND_PARAMS_FILE)
      : (options.bands ?? undefined);
  // One session per model directory and process; a load failure is kept.
  const scorers = new Map<string, Promise<Scorer>>();
  const scorerFor = (directory: string) => {
    let scorer = scorers.get(directory);
    if (scorer === undefined) {
      scorer = options.scorer
        ? options.scorer(directory)
        : createScorer(directory, {
            ort: async () => load(runtime) as OrtModule,
          });
      scorers.set(directory, scorer);
    }
    return scorer;
  };

  /** The null statistics of this knowledge base, or a job that computes them. */
  const statsFor = async (
    directory: string,
    params: BandParams,
    input: SearchRerankInput,
  ): Promise<NullStats | undefined> => {
    const nulls = path.join(directory, "nulls");
    const output = path.join(
      nulls,
      `${digest([input.corpusFingerprint, MODEL_REVISION, params.probes])}.json`,
    );
    const stats = readNullStats(output);
    if (stats !== undefined) return stats;
    const lock = `${output}.lock`;
    if (!acquireLock(lock)) return undefined;
    try {
      const probes: NullJob["probes"][number][] = [];
      for (const query of params.probes)
        probes.push({
          query,
          documents: (await input.candidatesFor(query))
            .slice(0, BAND_CANDIDATES)
            .map((candidate) => candidate.text),
        });
      mkdirSync(nulls, { recursive: true, mode: 0o700 });
      prune(nulls);
      const jobFile = `${output}.job`;
      writeFileSync(
        jobFile,
        JSON.stringify({
          modelDirectory: directory,
          output,
          lock,
          probes,
        } satisfies NullJob),
        { mode: 0o600 },
      );
      start(["nulls", jobFile]);
    } catch {
      // rationale: the lock was just taken, so force changes nothing.
      // Stryker disable next-line BooleanLiteral,ObjectLiteral
      rmSync(lock, { force: true });
    }
    return undefined;
  };

  return {
    id: "kibi-plugin-search-rerank.mxbai-rerank-xsmall-v1",
    model: MODEL_LABEL,
    async rerank(input: SearchRerankInput): Promise<SearchRerankResult> {
      const off = rerankOffReason(env);
      if (off !== undefined) return { state: "unavailable", reason: off };
      const unsupported = unsupportedPlatform(platform);
      if (unsupported !== undefined)
        return { state: "unavailable", reason: unsupported };
      const directory = modelDirectory(env);
      const hasRuntime = installed(runtime);
      if (!hasRuntime || !present(directory)) {
        if (
          mayDownload(env) &&
          recentFailure(directory) === undefined &&
          !isLocked(path.join(directory, DOWNLOAD_LOCK))
        )
          start(["download", directory, runtime]);
        const missing = hasRuntime ? "model" : "ONNX runtime";
        return {
          state: "unavailable",
          reason: `the ${missing} is not downloaded`,
        };
      }
      const candidates = input.candidates;
      const clear = isClear(candidates);
      const stats =
        bands === undefined
          ? undefined
          : await statsFor(directory, bands, input);
      const order = candidates.map((candidate) => candidate.id);
      if (clear && stats === undefined) return { state: "kept", order };
      let logits: number[] = [];
      // rationale: the value is read only after it was replaced.
      // Stryker disable next-line ArrayDeclaration
      let labelled: number[] = [];
      try {
        const documents = candidates.map((c: SearchRerankCandidate) => c.text);
        const score: Scorer = async (query, texts) =>
          (await scorerFor(directory))(query, texts);
        if (documents.length > 0)
          logits = await score(input.query, documents.slice(0, RERANK_TOP_K));
        if (stats !== undefined)
          labelled = await bandScores(score, input.query, documents, logits);
      } catch (error) {
        return { state: "unavailable", reason: String(error) };
      }
      return {
        state: clear ? "kept" : "reranked",
        order: clear ? order : rerankOrder(candidates, logits),
        ...(bands && stats
          ? { confidence: bandOf(labelled, stats, bands) }
          : {}),
      };
    },
    async status(): Promise<SearchRerankStatus> {
      const off = rerankOffReason(env);
      if (off !== undefined) return { state: "disabled", detail: off };
      const unsupported = unsupportedPlatform(platform);
      if (unsupported !== undefined)
        return { state: "runtime-unavailable", detail: unsupported };
      const directory = modelDirectory(env);
      const hasRuntime = installed(runtime);
      if (hasRuntime) {
        try {
          load(runtime);
        } catch (error) {
          return { state: "runtime-unavailable", detail: String(error) };
        }
        if (present(directory)) return { state: "ready", detail: directory };
      }
      if (isLocked(path.join(directory, DOWNLOAD_LOCK)))
        return { state: "downloading", detail: directory };
      return {
        state: hasRuntime ? "model-missing" : "runtime-missing",
        detail: recentFailure(directory) ?? "the first search downloads it",
      };
    },
  };
}

/** Cross-encoder reranking of every kb_search, on by default. */
export const kibiPlugin = defineKibiPlugin({
  apiVersion: KIBI_PLUGIN_API_VERSION,
  id: "kibi-plugin-search-rerank",
  version: packageJson.version,
  permissions: { network: true, metered: false, secrets: [] },
  capabilities: { searchRerank: createSearchRerank() },
});

export default kibiPlugin;
