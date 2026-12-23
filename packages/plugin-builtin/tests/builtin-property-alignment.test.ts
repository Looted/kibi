import { describe, expect, it } from "bun:test";
import { NEW_PROPERTY_CHOICE } from "@getkibi/plugin-sdk";
import {
  BuiltinPropertyAlignment,
  createBuiltinPropertyAlignment,
  propertyDimensionsCompatible,
} from "../src/vocabulary/builtin-property-alignment.js";

describe("BuiltinPropertyAlignment", () => {
  it("checks physical dimension compatibility with unknown/undefined pass-through", () => {
    expect(propertyDimensionsCompatible(undefined, "seconds")).toBe(true);
    expect(propertyDimensionsCompatible("seconds", undefined)).toBe(true);
    expect(propertyDimensionsCompatible("unknown", "bytes")).toBe(true);
    expect(propertyDimensionsCompatible("seconds", "unknown")).toBe(true);
    expect(propertyDimensionsCompatible("seconds", "seconds")).toBe(true);
    expect(propertyDimensionsCompatible("seconds", "bytes")).toBe(false);
  });

  it("matches normalized property keys within compatible dimensions and leaves synonyms or cross-dimension candidates as new_property", () => {
    const provider = createBuiltinPropertyAlignment();
    expect(provider).toBeInstanceOf(BuiltinPropertyAlignment);
    expect(provider.id).toBe("kibi-plugin-builtin.property-alignment");

    const res = provider.rankProperties({
      clauses: [
        {
          claimKey: "exact-norm",
          text: "Cache TTL is 30 minutes.",
          subjectKey: "cache.response",
          proposedPropertyKey: "Cache-TTL",
          valueDimension: "seconds",
          candidates: [
            { propertyKey: "cache_ttl", valueDimension: "seconds" },
            { propertyKey: "max_bytes", valueDimension: "bytes" },
          ],
        },
        {
          claimKey: "cross-dim",
          text: "Cache TTL is 30 minutes.",
          subjectKey: "cache.response",
          proposedPropertyKey: "limit",
          valueDimension: "seconds",
          candidates: [{ propertyKey: "limit", valueDimension: "bytes" }],
        },
        {
          claimKey: "synonym",
          text: "Cached responses expire after 1800 seconds.",
          subjectKey: "cache.response",
          proposedPropertyKey: "entry_lifetime",
          valueDimension: "seconds",
          candidates: [{ propertyKey: "ttl", valueDimension: "seconds" }],
        },
        {
          claimKey: "blank-key",
          text: "Blank proposed property key must not match a blank candidate.",
          subjectKey: "cache.response",
          proposedPropertyKey: "   ",
          valueDimension: "seconds",
          candidates: [{ propertyKey: "---", valueDimension: "seconds" }],
        },
      ],
    });

    expect(res.decisions).toEqual([
      { claimKey: "exact-norm", choice: "cache_ttl", confidence: 1 },
      { claimKey: "cross-dim", choice: NEW_PROPERTY_CHOICE, confidence: 1 },
      { claimKey: "synonym", choice: NEW_PROPERTY_CHOICE, confidence: 1 },
      { claimKey: "blank-key", choice: NEW_PROPERTY_CHOICE, confidence: 1 },
    ]);
  });
});
