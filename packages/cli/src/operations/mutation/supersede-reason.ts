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
 * What a requirement was written for outlives the requirement that first
 * stated it. A decision is often replaced for one reason while the reason it
 * was first made still applies; if the replacement records only the new
 * reason, a later session reads a closed record to learn why the rule exists.
 * So a write that adds a `supersedes` link either carries the reason of every
 * requirement it supersedes (its reason holds each of that reason's
 * sentences) or drops it explicitly: `dropsReason` quotes words that
 * origin.ref cites, which is where the person's words are recorded. A write
 * that does neither is refused with the call that carries the reason.
 */

import {
  reasonCarried,
  withEarlierReason,
} from "@getkibi/agent-core/reason-text";
import { KbRejection } from "../../cli-errors.js";
import {
  MIN_WHY_CHANGED_WORDS,
  WHY_THIS_CHANGED_HEADING,
  wordCount,
} from "../../decision-firmness.js";
import { toPrologAtom } from "../../prolog/codec.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import { withoutChangeNotes } from "../../search-answer.js";
import { supersededTargets } from "./assumptions.js";
import { type ReasonContext, reasonRead } from "./reason-note.js";
import type { UpsertInput } from "./types.js";

type Entity = Readonly<Record<string, unknown>>;

/** The refusal's fixed rule, as telemetry and the retry read it. */
export const SUPERSEDE_REASON_ISSUE = {
  rule: "supersede_reason_dropped",
  field: "why",
} as const;

/** Words a `dropsReason` must hold to be read as the person's words. */
const MIN_DROP_WORDS = 2;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function words(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** A requirement a write supersedes and the reason it recorded. */
export type EarlierRecordedReason = { id: string; reason: string };

/** What a supersede write says about the reasons it replaces. */
export type SupersedeReasons = {
  /** The reason the write leaves the requirement with, when it has one. */
  reason: string | undefined;
  /** Superseded requirements whose reason is neither carried nor dropped. */
  gaps: EarlierRecordedReason[];
  /** Superseded requirements whose reason is dropped on cited words. */
  dropped: EarlierRecordedReason[];
};

/** The supersedes links this write adds: the stored ones are not asked again. */
async function addedTargets(
  input: UpsertInput,
  prolog: Pick<PrologPort, "query">,
): Promise<string[]> {
  const added: string[] = [];
  for (const target of supersededTargets(input)) {
    const stored = await prolog.query(
      `kb_relationship(supersedes, ${toPrologAtom(input.id)}, ${toPrologAtom(target)})`,
    );
    if (!stored.success) added.push(target);
  }
  return added;
}

/**
 * A superseded requirement's reason in full: its `rationale` field, else the
 * section of its body that records one. A reason read from a linked decision
 * record is that record's, not the requirement's, so it is not carried.
 */
async function earlierReason(
  old: Entity,
  id: string,
  context: ReasonContext,
): Promise<string | undefined> {
  const why = await reasonRead(old, id, context);
  if (!why.recorded || why.from === "adr") return undefined;
  if (why.from !== "rationale") return why.text;
  return withoutChangeNotes(text(old.rationale).split(/\r?\n/))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}

/** The reason a write leaves the requirement with: sent, else stored. */
async function reasonAfter(
  input: UpsertInput,
  context: ReasonContext,
): Promise<string | undefined> {
  const sent =
    text(input.why) ||
    text((input.properties as Entity | undefined)?.rationale);
  if (sent !== "") return sent;
  const stored = (
    await loadEntities(context.prolog, { id: input.id, type: "req" })
  )[0];
  if (stored === undefined) return undefined;
  const why = await reasonRead(stored, input.id, context);
  return why.recorded ? text(stored.rationale) || why.text : undefined;
}

/** The words origin.ref cites: the write's own, else the stored requirement's. */
async function citedWords(
  input: UpsertInput,
  context: ReasonContext,
): Promise<string> {
  const sent = text(
    ((input.properties as Entity | undefined)?.origin as Entity | undefined)
      ?.ref,
  );
  if (sent !== "") return sent;
  const stored = (
    await loadEntities(context.prolog, { id: input.id, type: "req" })
  )[0];
  return text((stored?.origin as Entity | undefined)?.ref);
}

/**
 * Whether `dropped` is the person's words dropping an earlier reason: at
 * least {@link MIN_DROP_WORDS} words that occur in the words cited as
 * origin.ref.
 */
export function dropsOnCitedWords(dropped: unknown, cited: string): boolean {
  const own = words(text(dropped));
  return (
    own.split(" ").length >= MIN_DROP_WORDS &&
    ` ${words(cited)} `.includes(` ${own} `)
  );
}

/**
 * What a write that adds supersedes links does with the reason of each
 * superseded requirement that records one: carries it, drops it on cited
 * words, or leaves it behind (a gap). Empty for a write that is not a
 * requirement's or supersedes nothing new.
 */
export async function supersedeReasons(
  input: UpsertInput,
  context: ReasonContext,
): Promise<SupersedeReasons> {
  const none: SupersedeReasons = { reason: undefined, gaps: [], dropped: [] };
  if (input.type !== "req") return none;
  const targets = await addedTargets(input, context.prolog);
  if (targets.length === 0) return none;
  const reason = await reasonAfter(input, context);
  const earlier: EarlierRecordedReason[] = [];
  for (const id of targets) {
    const old = (await loadEntities(context.prolog, { id, type: "req" }))[0];
    const own =
      old === undefined ? undefined : await earlierReason(old, id, context);
    if (own !== undefined && own !== "") earlier.push({ id, reason: own });
  }
  const left = earlier.filter((row) => !reasonCarried(reason, row.reason));
  if (left.length === 0) return { ...none, reason };
  const dropping = dropsOnCitedWords(
    (input as { dropsReason?: unknown }).dropsReason,
    await citedWords(input, context),
  );
  return dropping
    ? { reason, gaps: [], dropped: left }
    : { reason, gaps: left, dropped: [] };
}

/** The reason with every gap's earlier reason carried onto it. */
export function carriedReason(
  reason: string | undefined,
  gaps: readonly EarlierRecordedReason[],
): string {
  return gaps.reduce(
    (carried: string | undefined, gap) =>
      withEarlierReason(carried, gap.reason),
    reason,
  ) as string;
}

/**
 * Each earlier reason whole: the check asks for every sentence of it, so a
 * quote that is cut leaves the retry short of sentences it will look for.
 */
function quoted(rows: readonly EarlierRecordedReason[]): string {
  return rows.map((row) => `${row.id}: "${row.reason}"`).join("; ");
}

/** The refusal for a supersede that neither carries nor drops a reason. */
export function supersedeReasonRefusal(
  id: string,
  reasons: SupersedeReasons,
): KbRejection {
  const { gaps } = reasons;
  const names = gaps.map((gap) => gap.id).join(", ");
  return new KbRejection(
    "VALIDATION_FAILED",
    `Upsert of ${id} rejected: it supersedes ${names}, and the reason sent for ${id} neither carries nor drops the reason recorded there. Earlier reason: ${quoted(gaps)}. Carry it: put the earlier reason in why after ${id}'s own (the retry does). Drop it only on the person's words: cite them in origin.ref (quote in kb_record) and send the same words as dropsReason.`,
    [SUPERSEDE_REASON_ISSUE],
  );
}

/** The note for a reason dropped on the words origin.ref cites. */
export function droppedReasonNote(
  id: string,
  dropped: readonly EarlierRecordedReason[],
  words: string,
): string {
  return `${id} leaves out the reason of ${dropped.map((row) => row.id).join(", ")} on the words it cites: "${words}". Those words are the only record that it no longer applies.`;
}

/**
 * Refuses a write that adds a supersedes link and neither carries nor drops
 * the superseded requirement's reason (the caller adds the retry that carries
 * it, see {@link carriedReason}); returns the notes of a write that drops one
 * on cited words.
 */
export async function assertSupersededReasons(
  input: UpsertInput,
  context: ReasonContext,
): Promise<string[]> {
  const reasons = await supersedeReasons(input, context);
  if (reasons.gaps.length > 0) throw supersedeReasonRefusal(input.id, reasons);
  return reasons.dropped.length === 0
    ? []
    : [
        droppedReasonNote(
          input.id,
          reasons.dropped,
          text((input as { dropsReason?: unknown }).dropsReason),
        ),
      ];
}

/**
 * The refusal of a reason too short to become the replacement's
 * '## Why this changed' section, the same from kb_supersede, kb_upsert and
 * kb_record so the routes agree.
 */
export function whyTooShortRefusal(input: {
  replaced: string;
  replacement: string;
  why: string;
  dropped: boolean;
}): KbRejection {
  const count = wordCount(input.why);
  return new KbRejection(
    "VALIDATION_FAILED",
    `The reason for replacing ${input.replaced} is ${count} words and must be at least ${MIN_WHY_CHANGED_WORDS}, because it becomes ${input.replacement}'s '## ${WHY_THIS_CHANGED_HEADING}' section, which kb_check blocks below that. Send why with the evidence or the person's instruction that changed the rule${input.dropped ? " (the reason of the replaced rule is dropped, so none is carried to make up the length)" : ""}.`,
    [{ rule: "why_too_short", field: "why" }],
  );
}
