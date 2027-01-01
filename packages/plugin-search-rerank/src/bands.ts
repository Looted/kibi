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
 * The advisory three-band confidence: a logistic model over how the best model
 * score of a question compares with the scores of in-domain questions no rule
 * of the same knowledge base answers (its pseudo-nulls) and over how far it
 * stands above the tail. The label never hides a result.
 */

import { readFileSync } from "node:fs";

import {
  SEARCH_CONFIDENCE_LOW_BAND,
  type SearchConfidence,
} from "@getkibi/plugin-sdk";

/** The inputs of the logistic model, in the order of its coefficients. */
export const BAND_FEATURES = [
  "z_in_null",
  "diff_in_p90",
  "pct_in_null",
  "top1_minus_tail6_10",
  "top1",
] as const;

/** The spread and reach of the scores of questions no rule answers. */
export type NullPrior = Readonly<{ mean: number; std: number; p90: number }>;

export type NullStats = NullPrior &
  Readonly<{
    /**
     * The scores the statistics were taken from. A prior has none, and the
     * share of null scores below the best one is read off a normal curve.
     */
    values?: readonly number[];
  }>;

export type BandParams = Readonly<{
  version: "kibi.s4-bands.v1";
  /** What was frozen, and when. */
  provenance: Readonly<{ frozenAtUtc: string; configSha256: string }>;
  features: readonly string[];
  /** The floor on the spread of the null scores. */
  stdFloor: number;
  /** The score a question without any candidate counts as. */
  emptyDefaultLogit: number;
  /** Stands in until the knowledge base has pseudo-null scores of its own. */
  freshKbNull: NullPrior;
  scaler: Readonly<{ mean: readonly number[]; scale: readonly number[] }>;
  coef: readonly number[];
  intercept: number;
  thresholds: Readonly<{ t_low: number; t_high: number }>;
}>;

/** The band the model itself decides, before it is named for the answer. */
export type Band = "governing" | "weak" | "no_rule";

const isNumbers = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length === BAND_FEATURES.length &&
  value.every((entry) => Number.isFinite(entry));

/** The fitted parameters in `value`; undefined for a bad file. */
export function parseBandParams(value: unknown): BandParams | undefined {
  const params = value as Partial<BandParams> | null;
  if (
    params?.version !== "kibi.s4-bands.v1" ||
    typeof params.provenance?.frozenAtUtc !== "string" ||
    typeof params.provenance.configSha256 !== "string" ||
    params.features?.join() !== BAND_FEATURES.join() ||
    !Number.isFinite(params.stdFloor) ||
    !Number.isFinite(params.emptyDefaultLogit) ||
    !Number.isFinite(params.freshKbNull?.mean) ||
    !Number.isFinite((params.freshKbNull as NullPrior).std) ||
    !Number.isFinite((params.freshKbNull as NullPrior).p90) ||
    !isNumbers(params.scaler?.mean) ||
    !isNumbers(params.scaler.scale) ||
    !isNumbers(params.coef) ||
    !Number.isFinite(params.intercept) ||
    !Number.isFinite(params.thresholds?.t_low) ||
    !Number.isFinite((params.thresholds as { t_high?: number }).t_high)
  )
    return undefined;
  return params as BandParams;
}

export function readBandParams(file: string): BandParams | undefined {
  try {
    return parseBandParams(JSON.parse(readFileSync(file).toString()));
  } catch {
    // An unreadable file holds no parameters.
  }
  return undefined;
}

const mean = (values: readonly number[]) =>
  values.reduce((sum, value) => sum + value, 0) / values.length;

/** Population standard deviation. */
const deviation = (values: readonly number[]) => {
  const centre = mean(values);
  return Math.sqrt(mean(values.map((value) => (value - centre) ** 2)));
};

/** The percentile with linear interpolation between the neighbouring ranks. */
export function percentile(values: readonly number[], rank: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const at = ((sorted.length - 1) * rank) / 100;
  const low = Math.floor(at);
  const lower = sorted[low] as number;
  const upper = sorted[Math.ceil(at)] as number;
  return lower + (upper - lower) * (at - low);
}

/** The statistics of each probe's best score; undefined without any. */
export function nullStats(
  values: readonly number[],
  stdFloor: number,
): NullStats | undefined {
  if (values.length === 0) return undefined;
  return {
    mean: mean(values),
    std: Math.max(deviation(values), stdFloor),
    p90: percentile(values, 90),
    values,
  };
}

/**
 * Fewest probe scores that replace the frozen prior. The 90th percentile of
 * two or three values is all but their maximum and their spread says next to
 * nothing (a standard error of about 70% for two); from ten on the percentile
 * lies below the maximum, the share below a score moves in tenths and the
 * spread is known to about a quarter. A job asks at most twenty probes.
 */
export const MIN_NULL_VALUES = 10;

/**
 * The narrowest spread the null scores are read with. A higher best score
 * lowers the probability of no rule through `top1` and `diff_in_p90` and raises
 * it through `z_in_null`, the more the narrower the null scores are. The floor
 * bounds that one term: for any gap between two best scores, `z_in_null` takes
 * back at most half of what `top1` and `diff_in_p90` together give. It says
 * nothing about `pct_in_null`, which still steps up with each null score the
 * best score passes, so a slightly higher score within the null range can read
 * as further from a rule.
 */
export function spreadFloor(params: BandParams): number {
  const weight = (at: number) =>
    (params.coef[at] as number) / (params.scaler.scale[at] as number);
  const against = weight(BAND_FEATURES.indexOf("z_in_null"));
  const toward = -(
    weight(BAND_FEATURES.indexOf("diff_in_p90")) +
    weight(BAND_FEATURES.indexOf("top1"))
  );
  // A `z` weight that lowers the probability gives a ratio under the floor.
  return toward > 0
    ? Math.max(params.stdFloor, (2 * against) / toward)
    : params.stdFloor;
}

/**
 * The statistics a knowledge base's probe scores give; undefined while there
 * are too few of them, so that the frozen prior stands in.
 */
export function knowledgeBaseStats(
  values: readonly number[],
  params: BandParams,
): NullStats | undefined {
  return values.length < MIN_NULL_VALUES
    ? undefined
    : nullStats(values, spreadFloor(params));
}

/**
 * The error function, from its series of positive terms, so that nothing
 * cancels.
 */
export function erf(x: number): number {
  const size = Math.abs(x);
  // Beyond six the value is one to the last digit of a double.
  if (size >= 6) return Math.sign(x);
  let term = size;
  let sum = size;
  for (let n = 1; term > sum * Number.EPSILON; n += 1) {
    term *= (2 * size * size) / (2 * n + 1);
    sum += term;
  }
  return Math.sign(x) * (2 / Math.sqrt(Math.PI)) * Math.exp(-size * size) * sum;
}

export function bandFeatures(
  logits: readonly number[],
  stats: NullStats,
  params: BandParams,
): number[] {
  const scores = [...(logits.length > 0 ? logits : [params.emptyDefaultLogit])]
    .sort((a, b) => b - a)
    .slice(0, 10);
  const top = scores[0] as number;
  // Ranks six to ten; a shorter list gives its lower half.
  const tail = scores.slice(
    scores.length >= 6 ? 5 : Math.floor(scores.length / 2),
  );
  const z = (top - stats.mean) / stats.std;
  return [
    z,
    top - stats.p90,
    stats.values === undefined
      ? 0.5 * (1 + erf(z / Math.SQRT2))
      : mean(stats.values.map((value) => (value <= top ? 1 : 0))),
    top - mean(tail),
    top,
  ];
}

export function linearLogit(
  features: readonly number[],
  params: BandParams,
): number {
  return features.reduce(
    (sum, feature, at) =>
      sum +
      (params.coef[at] as number) *
        ((feature - (params.scaler.mean[at] as number)) /
          (params.scaler.scale[at] as number)),
    params.intercept,
  );
}

/** The probability that no rule in the knowledge base answers the question. */
export function absentProbability(
  logits: readonly number[],
  stats: NullStats,
  params: BandParams,
): number {
  const z = linearLogit(bandFeatures(logits, stats, params), params);
  return 1 / (1 + Math.exp(-Math.min(40, Math.max(-40, z))));
}

export function bandOf(absent: number, params: BandParams): Band {
  if (absent < params.thresholds.t_low) return "governing";
  return absent >= params.thresholds.t_high ? "no_rule" : "weak";
}

/** The name the answer gives a band. */
export function bandLabel(band: Band): SearchConfidence {
  return band === "no_rule" ? SEARCH_CONFIDENCE_LOW_BAND : band;
}
