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
 * The advisory three-band confidence: a logistic model over the shape of the
 * model scores and over how the best score compares with the scores that
 * questions the knowledge base cannot answer get from it (its null probes).
 * The label never hides a result.
 */

import { readFileSync } from "node:fs";

import type { SearchConfidence } from "@getkibi/plugin-sdk";

/** The inputs of the logistic model, in the order of its coefficients. */
export const BAND_FEATURES = [
  "z_null",
  "diff_p90",
  "pct_null",
  "gap_m",
  "gap12",
  "gap13",
  "std10",
] as const;

export type BandParams = Readonly<{
  version: "kibi.a1-bands.v1";
  features: readonly string[];
  scaler: Readonly<{ mean: readonly number[]; scale: readonly number[] }>;
  coef: readonly number[];
  intercept: number;
  thresholds: Readonly<{ t_low: number; t_high: number }>;
  /** Questions no knowledge base answers. */
  probes: readonly string[];
}>;

export type NullStats = Readonly<{
  mean: number;
  std: number;
  p90: number;
  values: readonly number[];
}>;

const isNumbers = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  value.length === BAND_FEATURES.length &&
  value.every((entry) => Number.isFinite(entry));

/** The fitted parameters in `value`; undefined for a bad file. */
export function parseBandParams(value: unknown): BandParams | undefined {
  const params = value as Partial<BandParams> | null;
  if (
    params?.version !== "kibi.a1-bands.v1" ||
    params.features?.join() !== BAND_FEATURES.join() ||
    !isNumbers(params.scaler?.mean) ||
    !isNumbers(params.scaler.scale) ||
    !isNumbers(params.coef) ||
    !Number.isFinite(params.intercept) ||
    !Number.isFinite(params.thresholds?.t_low) ||
    !Number.isFinite((params.thresholds as { t_high?: number }).t_high) ||
    !Array.isArray(params.probes) ||
    params.probes.length === 0 ||
    !params.probes.every((probe) => typeof probe === "string")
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

/** The floor on the spread of the null scores. */
const MIN_STD = 0.25;

/** The score a question without any candidate counts as. */
const EMPTY_LOGIT = -10;

/** The statistics of each probe's best score; undefined without any. */
export function nullStats(values: readonly number[]): NullStats | undefined {
  if (values.length === 0) return undefined;
  return {
    mean: mean(values),
    std: Math.max(deviation(values), MIN_STD),
    p90: percentile(values, 90),
    values,
  };
}

export function bandFeatures(
  logits: readonly number[],
  stats: NullStats,
): number[] {
  const scores = [...(logits.length > 0 ? logits : [EMPTY_LOGIT])]
    .sort((a, b) => b - a)
    .slice(0, 10);
  const top = scores[0] as number;
  const second = scores[1] ?? top;
  const third = scores[2] ?? second;
  return [
    (top - stats.mean) / stats.std,
    top - stats.p90,
    mean(stats.values.map((value) => (value <= top ? 1 : 0))),
    top - mean(scores),
    top - second,
    top - third,
    deviation(scores),
  ];
}

/** The probability that no rule in the knowledge base answers the question. */
export function absentProbability(
  logits: readonly number[],
  stats: NullStats,
  params: BandParams,
): number {
  const z = bandFeatures(logits, stats).reduce(
    (sum, feature, at) =>
      sum +
      (params.coef[at] as number) *
        ((feature - (params.scaler.mean[at] as number)) /
          (params.scaler.scale[at] as number)),
    params.intercept,
  );
  return 1 / (1 + Math.exp(-z));
}

export function bandOf(
  logits: readonly number[],
  stats: NullStats,
  params: BandParams,
): SearchConfidence {
  const absent = absentProbability(logits, stats, params);
  if (absent < params.thresholds.t_low) return "governing";
  return absent >= params.thresholds.t_high ? "low confidence" : "weak";
}
