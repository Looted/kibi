/**
 * How a requirement's reason is carried from the requirement it replaces and
 * shown beside a requirement that replaced others. Writes, search answers,
 * queries and hooks share this, so a reason survives a replacement and an
 * unrecorded one is said to be unrecorded rather than left out.
 */

import { clipClause, sentencesOf } from "./assumption-text.js";

/** What is shown for a requirement that records no reason. */
export const REASON_NOT_RECORDED = "reason not recorded";

/** Text that says the person gave no reason, as an import writes it. */
const PLACEHOLDER = /^\s*reason\s+not\s+stated\b/i;

/** A reason as it compares: lower case, without punctuation or repeated spacing. */
function words(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** The reason text, or undefined when it is blank or the import placeholder. */
export function recordedReasonText(
  reason: string | undefined,
): string | undefined {
  const trimmed = (reason ?? "").replace(/\s+/g, " ").trim();
  return trimmed === "" || PLACEHOLDER.test(trimmed) ? undefined : trimmed;
}

/**
 * Whether `reason` carries `earlier`: every sentence of the earlier reason
 * occurs in it, compared without case, punctuation or spacing.
 */
export function reasonCarried(
  reason: string | undefined,
  earlier: string,
): boolean {
  const held = ` ${words(reason ?? "")} `;
  // A reason cut for display keeps its opening and closing sentences around
  // an ellipsis: each piece must occur, not the pieces run together.
  return earlier
    .split("…")
    .flatMap((piece) => sentencesOf(piece))
    .every((sentence) => {
      const own = words(sentence);
      return own === "" || held.includes(` ${own} `);
    });
}

/** `reason` followed by the earlier reason, unless it already carries it. */
export function withEarlierReason(
  reason: string | undefined,
  earlier: string,
): string {
  const own = (reason ?? "").trim();
  if (own === "" || PLACEHOLDER.test(own)) return earlier.trim();
  return reasonCarried(own, earlier) ? own : `${own} ${earlier.trim()}`;
}

/** A requirement a current one supersedes and the reason it recorded. */
export type EarlierReason = {
  id: string;
  /** The recorded reason; absent when the requirement records none. */
  reason?: string;
  /** Says `reason` is not the whole reason and the call that shows it whole. */
  cut?: string;
};

/** The note for a reason shown cut, with the call that shows it whole. */
export function reasonCutCall(id: string): string {
  return `reason cut; kb_query ${JSON.stringify({ id })} shows it whole`;
}

/** Earlier requirements a result lists at most. */
export const MAX_EARLIER_REASONS = 4;
/** Characters of one earlier reason a result keeps. */
export const EARLIER_REASON_CHARS = 160;

/** One earlier requirement as `REQ-x (superseded): "reason"`. */
function earlierEntry(row: EarlierReason, limit: number): string {
  const reason = recordedReasonText(row.reason);
  if (reason === undefined)
    return `${row.id} (superseded): ${REASON_NOT_RECORDED}`;
  const shown = clipClause(reason, limit);
  // A reason cut here, or before it reached this text, says so.
  const note =
    shown !== reason || row.cut !== undefined
      ? ` (${row.cut ?? reasonCutCall(row.id)})`
      : "";
  return `${row.id} (superseded): ${JSON.stringify(shown)}${note}`;
}

/**
 * `earlier reasons: REQ-x (superseded): "…"; REQ-y (superseded): reason not
 * recorded`, at most {@link MAX_EARLIER_REASONS} requirements, each reason cut
 * at a clause boundary to {@link EARLIER_REASON_CHARS} and marked as cut with
 * the call that shows it whole; with `maxChars` the
 * text fits it, shorter reasons first, then fewer requirements. Undefined for
 * none, or when not even the first fits.
 */
export function earlierReasonsText(
  rows: readonly EarlierReason[] | undefined,
  options: { maxChars?: number } = {},
): string | undefined {
  const listed = (rows ?? []).slice(0, MAX_EARLIER_REASONS);
  if (listed.length === 0) return undefined;
  const head = "earlier reasons: ";
  const fits = (text: string) =>
    options.maxChars === undefined || text.length <= options.maxChars;
  const more = (rows ?? []).length - listed.length;
  for (let count = listed.length; count > 0; count -= 1) {
    const unlisted = more + listed.length - count;
    for (const limit of [EARLIER_REASON_CHARS, 80, 40]) {
      const text = `${head}${listed
        .slice(0, count)
        .map((row) => earlierEntry(row, limit))
        .join("; ")}${unlisted > 0 ? ` +${unlisted} more` : ""}`;
      if (fits(text)) return text;
    }
  }
  return undefined;
}

/**
 * The sentence that asks the agent to record the reason a firm requirement
 * lacks, when the person has given one. It never asks for a reason of the
 * agent's own.
 */
export const RECORD_REASON_ASK =
  "If the person has given one, record it as why (kb_upsert or kb_record), in their words.";

/**
 * One line for the firm requirements a hook showed that record no reason, or
 * undefined for none: which they are, and {@link RECORD_REASON_ASK}.
 */
export function missingReasonAsk(ids: readonly string[]): string | undefined {
  if (ids.length === 0) return undefined;
  return `No reason is recorded for ${ids.join(", ")}. ${RECORD_REASON_ASK}`;
}

/**
 * The step a firm-edit review puts first for firm requirements that record no
 * reason: the person may have given one while asking for the change, and the
 * agent is the one placed to record it. Undefined for none.
 */
export function recordReasonStep(ids: readonly string[]): string | undefined {
  if (ids.length === 0) return undefined;
  return `No reason is recorded for ${ids.join(", ")}. Ask the person why, then record the reason they gave as why (kb_upsert or kb_record), in their words, or, only if they say they gave none, record that with their words.`;
}

/** The placeholder a ready `why` input holds until the person's words replace it. */
export const RECORD_REASON_PLACEHOLDER =
  "<the reason the person gave, in their words>";

/** The placeholder for the person's words a firm requirement's write cites as `approval_ref`. */
export const RECORD_REASON_QUOTE_PLACEHOLDER =
  "<the person's words that gave the reason, quoted>";
