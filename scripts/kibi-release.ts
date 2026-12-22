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
 * The Kibi release version and its manifest.
 *
 * Every release gets one calendar version, `YYYY.M.N` (N counts releases in
 * that month from 0). `packages/core/release.json` names that version, the
 * exact version of every publishable package in the release, and the
 * compatibility versions (KB schema, operation protocol, plugin API) the
 * release declares. kibi-core ships the file, and every Kibi install depends
 * on kibi-core, so each release bumps kibi-core at least by a patch.
 *
 * Usage (wired into `bun run version-packages`):
 *   bun run scripts/kibi-release.ts prepare  # before `changeset version`
 *   bun run scripts/kibi-release.ts write    # after `changeset version`
 *   bun run scripts/kibi-release.ts check    # CI: manifest matches package.json files
 *   bun run scripts/kibi-release.ts notes    # Markdown body for the GitHub release
 *   bun run scripts/kibi-release.ts draft-notes  # draft release notes from pending changesets
 *
 * Each changeset carries what the release notes need: its body opens with a
 * `<!-- release: <category>[, highlight] -->` marker, and the first paragraph
 * after it is the notes entry (a bold title ending in a period, then the
 * text). `prepare` turns the pending entries into a draft at
 * `releases/notes/<release>.md`, which the release pull request edits, and
 * `notes` puts that file in front of the package table.
 */

import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { LATEST_KB_SCHEMA_VERSION } from "../packages/cli/src/utils/schema-version.js";
import { KIBI_PLUGIN_API_VERSION } from "../packages/plugin-sdk/src/protocol.js";
import { checkChangesetClaims, stripClaimLinks } from "./changeset-claims";
import { parseChangesetPackages } from "./check-release-bumps";
import { PACKAGE_CATALOG } from "./package-catalog";

/**
 * The operation result protocol (`kibiProtocol` in every CLI JSON and MCP
 * result envelope). Kept equal to KIBI_PROTOCOL_VERSION in
 * packages/cli/src/public/operations/result-envelope.ts by a test.
 */
export const OPERATION_PROTOCOL_VERSION = 1;

/** Oldest KB schemaVersion that `kibi migrate` upgrades in place. */
export const OLDEST_MIGRATABLE_KB_SCHEMA = 1;

export const RELEASE_MANIFEST_PATH = "packages/core/release.json";
export const RELEASE_HISTORY_PATH = "releases/history.json";
export const RELEASE_NOTES_DIR = "releases/notes";
const CARRIER_CHANGESET = "kibi-release-manifest.md";
const CARRIER_PACKAGE = "@getkibi/core";

export type ReleaseCompatibility = Readonly<{
  kbSchema: Readonly<{ current: number; migratesFrom: number }>;
  operationProtocol: number;
  pluginApi: string;
}>;

export type ReleaseManifest = Readonly<{
  release: string;
  date: string;
  packages: Readonly<Record<string, string>>;
  compatibility: ReleaseCompatibility;
}>;

const RELEASE_VERSION = /^(\d{4})\.([1-9]|1[0-2])\.(0|[1-9]\d*)$/;

export function currentCompatibility(): ReleaseCompatibility {
  return {
    kbSchema: {
      current: LATEST_KB_SCHEMA_VERSION,
      migratesFrom: OLDEST_MIGRATABLE_KB_SCHEMA,
    },
    operationProtocol: OPERATION_PROTOCOL_VERSION,
    pluginApi: KIBI_PLUGIN_API_VERSION,
  };
}

/**
 * The release version after `previous` on `date` (UTC): the next N in the
 * same month, else `YYYY.M.0`. A previous release dated in a later month than
 * `date` (a skewed clock) still advances its own counter, so versions never
 * go backwards.
 */
export function nextReleaseVersion(
  previous: string | undefined,
  date: Date,
): string {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + 1;
  const prev = previous === undefined ? null : RELEASE_VERSION.exec(previous);
  if (previous !== undefined && prev === null) {
    throw new Error(`Invalid Kibi release version '${previous}'`);
  }
  if (prev) {
    const prevYear = Number(prev[1]);
    const prevMonth = Number(prev[2]);
    const prevN = Number(prev[3]);
    if (prevYear * 12 + prevMonth >= year * 12 + month) {
      return `${prevYear}.${prevMonth}.${prevN + 1}`;
    }
  }
  return `${year}.${month}.0`;
}

export function isReleaseVersion(value: unknown): value is string {
  return typeof value === "string" && RELEASE_VERSION.test(value);
}

export function parseReleaseManifest(raw: string): ReleaseManifest {
  const value = JSON.parse(raw) as Record<string, unknown>;
  const problems: string[] = [];
  if (!isReleaseVersion(value.release)) problems.push("release");
  if (
    typeof value.date !== "string" ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value.date)
  ) {
    problems.push("date");
  }
  const packages = value.packages as Record<string, unknown> | undefined;
  if (
    packages === null ||
    typeof packages !== "object" ||
    Object.values(packages).some((v) => typeof v !== "string")
  ) {
    problems.push("packages");
  }
  const compat = value.compatibility as Record<string, unknown> | undefined;
  const kbSchema = compat?.kbSchema as Record<string, unknown> | undefined;
  if (
    !compat ||
    !kbSchema ||
    !Number.isInteger(kbSchema.current) ||
    !Number.isInteger(kbSchema.migratesFrom) ||
    !Number.isInteger(compat.operationProtocol) ||
    typeof compat.pluginApi !== "string"
  ) {
    problems.push("compatibility");
  }
  if (problems.length > 0) {
    throw new Error(
      `Invalid Kibi release manifest: bad ${problems.join(", ")}`,
    );
  }
  return value as unknown as ReleaseManifest;
}

export function serializeManifest(manifest: ReleaseManifest): string {
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export type RepoIo = Readonly<{
  root: string;
  read: (relativePath: string) => string | undefined;
  write: (relativePath: string, content: string) => void;
  list: (relativeDir: string) => readonly string[];
  /**
   * Whether `release` was published, that is whether its `kibi@<release>`
   * git tag exists (the publish workflow creates the tag with the GitHub
   * release). Fetch tags first (`git fetch --tags`) or a published release
   * looks unpublished.
   */
  isPublished: (release: string) => boolean;
  /**
   * Whether the checkout is a shallow clone. `changeset version` reads the
   * commit that added each changeset and, in a shallow clone, keeps deepening
   * it one `git fetch --deepen` at a time without ending, so `prepare` stops
   * first. Absent means a full checkout.
   */
  isShallow?: () => boolean;
}>;

export function fsRepo(root: string): RepoIo {
  return {
    root,
    read: (relativePath) => {
      const file = join(root, relativePath);
      return existsSync(file) ? readFileSync(file, "utf8") : undefined;
    },
    write: (relativePath, content) => {
      const file = join(root, relativePath);
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, content);
    },
    list: (relativeDir) => {
      const dir = join(root, relativeDir);
      return existsSync(dir) ? readdirSync(dir) : [];
    },
    isPublished: (release) => {
      const result = spawnSync("git", ["tag", "-l", `kibi@${release}`], {
        cwd: root,
        encoding: "utf8",
      });
      if (result.status !== 0) {
        throw new Error(
          `Cannot tell whether Kibi ${release} was published: git tag -l failed (${result.stderr?.trim() || result.error?.message})`,
        );
      }
      return result.stdout.trim() === `kibi@${release}`;
    },
    isShallow: () => {
      const result = spawnSync(
        "git",
        ["rev-parse", "--is-shallow-repository"],
        { cwd: root, encoding: "utf8" },
      );
      return result.status === 0 && result.stdout.trim() === "true";
    },
  };
}

/** Why a release cannot be versioned from a shallow clone, and the fix. */
export const SHALLOW_CLONE_MESSAGE =
  "This checkout is a shallow clone, and 'changeset version' would keep running 'git fetch --deepen' without finishing. Fetch the full history first ('git fetch --unshallow --tags') and run the release step again.";

/** Publishable package versions, in catalog order. */
export function packageVersions(repo: RepoIo): Record<string, string> {
  const versions: Record<string, string> = {};
  for (const entry of PACKAGE_CATALOG) {
    if (!entry.publishable) continue;
    const raw = repo.read(`packages/${entry.dir}/package.json`);
    if (raw === undefined) {
      throw new Error(`Missing packages/${entry.dir}/package.json`);
    }
    const manifest = JSON.parse(raw) as { name?: unknown; version?: unknown };
    if (
      manifest.name !== entry.npmName ||
      typeof manifest.version !== "string"
    ) {
      throw new Error(
        `packages/${entry.dir}/package.json must name ${entry.npmName} with a version`,
      );
    }
    versions[entry.npmName] = manifest.version;
  }
  return versions;
}

function readManifest(repo: RepoIo): ReleaseManifest | undefined {
  const raw = repo.read(RELEASE_MANIFEST_PATH);
  return raw === undefined ? undefined : parseReleaseManifest(raw);
}

function readHistory(repo: RepoIo): ReleaseManifest[] {
  const raw = repo.read(RELEASE_HISTORY_PATH);
  if (raw === undefined) return [];
  const value = JSON.parse(raw) as unknown;
  if (!Array.isArray(value)) {
    throw new Error(`${RELEASE_HISTORY_PATH} must hold a JSON array`);
  }
  return value.map((entry) => parseReleaseManifest(JSON.stringify(entry)));
}

function samePackages(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>,
): boolean {
  const keys = Object.keys(a);
  return (
    keys.length === Object.keys(b).length &&
    keys.every((key) => a[key] === b[key])
  );
}

/**
 * The release version a run assigns. A release that is in the manifest but
 * was never published keeps its number (the run only refreshes its date and
 * package versions); otherwise it is the next version after the manifest's.
 */
function assignReleaseVersion(
  repo: RepoIo,
  previous: ReleaseManifest | undefined,
  date: Date,
): string {
  if (previous && !repo.isPublished(previous.release)) return previous.release;
  return nextReleaseVersion(previous?.release, date);
}

export type PrepareResult = Readonly<{
  action: "none" | "already-carried" | "added-carrier";
  release?: string;
  /** Where the draft release notes were written. */
  draft?: string;
}>;

/** Pending changeset file names (every `.changeset/*.md` but the README). */
function pendingChangesets(repo: RepoIo): string[] {
  return repo
    .list(".changeset")
    .filter((file) => file.endsWith(".md") && file !== "README.md")
    .sort(compareText);
}

/**
 * Before `changeset version`: when changesets are pending, assign the release
 * number, write the draft release notes from them, and, when none bumps
 * kibi-core, add one that patch-bumps it so the release manifest ships.
 */
export function prepareRelease(repo: RepoIo, date: Date): PrepareResult {
  const pending = pendingChangesets(repo);
  if (pending.length === 0) return { action: "none" };
  const release = assignReleaseVersion(repo, readManifest(repo), date);
  const entries = readChangesetEntries(
    repo,
    pending.filter((file) => file !== CARRIER_CHANGESET),
  );
  const draft = `${RELEASE_NOTES_DIR}/${release}.md`;
  repo.write(draft, draftNotesFile(release, entries));
  const carried = pending.some((file) =>
    parseChangesetPackages(repo.read(`.changeset/${file}`) ?? "").includes(
      CARRIER_PACKAGE,
    ),
  );
  if (carried) return { action: "already-carried", release, draft };
  repo.write(
    `.changeset/${CARRIER_CHANGESET}`,
    `---\n"${CARRIER_PACKAGE}": patch\n---\n\n<!-- release: internal -->\n\n**Release manifest.** Ships the release manifest for Kibi ${release}.\n`,
  );
  return { action: "added-carrier", release, draft };
}

export type WriteResult = Readonly<{
  action: "unchanged" | "released";
  manifest: ReleaseManifest;
}>;

/**
 * After `changeset version`: when any publishable package version moved,
 * assign the release version (the next one, or the manifest's own when that
 * release was never published), write the manifest and put it first in the
 * release history.
 */
export function writeRelease(
  repo: RepoIo,
  date: Date,
  compatibility: ReleaseCompatibility = currentCompatibility(),
): WriteResult {
  const previous = readManifest(repo);
  const packages = packageVersions(repo);
  if (previous && samePackages(previous.packages, packages)) {
    return { action: "unchanged", manifest: previous };
  }
  if (
    previous &&
    packages[CARRIER_PACKAGE] === previous.packages[CARRIER_PACKAGE]
  ) {
    throw new Error(
      `${CARRIER_PACKAGE} was not bumped, so it cannot ship the new release manifest; run 'bun run scripts/kibi-release.ts prepare' before 'changeset version'`,
    );
  }
  const manifest: ReleaseManifest = {
    release: assignReleaseVersion(repo, previous, date),
    date: date.toISOString().slice(0, 10),
    packages,
    compatibility,
  };
  repo.write(RELEASE_MANIFEST_PATH, serializeManifest(manifest));
  // An unpublished release being reassigned replaces its own history entry.
  const history = readHistory(repo).filter(
    (entry) => entry.release !== manifest.release,
  );
  repo.write(
    RELEASE_HISTORY_PATH,
    `${JSON.stringify([manifest, ...history], null, 2)}\n`,
  );
  return { action: "released", manifest };
}

/** Names of every workspace package under packages/. */
function workspacePackageNames(repo: RepoIo): Set<string> {
  const names = new Set<string>(PACKAGE_CATALOG.map((entry) => entry.npmName));
  for (const dir of repo.list("packages")) {
    const raw = repo.read(`packages/${dir}/package.json`);
    if (raw === undefined) continue;
    const name = (JSON.parse(raw) as { name?: unknown }).name;
    if (typeof name === "string") names.add(name);
  }
  return names;
}

/**
 * Pending changesets that name a package outside the workspace: `changeset
 * version` refuses them, so the next version bump would fail.
 */
export function changesetNameProblems(repo: RepoIo): string[] {
  const pending = pendingChangesets(repo);
  if (pending.length === 0) return [];
  const names = workspacePackageNames(repo);
  const problems: string[] = [];
  for (const file of pending) {
    for (const name of parseChangesetPackages(
      repo.read(`.changeset/${file}`) ?? "",
    )) {
      if (!names.has(name)) {
        problems.push(
          `.changeset/${file} names ${name}, which is not a workspace package`,
        );
      }
    }
  }
  return problems;
}

export const RELEASE_CATEGORIES = [
  "new",
  "performance",
  "behaviour",
  "fix",
  "internal",
] as const;
export type ReleaseCategory = (typeof RELEASE_CATEGORIES)[number];

const RELEASE_FLAGS = ["highlight"] as const;
const MARKER_SHAPE = "<!-- release: <category>[, highlight] -->";
const MARKER_LINE = /^<!--\s*release:([^>]*?)\s*-->$/;
const TITLE = /^\*\*([^*]+\.)\*\*(?:\s+([\s\S]*))?$/;

/** One release-notes entry, read from a changeset body. */
export type ChangesetEntry = Readonly<{
  file: string;
  category: ReleaseCategory;
  highlight: boolean;
  /** Bold title, with its closing period. */
  title: string;
  /** The rest of the first paragraph. */
  text: string;
}>;

function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** The body of a changeset: everything after its front matter. */
function changesetBody(markdown: string): string {
  return markdown.replace(/^---\r?\n[\s\S]*?\r?\n---[ \t]*(?:\r?\n|$)/, "");
}

/**
 * Reads the release marker and notes entry of one changeset. Every problem
 * names the file and says how to fix it.
 */
export function parseChangesetEntry(
  file: string,
  markdown: string,
): { entry?: ChangesetEntry; problems: string[] } {
  const where = `.changeset/${file}`;
  const lines = changesetBody(markdown).split(/\r?\n/);
  const markerAt = lines.findIndex((line) => line.trim() !== "");
  const marker = markerAt === -1 ? "" : lines[markerAt].trim();
  const match = MARKER_LINE.exec(marker);
  if (!match) {
    const problem = marker.startsWith("<!--")
      ? `${where} has a malformed release marker '${marker}'`
      : `${where} has no release marker on the first line of its body`;
    return { problems: [`${problem}; expected ${MARKER_SHAPE}`] };
  }
  const problems: string[] = [];
  const [category = "", ...flags] = match[1].split(",").map((p) => p.trim());
  if (!(RELEASE_CATEGORIES as readonly string[]).includes(category)) {
    problems.push(
      `${where} has release category '${category}'; use one of ${RELEASE_CATEGORIES.join(", ")}`,
    );
  }
  for (const flag of flags) {
    if (!(RELEASE_FLAGS as readonly string[]).includes(flag)) {
      problems.push(
        `${where} has release flag '${flag}'; the only flag is ${RELEASE_FLAGS.join(", ")}`,
      );
    }
  }
  const paragraph: string[] = [];
  for (const line of lines.slice(markerAt + 1)) {
    if (line.trim() === "") {
      if (paragraph.length > 0) break;
      continue;
    }
    paragraph.push(line.trim());
  }
  const title = TITLE.exec(stripClaimLinks(paragraph.join(" ")).trim());
  if (!title) {
    problems.push(
      `${where} must follow its release marker with a paragraph that opens with a bold title ending in a period, such as '**Smaller search answers.** What the user notices.'`,
    );
  }
  const text = title?.[2]?.trim() ?? "";
  if (category === "performance" && title && !/\d/.test(text)) {
    problems.push(
      `${where} is a performance entry without a measured number; state at least one in its first paragraph, with what it was measured on, such as '22 to 35% smaller (benchmark, 27 runs)'`,
    );
  }
  if (problems.length > 0 || !title) return { problems };
  return {
    problems,
    entry: {
      file,
      category: category as ReleaseCategory,
      highlight: flags.includes("highlight"),
      title: title[1],
      text,
    },
  };
}

/** Marker and entry problems of every pending changeset. */
export function changesetReleaseProblems(repo: RepoIo): string[] {
  return pendingChangesets(repo).flatMap(
    (file) =>
      parseChangesetEntry(file, repo.read(`.changeset/${file}`) ?? "").problems,
  );
}

/** The entries of `files`, in file-name order; throws on any problem. */
function readChangesetEntries(
  repo: RepoIo,
  files: readonly string[],
): ChangesetEntry[] {
  const entries: ChangesetEntry[] = [];
  const problems: string[] = [];
  for (const file of files) {
    const parsed = parseChangesetEntry(
      file,
      repo.read(`.changeset/${file}`) ?? "",
    );
    problems.push(...parsed.problems);
    if (parsed.entry) entries.push(parsed.entry);
  }
  if (problems.length > 0) {
    throw new Error(`Cannot build release notes:\n${problems.join("\n")}`);
  }
  return entries;
}

const NOTE_SECTIONS: readonly (readonly [ReleaseCategory, string])[] = [
  ["new", "New"],
  ["performance", "Performance"],
  ["behaviour", "Behaviour changes"],
  ["fix", "Fixes"],
];

function bullet(entry: ChangesetEntry): string {
  return `- **${entry.title}**${entry.text ? ` ${entry.text}` : ""}`;
}

/**
 * Draft release notes: highlighted entries first, then New, Performance,
 * Behaviour changes and Fixes, then one line naming the internal entries.
 * Empty sections are left out; entries follow file-name order.
 */
export function buildDraftNotes(entries: readonly ChangesetEntry[]): string {
  const sorted = [...entries].sort((a, b) => compareText(a.file, b.file));
  const blocks: string[] = [];
  const section = (heading: string, items: readonly ChangesetEntry[]) => {
    if (items.length > 0) {
      blocks.push(`## ${heading}\n\n${items.map(bullet).join("\n")}`);
    }
  };
  section(
    "Highlights",
    sorted.filter((entry) => entry.highlight),
  );
  for (const [category, heading] of NOTE_SECTIONS) {
    section(
      heading,
      sorted.filter((e) => !e.highlight && e.category === category),
    );
  }
  const internal = sorted.filter(
    (e) => !e.highlight && e.category === "internal",
  );
  if (internal.length > 0) {
    const titles = internal.map((e) => e.title.replace(/\.$/, ""));
    blocks.push(`Also in this release: ${titles.join(", ")}.`);
  }
  return blocks.length > 0 ? `${blocks.join("\n\n")}\n` : "";
}

/** The file `prepare` commits: the draft under a note that it is one. */
function draftNotesFile(
  release: string,
  entries: readonly ChangesetEntry[],
): string {
  return `<!-- Draft release notes for Kibi ${release}, generated from the pending changesets by 'bun run version-packages'. Edit this file in the release pull request: it is the start of the kibi@${release} GitHub release. -->\n\n${buildDraftNotes(entries)}`;
}

/** Draft notes from the pending changesets, for `draft-notes`. */
export function pendingDraftNotes(repo: RepoIo): string {
  return buildDraftNotes(
    readChangesetEntries(
      repo,
      pendingChangesets(repo).filter((file) => file !== CARRIER_CHANGESET),
    ),
  );
}

/** Problems that make the committed manifest disagree with the tree. */
export function checkRelease(repo: RepoIo): string[] {
  const problems: string[] = [];
  let manifest: ReleaseManifest | undefined;
  try {
    manifest = readManifest(repo);
  } catch (error) {
    return [(error as Error).message];
  }
  if (!manifest) return [`${RELEASE_MANIFEST_PATH} is missing`];
  let history: ReleaseManifest[] = [];
  let historyValid = false;
  try {
    history = readHistory(repo);
    historyValid = true;
  } catch (error) {
    problems.push((error as Error).message);
  }
  const pendingPackages = new Set(
    pendingChangesets(repo).flatMap((file) =>
      parseChangesetPackages(repo.read(`.changeset/${file}`) ?? ""),
    ),
  );
  const packages = packageVersions(repo);
  for (const [name, version] of Object.entries(packages)) {
    const listed = manifest.packages[name];
    if (listed === undefined) {
      const everReleased =
        historyValid && history.some((h) => name in h.packages);
      if (!everReleased && pendingPackages.has(name)) continue;
      problems.push(
        `${name}@${version} is not listed in Kibi ${manifest.release}`,
      );
    } else if (listed !== version) {
      problems.push(
        `${name} is ${version} but Kibi ${manifest.release} lists ${listed}`,
      );
    }
  }
  for (const name of Object.keys(manifest.packages)) {
    if (!(name in packages)) {
      problems.push(
        `Kibi ${manifest.release} lists ${name}, which is not a publishable package`,
      );
    }
  }
  problems.push(...changesetNameProblems(repo));
  problems.push(...changesetReleaseProblems(repo));
  problems.push(...checkChangesetClaims(repo).problems);
  const latest = history[0];
  if (!latest || serializeManifest(latest) !== serializeManifest(manifest)) {
    problems.push(
      `${RELEASE_HISTORY_PATH} must start with the entry in ${RELEASE_MANIFEST_PATH}`,
    );
  }
  for (let i = 1; i < history.length; i++) {
    const newer = history[i - 1].release.split(".").map(Number);
    const older = history[i].release.split(".").map(Number);
    const ordered =
      newer[0] * 12 + newer[1] > older[0] * 12 + older[1] ||
      (newer[0] === older[0] && newer[1] === older[1] && newer[2] > older[2]);
    if (!ordered) {
      problems.push(
        `${RELEASE_HISTORY_PATH} is not newest first at ${history[i - 1].release}, ${history[i].release}`,
      );
    }
  }
  return problems;
}

/**
 * Markdown body for the `kibi@<release>` GitHub release: the edited notes in
 * `releases/notes/<release>.md` when the release has them, then the exact
 * package set.
 */
export function releaseNotes(
  manifest: ReleaseManifest,
  written?: string,
): string {
  const head = written?.replace(/^\s*<!--[\s\S]*?-->\s*/, "").trim();
  return `${head ? `${head}\n\n` : ""}${packageTable(manifest)}`;
}

function packageTable(manifest: ReleaseManifest): string {
  const rows = Object.entries(manifest.packages).map(
    ([name, version]) => `| \`${name}\` | ${version} |`,
  );
  const { kbSchema, operationProtocol, pluginApi } = manifest.compatibility;
  return [
    `Kibi ${manifest.release} (${manifest.date}) is this exact package set:`,
    "",
    "| Package | Version |",
    "| --- | --- |",
    ...rows,
    "",
    "Compatibility:",
    "",
    `- KB schema ${kbSchema.current} (\`kibi migrate\` upgrades from schema ${kbSchema.migratesFrom})`,
    `- Operation result protocol ${operationProtocol}`,
    `- Plugin API \`${pluginApi}\``,
    "",
    "`release.json` (attached) is the machine-readable manifest; `kibi doctor` checks an install against it.",
    "",
  ].join("\n");
}

export function releaseDate(env: NodeJS.ProcessEnv = process.env): Date {
  const override = env.KIBI_RELEASE_DATE;
  if (override === undefined || override === "") return new Date();
  const date = new Date(`${override}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) {
    throw new Error(`KIBI_RELEASE_DATE must be YYYY-MM-DD, got '${override}'`);
  }
  return date;
}

export function main(
  argv: readonly string[],
  repo: RepoIo = fsRepo(join(import.meta.dir, "..")),
  env: NodeJS.ProcessEnv = process.env,
): number {
  const command = argv[0];
  switch (command) {
    case "prepare": {
      if (repo.isShallow?.() === true) {
        console.error(SHALLOW_CLONE_MESSAGE);
        return 1;
      }
      const result = prepareRelease(repo, releaseDate(env));
      if (result.action === "none") {
        console.log("No pending changesets; no Kibi release to prepare.");
      } else if (result.action === "added-carrier") {
        console.log(
          `Kibi ${result.release}: added .changeset/${CARRIER_CHANGESET} so ${CARRIER_PACKAGE} ships the release manifest.`,
        );
      } else {
        console.log(
          `Kibi ${result.release}: ${CARRIER_PACKAGE} is already bumped.`,
        );
      }
      if (result.draft) {
        console.log(
          `Kibi ${result.release}: wrote draft release notes to ${result.draft}; edit them in the release pull request.`,
        );
      }
      return 0;
    }
    case "write": {
      const result = writeRelease(repo, releaseDate(env));
      console.log(
        result.action === "released"
          ? `Wrote Kibi ${result.manifest.release} to ${RELEASE_MANIFEST_PATH} and ${RELEASE_HISTORY_PATH}.`
          : `No package versions changed; Kibi ${result.manifest.release} stays current.`,
      );
      return 0;
    }
    case "check": {
      const problems = checkRelease(repo);
      if (problems.length === 0) {
        console.log(
          `Kibi release manifest is current (${readManifest(repo)?.release}).`,
        );
        return 0;
      }
      for (const problem of problems) console.error(`✗ ${problem}`);
      console.error(
        "Package versions change only through 'bun run version-packages', which rewrites the release manifest.",
      );
      return 1;
    }
    case "notes": {
      const manifest = readManifest(repo);
      if (!manifest) throw new Error(`${RELEASE_MANIFEST_PATH} is missing`);
      process.stdout.write(
        releaseNotes(
          manifest,
          repo.read(`${RELEASE_NOTES_DIR}/${manifest.release}.md`),
        ),
      );
      return 0;
    }
    case "draft-notes": {
      const problems = changesetReleaseProblems(repo);
      if (problems.length > 0) {
        for (const problem of problems) console.error(`✗ ${problem}`);
        return 1;
      }
      process.stdout.write(pendingDraftNotes(repo));
      return 0;
    }
    case "version": {
      const manifest = readManifest(repo);
      if (!manifest) throw new Error(`${RELEASE_MANIFEST_PATH} is missing`);
      console.log(manifest.release);
      return 0;
    }
    default:
      console.error(
        "Usage: bun run scripts/kibi-release.ts <prepare|write|check|notes|draft-notes|version>",
      );
      return 2;
  }
}

if (import.meta.main) {
  process.exit(main(process.argv.slice(2)));
}
