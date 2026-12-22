/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import path from "node:path";

/**
 * Whether a packed package ships every file its `package.json` points at:
 * `main`, `module`, `types`, `bin` and every target of `exports`. A package
 * whose tarball misses one installs without a warning and fails when it is
 * run, so the release dry run lists the gaps before anything is published.
 */

type Json = Record<string, unknown>;

/** Strips a leading `./` from a manifest path (never stripping `package/`). */
function normalizeManifestTarget(file: string): string {
  return path.posix.normalize(file.replaceAll("\\", "/")).replace(/^\.\//, "");
}

/** Strips a leading `./` and at most one leading `package/` from a tarball entry. */
function normalizeTarballEntry(file: string): string {
  return path.posix
    .normalize(file.replaceAll("\\", "/"))
    .replace(/^\.\//, "")
    .replace(/^package\//, "");
}

function stringTargets(value: unknown): string[] {
  if (typeof value === "string") return [value];
  if (Array.isArray(value)) return value.flatMap(stringTargets);
  if (value !== null && typeof value === "object") {
    return Object.values(value as Json).flatMap(stringTargets);
  }
  return [];
}

/**
 * The files (relative to the package) a manifest points at. A `bin` or
 * `exports` target with `*` is a pattern, kept with its `*`.
 */
export function entryPoints(manifest: Json): string[] {
  const targets = [
    ...stringTargets(manifest.main),
    ...stringTargets(manifest.module),
    ...stringTargets(manifest.types),
    ...stringTargets(manifest.typings),
    ...stringTargets(manifest.bin),
    ...stringTargets(manifest.exports),
  ];
  return [...new Set(targets.map(normalizeManifestTarget))].sort();
}

function patternMatcher(pattern: string): RegExp {
  const escaped = pattern.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`^${escaped.replaceAll("*", ".+")}$`);
}

/** The entry points of a manifest that no file of the tarball satisfies. */
export function missingEntryPoints(
  manifest: Json,
  tarballFiles: readonly string[],
): string[] {
  const files = new Set(tarballFiles.map(normalizeTarballEntry));
  return entryPoints(manifest).filter((target) => {
    if (target.includes("*")) {
      const matches = patternMatcher(target);
      return ![...files].some((file) => matches.test(file));
    }
    return !files.has(target);
  });
}

/** Names of the files in a tarball, as `tar` lists them. */
export function tarballFiles(file: string): string[] {
  const result = spawnSync("tar", ["-tzf", file], {
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
  });
  if (result.error !== undefined || result.status !== 0) {
    throw new Error(
      `cannot list ${file}: ${result.error?.message ?? result.stderr}`,
    );
  }
  return result.stdout
    .split(/\r?\n/)
    .filter((line) => line !== "" && !line.endsWith("/"));
}

/** The manifest a tarball ships. */
export function tarballManifest(file: string): Json {
  const result = spawnSync("tar", ["-xzOf", file, "package/package.json"], {
    encoding: "utf8",
  });
  if (result.error !== undefined || result.status !== 0) {
    throw new Error(
      `cannot read package.json from ${file}: ${result.error?.message ?? result.stderr}`,
    );
  }
  return JSON.parse(result.stdout) as Json;
}

/** `package: missing target` lines for every tarball in a folder that lacks a target. */
export function verifyTarballs(
  directory: string,
  list: (file: string) => string[] = tarballFiles,
  manifestOf: (file: string) => Json = tarballManifest,
  names: readonly string[] = readdirSync(directory),
): string[] {
  const problems: string[] = [];
  for (const name of [...names].sort()) {
    if (!name.endsWith(".tgz")) continue;
    const file = path.join(directory, name);
    const manifest = manifestOf(file);
    for (const target of missingEntryPoints(manifest, list(file))) {
      problems.push(`${String(manifest.name)}: ${name} misses ${target}`);
    }
  }
  return problems;
}

export function runVerifyTarballsIfMain(
  isMain = import.meta.main,
  argv: readonly string[] = process.argv.slice(2),
  write: (line: string) => void = (line) => console.error(line),
): number {
  if (!isMain) return 0;
  const [directory] = argv;
  if (directory === undefined) {
    write("usage: bun scripts/tarball-entrypoints.ts <tarball-directory>");
    return 2;
  }
  const problems = verifyTarballs(directory);
  for (const problem of problems) write(problem);
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(runVerifyTarballsIfMain());
