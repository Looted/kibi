import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import {
  FORBIDDEN_MCP_DEPENDENCIES,
  FORBIDDEN_RUNTIME_IMPORT_PREFIXES,
  RUNTIME_LAYER_ORDER,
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
  test("defines the canonical domain -> engine -> operations runtime layer order", () => {
    expect(RUNTIME_LAYER_ORDER).toEqual(["domain", "engine", "operations"]);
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
