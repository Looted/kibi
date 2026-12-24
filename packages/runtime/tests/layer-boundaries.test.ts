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

  const found = (source: string, from = file) =>
    findForbiddenLayerImports(from, source, ["bad"]).map(
      (violation) => violation.specifier,
    );

  test("reads a slash that follows no value as the start of a regex", () => {
    // Each regex holds a quote: reading it as division would open a string and
    // swallow the import after it.
    for (const before of [
      "",
      "x = ",
      "f(",
      "return ",
      "case ",
      "typeof ",
      "yield ",
    ]) {
      expect(found(`${before}/a"b/; import "bad";`)).toEqual(["bad"]);
    }
    expect(found(`x = /[a/"]/g; import "bad";`)).toEqual(["bad"]);
  });

  test("reads a slash that follows a value as division", () => {
    // Read as a regex, the first slash would run to the second one and hide
    // the require between them.
    for (const value of ["n", "42", '"a"', "(a)", "a[0]", "{}", "<"]) {
      expect(found(`x = 1; y = ${value} / 2; require("bad"); m / 2`)).toEqual([
        "bad",
      ]);
    }
  });

  test("reads a regex that follows a division", () => {
    // Read as a second division, the quote in the regex would open a string.
    expect(found(`x = n / /"/.source.length; require("bad");`)).toEqual([
      "bad",
    ]);
  });

  test("reads an import whose specifier follows a comment", () => {
    expect(found('import a from /* a */ "bad";')).toEqual(["bad"]);
    expect(found('require(// a\n"bad");')).toEqual(["bad"]);
  });

  test("reads nothing inside regex and template literals as code", () => {
    expect(found(`x = /a/ + 'require("bad")';`)).toEqual([]);
    expect(found('x = `\\` require("bad")`;')).toEqual([]);
    expect(found('x = `\\ require("bad")`;')).toEqual([]);
    expect(found('x = `\\d require("bad")`;')).toEqual([]);
  });

  test("takes only a string in an import position as a specifier", () => {
    expect(found('"use strict";\n')).toEqual([]);
    expect(found('("bad")')).toEqual([]);
    expect(found('require + "bad"')).toEqual([]);
    expect(found('import bad from "./ok";')).toEqual([]);
    expect(found('import "bad";\n')).toEqual(["bad"]);
  });

  test("resolves a relative specifier of a file given with backslashes", () => {
    expect(
      findForbiddenLayerImports(
        "packages\\runtime\\src\\module.ts",
        'import "../../cli/src/commands/a";',
        FORBIDDEN_RUNTIME_IMPORT_PREFIXES,
      ),
    ).toHaveLength(1);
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

  test("packages/mcp/src reaches no CLI file by a relative path", () => {
    const source = collectTsFiles(path.join(REPO_ROOT, "packages/mcp/src"));
    expect(
      source.flatMap((file) =>
        findForbiddenLayerImports(
          path.relative(REPO_ROOT, file),
          readFileSync(file, "utf8"),
          ["packages/cli"],
        ),
      ),
    ).toEqual([]);
    expect(
      findForbiddenLayerImports(
        "packages/mcp/src/server.ts",
        'import "../../cli/src/engine.js";',
        ["packages/cli"],
      ),
    ).toHaveLength(1);
  });

  test("@getkibi/runtime does not install the CLI it bundles", () => {
    const pkgJson = JSON.parse(
      readFileSync(
        path.join(REPO_ROOT, "packages/runtime/package.json"),
        "utf8",
      ),
    ) as Record<string, Record<string, string> | undefined>;
    for (const field of [
      "dependencies",
      "optionalDependencies",
      "peerDependencies",
    ]) {
      expect(Object.keys(pkgJson[field] ?? {})).not.toContain("@getkibi/cli");
    }
  });
});
