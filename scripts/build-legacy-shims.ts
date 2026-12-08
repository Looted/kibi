#!/usr/bin/env bun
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
 * Generates and packs thin transitional forwarding shims for every previously
 * published unscoped `kibi-*` package so existing installs transparently
 * receive `@getkibi/*` updates and deprecation notices during the migration
 * window.
 *
 * Usage:
 *   bun run scripts/build-legacy-shims.ts --out-dir <dir> [--no-pack]
 */

import { execFileSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import { PACKAGE_CATALOG } from "./package-catalog";

export interface LegacyShimEntry {
  readonly dir: string;
  readonly legacyNpmName: string;
  readonly scopedNpmName: string;
  readonly version: string;
  /**
   * The packed shim, or null when no shim is published: a data-only package
   * (grammar packs, SWI-Prolog platform builds, the Prolog core) is only
   * deprecated, because a forwarding package without its files would break
   * an older Kibi that still reads them by the unscoped name.
   */
  readonly tarball: string | null;
  readonly publish: boolean;
  readonly deprecationMessage: string;
}

interface SourcePackageManifest {
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly type?: string;
  readonly main?: string;
  readonly exports?: unknown;
  readonly bin?: string | Record<string, string>;
  readonly os?: readonly string[];
  readonly cpu?: readonly string[];
  readonly libc?: readonly string[];
  readonly engines?: Record<string, string>;
  readonly license?: string;
  readonly author?: unknown;
  readonly homepage?: string;
  readonly repository?: unknown;
  readonly bugs?: unknown;
}

/** Where the migration steps are documented. */
export const MIGRATION_GUIDE_URL =
  "https://getkibi.dev/guide/install.html#moving-to-getkibi-packages";

export function deprecationMessageFor(
  legacyNpmName: string,
  scopedNpmName: string,
): string {
  return `Package '${legacyNpmName}' has moved to '${scopedNpmName}'. Replace '${legacyNpmName}' with '${scopedNpmName}': ${MIGRATION_GUIDE_URL}`;
}

const JS_FILE = /\.(?:c|m)?js$/;

/** The JavaScript file an export target points at, or null. */
function jsTarget(target: unknown): string | null {
  if (typeof target === "string") return JS_FILE.test(target) ? target : null;
  if (target && typeof target === "object") {
    const conditions = target as Record<string, unknown>;
    for (const key of ["import", "default", "node", "require"]) {
      const resolved = jsTarget(conditions[key]);
      if (resolved) return resolved;
    }
  }
  return null;
}

/**
 * The package's importable JavaScript subpaths: "." for its main entry, then
 * every `exports` subpath that resolves to a JavaScript file. Data subpaths
 * (`./package.json`, `./catalog.json`) and bin files are left out.
 */
export function javascriptSubpaths(
  source: SourcePackageManifest,
): readonly string[] {
  const subpaths: string[] = [];
  const exportsField = source.exports;
  if (typeof exportsField === "string" || exportsField === undefined) {
    const main = typeof exportsField === "string" ? exportsField : source.main;
    if (main && JS_FILE.test(main)) subpaths.push(".");
    return subpaths;
  }
  if (exportsField && typeof exportsField === "object") {
    const entries = Object.entries(exportsField as Record<string, unknown>);
    const isConditionMap = entries.every(([key]) => !key.startsWith("."));
    if (isConditionMap) {
      if (jsTarget(exportsField)) subpaths.push(".");
      return subpaths;
    }
    for (const [key, target] of entries) {
      if (key.includes("*")) continue;
      if (jsTarget(target)) subpaths.push(key);
    }
  }
  return subpaths;
}

/** Normalizes a package-relative path: "./bin/kibi" and "bin/kibi" match. */
function packagePath(file: string): string {
  return file.replace(/^\.\//, "");
}

/**
 * The `exports` subpaths that point straight at one of the package's bin
 * files, each with that bin's name (a single string bin is named after the
 * legacy package, as its shim bin is).
 */
export function exportedBins(
  source: SourcePackageManifest,
  legacyNpmName: string,
): ReadonlyArray<readonly [string, string]> {
  const exportsField = source.exports;
  if (!exportsField || typeof exportsField !== "object") return [];
  const binFiles = new Map<string, string>();
  if (typeof source.bin === "string") {
    binFiles.set(packagePath(source.bin), legacyNpmName);
  } else if (source.bin && typeof source.bin === "object") {
    for (const [name, file] of Object.entries(source.bin))
      binFiles.set(packagePath(file), name);
  }
  const found: Array<readonly [string, string]> = [];
  for (const [subpath, target] of Object.entries(
    exportsField as Record<string, unknown>,
  )) {
    if (!subpath.startsWith(".") || typeof target !== "string") continue;
    const binName = binFiles.get(packagePath(target));
    if (binName !== undefined) found.push([subpath, binName]);
  }
  return found;
}

/** File name of the shim module that forwards one subpath. */
function forwarderFile(subpath: string): string {
  if (subpath === ".") return "index.js";
  return `subpaths/${subpath.slice(2).replaceAll("/", "__")}.js`;
}

/**
 * ES module source that forwards a specifier: every named export and the
 * default export (`export *` alone never re-exports `default`).
 */
export function forwarderModuleSource(specifier: string): string {
  const quoted = JSON.stringify(specifier);
  return `export * from ${quoted};\nimport * as forwarded from ${quoted};\nexport default forwarded.default;\n`;
}

function buildBinForwarderSource(
  legacyNpmName: string,
  scopedNpmName: string,
  binName: string,
): string {
  return `#!/usr/bin/env node
import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

if (!process.env.KIBI_SILENCE_MIGRATION_NOTICE) {
  process.stderr.write(
    "[kibi] Package '${legacyNpmName}' has moved to '${scopedNpmName}'. Replace '${legacyNpmName}' with '${scopedNpmName}': ${MIGRATION_GUIDE_URL}\\n",
  );
}

// ${scopedNpmName} does not export ./package.json, so find its manifest by
// walking up from its public entry.
const require = createRequire(import.meta.url);
let dir = path.dirname(require.resolve(${JSON.stringify(scopedNpmName)}));
let pkgJsonPath = null;
for (;;) {
  const candidate = path.join(dir, "package.json");
  if (existsSync(candidate)) {
    try {
      if (JSON.parse(readFileSync(candidate, "utf8")).name === ${JSON.stringify(scopedNpmName)}) {
        pkgJsonPath = candidate;
        break;
      }
    } catch {
      // An unreadable manifest is not the package's; keep walking.
    }
  }
  const parent = path.dirname(dir);
  if (parent === dir) break;
  dir = parent;
}
const pkg = pkgJsonPath ? JSON.parse(readFileSync(pkgJsonPath, "utf8")) : null;
const binRel = typeof pkg?.bin === "string" ? pkg.bin : pkg?.bin?.[${JSON.stringify(binName)}];
if (!pkgJsonPath || !binRel) {
  process.stderr.write("[kibi] Unable to locate bin '${binName}' in ${scopedNpmName}.\\n");
  process.exit(1);
}
const binAbs = path.resolve(path.dirname(pkgJsonPath), binRel);
await import(pathToFileURL(binAbs).href);
`;
}

export function buildLegacyShimPackageJson(
  source: SourcePackageManifest,
  legacyNpmName: string,
): {
  readonly manifest: Record<string, unknown>;
  readonly bins: readonly string[];
  readonly hasJsEntry: boolean;
  readonly subpaths: readonly string[];
} {
  const bins: string[] = [];
  if (typeof source.bin === "string") {
    bins.push(legacyNpmName);
  } else if (source.bin && typeof source.bin === "object") {
    bins.push(...Object.keys(source.bin));
  }

  const subpaths = javascriptSubpaths(source);
  const hasJsEntry = subpaths.length > 0;
  const files: string[] = ["README.md"];
  if (subpaths.includes(".")) files.push("index.js");
  if (subpaths.some((subpath) => subpath !== ".")) files.push("subpaths");

  const binMap: Record<string, string> = {};
  for (const binName of bins) {
    const fileName = `bin-${binName}.mjs`;
    binMap[binName] = `./${fileName}`;
    files.push(fileName);
  }

  const exportsMap: Record<string, string> = {};
  for (const subpath of subpaths) {
    exportsMap[subpath] = `./${forwarderFile(subpath)}`;
  }
  // A bin the source package also exports (kibi-cli's "./bin/kibi") stays
  // resolvable under the legacy name: earlier releases wrote
  // require.resolve('kibi-cli/bin/kibi') into projects' prepare scripts.
  for (const [subpath, binName] of exportedBins(source, legacyNpmName)) {
    exportsMap[subpath] = `./bin-${binName}.mjs`;
  }
  exportsMap["./package.json"] = "./package.json";

  const manifest: Record<string, unknown> = {
    name: legacyNpmName,
    version: source.version,
    description: `Transitional package forwarding ${legacyNpmName} to ${source.name}`,
    type: "module",
    ...(subpaths.includes(".") ? { main: "./index.js" } : {}),
    ...(hasJsEntry ? { exports: exportsMap } : {}),
    ...(bins.length > 0 ? { bin: binMap } : {}),
    files,
    dependencies: {
      [source.name]: source.version,
    },
    ...(source.os ? { os: source.os } : {}),
    ...(source.cpu ? { cpu: source.cpu } : {}),
    ...(source.libc ? { libc: source.libc } : {}),
    ...(source.engines ? { engines: source.engines } : {}),
    ...(source.license ? { license: source.license } : {}),
    ...(source.author ? { author: source.author } : {}),
    ...(source.homepage ? { homepage: source.homepage } : {}),
    ...(source.repository ? { repository: source.repository } : {}),
    ...(source.bugs ? { bugs: source.bugs } : {}),
    publishConfig: {
      access: "public",
    },
  };

  return { manifest, bins, hasJsEntry, subpaths };
}

export function buildAllLegacyShims(options: {
  readonly repoRoot: string;
  readonly outDir: string;
  readonly pack?: boolean;
}): readonly LegacyShimEntry[] {
  const { repoRoot, outDir, pack = true } = options;
  rmSync(outDir, { recursive: true, force: true });
  mkdirSync(outDir, { recursive: true });

  const results: LegacyShimEntry[] = [];
  for (const entry of PACKAGE_CATALOG) {
    if (
      !entry.publishable ||
      !("legacyNpmName" in entry) ||
      !entry.legacyNpmName
    ) {
      continue;
    }
    const legacyNpmName = entry.legacyNpmName;
    const sourcePath = join(repoRoot, "packages", entry.dir, "package.json");
    const source = JSON.parse(
      readFileSync(sourcePath, "utf8"),
    ) as SourcePackageManifest;

    const shimDir = join(outDir, legacyNpmName);
    mkdirSync(shimDir, { recursive: true });

    const { manifest, bins, subpaths } = buildLegacyShimPackageJson(
      source,
      legacyNpmName,
    );
    // A data-only package (no JavaScript entry, no bin) is deprecated, never
    // replaced: an older Kibi reads its files by the unscoped name.
    const publish = subpaths.length > 0 || bins.length > 0;
    if (!publish) {
      rmSync(shimDir, { recursive: true, force: true });
      results.push({
        dir: entry.dir,
        legacyNpmName,
        scopedNpmName: source.name,
        version: source.version,
        tarball: null,
        publish: false,
        deprecationMessage: deprecationMessageFor(legacyNpmName, source.name),
      });
      continue;
    }
    writeFileSync(
      join(shimDir, "package.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    writeFileSync(
      join(shimDir, "README.md"),
      `# ${legacyNpmName}\n\nThis package has moved to \`${source.name}\`.\n\nInstall \`${source.name}\` instead:\n\n\`\`\`bash\nnpm install --save-dev ${source.name}\n\`\`\`\n\nSee ${MIGRATION_GUIDE_URL} for the other steps.\n`,
      "utf8",
    );

    for (const subpath of subpaths) {
      const file = join(shimDir, forwarderFile(subpath));
      mkdirSync(dirname(file), { recursive: true });
      const specifier =
        subpath === "." ? source.name : `${source.name}/${subpath.slice(2)}`;
      writeFileSync(file, forwarderModuleSource(specifier), "utf8");
    }

    for (const binName of bins) {
      const binFile = join(shimDir, `bin-${binName}.mjs`);
      writeFileSync(
        binFile,
        buildBinForwarderSource(legacyNpmName, source.name, binName),
        "utf8",
      );
      chmodSync(binFile, 0o755);
    }

    let tarballName: string | null = null;
    if (pack) {
      const packed = execFileSync("npm", ["pack", "--silent"], {
        cwd: shimDir,
        encoding: "utf8",
      }).trim();
      const packedFile = packed.split(/\r?\n/).pop()?.trim() ?? "";
      if (!packedFile.endsWith(".tgz")) {
        throw new Error(
          `npm pack did not produce a tarball for ${legacyNpmName}: ${packed}`,
        );
      }
      const destTarball = join(outDir, packedFile);
      renameSync(join(shimDir, packedFile), destTarball);
      tarballName = packedFile;
    }

    results.push({
      dir: entry.dir,
      legacyNpmName,
      scopedNpmName: source.name,
      version: source.version,
      tarball: tarballName,
      publish: true,
      deprecationMessage: deprecationMessageFor(legacyNpmName, source.name),
    });
  }

  writeFileSync(
    join(outDir, "shims.json"),
    `${JSON.stringify(results, null, 2)}\n`,
    "utf8",
  );
  return results;
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out-dir");
  const outDirArg = outIdx >= 0 ? args[outIdx + 1] : undefined;
  if (!outDirArg) {
    console.error(
      "Usage: bun run scripts/build-legacy-shims.ts --out-dir <dir> [--no-pack]",
    );
    process.exit(2);
  }
  const pack = !args.includes("--no-pack");
  const repoRoot = resolve(import.meta.dir, "..");
  const shims = buildAllLegacyShims({
    repoRoot,
    outDir: resolve(outDirArg),
    pack,
  });
  console.log(
    `Built ${shims.length} legacy shim package(s) in ${resolve(outDirArg)}.`,
  );
}
