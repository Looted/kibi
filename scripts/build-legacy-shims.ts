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
import { join, resolve } from "node:path";
import { PACKAGE_CATALOG } from "./package-catalog";

export interface LegacyShimEntry {
  readonly dir: string;
  readonly legacyNpmName: string;
  readonly scopedNpmName: string;
  readonly version: string;
  readonly tarball: string | null;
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

export function deprecationMessageFor(
  legacyNpmName: string,
  scopedNpmName: string,
): string {
  return `Package '${legacyNpmName}' has moved to '${scopedNpmName}'. Replace '${legacyNpmName}' with '${scopedNpmName}'.`;
}

function buildBinForwarderSource(
  legacyNpmName: string,
  scopedNpmName: string,
  binName: string,
): string {
  return `#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

if (!process.env.KIBI_SILENCE_MIGRATION_NOTICE) {
  process.stderr.write(
    "[kibi] Package '${legacyNpmName}' has moved to '${scopedNpmName}'. Please update your dependency to '${scopedNpmName}'.\\n",
  );
}

const require = createRequire(import.meta.url);
const pkgJsonPath = require.resolve("${scopedNpmName}/package.json");
const pkg = JSON.parse(readFileSync(pkgJsonPath, "utf8"));
const binRel = typeof pkg.bin === "string" ? pkg.bin : pkg.bin?.[${JSON.stringify(binName)}];
if (!binRel) {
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
} {
  const bins: string[] = [];
  if (typeof source.bin === "string") {
    bins.push(legacyNpmName);
  } else if (source.bin && typeof source.bin === "object") {
    bins.push(...Object.keys(source.bin));
  }

  const hasJsEntry = Boolean(source.main || source.exports);
  const files: string[] = ["README.md"];
  if (hasJsEntry) files.push("index.js");

  const binMap: Record<string, string> = {};
  for (const binName of bins) {
    const fileName = `bin-${binName}.mjs`;
    binMap[binName] = `./${fileName}`;
    files.push(fileName);
  }

  const manifest: Record<string, unknown> = {
    name: legacyNpmName,
    version: source.version,
    description: `Transitional package forwarding ${legacyNpmName} to ${source.name}`,
    type: "module",
    ...(hasJsEntry ? { main: "./index.js" } : {}),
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

  return { manifest, bins, hasJsEntry };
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

    const { manifest, bins, hasJsEntry } = buildLegacyShimPackageJson(
      source,
      legacyNpmName,
    );
    writeFileSync(
      join(shimDir, "package.json"),
      `${JSON.stringify(manifest, null, 2)}\n`,
      "utf8",
    );
    writeFileSync(
      join(shimDir, "README.md"),
      `# ${legacyNpmName}\n\nThis package has moved to \`${source.name}\`.\n\nInstall \`${source.name}\` instead:\n\n\`\`\`bash\nnpm install --save-dev ${source.name}\n\`\`\`\n`,
      "utf8",
    );

    if (hasJsEntry) {
      writeFileSync(
        join(shimDir, "index.js"),
        `export * from ${JSON.stringify(source.name)};\n`,
        "utf8",
      );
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
