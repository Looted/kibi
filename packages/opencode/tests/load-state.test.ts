import { expect, test } from "bun:test";
import { isV1Loaded, markV1Loaded, resetV1Loaded } from "../src/load-state";

test("a process that has not run the v1 entry reports it not loaded", () => {
  resetV1Loaded();
  expect(isV1Loaded()).toBe(false);
});

test("marking and resetting the shared module", () => {
  markV1Loaded();
  expect(isV1Loaded()).toBe(true);
  resetV1Loaded();
  expect(isV1Loaded()).toBe(false);
});

test("the mark sits under a registered symbol that every installed copy shares", () => {
  const key = Symbol.for("@getkibi/opencode.v1-loaded");
  const marks = globalThis as { [key: symbol]: unknown };
  markV1Loaded();
  expect(marks[key]).toBe(true);
  resetV1Loaded();
  expect(marks[key]).toBe(false);
});

test("a second copy of the module sees the first copy's mark", async () => {
  // Kilo loads `server` from one install of the package and `setup` from
  // another; a query string makes Bun evaluate the module a second time.
  const other = (await import(
    `../src/load-state.ts?copy=${"second"}`
  )) as typeof import("../src/load-state");
  resetV1Loaded();
  expect(other.markV1Loaded).not.toBe(markV1Loaded);
  expect(other.isV1Loaded()).toBe(false);
  markV1Loaded();
  expect(other.isV1Loaded()).toBe(true);
  other.resetV1Loaded();
  expect(isV1Loaded()).toBe(false);
});
