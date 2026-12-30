/**
 * Opt-in: set KIBI_RERANK_MODEL_DIR to a directory holding the pinned model
 * files to compare the shipped scoring with logits of the upstream tokenizer
 * and runtime. No test downloads the model.
 */
import { describe, expect, test } from "bun:test";

import { createScorer } from "../src/runtime.js";
import { isModelPresent } from "../src/store.js";
import fixture from "./fixtures/model.json" with { type: "json" };

const directory = process.env.KIBI_RERANK_MODEL_DIR ?? "";

describe.skipIf(directory === "" || !isModelPresent(directory))(
  "the real model",
  () => {
    test("scores as the upstream pipeline does", async () => {
      const score = await createScorer(directory);
      const logits = await score(fixture.query, fixture.documents);
      logits.forEach((value, at) =>
        expect(value).toBeCloseTo(fixture.logits[at] as number, 3),
      );
    }, 60_000);
  },
);
