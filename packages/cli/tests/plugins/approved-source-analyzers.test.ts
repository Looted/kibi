import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import path from "node:path";
import { qualifiedSourceAnalyzers } from "../../src/plugins/approved-source-analyzers.generated.js";
import { APPROVED_SOURCE_ANALYZERS } from "../../src/plugins/approved-source-analyzers.js";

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
      "dist/declarations.js",
      "dist/extractor.js",
      "dist/index.js",
      "dist/language-packs.js",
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
