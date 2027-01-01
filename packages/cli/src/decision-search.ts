/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */

import { existsSync } from "node:fs";
import path from "node:path";

import {
  type DecisionCard,
  type RetrievalContext,
  type RetrievalIndex,
  type RetrievalResult,
  buildRetrievalIndex,
  decisionCoverage,
  retrieve,
} from "@getkibi/agent-core/retrieval";
import {
  SEARCH_RERANK_MAX_CANDIDATES,
  type SearchConfidence,
  type SearchHintsEntity,
  type SearchRerankCandidate,
  type SearchRerankInput,
  type SearchRerankRequirement,
} from "@getkibi/plugin-sdk";

import {
  type CorpusEdge,
  type CorpusEntity,
  loadDecisionCorpus,
} from "./decision-corpus.js";
import { WINDOW, meaningOrder, slot } from "./decision-slotting.js";
import { editedFiles } from "./edited-files.js";
import { tokenSourceHash } from "./search-token-cache.js";

/**
 * Decision search: kb_search's ranking of requirements and ADRs. The words
 * of the question are ranked over every decision's title, statement, facts
 * and implementing symbols (agent-core's retriever), the meaning ranking of
 * an embedding provider is fused in when one is installed, and the answer
 * is five one-line decision cards plus a short list of decisions related by
 * meaning.
 */

/** Cards a search returns by default. */
export const DECISION_CARD_LIMIT = 5;
/** Decisions shown as related by meaning beside the cards, at most. */
export const MEANING_LIST_LIMIT = 7;
/**
 * Minimum similarity a meaning hit needs to enter the fused ranking. Keeps
 * stop-word and punctuation queries from filling the cards with unrelated
 * decisions; the window's few places for meaning have no floor.
 */
export const MIN_MEANING_SCORE = 0.22;
/**
 * A decision needs at least this credited meaning score to be listed as
 * related by meaning. On the Papra user-language questions, the Papra agent
 * searches and Kibi's own hints gold set, no list item below it was ever the
 * governing decision, and it drops 4 to 22% of list items.
 */
export const MEANING_LIST_MIN_SCORE = 0.27;
/**
 * Minimum coverage gap between the top two governing requirements for the
 * top one to be named without treating the list as close candidates.
 */
const CLEAR_COVERAGE_MARGIN = 0.15;
/**
 * When two governing requirements have similar coverage, the second must stay
 * below this share of the first's score for the first to count as a clear win.
 */
const CLOSE_SCORE_RATIO = 0.85;
const NON_CURRENT_STATUS = new Set([
  "superseded",
  "deprecated",
  "rejected",
  "retired",
  "obsolete",
  "archived",
  "closed",
]);
/**
 * A card that covers less than this share of the question's weight is not
 * named as governing it, and an answer none of whose cards reaches it is
 * weak: the cards stay as the nearest decisions, but no requirement is said
 * to govern. On Kibi's own gold questions every question the KB cannot
 * answer stays below 0.4.
 */
export const WEAK_COVERAGE = 0.5;
/**
 * Weight of the meaning ranking against the word ranking. At full weight
 * close paraphrases pushed exact word matches out of the top three on
 * Kibi's own gold questions; at half weight they keep their place and the
 * user-language questions of the Papra replay rank as well as at full weight.
 */
export const MEANING_WEIGHT = 0.5;
/** A folded decision's seed score, as a share of its card's. */
const FOLDED_SEED_SHARE = 0.9;
/** Text a reranker reads per card: title, statement and linked context. */
const RERANK_TEXT_CHARS = 900;
/** Linked titles stop being added to a card's context past this length. */
const RERANK_CONTEXT_CHARS = 400;
/** Text an embedding provider sees per entity: title, statement, body. */
const VECTOR_TEXT_CHARS = 2000;
/**
 * Relationships from a decision to the entities whose meaning it is credited
 * with: its scenarios, tests and facts carry the user's wording more often
 * than its own title. The facts its scenarios assume are credited too.
 */
const MEANING_LINKS = new Set([
  "specified_by",
  "verified_by",
  "constrains",
  "requires_property",
  "requires_predicate",
  "requires_rule",
]);

export type MeaningScores = ReadonlyMap<string, number>;

/** Scores entities by meaning; undefined when no provider answered. */
export type MeaningRanker = (
  query: string,
  entities: readonly SearchHintsEntity[],
) => Promise<MeaningScores | undefined>;

export type DecisionSearchInput = Readonly<{
  query: string;
  /** Decision types to return; both when unset. */
  types?: readonly ("req" | "adr")[];
  /** Workspace-relative files the question is about. */
  paths?: readonly string[];
  limit?: number;
  offset?: number;
  meaning?: MeaningRanker;
  /** Reorders the leading cards; used only when a meaning ranking is fused. */
  reranker?: DecisionReranker;
}>;

/** What a reranker did with the candidates; undefined leaves them as ranked. */
export type RerankDecision = Readonly<{
  order: readonly string[];
  confidence?: SearchConfidence;
}>;

export type DecisionReranker = Readonly<{
  rerank(input: SearchRerankInput): Promise<RerankDecision | undefined>;
}>;

export type MeaningItem = Readonly<{
  id: string;
  title: string;
  score: number;
}>;

/**
 * A decision that covers enough of the question to be asked whether it
 * governs it: a card, or a decision folded into a card. Seeds are scored by
 * their card's rank, a folded decision a little below its card.
 */
export type AnswerSeed = Readonly<{
  id: string;
  type: "req" | "adr";
  title: string;
  status: string;
  score: number;
  /** The card this decision was folded into, when it is not one itself. */
  foldedInto?: string;
  reasons: readonly string[];
}>;

export type DecisionSearchResult = Readonly<{
  /** The cards of the requested page. */
  cards: readonly DecisionCard[];
  retrieval: RetrievalResult;
  /** Decisions related by meaning that are not already a card. */
  meaning: readonly MeaningItem[];
  /** Whether a meaning ranking was fused in. */
  fused: boolean;
  /** The decisions that cover enough of the question to govern it. */
  seeds: readonly AnswerSeed[];
  /** No card covers enough of the question to govern it. */
  weak: boolean;
  /** Subject keys of the cards, on a weak or low confidence answer only. */
  subjects?: string[];
  /** Top governing requirements are close and should be confirmed as candidates. */
  ambiguous: boolean;
  /** Corpus supersession map (superseded id -> superseding id). */
  supersededBy: Readonly<Record<string, string>>;
  /** Corpus source path per entity id (for stale-store reporting). */
  sources: Readonly<Record<string, string>>;
  /** Decisions in the corpus. */
  decisionCount: number;
  /** The reranker's advisory label of the answer, on its first page. */
  confidence?: SearchConfidence;
}>;

type Prepared = Readonly<{
  signature: string;
  index: RetrievalIndex;
  /** Entities whose meaning is asked of a provider, decisions first. */
  vectorEntities: readonly SearchHintsEntity[];
  /** For each card position, the entity ids it is credited with. */
  credited: readonly (readonly string[])[];
  /** Per decision, the titles of the entities it is credited with directly. */
  linked: ReadonlyMap<string, string>;
  /** Changes with the text of any entity the search reads. */
  fingerprint: string;
  /** Every requirement as a reranker reads it, built on first use. */
  requirements: () => SearchRerankRequirement[];
  /**
   * The fingerprint a reranker caches by: it also changes with what decides
   * which requirements count, their status, subject and supersession.
   */
  rerankFingerprint: () => string;
}>;

const prepared = new Map<string, Prepared>();

function vectorText(entity: CorpusEntity): string {
  const join = (parts: readonly unknown[]) =>
    parts.filter((part): part is string => Boolean(part)).join("\n");
  const full = join([entity.title, entity.semantic_text, entity.body]);
  const deduped =
    full.length > VECTOR_TEXT_CHARS &&
    // rationale: when body or semantic_text is absent, deduping is equivalent
    // to keeping full because there is no duplicate statement to omit.
    // Stryker disable next-line StringLiteral
    String(entity.body ?? "").includes(String(entity.semantic_text ?? ""));
  return (deduped ? join([entity.title, entity.body]) : full).slice(
    0,
    VECTOR_TEXT_CHARS,
  );
}

const requirementStatement = (entity: CorpusEntity) =>
  String(entity.semantic_text ?? entity.body ?? "").trim();

/**
 * What decides which requirements a reranker calibrates on and in which area,
 * as sorted lines. Code links are left out: they move often and no
 * calibration reads them.
 */
function calibrationFacts(
  entities: readonly CorpusEntity[],
  edges: readonly CorpusEdge[],
): string[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  return [
    ...entities
      .filter((entity) => entity.type === "req")
      .map((entity) =>
        JSON.stringify([
          entity.id,
          entity.title,
          requirementStatement(entity),
          entity.status,
        ]),
      ),
    ...edges.flatMap(({ relationship, from, to }) =>
      relationship === "supersedes"
        ? [JSON.stringify([from, relationship, to])]
        : relationship === "constrains"
          ? [JSON.stringify([from, relationship, byId.get(to)?.subject_key])]
          : [],
    ),
  ].sort();
}

/** The most subject keys a weak answer names. */
export const CARD_SUBJECT_LIMIT = 8;

/** How the sentence naming a weak answer's subject keys starts. */
export const CARD_SUBJECTS_LEAD =
  "Subject keys of these cards, this knowledge base's own terms: ";

/**
 * The sentence a weak or low confidence answer carries: the knowledge base's
 * own names for what the cards are about, which a question often says in
 * other words. Empty when there are none.
 */
export function cardSubjectsNote(
  subjects: readonly string[] | undefined,
): string {
  return subjects === undefined
    ? ""
    : `${CARD_SUBJECTS_LEAD}${subjects.join(", ")}. One may name your topic in other words: read that card with kb_query, or search again with its terms.`;
}

/** The relationships whose fact names what a decision is about. */
const SUBJECT_RELATIONSHIPS: ReadonlySet<string> = new Set([
  "constrains",
  "requires_property",
  "requires_predicate",
]);

/**
 * The subject keys the knowledge base files these decisions under, in card
 * order and without repeats: its own words for what the cards are about.
 */
export function cardSubjectKeys(
  ids: readonly string[],
  entities: readonly CorpusEntity[],
  edges: readonly CorpusEdge[],
): string[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const keys = new Set<string>();
  for (const id of ids)
    for (const { relationship, from, to } of edges) {
      if (from !== id || !SUBJECT_RELATIONSHIPS.has(relationship)) continue;
      const key = byId.get(to)?.subject_key;
      if (typeof key === "string" && key !== "") keys.add(key);
    }
  return [...keys].slice(0, CARD_SUBJECT_LIMIT);
}

/** Every requirement, as a reranker calibrates on it. */
export function rerankRequirements(
  entities: readonly CorpusEntity[],
  edges: readonly CorpusEdge[],
): SearchRerankRequirement[] {
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const subjects = new Map<string, Set<string>>();
  const supersedes = new Map<string, Set<string>>();
  const sourceFiles = new Map<string, Set<string>>();
  const add = (map: Map<string, Set<string>>, id: string, value: unknown) => {
    if (typeof value === "string" && value !== "")
      map.set(id, (map.get(id) ?? new Set<string>()).add(value));
  };
  for (const { relationship, from, to } of edges) {
    if (relationship === "constrains")
      add(subjects, from, byId.get(to)?.subject_key);
    else if (relationship === "supersedes") add(supersedes, from, to);
    else if (relationship === "implements")
      add(sourceFiles, to, byId.get(from)?.sourceFile);
  }
  return entities
    .filter((entity) => entity.type === "req")
    .map((entity) => ({
      id: entity.id,
      title: entity.title,
      statement: requirementStatement(entity),
      status: String(entity.status ?? "")
        .trim()
        .toLowerCase(),
      subjects: [...(subjects.get(entity.id) ?? [])],
      supersedes: [...(supersedes.get(entity.id) ?? [])],
      sourceFiles: [...(sourceFiles.get(entity.id) ?? [])],
    }));
}

/** Runs `build` on the first call only. */
function once<T>(build: () => T): () => T {
  let value: T | undefined;
  return () => {
    value ??= build();
    return value;
  };
}

function prepare(
  workspaceRoot: string,
  entities: readonly CorpusEntity[],
  edges: readonly CorpusEdge[],
  signature: string,
): Prepared {
  const key = path.resolve(workspaceRoot);
  const memo = prepared.get(key);
  if (memo?.signature === signature) return memo;
  const fileExistsCache = new Map<string, boolean>();
  const index = buildRetrievalIndex(entities, edges, {
    fileExists: (file) => {
      let exists = fileExistsCache.get(file);
      if (exists === undefined) {
        exists = existsSync(path.join(workspaceRoot, file));
        fileExistsCache.set(file, exists);
      }
      return exists;
    },
  });
  const byId = new Map(entities.map((entity) => [entity.id, entity]));
  const position = new Map(index.cards.map((card, at) => [card.id, at]));
  const credited: string[][] = index.cards.map((card) => [card.id]);
  const scenarioOwners = new Map<string, number[]>();
  for (const edge of edges) {
    if (!MEANING_LINKS.has(edge.relationship) || !byId.has(edge.to)) continue;
    const at = position.get(edge.from);
    if (at === undefined) continue;
    credited[at]?.push(edge.to);
    if (edge.relationship === "specified_by")
      scenarioOwners.set(edge.to, [...(scenarioOwners.get(edge.to) ?? []), at]);
  }
  // A fact a decision's scenario assumes, such as the forbidden situation of
  // a rejecting scenario, is credited to the decision too: a hit on it shows
  // the decision it guards.
  for (const edge of edges) {
    if (edge.relationship !== "assumes" || !byId.has(edge.to)) continue;
    for (const at of scenarioOwners.get(edge.from) ?? [])
      credited[at]?.push(edge.to);
  }
  const ids = [...new Set(credited.flat())];
  const vectorEntities = ids.map((id): SearchHintsEntity => {
    const entity = byId.get(id) as CorpusEntity;
    const text = vectorText(entity);
    return {
      id,
      type: entity.type,
      title: entity.title,
      text,
      hash: tokenSourceHash([text]),
    };
  });
  const linked = new Map<string, string>();
  for (const edge of edges) {
    if (!MEANING_LINKS.has(edge.relationship)) continue;
    const other = byId.get(edge.to);
    if (!other) continue;
    const before = linked.get(edge.from) ?? "";
    const title = String(other.title ?? other.semantic_text ?? "").trim();
    if (title && before.length < RERANK_CONTEXT_CHARS)
      linked.set(edge.from, before ? `${before}; ${title}` : title);
  }
  const fingerprint = tokenSourceHash(
    vectorEntities.map((entity) => `${entity.id} ${entity.hash}`),
  );
  const requirements = once(() => rerankRequirements(entities, edges));
  const result: Prepared = {
    signature,
    index,
    vectorEntities,
    credited: credited.map((list) => [...new Set(list)]),
    linked,
    fingerprint,
    requirements,
    rerankFingerprint: once(() =>
      tokenSourceHash([fingerprint, ...calibrationFacts(entities, edges)]),
    ),
  };
  prepared.set(key, result);
  return result;
}

/**
 * A decision's meaning score: the mean of the two best scores among its own
 * text and the scenarios, tests and facts it links, so one close entity
 * counts and two agreeing ones count more.
 */
export function creditedScore(scores: readonly number[]): number {
  const best = [...scores].sort((a, b) => b - a);
  const first = best[0] ?? 0;
  return (first + (best[1] ?? first)) / 2;
}

export async function searchDecisions(
  workspaceRoot: string,
  input: DecisionSearchInput,
): Promise<DecisionSearchResult> {
  const corpus = loadDecisionCorpus(workspaceRoot);
  const {
    index,
    vectorEntities,
    credited,
    linked,
    requirements,
    rerankFingerprint,
  } = prepare(workspaceRoot, corpus.entities, corpus.edges, corpus.signature);
  const limit = input.limit ?? DECISION_CARD_LIMIT;
  const offset = input.offset ?? 0;
  const creditedMeaning = async (
    query: string,
    ranker: MeaningRanker | undefined,
  ) => {
    const scores =
      ranker && vectorEntities.length > 0
        ? await ranker(query, vectorEntities)
        : undefined;
    return scores
      ? credited.map((ids) =>
          creditedScore(ids.map((id) => scores.get(id) ?? 0)),
        )
      : undefined;
  };
  // The ranking is fused with each decision's credited similarity, the same
  // score the meaning list orders by: a decision's scenarios, tests and facts
  // carry the user's wording more often than its own text, so a decision is
  // not outranked by a neighbour whose own text only happens to sound closer.
  // Scores below MIN_MEANING_SCORE are dropped from the fused ranking.
  const asked = (
    query: string,
    scores: readonly number[] | undefined,
    narrowed: Pick<RetrievalContext, "paths" | "types">,
  ): RetrievalContext => ({
    text: query,
    ...narrowed,
    ...(scores
      ? {
          vectorScores: scores.map((raw) =>
            raw >= MIN_MEANING_SCORE ? raw : 0,
          ),
          vectorWeight: MEANING_WEIGHT,
        }
      : {}),
  });
  const narrowed = {
    ...(input.paths && input.paths.length > 0 ? { paths: input.paths } : {}),
    ...(input.types ? { types: input.types } : {}),
  };
  const meaningScores = await creditedMeaning(input.query, input.meaning);
  const query = asked(input.query, meaningScores, narrowed);
  // At least one ranked card is read even for an empty page (limit 0), so
  // whether the question matched is judged on the ranking, not the page.
  const page = offset + Math.max(limit, 1);
  // With a meaning ranking, the decisions closest in meaning get the last
  // places of the leading window, whether or not a reranker reads them.
  const hits = meaningScores
    ? meaningOrder(index.cards, meaningScores, input.types)
    : [];
  const slotting = meaningScores
    ? slot(retrieve(index, { ...query, limit: WINDOW }).cards, hits)
    : undefined;
  const slotted: RetrievalContext = slotting
    ? { ...query, include: [...slotting.injected], order: slotting.order }
    : query;
  const hitOf = new Map(hits.map((hit) => [hit.id, hit]));
  const vectorFields = (id: string) => {
    const hit = hitOf.get(id);
    return {
      ...(slotting?.injected.has(id) ? { injected: true } : {}),
      ...(hit ? { vector: { rank: hit.rank, factor: hit.factor } } : {}),
    };
  };
  const candidatesOf = (ctx: RetrievalContext): SearchRerankCandidate[] =>
    retrieve(index, {
      ...ctx,
      limit: SEARCH_RERANK_MAX_CANDIDATES,
    }).cards.map((card) => ({
      id: card.id,
      text: [card.title, card.statement, linked.get(card.id)]
        .filter(Boolean)
        .join("\n")
        .slice(0, RERANK_TEXT_CHARS),
      score: card.score,
      coverage: card.coverage,
      scope: card.scope,
      // The evaluated configuration saw neither signal (a decision card holds
      // no such field), so both stay off until an evaluation sets them.
      nearFile: false,
      superseded: false,
      folded: card.folded,
      ...vectorFields(card.id),
    }));
  // Without a meaning ranking the search ranks by words alone, and nothing
  // reorders it.
  const reranker = meaningScores ? input.reranker : undefined;
  const decision = await reranker?.rerank({
    query: input.query,
    candidates: candidatesOf(slotted),
    ...(slotting?.contested ? { contested: true } : {}),
    corpusFingerprint: rerankFingerprint(),
    // Read from the whole knowledge base, whatever narrowed this search.
    requirements,
    workspaceRoot: path.resolve(workspaceRoot),
    ...(input.paths && input.paths.length > 0
      ? { contextPaths: input.paths }
      : {}),
    editedPaths: once(() => editedFiles(path.resolve(workspaceRoot))),
  });
  const retrieval = retrieve(index, {
    ...slotted,
    limit: page,
    ...(decision ? { order: decision.order } : {}),
  });
  const cards = retrieval.cards.slice(offset, offset + limit);
  const shown = new Set(
    retrieval.cards.flatMap((card) => [card.id, ...card.folded]),
  );
  const types = new Set(input.types ?? ["req", "adr"]);
  const meaning: MeaningItem[] = meaningScores
    ? index.cards
        .map((card, at) => ({ card, score: meaningScores[at] ?? 0 }))
        .filter(
          ({ card, score }) =>
            score >= MEANING_LIST_MIN_SCORE &&
            types.has(card.type) &&
            card.scope !== "other" &&
            card.supersededBy === undefined &&
            !shown.has(card.id),
        )
        .sort((a, b) => b.score - a.score || (a.card.id < b.card.id ? -1 : 1))
        .slice(0, MEANING_LIST_LIMIT)
        .map(({ card, score }) => ({
          id: card.id,
          title: card.title,
          score: Math.round(score * 1000) / 1000,
        }))
    : [];
  const byId = new Map(index.cards.map((card) => [card.id, card]));
  const supersededBy: Record<string, string> = {};
  for (const card of index.cards) {
    if (card.supersededBy !== undefined)
      supersededBy[card.id] = card.supersededBy;
  }
  const sources: Record<string, string> = {};
  for (const entity of corpus.entities) {
    if (typeof entity.source === "string" && entity.source !== "")
      sources[entity.id] = entity.source;
  }
  const seeds: AnswerSeed[] = [];
  const governingCards: DecisionCard[] = [];
  retrieval.cards.forEach((card, rank) => {
    const score = 1 / (rank + 1);
    if (card.coverage >= WEAK_COVERAGE) {
      if (
        card.type === "req" &&
        !NON_CURRENT_STATUS.has(card.status) &&
        supersededBy[card.id] === undefined
      )
        governingCards.push(card);
      seeds.push({
        id: card.id,
        type: card.type,
        title: card.title,
        status: card.status,
        score,
        reasons: card.evidence,
      });
    }
    for (const id of card.folded) {
      const folded = byId.get(id);
      if (folded && decisionCoverage(index, input.query, id) >= WEAK_COVERAGE)
        seeds.push({
          id,
          type: folded.type,
          title: folded.title,
          status: folded.status,
          score: score * FOLDED_SEED_SHARE,
          foldedInto: card.id,
          reasons: [`folded into ${card.id}`],
        });
    }
  });
  const [topGov, secondGov] = governingCards;
  const ambiguous =
    topGov !== undefined &&
    secondGov !== undefined &&
    topGov.coverage - secondGov.coverage < CLEAR_COVERAGE_MARGIN &&
    topGov.score > 0 &&
    secondGov.score / topGov.score >= CLOSE_SCORE_RATIO;
  const weak = seeds.length === 0;
  const confidence = offset === 0 ? decision?.confidence : undefined;
  // An answer that may miss the question names the cards' subjects, so that
  // an asker who used other words can tell that a card is about its topic.
  const subjects =
    weak || confidence === "low confidence"
      ? cardSubjectKeys(
          cards.map((card) => card.id),
          corpus.entities,
          corpus.edges,
        )
      : [];
  return {
    cards,
    retrieval,
    meaning,
    fused: meaningScores !== undefined,
    seeds: offset === 0 ? seeds : [],
    weak,
    ambiguous,
    supersededBy,
    sources,
    decisionCount: index.cards.length,
    ...(confidence !== undefined ? { confidence } : {}),
    ...(subjects.length > 0 ? { subjects } : {}),
  };
}
