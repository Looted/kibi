import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { SEARCH_CONFIDENCE_LOW_BAND } from "@getkibi/plugin-sdk";

import { anchorBand } from "../src/anchor.js";
import {
  BAND_FEATURES,
  type BandParams,
  MIN_NULL_VALUES,
  type NullStats,
  absentProbability,
  bandFeatures,
  bandLabel,
  bandOf,
  erf,
  knowledgeBaseStats,
  linearLogit,
  nullStats,
  parseBandParams,
  percentile,
  readBandParams,
  spreadFloor,
} from "../src/bands.js";
import parity from "./fixtures/s4-parity.json" with { type: "json" };
import { PARAMS } from "./params.js";

const SHIPPED_FILE = path.join(import.meta.dir, "../assets/s4-bands.json");
const shipped = readBandParams(SHIPPED_FILE) as BandParams;
const statsOf = (values: readonly number[]) =>
  nullStats(values, 0.25) as NullStats;

describe("confidence bands", () => {
  // The rows were computed by the code that fitted the shipped parameters.
  test.each(parity.rows)("matches the frozen model on $name", (row) => {
    const stats = row.useSharedInDomainNull
      ? statsOf(parity.nulls)
      : shipped.freshKbNull;
    const logits = row.sortedTop10Logits;
    const features = bandFeatures(logits, stats, shipped);
    features.forEach((value, at) =>
      expect(value).toBeCloseTo(row.expected.features[at] as number, 9),
    );
    expect(linearLogit(features, shipped)).toBeCloseTo(
      row.expected.linearLogit,
      9,
    );
    const absent = absentProbability(logits, stats, shipped);
    expect(absent).toBeCloseTo(row.expected.probAbsent, 9);
    const before = bandOf(absent, shipped);
    expect(before).toBe(row.expected.bandBeforeS2 as never);
    const linked = new Set(
      row.s2.top1Anchored ? ["first"] : row.s2.top3Anchored ? ["third"] : [],
    );
    const after = row.s2.hasContext
      ? anchorBand(
          before,
          absent,
          [{ id: "first" }, { id: "second" }, { id: "third" }],
          linked,
        )
      : before;
    expect(after).toBe(row.expected.bandAfterS2 as never);
  });

  test("reads ten scores, sorted, and the tail from the sixth on", () => {
    const stats = statsOf([0]);
    const logits = [1, 12, 2, 11, 3, 10, 4, 9, 5, 8, 6, 7];
    // Ranks six to ten of the sorted ten are 7, 6, 5, 4 and 3.
    expect(bandFeatures(logits, stats, PARAMS)[3]).toBe(12 - 5);
    expect(bandFeatures([6, 5, 4, 3, 2, 0], stats, PARAMS)[3]).toBe(6);
    // Under six scores the lower half stands for the tail.
    expect(bandFeatures([5, 4, 3, 2, 0], stats, PARAMS)[3]).toBe(
      5 - (3 + 2 + 0) / 3,
    );
    expect(bandFeatures([5, 1], stats, PARAMS)[3]).toBe(4);
    expect(bandFeatures([5], stats, PARAMS)[3]).toBe(0);
  });

  test("counts a question without candidates as one very low score", () => {
    const stats = statsOf([-3, -2]);
    expect(bandFeatures([], stats, PARAMS)).toEqual(
      bandFeatures([-10], stats, PARAMS),
    );
  });

  test("counts a null score equal to the best one as not above it", () => {
    expect(bandFeatures([2], statsOf([1, 2, 3]), PARAMS)[2]).toBeCloseTo(
      2 / 3,
      12,
    );
  });

  test("reads the share below a prior off the normal curve", () => {
    const prior = { mean: 1, std: 2, p90: 3 };
    expect(bandFeatures([1], prior, PARAMS)[2]).toBe(0.5);
    expect(bandFeatures([3], prior, PARAMS)[2]).toBeCloseTo(
      0.8413447460685429,
      14,
    );
  });

  // Reference values of the error function.
  test("computes the error function", () => {
    for (const [x, value] of [
      [0, 0],
      [0.1, 0.1124629160182849],
      [1, 0.8427007929497149],
      [2.5, 0.999593047982555],
      [5, 0.9999999999984626],
      [7, 1],
    ] as const) {
      expect(erf(x)).toBeCloseTo(value, 14);
      expect(erf(-x)).toBeCloseTo(-value, 14);
    }
    expect(erf(6)).toBe(1);
    expect(erf(-40)).toBe(-1);
  });

  test("floors the spread of the null scores and interpolates percentiles", () => {
    expect(statsOf([1, 1]).std).toBe(0.25);
    expect(statsOf([0, 2]).std).toBe(1);
    expect(nullStats([], 0.25)).toBeUndefined();
    expect(percentile([0, 10], 90)).toBe(9);
    expect(percentile([3], 90)).toBe(3);
  });

  test("reads a knowledge base's scores from ten on", () => {
    expect(MIN_NULL_VALUES).toBe(10);
    const nine = Array.from({ length: 9 }, (_, at) => at);
    expect(knowledgeBaseStats(nine, shipped)).toBeUndefined();
    expect(knowledgeBaseStats([-2, -2.1], shipped)).toBeUndefined();
    expect(knowledgeBaseStats([...nine, 9], shipped)).toEqual(
      nullStats([...nine, 9], spreadFloor(shipped)) as NullStats,
    );
    // The parity scores are spread wider than the floor, so it changes none.
    expect(knowledgeBaseStats(parity.nulls, shipped)).toEqual(
      statsOf(parity.nulls),
    );
  });

  test("floors the spread so that z_in_null takes back at most half of a higher score's gain", () => {
    const close = Array.from({ length: 20 }, (_, at) => -2 - at / 200);
    const absent = (stats: NullStats, best: number) =>
      absentProbability(
        [best, best - 1, best - 2, best - 3, best - 4, best - 5],
        stats,
        shipped,
      );
    // Read at their own spread they invert the labels.
    const raw = statsOf(close);
    expect(absent(raw, -8)).toBeLessThan(shipped.thresholds.t_low);
    expect(absent(raw, 8)).toBeGreaterThan(shipped.thresholds.t_high);
    const read = knowledgeBaseStats(close, shipped) as NullStats;
    expect(read.std).toBe(spreadFloor(shipped));
    // Per unit of best score: what z_in_null adds, and what the others take.
    const weight = (name: (typeof BAND_FEATURES)[number]) => {
      const at = BAND_FEATURES.indexOf(name);
      return (
        (shipped.coef[at] as number) / (shipped.scaler.scale[at] as number)
      );
    };
    expect(weight("z_in_null") / read.std).toBeCloseTo(
      -(weight("diff_in_p90") + weight("top1")) / 2,
      12,
    );
    expect(absent(read, 8)).toBeLessThan(shipped.thresholds.t_low);
    expect(absent(read, -8)).toBeGreaterThan(absent(read, 8));
  });

  test("derives the narrowest spread from the fitted weights", () => {
    expect(spreadFloor(shipped)).toBeCloseTo(0.879, 3);
    // A model whose z weight does not raise the probability needs no floor.
    expect(spreadFloor(PARAMS)).toBe(PARAMS.stdFloor);
    const weights = (coef: number[]) =>
      spreadFloor({
        ...PARAMS,
        coef,
        scaler: { mean: PARAMS.scaler.mean, scale: [1, 1, 1, 1, 1] },
      });
    expect(weights([2, -1, 0, 0, -1])).toBe(2);
    expect(weights([2, 1, 0, 0, 1])).toBe(PARAMS.stdFloor);
    expect(weights([0.01, -1, 0, 0, -1])).toBe(PARAMS.stdFloor);
    expect(weights([-2, 1, 0, 0, 1])).toBe(PARAMS.stdFloor);
    // Nothing gained by a higher score: no spread would be wide enough.
    expect(weights([2, 0, 0, 0, 0])).toBe(PARAMS.stdFloor);
    // A negated negative zero divides to plus infinity, not minus.
    expect(weights([2, -0, 0, 0, -0])).toBe(PARAMS.stdFloor);
  });

  test("clamps the logit of the probability", () => {
    const stats = statsOf([0]);
    const at = (intercept: number) =>
      absentProbability([0], stats, {
        ...PARAMS,
        coef: [0, 0, 0, 0, 0],
        intercept,
      });
    expect(at(1000)).toBe(1 / (1 + Math.exp(-40)));
    expect(at(-1000)).toBe(1 / (1 + Math.exp(40)));
    expect(at(0)).toBe(0.5);
  });

  test("splits the probability into three bands", () => {
    const at = (t_low: number, t_high: number) =>
      bandOf(0.5, { ...PARAMS, thresholds: { t_low, t_high } });
    expect(at(0.51, 1)).toBe("governing");
    expect(at(0.5, 0.51)).toBe("weak");
    expect(at(0, 0.5)).toBe("no_rule");
  });

  test("names the lowest band for the answer", () => {
    expect(bandLabel("no_rule")).toBe(SEARCH_CONFIDENCE_LOW_BAND);
    expect(bandLabel("weak")).toBe("weak");
    expect(bandLabel("governing")).toBe("governing");
  });

  test("gives no parameters for a placeholder or a malformed file", () => {
    expect(parseBandParams(PARAMS)).toEqual(PARAMS);
    for (const bad of [
      null,
      { ...PARAMS, version: "kibi.a1-bands.v1" },
      { ...PARAMS, provenance: undefined },
      { ...PARAMS, provenance: { configSha256: "a" } },
      { ...PARAMS, provenance: { frozenAtUtc: "a" } },
      { ...PARAMS, features: ["z_in_null"] },
      { ...PARAMS, features: undefined },
      { ...PARAMS, stdFloor: "1" },
      { ...PARAMS, emptyDefaultLogit: undefined },
      { ...PARAMS, freshKbNull: undefined },
      { ...PARAMS, freshKbNull: { std: 1, p90: 1 } },
      { ...PARAMS, freshKbNull: { mean: 1, p90: 1 } },
      { ...PARAMS, freshKbNull: { mean: 1, std: 1 } },
      { ...PARAMS, coef: [1] },
      { ...PARAMS, coef: [1, 1, 1, 1, "1"] },
      { ...PARAMS, scaler: undefined },
      { ...PARAMS, scaler: { ...PARAMS.scaler, mean: "x" } },
      { ...PARAMS, scaler: { ...PARAMS.scaler, scale: [1] } },
      { ...PARAMS, intercept: "0" },
      { ...PARAMS, thresholds: undefined },
      { ...PARAMS, thresholds: {} },
      { ...PARAMS, thresholds: { t_low: 0.1 } },
    ])
      expect(parseBandParams(bad)).toBeUndefined();
  });

  test("reads a file and the shipped frozen parameters", () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "bands-"));
    const file = path.join(directory, "a.json");
    writeFileSync(file, JSON.stringify(PARAMS));
    expect(readBandParams(file)).toEqual(PARAMS);
    expect(readBandParams(path.join(directory, "none.json"))).toBeUndefined();
    expect(shipped.thresholds).toEqual({ t_low: 0.2768, t_high: 0.8274 });
    expect(shipped.stdFloor).toBe(0.25);
    expect(shipped.emptyDefaultLogit).toBe(-10);
    expect(shipped.freshKbNull).toEqual({
      mean: -2.117545,
      std: 1.269001,
      p90: -0.30677,
    });
    expect(shipped.provenance).toMatchObject({
      frozenAtUtc: "2026-12-31T09:21:31.584695+00:00",
      configSha256:
        "7efeeebb6ba209771ba15227c6f3322220f77638d395aaee9037e3cf39523a5a",
    });
    rmSync(directory, { recursive: true, force: true });
  });
});
