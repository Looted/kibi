import { afterEach, beforeEach, expect, it, spyOn } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import * as symbolsCoordinatorExports from "../../src/extractors/symbols-coordinator.js";
import {
  type ManifestSymbolEntry,
  enrichSymbolCoordinates,
} from "../../src/extractors/symbols-coordinator.js";
import type { SourceAnalysisService } from "../../src/plugins/source-analysis-service.js";

type TsEnrichStub = (
  entries: ManifestSymbolEntry[],
  workspaceRoot: string,
) => Promise<ManifestSymbolEntry[]>;

let tsEnrichStub: TsEnrichStub | null = null;

function runEnrichment(
  entries: ManifestSymbolEntry[],
  workspaceRoot: string,
): Promise<ManifestSymbolEntry[]> {
  return enrichSymbolCoordinates(
    entries,
    workspaceRoot,
    tsEnrichStub ? { enrichTsCoordinates: tsEnrichStub } : undefined,
  );
}

const tmpDir = path.join(process.cwd(), "tmp-symbols-coord-tests");

function ensureDir() {
  if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir);
}

function writeFile(name: string, content: string) {
  const filePath = path.join(tmpDir, name);
  fs.writeFileSync(filePath, content, "utf8");
  return filePath;
}

beforeEach(() => {
  if (fs.existsSync(tmpDir)) {
    for (const fileName of fs.readdirSync(tmpDir)) {
      fs.rmSync(path.join(tmpDir, fileName), { recursive: true, force: true });
    }

    try {
      fs.rmdirSync(tmpDir);
    } catch {}
  }

  ensureDir();
});

afterEach(() => {
  if (fs.existsSync(tmpDir)) {
    for (const fileName of fs.readdirSync(tmpDir)) {
      fs.rmSync(path.join(tmpDir, fileName), { recursive: true, force: true });
    }
    fs.rmdirSync(tmpDir);
  }

  tsEnrichStub = null;
});

it("delegates parser-backed source analysis to a matching provider", () => {
  const analyzeSourceText = (
    symbolsCoordinatorExports as unknown as {
      analyzeSourceText?: (
        filePath: string,
        content: string,
        options: {
          providers: Array<{
            id: string;
            supportsFile: (filePath: string) => boolean;
            analyzeText: (
              filePath: string,
              content: string,
            ) => {
              sourceFile: string;
              providerId: string;
              language: string;
              module: {
                title: string;
                language: string;
                analysisMode: string;
              };
              symbols: Array<{
                name: string;
                kind: string;
                startLine: number;
                startColumn: number;
                endLine: number;
                endColumn: number;
                directiveText: string;
              }>;
            };
          }>;
        },
      ) => {
        providerId: string | null;
        module: { analysisMode: string };
        symbols: Array<{ name: string; kind: string; startLine: number }>;
      };
    }
  ).analyzeSourceText;

  const analysis = analyzeSourceText?.(
    "src/feature.ts",
    "export function parsedSymbol() {}\n",
    {
      providers: [
        {
          id: "stub-provider",
          supportsFile(filePath: string) {
            return filePath.endsWith(".ts");
          },
          analyzeText(filePath: string, content: string) {
            return {
              sourceFile: filePath,
              providerId: "stub-provider",
              language: "typescript",
              module: {
                title: "feature",
                language: "typescript",
                analysisMode: "parser",
              },
              symbols: [
                {
                  name: "parsedSymbol",
                  kind: "function",
                  startLine: 1,
                  startColumn: 16,
                  endLine: 1,
                  endColumn: content.length - 1,
                  directiveText: content,
                },
              ],
            };
          },
        },
      ],
    },
  );

  expect(typeof analyzeSourceText).toBe("function");
  if (!analysis) {
    throw new Error("Expected parser-backed analysis result");
  }
  const actualAnalysis = analysis;
  expect(actualAnalysis.providerId).toBe("stub-provider");
  expect(actualAnalysis.module.analysisMode).toBe("parser");
  expect(actualAnalysis.symbols).toEqual([
    expect.objectContaining({
      name: "parsedSymbol",
      kind: "function",
      startLine: 1,
    }),
  ]);
});

it("falls back to module evidence for unsupported languages", () => {
  const analyzeSourceText = (
    symbolsCoordinatorExports as unknown as {
      analyzeSourceText?: (
        filePath: string,
        content: string,
      ) => {
        providerId: string | null;
        language: string;
        symbols: unknown[];
        module: {
          title: string;
          language: string;
          analysisMode: string;
          fallbackReason?: string;
        };
      };
    }
  ).analyzeSourceText;

  const analysis = analyzeSourceText?.(
    "src/app.py",
    "def main():\n    return True\n",
  );

  expect(typeof analyzeSourceText).toBe("function");
  if (!analysis) {
    throw new Error("Expected fallback analysis result");
  }
  const actualAnalysis = analysis;
  expect(actualAnalysis.providerId).toBeNull();
  expect(actualAnalysis.symbols).toEqual([]);
  expect(actualAnalysis.language).toBe("python");
  expect(actualAnalysis.module).toMatchObject({
    title: "app",
    language: "python",
    analysisMode: "fallback",
    fallbackReason: "unsupported_language",
  });
});

it("falls back when a matching source analysis provider throws", () => {
  const analyzeSourceText = (
    symbolsCoordinatorExports as {
      analyzeSourceText?: (
        filePath: string,
        content: string,
        options: {
          providers: Array<{
            id: string;
            supportsFile: (filePath: string) => boolean;
            analyzeText: (filePath: string, content: string) => never;
          }>;
        },
      ) => {
        providerId: string | null;
        language: string;
        sourceFile: string;
        module: {
          analysisMode: string;
          fallbackReason?: string;
          language: string;
          title: string;
        };
        symbols: unknown[];
      };
    }
  ).analyzeSourceText;

  const analysis = analyzeSourceText?.("src/broken.ts", "export const x = 1;", {
    providers: [
      {
        id: "throwing-provider",
        supportsFile(filePath: string) {
          return filePath.endsWith(".ts");
        },
        analyzeText() {
          throw new Error("parser failed");
        },
      },
    ],
  });

  expect(analysis).toEqual({
    providerId: null,
    module: {
      analysisMode: "fallback",
      fallbackReason: "provider_error",
      language: "typescript",
      title: "broken",
    },
    language: "typescript",
    sourceFile: "src/broken.ts",
    symbols: [],
  });
});

it("supports the legacy analyzeSourceText enrichment overload", async () => {
  const analyzeSourceText = (
    symbolsCoordinatorExports as {
      analyzeSourceText?: (
        entries: ManifestSymbolEntry[],
        workspaceRoot: string,
        deps: { enrichTsCoordinates: TsEnrichStub },
      ) => Promise<ManifestSymbolEntry[]>;
    }
  ).analyzeSourceText;
  const tsPath = writeFile("legacy.ts", "export function legacySymbol() {}\n");
  const entries: ManifestSymbolEntry[] = [
    { id: "legacy", title: "legacySymbol", sourceFile: path.basename(tsPath) },
  ];

  const out = await analyzeSourceText?.(entries, tmpDir, {
    enrichTsCoordinates: async (inputEntries) =>
      inputEntries.map((entry) => ({
        ...entry,
        sourceLine: 44,
        sourceColumn: 0,
        sourceEndLine: 44,
        sourceEndColumn: 12,
        coordinatesGeneratedAt: "2026-01-01T00:00:00.000Z",
      })),
  });

  expect(out).toEqual([
    expect.objectContaining({ id: "legacy", sourceLine: 44 }),
  ]);
});

it("strips stale generated coordinates before source analysis", async () => {
  tsEnrichStub = async (inputEntries) => inputEntries;
  const tsPath = writeFile("renamed.ts", "export function newName() {}\n");
  const entries: ManifestSymbolEntry[] = [
    {
      id: "renamed",
      title: "oldName",
      sourceFile: path.basename(tsPath),
      sourceLine: 1,
      sourceColumn: 16,
      sourceEndLine: 1,
      sourceEndColumn: 23,
      coordinatesGeneratedAt: "2025-01-01T00:00:00.000Z",
    },
  ];

  const [out] = await runEnrichment(entries, tmpDir);

  expect(out).toEqual({
    id: "renamed",
    title: "oldName",
    sourceFile: path.basename(tsPath),
  });
});

it("delegates TS/JS files to ts-morph exporter (ts and js) and resolves absolute/relative paths", async () => {
  tsEnrichStub = async (entries) =>
    entries.map((entry, index) => ({
      ...entry,
      sourceLine: 10 + index,
      sourceColumn: 1,
      sourceEndLine: 10 + index,
      sourceEndColumn: 5,
      coordinatesGeneratedAt: new Date().toISOString(),
    }));

  const tsPath = writeFile("a.ts", "export function foo() {}\n");
  const jsPath = writeFile("b.js", "export function bar() {}\n");

  const entries: ManifestSymbolEntry[] = [
    { id: "e1", title: "foo", sourceFile: path.basename(tsPath) },
    { id: "e2", title: "bar", sourceFile: jsPath },
  ];

  const out = await runEnrichment(entries, tmpDir);

  expect(out).toHaveLength(2);
  expect(out[0]?.sourceLine).toBe(10);
  expect(out[1]?.sourceLine).toBe(11);
});

it("uses regex heuristic for non-TS files and returns original when no match", async () => {
  const mdPath = writeFile(
    "doc.md",
    "first line\nmySymbol here and more\nlast\n",
  );
  const noMatchPath = writeFile("other.txt", "nothing to see here\n");

  const entries: ManifestSymbolEntry[] = [
    { id: "r1", title: "mySymbol", sourceFile: path.basename(mdPath) },
    { id: "r2", title: "absent", sourceFile: path.basename(noMatchPath) },
  ];

  const out = await runEnrichment(entries, tmpDir);

  expect(out[0]?.sourceLine).toBe(2);
  expect(out[0]?.sourceColumn).toBeGreaterThanOrEqual(0);
  expect(out[1]?.sourceLine).toBeUndefined();
});

it("returns original entry when source path cannot be resolved", async () => {
  const missing = `no-such-protected-${Date.now()}.txt`;
  const entries: ManifestSymbolEntry[] = [
    { id: "w1", title: "myX", sourceFile: missing },
  ];

  const out = await runEnrichment(entries, tmpDir);

  expect(out[0]?.sourceLine).toBeUndefined();
});

it("names a source path that is not a regular file", async () => {
  fs.mkdirSync(path.join(tmpDir, "sub"));
  const entries: ManifestSymbolEntry[] = [
    { id: "dir", title: "anything", sourceFile: "sub" },
    { id: "root", title: "anything", sourceFile: "." },
    { id: "out", title: "anything", sourceFile: "../elsewhere.go" },
  ];

  const out = await runEnrichment(entries, tmpDir);

  expect(out.map((entry) => entry.coordinateRefreshFailure)).toEqual([
    "sub is not a regular file",
    ". is not a file path inside the workspace",
    "../elsewhere.go is not a file path inside the workspace",
  ]);
});

it("names a nonexistent sourceFile", async () => {
  const entries: ManifestSymbolEntry[] = [
    { id: "n1", title: "nope", sourceFile: "no/such/path.txt" },
  ];

  const out = await runEnrichment(entries, tmpDir);

  expect(out[0]?.sourceLine).toBeUndefined();
  expect(out[0]?.coordinateRefreshFailure).toBe(
    "no/such/path.txt does not exist",
  );
});

it("properly escapes regex metacharacters in title when searching", async () => {
  const trickyName = "funny(name).*+?^${}[]|\\";
  const content =
    "line1\nthis has funny(name).*+?^${}[]|\\inside the middle\nend";
  const textPath = writeFile("tricky.txt", content);

  const entries: ManifestSymbolEntry[] = [
    { id: "t1", title: trickyName, sourceFile: path.basename(textPath) },
  ];

  const out = await runEnrichment(entries, tmpDir);

  expect(out[0]?.sourceLine).toBe(2);
});

it("mixes multiple symbols with different file types", async () => {
  tsEnrichStub = async (entries) =>
    entries.map((entry, index) => ({
      ...entry,
      sourceLine: 100 + index,
      sourceColumn: 0,
      sourceEndLine: 100 + index,
      sourceEndColumn: 3,
      coordinatesGeneratedAt: new Date().toISOString(),
    }));

  const tsPath = writeFile("mix.ts", "export function a() {}\n");
  const mdPath = writeFile("mix.md", "alpha\nbeta\nGammaSymbol is here\n");

  const entries: ManifestSymbolEntry[] = [
    { id: "m1", title: "a", sourceFile: path.basename(tsPath) },
    { id: "m2", title: "GammaSymbol", sourceFile: path.basename(mdPath) },
  ];

  const out = await runEnrichment(entries, tmpDir);

  expect(out[0]?.sourceLine).toBe(100);
  expect(out[1]?.sourceLine).toBe(3);
});

// executable_for TEST-kibi-tree-sitter-language-packs
it("refreshes partial files per symbol and keeps decorator coordinates explicit", async () => {
  const { CapabilityRegistry } = await import("../../src/plugins/registry.js");
  const { SourceAnalysisService } = await import(
    "../../src/plugins/source-analysis-service.js"
  );
  const content = "@identity\ndef run():\n    pass\n\ndef after():\n    pass\n";
  writeFile("decorated.py", content);
  const span = { startLine: 1, startColumn: 0, endLine: 3, endColumn: 8 };
  const raw = {
    contractVersion: "kibi.symbol-extractor.v2" as const,
    status: "partial" as const,
    sourceFile: "decorated.py",
    language: "python",
    module: {
      title: "decorated",
      language: "python",
      analysisMode: "parser" as const,
    },
    symbols: [
      {
        name: "run",
        qualifiedName: "run",
        kind: "function" as const,
        startLine: 2,
        startColumn: 0,
        endLine: 3,
        endColumn: 8,
      },
    ],
    diagnostics: [
      {
        code: "TREESITTER_DECORATOR_EXPANSION_UNAVAILABLE",
        message: "Decorators may alter or synthesize declarations.",
        range: span,
      },
    ],
    uncoveredRanges: [
      { ...span, reason: "decorator-may-alter-or-create-declarations" },
    ],
  };
  let response: import("@getkibi/plugin-sdk").SourceAnalysisResultV2 = raw;
  const service = new SourceAnalysisService({
    registry: new CapabilityRegistry({ workspaceRoot: tmpDir }),
    resolveExtractorsV2: async () => ({
      builtin: {
        pluginId: "kibi-plugin-treesitter",
        pluginVersion: "0.1.2",
        packageName: null,
        mode: "builtin",
        external: false,
        permissions: { network: false, metered: false, secrets: [] },
        capability: {
          id: "kibi-plugin-treesitter.tree-sitter.v2",
          supports: () => true,
          analyze: async () => response,
        },
        stamp: {
          pluginId: "kibi-plugin-treesitter",
          pluginVersion: "0.1.2",
          capability: "kibi.symbol-extractor.v2",
          mode: "augment",
          external: false,
          network: false,
          metered: false,
        },
      },
      replace: null,
      augment: [],
      shadow: [],
    }),
  });
  const entries = [
    { id: "SYM-run", title: "run", sourceFile: "decorated.py" },
    { id: "SYM-missing", title: "synthesized", sourceFile: "decorated.py" },
  ];
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    // Without the decorator opt-in, a symbol declared inside an uncovered
    // range keeps no coordinates, with one warning naming the lines.
    const strict = await enrichSymbolCoordinates(entries, tmpDir, {
      sourceAnalysisService: service,
    });
    expect(strict[0]?.sourceLine).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toBe(
      "[kibi] decorated.py: source analysis is partial; symbols declared on lines 1-3 keep no coordinates (TREESITTER_DECORATOR_EXPANSION_UNAVAILABLE (line 1): Decorators may alter or synthesize declarations.)",
    );
    warn.mockClear();
    const output = await enrichSymbolCoordinates(entries, tmpDir, {
      sourceAnalysisService: service,
      allowPythonDecoratorCoordinates: true,
    });
    expect(output[0]).toMatchObject({ sourceLine: 2, sourceEndLine: 3 });
    expect(output[1]?.sourceLine).toBeUndefined();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toContain("remains partial");
    expect(raw.status).toBe("partial");
    expect(raw.uncoveredRanges).toEqual([
      { ...span, reason: "decorator-may-alter-or-create-declarations" },
    ]);
    const analyzed = await service.analyzeTextV2("decorated.py", content);
    expect(analyzed.status).toBe("partial");
    expect(analyzed.diagnostics).toEqual(raw.diagnostics);
    expect(analyzed.uncoveredRanges).toEqual(raw.uncoveredRanges);
    for (const code of [
      "TREESITTER_SYNTAX_ERROR",
      "TREESITTER_DECLARATION_PARSE_ERROR",
      "TREESITTER_DIAGNOSTIC_LIMIT",
      "TREESITTER_SYMBOL_LIMIT",
    ]) {
      response = {
        ...raw,
        diagnostics: [
          { code, message: "Not a decorator-only omission", range: span },
        ],
      };
      expect(
        (
          await enrichSymbolCoordinates(entries, tmpDir, {
            sourceAnalysisService: service,
            allowPythonDecoratorCoordinates: true,
          })
        )[0]?.coordinateRefreshFailure,
      ).toContain("Cannot refresh incomplete source analysis");
    }
    // A local gap that is not decorator-only refreshes per symbol: the symbol
    // declared on line 2 lies inside it, one declared after it does not.
    const firstLocal = raw.symbols[0];
    if (firstLocal === undefined) throw new Error("expected a symbol");
    response = {
      ...raw,
      symbols: [
        firstLocal,
        {
          ...firstLocal,
          name: "after",
          qualifiedName: "after",
          startLine: 5,
          endLine: 6,
        },
      ],
      diagnostics: [
        {
          code: "TREESITTER_LOCATOR_COLLISION",
          message: "Local gap",
          range: span,
        },
      ],
      uncoveredRanges: [{ ...span, reason: "unknown-omission" }],
    };
    const local = await enrichSymbolCoordinates(
      [
        ...entries,
        { id: "SYM-after", title: "after", sourceFile: "decorated.py" },
      ],
      tmpDir,
      { sourceAnalysisService: service, allowPythonDecoratorCoordinates: true },
    );
    expect(local[0]?.sourceLine).toBeUndefined();
    expect(local[2]).toMatchObject({ sourceLine: 5, sourceEndLine: 6 });
    // A partial result that names no uncovered range cannot be narrowed.
    response = { ...raw, uncoveredRanges: [] };
    expect(
      (
        await enrichSymbolCoordinates(entries, tmpDir, {
          sourceAnalysisService: service,
        })
      )[0]?.coordinateRefreshFailure,
    ).toContain("Cannot refresh incomplete source analysis");
    const firstSymbol = raw.symbols[0];
    if (firstSymbol === undefined) {
      throw new Error("Expected source analysis to return a symbol");
    }
    response = { ...raw, symbols: [{ ...firstSymbol, endLine: 6 }] };
    expect(
      (
        await enrichSymbolCoordinates(entries, tmpDir, {
          sourceAnalysisService: service,
          allowPythonDecoratorCoordinates: true,
        })
      )[0]?.sourceLine,
    ).toBe(2);
    response = {
      ...raw,
      diagnostics: [
        {
          code: "TREESITTER_SYNTAX_ERROR",
          message: "line 2 is not valid",
          range: span,
        },
      ],
    };
    const { refreshManifestCoordinates } = await import(
      "../../src/commands/sync/manifest.js"
    );
    const manifest = writeFile(
      "symbols.yaml",
      "symbols:\n  - id: SYM-run\n    title: run\n    sourceFile: decorated.py\n",
    );
    // Exact-index generation supplies this strict callback. The sync-only
    // option is not forwarded to the completeness-sensitive coordinator.
    // A file that cannot be read as a whole no longer stops the refresh.
    await expect(
      refreshManifestCoordinates(manifest, tmpDir, {
        refreshSymbolCoordinates: true,
        enrichSymbolCoordinates: (rows, root) =>
          enrichSymbolCoordinates(rows, root, {
            sourceAnalysisService: service,
          }),
        resolveSymbolsManifestPaths: () => ({
          symbolsPath: manifest,
          coordinatesPath: path.join(tmpDir, "coordinates.yaml"),
          coordinates: {},
          coordinateArtifactStatus: "absent",
        }),
      }),
    ).resolves.toBeDefined();
    response = {
      ...raw,
      status: "failed",
      symbols: [],
      diagnostics: [
        { code: "provider_failed", message: "Integrity mismatch or timeout" },
      ],
      uncoveredRanges: [],
    };
    expect(
      (
        await enrichSymbolCoordinates(entries, tmpDir, {
          sourceAnalysisService: service,
          allowPythonDecoratorCoordinates: true,
        })
      )[0]?.coordinateRefreshFailure,
    ).toContain("Cannot refresh incomplete source analysis");
    response = {
      ...raw,
      symbols: [firstSymbol, { ...firstSymbol, startLine: 3, endLine: 3 }],
    };
    const ambiguous = await enrichSymbolCoordinates(entries, tmpDir, {
      sourceAnalysisService: service,
      allowPythonDecoratorCoordinates: true,
    });
    expect(ambiguous[0]?.sourceLine).toBeUndefined();
    expect(ambiguous[0]?.coordinateRefreshFailure).toBe(
      "'run' matches 2 declarations in decorated.py (run on lines 2-3, run on line 3); no title tells them apart",
    );
    // A missing grammar pack is named once per file, with its install line,
    // and the coarse heuristic still anchors the symbol.
    warn.mockClear();
    response = {
      ...raw,
      status: "unsupported",
      symbols: [],
      diagnostics: [
        {
          code: "TREESITTER_LANGUAGE_PACK_MISSING",
          message:
            "Python needs kibi-lang-python@1.0.0: npm install --save-dev kibi-lang-python@1.0.0",
        },
      ],
      uncoveredRanges: [],
    };
    const unpacked = await enrichSymbolCoordinates(entries, tmpDir, {
      sourceAnalysisService: service,
    });
    expect(unpacked[0]?.sourceLine).toBeNumber();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0]?.[0]).toBe(
      "[kibi] decorated.py: symbol coordinates are approximate until its grammar pack is installed. Python needs kibi-lang-python@1.0.0: npm install --save-dev kibi-lang-python@1.0.0",
    );
  } finally {
    warn.mockRestore();
  }
});

// executable_for TEST-kibi-tree-sitter-language-packs
it("says when a shell dialect is only placed by text match", async () => {
  writeFile("run.sh", "#!/bin/sh\n# start runs it\nstart() { :; }\n");
  const warn = spyOn(console, "warn").mockImplementation(() => {});
  try {
    const service = {
      analyzeTextV2: async () => ({
        status: "unsupported",
        symbols: [],
        uncoveredRanges: [],
        diagnostics: [
          {
            code: "source_file_level_only",
            message: "The sh shell dialect is retained as file-level source.",
          },
        ],
      }),
    } as unknown as SourceAnalysisService;
    const [entry] = await enrichSymbolCoordinates(
      [{ id: "SYM-start", title: "start", sourceFile: "run.sh" }],
      tmpDir,
      { sourceAnalysisService: service },
    );
    expect(entry?.sourceLine).toBeNumber();
    expect(warn.mock.calls[0]?.[0]).toBe(
      "[kibi] run.sh: symbol coordinates are approximate (placed by text match). The sh shell dialect is retained as file-level source.",
    );
    const [missed] = await enrichSymbolCoordinates(
      [{ id: "SYM-stop", title: "stop", sourceFile: "run.sh" }],
      tmpDir,
      { sourceAnalysisService: service },
    );
    expect(missed?.coordinateRefreshFailure).toBe(
      "no text match for 'stop' in run.sh, which has no parser-backed declarations (The sh shell dialect is retained as file-level source.)",
    );
  } finally {
    warn.mockRestore();
  }
});

it("places a Java class named like its constructor and Terraform blocks by address", async () => {
  writeFile("OS.java", "package ox;\n");
  writeFile("main.tf", "# terraform\n");
  const span = (startLine: number, endLine: number) => ({
    startLine,
    startColumn: 0,
    endLine,
    endColumn: 1,
  });
  const symbols: Record<string, unknown[]> = {
    "OS.java": [
      {
        name: "OS",
        qualifiedName: "ox.OS",
        kind: "class",
        containerName: "ox",
        ...span(5, 20),
      },
      {
        name: "OS",
        qualifiedName: "ox.OS.OS()",
        kind: "method",
        containerName: "OS",
        ...span(13, 14),
      },
    ],
    "main.tf": [
      {
        name: "this",
        qualifiedName: 'terraform:resource["aws_s3_bucket","this"]',
        kind: "unknown",
        ...span(15, 17),
      },
      {
        name: "this",
        qualifiedName: 'terraform:resource["aws_s3_bucket_versioning","this"]',
        kind: "unknown",
        ...span(19, 24),
      },
    ],
  };
  const service = {
    analyzeTextV2: async (file: string) => ({
      status: "ok",
      symbols: symbols[file] ?? [],
      uncoveredRanges: [],
      diagnostics: [],
    }),
  } as unknown as SourceAnalysisService;
  const out = await enrichSymbolCoordinates(
    [
      { id: "SYM-OS", title: "OS", sourceFile: "OS.java" },
      { id: "SYM-OS-Q", title: "ox.OS", sourceFile: "OS.java" },
      { id: "SYM-BUCKET", title: "aws_s3_bucket.this", sourceFile: "main.tf" },
      { id: "SYM-THIS", title: "this", sourceFile: "main.tf" },
    ],
    tmpDir,
    { sourceAnalysisService: service },
  );
  expect(out[0]).toMatchObject({ sourceLine: 5, sourceEndLine: 20 });
  expect(out[1]).toMatchObject({ sourceLine: 5, sourceEndLine: 20 });
  expect(out[2]).toMatchObject({ sourceLine: 15, sourceEndLine: 17 });
  expect(out[3]?.sourceLine).toBeUndefined();
  expect(out[3]?.coordinateRefreshFailure).toBe(
    "'this' matches 2 declarations in main.tf (aws_s3_bucket.this on lines 15-17, aws_s3_bucket_versioning.this on lines 19-24); use one of those titles",
  );
});
