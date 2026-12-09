import { describe, expect, test } from "bun:test";
import {
  type AmbiguousManifestEntry,
  createAmbiguousManifestEntryDiagnostics,
} from "../../src/traceability/staged-diagnostics.js";

const ambiguous = new Map<string, AmbiguousManifestEntry>([
  [
    "src/panel.ts:PANEL_ROWS",
    {
      sourceFile: "src/panel.ts",
      title: "PANEL_ROWS",
      ids: ["SYM-A", "SYM-B"],
    },
  ],
]);

function changed(file: string, name: string) {
  return { name, location: { file } };
}

describe("createAmbiguousManifestEntryDiagnostics", () => {
  test("a changed symbol with colliding manifest entries is a blocking error", () => {
    const diagnostics = createAmbiguousManifestEntryDiagnostics(
      [
        changed("src/panel.ts", "PANEL_ROWS"),
        changed("src/panel.ts", "PANEL_ROWS"),
      ],
      ambiguous,
      ".kb/symbols.yaml",
    );
    expect(diagnostics).toStrictEqual([
      {
        id: "duplicate_symbol_manifest_entries",
        severity: "error",
        blocking: true,
        category: "symbol",
        entityId: "SYM-A",
        source: ".kb/symbols.yaml",
        files: [".kb/symbols.yaml", "src/panel.ts"],
        docs: ["docs/symbol-traceability-taxonomy.md"],
        message:
          "Manifest entries SYM-A, SYM-B share title PANEL_ROWS and source src/panel.ts, so none of their links can be attached to the changed symbol.",
        suggestion:
          "Merge the entries into one (keep every link on it) or give each a distinct title in .kb/symbols.yaml, then stage the manifest with the code.",
        evidence: {
          candidateIds: ["SYM-A", "SYM-B"],
          title: "PANEL_ROWS",
          sourceFile: "src/panel.ts",
        },
      },
    ]);
  });

  test("symbols that do not collide are not reported", () => {
    expect(
      createAmbiguousManifestEntryDiagnostics(
        [
          changed("src/panel.ts", "OTHER"),
          changed("src/other.ts", "PANEL_ROWS"),
        ],
        ambiguous,
        ".kb/symbols.yaml",
      ),
    ).toStrictEqual([]);
  });
});
