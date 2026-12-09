/**
 * Wall-clock limit for one target cell when the operator sets none. A correct
 * requirement split takes 50 to 70 tool events and up to about four minutes
 * on a low-effort target, so a three-minute limit cut off correct answers.
 */
export const DEFAULT_CELL_TIMEOUT_MS = 300_000;

/**
 * Longest wall-clock limit an operator may set for one target cell: an hour is
 * already far past any cell a working model needs, and a larger value hides a
 * hung host instead of bounding it.
 */
export const MAX_CELL_TIMEOUT_MS = 3_600_000;

/** True for a whole number of milliseconds from 1 to {@link MAX_CELL_TIMEOUT_MS}. */
export function isValidCellTimeoutMs(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= MAX_CELL_TIMEOUT_MS
  );
}

/**
 * Parse an operator-supplied `--cell-timeout-ms` value. Returns `undefined`
 * for anything but a canonical positive integer within the bound, so each CLI
 * raises its own usage error.
 */
export function parseCellTimeoutMs(raw: string): number | undefined {
  if (!/^[1-9][0-9]*$/.test(raw)) return undefined;
  const parsed = Number(raw);
  return isValidCellTimeoutMs(parsed) ? parsed : undefined;
}

/** The usage text every `--cell-timeout-ms` error shares. */
export const CELL_TIMEOUT_MS_REQUIREMENT = `--cell-timeout-ms must be an integer from 1 to ${MAX_CELL_TIMEOUT_MS}`;
