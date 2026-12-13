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
 * (their `rests_on` and the stopgap sentences of their reasons). A write that
 * does set `rests_on` and leaves one out gets it back, unless `origin.ref`
 * quotes the person saying it no longer holds. Only the person can say an
 * assumption no longer holds.
 */

import {
  exceptionClauses,
  holdsAssumption,
  restsOnCoversException,
  sameAssumption,
  saysNoLongerHolds,
  sentencesOf,
  stopgapSentences,
} from "@getkibi/agent-core/assumption-text";
import { requirementSemanticText } from "../../extractors/markdown.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import type { UpsertInput } from "./types.js";

export { stopgapSentences };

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
  return item.fromReason && holdsAssumption(given, item.assumption);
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
 * its reason. A write that sets `rests_on` and leaves one out keeps it in the
 * written list, unless `origin.ref` quotes the person saying it no longer
 * holds ({@link saysNoLongerHolds}).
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
    const released = left.filter(
      (row) => sent !== undefined && saysNoLongerHolds(sent, row.assumption),
    );
    const kept = left.filter((row) => !released.includes(row));
    const notes: string[] = [];
    if (kept.length > 0)
      notes.push(
        `${input.id} keeps what ${names(kept)} rested on, though the rests_on sent left it out: ${quoted(kept.map((row) => row.assumption))}.${reasonClause(kept)} Only the person can say it no longer holds: quote their words saying so in origin.ref to leave it out of ${input.id}'s rests_on.`,
      );
    if (released.length > 0)
      notes.push(
        `${input.id} leaves out what ${names(released)} rested on: ${quoted(released.map((row) => row.assumption))}, on the words cited in origin.ref. Those words are the only record that it no longer holds.`,
      );
    return {
      input:
        kept.length === 0
          ? input
          : {
              ...input,
              properties: {
                ...input.properties,
                rests_on: [...given, ...kept.map((row) => row.assumption)],
              },
            },
      notes,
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

/** What an exception footing step needs of a requirement write. */
export type ExceptionFootingInput = {
  id: string;
  /** The statement the write leaves the requirement with. */
  statement: string;
  /** Whether the write sets or changes the statement or `rests_on`. */
  changed: boolean;
  /** The requirement as written. */
  after: Entity;
};

/**
 * The step a requirement write gets when its statement leaves something out
 * of its rule ("left untouched", "except") and its `rests_on` holds nothing
 * the person said about that: the person's reason for leaving it out is the
 * footing that stops being true later, and it is usually dropped. Only a
 * write that sets or changes the statement or `rests_on` is asked, so a
 * write that only links is not. A requirement the agent chose itself has no
 * person to ask. It is required, so an agent that skips advice still asks.
 */
export function exceptionFootingAction(
  input: ExceptionFootingInput,
): ExceptionFootingStep | undefined {
  if (!input.changed) return undefined;
  const origin = input.after.origin;
  const kind =
    typeof origin === "object" && origin !== null
      ? (origin as Record<string, unknown>).kind
      : undefined;
  if (kind === "agent") return undefined;
  const held = assumptionsOf(input.after);
  const quote = originRef(input.after);
  const clause = exceptionClauses(input.statement).find(
    (candidate) => !restsOnCoversException(candidate, held, quote),
  );
  if (clause === undefined) return undefined;
  const { id } = input;
  return {
    operation: "kb_upsert",
    reason: `${id} leaves "${clause}" out of its rule, and its rests_on holds nothing the person said about that. Ask for, or quote from what they said, their reason for leaving it out (how many, whose, for how long, who handles it) and record it in ${id}'s rests_on in their words; a reason that may not last is what a later change needs to know.`,
    required: true,
  };
}

/**
 * What {@link exceptionFootingAction} needs of a requirement write: the
 * statement is the body the requirement ends with, and the write counts as
 * changing it when the requirement is new, sends a body or `rests_on`, or
 * has a title or semantic text that differs from the stored one.
 */
export function exceptionFootingInput(
  input: UpsertInput,
  created: boolean,
  before: Entity | undefined,
  after: Entity,
  body: string,
): ExceptionFootingInput {
  const text = (value: unknown) => (typeof value === "string" ? value : "");
  const fromBody = requirementSemanticText(body).trim();
  const statement = fromBody || text(after.semantic_text) || text(after.title);
  const differs = (key: string) => text(before?.[key]) !== text(after[key]);
  return {
    id: input.id,
    statement,
    after,
    changed:
      created ||
      input.document?.body !== undefined ||
      input.properties.rests_on !== undefined ||
      differs("title") ||
      differs("semantic_text"),
  };
}

export type ExceptionFootingStep = {
  operation: "kb_upsert";
  reason: string;
  required: true;
};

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
