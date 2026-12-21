/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { type SpawnSyncReturns, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Install layouts for Kibi: the package managers the install guide supports,
 * with Kibi installed at the repository root or in one member folder of a
 * workspace monorepo. Used by the install matrix (the upgrade corpus run with
 * the installed CLI) and by the release dry run, so both install the packed
 * tarballs the same way and judge the install output the same way.
 */

export const PACKAGE_MANAGERS = ["npm", "pnpm", "yarn", "bun"] as const;
export type PackageManager = (typeof PACKAGE_MANAGERS)[number];

export const LAYOUTS = ["root", "member"] as const;
export type Layout = (typeof LAYOUTS)[number];

/** The workspace member that depends on Kibi in the `member` layout. */
export const MEMBER_FOLDER = "packages/app";

const SCOPE = "@getkibi/";

export type TarballManifest = Readonly<{
  name: string;
  dependencies?: Readonly<Record<string, string>>;
  optionalDependencies?: Readonly<Record<string, string>>;
  peerDependencies?: Readonly<Record<string, string>>;
}>;

/** The `package.json` a tarball ships. */
export function readTarballManifest(file: string): TarballManifest {
  const result = spawnSync("tar", ["-xzOf", file, "package/package.json"], {
    encoding: "utf8",
  });
  if (result.status !== 0) {
    throw new Error(`cannot read package.json from ${file}: ${result.stderr}`);
  }
  return JSON.parse(result.stdout) as TarballManifest;
}

/**
 * `file:` specifiers for the packed `@getkibi` tarballs in a folder, by
 * package name. With `roots`, only the packages those roots reach through
 * their dependencies: a package manager that resolves an override nothing
 * depends on (Yarn 1 does) reports the unused package's own warnings.
 */
export function tarballOverrides(
  tarballDir: string,
  roots?: readonly string[],
  read: (file: string) => TarballManifest = readTarballManifest,
  names: readonly string[] = readdirSync(tarballDir),
): Record<string, string> {
  const files = new Map<string, string>();
  const manifests = new Map<string, TarballManifest>();
  for (const name of [...names].sort()) {
    if (!name.endsWith(".tgz")) continue;
    const file = path.resolve(tarballDir, name);
    const manifest = read(file);
    files.set(manifest.name, file);
    manifests.set(manifest.name, manifest);
  }
  const wanted = new Set<string>();
  const queue = [...(roots ?? files.keys())];
  for (const name of queue) {
    const manifest = manifests.get(name);
    if (manifest === undefined || wanted.has(name)) continue;
    wanted.add(name);
    for (const field of [
      manifest.dependencies,
      manifest.optionalDependencies,
      manifest.peerDependencies,
    ]) {
      queue.push(...Object.keys(field ?? {}));
    }
  }
  const overrides: Record<string, string> = {};
  for (const name of [...wanted].sort()) {
    overrides[name] = `file:${files.get(name)}`;
  }
  return overrides;
}

function json(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

/**
 * The files of a project that installs Kibi, relative to the project root.
 * Every sibling dependency resolves to its tarball (`overrides` for npm and
 * Bun, `pnpm.overrides`, `resolutions` for Yarn), so the install exercises the
 * packages as packed and never a registry copy of a sibling.
 */
export function projectFiles(
  manager: PackageManager,
  layout: Layout,
  overrides: Readonly<Record<string, string>>,
  direct: readonly string[] = [`${SCOPE}cli`],
): Record<string, string> {
  const kibiDependency: Record<string, string> = {};
  for (const name of direct) {
    const tarball = overrides[name];
    if (tarball === undefined) throw new Error(`no ${name} tarball to install`);
    kibiDependency[name] = tarball;
  }
  const root: Record<string, unknown> = {
    name: "install-matrix-project",
    version: "1.0.0",
    private: true,
  };
  if (manager === "pnpm") root.pnpm = { overrides };
  else if (manager === "yarn") root.resolutions = overrides;
  else root.overrides = overrides;
  if (layout === "root") {
    root.devDependencies = kibiDependency;
    return { "package.json": json(root) };
  }
  const files: Record<string, string> = {
    [`${MEMBER_FOLDER}/package.json`]: json({
      name: "install-matrix-app",
      version: "1.0.0",
      private: true,
      devDependencies: kibiDependency,
    }),
    "packages/lib/package.json": json({
      name: "install-matrix-lib",
      version: "1.0.0",
      private: true,
    }),
  };
  if (manager === "pnpm") {
    files["pnpm-workspace.yaml"] = 'packages:\n  - "packages/*"\n';
  } else {
    root.workspaces = ["packages/*"];
  }
  files["package.json"] = json(root);
  return files;
}

export type InstallCommand = Readonly<{
  command: string;
  args: readonly string[];
}>;

/** The command that installs a project's dependencies with its lockfile written. */
export function installCommand(manager: PackageManager): InstallCommand {
  switch (manager) {
    case "npm":
      return {
        command: "npm",
        args: ["install", "--no-audit", "--no-fund", "--loglevel=warn"],
      };
    case "pnpm":
      return { command: "pnpm", args: ["install", "--reporter=append-only"] };
    case "yarn":
      return { command: "yarn", args: ["install", "--non-interactive"] };
    case "bun":
      return { command: "bun", args: ["install"] };
  }
}

/** The folder the install is started in: where a person using the layout runs it. */
export function installDirectory(layout: Layout, projectDir: string): string {
  return layout === "root" ? projectDir : path.join(projectDir, MEMBER_FOLDER);
}

/** Where each package manager puts `kibi`: the folders to look in, first match wins. */
export function kibiBinaryCandidates(
  layout: Layout,
  projectDir: string,
): string[] {
  const folders =
    layout === "root"
      ? [projectDir]
      : [path.join(projectDir, MEMBER_FOLDER), projectDir];
  return folders.map((folder) =>
    path.join(folder, "node_modules", ".bin", "kibi"),
  );
}

export type InstallProblemKind = "peer-dependency" | "deprecated" | "engine";

export type InstallProblem = Readonly<{
  kind: InstallProblemKind;
  line: string;
}>;

const WARNING_LINE = /^\s*(?:npm\s+)?(?:warn(?:ing)?\b|WARN\b)/i;

/**
 * The lines of a package manager's output that fail an install: a warning
 * about a peer dependency, a deprecated package or an unsupported engine.
 * Other warnings (a missing license field of the skeleton, say) are not
 * judged.
 */
export function installProblems(output: string): InstallProblem[] {
  const problems: InstallProblem[] = [];
  for (const line of output.split(/\r?\n/)) {
    if (!WARNING_LINE.test(line)) continue;
    if (/\bpeer\b/i.test(line) || /ERESOLVE/.test(line)) {
      problems.push({ kind: "peer-dependency", line });
    } else if (/\bdeprecated\b/i.test(line)) {
      problems.push({ kind: "deprecated", line });
    } else if (
      /EBADENGINE|unsupported engine|incompatible with this module/i.test(line)
    ) {
      problems.push({ kind: "engine", line });
    }
  }
  return problems;
}

export type InstallResult = Readonly<{
  /** Absolute path of the installed `kibi` binary. */
  kibi: string;
  /** Everything the install printed. */
  output: string;
  problems: readonly InstallProblem[];
}>;

export type InstallDependencies = Readonly<{
  run: (
    command: string,
    args: readonly string[],
    options: Readonly<{ cwd: string; env: NodeJS.ProcessEnv }>,
  ) => Pick<SpawnSyncReturns<string>, "status" | "stdout" | "stderr" | "error">;
  exists: (file: string) => boolean;
  /** The Yarn cache folder for these tarballs; see {@link yarnCacheFolder}. */
  yarnCacheFolder?: (overrides: Readonly<Record<string, string>>) => string;
}>;

const tempYarnCaches = new Set<string>();
let yarnCacheCleanupRegistered = false;

export function cleanupTempYarnCaches(): void {
  for (const dir of tempYarnCaches) {
    rmSync(dir, { recursive: true, force: true });
    tempYarnCaches.delete(dir);
  }
}

function scheduleTempYarnCacheCleanup(folder: string): void {
  tempYarnCaches.add(folder);
  if (yarnCacheCleanupRegistered) return;
  yarnCacheCleanupRegistered = true;
  process.once("exit", cleanupTempYarnCaches);
}

/**
 * Removes cached Yarn 1 entries for the overridden packages (e.g.
 * `v6/npm-@getkibi-cli-*`) inside a shared cache folder so third-party
 * packages stay cached while rebuilt `file:` tarballs are always unpacked fresh.
 */
export function purgeYarnTarballCache(
  cacheFolder: string,
  overrides: Readonly<Record<string, string>>,
): void {
  if (!existsSync(cacheFolder)) return;
  const prefixes = Object.keys(overrides).map(
    (name) => `npm-${name.replaceAll("/", "-")}-`,
  );
  if (prefixes.length === 0) return;
  for (const entry of readdirSync(cacheFolder, { withFileTypes: true })) {
    if (!entry.isDirectory() || !/^v\d+$/.test(entry.name)) continue;
    const versionDir = path.join(cacheFolder, entry.name);
    for (const cached of readdirSync(versionDir)) {
      if (prefixes.some((prefix) => cached.startsWith(prefix))) {
        rmSync(path.join(versionDir, cached), { recursive: true, force: true });
      }
    }
  }
}

/**
 * A Yarn cache folder named by the contents of the tarballs. Yarn 1 caches a
 * `file:` tarball by name and version and reuses that copy for a rebuilt
 * tarball of the same version (`yarn cache clean <name>` does not reliably
 * drop it), so a shared cache would install an earlier build's package unless
 * those entries are purged first.
 */
export function yarnCacheFolder(
  overrides: Readonly<Record<string, string>>,
  read: (file: string) => Buffer = readFileSync,
  tmp: string = os.tmpdir(),
): string {
  const hash = createHash("sha256");
  for (const name of Object.keys(overrides).sort()) {
    hash.update(name);
    hash.update(read(overrides[name].replace(/^file:/, "")));
  }
  return path.join(tmp, `kibi-yarn-cache-${hash.digest("hex").slice(0, 16)}`);
}

const realDependencies: InstallDependencies = {
  run: (command, args, options) =>
    spawnSync(command, [...args], {
      ...options,
      encoding: "utf8",
      timeout: 600_000,
    }),
  exists: existsSync,
};

/**
 * Writes the project's files into `projectDir` and installs them with the
 * package manager from the layout's folder. Throws when the install fails or
 * leaves no `kibi` binary; install warnings come back as `problems`.
 */
export function installKibi(
  options: Readonly<{
    manager: PackageManager;
    layout: Layout;
    projectDir: string;
    overrides: Readonly<Record<string, string>>;
    /** Packages the project depends on directly; default `@getkibi/cli`. */
    direct?: readonly string[];
    env?: NodeJS.ProcessEnv;
  }>,
  dependencies: InstallDependencies = realDependencies,
): InstallResult {
  const files = projectFiles(
    options.manager,
    options.layout,
    options.overrides,
    options.direct,
  );
  for (const [relative, content] of Object.entries(files)) {
    const target = path.join(options.projectDir, relative);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, content);
  }
  const cwd = installDirectory(options.layout, options.projectDir);
  const env: NodeJS.ProcessEnv = { ...process.env, ...options.env, CI: "true" };
  const run = (command: string, args: readonly string[]): string => {
    const result = dependencies.run(command, args, { cwd, env });
    const output = `${result.stdout ?? ""}\n${result.stderr ?? ""}`;
    if (result.error !== undefined) throw result.error;
    if (result.status !== 0) {
      throw new Error(
        `${command} ${args.join(" ")} failed (${String(result.status)}) in ${cwd}\n${output}`,
      );
    }
    return output;
  };
  const { command, args } = installCommand(options.manager);
  let cacheFolder: string | undefined;
  if (options.manager === "yarn") {
    if (dependencies.yarnCacheFolder !== undefined) {
      cacheFolder = dependencies.yarnCacheFolder(options.overrides);
    } else if (env.YARN_CACHE_FOLDER) {
      cacheFolder = env.YARN_CACHE_FOLDER;
      purgeYarnTarballCache(cacheFolder, options.overrides);
    } else {
      cacheFolder = yarnCacheFolder(options.overrides);
      scheduleTempYarnCacheCleanup(cacheFolder);
    }
  }
  const output = run(
    command,
    cacheFolder === undefined ? args : [...args, "--cache-folder", cacheFolder],
  );
  const kibi = kibiBinaryCandidates(options.layout, options.projectDir).find(
    (candidate) => dependencies.exists(candidate),
  );
  if (kibi === undefined) {
    throw new Error(
      `${options.manager} installed no kibi binary for the ${options.layout} layout in ${options.projectDir}`,
    );
  }
  return { kibi, output, problems: installProblems(output) };
}
