import { describe, expect, it } from "bun:test";

import { extractQuantities } from "../src/structural-features.js";

describe("a number followed by a word every object answers to", () => {
  it.each([
    "constructor",
    "toString",
    "valueOf",
    "hasOwnProperty",
    "Constructor",
  ])("reads each such word as a unit of its own count", (word) => {
    expect(extractQuantities(`at most 30 ${word}`)).toEqual(
      extractQuantities("at most 30 orders"),
    );
    expect(extractQuantities(`at most 30 ${word}`)[0]).toMatchObject({
      dimension: "scalar",
      canonicalValue: 30,
    });
  });
});
