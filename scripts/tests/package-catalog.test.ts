import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writePackedInstallManifest } from "../../documentation/tests/e2e/packed/packed-install-manifest.ts";
import { packagesForPack } from "../../documentation/tests/e2e/packed/packed-packages.ts";
import {
  CI_PACK_DIRS,
  DEFAULT_INSTALL_DIRS,
  PACKAGE_CATALOG,
  PACKED_E2E_DIRS,
  PACK_ALL_DIRS,
  PUBLISHABLE_DIRS,
  dirsForSlice,
} from "../package-catalog.ts";

const ROOT = join(import.meta.dir, "..", "..");

describe("canonical package catalog", () => {
  test("publishable dirs include the resolver and platform packages, in dependency order, and exclude zcode", () => {
    expect([...PUBLISHABLE_DIRS]).toEqual([
      "core",
      "plugin-sdk",
      "agent-core",
      "plugin-builtin",
      "plugin-jev",
      "plugin-ui",
      "plugin-search-hints",
      "plugin-search-rerank",
      "plugin-local-semantic",
      "plugin-onboarding",
      "plugin-sql",
      "swipl-linux-x64-gnu",
      "swipl-linux-arm64-gnu",
      "swipl-darwin-arm64",
      "swipl-darwin-x64",
      "swipl-win32-x64",
      "swipl",
      "lang-go",
      "lang-rust",
      "lang-java",
      "lang-csharp",
      "lang-php",
      "lang-c",
      "lang-cpp",
      "lang-bash",
      "lang-ruby",
      "lang-gdscript",
      "lang-kotlin",
      "lang-swift",
      "lang-dart",
      "lang-lua",
      "lang-scala",
      "lang-elixir",
      "lang-powershell",
      "lang-zig",
      "lang-objc",
      "lang-objcpp",
      "lang-hcl",
      "lang-python",
      "lang-prolog",
      "plugin-treesitter",
      "runtime",
      "cli",
      "mcp",
      "opencode",
      "codex",
      "cursor",
      "openclaw",
      "pi",
      "dsh",
    ]);
    expect(PUBLISHABLE_DIRS).not.toContain("zcode");
    expect(PACK_ALL_DIRS).toContain("zcode");
  });

  test("platform packages are published but never packed without their verified payload", () => {
    const platform = PACKAGE_CATALOG.filter((entry) =>
      entry.dir.startsWith("swipl-"),
    );
    expect(platform.map((entry) => entry.npmName)).toEqual([
      "@getkibi/swipl-linux-x64-gnu",
      "@getkibi/swipl-linux-arm64-gnu",
      "@getkibi/swipl-darwin-arm64",
      "@getkibi/swipl-darwin-x64",
      "@getkibi/swipl-win32-x64",
    ]);
    for (const { dir } of platform) {
      // Release packing (publishable) and cleanup include them; every slice
      // that packs straight from a checkout, where the payload is absent,
      // does not.
      expect(dirsForSlice("publishable")).toContain(dir);
      expect(dirsForSlice("tarball-clean")).toContain(dir);
      for (const slice of [
        "pack-all",
        "packed-e2e",
        "ci-pack",
        "default-install",
      ] as const) {
        expect(dirsForSlice(slice)).not.toContain(dir);
      }
    }
    expect(CI_PACK_DIRS).toEqual(
      PUBLISHABLE_DIRS.filter((dir) => !dir.startsWith("swipl-")),
    );
  });

  test("default install excludes optional plugins", () => {
    expect(DEFAULT_INSTALL_DIRS).toContain("plugin-builtin");
    expect(DEFAULT_INSTALL_DIRS).toContain("plugin-sdk");
    expect(DEFAULT_INSTALL_DIRS).not.toContain("plugin-jev");
    const jev = PACKAGE_CATALOG.find((entry) => entry.dir === "plugin-jev");
    expect(jev?.optional).toBe(true);
    expect(jev?.includedInDefaultInstall).toBe(false);
    expect(DEFAULT_INSTALL_DIRS).not.toContain("plugin-treesitter");
    const treeSitter = PACKAGE_CATALOG.find(
      (entry) => entry.dir === "plugin-treesitter",
    );
    expect(treeSitter?.optional).toBe(true);
    expect(treeSitter?.includedInDefaultInstall).toBe(false);
    expect(DEFAULT_INSTALL_DIRS).not.toContain("plugin-local-semantic");
    expect(DEFAULT_INSTALL_DIRS).not.toContain("plugin-onboarding");
  });

  test("packed e2e pack list matches the canonical CI pack slice", () => {
    expect([...packagesForPack].sort() as string[]).toEqual(
      [...PACKED_E2E_DIRS].sort() as string[],
    );
    expect(dirsForSlice("packed-e2e")).toEqual([...PACKED_E2E_DIRS]);
  });

  test("hard-coded workflow pack loops are replaced by the catalog pack script", () => {
    const ci = readFileSync(join(ROOT, ".github/workflows/ci.yml"), "utf8");
    const publish = readFileSync(
      join(ROOT, ".github/workflows/publish.yml"),
      "utf8",
    );
    const dockerfile = readFileSync(
      join(ROOT, "docker/test-runner.Dockerfile"),
      "utf8",
    );
    const entrypoint = readFileSync(
      join(ROOT, "scripts/docker/entrypoint.sh"),
      "utf8",
    );
    expect(ci).toContain("scripts/pack-packages.ts --slice ci-pack");
    expect(publish).toContain("scripts/pack-packages.ts --slice publishable");
    expect(dockerfile).toContain("scripts/pack-packages.ts --slice packed-e2e");
    expect(entrypoint).toContain("scripts/pack-packages.ts --slice packed-e2e");
    expect(ci).not.toContain("cd ../cursor && npm pack");
    expect(ci).not.toContain("const dirs = ['core', 'runtime', 'cli'");
  });

  test("CLI and MCP default dependency trees exclude optional plugins", () => {
    const cli = JSON.parse(
      readFileSync(join(ROOT, "packages/cli/package.json"), "utf8"),
    ) as { dependencies?: Record<string, string> };
    const mcp = JSON.parse(
      readFileSync(join(ROOT, "packages/mcp/package.json"), "utf8"),
    ) as { dependencies?: Record<string, string> };
    const runtime = JSON.parse(
      readFileSync(join(ROOT, "packages/runtime/package.json"), "utf8"),
    ) as { dependencies?: Record<string, string> };
    expect(cli.dependencies?.["@getkibi/plugin-jev"]).toBeUndefined();
    expect(mcp.dependencies?.["@getkibi/plugin-jev"]).toBeUndefined();
    expect(cli.dependencies?.["@getkibi/plugin-treesitter"]).toBeUndefined();
    expect(mcp.dependencies?.["@getkibi/plugin-treesitter"]).toBeUndefined();
    expect(
      cli.dependencies?.["@getkibi/plugin-local-semantic"],
    ).toBeUndefined();
    expect(
      mcp.dependencies?.["@getkibi/plugin-local-semantic"],
    ).toBeUndefined();
    expect(cli.dependencies?.["@getkibi/plugin-onboarding"]).toBeUndefined();
    expect(mcp.dependencies?.["@getkibi/plugin-onboarding"]).toBeUndefined();
    expect(cli.dependencies?.["@getkibi/plugin-builtin"]).toBeDefined();
    expect(cli.dependencies?.["@getkibi/plugin-sdk"]).toBeDefined();
    expect(runtime.dependencies?.["@getkibi/plugin-sdk"]).toBeDefined();
  });

  test("every kibi-plugin-* package declares @getkibi/plugin-sdk as a peerDependency rather than a runtime dependency", () => {
    for (const dir of [
      "plugin-builtin",
      "plugin-jev",
      "plugin-ui",
      "plugin-search-hints",
      "plugin-search-rerank",
      "plugin-local-semantic",
      "plugin-onboarding",
      "plugin-sql",
      "plugin-treesitter",
    ]) {
      const manifest = JSON.parse(
        readFileSync(join(ROOT, "packages", dir, "package.json"), "utf8"),
      ) as {
        dependencies?: Record<string, string>;
        peerDependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
      };
      expect(
        manifest.dependencies?.["@getkibi/plugin-sdk"],
        dir,
      ).toBeUndefined();
      expect(
        manifest.peerDependencies?.["@getkibi/plugin-sdk"],
        dir,
      ).toBeDefined();
      expect(
        manifest.devDependencies?.["@getkibi/plugin-sdk"],
        dir,
      ).toBeDefined();
    }
  });

  test("packed default-install manifest matches the catalog and excludes optional plugins", () => {
    const prefix = mkdtempSync(join(tmpdir(), "kibi-package-catalog-"));
    const tarballs = Object.fromEntries(
      PACK_ALL_DIRS.map((dir) => [dir, join(prefix, `${dir}.tgz`)]),
    ) as unknown as Parameters<typeof writePackedInstallManifest>[1];

    try {
      writePackedInstallManifest(prefix, tarballs);
      const manifest = JSON.parse(
        readFileSync(join(prefix, "package.json"), "utf8"),
      ) as { dependencies: Record<string, string> };
      const expectedPackages = DEFAULT_INSTALL_DIRS.map((dir) => {
        const entry = PACKAGE_CATALOG.find((item) => item.dir === dir);
        expect(entry).toBeDefined();
        return entry?.npmName ?? "";
      }).sort();

      expect(Object.keys(manifest.dependencies).sort()).toEqual(
        expectedPackages,
      );
      expect(manifest.dependencies["@getkibi/plugin-jev"]).toBeUndefined();
      expect(
        manifest.dependencies["@getkibi/plugin-treesitter"],
      ).toBeUndefined();
      expect(manifest.dependencies["kibi-zcode"]).toBeUndefined();
    } finally {
      rmSync(prefix, { recursive: true, force: true });
    }
  });
});

describe("tree-sitter language packs", () => {
  const plugin = JSON.parse(
    readFileSync(
      join(ROOT, "packages", "plugin-treesitter", "package.json"),
      "utf8",
    ),
  );
  const catalog = JSON.parse(
    readFileSync(
      join(ROOT, "packages", "plugin-treesitter", "catalog.json"),
      "utf8",
    ),
  ) as {
    languages: {
      id: string;
      pack?: string;
      packVersion?: string;
      asset: string;
    }[];
  };
  const packLanguages = catalog.languages.filter(
    (language) => language.pack !== undefined,
  );

  test("each pack the catalog pins is a publishable package at that version, carrying the grammar", () => {
    expect(packLanguages.length).toBeGreaterThan(0);
    for (const language of packLanguages) {
      const dir = (language.pack as string).replace(/^@getkibi\//, "");
      const publishableDirs: readonly string[] = PUBLISHABLE_DIRS;
      expect(publishableDirs).toContain(dir);
      expect(publishableDirs.indexOf(dir)).toBeLessThan(
        PUBLISHABLE_DIRS.indexOf("plugin-treesitter"),
      );
      const pack = JSON.parse(
        readFileSync(join(ROOT, "packages", dir, "package.json"), "utf8"),
      );
      expect(pack.name).toBe(language.pack);
      expect(pack.version).toBe(language.packVersion);
      expect(pack.files).toContain(language.asset);
      expect(pack.dependencies).toBeUndefined();
      expect(pack.scripts).toBeUndefined();
    }
  });

  test("the plugin declares each pack as an optional peer in the pinned major and develops against the pinned version", () => {
    for (const language of packLanguages) {
      const pack = language.pack as string;
      const major = (language.packVersion as string).split(".")[0];
      expect(plugin.peerDependencies[pack]).toBe(`^${major}.0.0`);
      expect(plugin.peerDependenciesMeta[pack]).toEqual({ optional: true });
      expect(plugin.devDependencies[pack]).toBe(language.packVersion);
    }
  });
});
