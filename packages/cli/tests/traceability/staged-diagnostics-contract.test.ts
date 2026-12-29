import { describe, expect, test } from "bun:test";
import type {
  KibiImpactEvidence,
  KibiImpactMode,
  KibiImpactSymbolsManifest,
  KibiImpactSymbolsManifestFileDetail,
} from "../../src/traceability/evidence-model.js";
import {
  type AmbiguousManifestEntry,
  type KibiImpactDiagnostic,
  collectStagedKibiDiagnostics,
  createAmbiguousManifestEntryDiagnostics,
  createPendingSymbolDiagnostics,
} from "../../src/traceability/staged-diagnostics.js";

const DOC = "docs/cli-reference.md#staged-impact-evidence";
const BASE_SUGGESTION = (manifest: string) =>
  `Query Kibi via MCP before deciding. MCP writes update KB state but do not stage tracked evidence; also stage requirement/scenario/test/fact/symbol markdown or authored ${manifest} metadata. Re-run kibi check --staged after staging tracked evidence.`;

function evidence(
  behaviorPaths: string[],
  mode: KibiImpactMode = { kind: "missing" },
  symbolsManifest: Partial<KibiImpactSymbolsManifest> = {},
): KibiImpactEvidence {
  return {
    sourceChanges: behaviorPaths.map((path) => ({
      path,
      kind: "behavior_source_edit",
    })),
    symbolsManifest: {
      path: ".kb/symbols.yaml",
      state: "not_required",
      sourcePaths: [],
      ...symbolsManifest,
    },
    mode,
  };
}

const detail = (
  path: string,
  missing: string[],
  extra: string[],
): KibiImpactSymbolsManifestFileDetail => ({
  path,
  expectedCount: missing.length + 2,
  coveredCount: 2,
  missing: missing.map((title, index) => ({ title, line: index + 10 })),
  extra,
});

describe("missing evidence diagnostic", () => {
  test("lists sorted missing behavior files with the default manifest", () => {
    expect(
      collectStagedKibiDiagnostics(evidence(["src/b.ts", "src/a.ts"])),
    ).toStrictEqual([
      {
        id: "kibi_impact_evidence_missing",
        severity: "error",
        blocking: true,
        category: "fact",
        files: ["src/a.ts", "src/b.ts"],
        docs: [DOC],
        message: `Behavior-changing staged files are missing staged Kibi impact evidence (see ${DOC}): src/a.ts, src/b.ts`,
        suggestion: BASE_SUGGESTION(".kb/symbols.yaml"),
      },
    ]);
  });

  test("no behavior files means no diagnostics", () => {
    expect(collectStagedKibiDiagnostics(evidence([]))).toStrictEqual([]);
  });

  test("names uncovered symbols of the missing files only", () => {
    const details = [
      detail("src/a.ts", ["alpha", "beta"], []),
      detail("src/b.ts", [], ["gone"]),
      detail("src/other.ts", ["other"], []),
    ];
    expect(
      collectStagedKibiDiagnostics(
        evidence(["src/a.ts", "src/b.ts"], undefined, {
          state: "not_required",
          sourcePaths: [],
          fileDetails: details,
        }),
        "custom.yaml",
      ),
    ).toStrictEqual([
      {
        id: "kibi_impact_evidence_missing",
        severity: "error",
        blocking: true,
        category: "fact",
        files: ["src/a.ts", "src/b.ts"],
        docs: [DOC],
        message: `Behavior-changing staged files are missing staged Kibi impact evidence (see ${DOC}): src/a.ts, src/b.ts`,
        suggestion: `${BASE_SUGGESTION("custom.yaml")} For symbol-level evidence, author custom.yaml entries (kibi upsert) for the listed uncovered symbols.`,
        details: ["src/a.ts — symbols without authored evidence: alpha, beta"],
        evidence: {
          uncoveredSymbols: [
            { path: "src/a.ts", titles: ["alpha", "beta"] },
            { path: "src/b.ts", titles: [] },
          ],
        },
      },
    ]);
  });

  test("file details without uncovered symbols add nothing", () => {
    const [diagnostic] = collectStagedKibiDiagnostics(
      evidence(["src/b.ts"], undefined, {
        fileDetails: [detail("src/b.ts", [], ["gone"])],
      }),
    );
    expect(diagnostic?.suggestion).toBe(BASE_SUGGESTION(".kb/symbols.yaml"));
    expect(diagnostic?.details).toBeUndefined();
  });
});

describe("stale manifest diagnostic", () => {
  const stale = (
    fileDetails?: KibiImpactSymbolsManifestFileDetail[],
  ): Record<string, unknown>[] =>
    collectStagedKibiDiagnostics(
      evidence([], undefined, {
        state: "stale",
        sourcePaths: ["src/z.ts", "src/a.ts"],
        ...(fileDetails ? { fileDetails } : {}),
      }),
      "m.yaml",
    ) as unknown as Record<string, unknown>[];
  const base = {
    id: "symbols_manifest_stale",
    severity: "error",
    blocking: true,
    category: "symbol",
    files: ["m.yaml", "src/a.ts", "src/z.ts"],
    docs: [DOC],
    message:
      "m.yaml does not cover the declarations of staged source files: src/a.ts, src/z.ts",
  };

  test("without details asks only to stage the manifest", () => {
    expect(stale()).toStrictEqual([
      {
        ...base,
        suggestion:
          "Stage m.yaml with the behavior edit, then re-run kibi check --staged.",
      },
    ]);
  });

  test("missing and extra symbols give both steps and detail lines", () => {
    const details = [
      detail("src/a.ts", ["alpha", "beta"], ["old1", "old2"]),
      detail("src/x.ts", ["ignored"], []),
      detail("src/z.ts", [], []),
    ];
    expect(stale(details)).toStrictEqual([
      {
        ...base,
        suggestion:
          "Author m.yaml entries for the listed declarations (kibi upsert), each with a symbol_role (behavioral, structural, type-shape, config, module, unknown); behavioral code also needs implements and covered_by links, and a function, class, method, property, accessor or variable holding a function always does; never invent a requirement link to pass the gate, and re-point or remove (kibi delete) the m.yaml entries whose declaration is gone. Stage m.yaml with the behavior edit, then re-run kibi check --staged.",
        details: [
          "src/a.ts — extraction finds 4 symbol(s), evidence covers 2.",
          "    Not in m.yaml: alpha (line 10), beta (line 11)",
          "    Evidence without a matching symbol: old1, old2",
          "src/z.ts — extraction finds 2 symbol(s), evidence covers 2.",
        ],
        evidence: {
          symbolsManifest: [
            {
              path: "src/a.ts",
              expectedCount: 4,
              coveredCount: 2,
              missing: [
                { title: "alpha", line: 10 },
                { title: "beta", line: 11 },
              ],
              extra: ["old1", "old2"],
            },
            {
              path: "src/z.ts",
              expectedCount: 2,
              coveredCount: 2,
              missing: [],
              extra: [],
            },
          ],
        },
      },
    ]);
  });

  test("only extra symbols give the re-point step capitalized", () => {
    const [diagnostic] = stale([
      detail("src/z.ts", [], ["old"]),
      detail("src/a.ts", [], []),
    ]);
    expect(diagnostic?.suggestion).toBe(
      "Re-point or remove (kibi delete) the m.yaml entries whose declaration is gone. Stage m.yaml with the behavior edit, then re-run kibi check --staged.",
    );
  });

  test("only missing symbols give the author step", () => {
    const [diagnostic] = stale([
      detail("src/a.ts", [], []),
      detail("src/z.ts", ["n"], []),
    ]);
    expect(diagnostic?.suggestion).toBe(
      "Author m.yaml entries for the listed declarations (kibi upsert), each with a symbol_role (behavioral, structural, type-shape, config, module, unknown); behavioral code also needs implements and covered_by links, and a function, class, method, property, accessor or variable holding a function always does; never invent a requirement link to pass the gate. Stage m.yaml with the behavior edit, then re-run kibi check --staged.",
    );
  });

  test("a detail with a change count names the declarations it is judged on", () => {
    const [diagnostic] = stale([
      { ...detail("src/a.ts", ["n"], []), changedCount: 1 },
    ]);
    expect(diagnostic?.details).toEqual([
      "src/a.ts — this commit adds or changes 1 of 3 declaration(s); the gaps below are the ones it is judged on.",
      "    Not in m.yaml: n (line 10)",
    ]);
  });

  test("details with nothing missing or extra keep the plain suggestion", () => {
    const [diagnostic] = stale([detail("src/a.ts", [], [])]);
    expect(diagnostic?.suggestion).toBe(
      "Stage m.yaml with the behavior edit, then re-run kibi check --staged.",
    );
  });

  test("a stale manifest without paths and a fresh one report nothing", () => {
    expect(
      collectStagedKibiDiagnostics(
        evidence([], undefined, { state: "stale", sourcePaths: [] }),
      ),
    ).toStrictEqual([]);
    expect(
      collectStagedKibiDiagnostics(
        evidence([], undefined, { state: "fresh", sourcePaths: ["src/a.ts"] }),
      ),
    ).toStrictEqual([]);
    expect(
      collectStagedKibiDiagnostics(
        evidence([], undefined, {
          state: "not_required",
          sourcePaths: ["src/a.ts"],
        }),
      ),
    ).toStrictEqual([]);
  });
});

describe("createAmbiguousManifestEntryDiagnostics", () => {
  const entry = (
    overrides: Partial<AmbiguousManifestEntry> = {},
  ): AmbiguousManifestEntry => ({
    sourceFile: "src/a.ts",
    title: "run",
    ids: ["SYM-1", "SYM-2"],
    ...overrides,
  });
  const symbol = (name: string, file: string) => ({
    name,
    location: { file },
  });

  test("blocks the changed symbol and names every colliding entry", () => {
    const ids = ["SYM-1", "SYM-2"];
    const diagnostics = createAmbiguousManifestEntryDiagnostics(
      [symbol("run", "src/a.ts")],
      new Map([["src/a.ts:run", entry({ ids })]]),
      "m.yaml",
    );
    expect(diagnostics).toStrictEqual([
      {
        id: "duplicate_symbol_manifest_entries",
        severity: "error",
        blocking: true,
        category: "symbol",
        entityId: "SYM-1",
        source: "m.yaml",
        files: ["m.yaml", "src/a.ts"],
        docs: ["docs/symbol-traceability-taxonomy.md"],
        message:
          "Manifest entries SYM-1, SYM-2 share title run and source src/a.ts, so none of their links can be attached to the changed symbol.",
        suggestion:
          "Merge the entries into one (keep every link on it) or give each a distinct title in m.yaml, then stage the manifest with the code.",
        evidence: {
          candidateIds: ["SYM-1", "SYM-2"],
          title: "run",
          sourceFile: "src/a.ts",
        },
      },
    ]);
    // The evidence lists a copy of the ids, not the entry's own array.
    expect(diagnostics[0]?.evidence?.candidateIds).not.toBe(ids);
  });

  test("keys a symbol by its file and name", () => {
    const ambiguous = new Map([["src/a.ts:run", entry()]]);
    expect(
      createAmbiguousManifestEntryDiagnostics(
        [symbol("run", "src/b.ts"), symbol("walk", "src/a.ts")],
        ambiguous,
        "m.yaml",
      ),
    ).toStrictEqual([]);
    expect(
      createAmbiguousManifestEntryDiagnostics([], ambiguous, "m.yaml"),
    ).toStrictEqual([]);
    expect(
      createAmbiguousManifestEntryDiagnostics(
        [symbol("run", "src/a.ts")],
        new Map(),
        "m.yaml",
      ),
    ).toStrictEqual([]);
  });

  test("reports one diagnostic for a symbol listed twice, in change order", () => {
    const ambiguous = new Map([
      ["src/a.ts:run", entry()],
      [
        "src/c.ts:go",
        entry({ sourceFile: "src/c.ts", title: "go", ids: ["SYM-9", "SYM-8"] }),
      ],
    ]);
    const diagnostics = createAmbiguousManifestEntryDiagnostics(
      [
        symbol("go", "src/c.ts"),
        symbol("run", "src/a.ts"),
        symbol("go", "src/c.ts"),
        symbol("run", "src/a.ts"),
      ],
      ambiguous,
      "m.yaml",
    );
    expect(diagnostics.map((diagnostic) => diagnostic.entityId)).toStrictEqual([
      "SYM-9",
      "SYM-1",
    ]);
    expect(diagnostics[0]?.files).toStrictEqual(["m.yaml", "src/c.ts"]);
  });
});

describe("createPendingSymbolDiagnostics", () => {
  const record = (id: string, status?: string, sourceFile?: string) => ({
    entity: { id, title: "later", ...(status ? { status } : {}) },
    ...(sourceFile ? { sourceFile } : {}),
  });
  const pending = (
    id: string,
    sourceFile: string,
    files: string[],
  ): KibiImpactDiagnostic => ({
    id: "pending_symbol_unresolved",
    severity: "error",
    blocking: true,
    category: "symbol",
    entityId: id,
    source: ".kb/symbols.yaml",
    files,
    docs: ["docs/symbol-traceability-taxonomy.md"],
    message: `Planned symbol ${id} (later in ${sourceFile}) is still pending and cannot be committed until its declaration exists and is resolved.`,
    suggestion: `Implement later in ${sourceFile} and run 'kibi sync --refresh-symbol-coordinates' (which promotes ${id} to active with exact coordinates), or delete/re-point ${id} before committing.`,
    evidence: { symbolId: id, title: "later", sourceFile },
  });

  test("blocks each pending record and no other", () => {
    expect(
      createPendingSymbolDiagnostics(
        [
          record("SYM-active", "active", "src/a.ts"),
          record("SYM-plain"),
          record("SYM-a", "pending", "src/a.ts"),
          record("SYM-b", "pending"),
        ],
        ".kb/symbols.yaml",
      ),
    ).toStrictEqual([
      pending("SYM-a", "src/a.ts", ["src/a.ts", ".kb/symbols.yaml"]),
      pending("SYM-b", "(unknown file)", [".kb/symbols.yaml"]),
    ]);
  });
});
