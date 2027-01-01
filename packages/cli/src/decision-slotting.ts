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
 * Room for the decisions closest in meaning among the leading cards. The first
 * ranking fuses the meaning ranking at half weight with a score floor, so a
 * decision found by meaning alone ranks behind dozens of word matches and
 * never reaches the window a reranker reads. The last places of that window
 * are kept for the best of them.
 */

import {
  type DecisionCard,
  type RetrievalIndex,
  isNonGoverning,
  scopeStatusFactor,
} from "@getkibi/agent-core/retrieval";

/** Cards a reranker reads and reorders. */
export const WINDOW = 10;
/** Leading first-stage cards that keep their places. */
export const KEPT_CARDS = 7;
/** Decisions injected by meaning, at most. */
export const INJECTED_CARDS = 3;
/** Places of the meaning ranking an injected decision is taken from. */
export const MEANING_CANDIDATES = 8;
/** Lowest meaning score of a leading decision that reopens a clear answer. */
export const CONTESTING_SCORE = 0.25;
/** A first card covering this much of the question is not contested. */
export const CONTESTED_COVERAGE = 0.85;
/** Places of the first ranking where a decision does not contest it. */
export const UNCONTESTED_CARDS = 3;

export type MeaningHit = Readonly<{
  id: string;
  /** The decision's credited meaning score, as the provider gave it. */
  score: number;
  /** Its 1-based place in the meaning ranking. */
  rank: number;
  /** The share of a score its scope and status keep. */
  factor: number;
}>;

/**
 * The decisions that can govern, closest in meaning first: none of another
 * scope, replaced or no longer governing. A distant or closed one is demoted as
 * the word ranking demotes it.
 */
export function meaningOrder(
  cards: RetrievalIndex["cards"],
  scores: readonly number[],
  types: readonly string[] | undefined,
): MeaningHit[] {
  return cards
    .map((card, at) => {
      const score = scores[at] ?? 0;
      const weight =
        (card.scope === "distant" ? 0.5 : 1) *
        (card.status === "closed" ? 0.75 : 1);
      return { card, score, sortKey: score * weight };
    })
    .filter(
      ({ card }) =>
        (types?.includes(card.type) ?? true) &&
        card.scope !== "other" &&
        card.supersededBy === undefined &&
        !isNonGoverning(card.status),
    )
    .sort((a, b) => b.sortKey - a.sortKey || (a.card.id < b.card.id ? -1 : 1))
    .map(({ card, score }, at) => ({
      id: card.id,
      score,
      rank: at + 1,
      factor: scopeStatusFactor(card),
    }));
}

/** A card of the first ranking, as slotting reads it. */
export type RankedCard = Pick<DecisionCard, "id" | "folded" | "coverage">;

export type Slotting = Readonly<{
  /** The window's decisions, best first. */
  order: readonly string[];
  /** Those taken from the meaning ranking. */
  injected: ReadonlySet<string>;
  /** The meaning ranking's first decision disputes a clear first ranking. */
  contested: boolean;
}>;

/**
 * The window: the leading cards, then the closest decisions by meaning that no
 * leading card already shows, then the first ranking's next cards.
 */
export function slot(
  ranked: readonly RankedCard[],
  hits: readonly MeaningHit[],
): Slotting {
  const shownBy = (cards: readonly RankedCard[]) =>
    new Set(cards.flatMap((card) => [card.id, ...card.folded]));
  const kept = ranked.slice(0, KEPT_CARDS);
  const shown = shownBy(kept);
  const injected = hits
    .slice(0, MEANING_CANDIDATES)
    .filter((hit) => hit.score >= 0 && !shown.has(hit.id))
    .slice(0, INJECTED_CARDS)
    .map((hit) => hit.id);
  const order = [...kept.map((card) => card.id), ...injected];
  for (const card of ranked.slice(KEPT_CARDS, WINDOW))
    if (order.length < WINDOW && !order.includes(card.id)) order.push(card.id);
  const lead = hits[0];
  return {
    order,
    injected: new Set(injected),
    contested:
      lead !== undefined &&
      lead.score >= CONTESTING_SCORE &&
      (ranked[0]?.coverage ?? 0) < CONTESTED_COVERAGE &&
      !shownBy(ranked.slice(0, UNCONTESTED_CARDS)).has(lead.id),
  };
}
