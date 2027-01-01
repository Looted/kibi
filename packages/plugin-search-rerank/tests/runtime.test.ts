import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { MAX_QUERY_TOKENS } from "../src/config.js";
import { runtimeDirectory } from "../src/runtime-store.js";
import {
  type Encoder,
  type OrtModule,
  QueryTooLongError,
  createScorer,
  encodePairs,
  loadOrt,
} from "../src/runtime.js";
import { installFake } from "./fake-runtime.js";
import { isolateHome } from "./isolate-home.js";

isolateHome();

const tokenizer: Encoder = {
  encode: (query, options) => {
    const ids = [1, query.length, 2];
    if (options) ids.push(options.text_pair.length, 2);
    return { ids, attention_mask: ids.map(() => 1) };
  },
};

function fakeOrt(stride: number) {
  const calls: Array<{ file: string; feeds: Record<string, unknown> }> = [];
  const sessions: Record<string, unknown>[] = [];
  const ort = {
    Tensor: class {
      constructor(
        readonly type: string,
        readonly data: BigInt64Array,
        readonly dims: number[],
      ) {}
    },
    InferenceSession: {
      create: async (file: string, options: Record<string, unknown>) => ({
        options: sessions.push(options),
        inputNames: ["input_ids", "attention_mask", "unknown"],
        outputNames: ["logits"],
        run: async (feeds: Record<string, unknown>) => {
          calls.push({ file: `${file} ${options.intraOpNumThreads}`, feeds });
          const rows = (feeds.input_ids as { dims: number[] })
            .dims[0] as number;
          return {
            logits: {
              data: Float32Array.from({ length: rows * stride }, (_, at) => at),
              dims: stride === 1 ? [rows] : [rows, stride],
            },
          };
        },
      }),
    },
  } as unknown as OrtModule;
  return { ort, calls, sessions };
}

describe("scoring", () => {
  test("cuts long pairs at the end and pads short ones with 0", () => {
    const long: Encoder = {
      encode: (_, options) => {
        const ids = Array.from(
          { length: Number(options?.text_pair) },
          (_, at) => at + 1,
        );
        return {
          ids,
          attention_mask: ids.map(() => 1),
          token_type_ids: ids.map(() => 0),
        };
      },
    };
    const { length, inputs } = encodePairs(long, "q", ["8", "2"], 4);
    expect(length).toBe(4);
    expect(inputs.input_ids).toEqual(
      BigInt64Array.from([1n, 2n, 3n, 4n, 1n, 2n, 0n, 0n]),
    );
    expect(inputs.attention_mask).toEqual(
      BigInt64Array.from([1n, 1n, 1n, 1n, 1n, 1n, 0n, 0n]),
    );
  });

  test("feeds the session's inputs and reads one logit per document", async () => {
    for (const stride of [1, 2]) {
      const { ort, calls, sessions } = fakeOrt(stride);
      const score = await createScorer("/model", {
        ort: async () => ort,
        tokenizer: async () => tokenizer,
      });
      expect(sessions).toEqual([
        {
          executionProviders: ["cpu"],
          intraOpNumThreads: 4,
          interOpNumThreads: 1,
          graphOptimizationLevel: "all",
        },
      ]);
      expect(await score("q", [])).toEqual([]);
      expect(calls).toHaveLength(0);
      expect(await score("q", ["a", "bb"])).toEqual([0, stride]);
      expect(
        (
          (calls[0] as (typeof calls)[number]).feeds.input_ids as {
            type: string;
          }
        ).type,
      ).toBe("int64");
      expect((calls[0] as (typeof calls)[number]).file).toBe(
        "/model/onnx/model_quantized.onnx 4",
      );
      expect(Object.keys((calls[0] as (typeof calls)[number]).feeds)).toEqual([
        "input_ids",
        "attention_mask",
      ]);
    }
  });

  test("refuses a question that leaves the candidates too little room", async () => {
    // One token per character, and three around the question.
    const words: Encoder = {
      encode: (query, options) => {
        const ids = Array.from(
          { length: query.length + 2 + (options ? 2 : 0) },
          () => 1,
        );
        return { ids, attention_mask: ids };
      },
    };
    const { ort, calls } = fakeOrt(1);
    const score = await createScorer("/model", {
      ort: async () => ort,
      tokenizer: async () => words,
    });
    const limit = MAX_QUERY_TOKENS - 2;
    expect(await score("q".repeat(limit), ["a"])).toEqual([0]);
    const refused = score("q".repeat(limit + 1), ["a"]);
    await expect(refused).rejects.toThrow(QueryTooLongError);
    await expect(refused).rejects.toThrow("query_too_long");
    expect(await score("q".repeat(200), [])).toEqual([]);
    expect(calls).toHaveLength(1);
  });

  test("releases its session", async () => {
    let released = 0;
    const ort = {
      InferenceSession: {
        create: async () => ({
          release: async () => {
            released += 1;
          },
        }),
      },
    } as unknown as OrtModule;
    const score = await createScorer("/model", {
      ort: async () => ort,
      tokenizer: async () => tokenizer,
    });
    await score.release?.();
    expect(released).toBe(1);
    // A runtime without release is left to the collector.
    const without = await createScorer("/model", {
      ort: async () => fakeOrt(1).ort,
      tokenizer: async () => tokenizer,
    });
    await expect(without.release?.()).resolves.toBeUndefined();
  });

  test("reads the tokenizer from the model directory", async () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "rerank-tok-"));
    writeFileSync(
      path.join(directory, "tokenizer.json"),
      JSON.stringify({
        added_tokens: [],
        decoder: null,
        normalizer: null,
        post_processor: null,
        pre_tokenizer: { type: "Whitespace" },
        model: {
          type: "WordLevel",
          vocab: { "[UNK]": 0, q: 1, doc: 2 },
          unk_token: "[UNK]",
        },
      }),
    );
    writeFileSync(path.join(directory, "tokenizer_config.json"), "{}");
    const { ort, calls } = fakeOrt(1);
    const score = await createScorer(directory, { ort: async () => ort });
    await score("q", ["doc"]);
    expect(
      (
        (calls[0] as (typeof calls)[number]).feeds.input_ids as {
          data: BigInt64Array;
        }
      ).data,
    ).toEqual(BigInt64Array.from([1n, 2n]));
    rmSync(directory, { recursive: true, force: true });
  });

  test("loads the runtime from the user's cache by default", async () => {
    const cache = mkdtempSync(path.join(os.tmpdir(), "rerank-ort-"));
    const before = process.env.XDG_CACHE_HOME;
    process.env.XDG_CACHE_HOME = cache;
    try {
      await expect(createScorer("/no/model")).rejects.toThrow("Cannot find");
      const directory = runtimeDirectory(process.env);
      installFake(
        directory,
        undefined,
        "exports.InferenceSession = { create: async (file) => { throw new Error(`cached ${file}`); } };",
      );
      expect(loadOrt(directory).InferenceSession).toBeDefined();
      await expect(
        createScorer("/model", { tokenizer: async () => tokenizer }),
      ).rejects.toThrow("cached /model/onnx/model_quantized.onnx");
    } finally {
      if (before === undefined)
        Reflect.deleteProperty(process.env, "XDG_CACHE_HOME");
      else process.env.XDG_CACHE_HOME = before;
      rmSync(cache, { recursive: true, force: true });
    }
  });
});
