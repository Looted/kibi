import { describe, expect, test } from "bun:test";
import {
  CELL_TIMEOUT_MS_REQUIREMENT,
  DEFAULT_CELL_TIMEOUT_MS,
  MAX_CELL_TIMEOUT_MS,
  isValidCellTimeoutMs,
  parseCellTimeoutMs,
} from "../runtime/cell-timeout";

describe("cell timeout", () => {
  test("accepts whole milliseconds up to the bound", () => {
    expect(isValidCellTimeoutMs(DEFAULT_CELL_TIMEOUT_MS)).toBe(true);
    expect(isValidCellTimeoutMs(1)).toBe(true);
    expect(isValidCellTimeoutMs(MAX_CELL_TIMEOUT_MS)).toBe(true);
    for (const bad of [0, -1, 1.5, MAX_CELL_TIMEOUT_MS + 1, Number.NaN, "5"])
      expect(isValidCellTimeoutMs(bad)).toBe(false);
  });

  test("parses only canonical positive integers", () => {
    expect(parseCellTimeoutMs("600000")).toBe(600_000);
    for (const bad of ["", "0", "01", "-3", "1e3", "1.0", "3600001", " 5"])
      expect(parseCellTimeoutMs(bad)).toBeUndefined();
    expect(CELL_TIMEOUT_MS_REQUIREMENT).toContain("3600000");
  });
});
