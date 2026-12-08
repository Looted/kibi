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
  copyFileSync,
  mkdirSync,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { dirname, join, resolve } from "node:path";
import semver from "semver";
import { PACKAGE_CATALOG } from "./package-catalog";

export interface LegacyShimEntry {
  readonly dir: string;
  readonly legacyNpmName: string;
  readonly scopedNpmName: string;
  /** The shim's own version (inside the caret range of the last unscoped release). */
  readonly version: string;
  /** The @getkibi version the shim depends on exactly. */
  readonly scopedVersion: string;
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
  readonly types?: string;
  readonly exports?: unknown;
  readonly kibi?: unknown;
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

/** The commands that move a project, and a global install, off the shim. */
export function replacementCommands(
  legacyNpmName: string,
  scopedNpmName: string,
): { readonly project: string; readonly global: string } {
  return {
    project: `npm uninstall ${legacyNpmName} && npm install --save-dev ${scopedNpmName}`,
    global: `npm uninstall -g ${legacyNpmName} && npm install -g ${scopedNpmName}`,
  };
}

/** One published version of an unscoped package, as the npm packument lists it. */
export interface LegacyRelease {
  readonly version: string;
  readonly dependencies?: Readonly<Record<string, string>>;
}

/**
 * The version a shim is published at. `npm update` only moves an install
 * within the caret range of what it has, so the shim must sit inside the
 * range of the last unscoped release: a plugin whose @getkibi version took a
 * major step (kibi-plugin-treesitter 5.0.0 -> @getkibi 6.0.0) would
 * otherwise stay on the pre-rename build while the CLI moves on. A release
 * that already forwards to this exact @getkibi version is reused, so
 * building twice gives the same answer.
 */
export function shimVersionFor(
  scopedNpmName: string,
  scopedVersion: string,
  legacyReleases: readonly LegacyRelease[],
): string {
  const forwarding = legacyReleases.find(
    (release) => release.dependencies?.[scopedNpmName] === scopedVersion,
  );
  if (forwarding) return forwarding.version;
  const stable = legacyReleases
    .map((release) => release.version)
    .filter((version) => semver.valid(version) && !semver.prerelease(version))
    .sort(semver.rcompare);
  const latest = stable[0];
  if (latest === undefined) return scopedVersion;
  if (
    semver.gt(scopedVersion, latest) &&
    semver.satisfies(scopedVersion, `^${latest}`)
  ) {
    return scopedVersion;
  }
  const next =
    semver.major(latest) > 0
      ? semver.inc(latest, "minor")
      : semver.inc(latest, "patch");
  return next as string;
}

/** Reads every published version of a package from the npm registry. */
export async function fetchLegacyReleases(
  name: string,
  fetchImpl: typeof fetch = fetch,
): Promise<readonly LegacyRelease[]> {
  const response = await fetchImpl(
    `https://registry.npmjs.org/${encodeURIComponent(name).replace("%40", "@")}`,
    { headers: { accept: "application/json" } },
  );
  if (response.status === 404) return [];
  if (!response.ok) {
    throw new Error(
      `npm registry answered ${response.status} for ${name}; cannot pick the shim version`,
    );
  }
  const packument = (await response.json()) as {
    versions?: Record<string, { dependencies?: Record<string, string> }>;
  };
  return Object.entries(packument.versions ?? {}).map(([version, meta]) => ({
    version,
    ...(meta.dependencies ? { dependencies: meta.dependencies } : {}),
  }));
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

/** One importable JavaScript subpath and the files that carry it. */
export interface ForwardedEntry {
  readonly subpath: string;
  /** Package-relative path of the module (the source package's own path). */
  readonly file: string;
  /** Package-relative path of its declarations, or null. */
  readonly types: string | null;
}

function typesTarget(target: unknown): string | null {
  if (target && typeof target === "object") {
    const types = (target as Record<string, unknown>).types;
    if (typeof types === "string") return types;
  }
  return null;
}

/**
 * The package's importable JavaScript entries: "." for its main entry, then
 * every `exports` subpath that resolves to a JavaScript file. Data subpaths
 * (`./package.json`, `./catalog.json`) and bin files are left out.
 */
export function javascriptEntries(
  source: SourcePackageManifest,
): readonly ForwardedEntry[] {
  const entries: ForwardedEntry[] = [];
  const exportsField = source.exports;
  const rootTypes = typeof source.types === "string" ? source.types : null;
  if (typeof exportsField === "string" || exportsField === undefined) {
    const main = typeof exportsField === "string" ? exportsField : source.main;
    if (main && JS_FILE.test(main))
      entries.push({ subpath: ".", file: packagePath(main), types: rootTypes });
    return entries;
  }
  if (exportsField && typeof exportsField === "object") {
    const map = Object.entries(exportsField as Record<string, unknown>);
    const isConditionMap = map.every(([key]) => !key.startsWith("."));
    if (isConditionMap) {
      const file = jsTarget(exportsField);
      if (file)
        entries.push({
          subpath: ".",
          file: packagePath(file),
          types: typesTarget(exportsField) ?? rootTypes,
        });
      return entries;
    }
    for (const [key, target] of map) {
      if (key.includes("*")) continue;
      const file = jsTarget(target);
      if (!file) continue;
      entries.push({
        subpath: key,
        file: packagePath(file),
        types: typesTarget(target) ?? (key === "." ? rootTypes : null),
      });
    }
  }
  return entries;
}

/**
 * The package's importable JavaScript subpaths: "." for its main entry, then
 * every `exports` subpath that resolves to a JavaScript file.
 */
export function javascriptSubpaths(
  source: SourcePackageManifest,
): readonly string[] {
  return javascriptEntries(source).map((entry) => entry.subpath);
}

/** The `exports` subpaths that point at a JSON data file (not package.json). */
export function dataSubpaths(
  source: SourcePackageManifest,
): ReadonlyArray<readonly [string, string]> {
  const exportsField = source.exports;
  if (!exportsField || typeof exportsField !== "object") return [];
  const found: Array<readonly [string, string]> = [];
  for (const [subpath, target] of Object.entries(
    exportsField as Record<string, unknown>,
  )) {
    if (
      subpath.startsWith(".") &&
      subpath !== "./package.json" &&
      typeof target === "string" &&
      target.endsWith(".json")
    ) {
      found.push([subpath, packagePath(target)]);
    }
  }
  return found;
}

/** Normalizes a package-relative path: "./bin/kibi" and "bin/kibi" match. */
function packagePath(file: string): string {
  const normalized = file.replace(/^\.\//, "");
  if (normalized.split("/").includes("..") || normalized.startsWith("/")) {
    throw new Error(`Package path escapes the package: ${file}`);
  }
  return normalized;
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

/** Where the declarations for a forwarded module go. */
export function declarationFileFor(file: string): string {
  return file.replace(/\.(c|m)?js$/, (_match, kind: string | undefined) =>
    kind === undefined ? ".d.ts" : `.d.${kind}ts`,
  );
}

/**
 * ES module source that forwards a specifier: every named export and the
 * default export (`export *` alone never re-exports `default`).
 */
export function forwarderModuleSource(specifier: string): string {
  const quoted = JSON.stringify(specifier);
  return `export * from ${quoted};\nimport * as forwarded from ${quoted};\nexport default forwarded.default;\n`;
}

/**
 * Declarations that forward a specifier's types. The default export is typed
 * from the forwarded module itself (`never` when it has none), so the file
 * typechecks whatever the source declares and needs no built output to write.
 */
export function forwarderDeclarationSource(specifier: string): string {
  const quoted = JSON.stringify(specifier);
  return `export * from ${quoted};\ndeclare const forwardedDefault: typeof import(${quoted}) extends { default: infer D } ? D : never;\nexport default forwardedDefault;\n`;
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
    "[kibi] Package '${legacyNpmName}' has moved to '${scopedNpmName}'. Replace '${legacyNpmName}' with '${scopedNpmName}' (${replacementCommands(legacyNpmName, scopedNpmName).project}; installed globally: ${replacementCommands(legacyNpmName, scopedNpmName).global}): ${MIGRATION_GUIDE_URL}\\n",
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
  shimVersion: string = source.version,
): {
  readonly manifest: Record<string, unknown>;
  readonly bins: readonly string[];
  readonly hasJsEntry: boolean;
  readonly subpaths: readonly string[];
  readonly entries: readonly ForwardedEntry[];
  readonly data: ReadonlyArray<readonly [string, string]>;
} {
  const bins: string[] = [];
  if (typeof source.bin === "string") {
    bins.push(legacyNpmName);
  } else if (source.bin && typeof source.bin === "object") {
    bins.push(...Object.keys(source.bin));
  }

  // Each forwarder sits at the source package's own path, so a project that
  // imported a file path (`kibi-opencode/dist/index.js`) keeps working too.
  const entries = javascriptEntries(source);
  const subpaths = entries.map((entry) => entry.subpath);
  const data = dataSubpaths(source);
  const hasJsEntry = entries.length > 0;
  const files = new Set<string>(["README.md"]);
  for (const entry of entries) {
    files.add(entry.file);
    if (entry.types) files.add(declarationFileFor(entry.file));
  }
  for (const [, file] of data) files.add(file);

  const binMap: Record<string, string> = {};
  for (const binName of bins) {
    const fileName = `bin-${binName}.mjs`;
    binMap[binName] = `./${fileName}`;
    files.add(fileName);
  }

  const exportsMap: Record<string, unknown> = {};
  for (const entry of entries) {
    exportsMap[entry.subpath] = entry.types
      ? {
          types: `./${declarationFileFor(entry.file)}`,
          default: `./${entry.file}`,
        }
      : `./${entry.file}`;
  }
  for (const [subpath, file] of data) exportsMap[subpath] = `./${file}`;
  // A bin the source package also exports (kibi-cli's "./bin/kibi") stays
  // resolvable under the legacy name: earlier releases wrote
  // require.resolve('kibi-cli/bin/kibi') into projects' prepare scripts.
  for (const [subpath, binName] of exportedBins(source, legacyNpmName)) {
    exportsMap[subpath] = `./bin-${binName}.mjs`;
  }
  exportsMap["./package.json"] = "./package.json";

  const root = entries.find((entry) => entry.subpath === ".");
  const manifest: Record<string, unknown> = {
    name: legacyNpmName,
    version: shimVersion,
    description: `Transitional package forwarding ${legacyNpmName} to ${source.name}`,
    type: "module",
    ...(root ? { main: `./${root.file}` } : {}),
    ...(root?.types ? { types: `./${declarationFileFor(root.file)}` } : {}),
    ...(hasJsEntry || data.length > 0 ? { exports: exportsMap } : {}),
    ...(bins.length > 0 ? { bin: binMap } : {}),
    files: [...files],
    dependencies: {
      [source.name]: source.version,
    },
    // Earlier Kibi releases read these keys from the unscoped package (the KB
    // schema for the update notice, the UI plugin's check policy).
    ...(source.kibi !== undefined ? { kibi: source.kibi } : {}),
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

  return { manifest, bins, hasJsEntry, subpaths, entries, data };
}

/** README of a shim: where the package went and how to move off it. */
export function shimReadme(legacyNpmName: string, scopedNpmName: string): string {
  const commands = replacementCommands(legacyNpmName, scopedNpmName);
  return `# ${legacyNpmName}\n\nThis package has moved to \`${scopedNpmName}\`. This release only forwards to it.\n\nReplace it in your project (with pnpm, yarn or bun use their remove and add commands):\n\n\`\`\`bash\n${commands.project}\n\`\`\`\n\nInstalled globally:\n\n\`\`\`bash\n${commands.global}\n\`\`\`\n\nSee ${MIGRATION_GUIDE_URL} for the other steps.\n`;
}

export type LegacyReleaseLookup = (
  legacyNpmName: string,
) => readonly LegacyRelease[];

export function buildAllLegacyShims(options: {
  readonly repoRoot: string;
  readonly outDir: string;
  readonly pack?: boolean;
  /**
   * Published versions of each unscoped name; picks shim versions inside the
   * last unscoped release's caret range. Without it a shim takes the @getkibi
   * version (tests and dry runs only: the publish job always passes it).
   */
  readonly legacyReleases?: LegacyReleaseLookup;
}): readonly LegacyShimEntry[] {
  const { repoRoot, outDir, pack = true, legacyReleases } = options;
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
    const packageDir = join(repoRoot, "packages", entry.dir);
    const source = JSON.parse(
      readFileSync(join(packageDir, "package.json"), "utf8"),
    ) as SourcePackageManifest;
    const shimVersion = legacyReleases
      ? shimVersionFor(source.name, source.version, legacyReleases(legacyNpmName))
      : source.version;

    const shimDir = join(outDir, legacyNpmName);
    mkdirSync(shimDir, { recursive: true });

    const { manifest, bins, entries, data } = buildLegacyShimPackageJson(
      source,
      legacyNpmName,
      shimVersion,
    );
    // A data-only package (no JavaScript entry, no bin) is deprecated, never
    // replaced: an older Kibi reads its files by the unscoped name.
    const publish = entries.length > 0 || bins.length > 0;
    if (!publish) {
      rmSync(shimDir, { recursive: true, force: true });
      results.push({
        dir: entry.dir,
        legacyNpmName,
        scopedNpmName: source.name,
        version: shimVersion,
        scopedVersion: source.version,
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
      shimReadme(legacyNpmName, source.name),
      "utf8",
    );

    for (const forwarded of entries) {
      const file = join(shimDir, forwarded.file);
      mkdirSync(dirname(file), { recursive: true });
      const specifier =
        forwarded.subpath === "."
          ? source.name
          : `${source.name}/${forwarded.subpath.slice(2)}`;
      writeFileSync(file, forwarderModuleSource(specifier), "utf8");
      if (forwarded.types) {
        writeFileSync(
          join(shimDir, declarationFileFor(forwarded.file)),
          forwarderDeclarationSource(specifier),
          "utf8",
        );
      }
    }
    for (const [, file] of data) {
      mkdirSync(dirname(join(shimDir, file)), { recursive: true });
      copyFileSync(join(packageDir, file), join(shimDir, file));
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
      version: shimVersion,
      scopedVersion: source.version,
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

/** Reads the published versions of every unscoped name before building. */
export async function prefetchLegacyReleases(
  fetchImpl: typeof fetch = fetch,
): Promise<LegacyReleaseLookup> {
  const releases = new Map<string, readonly LegacyRelease[]>();
  for (const entry of PACKAGE_CATALOG) {
    if (!entry.publishable || !("legacyNpmName" in entry) || !entry.legacyNpmName)
      continue;
    releases.set(
      entry.legacyNpmName,
      await fetchLegacyReleases(entry.legacyNpmName, fetchImpl),
    );
  }
  return (name) => releases.get(name) ?? [];
}

if (import.meta.main) {
  const args = process.argv.slice(2);
  const outIdx = args.indexOf("--out-dir");
  const outDirArg = outIdx >= 0 ? args[outIdx + 1] : undefined;
  if (!outDirArg) {
    console.error(
      "Usage: bun run scripts/build-legacy-shims.ts --out-dir <dir> [--no-pack] [--offline]",
    );
    process.exit(2);
  }
  const pack = !args.includes("--no-pack");
  // --offline skips the registry: shims take the @getkibi versions (dry runs).
  const legacyReleases = args.includes("--offline")
    ? undefined
    : await prefetchLegacyReleases();
  const repoRoot = resolve(import.meta.dir, "..");
  const shims = buildAllLegacyShims({
    repoRoot,
    outDir: resolve(outDirArg),
    pack,
    legacyReleases,
  });
  console.log(
    `Built ${shims.length} legacy shim package(s) in ${resolve(outDirArg)}.`,
  );
}
