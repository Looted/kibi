import { describe, expect, it } from "bun:test";
import type { ExtractionResult } from "../../src/extractors/markdown.js";
import { symbolProjection } from "../../src/traceability/temp-kb.js";

function entity(
  id: string,
  type: string,
  to: [string, string][] = [],
): ExtractionResult {
  return {
    entity: { id, type, title: id } as ExtractionResult["entity"],
    relationships: to.map(([rel, target]) => ({
      type: rel,
      from: id,
      to: target,
    })) as ExtractionResult["relationships"],
  };
}

const ids = (results: ExtractionResult[]) => results.map((r) => r.entity.id);

describe("symbolProjection", () => {
  const entities = [
    entity("REQ-1", "req"),
    entity("TEST-1", "test"),
    entity("FLAG-1", "flag", [["guards", "SYM-guarded"]]),
    entity("SYM-guarded", "symbol", [["implements", "REQ-1"]]),
    entity("SYM-a", "symbol", [["implements", "REQ-1"]]),
    entity("SYM-b", "symbol", [["covered_by", "TEST-1"]]),
    entity("SYM-c", "symbol"),
  ];

  it("starts with every entity that is not a symbol and the symbols they name", () => {
    expect(ids(symbolProjection(entities).base)).toEqual([
      "REQ-1",
      "TEST-1",
      "FLAG-1",
      "SYM-guarded",
    ]);
  });

  it("adds only the named symbols, once", () => {
    const projection = symbolProjection(entities);
    expect(ids(projection.select(["SYM-b", "SYM-missing", "SYM-b"]))).toEqual([
      "SYM-b",
    ]);
    // A symbol the base already holds is not projected a second time.
    expect(ids(projection.select(["SYM-guarded", "SYM-a"]))).toEqual(["SYM-a"]);
    expect(ids(projection.select(["SYM-a"]))).toEqual([]);
  });

  it("follows relationships between symbols so no endpoint is missing", () => {
    const chain = [
      entity("SYM-1", "symbol", [["covered_by", "SYM-2"]]),
      entity("SYM-2", "symbol", [["covered_by", "SYM-3"]]),
      entity("SYM-3", "symbol"),
      entity("SYM-4", "symbol"),
    ];
    expect(ids(symbolProjection(chain).select(["SYM-1"]))).toEqual([
      "SYM-1",
      "SYM-2",
      "SYM-3",
    ]);
  });

  it("selects nothing without a changed symbol", () => {
    expect(ids(symbolProjection(entities).select([]))).toEqual([]);
  });
});
