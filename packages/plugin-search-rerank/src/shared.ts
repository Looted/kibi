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
 * Scoring shared between processes. A host that keeps a process alive can hold
 * the loaded model there, so that each short command does not load it again.
 * The plugin and that process run the same code on the same pinned files, so
 * the scores are the ones the command would have computed itself.
 */

import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  IDLE_RELEASE_MS,
  MAX_LENGTH,
  MAX_QUERY_TOKENS,
  MODEL_REVISION,
  RUNTIME_VERSION,
} from "./config.js";
import {
  type OrtModule,
  QueryTooLongError,
  type Scorer,
  createScorer,
  loadOrt,
} from "./runtime.js";

const packageJson = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

/**
 * A short digest of the code in `directory` (every `.js` or `.ts` file but the
 * declarations, by name and content): two builds under one version differ.
 */
export function buildDigest(directory: string): string {
  const hash = createHash("sha256");
  // Sorted, so the digest does not depend on the directory's order.
  for (const file of readdirSync(directory).sort()) {
    if (!/(?<!\.d)\.[jt]s$/.test(file)) continue;
    const content = readFileSync(path.join(directory, file));
    // Each name and length bounds its file, so no two layouts collide.
    hash.update(`${file}\0${content.byteLength}\0`).update(content);
  }
  return hash.digest("hex").slice(0, 12);
}

/**
 * Everything that can change a score. A process that answers for another one
 * must have the same: one still holding an older model or another build of
 * this plugin is refused.
 */
export const SCORER_IDENTITY = [
  packageJson.version,
  buildDigest(path.dirname(fileURLToPath(import.meta.url))),
  MODEL_REVISION,
  RUNTIME_VERSION,
  MAX_LENGTH,
  MAX_QUERY_TOKENS,
].join("/");

/** One batch for another process to score. */
export type ScoreRequest = Readonly<{
  identity: string;
  modelDirectory: string;
  runtimeDirectory: string;
  query: string;
  documents: readonly string[];
}>;

export type ScoreReply =
  | Readonly<{ scores: number[] }>
  | Readonly<{ tooLong: true }>;

/** Asks the process that keeps the model; rejects when it cannot answer. */
export type SharedScorer = (request: ScoreRequest) => Promise<unknown>;

/** A shared scorer that failed is not asked again for this long. */
export const SHARED_RETRY_MS = 60 * 1000;

/** A model loaded in this process. */
type Loaded = {
  scorer: Promise<Scorer>;
  /** Scoring calls under way. */
  busy: number;
  idle?: ReturnType<typeof setTimeout>;
};

/**
 * One loaded model per key and process, released when it has scored nothing for
 * the idle time. A failed load is not kept, so a later call tries again.
 */
export function createScorerPool(
  load: (key: string) => Promise<Scorer>,
): (
  key: string,
  query: string,
  documents: readonly string[],
) => Promise<number[]> {
  const loaded = new Map<string, Loaded>();
  const modelFor = (key: string): Loaded => {
    const known = loaded.get(key);
    if (known !== undefined) return known;
    const entry: Loaded = { scorer: load(key), busy: 0 };
    loaded.set(key, entry);
    entry.scorer.catch(() => loaded.delete(key));
    return entry;
  };
  const release = (key: string, entry: Loaded) => {
    loaded.delete(key);
    entry.scorer
      .then(
        // rationale: without the optional call a scorer with nothing to release
        // rejects, and the catch below swallows that.
        // Stryker disable next-line OptionalChaining
        (scorer) => scorer.release?.(),
      )
      // Nothing to do about a session that will not be freed.
      .catch(() => {});
  };
  return async (key, query, documents) => {
    const entry = modelFor(key);
    clearTimeout(entry.idle);
    entry.busy += 1;
    try {
      return await (await entry.scorer)(query, documents);
    } finally {
      entry.busy -= 1;
      if (entry.busy === 0 && loaded.get(key) === entry) {
        entry.idle = setTimeout(() => release(key, entry), IDLE_RELEASE_MS);
        entry.idle.unref();
      }
    }
  };
}

/** A key that names both directories of a model. */
const poolKey = (modelDirectory: string, runtimeDirectory: string) =>
  JSON.stringify([modelDirectory, runtimeDirectory]);

/** The finite numbers a reply holds, one per document. */
function scoresOf(reply: unknown, count: number): number[] | undefined {
  // rationale: reading from no reply throws, and the caller falls back on that
  // as it does on a reply without scores.
  // Stryker disable next-line OptionalChaining
  const scores = (reply as { scores?: unknown } | null | undefined)?.scores;
  return Array.isArray(scores) &&
    scores.length === count &&
    scores.every((score) => Number.isFinite(score))
    ? (scores as number[])
    : undefined;
}

/**
 * Score through `shared`, else with `local`: any failure or unreadable answer
 * falls back, and the failed process is left alone for a while.
 */
export function withSharedScorer(
  shared: SharedScorer,
  local: (query: string, documents: readonly string[]) => Promise<number[]>,
  directories: Readonly<{ model: string; runtime: string }>,
  state: { failedAt: number },
): Scorer {
  return async (query, documents) => {
    if (Date.now() - state.failedAt >= SHARED_RETRY_MS) {
      try {
        const reply = await shared({
          identity: SCORER_IDENTITY,
          modelDirectory: directories.model,
          runtimeDirectory: directories.runtime,
          query,
          documents,
        });
        // rationale: as in scoresOf, a null reply falls back either way.
        // Stryker disable next-line OptionalChaining
        if ((reply as { tooLong?: unknown } | null)?.tooLong === true)
          throw new QueryTooLongError();
        const scores = scoresOf(reply, documents.length);
        if (scores !== undefined) return scores;
        state.failedAt = Date.now();
      } catch (error) {
        if (error instanceof QueryTooLongError) throw error;
        state.failedAt = Date.now();
      }
    }
    return local(query, documents);
  };
}

/**
 * The side that keeps the model: it answers only a request of its own identity,
 * and rejects otherwise, so that the asker scores itself.
 */
export function createScoringService(
  options: Readonly<{
    create?: (
      modelDirectory: string,
      runtimeDirectory: string,
    ) => Promise<Scorer>;
  }> = {},
): (request: unknown) => Promise<ScoreReply> {
  const create =
    options.create ??
    ((modelDirectory: string, runtimeDirectory: string) =>
      createScorer(modelDirectory, {
        ort: async () => loadOrt(runtimeDirectory) as OrtModule,
      }));
  const score = createScorerPool((key) => {
    const [modelDirectory, runtimeDirectory] = JSON.parse(key) as string[];
    return create(modelDirectory as string, runtimeDirectory as string);
  });
  return async (request) => {
    const { identity, modelDirectory, runtimeDirectory, query, documents } =
      (request ?? {}) as Partial<ScoreRequest>;
    if (identity !== SCORER_IDENTITY)
      throw new Error("the scorer here is of another build");
    if (
      typeof modelDirectory !== "string" ||
      typeof runtimeDirectory !== "string" ||
      typeof query !== "string" ||
      !Array.isArray(documents) ||
      !documents.every((document) => typeof document === "string")
    )
      throw new Error("the score request is malformed");
    try {
      return {
        scores: await score(
          poolKey(modelDirectory, runtimeDirectory),
          query,
          documents,
        ),
      };
    } catch (error) {
      if (error instanceof QueryTooLongError) return { tooLong: true };
      throw error;
    }
  };
}
