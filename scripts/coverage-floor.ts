import { readFileSync } from "node:fs";
import { join } from "node:path";

const FLOOR_FILE = join(import.meta.dir, "coverage-floor.json");

/**
 * The repository's unit line-coverage ratchet, in percent. It is stored only
 * in scripts/coverage-floor.json: raise it (never lower it) when coverage
 * improves, until it reaches 100.
 */
export function readUnitLineFloor(path: string = FLOOR_FILE): number {
  const parsed: unknown = JSON.parse(readFileSync(path, "utf8"));
  const floor = (parsed as { unitLineFloor?: unknown }).unitLineFloor;
  if (typeof floor !== "number" || !(floor >= 0 && floor <= 100)) {
    throw new Error(`${path}: unitLineFloor must be a number from 0 to 100`);
  }
  return floor;
}

/** Percent rounded down to 0.1, the value to store as the next floor. */
export function floorTo(percent: number): number {
  return Math.floor(percent * 10 + 1e-9) / 10;
}

export function describeDistanceToFull(
  linesFound: number,
  linesHit: number,
): string {
  const missing = linesFound - linesHit;
  if (missing <= 0) return "Unit line coverage is 100%.";
  const gap = (100 - (linesHit / linesFound) * 100).toFixed(2);
  return `${gap} percentage points (${missing} of ${linesFound} executable lines) short of 100%.`;
}
