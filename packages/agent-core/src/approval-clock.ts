/**
 * The approval clock of a must requirement an agent wrote: how long it has
 * waited for a person's approval. `kibi check`, signoff and the open
 * assumptions judge the same age, so they share it.
 */

/** Days an implemented must requirement may wait for a person's approval. */
export const UNAPPROVED_IMPLEMENTED_GRACE_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * How far past the check an approval clock may start and still count as a
 * real date: a day absorbs clock skew between machines and a date written in
 * a time zone ahead of UTC.
 */
export const APPROVAL_CLOCK_SKEW_MS = DAY_MS;

/** An ISO-8601 date, optionally with a time and zone offset. */
export const ISO_TIMESTAMP_PATTERN =
  "^\\d{4}-\\d{2}-\\d{2}(?:[T ]\\d{2}:\\d{2}(?::\\d{2}(?:\\.\\d+)?)?(?:Z|[+-]\\d{2}:?\\d{2})?)?$";

const ISO_DATE_TIME = new RegExp(ISO_TIMESTAMP_PATTERN);

/**
 * The time an ISO 8601 date or timestamp names, or NaN when the value is not
 * one: free text such as "yesterday", or a calendar day or time that does not
 * exist (2026-02-30, 2026-13-45T00:00:00Z, 23:60).
 */
function isoDateTime(value: string): number {
  if (!ISO_DATE_TIME.test(value)) return Number.NaN;
  const [year, month, day] = value.slice(0, 10).split("-").map(Number) as [
    number,
    number,
    number,
  ];
  // Date.parse rolls a day past the month's end into the next month.
  if (new Date(Date.UTC(year, month - 1, day)).getUTCDate() !== day)
    return Number.NaN;
  return Date.parse(value);
}

/**
 * Why `value` cannot start a requirement's approval clock at `checkedAt`:
 * `not-a-date` when it is no ISO 8601 date, `future` when it lies more than
 * {@link APPROVAL_CLOCK_SKEW_MS} after the check. Undefined for a usable date.
 */
export function approvalDateProblem(
  value: string,
  checkedAt: string,
): "not-a-date" | "future" | undefined {
  const started = isoDateTime(value);
  if (Number.isNaN(started)) return "not-a-date";
  return started - Date.parse(checkedAt) > APPROVAL_CLOCK_SKEW_MS
    ? "future"
    : undefined;
}

/**
 * Whether a requirement whose approval clock started at `since` has waited
 * longer than the grace period at `checkedAt`. A missing date, one that is
 * not an ISO 8601 date and one in the future count as old: nothing shows the
 * requirement is new, and a date nobody could have recorded yet must not keep
 * the rule quiet.
 */
export function pastApprovalGrace(since: string, checkedAt: string): boolean {
  const checked = Date.parse(checkedAt);
  if (Number.isNaN(checked) || approvalDateProblem(since, checkedAt))
    return true;
  return (
    checked - isoDateTime(since) > UNAPPROVED_IMPLEMENTED_GRACE_DAYS * DAY_MS
  );
}
