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
 * What a requirement rests on (`rests_on`) outlives the requirement that first
 * stated it. A decision is often replaced for one reason while the stopgap it
 * rested on ("only one warehouse ships orders for now") still holds;
 * if the replacement drops it, a later session never learns the stopgap
 * exists. So a requirement write that adds a `supersedes` link and does not
 * set `rests_on` itself keeps what every requirement it supersedes rested on
 * (their `rests_on` and the stopgap sentences of their reasons), and a write
 * that does set `rests_on` and leaves one out is refused unless it cites the
 * person's words. Only the person can say an assumption no longer holds.
 */

import { KbRejection } from "../../cli-errors.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import type { UpsertInput } from "./types.js";

type Entity = Readonly<Record<string, unknown>>;

/** The assumptions an entity records, trimmed, without blanks. */
export function assumptionsOf(entity: Entity | undefined): string[] {
  const raw = entity?.rests_on;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
}

function sameAssumption(left: string, right: string): boolean {
  const norm = (text: string) =>
    text
      .toLowerCase()
      .replace(/\s+/g, " ")
      .replace(/[.;]+$/, "")
      .trim();
  return norm(left) === norm(right);
}

function includes(list: readonly string[], value: string): boolean {
  return list.some((member) => sameAssumption(member, value));
}

/** The requirements this write says it supersedes. */
export function supersededTargets(input: UpsertInput): string[] {
  const targets = new Set<string>();
  for (const relationship of input.relationships ?? []) {
    if (relationship.type !== "supersedes") continue;
    const from =
      typeof relationship.from === "string" ? relationship.from : input.id;
    if (from !== input.id) continue;
    if (typeof relationship.to === "string" && relationship.to !== input.id)
      targets.add(relationship.to);
  }
  return [...targets].sort();
}

function quoted(values: readonly string[]): string {
  return values.map((value) => `"${value}"`).join("; ");
}

export type CarriedAssumptions = {
  input: UpsertInput;
  notes: string[];
};

type Inherited = { from: string; assumption: string; fromReason: boolean };

/**
 * What the superseded requirements rested on: each one's `rests_on`, then the
 * stopgap sentences of its recorded reason, which is where a stopgap often
 * lives when nobody copied it into `rests_on`. A sentence that repeats an
 * assumption already inherited is left out.
 */
async function inheritedFrom(
  targets: readonly string[],
  prolog: Pick<PrologPort, "query">,
): Promise<Inherited[]> {
  const inherited: Inherited[] = [];
  const add = (from: string, assumption: string, fromReason: boolean) => {
    if (inherited.some((row) => sameAssumption(row.assumption, assumption)))
      return;
    inherited.push({ from, assumption, fromReason });
  };
  for (const target of targets) {
    const old = (await loadEntities(prolog, { id: target, type: "req" }))[0];
    for (const assumption of assumptionsOf(old)) add(target, assumption, false);
    const reason = typeof old?.rationale === "string" ? old.rationale : "";
    for (const sentence of stopgapSentences(reason))
      add(target, sentence, true);
  }
  return inherited;
}

function originRef(entity: Entity | undefined): string | undefined {
  const origin = entity?.origin;
  if (typeof origin !== "object" || origin === null) return undefined;
  const ref = (origin as Record<string, unknown>).ref;
  return typeof ref === "string" && ref.trim() !== "" ? ref.trim() : undefined;
}

/** Whether a list of assumptions keeps an inherited item, word for word or inside one entry. */
function keeps(given: readonly string[], item: Inherited): boolean {
  if (includes(given, item.assumption)) return true;
  if (!item.fromReason) return false;
  const norm = (text: string) => text.toLowerCase().replace(/\s+/g, " ");
  const wanted = norm(item.assumption).replace(/[.;]+$/, "");
  return given.some((entry) => norm(entry).includes(wanted));
}

const names = (rows: readonly Inherited[]) =>
  [...new Set(rows.map((row) => row.from))].join(", ");

/** The sentence that says which of these items came from a reason. */
function reasonClause(rows: readonly Inherited[]): string {
  const fromReason = rows.filter((row) => row.fromReason);
  if (fromReason.length === 0) return "";
  return ` ${quoted(fromReason.map((row) => row.assumption))} ${fromReason.length === 1 ? "comes" : "come"} from the recorded reason of ${names(fromReason)}, not its rests_on.`;
}

/**
 * The write with the superseded requirements' assumptions carried onto it,
 * and the notes that say what was carried or left out. A write that is not a
 * requirement's, adds no supersedes link, or supersedes requirements that
 * record no assumptions comes back unchanged with no notes.
 *
 * What a requirement rested on is its `rests_on` and the stopgap sentences of
 * its reason. A write that sets `rests_on` and leaves one out is refused
 * unless it cites the person's words, as a new `origin.ref`, for dropping it.
 */
export async function carrySupersededAssumptions(
  input: UpsertInput,
  prolog: Pick<PrologPort, "query"> | undefined,
): Promise<CarriedAssumptions> {
  if (input.type !== "req" || prolog === undefined) return { input, notes: [] };
  const targets = supersededTargets(input);
  if (targets.length === 0) return { input, notes: [] };
  const inherited = await inheritedFrom(targets, prolog);
  if (inherited.length === 0) return { input, notes: [] };
  const stored = (await loadEntities(prolog, { id: input.id, type: "req" }))[0];

  if (input.properties.rests_on !== undefined) {
    const given = assumptionsOf(input.properties);
    const left = inherited.filter((row) => !keeps(given, row));
    if (left.length === 0) return { input, notes: [] };
    const sent = originRef(input.properties as Entity);
    const cited = sent !== undefined && sent !== originRef(stored);
    if (!cited)
      throw new KbRejection(
        "VALIDATION_FAILED",
        `Upsert of ${input.id} rejected: it leaves out what ${names(left)} rested on: ${quoted(left.map((row) => row.assumption))}.${reasonClause(left)} Keep each in ${input.id}'s rests_on, or cite the person's words saying it no longer holds in origin.ref.`,
        [{ rule: "rests_on_drop_uncited", field: "properties.rests_on" }],
      );
    return {
      input,
      notes: [
        `${input.id} leaves out what ${names(left)} rested on: ${quoted(left.map((row) => row.assumption))}, on the words cited in origin.ref. Those words are the only record that it no longer holds.`,
      ],
    };
  }

  const current = assumptionsOf(stored);
  const added = inherited.filter((row) => !keeps(current, row));
  if (added.length === 0) return { input, notes: [] };
  return {
    input: {
      ...input,
      properties: {
        ...input.properties,
        rests_on: [...current, ...added.map((row) => row.assumption)],
      },
    },
    notes: [
      `${input.id} keeps what ${names(added)} rested on: ${quoted(added.map((row) => row.assumption))}.${reasonClause(added)} A replaced decision does not end its assumptions; remove one from ${input.id}'s rests_on only when the person says it no longer holds.`,
    ],
  };
}

/** Words that say outright that what a reason rests on holds only for now. */
const STRONG_STOPGAP_CUE =
  /\b(for now|for the time being|temporar(?:y|ily)|stopgap|since (?:no ?one|nobody)|nobody (?:is|has|uses)|no one (?:is|has|uses)|at the moment|simplest thing)\b/i;

/** Words that often mark a stopgap but just as often mean something else. */
const WEAK_STOPGAP_CUE = /\b(until|as long as|currently only)\b/i;

const MAX_STOPGAP_SENTENCES = 2;

function sentencesOf(reason: string): string[] {
  return reason
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * The sentences of a reason that read like a stopgap, strongest cue first and
 * in reading order within a strength, at most two. A weak cue such as "until"
 * often matches an unrelated sentence, so every matching sentence is quoted
 * rather than the first.
 */
export function stopgapSentences(reason: string): string[] {
  const sentences = sentencesOf(reason);
  const strong = sentences.filter((part) => STRONG_STOPGAP_CUE.test(part));
  const weak = sentences.filter(
    (part) => !STRONG_STOPGAP_CUE.test(part) && WEAK_STOPGAP_CUE.test(part),
  );
  return [...strong, ...weak].slice(0, MAX_STOPGAP_SENTENCES);
}

/**
 * A note when a requirement's reason reads like a stopgap but it records no
 * assumptions: the sentences that say so, and where they belong. A reason is
 * rewritten when the decision changes; an assumption is carried.
 */
export function stopgapNote(
  id: string,
  before: Entity | undefined,
  after: Entity,
): string | undefined {
  const reason = typeof after.rationale === "string" ? after.rationale : "";
  if (reason === "" || assumptionsOf(after).length > 0) return undefined;
  if (before !== undefined && before.rationale === after.rationale)
    return undefined;
  const found = stopgapSentences(reason);
  if (found.length === 0) return undefined;
  return `${id}'s reason rests on something that may not last: ${quoted(found)}. If the person said it, record it in ${id}'s rests_on in their words, so it stays with the decision when the decision is replaced.`;
}

/**
 * A note when an update rewrites a requirement's reason, records no
 * assumptions, and the old reason had a stopgap sentence the new one no
 * longer contains: the sentence that was dropped. Without it the stopgap
 * leaves with the old wording and nothing records that it ever held.
 */
export function droppedStopgapNote(
  id: string,
  before: Entity | undefined,
  after: Entity,
): string | undefined {
  if (before === undefined || assumptionsOf(after).length > 0) return undefined;
  const old = typeof before.rationale === "string" ? before.rationale : "";
  if (old === "" || before.rationale === after.rationale) return undefined;
  const reason = typeof after.rationale === "string" ? after.rationale : "";
  const remaining = sentencesOf(reason);
  const dropped = stopgapSentences(old).filter(
    (sentence) => !includes(remaining, sentence),
  );
  if (dropped.length === 0) return undefined;
  return `${id}'s new reason drops what it rested on: ${quoted(dropped)}. If it still holds, record it in ${id}'s rests_on; if the person said it no longer holds, cite their words in origin.ref.`;
}

/**
 * The notes of a requirement write as `nextActions` entries, so a client that
 * keeps only `status` and `nextActions` still reads them. They are advice, so
 * none is required.
 */
export function noteActions(
  notes: readonly string[],
): Array<{ operation: string; reason: string; required: false }> {
  return notes.map((reason) => ({
    operation: "kb_upsert",
    reason,
    required: false,
  }));
}
