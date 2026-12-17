import { afterEach, describe, expect, test } from "bun:test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import type { SourceAnalysisResult } from "@getkibi/plugin-sdk";
import type { ManifestSymbolRecord } from "../../src/extractors/manifest.js";
import type { StagedFile } from "../../src/traceability/git-staged.js";
import {
  assessStagedSymbolsManifest,
  collectStagedAuthoredSymbolsManifestEvidence,
  manifestRecordSourcePath,
  unrecordedDeclarations,
} from "../../src/traceability/staged-symbols-manifest.js";

const SYMBOLS = "kb/symbols.yaml";
const DEFAULT_SYMBOLS = ".kb/symbols.yaml";
const initialCwd = process.cwd();
const workspaces: string[] = [];

afterEach(() => {
  process.chdir(initialCwd);
  for (const dir of workspaces.splice(0)) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function staged(filePath: string, content?: string): StagedFile {
  return { path: filePath, status: "M", hunkRanges: [], content };
}

function manifest(...records: unknown[]): string {
  return JSON.stringify({ symbols: records });
}

// A title is unknown so a test can pass a malformed one.
function rec(title: unknown, sourceFile: string, extra: object = {}) {
  return { title, sourceFile, ...extra } as ManifestSymbolRecord;
}

function sym(name: string, startLine: number, extra: object = {}) {
  return {
    name,
    kind: "function",
    startLine,
    startColumn: 0,
    endLine: startLine + 1,
    endColumn: 1,
    ...extra,
  };
}

function analyzer(symbolsByPath: Record<string, object[]>) {
  const calls: string[][] = [];
  const analyze = (filePath: string, content: string) => {
    calls.push([filePath, content]);
    return {
      symbols: symbolsByPath[filePath] ?? [],
    } as unknown as SourceAnalysisResult;
  };
  return { analyze, calls };
}

function assess(
  sources: StagedFile[],
  symbolsByPath: Record<string, object[]>,
  manifestText: string | undefined,
) {
  return assessStagedSymbolsManifest({
    symbolsManifestPath: SYMBOLS,
    sourceFiles: sources,
    stagedFiles: [...sources, staged(SYMBOLS, manifestText)],
    analyzeSource: analyzer(symbolsByPath).analyze,
  });
}

function workspace(): string {
  const dir = mkdtempSync(path.join(tmpdir(), "kibi-ssm-"));
  workspaces.push(dir);
  return dir;
}

function git(cwd: string, ...args: string[]): void {
  execFileSync(
    "git",
    [
      "-c",
      "user.name=t",
      "-c",
      "user.email=t@t",
      "-c",
      "commit.gpgsign=false",
      ...args,
    ],
    { cwd, stdio: "ignore" },
  );
}

function repoWith(files: Record<string, string>): string {
  const dir = workspace();
  git(dir, "init", "-q");
  for (const [file, content] of Object.entries(files)) {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), content);
  }
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "base");
  return dir;
}

describe("manifestRecordSourcePath", () => {
  test("prefers sourceFile, then source", () => {
    expect(manifestRecordSourcePath({ sourceFile: "a", source: "b" })).toBe(
      "a",
    );
    expect(manifestRecordSourcePath({ sourceFile: 1, source: "b" })).toBe("b");
    expect(manifestRecordSourcePath({ source: 1 })).toBeNull();
  });
});

describe("assessStagedSymbolsManifest", () => {
  test("is fresh when every extracted title has a granular record", () => {
    const source = staged("src/a.ts", "code");
    const { analyze, calls } = analyzer({
      "src/a.ts": [sym("beta", 5), sym("alpha", 1)],
    });
    expect(
      assessStagedSymbolsManifest({
        symbolsManifestPath: SYMBOLS,
        sourceFiles: [source],
        stagedFiles: [
          source,
          staged(
            SYMBOLS,
            manifest(
              rec("alpha", "src/a.ts"),
              { title: "beta", source: "src/a.ts" },
              { title: "beta", sourceFile: 1, source: "src/a.ts" },
            ),
          ),
        ],
        analyzeSource: analyze,
      }),
    ).toStrictEqual({
      state: "fresh",
      sourcePaths: ["src/a.ts"],
      path: SYMBOLS,
    });
    expect(calls).toStrictEqual([["src/a.ts", "code"]]);
  });

  test("passes empty text for a source without staged content", () => {
    const { analyze, calls } = analyzer({});
    assessStagedSymbolsManifest({
      symbolsManifestPath: SYMBOLS,
      sourceFiles: [staged("src/a.ts")],
      stagedFiles: [],
      readBaseFile: () => null,
      analyzeSource: analyze,
    });
    expect(calls).toStrictEqual([["src/a.ts", ""]]);
  });

  test("names missing and orphaned titles in sorted order", () => {
    const sources = [staged("src/z.ts", "z"), staged("src/b.ts", "b")];
    expect(
      assess(
        [...sources, staged("src/fresh.ts", "f")],
        {
          "src/z.ts": [
            sym("a_b", 9),
            sym("a", 3),
            sym("kept", 1),
            sym("other", 4),
          ],
          "src/b.ts": [sym("gone", 2)],
          "src/fresh.ts": [sym("f", 1)],
        },
        manifest(
          rec("kept", "src/z.ts"),
          rec("other", "src/z.ts"),
          rec("B", "src/z.ts"),
          rec("a", "src/elsewhere.ts"),
          rec("c", "src/z.ts"),
          rec("c", "src/z.ts", { id: "SYM-c2" }),
          rec("d", "src/z.ts", { sourceLine: 4 }),
          rec("d", "src/z.ts", { sourceLine: 5 }),
          rec("e", "src/z.ts", { sourceLine: "4" }),
          rec("e", "src/z.ts"),
          rec(7, "src/z.ts"),
          rec("f", "src/fresh.ts"),
        ),
      ),
    ).toStrictEqual({
      state: "stale",
      sourcePaths: ["src/b.ts", "src/z.ts"],
      path: SYMBOLS,
      fileDetails: [
        {
          path: "src/b.ts",
          expectedCount: 1,
          coveredCount: 0,
          missing: [{ title: "gone", line: 2 }],
          extra: [],
        },
        {
          path: "src/z.ts",
          expectedCount: 4,
          coveredCount: 2,
          missing: [
            { title: "a", line: 3 },
            { title: "a_b", line: 9 },
          ],
          extra: ["B", "c", "d", "d", "e"],
        },
      ],
    });
  });

  test("compares every coordinate when collapsing records", () => {
    for (const field of ["sourceColumn", "sourceEndLine", "sourceEndColumn"])
      expect(
        assess(
          [staged("src/a.ts", "a")],
          {},
          manifest(
            rec("x", "src/a.ts", { [field]: 1 }),
            rec("x", "src/a.ts", { [field]: 2 }),
          ),
        ).fileDetails?.[0]?.extra,
      ).toStrictEqual(["x", "x"]);
  });

  test("lets coarse records stand in for their declarations", () => {
    const coarse = { granularity_reason: "module-level-behavior" };
    expect(
      assess(
        [staged("src/a.ts", "a"), staged("src/empty.ts", "")],
        { "src/a.ts": [sym("whole", 1)] },
        manifest(
          rec("whole", "src/a.ts", coarse),
          rec("x", "src/a.ts", coarse),
        ),
      ),
    ).toStrictEqual({
      state: "fresh",
      sourcePaths: ["src/a.ts"],
      path: SYMBOLS,
    });
    expect(
      assess(
        [staged("src/a.ts", "a")],
        {
          "src/a.ts": [
            sym("whole", 1),
            sym("mixed", 2),
            sym("legacy", 3),
            sym("plain", 4),
          ],
        },
        manifest(
          rec("whole", "src/a.ts", coarse),
          rec("mixed", "src/a.ts", coarse),
          rec("mixed", "src/a.ts", { id: "SYM-mixed" }),
          rec("legacy", "src/a.ts", { granularity_reason: "legacy-link" }),
          rec(3, "src/a.ts", coarse),
        ),
      ),
    ).toStrictEqual({
      state: "stale",
      sourcePaths: ["src/a.ts"],
      path: SYMBOLS,
      fileDetails: [
        {
          path: "src/a.ts",
          expectedCount: 3,
          coveredCount: 2,
          missing: [{ title: "plain", line: 4 }],
          extra: [],
        },
      ],
    });
  });

  test("qualifies titles unless one authored record names a unique symbol", () => {
    const result = assess(
      [staged("src/a.ts", "a")],
      {
        "src/a.ts": [
          sym("run", 1, { qualifiedName: "A.run" }),
          sym("run", 2, { qualifiedName: "B.run" }),
          sym("solo", 3, { qualifiedName: "C.solo" }),
          sym("free", 4, { qualifiedName: "D.free" }),
          sym("plain", 5),
          sym("blank", 6, { qualifiedName: "" }),
        ],
      },
      manifest(rec("run", "src/a.ts"), rec("solo", "src/a.ts")),
    );
    expect(result.fileDetails).toStrictEqual([
      {
        path: "src/a.ts",
        expectedCount: 6,
        coveredCount: 1,
        missing: [
          { title: "A.run", line: 1 },
          { title: "B.run", line: 2 },
          { title: "blank", line: 6 },
          { title: "D.free", line: 4 },
          { title: "plain", line: 5 },
        ],
        extra: ["run"],
      },
    ]);
  });

  test("looks only at the records of each source file", () => {
    const coarse = { granularity_reason: "module-level-behavior" };
    expect(
      assess(
        [staged("src/a.ts", "a")],
        { "src/a.ts": [sym("alpha", 1)] },
        manifest(rec("alpha", "src/b.ts", coarse)),
      ).state,
    ).toBe("stale");
    expect(
      assess(
        [staged("src/a.ts", "a")],
        { "src/a.ts": [sym("other", 1)] },
        manifest(rec("whole", "src/a.ts", coarse)),
      ),
    ).toStrictEqual({
      state: "fresh",
      sourcePaths: ["src/a.ts"],
      path: SYMBOLS,
    });
  });

  test("lists orphaned titles once each in code point order", () => {
    expect(
      assess(
        [staged("src/a.ts", "a")],
        {},
        manifest(
          rec("z", "src/a.ts"),
          rec("x", "src/a.ts"),
          rec("B", "src/a.ts"),
          rec("x", "src/a.ts"),
          rec("a", "src/a.ts"),
        ),
      ).fileDetails?.[0]?.extra,
    ).toStrictEqual(["B", "a", "x", "z"]);
  });

  test("is not required without source files or declarations", () => {
    expect(assess([], {}, manifest())).toStrictEqual({
      state: "not_required",
      sourcePaths: [],
      path: SYMBOLS,
    });
    expect(assess([staged("src/a.ts", "a")], {}, undefined)).toStrictEqual({
      state: "not_required",
      sourcePaths: [],
      path: SYMBOLS,
    });
  });

  test("treats an unreadable staged manifest as empty", () => {
    expect(
      assess([staged("src/a.ts", "a")], { "src/a.ts": [sym("x", 1)] }, "[1"),
    ).toStrictEqual({
      state: "stale",
      sourcePaths: ["src/a.ts"],
      path: SYMBOLS,
      fileDetails: [
        {
          path: "src/a.ts",
          expectedCount: 1,
          coveredCount: 0,
          missing: [{ title: "x", line: 1 }],
          extra: [],
        },
      ],
    });
  });

  test("normalizes the manifest path to the repository root", () => {
    const run = (symbolsManifestPath: string) => {
      const reads: string[] = [];
      const result = assessStagedSymbolsManifest({
        symbolsManifestPath,
        sourceFiles: [],
        stagedFiles: [],
        readBaseFile: (filePath) => {
          reads.push(filePath);
          return null;
        },
      });
      return [result.path, reads];
    };
    expect(run("kb\\symbols.yaml")).toStrictEqual([
      SYMBOLS,
      ["kb/symbols.yaml"],
    ]);
    expect(run(path.join(process.cwd(), "kb", "symbols.yaml"))).toStrictEqual([
      SYMBOLS,
      [SYMBOLS],
    ]);
    expect(run("")).toStrictEqual([DEFAULT_SYMBOLS, [DEFAULT_SYMBOLS]]);
  });

  test("reads the base manifest only when the change does not stage it", () => {
    const reads: string[] = [];
    const readBaseFile = (filePath: string) => {
      reads.push(filePath);
      return manifest(rec("x", "src/a.ts"));
    };
    const { analyze } = analyzer({ "src/a.ts": [sym("x", 1)] });
    const source = staged("src/a.ts", "a");
    expect(
      assessStagedSymbolsManifest({
        symbolsManifestPath: SYMBOLS,
        sourceFiles: [source],
        stagedFiles: [source],
        readBaseFile,
        analyzeSource: analyze,
      }).state,
    ).toBe("fresh");
    expect(reads).toStrictEqual([SYMBOLS]);
    expect(
      assessStagedSymbolsManifest({
        symbolsManifestPath: SYMBOLS,
        sourceFiles: [source],
        stagedFiles: [source, staged(SYMBOLS, manifest())],
        readBaseFile,
        analyzeSource: analyze,
      }).state,
    ).toBe("stale");
    expect(reads).toStrictEqual([SYMBOLS]);
  });

  test("reads the committed manifest from Git HEAD", () => {
    // Larger than the default exec buffer.
    const padding = Array.from({ length: 12000 }, (_, i) =>
      rec(`pad${i}`.padEnd(100, "x"), "src/other.ts"),
    );
    const dir = repoWith({
      [SYMBOLS]: manifest(rec("x", "src/a.ts"), ...padding),
    });
    process.chdir(dir);
    const { analyze } = analyzer({ "src/a.ts": [sym("x", 1)] });
    const source = staged("src/a.ts", "a");
    const run = () =>
      assessStagedSymbolsManifest({
        symbolsManifestPath: SYMBOLS,
        sourceFiles: [source],
        stagedFiles: [source],
        analyzeSource: analyze,
      }).state;
    expect(run()).toBe("fresh");
    process.chdir(workspace());
    expect(run()).toBe("stale");
  });

  test("extracts declarations with the built-in analyzer by default", () => {
    const source = staged("src/a.ts", "export function alpha() {}\n");
    expect(
      assessStagedSymbolsManifest({
        symbolsManifestPath: SYMBOLS,
        sourceFiles: [source],
        stagedFiles: [
          source,
          staged(SYMBOLS, manifest(rec("alpha", "src/a.ts"))),
        ],
      }),
    ).toStrictEqual({
      state: "fresh",
      sourcePaths: ["src/a.ts"],
      path: SYMBOLS,
    });
  });
});

describe("collectStagedAuthoredSymbolsManifestEvidence", () => {
  const base = {
    id: "SYM-a",
    title: "a",
    sourceFile: "src/a.ts",
    status: "active",
    links: ["REQ-1", { type: "covered_by", target: "TEST-1" }],
    relationships: [{ type: "implements", target: "REQ-2" }],
    tags: ["t1", "t2"],
    owner: "o",
    priority: "p",
    severity: "s",
    text_ref: "r",
    granularity_reason: null,
    symbol_role: null,
  };

  function collect(
    head: string | null,
    stagedManifest: string | undefined,
    options: { sources?: string[]; ignoreMigrationOwnedEdits?: boolean } = {},
  ) {
    const sourceFiles = (options.sources ?? ["src/a.ts"]).map((file) =>
      staged(file, ""),
    );
    return collectStagedAuthoredSymbolsManifestEvidence({
      sourceFiles,
      stagedFiles:
        stagedManifest === undefined
          ? sourceFiles
          : [...sourceFiles, staged(DEFAULT_SYMBOLS, stagedManifest)],
      readBaseFile: (filePath) => (filePath === DEFAULT_SYMBOLS ? head : "x"),
      ...(options.ignoreMigrationOwnedEdits === undefined
        ? {}
        : { ignoreMigrationOwnedEdits: options.ignoreMigrationOwnedEdits }),
    });
  }

  const changed = (edit: object, headEdit: object = {}) =>
    collect(
      manifest({ ...base, ...headEdit }),
      manifest({ ...base, ...headEdit, ...edit }),
    ).changedEntityIds;

  test("reports nothing without a readable staged manifest", () => {
    const empty = { path: DEFAULT_SYMBOLS, entries: [], changedEntityIds: [] };
    expect(collect(manifest(base), undefined)).toStrictEqual(empty);
    expect(collect(manifest(base), "[1")).toStrictEqual(empty);
    let reads = 0;
    const source = staged("src/a.ts", "");
    collectStagedAuthoredSymbolsManifestEvidence({
      sourceFiles: [source],
      stagedFiles: [source],
      readBaseFile: () => {
        reads += 1;
        return null;
      },
    });
    expect(reads).toBe(0);
  });

  test("lists changed records under each staged source path", () => {
    expect(
      collect(
        manifest(
          base,
          { ...base, id: "SYM-b", title: "b", sourceFile: "src/b.ts" },
          { ...base, id: "SYM-c", title: "c", sourceFile: "src/c.ts" },
        ),
        manifest(
          { ...base, id: "SYM-z", title: "z", source: "src/a.ts" },
          { ...base, status: "deprecated" },
          { ...base, id: "SYM-b", title: "b", sourceFile: "src/b.ts" },
          { ...base, id: "SYM-c", title: "c2", sourceFile: "src/c.ts" },
          { ...base, id: undefined, title: "anon" },
          { ...base, id: "SYM-a", title: "a", sourceFile: "src/a.ts" },
          { title: "untitled-source" },
        ),
        { sources: ["src/b.ts", "src/a.ts", "src/d.ts"] },
      ),
    ).toStrictEqual({
      path: DEFAULT_SYMBOLS,
      entries: [{ sourcePath: "src/a.ts", entityIds: ["SYM-a", "SYM-z"] }],
      changedEntityIds: ["SYM-a", "SYM-c", "SYM-z"],
    });
  });

  test("treats a missing or unreadable base as empty", () => {
    for (const head of [null, "[1"])
      expect(collect(head, manifest(base)).changedEntityIds).toStrictEqual([
        "SYM-a",
      ]);
  });

  test("reads the base manifest from Git HEAD by default", () => {
    const dir = repoWith({ [DEFAULT_SYMBOLS]: manifest(base) });
    process.chdir(dir);
    const source = staged("src/a.ts", "");
    const run = () =>
      collectStagedAuthoredSymbolsManifestEvidence({
        sourceFiles: [source],
        stagedFiles: [source, staged(DEFAULT_SYMBOLS, manifest(base))],
      }).changedEntityIds;
    expect(run()).toStrictEqual([]);
    process.chdir(workspace());
    expect(run()).toStrictEqual(["SYM-a"]);
  });

  test("ignores what only a malformed value changes", () => {
    for (const field of [
      "status",
      "owner",
      "priority",
      "severity",
      "text_ref",
      "granularity_reason",
      "symbol_role",
    ])
      expect([field, changed({ [field]: 2 }, { [field]: 1 })]).toStrictEqual([
        field,
        [],
      ]);
    expect(changed({ title: 6 }, { title: 5 })).toStrictEqual([]);
    expect(
      collect(
        manifest({ id: "SYM-x", title: "x", status: "a" }),
        manifest({ id: "SYM-x", title: "x", status: "b" }),
      ).changedEntityIds,
    ).toStrictEqual([]);
  });

  test("compares string links, typed link targets and relationship targets", () => {
    expect(changed({ links: ["REQ-2"] }, { links: ["REQ-1"] })).toStrictEqual([
      "SYM-a",
    ]);
    expect(
      changed(
        { links: [{ type: "a", target: "y" }] },
        { links: [{ type: "a", target: "x" }] },
      ),
    ).toStrictEqual(["SYM-a"]);
    expect(
      changed(
        { relationships: [{ type: "a", target: "y" }] },
        { relationships: [{ type: "a", target: "x" }] },
      ),
    ).toStrictEqual(["SYM-a"]);
  });

  test("compares every authored field", () => {
    for (const edit of [
      { title: "b" },
      { status: "x" },
      { status: 1 },
      { links: ["REQ-9"] },
      { relationships: [] },
      { tags: ["t1"] },
      { owner: "x" },
      { owner: 1 },
      { priority: "x" },
      { priority: 1 },
      { severity: "x" },
      { severity: 1 },
      { text_ref: "x" },
      { text_ref: 1 },
      { granularity_reason: "legacy-link" },
      { symbol_role: "behavioral" },
    ])
      expect([edit, changed(edit)]).toStrictEqual([edit, ["SYM-a"]]);
    expect(
      changed({ symbol_role: "config" }, { symbol_role: "behavioral" }),
    ).toStrictEqual(["SYM-a"]);
    expect(
      changed({ symbol_role: null }, { symbol_role: "behavioral" }),
    ).toStrictEqual(["SYM-a"]);
    expect(
      changed({ symbol_role: 1 }, { symbol_role: "behavioral" }),
    ).toStrictEqual(["SYM-a"]);
    expect(
      changed({ symbol_role: "behavioral" }, { symbol_role: "behavioral" }),
    ).toStrictEqual([]);
  });

  test("ignores order and malformed entries in lists", () => {
    for (const edit of [
      { links: [{ target: "TEST-1", type: "covered_by" }, 3, "REQ-1"] },
      {
        links: [
          null,
          "REQ-1",
          { type: 1, target: "x" },
          { type: "x", target: 1 },
          { type: "covered_by", target: "TEST-1", note: "n" },
        ],
      },
      {
        relationships: [
          null,
          { type: 1, target: "x" },
          { type: "x", target: 1 },
          { type: "implements", target: "REQ-2", note: "n" },
        ],
      },
      { tags: ["t2", 4, "t1"] },
      { sourceLine: 9 },
    ])
      expect([edit, changed(edit)]).toStrictEqual([edit, []]);
    for (const [edit, headEdit] of [
      [{ links: "x" }, { links: [] }],
      [{ relationships: "x" }, { relationships: [] }],
      [{ tags: "x" }, { tags: [] }],
    ])
      expect([edit, changed(edit as object, headEdit)]).toStrictEqual([
        edit,
        [],
      ]);
  });

  test("sorts links and relationships by their JSON text", () => {
    const links = ["b", { type: "a", target: "z" }, "a"];
    const relationships = [
      { type: "b", target: "a" },
      { type: "a", target: "b" },
    ];
    expect(
      changed(
        {
          links: [...links].reverse(),
          relationships: [...relationships].reverse(),
        },
        { links, relationships },
      ),
    ).toStrictEqual([]);
  });

  test("treats a new record with migration edits as changed", () => {
    expect(
      collect(
        manifest(),
        manifest({
          ...base,
          tags: ["review:context-missing"],
          granularity_reason: "legacy-link",
        }),
        { ignoreMigrationOwnedEdits: true },
      ).changedEntityIds,
    ).toStrictEqual(["SYM-a"]);
  });

  test("separates migration-only edits when asked", () => {
    const run = (
      edit: object,
      headEdit: object = {},
      ignoreMigrationOwnedEdits?: boolean,
    ) =>
      collect(
        manifest({ ...base, ...headEdit }),
        manifest({ ...base, ...headEdit, ...edit }),
        { ignoreMigrationOwnedEdits },
      );
    const legacy = { granularity_reason: "legacy-link" };
    const context = { tags: ["review:context-missing", "t1", "t2"] };
    const migration = {
      path: DEFAULT_SYMBOLS,
      entries: [],
      changedEntityIds: [],
      migrationOnlyEntityIds: ["SYM-a"],
    };
    expect(run(legacy, {}, true)).toStrictEqual(migration);
    expect(run(context, {}, true)).toStrictEqual(migration);
    expect(run({ ...legacy, ...context }, {}, true)).toStrictEqual(migration);
    const changedA = {
      path: DEFAULT_SYMBOLS,
      entries: [{ sourcePath: "src/a.ts", entityIds: ["SYM-a"] }],
      changedEntityIds: ["SYM-a"],
    };
    expect(run(legacy, {}, false)).toStrictEqual(changedA);
    expect(run(legacy)).toStrictEqual(changedA);
    expect(
      run(legacy, { granularity_reason: "module-level-behavior" }, true),
    ).toStrictEqual(changedA);
    expect(
      run({ granularity_reason: "module-level-behavior" }, {}, true),
    ).toStrictEqual(changedA);
    expect(run({ tags: ["t1", "t2", "x"] }, {}, true)).toStrictEqual(changedA);
    expect(
      run({ ...context, owner: "x" }, { tags: ["t1", "t2"] }, true),
    ).toStrictEqual(changedA);
    expect(
      run({ ...legacy, symbol_role: "behavioral" }, {}, true),
    ).toStrictEqual(changedA);
    expect(run(legacy, { symbol_role: "behavioral" }, true)).toStrictEqual(
      migration,
    );
    expect(
      run(
        { tags: ["review:context-missing", "t1"] },
        { tags: ["review:context-missing", "t1", "t2"] },
        true,
      ),
    ).toStrictEqual(changedA);
    expect(
      collect(
        manifest(base),
        manifest({ ...base, ...legacy }, { ...base, id: "SYM-n", title: "n" }),
        { ignoreMigrationOwnedEdits: true },
      ),
    ).toStrictEqual({
      path: DEFAULT_SYMBOLS,
      entries: [{ sourcePath: "src/a.ts", entityIds: ["SYM-n"] }],
      changedEntityIds: ["SYM-n"],
      migrationOnlyEntityIds: ["SYM-a"],
    });
  });
});

describe("assessStagedSymbolsManifest with a base", () => {
  const FILE = "src/tags.ts";
  const BASE_CONTENT = [
    "const tagIdSchema = 1;",
    "function createTag() {",
    "  return 1;",
    "}",
  ].join("\n");
  const baseSymbols = [
    {
      name: "tagIdSchema",
      kind: "variable",
      startLine: 1,
      startColumn: 0,
      endLine: 1,
      endColumn: 1,
    },
    {
      name: "createTag",
      kind: "function",
      startLine: 2,
      startColumn: 0,
      endLine: 4,
      endColumn: 1,
    },
  ];

  function judge(options: {
    content: string;
    symbols: object[];
    stagedManifest?: string;
    baseManifest: string;
    base?: { content: string; symbols: object[] } | null;
    file?: StagedFile;
    inheritUnrecorded?: boolean;
  }) {
    const file = options.file ?? staged(FILE, options.content);
    const stagedFiles =
      options.stagedManifest === undefined
        ? [file]
        : [file, staged(SYMBOLS, options.stagedManifest)];
    const base =
      options.base === undefined
        ? { content: BASE_CONTENT, symbols: baseSymbols }
        : options.base;
    return assessStagedSymbolsManifest({
      ...(options.inheritUnrecorded ? { inheritUnrecorded: true } : {}),
      symbolsManifestPath: SYMBOLS,
      sourceFiles: [file],
      stagedFiles,
      analyzeSource: analyzer({ [file.path]: options.symbols }).analyze,
      readBaseFile: (filePath) =>
        filePath === SYMBOLS ? options.baseManifest : null,
      baseSource: () =>
        base === null
          ? null
          : {
              analysis: {
                symbols: base.symbols,
              } as unknown as SourceAnalysisResult,
              content: base.content,
            },
    });
  }

  const recorded = manifest(rec("createTag", FILE));

  test("an unchanged unrecorded declaration is inherited, not stale", () => {
    const content = [
      "const tagIdSchema = 1;",
      "function createTag() {",
      "  return 2;",
      "}",
    ].join("\n");
    expect(
      judge({ content, symbols: baseSymbols, baseManifest: recorded }),
    ).toEqual({
      state: "fresh",
      sourcePaths: [FILE],
      path: SYMBOLS,
      coveredSourcePaths: [FILE],
      fileDetails: [
        {
          path: FILE,
          expectedCount: 2,
          coveredCount: 1,
          missing: [],
          extra: [],
          changedCount: 1,
          inherited: {
            missing: [{ title: "tagIdSchema", line: 1 }],
            extra: [],
          },
        },
      ],
    });
  });

  test("an added unrecorded declaration is stale; the inherited one stays inherited", () => {
    const content = `${BASE_CONTENT}\nfunction deleteTag() {}`;
    const symbols = [
      ...baseSymbols,
      {
        name: "deleteTag",
        kind: "function",
        startLine: 5,
        startColumn: 0,
        endLine: 5,
        endColumn: 1,
      },
    ];
    const result = judge({ content, symbols, baseManifest: recorded });
    expect(result.state).toBe("stale");
    expect(result.sourcePaths).toEqual([FILE]);
    expect(result.coveredSourcePaths).toEqual([]);
    expect(result.fileDetails?.[0]?.missing).toEqual([
      { title: "deleteTag", line: 5 },
    ]);
    expect(result.fileDetails?.[0]?.inherited?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("a changed declaration that had no record at the base stays inherited when the base is a range's merge-base", () => {
    const content = [
      "const tagIdSchema = 2;",
      "function createTag() {",
      "  return 1;",
      "}",
    ].join("\n");
    const result = judge({
      content,
      symbols: baseSymbols,
      baseManifest: recorded,
      inheritUnrecorded: true,
    });
    expect(result.state).toBe("fresh");
    expect(result.fileDetails?.[0]?.missing).toEqual([]);
    expect(result.fileDetails?.[0]?.inherited?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("a new declaration and a declaration whose record the range removed are still judged for a range", () => {
    const added = judge({
      content: `${BASE_CONTENT}\nfunction deleteTag() {}`,
      symbols: [
        ...baseSymbols,
        {
          name: "deleteTag",
          kind: "function",
          startLine: 5,
          startColumn: 0,
          endLine: 5,
          endColumn: 1,
        },
      ],
      baseManifest: recorded,
      inheritUnrecorded: true,
    });
    expect(added.state).toBe("stale");
    expect(added.fileDetails?.[0]?.missing).toEqual([
      { title: "deleteTag", line: 5 },
    ]);
    const unrecorded = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: manifest(rec("createTag", FILE), rec("tagIdSchema", FILE)),
      stagedManifest: recorded,
      inheritUnrecorded: true,
    });
    expect(unrecorded.state).toBe("stale");
    expect(unrecorded.fileDetails?.[0]?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
    // Without a base declaration to inherit from, an edit is judged.
    const noBase = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: recorded,
      base: null,
      inheritUnrecorded: true,
    });
    expect(noBase.fileDetails?.[0]?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("a changed unrecorded declaration is stale", () => {
    const content = [
      "const tagIdSchema = 2;",
      "function createTag() {",
      "  return 1;",
      "}",
    ].join("\n");
    const result = judge({
      content,
      symbols: baseSymbols,
      baseManifest: recorded,
    });
    expect(result.state).toBe("stale");
    expect(result.fileDetails?.[0]?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
    expect(result.fileDetails?.[0]?.changedCount).toBe(1);
  });

  test("a record the commit removes leaves its unchanged declaration judged", () => {
    const result = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: manifest(rec("createTag", FILE), rec("tagIdSchema", FILE)),
      stagedManifest: recorded,
    });
    expect(result.state).toBe("stale");
    expect(result.fileDetails?.[0]?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("a record whose declaration the commit removes is stale", () => {
    const both = manifest(rec("createTag", FILE), rec("tagIdSchema", FILE));
    const result = judge({
      content: "function createTag() {\n  return 1;\n}",
      symbols: [{ ...baseSymbols[1], startLine: 1, endLine: 3 }],
      baseManifest: both,
    });
    expect(result.state).toBe("stale");
    expect(result.fileDetails?.[0]?.extra).toEqual(["tagIdSchema"]);
  });

  test("an untouched orphan record is inherited; a new mistyped record is stale", () => {
    const orphan = manifest(rec("createTag", FILE), rec("goneBefore", FILE));
    const inherited = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: orphan,
    });
    expect(inherited.state).toBe("fresh");
    expect(inherited.fileDetails?.[0]?.inherited?.extra).toEqual([
      "goneBefore",
    ]);
    const mistyped = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: recorded,
      stagedManifest: manifest(rec("createTag", FILE), rec("tagIdSchem", FILE)),
    });
    expect(mistyped.state).toBe("stale");
    expect(mistyped.fileDetails?.[0]?.extra).toEqual(["tagIdSchem"]);
  });

  test("an added file is judged on every declaration", () => {
    const result = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: manifest(),
      stagedManifest: recorded,
      base: null,
    });
    expect(result.state).toBe("stale");
    expect(result.fileDetails?.[0]?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
    expect(result.fileDetails?.[0]?.inherited).toEqual({
      missing: [],
      extra: [],
    });
  });

  test("a renamed file is compared with the records of its old path", () => {
    const file: StagedFile = {
      path: "src/labels.ts",
      oldPath: FILE,
      status: "R",
      hunkRanges: [],
      content: BASE_CONTENT,
    };
    const result = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      file,
      baseManifest: recorded,
      stagedManifest: recorded,
    });
    // The record still points at the old path: the commit caused the gap.
    expect(result.state).toBe("stale");
    expect(result.fileDetails?.[0]?.missing).toEqual([
      { title: "createTag", line: 2 },
    ]);
    expect(result.fileDetails?.[0]?.inherited?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("an unusable base analysis judges the file like an added one", () => {
    const result = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: recorded,
      base: { content: BASE_CONTENT, symbols: [] },
    });
    // The base declared nothing, so every declaration is new.
    expect(result.state).toBe("stale");
    expect(result.fileDetails?.[0]?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("a fully recorded file stays fresh with no detail", () => {
    const both = manifest(rec("createTag", FILE), rec("tagIdSchema", FILE));
    expect(
      judge({
        content: BASE_CONTENT,
        symbols: baseSymbols,
        baseManifest: both,
      }),
    ).toEqual({
      state: "fresh",
      sourcePaths: [FILE],
      path: SYMBOLS,
      coveredSourcePaths: [FILE],
    });
  });
  test("inherited gaps are listed sorted, judged ones are not repeated", () => {
    const content = [
      "const zeta = 1;",
      "const alpha = 1;",
      "function createTag() {",
      "  return 1;",
      "}",
    ].join("\n");
    const symbols = [
      { ...baseSymbols[0], name: "zeta" },
      { ...baseSymbols[0], name: "alpha", startLine: 2, endLine: 2 },
      { ...baseSymbols[1], startLine: 3, endLine: 5 },
    ];
    const withOrphans = manifest(
      rec("createTag", FILE),
      rec("zz", FILE),
      rec("aa", FILE),
    );
    const result = judge({
      content,
      symbols,
      baseManifest: withOrphans,
      stagedManifest: manifest(
        rec("createTag", FILE),
        rec("zz", FILE),
        rec("aa", FILE),
        rec("typo", FILE),
      ),
      base: { content, symbols },
    });
    expect(result.fileDetails?.[0]?.extra).toEqual(["typo"]);
    expect(result.fileDetails?.[0]?.inherited).toEqual({
      missing: [
        { title: "alpha", line: 2 },
        { title: "zeta", line: 1 },
      ],
      extra: ["aa", "zz"],
    });
  });

  test("a coarse base record is not a record the commit removes", () => {
    const coarse = { granularity_reason: "module-level-behavior" };
    const result = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: manifest(
        rec("createTag", FILE),
        rec("tagIdSchema", FILE, coarse),
      ),
      stagedManifest: recorded,
    });
    expect(result.state).toBe("fresh");
    expect(result.fileDetails?.[0]?.inherited?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("a base title with one plain record among coarse ones is a record", () => {
    const coarse = { granularity_reason: "module-level-behavior" };
    const result = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: manifest(
        rec("createTag", FILE),
        rec("tagIdSchema", FILE, coarse),
        rec("tagIdSchema", FILE),
      ),
      stagedManifest: recorded,
    });
    expect(result.state).toBe("stale");
    expect(result.fileDetails?.[0]?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("a staged file without content compares as empty text", () => {
    const result = judge({
      content: "",
      file: staged(FILE),
      symbols: [baseSymbols[0], baseSymbols[1]],
      baseManifest: recorded,
      base: { content: "", symbols: baseSymbols },
    });
    expect(result.state).toBe("fresh");
    expect(result.fileDetails?.[0]?.inherited?.missing).toEqual([
      { title: "tagIdSchema", line: 1 },
    ]);
  });

  test("an untouched orphan record of a file without a base stays inherited", () => {
    const result = judge({
      content: BASE_CONTENT,
      symbols: baseSymbols,
      baseManifest: manifest(rec("createTag", FILE), rec("goneBefore", FILE)),
      base: null,
    });
    expect(result.state).toBe("stale");
    expect(result.fileDetails?.[0]?.extra).toEqual([]);
    expect(result.fileDetails?.[0]?.inherited?.extra).toEqual(["goneBefore"]);
  });

  test("a file whose every record is documented coarse is covered with a base", () => {
    const coarse = { granularity_reason: "config-artifact" };
    const editedContent = [
      "const tagIdSchema = 2;",
      "function createTag() {",
      "  return 2;",
      "}",
    ].join("\n");
    expect(
      judge({
        content: editedContent,
        symbols: baseSymbols,
        baseManifest: manifest(
          rec("tagIdSchema", FILE, coarse),
          rec("createTag", FILE, coarse),
        ),
      }),
    ).toStrictEqual({
      state: "fresh",
      sourcePaths: [FILE],
      path: SYMBOLS,
      coveredSourcePaths: [FILE],
    });
  });

  test("mixed coarse-covered and non-coarse files report coarse paths in coveredSourcePaths", () => {
    const coarse = { granularity_reason: "config-artifact" };
    const coarseFile = staged("src/coarse.ts", "export const a = 2;");
    const staleFile = staged(
      "src/stale.ts",
      "export function keep() {}\nexport function added() {}",
    );
    const freshFile = staged("src/fresh.ts", "export function ok() {}");
    const baseManifest = manifest(
      rec("a", "src/coarse.ts", coarse),
      rec("keep", "src/stale.ts"),
      rec("ok", "src/fresh.ts"),
    );
    const { analyze } = analyzer({
      "src/coarse.ts": [sym("a", 1)],
      "src/stale.ts": [sym("keep", 1), sym("added", 2)],
      "src/fresh.ts": [sym("ok", 1)],
    });
    const baseByPath: Record<
      string,
      { content: string; symbols: ReturnType<typeof sym>[] }
    > = {
      "src/coarse.ts": {
        content: "export const a = 1;",
        symbols: [sym("a", 1)],
      },
      "src/stale.ts": {
        content: "export function keep() {}",
        symbols: [sym("keep", 1)],
      },
      "src/fresh.ts": {
        content: "export function ok() {}",
        symbols: [sym("ok", 1)],
      },
    };
    const baseSource = (file: StagedFile) => {
      const entry = baseByPath[file.path];
      return entry
        ? {
            analysis: {
              symbols: entry.symbols,
            } as unknown as SourceAnalysisResult,
            content: entry.content,
          }
        : null;
    };

    const withStale = assessStagedSymbolsManifest({
      symbolsManifestPath: SYMBOLS,
      sourceFiles: [staleFile, coarseFile],
      stagedFiles: [staleFile, coarseFile],
      analyzeSource: analyze,
      readBaseFile: (filePath) => (filePath === SYMBOLS ? baseManifest : null),
      baseSource,
    });
    expect(withStale.state).toBe("stale");
    expect(withStale.sourcePaths).toEqual(["src/stale.ts"]);
    expect(withStale.coveredSourcePaths).toEqual(["src/coarse.ts"]);
    expect(withStale.fileDetails?.map((detail) => detail.path)).toEqual([
      "src/stale.ts",
    ]);

    const withFresh = assessStagedSymbolsManifest({
      symbolsManifestPath: SYMBOLS,
      sourceFiles: [freshFile, coarseFile],
      stagedFiles: [freshFile, coarseFile],
      analyzeSource: analyze,
      readBaseFile: (filePath) => (filePath === SYMBOLS ? baseManifest : null),
      baseSource,
    });
    expect(withFresh).toStrictEqual({
      state: "fresh",
      sourcePaths: ["src/coarse.ts", "src/fresh.ts"],
      path: SYMBOLS,
      coveredSourcePaths: ["src/coarse.ts", "src/fresh.ts"],
    });
  });

  test("legacy-link and unknown granularity reasons are not treated as coarse-covered with a base", () => {
    const editedContent = [
      "const tagIdSchema = 2;",
      "function createTag() {",
      "  return 1;",
      "}",
    ].join("\n");
    for (const reason of ["legacy-link", "made-up-reason"]) {
      const result = judge({
        content: editedContent,
        symbols: baseSymbols,
        baseManifest: manifest(
          rec("createTag", FILE, { granularity_reason: reason }),
        ),
      });
      expect(result.state).toBe("stale");
      expect(result.coveredSourcePaths).toEqual([]);
      expect(result.fileDetails?.[0]?.missing).toEqual([
        { title: "tagIdSchema", line: 1 },
      ]);
    }
  });
});

describe("unrecordedDeclarations", () => {
  const FILE = "src/a.ts";
  const analysis = (...symbols: object[]) =>
    ({ symbols }) as unknown as SourceAnalysisResult;
  const coarse = { granularity_reason: "module-level-behavior" };

  test("declarations without a record of the file are listed by title", () => {
    expect(
      unrecordedDeclarations(
        FILE,
        analysis(
          sym("zeta", 1),
          sym("beta", 3),
          sym("alpha", 5, { startLine: 5 }),
        ),
        [rec("beta", FILE), rec("zeta", "src/other.ts")],
      ),
    ).toEqual([
      { title: "alpha", line: 5 },
      { title: "zeta", line: 1 },
    ]);
  });

  test("a file whose every record is coarse has none", () => {
    expect(
      unrecordedDeclarations(FILE, analysis(sym("a", 1), sym("b", 3)), [
        rec("a", FILE, coarse),
      ]),
    ).toEqual([]);
  });

  test("a file without records lists every declaration", () => {
    expect(unrecordedDeclarations(FILE, analysis(sym("a", 1)), [])).toEqual([
      { title: "a", line: 1 },
    ]);
  });

  test("a coarse title among plain records is not listed", () => {
    expect(
      unrecordedDeclarations(
        FILE,
        analysis(sym("a", 1), sym("b", 3), sym("c", 5)),
        [rec("a", FILE, coarse), rec("b", FILE)],
      ),
    ).toEqual([{ title: "c", line: 5 }]);
  });

  test("a declaration without a line reads line 0", () => {
    expect(
      unrecordedDeclarations(
        FILE,
        analysis({ name: "a", kind: "function" }),
        [],
      ),
    ).toEqual([{ title: "a", line: 0 }]);
  });
});
