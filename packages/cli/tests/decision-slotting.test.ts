// executable_for TEST-search-meaning-window
import { describe, expect, test } from "bun:test";

import type { RetrievalIndex } from "@getkibi/agent-core/retrieval";

import {
  CONTESTED_COVERAGE,
  CONTESTING_SCORE,
  INJECTED_CARDS,
  KEPT_CARDS,
  MEANING_CANDIDATES,
  type MeaningHit,
  type RankedCard,
  UNCONTESTED_CARDS,
  WINDOW,
  meaningOrder,
  slot,
} from "../src/decision-slotting.js";

type Card = RetrievalIndex["cards"][number];
const card = (id: string, extra: Partial<Card> = {}): Card => ({
  id,
  type: "req",
  title: id,
  statement: id,
  status: "open",
  firm: false,
  files: [],
  symbols: [],
  scope: "in",
  scopeReason: "here",
  ...extra,
});

const ranked = (
  count: number,
  extra: Record<number, Partial<RankedCard>> = {},
): RankedCard[] =>
  Array.from({ length: count }, (_, at) => ({
    id: `r${at}`,
    folded: [],
    coverage: 0.1,
    ...extra[at],
  }));

const hit = (id: string, score = 0.5): MeaningHit => ({
  id,
  score,
  rank: 1,
  factor: 1,
});
const hits = (...ids: string[]) => ids.map((id) => hit(id));

describe("the meaning ranking's order", () => {
  test("leaves out decisions that cannot govern", () => {
    const cards = [
      card("ok"),
      card("elsewhere", { scope: "other" }),
      card("replaced", { supersededBy: "ok" }),
      card("gone", { status: "retired" }),
      card("adr", { type: "adr" }),
    ];
    const scores = cards.map(() => 0.5);
    expect(meaningOrder(cards, scores, ["req"]).map((h) => h.id)).toEqual([
      "ok",
    ]);
    expect(meaningOrder(cards, scores, undefined).map((h) => h.id)).toEqual([
      "adr",
      "ok",
    ]);
  });

  test("demotes a distant or closed one, breaks ties by id and keeps the raw score", () => {
    const cards = [
      card("b-unscoped", { scope: "unscoped" }),
      card("a-tie"),
      card("far", { scope: "distant" }),
      card("done", { status: "closed" }),
      card("none"),
    ];
    const order = meaningOrder(cards, [0.5, 0.5, 0.9, 0.62], undefined);
    expect(order.map((h) => [h.id, h.score, h.rank, h.factor])).toEqual([
      ["a-tie", 0.5, 1, 1],
      ["b-unscoped", 0.5, 2, 0.85],
      ["done", 0.62, 3, 0.75],
      ["far", 0.9, 4, 0.5],
      ["none", 0, 5, 1],
    ]);
  });
});

describe("the leading window", () => {
  test("holds the recorded limits", () => {
    expect([WINDOW, KEPT_CARDS, INJECTED_CARDS, MEANING_CANDIDATES]).toEqual([
      10, 7, 3, 8,
    ]);
    expect([CONTESTING_SCORE, CONTESTED_COVERAGE, UNCONTESTED_CARDS]).toEqual([
      0.25, 0.85, 3,
    ]);
  });

  test("keeps seven cards, then three by meaning", () => {
    const { order, injected } = slot(ranked(10), hits("m1", "m2", "m3", "m4"));
    expect(order).toEqual([
      ...["r0", "r1", "r2", "r3", "r4", "r5", "r6"],
      ...["m1", "m2", "m3"],
    ]);
    expect([...injected]).toEqual(["m1", "m2", "m3"]);
  });

  test("skips decisions a kept card shows and fills up from the next cards", () => {
    const { order, injected } = slot(
      ranked(12, { 2: { folded: ["twin"] }, 7: { folded: ["deep"] } }),
      hits("r0", "twin", "r8", "deep"),
    );
    expect(order.slice(7)).toEqual(["r8", "deep", "r7"]);
    expect([...injected]).toEqual(["r8", "deep"]);
  });

  test("takes only from the first eight meaning places, and none below zero", () => {
    const first = ranked(8).map((c) => c.id);
    expect(
      slot(ranked(8), hits(...first.slice(0, 7), "m8", "m9")).order,
    ).toEqual([...first.slice(0, 7), "m8", "r7"]);
    expect(slot(ranked(2), [hit("zero", 0), hit("below", -0.1)]).order).toEqual(
      ["r0", "r1", "zero"],
    );
    expect(slot([], hits("m1")).order).toEqual(["m1"]);
    expect(slot(ranked(2), []).order).toEqual(["r0", "r1"]);
  });

  test("disputes a clear answer only for a close decision it does not lead with", () => {
    const cards = ranked(5, { 2: { folded: ["folded"] } });
    const contested = (lead: MeaningHit, ranking = cards) =>
      slot(ranking, [lead]).contested;
    expect(contested(hit("m1", 0.25))).toBe(true);
    expect(contested(hit("m1", 0.2499))).toBe(false);
    expect(contested(hit("r3", 0.9))).toBe(true);
    for (const id of ["r0", "r2", "folded"])
      expect(contested(hit(id, 0.9))).toBe(false);
    const covered = (coverage: number) => ranked(5, { 0: { coverage } });
    expect(contested(hit("m1"), covered(0.8499))).toBe(true);
    expect(contested(hit("m1"), covered(0.85))).toBe(false);
    expect(contested(hit("m1"), [])).toBe(true);
    expect(slot(cards, []).contested).toBe(false);
  });
});
