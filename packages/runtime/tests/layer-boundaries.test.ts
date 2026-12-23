import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  FORBIDDEN_MCP_DEPENDENCIES,
  FORBIDDEN_RUNTIME_IMPORT_PREFIXES,
  findForbiddenLayerImports,
} from "../src/layers.js";

const REPO_ROOT = path.resolve(import.meta.dir, "../../..");

function collectTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(full));
    } else if (entry.isFile() && /\.(?:ts|tsx|mts|cts)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe("@getkibi/runtime and @getkibi/mcp package boundary enforcement", () => {
  const file = "packages/runtime/src/nested/deeper/module.ts";
  const specifiers = (source: string) =>
    findForbiddenLayerImports(
      file,
      source,
      FORBIDDEN_RUNTIME_IMPORT_PREFIXES,
    ).map((violation) => violation.specifier);

  test("reports a forbidden layer import in every import form", () => {
    const source = [
      'import { a } from "@getkibi/cli/commands/a";',
      "export * from '@getkibi/cli/commands';",
      'import "@getkibi/cli/commands/side-effect";',
      'const b = require("@getkibi/cli/commands/b");',
      'const c = await import("@getkibi/cli/commands/c");',
      "const d = await import(`@getkibi/cli/commands/d`);",
      "const e = await import(`@getkibi/cli/commands/${name}`);",
      'import f from "../../../../cli/src/commands/f.js";',
    ].join("\n");
    expect(specifiers(source)).toEqual([
      "@getkibi/cli/commands/a",
      "@getkibi/cli/commands",
      "@getkibi/cli/commands/side-effect",
      "@getkibi/cli/commands/b",
      "@getkibi/cli/commands/c",
      "@getkibi/cli/commands/d",
      "@getkibi/cli/commands/",
      "../../../../cli/src/commands/f.js",
    ]);
    expect(
      findForbiddenLayerImports(
        file,
        'require("@getkibi/cli/commands/b")',
        FORBIDDEN_RUNTIME_IMPORT_PREFIXES,
      ),
    ).toEqual([
      {
        file,
        specifier: "@getkibi/cli/commands/b",
        reason:
          "Forbidden import '@getkibi/cli/commands/b' violates layer boundary prefix '@getkibi/cli/commands'",
      },
    ]);
  });

  test("ignores comments, string contents and allowed modules", () => {
    const source = [
      '// import { a } from "@getkibi/cli/commands/a";',
      '/* require("@getkibi/cli/commands/b") */',
      "const text = 'require(\"@getkibi/cli/commands/c\")';",
      'import { d } from "@getkibi/cli/commands-extra";',
      'import { e } from "../../commands/e.js";',
      'const notAnImport = describe("@getkibi/cli/commands/f");',
    ].join("\n");
    expect(specifiers(source)).toEqual([]);
  });

  test("keeps reading imports after regex literals and divisions", () => {
    const source = [
      "const quotes = /[\"'`]/g;",
      "const half = total / 2; const ratio = (a) / b / 'c';",
      "function f() { return /\\/*/.test(x); }",
      'require("@getkibi/cli/commands/after");',
    ].join("\n");
    expect(specifiers(source)).toEqual(["@getkibi/cli/commands/after"]);
  });

  test("packages/runtime/src never imports CLI command modules", () => {
    const runtimeSrcDir = path.join(REPO_ROOT, "packages/runtime/src");
    const violations = collectTsFiles(runtimeSrcDir).flatMap((file) =>
      findForbiddenLayerImports(
        path.relative(REPO_ROOT, file),
        readFileSync(file, "utf8"),
        FORBIDDEN_RUNTIME_IMPORT_PREFIXES,
      ),
    );
    expect(violations).toEqual([]);
  });

  test("packages/mcp/package.json declares zero forbidden dependencies including @getkibi/cli and js-yaml", () => {
    const pkgJson = JSON.parse(
      readFileSync(path.join(REPO_ROOT, "packages/mcp/package.json"), "utf8"),
    ) as {
      dependencies?: Record<string, string>;
      devDependencies?: Record<string, string>;
    };
    const deps = Object.keys(pkgJson.dependencies ?? {});
    const devDeps = Object.keys(pkgJson.devDependencies ?? {});
    for (const forbidden of FORBIDDEN_MCP_DEPENDENCIES) {
      expect(deps).not.toContain(forbidden);
      expect(devDeps).not.toContain(forbidden);
    }
    expect(deps).toContain("yaml");
    expect(deps).toContain("@getkibi/runtime");
    expect(
      existsSync(path.join(REPO_ROOT, "packages/mcp/src/types/js-yaml.d.ts")),
    ).toBe(false);
  });

  test("packages/mcp/src and packages/mcp/tests have zero @getkibi/cli imports", () => {
    const mcpFiles = [
      ...collectTsFiles(path.join(REPO_ROOT, "packages/mcp/src")),
      ...collectTsFiles(path.join(REPO_ROOT, "packages/mcp/tests")),
    ];
    const violations = mcpFiles.flatMap((file) =>
      findForbiddenLayerImports(
        path.relative(REPO_ROOT, file),
        readFileSync(file, "utf8"),
        ["@getkibi/cli"],
      ),
    );
    expect(violations).toEqual([]);
  });
});
