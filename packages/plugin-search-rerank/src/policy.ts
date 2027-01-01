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

/** The order: which first-stage answers to rerank and how to fuse the model. */

import type { SearchRerankCandidate } from "@getkibi/plugin-sdk";

import {
  BAND_CANDIDATES,
  CLEAR_COVERAGE,
  CLEAR_MARGIN,
  DISTANT_PENALTY,
  FUSION_WEIGHTS,
  NEAR_CLEAR_COVERAGE,
  NEAR_CLEAR_MARGIN,
  RERANK_TOP_K,
  RRF_K,
} from "./config.js";

/** The precision the weights were fitted with. */
const roundScore = (score: number) => +score.toFixed(6);
const roundCoverage = (coverage: number) => +coverage.toFixed(4);

/** The candidates the model scores: the leading ones. */
export function leading(
  candidates: readonly SearchRerankCandidate[],
): readonly SearchRerankCandidate[] {
  return candidates.slice(0, RERANK_TOP_K);
}

/**
 * The model scores the confidence label reads: those of the leading
 * candidates, then of the next few in a batch of their own, so the scores that
 * order the cards are the same with and without a label.
 */
export async function bandScores(
  score: (query: string, documents: string[]) => Promise<number[]>,
  query: string,
  documents: readonly string[],
  leadingScores?: readonly number[],
): Promise<number[]> {
  const head =
    leadingScores ??
    (documents.length > 0
      ? await score(query, documents.slice(0, RERANK_TOP_K))
      : []);
  const rest = documents.slice(RERANK_TOP_K, BAND_CANDIDATES);
  return rest.length > 0 ? [...head, ...(await score(query, rest))] : [...head];
}

/** Whether the first stage is clear enough to keep its order. */
export function isClear(candidates: readonly SearchRerankCandidate[]): boolean {
  const [top, second] = candidates;
  if (top === undefined) return true;
  const first = roundScore(top.score);
  const margin =
    (first - (second === undefined ? 0 : roundScore(second.score))) /
    Math.max(first, 1e-6);
  const coverage = roundCoverage(top.coverage);
  return (
    (margin >= CLEAR_MARGIN && coverage >= CLEAR_COVERAGE) ||
    (top.nearFile &&
      margin >= NEAR_CLEAR_MARGIN &&
      coverage >= NEAR_CLEAR_COVERAGE)
  );
}

/**
 * Every candidate id, the leading ones reordered by the weighted sum of the
 * model score and the first stage's signals (ties keep the first-stage
 * order) and the rest as they were.
 */
export function rerankOrder(
  candidates: readonly SearchRerankCandidate[],
  logits: readonly number[],
): string[] {
  const top = leading(candidates);
  const best = Math.max(...top.map((c) => roundScore(c.score)), 1e-6);
  // A card found by meaning has little or no first-stage signal, so its place
  // in the meaning ranking stands in for it, less the more the first card
  // already covers the question.
  const scale = Math.max(
    0.5,
    1 - 0.5 * roundCoverage(candidates[0]?.coverage ?? 0),
  );
  const fused = top.map((candidate, rank) => {
    const distant =
      candidate.scope === "distant" || candidate.scope === "other" ? 1 : 0;
    let relative = roundScore(candidate.score) / best;
    let reciprocal = 1 / (1 + rank + 1);
    const { vector } = candidate;
    if (vector && (candidate.injected || candidate.coverage === 0)) {
      const equivalent = (1 / (RRF_K + vector.rank)) * vector.factor;
      relative = Math.max(relative, scale * Math.min(1, equivalent / best));
      reciprocal = Math.max(reciprocal, scale / (1 + vector.rank));
    }
    const features = [
      // rationale: the fitted penalty is 1, so dividing gives the same number.
      // Stryker disable next-line ArithmeticOperator
      (logits[rank] as number) - distant * DISTANT_PENALTY,
      candidate.nearFile ? 1 : 0,
      candidate.scope === "in" ? 1 : 0,
      distant,
      candidate.superseded ? 1 : 0,
      relative,
      roundCoverage(candidate.coverage),
      reciprocal,
    ];
    return features.reduce(
      (sum, feature, at) => sum + feature * (FUSION_WEIGHTS[at] as number),
      0,
    );
  });
  const order = top
    .map((_, rank) => rank)
    // A stable sort: cards that tie keep the first stage's order.
    .sort((a, b) => (fused[b] as number) - (fused[a] as number));
  return [
    ...order.map((rank) => (top[rank] as SearchRerankCandidate).id),
    ...candidates.slice(top.length).map((c) => c.id),
  ];
}
