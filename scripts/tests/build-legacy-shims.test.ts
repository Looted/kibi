import { describe, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  buildAllLegacyShims,
  buildLegacyShimPackageJson,
  deprecationMessageFor,
} from "../build-legacy-shims";

const REPO_ROOT = resolve(import.meta.dir, "../..");

describe("build-legacy-shims", () => {
  test("deprecationMessageFor names both legacy and scoped packages", () => {
    expect(deprecationMessageFor("kibi-cli", "@getkibi/cli")).toBe(
      "Package 'kibi-cli' has moved to '@getkibi/cli'. Replace 'kibi-cli' with '@getkibi/cli'.",
    );
  });

  test("buildLegacyShimPackageJson forwards bins, exact dependency, and provenance metadata", () => {
    const result = buildLegacyShimPackageJson(
      {
        name: "@getkibi/cli",
        version: "2.47.0",
        main: "./dist/index.js",
        bin: { kibi: "./bin/kibi" },
        repository: {
          type: "git",
          url: "https://github.com/Looted/kibi.git",
          directory: "packages/cli",
        },
        license: "AGPL-3.0-or-later",
      },
      "kibi-cli",
    );

    expect(result.bins).toEqual(["kibi"]);
    expect(result.hasJsEntry).toBe(true);
    expect(result.manifest.name).toBe("kibi-cli");
    expect(result.manifest.version).toBe("2.47.0");
    expect(result.manifest.dependencies).toEqual({ "@getkibi/cli": "2.47.0" });
    expect(result.manifest.bin).toEqual({ kibi: "./bin-kibi.mjs" });
    expect(result.manifest.publishConfig).toEqual({ access: "public" });
    expect(result.manifest.repository).toEqual({
      type: "git",
      url: "https://github.com/Looted/kibi.git",
      directory: "packages/cli",
    });
  });

  test("buildAllLegacyShims generates shims for all 31 previously published flat packages and skips swipl-win32-x64", () => {
    const outDir = mkdtempSync(join(tmpdir(), "kibi-legacy-shims-test-"));
    try {
      const shims = buildAllLegacyShims({
        repoRoot: REPO_ROOT,
        outDir,
        pack: false,
      });

      expect(shims.length).toBe(31);
      expect(shims.some((s) => s.dir === "swipl-win32-x64")).toBe(false);
      expect(shims.some((s) => s.legacyNpmName === "kibi-cli")).toBe(true);
      expect(shims.some((s) => s.legacyNpmName === "kibi-mcp")).toBe(true);
      expect(existsSync(join(outDir, "shims.json"))).toBe(true);

      const cliBin = readFileSync(
        join(outDir, "kibi-cli", "bin-kibi.mjs"),
        "utf8",
      );
      expect(cliBin).toContain("process.stderr.write");
      expect(cliBin).toContain("@getkibi/cli");

      const mcpBin = readFileSync(
        join(outDir, "kibi-mcp", "bin-kibi-mcp.mjs"),
        "utf8",
      );
      expect(mcpBin).toContain("process.stderr.write");
      expect(mcpBin).not.toContain("process.stdout");
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
