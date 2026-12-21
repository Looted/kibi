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

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import {
  PACKAGE_MANAGERS,
  type PackageManager,
  installKibi,
  tarballOverrides,
} from "./install-layouts";
import { tarballManifest, verifyTarballs } from "./tarball-entrypoints";

/**
 * The release dry run, from a full clean clone: no `dist/`, no `node_modules`,
 * no build output of the checkout the pull request was written in. It does
 * what the release pull request and the publish workflow do (version the
 * pending changesets, refresh and build every package, pack the tarballs),
 * then checks what a user would get from them:
 *
 * - every tarball holds each file its `package.json` points at (`main`,
 *   `types`, `bin`, every `exports` target);
 * - installing the tarballs with each package manager prints no warning about
 *   a peer dependency, a deprecated package or an unsupported engine;
 * - every `bin` of every package is linked, and the installed `kibi` runs.
 *
 *   bun scripts/release-dry-run.ts [--source <repo>] [--ref <sha>]
 *     [--managers npm,bun] [--work <dir>]
 */

export type DryRunOptions = Readonly<{
  /** Repository to clone; the current directory's by default. */
  source: string;
  /** Commit to check out; the source's HEAD by default. */
  ref?: string;
  /** Package managers the packed packages are installed with. */
  managers: readonly PackageManager[];
  /** Folder for the clone, the tarballs and the installs. */
  work: string;
}>;

export type Command = Readonly<{
  command: string;
  args: readonly string[];
  cwd: string;
}>;

export type DryRunDependencies = Readonly<{
  /** Runs a command with its output on this process's streams; the exit status. */
  run: (command: Command) => number;
  exists: (file: string) => boolean;
  list: (directory: string) => string[];
  /** Creates a folder and its parents. */
  mkdir: (directory: string) => void;
  log: (line: string) => void;
}>;

/** A folder the clean clone must not have: a build or install that came from elsewhere. */
export const STALE_FOLDERS = ["node_modules", "dist"] as const;

/** The stale build output a fresh clone holds at the root or in a package. */
export function staleOutputs(
  clone: string,
  exists: (file: string) => boolean,
  list: (directory: string) => string[],
): string[] {
  const folders = [
    clone,
    ...list(path.join(clone, "packages")).map((name) =>
      path.join(clone, "packages", name),
    ),
  ];
  return folders.flatMap((folder) =>
    STALE_FOLDERS.map((stale) => path.join(folder, stale)).filter(exists),
  );
}

/** Whether the clone holds a changeset other than the folder's README. */
export function hasPendingChangesets(
  clone: string,
  list: (directory: string) => string[],
): boolean {
  return list(path.join(clone, ".changeset")).some(
    (name) => name.endsWith(".md") && name !== "README.md",
  );
}

/** The commands that turn a clean clone into packed tarballs. */
export function releaseCommands(
  clone: string,
  tarballs: string,
  pending: boolean,
): Command[] {
  return [
    { command: "bun", args: ["install", "--frozen-lockfile"], cwd: clone },
    ...(pending
      ? [{ command: "bun", args: ["run", "version-packages"], cwd: clone }]
      : []),
    { command: "bun", args: ["run", "release:refresh"], cwd: clone },
    {
      command: "bun",
      args: [
        "run",
        "scripts/pack-packages.ts",
        "--slice",
        "ci-pack",
        "--destination",
        tarballs,
      ],
      cwd: clone,
    },
  ];
}

/** Manager names from a comma-separated list; throws on an unknown one. */
export function parseManagers(value: string): PackageManager[] {
  return value.split(",").map((name) => {
    const manager = name.trim();
    if (!(PACKAGE_MANAGERS as readonly string[]).includes(manager)) {
      throw new Error(
        `unknown package manager ${manager}; use ${PACKAGE_MANAGERS.join(", ")}`,
      );
    }
    return manager as PackageManager;
  });
}

type Manifest = { name: string; bin?: string | Record<string, string> };

/** The command names a manifest links into `node_modules/.bin`. */
export function binNames(manifest: Manifest): string[] {
  if (manifest.bin === undefined) return [];
  if (typeof manifest.bin === "string") {
    return [manifest.name.replace(/^@[^/]+\//, "")];
  }
  return Object.keys(manifest.bin);
}

/** The parts of the dry run that read tarballs and run installs. */
export type DryRunTools = Readonly<{
  readManifest: (file: string) => Manifest;
  verify: (directory: string) => string[];
  install: typeof installKibi;
  overrides: (directory: string) => Record<string, string>;
}>;

export const tarballManifestOf = (file: string): Manifest =>
  tarballManifest(file) as Manifest;

/**
 * Runs the dry run; returns the problems found (empty when it passes).
 * Throws when a step that must succeed does not.
 */
export function dryRun(
  options: DryRunOptions,
  dependencies: DryRunDependencies,
  tools: Partial<DryRunTools> = {},
): string[] {
  const readManifest = tools.readManifest ?? tarballManifestOf;
  const verify = tools.verify ?? verifyTarballs;
  const install = tools.install ?? installKibi;
  const overridesOf = tools.overrides ?? tarballOverrides;
  const { run, exists, list, mkdir, log } = dependencies;
  const clone = path.join(options.work, "clone");
  const tarballs = path.join(options.work, "tarballs");
  const must = (step: string, command: Command): void => {
    log(`== ${step}: ${command.command} ${command.args.join(" ")}`);
    const status = run(command);
    if (status !== 0) throw new Error(`${step} failed (exit ${status})`);
  };

  must("clone", {
    command: "git",
    args: ["clone", "--no-hardlinks", "--quiet", options.source, clone],
    cwd: options.work,
  });
  // A release runs on a branch, and `release:refresh` syncs the branch KB, which
  // refuses a detached HEAD. CI checks out a detached merge commit, so the clone
  // always gets a local branch at the ref (or at the clone's HEAD).
  must("checkout", {
    command: "git",
    args: [
      "checkout",
      "--quiet",
      "-B",
      "release-dry-run",
      options.ref ?? "HEAD",
    ],
    cwd: clone,
  });
  const stale = staleOutputs(clone, exists, list);
  if (stale.length > 0) {
    throw new Error(`the clone is not clean: ${stale.join(", ")}`);
  }
  for (const [index, command] of releaseCommands(
    clone,
    tarballs,
    hasPendingChangesets(clone, list),
  ).entries()) {
    must(`release step ${index + 1}`, command);
  }

  const problems: string[] = [];
  problems.push(...verify(tarballs));

  const packed = list(tarballs).filter((name) => name.endsWith(".tgz"));
  const manifests = packed.map((name) =>
    readManifest(path.join(tarballs, name)),
  );
  const overrides = overridesOf(tarballs);
  for (const manager of options.managers) {
    log(`== install: every packed package with ${manager}`);
    const project = path.join(options.work, `install-${manager}`);
    mkdir(project);
    const result = install({
      manager,
      layout: "root",
      projectDir: project,
      overrides,
      direct: Object.keys(overrides),
    });
    for (const problem of result.problems) {
      problems.push(`${manager}: ${problem.kind}: ${problem.line.trim()}`);
    }
    for (const manifest of manifests) {
      for (const bin of binNames(manifest)) {
        if (!exists(path.join(project, "node_modules", ".bin", bin))) {
          problems.push(
            `${manager}: ${manifest.name} links no ${bin} into node_modules/.bin`,
          );
        }
      }
    }
    const status = run({
      command: result.kibi,
      args: ["--version"],
      cwd: project,
    });
    if (status !== 0)
      problems.push(
        `${manager}: the installed kibi --version exited ${status}`,
      );
  }
  return problems;
}

export const realDependencies: DryRunDependencies = {
  run: (command) =>
    spawnSync(command.command, [...command.args], {
      cwd: command.cwd,
      stdio: "inherit",
    }).status ?? 1,
  exists: existsSync,
  mkdir: (directory) => {
    mkdirSync(directory, { recursive: true });
  },
  list: (directory) => (existsSync(directory) ? readdirSync(directory) : []),
  log: (line) => console.log(line),
};

const KNOWN_FLAGS = new Set(["source", "ref", "managers", "work"]);

/** Reads `--name value` pairs; rejects unknown flags. */
export function parseArguments(
  argv: readonly string[],
): Record<string, string> {
  const values: Record<string, string> = {};
  for (let index = 0; index < argv.length; index += 2) {
    const flag = argv[index] as string;
    const value = argv[index + 1];
    const name = flag.startsWith("--") ? flag.slice(2) : "";
    if (!KNOWN_FLAGS.has(name) || value === undefined) {
      throw new Error(
        `usage: bun scripts/release-dry-run.ts [--source <repo>] [--ref <sha>] [--managers npm,bun] [--work <dir>]; got ${flag}`,
      );
    }
    values[name] = value;
  }
  return values;
}

export function runDryRunIfMain(
  isMain = import.meta.main,
  argv: readonly string[] = process.argv.slice(2),
  dependencies: DryRunDependencies = realDependencies,
  tools: Partial<DryRunTools> = {},
): number {
  if (!isMain) return 0;
  const values = parseArguments(argv);
  const work =
    values.work ?? mkdtempSync(path.join(tmpdir(), "kibi-release-dry-run-"));
  dependencies.mkdir(work);
  const problems = dryRun(
    {
      source: path.resolve(values.source ?? "."),
      ref: values.ref,
      managers: parseManagers(values.managers ?? "npm"),
      work,
    },
    dependencies,
    tools,
  );
  for (const problem of problems) console.error(`release dry run: ${problem}`);
  if (problems.length === 0) dependencies.log("release dry run: no problems");
  return problems.length === 0 ? 0 : 1;
}

if (import.meta.main) process.exit(runDryRunIfMain());
