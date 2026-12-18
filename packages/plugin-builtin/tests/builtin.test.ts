import { afterEach, describe, expect, spyOn, test } from "bun:test";
import {
  validateKibiPlugin,
  validateSourceAnalysisResult,
  validateSourceAnalysisResultV2,
} from "@getkibi/plugin-sdk";
import { FunctionDeclaration, Project } from "ts-morph";
import {
  collectGranularityCandidates,
  createBuiltinTsMorphSourceAnalysisProvider,
  createBuiltinTsMorphSymbolExtractor,
  createBuiltinTsMorphSymbolExtractorV2,
  enrichSymbolCoordinatesWithTsMorph,
  isPrivateClassMember,
  kibiPlugin,
  onlyCandidate,
} from "../src/index.js";

const spies: { mockRestore(): void }[] = [];
afterEach(() => {
  for (const spy of spies.splice(0)) spy.mockRestore();
});

// executable_for TEST-capability-plugin-builtin-parity-v1
describe("kibi-plugin-builtin", () => {
  test("v1 and v2 extractors do not retain analyzed files between calls", async () => {
    const projects = new Set<Project>();
    const createSourceFile = Project.prototype.createSourceFile;
    const spy = spyOn(Project.prototype, "createSourceFile").mockImplementation(
      function (
        this: Project,
        ...args: Parameters<Project["createSourceFile"]>
      ) {
        projects.add(this);
        return createSourceFile.apply(this, args);
      },
    );
    spies.push(spy);
    const v1 = createBuiltinTsMorphSymbolExtractor();
    const v2 = createBuiltinTsMorphSymbolExtractorV2();
    for (let index = 0; index < 8; index += 1) {
      const input = {
        path: `src/file-${index}.ts`,
        content: `export function f${index}() {}\n`,
      };
      expect(v1.analyze(input).symbols.map((s) => s.name)).toEqual([
        `f${index}`,
      ]);
      const result = await v2.analyze(input);
      expect(result.status).toBe("ok");
      expect(result.symbols.map((s) => s.name)).toEqual([`f${index}`]);
    }
    const broken = await v2.analyze({
      path: "src/broken.ts",
      content: "export function (",
    });
    expect(broken.status).toBe("partial");
    expect(projects.size).toBe(2);
    for (const project of projects)
      expect(project.getSourceFiles()).toEqual([]);
  }, 30_000);

  // executable_for TEST-capability-plugin-builtin-parity-v1
  test("plugin validates against kibi-plugin-sdk", () => {
    const validated = validateKibiPlugin(kibiPlugin);
    expect(validated.id).toBe("kibi-plugin-builtin");
    expect(validated.permissions).toEqual({
      network: false,
      metered: false,
      secrets: [],
    });
    expect(validated.capabilities.semanticClassifier?.id).toBeTruthy();
    expect(validated.capabilities.ontologyPack?.id).toBeTruthy();
    expect(validated.capabilities.symbolExtractor?.id).toBeTruthy();
    expect(validated.capabilities.symbolExtractorV2?.id).toBeTruthy();
  });

  // executable_for TEST-capability-plugin-builtin-parity-v1
  test("TS extractor analyzes a simple exported function", () => {
    const extractor = createBuiltinTsMorphSymbolExtractor();
    expect(extractor.supports({ path: "src/hello.ts" })).toBe(true);

    const result = extractor.analyze({
      path: "src/hello.ts",
      content:
        "export function greet(name: string): string {\n  return name;\n}\n",
    });

    const validated = validateSourceAnalysisResult(result);
    expect(validated.language).toBe("typescript");
    expect(validated.module.analysisMode).toBe("parser");
    expect(validated.module.title).toBe("hello");
    expect(validated.symbols).toHaveLength(1);
    expect(validated.symbols[0]?.name).toBe("greet");
    expect(validated.symbols[0]?.kind).toBe("function");
    expect(validated.symbols[0]?.startLine).toBe(1);
  });

  test("v2 extractor provides qualified containers and exact UTF-16 name ranges", async () => {
    const extractor = createBuiltinTsMorphSymbolExtractorV2();
    expect(extractor.supports({ path: "src/nested.ts" })).toBe(true);

    const content =
      'const marker = "😀"; export class Outer {\r\n  method() { return "😀"; }\r\n}\r\n';
    const result = await extractor.analyze({
      path: "src/nested.ts",
      content,
      language: "typescript",
    });
    const validated = validateSourceAnalysisResultV2(result, {
      path: "src/nested.ts",
      content,
      language: "typescript",
    });

    expect(validated.status).toBe("ok");
    expect(validated.contractVersion).toBe("kibi.symbol-extractor.v2");
    const classSymbol = validated.symbols.find(
      (symbol) => symbol.name === "Outer",
    );
    const methodSymbol = validated.symbols.find(
      (symbol) => symbol.name === "Outer.method",
    );
    expect(classSymbol?.nameRange?.startColumn).toBe(content.indexOf("Outer"));
    expect(methodSymbol).toMatchObject({
      qualifiedName: "Outer.method",
      containerName: "Outer",
      nativeKind: "MethodDeclaration",
      nameRange: {
        startLine: 2,
        startColumn: 2,
        endLine: 2,
        endColumn: 8,
      },
    });
    expect(validated.diagnostics).toEqual([]);
    expect(validated.uncoveredRanges).toEqual([]);
  });

  test("v2 extractor reports unsupported file types without symbols", async () => {
    const extractor = createBuiltinTsMorphSymbolExtractorV2();
    const input = { path: "src/readme.md", content: "# Notes" };
    expect(extractor.supports({ path: input.path })).toBe(false);
    const result = await extractor.analyze(input);
    const validated = validateSourceAnalysisResultV2(result, input);
    expect(validated.status).toBe("unsupported");
    expect(validated.symbols).toEqual([]);
    expect(validated.diagnostics).toHaveLength(1);
  });

  test("v2 extractor marks syntax errors partial while accepting an empty file", async () => {
    const extractor = createBuiltinTsMorphSymbolExtractorV2();
    const emptyInput = { path: "src/empty.ts", content: "\r\n" };
    const empty = validateSourceAnalysisResultV2(
      await extractor.analyze(emptyInput),
      emptyInput,
    );
    expect(empty.status).toBe("ok");
    expect(empty.symbols).toEqual([]);

    const malformedInput = {
      path: "src/malformed.ts",
      content: "export function broken( {\r\n",
    };
    const malformed = validateSourceAnalysisResultV2(
      await extractor.analyze(malformedInput),
      malformedInput,
    );
    expect(malformed.status).toBe("partial");
    expect(malformed.diagnostics.length).toBeGreaterThan(0);
    expect(malformed.uncoveredRanges.length).toBeGreaterThan(0);
  });

  test("v2 extractor reports only syntax, independent of imports and library types", async () => {
    const extractor = createBuiltinTsMorphSymbolExtractorV2();
    const typedJsInput = {
      path: "src/typed.js",
      content:
        "export function run(value: number): string {\n  return '';\n}\n",
    };
    const typedJs = validateSourceAnalysisResultV2(
      await extractor.analyze(typedJsInput),
      typedJsInput,
    );
    expect(typedJs.status).toBe("partial");
    expect(typedJs.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      "TS8010",
    );

    const unresolvedInput = {
      path: "src/unresolved.ts",
      content:
        "import { missing } from './missing.js';\nexport const load = (): Promise<Map<string, number>> => missing();\n",
    };
    const unresolved = validateSourceAnalysisResultV2(
      await extractor.analyze(unresolvedInput),
      unresolvedInput,
    );
    expect(unresolved.status).toBe("ok");
    expect(unresolved.diagnostics).toEqual([]);
    expect(unresolved.symbols.map((symbol) => symbol.name)).toEqual(["load"]);
  });

  test("v2 exposes declaration extraction errors while v1 preserves legacy recovery", async () => {
    const spy = spyOn(
      FunctionDeclaration.prototype,
      "getName",
    ).mockImplementation(() => {
      throw new Error("Declaration access failed");
    });
    spies.push(spy);
    const input = { path: "source.ts", content: "export function run() {}" };
    expect(
      createBuiltinTsMorphSymbolExtractor().analyze(input).symbols,
    ).toEqual([]);
    const result = await createBuiltinTsMorphSymbolExtractorV2().analyze(input);
    expect(result.status).toBe("failed");
    expect(result.diagnostics[0]?.message).toContain(
      "Declaration access failed",
    );
  });

  test("granularity candidates come from a syntax-only project", () => {
    const options: unknown[] = [];
    const createSourceFile = Project.prototype.createSourceFile;
    spies.push(
      spyOn(Project.prototype, "createSourceFile").mockImplementation(function (
        this: Project,
        ...args: Parameters<Project["createSourceFile"]>
      ) {
        options.push(this.getCompilerOptions());
        return createSourceFile.apply(this, args);
      }),
    );
    const found = collectGranularityCandidates(
      "src/listed.ts",
      "export function listed() {}",
    );
    expect(found).toStrictEqual([{ name: "listed", kind: "function" }]);
    expect(options).toStrictEqual([
      { noLib: true, noResolve: true, types: [] },
    ]);
  });

  // executable_for TEST-capability-plugin-builtin-parity-v1
  test("granularity helpers and onlyCandidate are exported", () => {
    const found = collectGranularityCandidates(
      "src/box.ts",
      [
        "export class Box {",
        "  run() {}",
        "  private hide() {}",
        "}",
        "export function handle() {}",
      ].join("\n"),
    );
    expect(found.some((item) => item.name === "Box.run")).toBe(true);
    expect(found.some((item) => item.name === "run")).toBe(true);
    expect(found.some((item) => item.name === "handle")).toBe(true);
    expect(found.some((item) => item.name === "hide")).toBe(false);
    expect(onlyCandidate(["one"])).toBe("one");
    expect(onlyCandidate(["one", "two"])).toBeUndefined();
    expect(isPrivateClassMember({ getName: () => "#secret" })).toBe(true);
  });

  // executable_for TEST-capability-plugin-builtin-parity-v1
  test("coordinate enrichment fills line spans for exported titles", async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import(
      "node:fs"
    );
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const root = mkdtempSync(join(tmpdir(), "kibi-builtin-enrich-"));
    try {
      mkdirSync(join(root, "src"), { recursive: true });
      writeFileSync(
        join(root, "src", "widget.ts"),
        "export function exportedFn() {}\n",
      );
      const enriched = await enrichSymbolCoordinatesWithTsMorph(
        [
          {
            id: "SYM-1",
            title: "exportedFn",
            sourceFile: "src/widget.ts",
          },
        ],
        root,
      );
      expect(enriched[0]?.sourceLine).toBe(1);
      expect(enriched[0]?.coordinatesGeneratedAt).toBeTruthy();
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // executable_for TEST-capability-plugin-builtin-parity-v1
  test("coordinate enrichment refuses private class members the extractor never produces", async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import(
      "node:fs"
    );
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const root = mkdtempSync(join(tmpdir(), "kibi-builtin-enrich-private-"));
    try {
      mkdirSync(join(root, "src"), { recursive: true });
      const source = [
        "export class Greeter {",
        "  #secret = 1;",
        "  greet() {",
        "    return this.helper();",
        "  }",
        "  private helper() {",
        '    return "hello";',
        "  }",
        "}",
        "",
      ].join("\n");
      writeFileSync(join(root, "src", "greeter.ts"), source);
      const extracted = createBuiltinTsMorphSourceAnalysisProvider()
        .analyzeText("src/greeter.ts", source)
        .symbols.map((symbol) => symbol.name);
      expect(extracted).toContain("Greeter.greet");
      expect(extracted).not.toContain("Greeter.helper");

      const enriched = await enrichSymbolCoordinatesWithTsMorph(
        [
          {
            id: "SYM-greet",
            title: "Greeter.greet",
            sourceFile: "src/greeter.ts",
          },
          {
            id: "SYM-helper",
            title: "Greeter.helper",
            sourceFile: "src/greeter.ts",
          },
          {
            id: "SYM-helper-bare",
            title: "helper",
            sourceFile: "src/greeter.ts",
          },
          {
            id: "SYM-secret",
            title: "Greeter.#secret",
            sourceFile: "src/greeter.ts",
          },
          {
            id: "SYM-gone",
            title: "Greeter.gone",
            sourceFile: "src/greeter.ts",
          },
        ],
        root,
      );
      expect(enriched[0]).toMatchObject({ sourceLine: 3 });
      expect(enriched[0]?.coordinateRefreshFailure).toBeUndefined();
      for (const entry of enriched.slice(1, 4)) {
        expect(entry.sourceLine).toBeUndefined();
        expect(entry.coordinateRefreshFailure).toContain(
          "is a private class member; the symbol extractor tracks only public declarations",
        );
      }
      // A declaration that does not exist at all is a plain miss.
      expect(enriched[4]).toEqual({
        id: "SYM-gone",
        title: "Greeter.gone",
        sourceFile: "src/greeter.ts",
      });
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  // executable_for TEST-capability-plugin-builtin-parity-v1
  test("coordinate enrichment over many files builds the type checker once and matches per-file results", async () => {
    const { mkdtempSync, mkdirSync, writeFileSync, rmSync } = await import(
      "node:fs"
    );
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const root = mkdtempSync(join(tmpdir(), "kibi-builtin-enrich-many-"));
    try {
      mkdirSync(join(root, "src"), { recursive: true });
      const entries = Array.from({ length: 6 }, (_, index) => {
        writeFileSync(
          join(root, "src", `widget-${index}.ts`),
          `import { helper } from "./shared";\n\nexport function widget${index}() {\n  return helper();\n}\n`,
        );
        return {
          id: `SYM-${index}`,
          title: `widget${index}`,
          sourceFile: `src/widget-${index}.ts`,
        };
      });
      writeFileSync(
        join(root, "src", "shared.ts"),
        "export function helper() {\n  return 1;\n}\n",
      );
      entries.push({ id: "SYM-missing", title: "gone", sourceFile: "nope.ts" });
      const strip = (
        items: readonly Record<string, unknown>[],
      ): Record<string, unknown>[] =>
        items.map(({ coordinatesGeneratedAt: _at, ...rest }) => rest);

      // Export checks build the type checker's program, and adding a file
      // discards it. Every file must be added before the first check, so the
      // program is built once rather than once per newly seen file.
      const events: string[] = [];
      const addSourceFileAtPath = Project.prototype.addSourceFileAtPath;
      const addSpy = spyOn(
        Project.prototype,
        "addSourceFileAtPath",
      ).mockImplementation(function (
        this: Project,
        ...args: Parameters<Project["addSourceFileAtPath"]>
      ) {
        events.push("add");
        return addSourceFileAtPath.apply(this, args);
      });
      const isExported = FunctionDeclaration.prototype.isExported;
      const exportSpy = spyOn(
        FunctionDeclaration.prototype,
        "isExported",
      ).mockImplementation(function (this: FunctionDeclaration) {
        events.push("export-check");
        return isExported.call(this);
      });
      spies.push(addSpy, exportSpy);
      const together = await enrichSymbolCoordinatesWithTsMorph(entries, root);
      addSpy.mockRestore();
      exportSpy.mockRestore();
      expect(events.filter((event) => event === "add")).toHaveLength(6);
      expect(events.lastIndexOf("add")).toBeLessThan(
        events.indexOf("export-check"),
      );

      const separately = [];
      for (const entry of entries) {
        separately.push(
          ...(await enrichSymbolCoordinatesWithTsMorph([entry], root)),
        );
      }
      expect(strip(together)).toEqual(strip(separately));
      expect(together[2]).toMatchObject({ sourceLine: 3, sourceEndLine: 5 });
      expect(together[6]).toEqual(entries[6]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("analysis of a path the working tree holds as a directory", () => {
  test("is analysed from the supplied text, never read from disk", async () => {
    const { mkdirSync, mkdtempSync, rmSync } = await import("node:fs");
    const { tmpdir } = await import("node:os");
    const { join } = await import("node:path");
    const dir = mkdtempSync(join(tmpdir(), "kibi-builtin-dir-"));
    const previous = process.cwd();
    try {
      mkdirSync(join(dir, "src", "canvas.ts"), { recursive: true });
      process.chdir(dir);
      const extractor = createBuiltinTsMorphSymbolExtractorV2();
      const result = await extractor.analyze({
        path: "src/canvas.ts",
        content: "export function openCanvas() { return 1; }\n",
      });
      expect(result.status).toBe("ok");
      expect(result.symbols.map((symbol) => symbol.name)).toContain(
        "openCanvas",
      );
    } finally {
      process.chdir(previous);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
