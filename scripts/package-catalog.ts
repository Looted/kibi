/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * Canonical npm package catalog for scripts, CI, publish, and packed tests.
 * Adding a package should start here; workflow/test lists are derived or
 * contract-checked against this module.
 */

export type PackageCatalogSlice =
  | "publishable"
  | "pack-all"
  | "packed-e2e"
  | "ci-pack"
  | "default-install"
  | "tarball-clean";

export type PackageCatalogEntry = Readonly<{
  readonly dir: string;
  readonly npmName: string;
  readonly legacyNpmName?: string;
  readonly publishable: boolean;
  readonly packInCi: boolean;
  readonly includedInDefaultInstall: boolean;
  readonly optional: boolean;
  readonly packAll: boolean;
}>;

export const PACKAGE_CATALOG = [
  {
    dir: "core",
    npmName: "@getkibi/core",
    legacyNpmName: "kibi-core",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "plugin-sdk",
    npmName: "@getkibi/plugin-sdk",
    legacyNpmName: "kibi-plugin-sdk",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "agent-core",
    npmName: "@getkibi/agent-core",
    legacyNpmName: "kibi-agent-core",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "plugin-builtin",
    npmName: "@getkibi/plugin-builtin",
    legacyNpmName: "kibi-plugin-builtin",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "plugin-jev",
    npmName: "@getkibi/plugin-jev",
    legacyNpmName: "kibi-plugin-jev",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "plugin-ui",
    npmName: "@getkibi/plugin-ui",
    legacyNpmName: "kibi-plugin-ui",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "plugin-search-hints",
    npmName: "@getkibi/plugin-search-hints",
    legacyNpmName: "kibi-plugin-search-hints",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "plugin-search-rerank",
    npmName: "@getkibi/plugin-search-rerank",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "plugin-local-semantic",
    npmName: "@getkibi/plugin-local-semantic",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "plugin-onboarding",
    npmName: "@getkibi/plugin-onboarding",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "plugin-sql",
    npmName: "@getkibi/plugin-sql",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  // Platform packages carry the SWI-Prolog binaries, which are populated from
  // the verified swipl-build pipeline archives at release time
  // (scripts/populate-swipl-platform-packages.mjs) and never committed. They
  // are publishable but excluded from every slice that packs without that
  // step (ci-pack, packed-e2e, pack-all); their prepack guard refuses an
  // unpopulated package, so the publishable slice cannot ship an empty runtime.
  // They precede kibi-swipl, which precedes its dependents, so a publish run in
  // catalog order never releases a package before what it depends on.
  {
    dir: "swipl-linux-x64-gnu",
    npmName: "@getkibi/swipl-linux-x64-gnu",
    legacyNpmName: "kibi-swipl-linux-x64-gnu",
    publishable: true,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: true,
    packAll: false,
  },
  {
    dir: "swipl-linux-arm64-gnu",
    npmName: "@getkibi/swipl-linux-arm64-gnu",
    legacyNpmName: "kibi-swipl-linux-arm64-gnu",
    publishable: true,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: true,
    packAll: false,
  },
  {
    dir: "swipl-darwin-arm64",
    npmName: "@getkibi/swipl-darwin-arm64",
    legacyNpmName: "kibi-swipl-darwin-arm64",
    publishable: true,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: true,
    packAll: false,
  },
  {
    dir: "swipl-darwin-x64",
    npmName: "@getkibi/swipl-darwin-x64",
    legacyNpmName: "kibi-swipl-darwin-x64",
    publishable: true,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: true,
    packAll: false,
  },
  {
    dir: "swipl-win32-x64",
    npmName: "@getkibi/swipl-win32-x64",
    publishable: true,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: true,
    packAll: false,
  },
  {
    dir: "swipl",
    npmName: "@getkibi/swipl",
    legacyNpmName: "kibi-swipl",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  // Data-only grammar packs kibi-plugin-treesitter reads Go, Rust, Java, C#, PHP, C, C++, Bash, Ruby, GDScript, Kotlin, Swift, Dart, Scala and Terraform/HCL with;
  // published before it, since it pins them as optional peers.
  {
    dir: "lang-go",
    npmName: "@getkibi/lang-go",
    legacyNpmName: "kibi-lang-go",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-rust",
    npmName: "@getkibi/lang-rust",
    legacyNpmName: "kibi-lang-rust",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-java",
    npmName: "@getkibi/lang-java",
    legacyNpmName: "kibi-lang-java",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-csharp",
    npmName: "@getkibi/lang-csharp",
    legacyNpmName: "kibi-lang-csharp",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-php",
    npmName: "@getkibi/lang-php",
    legacyNpmName: "kibi-lang-php",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-c",
    npmName: "@getkibi/lang-c",
    legacyNpmName: "kibi-lang-c",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-cpp",
    npmName: "@getkibi/lang-cpp",
    legacyNpmName: "kibi-lang-cpp",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-bash",
    npmName: "@getkibi/lang-bash",
    legacyNpmName: "kibi-lang-bash",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-ruby",
    npmName: "@getkibi/lang-ruby",
    legacyNpmName: "kibi-lang-ruby",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-gdscript",
    npmName: "@getkibi/lang-gdscript",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-kotlin",
    npmName: "@getkibi/lang-kotlin",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-swift",
    npmName: "@getkibi/lang-swift",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-dart",
    npmName: "@getkibi/lang-dart",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-lua",
    npmName: "@getkibi/lang-lua",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-scala",
    npmName: "@getkibi/lang-scala",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-elixir",
    npmName: "@getkibi/lang-elixir",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-powershell",
    npmName: "@getkibi/lang-powershell",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-zig",
    npmName: "@getkibi/lang-zig",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-objc",
    npmName: "@getkibi/lang-objc",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-objcpp",
    npmName: "@getkibi/lang-objcpp",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-hcl",
    npmName: "@getkibi/lang-hcl",
    legacyNpmName: "kibi-lang-hcl",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-python",
    npmName: "@getkibi/lang-python",
    legacyNpmName: "kibi-lang-python",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "lang-prolog",
    npmName: "@getkibi/lang-prolog",
    legacyNpmName: "kibi-lang-prolog",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "plugin-treesitter",
    npmName: "@getkibi/plugin-treesitter",
    legacyNpmName: "kibi-plugin-treesitter",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "runtime",
    npmName: "@getkibi/runtime",
    legacyNpmName: "kibi-runtime",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "cli",
    npmName: "@getkibi/cli",
    legacyNpmName: "kibi-cli",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "mcp",
    npmName: "@getkibi/mcp",
    legacyNpmName: "kibi-mcp",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "opencode",
    npmName: "@getkibi/opencode",
    legacyNpmName: "kibi-opencode",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "codex",
    npmName: "@getkibi/codex",
    legacyNpmName: "kibi-codex",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "cursor",
    npmName: "@getkibi/cursor",
    legacyNpmName: "kibi-cursor",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "openclaw",
    npmName: "@getkibi/openclaw",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: true,
    packAll: true,
  },
  {
    dir: "pi",
    npmName: "@getkibi/pi",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: true,
    optional: false,
    packAll: true,
  },
  {
    dir: "dsh",
    npmName: "@getkibi/dsh",
    publishable: true,
    packInCi: true,
    includedInDefaultInstall: false,
    optional: false,
    packAll: true,
  },
  {
    dir: "zcode",
    npmName: "kibi-zcode",
    publishable: false,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: false,
    packAll: true,
  },
  {
    dir: "claude",
    npmName: "kibi-claude",
    publishable: false,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: false,
    packAll: true,
  },
  {
    dir: "vibe",
    npmName: "kibi-vibe",
    publishable: false,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: false,
    packAll: true,
  },
  {
    dir: "antigravity",
    npmName: "kibi-antigravity",
    publishable: false,
    packInCi: false,
    includedInDefaultInstall: false,
    optional: false,
    packAll: true,
  },
] as const satisfies readonly PackageCatalogEntry[];

export type CatalogPackageDir = (typeof PACKAGE_CATALOG)[number]["dir"];

function dirsWhere(
  predicate: (entry: (typeof PACKAGE_CATALOG)[number]) => boolean,
): readonly CatalogPackageDir[] {
  return PACKAGE_CATALOG.filter(predicate).map((entry) => entry.dir);
}

/** Canonical publishable package directories (npm). */
export const PUBLISHABLE_DIRS = dirsWhere((entry) => entry.publishable);

export const CI_PACK_DIRS = dirsWhere((entry) => entry.packInCi);

export const PACK_ALL_DIRS = dirsWhere((entry) => entry.packAll);

export const PACKED_E2E_DIRS = CI_PACK_DIRS;

export const DEFAULT_INSTALL_DIRS = dirsWhere(
  (entry) => entry.includedInDefaultInstall,
);

export const TARBALL_CLEAN_DIRS = dirsWhere(
  (entry) => entry.packAll || entry.publishable,
);

export function catalogEntriesForSlice(
  slice: PackageCatalogSlice,
): readonly (typeof PACKAGE_CATALOG)[number][] {
  switch (slice) {
    case "publishable":
      return PACKAGE_CATALOG.filter((entry) => entry.publishable);
    case "pack-all":
      return PACKAGE_CATALOG.filter((entry) => entry.packAll);
    case "packed-e2e":
    case "ci-pack":
      return PACKAGE_CATALOG.filter((entry) => entry.packInCi);
    case "default-install":
      return PACKAGE_CATALOG.filter((entry) => entry.includedInDefaultInstall);
    case "tarball-clean":
      return PACKAGE_CATALOG.filter(
        (entry) => entry.packAll || entry.publishable,
      );
    default: {
      const exhaustive: never = slice;
      throw new Error(`Unknown package catalog slice: ${String(exhaustive)}`);
    }
  }
}

export function dirsForSlice(slice: PackageCatalogSlice): readonly string[] {
  return catalogEntriesForSlice(slice).map((entry) => entry.dir);
}

export function lookupCatalogEntry(
  dirOrNpmName: string,
): (typeof PACKAGE_CATALOG)[number] | undefined {
  return PACKAGE_CATALOG.find(
    (entry) =>
      entry.dir === dirOrNpmName ||
      entry.npmName === dirOrNpmName ||
      ("legacyNpmName" in entry && entry.legacyNpmName === dirOrNpmName),
  );
}

function printCatalogCli(argv: readonly string[]): void {
  const printDirs = argv.indexOf("--print-dirs");
  if (printDirs >= 0) {
    const slice = (argv[printDirs + 1] ?? "publishable") as PackageCatalogSlice;
    process.stdout.write(`${dirsForSlice(slice).join(" ")}\n`);
    return;
  }
  if (argv.includes("--print-publishable-tsv")) {
    for (const entry of catalogEntriesForSlice("publishable")) {
      process.stdout.write(`${entry.dir}\t${entry.npmName}\n`);
    }
    return;
  }
  const lookupIndex = argv.indexOf("--lookup");
  if (lookupIndex >= 0) {
    const query = argv[lookupIndex + 1];
    if (!query) {
      process.stderr.write("package-catalog --lookup requires a name\n");
      process.exitCode = 1;
      return;
    }
    const entry = lookupCatalogEntry(query);
    if (!entry) {
      process.stderr.write(`Unknown package: ${query}\n`);
      process.exitCode = 1;
      return;
    }
    process.stdout.write(`${entry.dir}\t${entry.npmName}\n`);
  }
}

export function runPackageCatalogCliIfMain(
  isMain = import.meta.main,
  argv: readonly string[] = process.argv.slice(2),
): void {
  if (!isMain) return;
  printCatalogCli(argv);
}

runPackageCatalogCliIfMain();
