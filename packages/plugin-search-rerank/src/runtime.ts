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
 * Scoring with the model: the native ONNX runtime, loaded from the user's
 * cache, and the tokenizer, both only when a search needs them.
 */

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

import { MAX_LENGTH, MAX_QUERY_TOKENS, MODEL_FILES } from "./config.js";
import { runtimeDirectory, runtimeEntry } from "./runtime-store.js";

/** Scores each document against the query; one logit per document. */
export type Scorer = ((
  query: string,
  documents: readonly string[],
) => Promise<number[]>) & {
  /** Frees the loaded model; the scorer is not used afterwards. */
  release?: () => Promise<void>;
};

/** The question is too long for any candidate to be scored against it. */
export class QueryTooLongError extends Error {
  constructor() {
    super("query_too_long");
  }
}

export type Encoder = Readonly<{
  encode(
    text: string,
    options?: { text_pair: string },
  ): { ids: number[]; attention_mask: number[]; token_type_ids?: number[] };
}>;

/** The parts of onnxruntime-node the scorer uses. */
export type OrtModule = Readonly<{
  Tensor: new (type: "int64", data: BigInt64Array, dims: number[]) => unknown;
  InferenceSession: {
    create(
      file: string,
      options: Record<string, unknown>,
    ): Promise<{
      inputNames: readonly string[];
      outputNames: readonly string[];
      run(
        feeds: Record<string, unknown>,
      ): Promise<Record<string, { data: unknown; dims: readonly number[] }>>;
      release?(): Promise<void>;
    }>;
  };
}>;

/**
 * One padded batch of (query, document) pairs. A pair longer than `maxLength`
 * is cut at its end, as the evaluated pipeline cut it; shorter pairs are
 * padded with the pad id 0 to the longest one.
 */
export function encodePairs(
  tokenizer: Encoder,
  query: string,
  documents: readonly string[],
  maxLength = MAX_LENGTH,
): { length: number; inputs: Record<string, BigInt64Array> } {
  const pairs = documents.map((document) =>
    tokenizer.encode(query, { text_pair: document }),
  );
  const length = Math.max(
    ...pairs.map((pair) => Math.min(pair.ids.length, maxLength)),
  );
  const batch = (read: (pair: (typeof pairs)[number]) => number[]) => {
    const out = new BigInt64Array(documents.length * length);
    pairs.forEach((pair, row) => {
      read(pair)
        .slice(0, length)
        .forEach((value, at) => {
          out[row * length + at] = BigInt(value);
        });
    });
    return out;
  };
  return {
    length,
    inputs: {
      input_ids: batch((pair) => pair.ids),
      attention_mask: batch((pair) => pair.attention_mask),
      token_type_ids: batch((pair) => pair.token_type_ids ?? []),
    },
  };
}

/** The installed native runtime, or an error that says why it cannot load. */
export function loadOrt(directory: string): OrtModule {
  return createRequire(import.meta.url)(runtimeEntry(directory)) as OrtModule;
}

async function loadTokenizer(directory: string): Promise<Encoder> {
  const { Tokenizer } = await import("@huggingface/tokenizers");
  const read = (name: string) =>
    JSON.parse(readFileSync(path.join(directory, name)).toString());
  return new Tokenizer(
    read("tokenizer.json"),
    read("tokenizer_config.json"),
  ) as unknown as Encoder;
}

export async function createScorer(
  directory: string,
  parts: Readonly<{
    ort?: () => Promise<OrtModule>;
    tokenizer?: (directory: string) => Promise<Encoder>;
  }> = {},
): Promise<Scorer> {
  const ort = parts.ort
    ? await parts.ort()
    : loadOrt(runtimeDirectory(process.env));
  const tokenizer = await (parts.tokenizer ?? loadTokenizer)(directory);
  const session = await ort.InferenceSession.create(
    path.join(directory, (MODEL_FILES[0] as { path: string }).path),
    {
      executionProviders: ["cpu"],
      intraOpNumThreads: 4,
      interOpNumThreads: 1,
      graphOptimizationLevel: "all",
    },
  );
  const score: Scorer = async (query, documents) => {
    if (documents.length === 0) return [];
    if (tokenizer.encode(query).ids.length > MAX_QUERY_TOKENS)
      throw new QueryTooLongError();
    const { length, inputs } = encodePairs(tokenizer, query, documents);
    const feeds: Record<string, unknown> = {};
    for (const name of session.inputNames) {
      const data = inputs[name];
      if (data)
        feeds[name] = new ort.Tensor("int64", data, [documents.length, length]);
    }
    const output = await session.run(feeds);
    const logits = output[session.outputNames[0] as string] as {
      data: ArrayLike<number>;
      dims: readonly number[];
    };
    const stride = logits.dims.length >= 2 ? (logits.dims[1] as number) : 1;
    return documents.map((_, row) => logits.data[row * stride] as number);
  };
  score.release = async () => session.release?.();
  return score;
}
