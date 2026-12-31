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
 * In-domain pseudo-nulls: each probe is a requirement's own title, paired with
 * the requirements of other areas that share the most words with it. Their
 * best scores are what a question gets from this knowledge base when the
 * cards do not answer it. A title is never paired with its own area.
 */

import { createHash } from "node:crypto";

import type { SearchRerankRequirement } from "@getkibi/plugin-sdk";

/** Names the construction; cached scores of another one are not reused. */
export const PSEUDO_NULL_VERSION = "kibi.cross-area-nulls.v2";

/** Most probes of one knowledge base, and the candidates each is paired with. */
export const PSEUDO_NULL_PROBES = 20;
export const PSEUDO_NULL_DISTRACTORS = 3;

const QUERY_CHARS = 240;
const DOCUMENT_CHARS = 750;
const MIN_TOKENS = 4;
/** Statuses that no longer govern, as retrieval reads them. */
const RETIRED = new Set([
  "superseded",
  "deprecated",
  "rejected",
  "retired",
  "obsolete",
  "archived",
]);
/** A key segment this many subject keys start with tells no areas apart. */
const NEARLY_ALL = 0.9;
const STOPWORDS = new Set(
  "the and for with that this these those from into onto over under its are was were been being has have had not but nor only also any all each every other another such than then when where which while who whom whose what how why can could may might must shall should will would does did done one two than they them their there here our your his her per via out off own same too very use used uses using".split(
    " ",
  ),
);

/** The words of a text that carry its subject. */
export function contentTokens(text: string): Set<string> {
  return new Set(
    (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
      (token) =>
        token.length >= 3 && !/^\d+$/.test(token) && !STOPWORDS.has(token),
    ),
  );
}

/** The subject key a requirement's area is read from. */
const subjectKey = (requirement: SearchRerankRequirement): string[] =>
  [...requirement.subjects].sort()[0]?.toLowerCase().split(".") ?? [];

/**
 * The leading segments all, or nearly all, subject keys share, such as the
 * name of the product: each still leaves a segment that tells areas apart.
 */
export function sharedPrefix(
  requirements: readonly SearchRerankRequirement[],
): string[] {
  const keys = requirements.map(subjectKey).filter((key) => key.length > 0);
  const prefix: string[] = [];
  for (;;) {
    const counts = new Map<string, number>();
    for (const key of keys) {
      const at = prefix.length;
      if (
        key.length > at + 1 &&
        prefix.every((segment, depth) => key[depth] === segment)
      )
        counts.set(key[at] as string, (counts.get(key[at] as string) ?? 0) + 1);
    }
    const common = [...counts].find(
      ([, count]) => count >= NEARLY_ALL * keys.length,
    );
    if (common === undefined) return prefix;
    prefix.push(common[0]);
  }
}

/**
 * The part of the knowledge base a requirement belongs to: the first segment
 * of its subject key, or else of its id, after the shared prefix.
 */
export function areaOf(
  requirement: SearchRerankRequirement,
  prefix: readonly string[],
): string {
  const key = subjectKey(requirement);
  const words =
    key.length > 0
      ? key
      : requirement.id.replace(/^REQ-/i, "").toLowerCase().split(/[-_]/);
  let at = 0;
  // Past the prefix nothing matches, and the last word always stays.
  while (at < words.length - 1 && words[at] === prefix[at]) at += 1;
  return words[at] as string;
}

const order = (value: string) =>
  // rationale: the frozen order reads twelve digits; only a collision of those
  // would tell the whole digest apart from them.
  // Stryker disable next-line MethodExpression
  createHash("sha256")
    .update(value)
    .digest("hex")
    .slice(0, 12);

const byHash = (a: string, b: string) => order(a).localeCompare(order(b));

/** For each requirement, every one a chain of supersessions ties to it. */
function supersessionGroups(
  requirements: readonly SearchRerankRequirement[],
): (id: string) => ReadonlySet<string> {
  const linked = new Map<string, Set<string>>();
  const link = (from: string, to: string) =>
    linked.set(from, (linked.get(from) ?? new Set<string>()).add(to));
  for (const requirement of requirements)
    for (const old of requirement.supersedes) {
      link(requirement.id, old);
      link(old, requirement.id);
    }
  return (id) => {
    const group = new Set([id]);
    // A set visits what is added to it while it is walked.
    for (const member of group)
      for (const next of linked.get(member) ?? []) group.add(next);
    return group;
  };
}

type Entry = Readonly<{
  id: string;
  area: string;
  /** Whether a subject fact places it. */
  modelled: boolean;
  title: string;
  statement: string;
  tokens: ReadonlySet<string>;
}>;

/** The current requirements with enough words to tell them apart. */
function pool(requirements: readonly SearchRerankRequirement[]): Entry[] {
  const replaced = new Set(requirements.flatMap((r) => r.supersedes));
  const current = requirements.filter(
    (r) => !RETIRED.has(r.status.toLowerCase()) && !replaced.has(r.id),
  );
  const prefix = sharedPrefix(current);
  return current
    .map((r) => ({
      id: r.id,
      area: areaOf(r, prefix),
      modelled: r.subjects.length > 0,
      title: r.title,
      statement: r.statement,
      tokens: contentTokens(`${r.title} ${r.statement}`),
    }))
    .filter((entry) => entry.tokens.size >= MIN_TOKENS)
    .sort((a, b) => byHash(a.id, b.id));
}

/**
 * Evenly spaced requirements of the pool laid out by modelling and area, so
 * that each gets the share of probes it has of the knowledge base.
 */
function probes(entries: readonly Entry[]): Entry[] {
  const laidOut = [...entries].sort(
    (a, b) =>
      Number(b.modelled) - Number(a.modelled) ||
      byHash(a.area, b.area) ||
      byHash(a.id, b.id),
  );
  const count = Math.min(PSEUDO_NULL_PROBES, laidOut.length);
  return Array.from(
    { length: count },
    (_, at) =>
      laidOut[Math.floor(((at + 0.5) * laidOut.length) / count)] as Entry,
  );
}

export type PseudoNull = Readonly<{ query: string; documents: string[] }>;

/** The question and candidate pairs whose best scores form the baseline. */
export function pseudoNulls(
  requirements: readonly SearchRerankRequirement[],
): PseudoNull[] {
  const entries = pool(requirements);
  const counts = new Map<string, number>();
  for (const entry of entries)
    for (const token of entry.tokens)
      counts.set(token, (counts.get(token) ?? 0) + 1);
  const idf = (token: string) =>
    Math.log(1 + entries.length / (counts.get(token) as number));
  const similarity = (probe: Entry, candidate: Entry) => {
    const shared = [...probe.tokens].filter((t) => candidate.tokens.has(t));
    if (shared.length > 0)
      return (
        shared.reduce((sum, token) => sum + idf(token), 0) +
        0.25 * (shared.length / candidate.tokens.size)
      );
    const long = [...candidate.tokens].filter((t) => t.length >= 4);
    return (
      0.35 *
      [...probe.tokens].filter(
        (token) =>
          token.length >= 4 &&
          long.some((other) => other.includes(token) || token.includes(other)),
      ).length
    );
  };
  const groupOf = supersessionGroups(requirements);
  return probes(entries).flatMap((probe): PseudoNull[] => {
    const related = groupOf(probe.id);
    const foreign = entries.filter(
      (entry) => entry.area !== probe.area && !related.has(entry.id),
    );
    // Too few requirements of other areas give no pair to learn from.
    if (foreign.length < PSEUDO_NULL_DISTRACTORS) return [];
    const documents = foreign
      .map((entry) => ({ entry, score: similarity(probe, entry) }))
      // A stable sort: ties keep the order of the hashed ids.
      .sort((a, b) => b.score - a.score)
      .slice(0, PSEUDO_NULL_DISTRACTORS)
      .map(({ entry }) =>
        `${entry.title}\n${entry.statement}`.slice(0, DOCUMENT_CHARS),
      );
    return [
      {
        query: (probe.title || probe.statement).slice(0, QUERY_CHARS),
        documents,
      },
    ];
  });
}
