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
 * cards do not answer it.
 */

import { createHash } from "node:crypto";

import type { SearchRerankRequirement } from "@getkibi/plugin-sdk";

/** Names the construction; cached scores of another one are not reused. */
export const PSEUDO_NULL_VERSION = "kibi.cross-area-nulls.v1";

/** Most probes of one knowledge base, and the candidates each is paired with. */
export const PSEUDO_NULL_PROBES = 20;
export const PSEUDO_NULL_DISTRACTORS = 3;

const QUERY_CHARS = 240;
const DOCUMENT_CHARS = 750;
const MIN_TOKENS = 4;
const RETIRED = new Set(["superseded", "deprecated", "retired"]);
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

/** The part of the knowledge base a requirement belongs to. */
export function areaOf(requirement: SearchRerankRequirement): string {
  const subject = [...requirement.subjects].sort()[0];
  const name =
    subject === undefined
      ? (requirement.id.replace(/^REQ-/i, "").split(/[-_]/)[0] as string)
      : (subject.split(".")[0] as string);
  return name.toLowerCase();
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
  title: string;
  statement: string;
  tokens: ReadonlySet<string>;
}>;

/** The current requirements with enough words to tell them apart. */
function pool(requirements: readonly SearchRerankRequirement[]): Entry[] {
  const replaced = new Set(requirements.flatMap((r) => r.supersedes));
  return requirements
    .filter((r) => !RETIRED.has(r.status.toLowerCase()) && !replaced.has(r.id))
    .map((r) => ({
      id: r.id,
      area: areaOf(r),
      title: r.title,
      statement: r.statement,
      tokens: contentTokens(`${r.title} ${r.statement}`),
    }))
    .filter((entry) => entry.tokens.size >= MIN_TOKENS)
    .sort((a, b) => byHash(a.id, b.id));
}

/** One requirement of each area in turn, until there are enough. */
function probes(entries: readonly Entry[]): Entry[] {
  const areas = new Map<string, Entry[]>();
  for (const entry of entries)
    areas.set(entry.area, [...(areas.get(entry.area) ?? []), entry]);
  const queues = [...areas.keys()]
    .sort(byHash)
    .map((area) => areas.get(area) as Entry[]);
  const rounds = Math.max(0, ...queues.map((queue) => queue.length));
  return Array.from({ length: rounds }, (_, round) =>
    queues.flatMap((queue) => queue.slice(round, round + 1)),
  )
    .flat()
    .slice(0, PSEUDO_NULL_PROBES);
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
    const others = entries.filter((entry) => !related.has(entry.id));
    const foreign = others.filter((entry) => entry.area !== probe.area);
    const documents = (
      foreign.length >= PSEUDO_NULL_DISTRACTORS ? foreign : others
    )
      .map((entry) => ({ entry, score: similarity(probe, entry) }))
      // A stable sort: ties keep the order of the hashed ids.
      .sort((a, b) => b.score - a.score)
      .slice(0, PSEUDO_NULL_DISTRACTORS)
      .map(({ entry }) =>
        `${entry.title}\n${entry.statement}`.slice(0, DOCUMENT_CHARS),
      );
    return documents.length > 0
      ? [
          {
            query: (probe.title || probe.statement).slice(0, QUERY_CHARS),
            documents,
          },
        ]
      : [];
  });
}
