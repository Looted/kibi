import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { SnapshotDanglingRelationshipError } from "../../../src/traceability/snapshot-knowledge.js";
import { type StagedHarness, entry, stagedHarness } from "./staged-harness.js";

const MANIFEST = ".kb/symbols.yaml";
const SIDES = { headTree: "OURS", incoming: [{ commit: "C", tree: "THEIRS" }] };
const RECORD = { entity: { id: "SYM-lost" }, relationships: [] };

let h: StagedHarness;
let shown: string[];
let manifestText: string;
beforeEach(() => {
  h = stagedHarness();
  shown = [];
  manifestText = "symbols:\n  - id: SYM-a\n# note\n";
  h.world.git = (args) => {
    if (args[0] === "show") {
      shown.push(args[1] as string);
      return manifestText;
    }
    if (args[0] === "ls-tree") return "";
    throw new Error(`unexpected git ${args.join(" ")}`);
  };
});
afterEach(() => h.restore());

const rules = () =>
  (h.output().violations as Array<{ rule: string }>).map(
    (violation) => violation.rule,
  );

describe("the staged manifest layout", () => {
  test("a staged drifted manifest is a finding, read from the staged tree", async () => {
    h.world.inventory = [entry(MANIFEST, { analysisDepth: "metadata" })];
    expect(await h.run()).toBe(1);
    expect(shown).toContain(`HEAD:${MANIFEST}`);
    expect(rules()).toStrictEqual(["symbols-manifest-layout"]);
    expect(await h.run({ dryRun: true })).toBe(0);
  });

  test("the finding is printed under its rule", async () => {
    h.world.inventory = [entry(MANIFEST, { analysisDepth: "metadata" })];
    await h.run({ format: "table" });
    expect(h.logs.join("\n")).toContain(
      "[symbols-manifest-layout] .kb/symbols.yaml is not in the canonical layout",
    );
  });

  test("a deleted manifest, or another staged file, is not compared", async () => {
    for (const inventory of [
      [entry(MANIFEST, { status: "D", analysisDepth: "metadata" })],
      [entry("notes.txt")],
    ]) {
      h.world.inventory = inventory;
      shown.length = 0;
      expect(await h.run()).toBe(0);
      expect(shown).not.toContain(`HEAD:${MANIFEST}`);
    }
  });
});

describe("what a merge dropped", () => {
  test("an empty inventory with nothing dropped ends early", async () => {
    expect(await h.run({ format: "table" })).toBe(0);
    h.world.snapshot.mergeSides = SIDES;
    expect(await h.run({ format: "table" })).toBe(0);
    expect(
      h.logs.filter((line) => line.includes("No staged files found.")),
    ).toHaveLength(2);
    expect(h.calls.mergeDroppedSymbolRecords).toHaveLength(1);
  });

  test("outside a merge no knowledge is read to look for drops", async () => {
    await h.run();
    expect(h.calls.readSnapshotKnowledge).toBeUndefined();
    expect(h.calls.mergeDroppedSymbolRecords).toBeUndefined();
  });

  test("a drop reaches the firm-edit gate and coverage with nothing staged", async () => {
    h.world.snapshot.mergeSides = SIDES;
    h.world.entities = [{ entity: { id: "E" }, relationships: [] }];
    h.set("mergeDroppedSymbolRecords", () => [RECORD]);
    h.set("judgeMergeDroppedRecords", () => ({
      coverageIds: ["SYM-lost"],
      warnings: [],
    }));
    await h.run();
    // Asked once to decide there is work, and once for what was lost.
    expect(h.calls.mergeDroppedSymbolRecords).toHaveLength(2);
    for (const [asked] of h.calls.mergeDroppedSymbolRecords ?? [])
      expect(asked).toMatchObject({ sides: SIDES, result: h.world.entities });
    expect(h.calls.judgeMergeDroppedRecords?.[0]).toStrictEqual([
      [RECORD],
      h.world.entities,
    ]);
    expect(h.calls.stagedFirmEditGateOptions?.[0]?.[0]).toMatchObject({
      mergedRecords: [RECORD],
    });
    expect(h.calls.validateStagedSymbolCoverage?.[0]?.[0]).toMatchObject({
      extraSymbolIds: ["SYM-lost"],
    });
  });
});

describe("a dropped link's warning", () => {
  const warning = {
    id: "merge_dropped_code_link",
    severity: "warning",
    blocking: false,
    symbolId: "SYM-lost",
    linkType: "covered_by",
    target: "TEST-a",
    message: "dropped.",
    suggestion: "Restore it.",
  };
  beforeEach(() => {
    h.world.snapshot.mergeSides = SIDES;
    h.world.entities = [{ entity: { id: "E" }, relationships: [] }];
    h.set("mergeDroppedSymbolRecords", () => [RECORD]);
    h.set("judgeMergeDroppedRecords", () => ({
      coverageIds: [],
      warnings: [warning],
    }));
  });

  test("is printed and does not block", async () => {
    expect(await h.run({ format: "table" })).toBe(0);
    expect(h.logs.join("\n")).toContain("Warning: dropped. Restore it.");
    expect(h.calls.judgeMergeDroppedRecords?.[0]).toStrictEqual([
      [RECORD],
      h.world.entities,
    ]);
  });

  test("is listed as an advisory in JSON", async () => {
    expect(await h.run()).toBe(0);
    expect(h.output().advisories).toMatchObject([warning]);
  });
});

describe("a link with a missing endpoint", () => {
  beforeEach(() => {
    h.world.inventory = [entry("notes.txt")];
    h.set("readSnapshotKnowledge", () => {
      throw new SnapshotDanglingRelationshipError([
        { type: "relates_to", from: "REQ-a", to: "REQ-b" },
      ]);
    });
  });

  test("is a finding that a dry run does not block on", async () => {
    expect(await h.run()).toBe(1);
    expect(rules()).toStrictEqual(["no-dangling-refs"]);
    expect(h.errors).toStrictEqual([]);
    expect(await h.run({ dryRun: true })).toBe(0);
  });

  test("is printed under its rule", async () => {
    await h.run({ format: "table" });
    expect(h.logs.join("\n")).toContain(
      "[no-dangling-refs] REQ-a relates_to REQ-b, but",
    );
  });
});
