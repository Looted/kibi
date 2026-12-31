import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { qualifiedSourceAnalyzers } from "../../src/plugins/approved-source-analyzers.generated.js";
import {
  APPROVED_SCHEMA_READERS,
  APPROVED_SOURCE_ANALYZERS,
} from "../../src/plugins/approved-source-analyzers.js";
import { verifyApprovedSourceAnalyzer } from "../../src/plugins/maintenance-source-analysis.js";

const SHA256 = /^[0-9a-f]{64}$/;
const TREESITTER_PACKAGE_VERSION = (
  JSON.parse(
    readFileSync(
      path.resolve(
        import.meta.dirname,
        "../../../plugin-treesitter/package.json",
      ),
      "utf8",
    ),
  ) as { version: string }
).version;

function expectDigests(files: Readonly<Record<string, string>>): void {
  for (const [file, digest] of Object.entries(files)) {
    expect({ file, ok: SHA256.test(digest) }).toStrictEqual({ file, ok: true });
  }
}

describe("approved source analyzers", () => {
  test("re-exports the generated qualification list", () => {
    expect(APPROVED_SOURCE_ANALYZERS).toBe(qualifiedSourceAnalyzers);
  });

  test("pins the tree-sitter analyzer and its runtime closure", () => {
    expect(APPROVED_SOURCE_ANALYZERS.map((a) => a.packageName)).toStrictEqual([
      "@getkibi/plugin-treesitter",
    ]);
    const [analyzer] = APPROVED_SOURCE_ANALYZERS;
    expect(analyzer.version).toBe(TREESITTER_PACKAGE_VERSION);
    expect(Object.keys(analyzer.files)).toStrictEqual([
      "SBOM.spdx.json",
      "THIRD_PARTY_NOTICES.md",
      "assets/queries/bash.scm",
      "assets/queries/c.scm",
      "assets/queries/cpp-extra.scm",
      "assets/queries/cpp.scm",
      "assets/queries/csharp-extra.scm",
      "assets/queries/csharp.scm",
      "assets/queries/dart.scm",
      "assets/queries/elixir.scm",
      "assets/queries/gdscript.scm",
      "assets/queries/go.scm",
      "assets/queries/hcl.scm",
      "assets/queries/java-extra.scm",
      "assets/queries/java.scm",
      "assets/queries/kotlin.scm",
      "assets/queries/lua.scm",
      "assets/queries/objc.scm",
      "assets/queries/objcpp.scm",
      "assets/queries/php.scm",
      "assets/queries/powershell.scm",
      "assets/queries/prolog.scm",
      "assets/queries/python.scm",
      "assets/queries/ruby.scm",
      "assets/queries/rust-extra.scm",
      "assets/queries/rust.scm",
      "assets/queries/scala.scm",
      "assets/queries/swift.scm",
      "assets/queries/terraform.scm",
      "assets/queries/zig.scm",
      "catalog.json",
      "dist/analysis-worker.js",
      "dist/catalog.js",
      "dist/declarations-cfamily.js",
      "dist/declarations-elixir.js",
      "dist/declarations-objc.js",
      "dist/declarations.js",
      "dist/extractor.js",
      "dist/index.js",
      "dist/language-packs.js",
      "dist/macro-reading.js",
      "dist/objc-reading.js",
      "dist/performance-timing.js",
      "dist/preprocessor-idioms.js",
      "dist/preprocessor-passes.js",
      "dist/reference-nodes.js",
      "dist/references-bash.js",
      "dist/references-c.js",
      "dist/references-hcl.js",
      "dist/references-php.js",
      "dist/references.js",
      "dist/syntax.js",
      "integrity.json",
      "licenses/web-tree-sitter-MIT.txt",
      "package.json",
    ]);
    expectDigests(analyzer.files);
    expect(
      analyzer.dependencies.map((d) => [d.packageName, d.version]),
    ).toStrictEqual([["web-tree-sitter", "0.27.0"]]);
    const [dependency] = analyzer.dependencies;
    expect(Object.keys(dependency.files)).toStrictEqual([
      "LICENSE",
      "debug/web-tree-sitter.cjs",
      "debug/web-tree-sitter.js",
      "debug/web-tree-sitter.wasm",
      "package.json",
      "web-tree-sitter.cjs",
      "web-tree-sitter.js",
      "web-tree-sitter.wasm",
    ]);
    expectDigests(dependency.files);
  });

  test("the MIT licence text is pinned once for both copies", () => {
    const [analyzer] = APPROVED_SOURCE_ANALYZERS;
    expect(analyzer.files["licenses/web-tree-sitter-MIT.txt"]).toBe(
      analyzer.dependencies[0].files.LICENSE,
    );
  });
});

describe("approved schema readers", () => {
  const plugin = path.resolve(import.meta.dirname, "../../../plugin-sql");

  test("pins plugin-sql at the version the repository builds, with its database", () => {
    const manifest = JSON.parse(
      readFileSync(path.join(plugin, "package.json"), "utf8"),
    ) as { version: string; dependencies: Record<string, string> };
    expect(
      APPROVED_SCHEMA_READERS.map((reader) => [
        reader.packageName,
        reader.version,
      ]),
    ).toStrictEqual([["@getkibi/plugin-sql", manifest.version]]);
    const [reader] = APPROVED_SCHEMA_READERS;
    expect(Object.keys(reader.files)).toContain("dist/worker.js");
    expectDigests(reader.files);
    expect(
      reader.dependencies.map((item) => [item.packageName, item.version]),
    ).toStrictEqual(Object.entries(manifest.dependencies));
    const database = Object.keys(reader.dependencies[0]?.files ?? {});
    expect(database).toContain("dist/pglite.wasm");
    expect(database).toContain("dist/vector.tar.gz");
    expect(Object.keys(reader.dependencies[1]?.files ?? {})).toContain(
      "dist/sqlite3.wasm",
    );
  });

  test("refuses packages beside the approved files", () => {
    const root = mkdtempSync(path.join(tmpdir(), "kibi-approved-"));
    try {
      const files = {
        "package.json": '{"name":"reader","version":"1.0.0"}',
        "dist/sub/index.js": "export {};\n",
      };
      mkdirSync(path.join(root, "dist/sub"), { recursive: true });
      mkdirSync(path.join(root, "node_modules"));
      for (const [file, content] of Object.entries(files))
        writeFileSync(path.join(root, file), content);
      const approval = {
        packageName: "reader",
        version: "1.0.0",
        files: Object.fromEntries(
          Object.entries(files).map(([file, content]) => [
            file,
            createHash("sha256").update(content).digest("hex"),
          ]),
        ),
        dependencies: [],
      };
      expect(verifyApprovedSourceAnalyzer(root, approval)).toMatch(SHA256);
      for (const folder of ["dist", "dist/sub"]) {
        mkdirSync(path.join(root, folder, "node_modules"));
        expect(() => verifyApprovedSourceAnalyzer(root, approval)).toThrow(
          `Unapproved packages beside approved files: ${folder}/node_modules`,
        );
        rmSync(path.join(root, folder, "node_modules"), { recursive: true });
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  test("the built plugin and its database match the approval", () => {
    const [reader] = APPROVED_SCHEMA_READERS;
    expect(verifyApprovedSourceAnalyzer(plugin, reader)).toMatch(SHA256);
  });
});
