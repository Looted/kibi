import { afterEach, describe, expect, test } from "bun:test";
import {
  DEFAULT_PROLOG_TIMEOUT_MS,
  PROLOG_TIMEOUT_ENV,
  getBranchOverride,
  getKbPlPathOverride,
  getPrologTimeoutMs,
  isCliDebugEnabled,
  isCliTraceEnabled,
  isCliTraceOrDebugEnabled,
  isPrologDebugEnabled,
} from "../src/env.js";

const originalEnv = { ...process.env };

afterEach(() => {
  for (const key of Object.keys(process.env)) {
    if (!(key in originalEnv)) Reflect.deleteProperty(process.env, key);
  }
  for (const [key, value] of Object.entries(originalEnv)) {
    if (value === undefined) Reflect.deleteProperty(process.env, key);
    else process.env[key] = value;
  }
});

/** Bun >=1.4 coerces undefined assignments into the string "undefined". */
function unsetEnv(key: string) {
  Reflect.deleteProperty(process.env, key);
}

describe("cli env helpers", () => {
  test("getBranchOverride preserves the exact branch override", () => {
    process.env.KIBI_BRANCH = "  feature/test  ";
    expect(getBranchOverride()).toBe("  feature/test  ");

    process.env.KIBI_BRANCH = " ";
    expect(getBranchOverride()).toBe(" ");

    unsetEnv("KIBI_BRANCH");
    expect(getBranchOverride()).toBeUndefined();
  });

  test("getKbPlPathOverride returns kb.pl override", () => {
    process.env.KIBI_KB_PL_PATH = "/tmp/kb.pl";
    expect(getKbPlPathOverride()).toBe("/tmp/kb.pl");

    process.env.KIBI_KB_PL_PATH = "";
    expect(getKbPlPathOverride()).toBe("");

    unsetEnv("KIBI_KB_PL_PATH");
    expect(getKbPlPathOverride()).toBeUndefined();
  });

  test("debug and trace helpers reflect env flags", () => {
    process.env.KIBI_DEBUG = "";
    process.env.KIBI_TRACE = "";
    process.env.KIBI_PROLOG_DEBUG = "";

    expect(isCliDebugEnabled()).toBe(false);
    expect(isCliTraceEnabled()).toBe(false);
    expect(isCliTraceOrDebugEnabled()).toBe(false);
    expect(isPrologDebugEnabled()).toBe(false);

    process.env.KIBI_DEBUG = "1";
    expect(isCliDebugEnabled()).toBe(true);
    expect(isCliTraceOrDebugEnabled()).toBe(true);

    process.env.KIBI_DEBUG = "";
    process.env.KIBI_TRACE = "1";
    process.env.KIBI_PROLOG_DEBUG = "1";

    expect(isCliTraceEnabled()).toBe(true);
    expect(isCliTraceOrDebugEnabled()).toBe(true);
    expect(isPrologDebugEnabled()).toBe(true);
  });
});

describe("branch override edge cases", () => {
  test("an empty KIBI_BRANCH is no override", () => {
    process.env.KIBI_BRANCH = "";
    expect(getBranchOverride()).toBeUndefined();
  });
});

describe("getPrologTimeoutMs", () => {
  test("uses DEFAULT_PROLOG_TIMEOUT_MS and PROLOG_TIMEOUT_ENV", () => {
    expect(DEFAULT_PROLOG_TIMEOUT_MS).toBe(120_000);
    expect(PROLOG_TIMEOUT_ENV).toBe("KIBI_PROLOG_TIMEOUT_MS");
    unsetEnv(PROLOG_TIMEOUT_ENV);
    expect(getPrologTimeoutMs()).toBe(120_000);
    expect(getPrologTimeoutMs(undefined, 30_000)).toBe(30_000);
  });

  test("prefers an explicit timeout over KIBI_PROLOG_TIMEOUT_MS", () => {
    process.env[PROLOG_TIMEOUT_ENV] = "240000";
    expect(getPrologTimeoutMs(5_000)).toBe(5_000);
    expect(getPrologTimeoutMs(0)).toBe(0);
  });

  test("parses positive integer KIBI_PROLOG_TIMEOUT_MS values with whitespace", () => {
    process.env[PROLOG_TIMEOUT_ENV] = "  180000  ";
    expect(getPrologTimeoutMs()).toBe(180_000);
    process.env[PROLOG_TIMEOUT_ENV] = "1";
    expect(getPrologTimeoutMs(undefined, 30_000)).toBe(1);
  });

  test("falls back on empty, non-integer, non-positive, or unsafe values", () => {
    for (const invalid of [
      "",
      "   ",
      "0",
      "-100",
      "12.5",
      "1.0",
      "1e3",
      "120ms",
      "ms120",
      "100 200",
      "+100",
      "abc",
      "99999999999999999999",
    ]) {
      process.env[PROLOG_TIMEOUT_ENV] = invalid;
      expect(getPrologTimeoutMs(undefined, 45_000)).toBe(45_000);
    }
  });
});
