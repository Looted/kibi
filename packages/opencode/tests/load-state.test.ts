import { expect, test } from "bun:test";
import { isV1Loaded, markV1Loaded, resetV1Loaded } from "../src/load-state";

test("a process that has not run the v1 entry reports it not loaded", async () => {
  // A copy of the module with its own state, as a fresh process would have.
  const fresh = (await import(
    `../src/load-state.ts?fresh=${Date.now()}`
  )) as typeof import("../src/load-state");
  expect(fresh.isV1Loaded()).toBe(false);
  fresh.markV1Loaded();
  expect(fresh.isV1Loaded()).toBe(true);
  fresh.resetV1Loaded();
  expect(fresh.isV1Loaded()).toBe(false);
});

test("marking and resetting the shared module", () => {
  markV1Loaded();
  expect(isV1Loaded()).toBe(true);
  resetV1Loaded();
  expect(isV1Loaded()).toBe(false);
});
