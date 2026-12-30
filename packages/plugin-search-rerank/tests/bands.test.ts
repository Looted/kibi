import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  BAND_FEATURES,
  type BandParams,
  absentProbability,
  bandFeatures,
  bandOf,
  nullStats,
  parseBandParams,
  percentile,
  readBandParams,
} from "../src/bands.js";
import cases from "./fixtures/bands.json" with { type: "json" };
import parity from "./fixtures/parity.json" with { type: "json" };
import { PARAMS } from "./params.js";

describe("confidence bands", () => {
  // The fixtures were computed with numpy by the reference feature code.
  test("computes the reference features and probability", () => {
    for (const fixture of cases) {
      const stats = nullStats(fixture.nulls) as NonNullable<
        ReturnType<typeof nullStats>
      >;
      const features = bandFeatures(fixture.logits, stats);
      features.forEach((value, at) =>
        expect(value).toBeCloseTo(fixture.features[at] as number, 9),
      );
      expect(absentProbability(fixture.logits, stats, PARAMS)).toBeCloseTo(
        fixture.pAbsent,
        9,
      );
    }
  });

  // The rows were computed by the code that fitted the shipped parameters.
  test("matches the fitted model's rows with the shipped parameters", () => {
    const params = readBandParams(
      path.join(import.meta.dir, "../assets/a1-bands.json"),
    ) as BandParams;
    expect(parity.rows).toHaveLength(24);
    for (const row of parity.rows) {
      const stats = nullStats(
        parity.nulls[row.kb as keyof typeof parity.nulls],
      ) as NonNullable<ReturnType<typeof nullStats>>;
      for (const key of ["mean", "std", "p90"] as const)
        expect(stats[key]).toBeCloseTo(row.nullStats[key], 9);
      bandFeatures(row.logits, stats).forEach((value, at) =>
        expect(value).toBeCloseTo(row.features[at] as number, 9),
      );
      expect(absentProbability(row.logits, stats, params)).toBeCloseTo(
        row.pAbsent,
        9,
      );
      expect(bandOf(row.logits, stats, params)).toBe(row.band as never);
    }
  });

  test("counts a question without candidates as one very low score", () => {
    const stats = nullStats([-3, -2]) as NonNullable<
      ReturnType<typeof nullStats>
    >;
    expect(bandFeatures([], stats)).toEqual(bandFeatures([-10], stats));
  });

  test("counts a null score equal to the best one as not above it", () => {
    const stats = nullStats([1, 2, 3]) as NonNullable<
      ReturnType<typeof nullStats>
    >;
    expect(bandFeatures([2], stats)[2]).toBeCloseTo(2 / 3, 12);
  });

  test("floors the spread of the null scores and interpolates percentiles", () => {
    expect(nullStats([1, 1])?.std).toBe(0.25);
    expect(nullStats([])).toBeUndefined();
    expect(percentile([0, 10], 90)).toBe(9);
    expect(percentile([3], 90)).toBe(3);
  });

  test("splits the probability into three bands", () => {
    const stats = nullStats([-3, -2]) as NonNullable<
      ReturnType<typeof nullStats>
    >;
    const at = (t_low: number, t_high: number) =>
      bandOf([1, 0], stats, { ...PARAMS, thresholds: { t_low, t_high } });
    const p = absentProbability([1, 0], stats, PARAMS);
    expect(at(p + 0.01, 1)).toBe("governing");
    expect(at(p, p + 0.01)).toBe("weak");
    expect(at(0, p)).toBe("low confidence");
  });

  test("gives no parameters for a placeholder or a malformed file", () => {
    expect(parseBandParams(PARAMS)).toEqual(PARAMS);
    for (const bad of [
      null,
      { ...PARAMS, version: "v0" },
      { ...PARAMS, features: ["z_null"] },
      { ...PARAMS, coef: [1] },
      { ...PARAMS, scaler: { ...PARAMS.scaler, mean: "x" } },
      { ...PARAMS, scaler: { ...PARAMS.scaler, scale: [1] } },
      { ...PARAMS, intercept: "0" },
      { ...PARAMS, thresholds: { t_low: 0.1 } },
      { ...PARAMS, thresholds: {} },
      { ...PARAMS, probes: [] },
      { ...PARAMS, probes: [1] },
      { ...PARAMS, probes: "q" },
      { ...PARAMS, probes: ["q", 1] },
      { ...PARAMS, coef: [1, 1, 1, 1, 1, 1, "1"] },
      { ...PARAMS, features: undefined },
      { ...PARAMS, scaler: undefined },
      { ...PARAMS, thresholds: undefined },
    ])
      expect(parseBandParams(bad)).toBeUndefined();
  });

  test("reads a file and the shipped fitted parameters", () => {
    const directory = mkdtempSync(path.join(os.tmpdir(), "bands-"));
    const file = path.join(directory, "a.json");
    writeFileSync(file, JSON.stringify(PARAMS));
    expect(readBandParams(file)).toEqual(PARAMS);
    expect(readBandParams(path.join(directory, "none.json"))).toBeUndefined();
    const shipped = readBandParams(
      path.join(import.meta.dir, "../assets/a1-bands.json"),
    );
    expect(shipped?.probes).toHaveLength(36);
    expect(shipped?.thresholds).toEqual({ t_low: 0.3182, t_high: 0.784 });
    rmSync(directory, { recursive: true, force: true });
  });
});
