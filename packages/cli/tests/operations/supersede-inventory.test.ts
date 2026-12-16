import { afterEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { inventoryRequirementReferences } from "../../src/operations/supersede/inventory.js";
import { retargetManifestRelationships } from "../../src/operations/supersede/manifest-retarget.js";

const roots: string[] = [];

function workspace(files: Record<string, string>): string {
  const root = mkdtempSync(path.join(tmpdir(), "kibi-inventory-"));
  roots.push(root);
  for (const [file, text] of Object.entries(files)) {
    const target = path.join(root, file);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, text);
  }
  return root;
}

afterEach(() => {
  for (const root of roots.splice(0))
    rmSync(root, { recursive: true, force: true });
});

const REQUIREMENT = `---
id: REQ-cap
type: req
title: Cap
semantic_inventory:
  - claim_key: CLAIM-0000000000000001
    claim_text: Cap is 25
---
Cap is 25.
`;

describe("the supersede reference inventory", () => {
  test("lists every source line that names the requirement, with file and line, and not a longer id", () => {
    const root = workspace({
      ".kb/requirements/REQ-cap.md": REQUIREMENT,
      "src/limit.ts":
        "export const a = 1;\n// @REQ-cap holds here\nexport const b = 2; // REQ-cap\n// REQ-cap-other is a different rule\n",
      "docs/notes.md": "See REQ-cap.\n",
    });
    const inventory = inventoryRequirementReferences(root, "REQ-cap");
    expect(
      inventory.sourceTags.map(({ path: file, line }) => `${file}:${line}`),
    ).toEqual(["docs/notes.md:1", "src/limit.ts:2", "src/limit.ts:3"]);
    expect(inventory.claimKeys).toEqual(["CLAIM-0000000000000001"]);
    expect(inventory.entityFile).toBe(".kb/requirements/REQ-cap.md");
  });

  test("reads edges from shards, the symbol manifest and document frontmatter", () => {
    const root = workspace({
      ".kb/requirements/REQ-cap.md": REQUIREMENT,
      ".kb/relationships/ab.yaml":
        "relationships:\n  - id: rel-000000000001\n    type: implements\n    from: SYM-limit\n    to: REQ-cap\n    created_at: 2026-01-01T00:00:00.000Z\n    created_by: test\n    source: .kb/symbols.yaml\n",
      ".kb/symbols.yaml":
        "symbols:\n  - id: SYM-other\n    relationships:\n      - type: implements\n        target: REQ-cap\n  - id: SYM-legacy\n    links:\n      - REQ-cap\n",
      ".kb/scenarios/SCEN-cap.md":
        "---\nid: SCEN-cap\ntype: scenario\nlinks:\n  - type: validates\n    target: REQ-cap\n---\nbody\n",
    });
    const inventory = inventoryRequirementReferences(root, "REQ-cap");
    const seen = inventory.edges.map(
      ({ type, from, to, direction }) => `${direction} ${type} ${from} ${to}`,
    );
    expect(seen).toContain("in implements SYM-limit REQ-cap");
    expect(seen).toContain("in implements SYM-other REQ-cap");
    expect(seen).toContain("in implements SYM-legacy REQ-cap");
    expect(seen).toContain("in validates SCEN-cap REQ-cap");
  });

  test("reports the same inventory twice and reads no file outside the workspace listing", () => {
    const root = workspace({
      ".kb/requirements/REQ-cap.md": REQUIREMENT,
      "node_modules/pkg/index.js": "// REQ-cap\n",
      "src/a.ts": "// REQ-cap\n",
    });
    const first = inventoryRequirementReferences(root, "REQ-cap");
    expect(inventoryRequirementReferences(root, "REQ-cap")).toEqual(first);
    expect(first.sourceTags.map(({ path: file }) => file)).toEqual([
      "src/a.ts",
    ]);
  });
});

describe("retargetManifestRelationships", () => {
  const manifest = [
    "# header comment",
    "symbols:",
    "  - id: SYM-a",
    "    relationships:",
    "      - type: implements",
    "        target: REQ-old",
    "      - type: covered_by",
    "        target: TEST-1",
    "  - id: SYM-b",
    "    relationships:",
    "      - type: implements",
    "        target: REQ-old",
    "      - type: implements",
    "        target: REQ-new",
    "  - id: SYM-c",
    "    links:",
    "      - REQ-old",
    "",
  ].join("\n");

  test("retargets only the named links and keeps the rest byte for byte", () => {
    const { body, moved } = retargetManifestRelationships(manifest, [
      { symbolId: "SYM-a", type: "implements", from: "REQ-old", to: "REQ-new" },
      { symbolId: "SYM-c", type: "implements", from: "REQ-old", to: "REQ-new" },
    ]);
    expect(moved).toHaveLength(2);
    expect(body).toContain("# header comment");
    expect(body).toContain("- id: SYM-a");
    expect(body.match(/REQ-old/g)?.length).toBe(1);
    expect(body).toContain("target: TEST-1");
  });

  test("drops a link that already names the new target instead of duplicating it", () => {
    const { body } = retargetManifestRelationships(manifest, [
      { symbolId: "SYM-b", type: "implements", from: "REQ-old", to: "REQ-new" },
    ]);
    const symbolB = body.slice(
      body.indexOf("id: SYM-b"),
      body.indexOf("id: SYM-c"),
    );
    expect(symbolB.match(/REQ-new/g)?.length).toBe(1);
    expect(symbolB).not.toContain("REQ-old");
  });

  test("returns the text unchanged when no listed relationship is present", () => {
    const result = retargetManifestRelationships(manifest, [
      {
        symbolId: "SYM-missing",
        type: "implements",
        from: "REQ-old",
        to: "REQ-new",
      },
    ]);
    expect(result.body).toBe(manifest);
    expect(result.moved).toEqual([]);
    expect(
      retargetManifestRelationships("not: [a symbols list]\n", []).body,
    ).toBe("not: [a symbols list]\n");
  });

  test("refuses a manifest that is not valid YAML", () => {
    expect(() =>
      retargetManifestRelationships("symbols: [unclosed\n", []),
    ).toThrow("invalid YAML");
  });
});
