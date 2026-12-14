import { describe, expect, test } from "bun:test";
import {
  compilerFingerprintReason,
  failedSourceKeepsSemanticBaseline,
  semanticBoundaryEnforced,
  sourceExtractionFailure,
} from "../../src/commands/sync/cache.js";

const base = { hash: "h", message: "m" };

describe("failedSourceKeepsSemanticBaseline", () => {
  test("a source with a semantic contract never keeps the baseline", () => {
    expect(
      failedSourceKeepsSemanticBaseline(
        { ...base, semanticContract: true, baseline: true } as never,
        "x",
      ),
    ).toBe(false);
  });

  test("legacy failures keep the baseline only when flagged", () => {
    expect(
      failedSourceKeepsSemanticBaseline(
        { ...base, baseline: true } as never,
        "x",
      ),
    ).toBe(true);
    expect(failedSourceKeepsSemanticBaseline(base as never, "x")).toBe(false);
  });

  test("previously compiled sources keep it while their prose hash is unchanged", () => {
    const failure = { ...base, semanticHash: "same" } as never;
    expect(failedSourceKeepsSemanticBaseline(failure, "same")).toBe(true);
    expect(failedSourceKeepsSemanticBaseline(failure, "other")).toBe(false);
  });
});

describe("sync cache readers on a corrupt cache", () => {
  const corrupt = {
    existsSync: () => true,
    readFileSync: () => "{not json",
  } as never;

  test("sourceExtractionFailure treats unreadable JSON as no failures", () => {
    expect(
      sourceExtractionFailure("/ws", "/store", "a.md", corrupt),
    ).toBeUndefined();
  });

  test("compilerFingerprintReason treats unreadable JSON as no reason", () => {
    expect(compilerFingerprintReason("/store", corrupt)).toBeNull();
  });
});

describe("semanticBoundaryEnforced", () => {
  const accepted = {
    advertisedContract: false,
    cached: true,
    inBaseline: false,
    previousFailure: undefined,
    previousContract: false,
    previousSemanticHash: "same",
    sourceHash: "same",
  } as const;

  test("a requirement that states a contract is always judged", () => {
    expect(
      semanticBoundaryEnforced({ ...accepted, advertisedContract: true }),
    ).toBe(true);
  });

  test("a compiled requirement with unchanged prose keeps its legacy treatment", () => {
    expect(semanticBoundaryEnforced(accepted)).toBe(false);
  });

  test("a source the store has not compiled is new authoring unless the baseline holds it", () => {
    const fresh = {
      ...accepted,
      cached: false,
      previousContract: undefined,
      previousSemanticHash: undefined,
    };
    expect(semanticBoundaryEnforced(fresh)).toBe(true);
    expect(semanticBoundaryEnforced({ ...fresh, inBaseline: true })).toBe(
      false,
    );
  });

  test("a requirement that compiled with a contract keeps being judged", () => {
    expect(
      semanticBoundaryEnforced({ ...accepted, previousContract: true }),
    ).toBe(true);
  });

  test("changed prose is judged again", () => {
    expect(semanticBoundaryEnforced({ ...accepted, sourceHash: "other" })).toBe(
      true,
    );
  });

  test("a source that failed extraction is judged by what it last compiled with", () => {
    const previousFailure = { hash: "h", message: "m", semanticHash: "same" };
    expect(semanticBoundaryEnforced({ ...accepted, previousFailure })).toBe(
      false,
    );
    expect(
      semanticBoundaryEnforced({
        ...accepted,
        previousFailure,
        sourceHash: "other",
      }),
    ).toBe(true);
  });
});
