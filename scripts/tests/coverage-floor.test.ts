import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  describeDistanceToFull,
  floorTo,
  readUnitLineFloor,
} from "../coverage-floor";

const roots: string[] = [];
afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true });
});

function floorFile(content: string): string {
  const root = mkdtempSync(join(tmpdir(), "kibi-floor-"));
  roots.push(root);
  const path = join(root, "floor.json");
  writeFileSync(path, content);
  return path;
}

describe("readUnitLineFloor", () => {
  test("reads the committed floor, which is never below the old 50% gate", () => {
    const floor = readUnitLineFloor();
    expect(floor).toBeGreaterThan(50);
    expect(floor).toBeLessThanOrEqual(100);
  });

  test("reads a valid file and rejects invalid values", () => {
    expect(readUnitLineFloor(floorFile('{"unitLineFloor": 98.2}'))).toBe(98.2);
    for (const bad of [
      "{}",
      '{"unitLineFloor":"9"}',
      '{"unitLineFloor":101}',
    ]) {
      expect(() => readUnitLineFloor(floorFile(bad))).toThrow(/unitLineFloor/);
    }
  });
});

describe("floorTo", () => {
  test("rounds down to 0.1", () => {
    expect(floorTo(97.5024)).toBe(97.5);
    expect(floorTo(97.99)).toBe(97.9);
    expect(floorTo(100)).toBe(100);
  });
});

describe("describeDistanceToFull", () => {
  test("states the gap, or full coverage", () => {
    expect(describeDistanceToFull(200, 190)).toBe(
      "5.00 percentage points (10 of 200 executable lines) short of 100%.",
    );
    expect(describeDistanceToFull(5, 5)).toBe("Unit line coverage is 100%.");
  });
});
