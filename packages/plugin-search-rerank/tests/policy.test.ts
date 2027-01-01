import { describe, expect, test } from "bun:test";

import type { SearchRerankCandidate } from "@getkibi/plugin-sdk";

import { bandScores, isClear, leading, rerankOrder } from "../src/policy.js";
import cases from "./fixtures/fusion.json" with { type: "json" };

const candidate = (
  id: string,
  score: number,
  coverage: number,
  extra: Partial<SearchRerankCandidate> = {},
): SearchRerankCandidate => ({
  id,
  text: id,
  score,
  coverage,
  scope: "in",
  nearFile: false,
  superseded: false,
  ...extra,
});

describe("the gate and fusion", () => {
  test("orders synthetic candidates as the evaluated implementation did", () => {
    for (const fixture of cases) {
      const candidates = fixture.candidates.map((c) =>
        candidate(c.id, c.score, c.coverage, {
          scope: c.scope as SearchRerankCandidate["scope"],
          nearFile: c.nearFile,
          superseded: c.superseded,
        }),
      );
      expect(isClear(candidates)).toBe(fixture.clear);
      expect(
        fixture.clear
          ? candidates.map((c) => c.id)
          : rerankOrder(candidates, fixture.logits),
      ).toEqual(fixture.order);
    }
  });

  test("keeps a first stage that leads by the margin and covers the question", () => {
    expect(
      isClear([candidate("a", 0.03, 0.6), candidate("b", 0.0293, 0)]),
    ).toBe(true);
    expect(isClear([candidate("a", 0.03, 0.59), candidate("b", 0.02, 0)])).toBe(
      false,
    );
    expect(
      isClear([candidate("a", 0.03, 0.9), candidate("b", 0.0299, 0)]),
    ).toBe(false);
    expect(isClear([candidate("a", 0.03, 0.7)])).toBe(true);
    expect(isClear([])).toBe(true);
  });

  test("asks less of a candidate near the files in play", () => {
    const near = [
      candidate("a", 0.0304, 0.5, { nearFile: true }),
      candidate("b", 0.0299, 0),
    ];
    expect(isClear(near)).toBe(true);
    expect(
      isClear([candidate("a", 0.0304, 0.5), near[1] as (typeof near)[number]]),
    ).toBe(false);
  });

  test("leaves candidates past the tenth in place and breaks ties by rank", () => {
    const many = Array.from({ length: 12 }, (_, at) =>
      candidate(`d${at}`, 0.03, 0.1),
    );
    expect(leading(many)).toHaveLength(10);
    const order = rerankOrder(many, Array(10).fill(0));
    expect(order.slice(10)).toEqual(["d10", "d11"]);
    expect(order[0]).toBe("d0");
  });

  test("penalizes a candidate of another scope", () => {
    const order = rerankOrder(
      [
        candidate("a", 0.03, 0.1, { scope: "other" }),
        candidate("b", 0.03, 0.1),
      ],
      [0, 0],
    );
    expect(order).toEqual(["b", "a"]);
  });
});

describe("the scores a confidence label reads", () => {
  const documents = Array.from({ length: 20 }, (_, at) => String(at));
  const batches: string[][] = [];
  const score = async (_query: string, texts: string[]) => {
    batches.push(texts);
    return texts.map(Number);
  };

  test("are the first fifteen, the leading ten in their own batch", async () => {
    batches.length = 0;
    expect(await bandScores(score, "q", documents)).toEqual(
      documents.slice(0, 15).map(Number),
    );
    expect(batches.map((batch) => batch.length)).toEqual([10, 5]);
  });

  test("reuse the leading scores and score nothing that is not there", async () => {
    batches.length = 0;
    expect(await bandScores(score, "q", documents, [9])).toEqual([
      9, 10, 11, 12, 13, 14,
    ]);
    expect(await bandScores(score, "q", [])).toEqual([]);
    expect(await bandScores(score, "q", ["1"])).toEqual([1]);
    expect(batches.map((batch) => batch.length)).toEqual([5, 1]);
  });
});

describe("the clear gate's boundaries", () => {
  /** Scores whose first leads by exactly `margin`, at the scores' precision. */
  const scores = (margin: number) => {
    for (let top = 1000; top < 1_000_000; top += 1) {
      const first = top / 1_000_000;
      const second = Math.round(top * (1 - margin)) / 1_000_000;
      if ((first - second) / first === margin) return [first, second] as const;
    }
    throw new Error("no such scores");
  };
  const pair = (margin: number, coverage: number, nearFile: boolean) => {
    const [first, second] = scores(margin);
    return [
      { ...candidate("a", first, coverage), nearFile },
      candidate("b", second, 0),
    ];
  };

  test("counts the margin and coverage themselves as enough", () => {
    expect(isClear(pair(0.02, 0.6, false))).toBe(true);
    expect(isClear(pair(0.015, 0.5, true))).toBe(true);
    expect(isClear(pair(0.015, 0.5, false))).toBe(false);
    expect(isClear(pair(0.014, 0.9, true))).toBe(false);
    expect(isClear(pair(0.016, 0.49, true))).toBe(false);
  });
});

describe("a card found by meaning", () => {
  const LOGIT = 0.70858;
  const RELATIVE = 0.77929;
  const RECIPROCAL = 0.76365;
  const COVERAGE = 0.053;

  /**
   * The logit the first card needs to stay ahead of "m", the second: the
   * difference of their other signals over the logit's weight.
   */
  function lead(
    extra: Partial<SearchRerankCandidate>,
    covered = 0.1,
    score = 0.003,
  ): number {
    const cards = [
      candidate("d0", 0.03, covered),
      candidate("m", score, 0.1, extra),
    ];
    let [low, high] = [-5, 5];
    for (let step = 0; step < 60; step += 1) {
      const middle = (low + high) / 2;
      if (rerankOrder(cards, [middle, 0])[0] === "m") low = middle;
      else high = middle;
    }
    return low;
  }
  /** That logit for "m" with this relative score and reciprocal rank. */
  const expected = (
    relative: number,
    reciprocal: number,
    covered = 0.1,
    own = 0.1,
  ) =>
    (RELATIVE * (relative - 1) +
      COVERAGE * (own - covered) +
      RECIPROCAL * (reciprocal - 0.5)) /
    LOGIT;
  /** What the first stage alone gives "m". */
  const plain = expected(0.1, 1 / 3);
  const vector = { rank: 1, factor: 1 };
  const equivalent = (rank: number, factor: number) => factor / (60 + rank);

  test("stands on its place in the meaning ranking", () => {
    expect(lead({})).toBeCloseTo(plain, 5);
    expect(lead({ vector })).toBeCloseTo(plain, 5);
    expect(lead({ injected: true })).toBeCloseTo(plain, 5);
    const scale = 0.95;
    const boosted = expected((scale * equivalent(1, 1)) / 0.03, scale / 2);
    expect(lead({ vector, injected: true })).toBeCloseTo(boosted, 5);
    expect(lead({ vector, coverage: 0 })).toBeCloseTo(
      expected((scale * equivalent(1, 1)) / 0.03, scale / 2, 0.1, 0),
      5,
    );
  });

  test("counts for less the more the first card covers the question", () => {
    for (const [covered, scale] of [
      [0, 1],
      [0.6, 0.7],
      [1, 0.5],
    ] as const)
      expect(lead({ vector, injected: true }, covered)).toBeCloseTo(
        expected(
          (scale * equivalent(1, 1)) / 0.03,
          Math.max(1 / 3, scale / 2),
          covered,
        ),
        5,
      );
    // Never less than half.
    expect(lead({ vector, injected: true }, 2)).toBeCloseTo(
      expected((0.5 * equivalent(1, 1)) / 0.03, 1 / 3, 2),
      5,
    );
  });

  test("counts for less with a later rank or a smaller factor", () => {
    const at = (rank: number, factor: number) =>
      lead({ vector: { rank, factor }, injected: true }, 0);
    expect(at(8, 1)).toBeCloseTo(
      expected(equivalent(8, 1) / 0.03, 1 / 3, 0),
      5,
    );
    expect(at(1, 0.5)).toBeCloseTo(
      expected(equivalent(1, 0.5) / 0.03, 0.5, 0),
      5,
    );
  });

  test("orders nothing when there is nothing", () => {
    expect(rerankOrder([], [])).toEqual([]);
  });

  test("never loses what the first stage gave it, nor passes the best score", () => {
    const late = { vector: { rank: 50, factor: 0.5 }, injected: true };
    expect(lead(late, 0.1, 0.03)).toBeCloseTo(
      expected(1, Math.max(1 / 3, 0.95 / 51), 0.1),
      5,
    );
    // With no first-stage score at all the ratio is capped at one.
    const empty = [
      candidate("d0", 0, 0),
      candidate("m", 0, 0, { vector, injected: true }),
    ];
    expect(rerankOrder(empty, [0, 0])).toEqual(["m", "d0"]);
  });
});
