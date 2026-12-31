/**
 * Opt-in: set KIBI_RERANK_MODEL_DIR to a directory holding the pinned model
 * files to compare the shipped scoring with logits of the upstream tokenizer
 * and runtime. The runtime is the one in the user's cache; no test downloads
 * it or the model.
 */
import { describe, expect, test } from "bun:test";

import { isRuntimePresent, runtimeDirectory } from "../src/runtime-store.js";
import { createScorer } from "../src/runtime.js";
import { SCORER_IDENTITY, createScoringService } from "../src/shared.js";
import { isModelPresent } from "../src/store.js";
import fixture from "./fixtures/model.json" with { type: "json" };

const directory = process.env.KIBI_RERANK_MODEL_DIR ?? "";

describe.skipIf(
  directory === "" ||
    !isModelPresent(directory) ||
    !isRuntimePresent(runtimeDirectory(process.env)),
)("the real model", () => {
  test("scores as the upstream pipeline does", async () => {
    const score = await createScorer(directory);
    const logits = await score(fixture.query, fixture.documents);
    logits.forEach((value, at) =>
      expect(value).toBeCloseTo(fixture.logits[at] as number, 3),
    );
  }, 60_000);

  test("is scored to the same bits by the service that keeps it", async () => {
    const own = await (await createScorer(directory))(
      fixture.query,
      fixture.documents,
    );
    const reply = JSON.parse(
      JSON.stringify(
        await createScoringService()({
          identity: SCORER_IDENTITY,
          modelDirectory: directory,
          runtimeDirectory: runtimeDirectory(process.env),
          query: fixture.query,
          documents: fixture.documents,
        }),
      ),
    ) as { scores: number[] };
    expect(reply.scores).toHaveLength(own.length);
    reply.scores.forEach((value, at) =>
      expect(Object.is(value, own[at])).toBe(true),
    );
  }, 60_000);
});
