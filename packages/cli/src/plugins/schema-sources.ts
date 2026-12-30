/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

/**
 * How a proof reads a SQL schema: the SQL plugin runs the migrations of one
 * `kibi.schemas` entry, and the tables of the database it built are what is
 * read. Kibi reads no SQL itself. Only a release-qualified plugin is imported,
 * because what it reads is evidence.
 */

import { createHash } from "node:crypto";
import { lstatSync, readFileSync, realpathSync, statSync } from "node:fs";
import path, { relative, sep } from "node:path";
import { isDeepStrictEqual } from "node:util";
import {
  type ProjectKibiConfig,
  type ProjectSchemaConfig,
  SCHEMA_OBJECTS_CAPABILITY_ID,
  type SchemaDeleteActionV1,
  type SchemaObjectV1,
  type SchemaObjectsV1,
  type SchemaSnapshotResultV1,
  type SchemaTableRefV1,
  validateSchemaSnapshotResult,
} from "@getkibi/plugin-sdk";
import fg from "fast-glob";
import type {
  SourceCodeEvaluation,
  SourceEntity,
} from "../public/proof-sources.js";
import { devInstallCommand } from "../utils/package-manager.js";
import {
  APPROVED_SCHEMA_READERS,
  type ApprovedSourceAnalyzer,
} from "./approved-source-analyzers.js";
import { loadPluginPackage } from "./load-plugin.js";
import { verifyApprovedSourceAnalyzer } from "./maintenance-source-analysis.js";
import { readProjectKibiConfig, servesKbDependency } from "./project-config.js";
import { resolveProjectLocalPackage } from "./resolve-package.js";

/** The files of the workspace that match `patterns`, without the excluded. */
type MatchFiles = (
  patterns: readonly string[],
  exclude?: readonly string[],
) => readonly string[];

/** The plugin that reads SQL schemas. */
const SCHEMA_PLUGIN_PACKAGE = "@getkibi/plugin-sql";

const PLUGIN_ROW = JSON.stringify({
  package: SCHEMA_PLUGIN_PACKAGE,
  capabilities: { [SCHEMA_OBJECTS_CAPABILITY_ID]: { mode: "augment" } },
});

/** The release-qualified closures; replaceable so tests can qualify a stub. */
export const schemaReaderApprovals: {
  current: readonly ApprovedSourceAnalyzer[];
} = { current: APPROVED_SCHEMA_READERS };

/** The activated plugin that may read schemas, checked but not imported. */
type QualifiedSchemaReader = Readonly<{
  package: string;
  version: string;
  /** Changes with any byte of the plugin or its runtime. */
  fingerprint: string;
}>;

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

const DEFAULT_IGNORE = ["**/node_modules/**", "**/.git/**", "**/.kb/**"];
const SQL_FILE = "*.[sS][qQ][lL]";
/** How many patterns of unaccounted files one refusal lists. */
const NAMED_PATTERNS = 10;
const UTF8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });

/** The plugin spec this Kibi release qualified. */
function qualifiedSpec(): string {
  const version = schemaReaderApprovals.current.find(
    (item) => item.packageName === SCHEMA_PLUGIN_PACKAGE,
  )?.version;
  return `${SCHEMA_PLUGIN_PACKAGE}${version === undefined ? "" : `@${version}`}`;
}

/** How to get the plugin this Kibi release qualified. */
function installCommand(workspaceRoot: string): string {
  return devInstallCommand(workspaceRoot, [qualifiedSpec()]);
}

/** The verified closures of this process, with what each file looked like. */
const verified = new WeakMap<
  ApprovedSourceAnalyzer,
  Map<string, { fingerprint: string; files: [string, string][] }>
>();

/** What changes when a file is written again. */
function stamp(file: string): string {
  // A file that is gone throws, which refuses the reader like a changed one.
  const { size, mtimeMs } = statSync(file);
  return `${size}:${mtimeMs}`;
}

/**
 * The fingerprint of an installed closure. A freshness check hashes it once a
 * process and then trusts sizes and times; `recheck` hashes every byte again,
 * as a read does before the plugin runs.
 */
function closureFingerprint(
  root: string,
  approval: ApprovedSourceAnalyzer,
  recheck: boolean,
): string {
  const roots = verified.get(approval) ?? new Map();
  verified.set(approval, roots);
  const known = roots.get(root);
  if (
    !recheck &&
    known?.files.every(([file, was]: [string, string]) => stamp(file) === was)
  )
    return known.fingerprint;
  const files: [string, string][] = [];
  const fingerprint = verifyApprovedSourceAnalyzer(root, approval, (file) =>
    files.push([file, stamp(file)]),
  );
  roots.set(root, { fingerprint, files });
  return fingerprint;
}

/**
 * The activated reader as a KB dependency's settings declare it: nothing of the
 * dependency is loaded, or need be installed, to compare its receipts with what
 * this release qualified.
 */
function declaredSchemaReader(
  config: ProjectKibiConfig,
): QualifiedSchemaReader | { problem: string } {
  const approval = schemaReaderApprovals.current.find((item) =>
    config.plugins?.some(
      (row) =>
        row.package === item.packageName &&
        row.capabilities[SCHEMA_OBJECTS_CAPABILITY_ID],
    ),
  );
  // rationale: equivalent, only the presence of a problem is read here.
  // Stryker disable next-line StringLiteral
  if (!approval) return { problem: "no release-qualified reader declared" };
  return {
    package: approval.packageName,
    version: approval.version,
    fingerprint: createHash("sha256")
      .update(JSON.stringify(approval))
      .digest("hex"),
  };
}

/**
 * The plugin activated for kibi.schema-objects.v1 whose installed bytes match
 * a release-qualified closure, or why there is none. A proof is evidence, so
 * an unqualified or modified plugin is never imported.
 */
function qualifiedSchemaReader(
  workspaceRoot: string,
  config: ProjectKibiConfig,
  recheck: boolean,
): QualifiedSchemaReader | { problem: string } {
  const active = (config.plugins ?? []).filter(
    (entry) => entry.capabilities[SCHEMA_OBJECTS_CAPABILITY_ID],
  );
  if (active.length === 0)
    return {
      problem: `format sql runs the migrations through the SQL plugin, which is not active here: run \`${installCommand(workspaceRoot)}\` and add ${PLUGIN_ROW} to package.json#kibi.plugins`,
    };
  const problems: string[] = [];
  let changed = "its copy in node_modules";
  let reinstall = false;
  for (const { package: name } of active) {
    try {
      const approval = schemaReaderApprovals.current.find(
        (item) => item.packageName === name,
      );
      if (!approval)
        throw new Error(`${name} is not a release-qualified schema reader`);
      const resolved = resolveProjectLocalPackage(workspaceRoot, name);
      if (resolved.packageJson.version === approval.version) reinstall = true;
      const entryRelative = relative(resolved.packageRoot, resolved.entryPath)
        .split(sep)
        .join("/");
      if (!approval.files[entryRelative])
        throw new Error(
          `${name}'s entrypoint is outside its qualified closure`,
        );
      return {
        package: name,
        version: approval.version,
        fingerprint: closureFingerprint(
          resolved.packageRoot,
          approval,
          recheck,
        ),
      };
    } catch (error) {
      if (error instanceof Error && "folder" in error) {
        const { packageName, folder, file } = error as unknown as Record<
          string,
          string
        >;
        problems.push(
          `${file} of ${packageName} differs from the qualified bytes`,
        );
        changed = relative(realpathSync(workspaceRoot), folder as string)
          .split(sep)
          .join("/");
      } else problems.push(message(error));
    }
  }
  const action = reinstall
    ? `reinstall ${qualifiedSpec()} cleanly (remove ${changed}, then run \`${installCommand(workspaceRoot)}\`)`
    : `run \`${installCommand(workspaceRoot)}\``;
  const row = active.some((entry) => entry.package === SCHEMA_PLUGIN_PACKAGE)
    ? ""
    : ` and add ${PLUGIN_ROW} to package.json#kibi.plugins`;
  return {
    problem: `no release-qualified SQL schema reader is installed (${problems.join("; ")}): ${action}${row}`,
  };
}

/** Import a reader that `qualifiedSchemaReader` accepted. */
async function loadSchemaReader(
  workspaceRoot: string,
  reader: QualifiedSchemaReader,
): Promise<SchemaObjectsV1> {
  const loaded = await loadPluginPackage(workspaceRoot, reader.package);
  const schemaObjects = loaded.plugin.capabilities.schemaObjects;
  if (schemaObjects === undefined)
    throw new Error(
      `${reader.package} ${loaded.plugin.version} reads no schema objects`,
    );
  return schemaObjects;
}

type SchemaEntry = Readonly<{
  entry: ProjectSchemaConfig;
  /** The files the entry runs, in the order it runs them. */
  files: readonly string[];
}>;

/**
 * Escape glob metacharacters without backslashes (`kibi.schemas` forbids `\`):
 * `[x]` matches literal `x` on every OS, and `@(!)` matches literal `!`
 * (since `[!]` is an empty negated class in picomatch and leading `!` negates).
 */
function escapeGlob(value: string): string {
  return value.replace(/[*?[\]{}()@+|]/g, "[$&]").replaceAll("!", "@(!)");
}

/** A pattern and the files it matches, which is all it matches. */
type Described = Readonly<{ pattern: string; files: readonly string[] }>;

function inFolder(folder: string, leaf: string): string {
  return folder === "." ? leaf : `${escapeGlob(folder)}/${leaf}`;
}

/** Items of `values` under the same key, in the order first seen. */
function grouped<T>(values: readonly T[], key: (value: T) => string): T[][] {
  const groups = new Map<string, T[]>();
  for (const value of values)
    groups.set(key(value), [...(groups.get(key(value)) ?? []), value]);
  return [...groups.values()];
}

/**
 * Patterns that match exactly the files `left`: one for a folder whose .sql
 * files are all among them, else one for those that end alike, else the file's
 * name; folders beside each other share one where it takes in nothing else.
 * `matching` is what a pattern takes in. A file no pattern can name is
 * returned apart.
 */
function describeFiles(
  left: readonly string[],
  matching: (pattern: string) => readonly string[],
): { described: Described[]; unwritable: string[] } {
  const exact = (pattern: string, files: readonly string[]) =>
    !pattern.includes("\\") &&
    isDeepStrictEqual(new Set(matching(pattern)), new Set(files));
  const unwritable: string[] = [];
  type Item = Described & { folder: string; leaf: string };
  const items: Item[] = [];
  const add = (folder: string, leaf: string, files: readonly string[]) => {
    const pattern = inFolder(folder, leaf);
    if (!exact(pattern, files)) return false;
    items.push({ pattern, files, folder, leaf });
    return true;
  };
  for (const held of grouped(left, (file) => path.posix.dirname(file))) {
    const folder = path.posix.dirname(held[0] as string);
    const every = held.every((file) => file.endsWith(".sql"))
      ? "*.sql"
      : SQL_FILE;
    if (add(folder, every, held)) continue;
    const ending = (file: string) => {
      const name = path.posix.basename(file);
      return name.slice(name.indexOf(".", 1));
    };
    for (const alike of grouped(held, ending)) {
      const leaf = `*${escapeGlob(ending(alike[0] as string))}`;
      if (alike.length > 1 && add(folder, leaf, alike)) continue;
      for (const file of alike)
        if (!add(folder, escapeGlob(path.posix.basename(file)), [file]))
          unwritable.push(file);
    }
  }
  // Folders share a pattern only as numbered folders of one kind: "mysql" and
  // "postgres" side by side may be two databases.
  const beside = (item: Item) => {
    const name = path.posix.basename(item.folder);
    return JSON.stringify([
      path.posix.dirname(item.folder),
      item.leaf,
      /^\d/.test(name) ? null : name.replace(/\d+/g, "0"),
    ]);
  };
  const described = grouped(items, beside).flatMap((group): Described[] => {
    const [first] = group as [Item];
    const files = group.flatMap((item) => item.files);
    const pattern = inFolder(
      path.posix.dirname(first.folder),
      `*/${first.leaf}`,
    );
    return group.length > 1 && exact(pattern, files)
      ? [{ pattern, files }]
      : group;
  });
  return { described, unwritable };
}

/** The links among what `patterns` match that lead nowhere. */
function danglingLinks(
  workspaceRoot: string,
  patterns: readonly string[],
  exclude: readonly string[] | undefined,
): string[] {
  return fg
    .sync([...patterns], {
      cwd: workspaceRoot,
      ignore:
        exclude === undefined
          ? DEFAULT_IGNORE
          : [...DEFAULT_IGNORE, ...exclude],
      dot: true,
      onlyFiles: false,
      followSymbolicLinks: false,
    })
    .filter(
      (file) =>
        !statSync(path.join(workspaceRoot, file), { throwIfNoEntry: false }),
    );
}

function inspectSymlink(
  workspaceRoot: string,
  rel: string,
): string | undefined {
  const full = path.join(workspaceRoot, rel);
  if (!lstatSync(full).isSymbolicLink()) return undefined;
  try {
    return statSync(full).isDirectory()
      ? `symbolic link to directory ${rel} is not followed: if no migration is behind it, add ${JSON.stringify(escapeGlob(rel))} to the entry's "exclude"`
      : undefined;
  } catch {
    return `dangling symbolic link ${rel}`;
  }
}

/**
 * Refuse any symlinked directory or dangling symlink encountered while
 * expanding `patterns` (respecting `exclude`), so migrations behind a skipped
 * link are never silently omitted.
 */
function findBrokenLink(
  workspaceRoot: string,
  patterns: readonly string[],
  exclude?: readonly string[],
): string | undefined {
  const ignore =
    exclude === undefined ? DEFAULT_IGNORE : [...DEFAULT_IGNORE, ...exclude];
  for (const pattern of patterns) {
    const segments = pattern.split("/");
    for (const sub of segments.map((_, i) =>
      segments.slice(0, i + 1).join("/"),
    )) {
      const entries = fg.sync([sub], {
        cwd: workspaceRoot,
        ignore,
        dot: true,
        onlyFiles: false,
        followSymbolicLinks: false,
      });
      for (const entry of entries) {
        const problem = inspectSymlink(workspaceRoot, entry);
        if (problem !== undefined) return problem;
      }
    }
  }
  return undefined;
}

function count(number: number, noun: string): string {
  return `${number} ${noun}${number === 1 ? "" : "s"}`;
}

/**
 * Why no SQL proof is read while some .sql file of the workspace is neither run
 * by a `kibi.schemas` entry nor named in an "exclude": it may be a migration,
 * and a schema built without it is another schema. The files are described,
 * and which entry or "exclude" they belong in is left to who reads them.
 */
function unaccountedProblem(
  workspaceRoot: string,
  entries: readonly Readonly<{
    entry: ProjectSchemaConfig;
    files: readonly string[];
  }>[],
  match: MatchFiles,
  wanted: readonly string[],
): string | undefined {
  // A link that leads nowhere is a migration that is not there to run.
  const find: MatchFiles = (patterns, exclude) => [
    ...match(patterns, exclude),
    ...danglingLinks(workspaceRoot, patterns, exclude),
  ];
  // A claimed file no entry runs is unaccounted for, whatever it is called.
  const all = [`**/${SQL_FILE}`, ...wanted.map(escapeGlob)];
  const every = find(all, undefined);
  const accounted = new Set(entries.flatMap(({ files }) => files));
  for (const { entry } of entries) {
    const kept = new Set(find(all, entry.exclude));
    for (const file of every) if (!kept.has(file)) accounted.add(file);
  }
  const left = every.filter((file) => !accounted.has(file));
  if (left.length === 0) return undefined;
  const dangling = left
    .map((file) => inspectSymlink(workspaceRoot, file))
    .find((problem) => problem !== undefined);
  if (dangling !== undefined) return dangling;
  const { described, unwritable } = describeFiles(left, (pattern) =>
    find([pattern], undefined),
  );
  const named = described
    .slice(0, NAMED_PATTERNS)
    .map(
      ({ pattern, files }) =>
        `${JSON.stringify(pattern)} (${count(files.length, "file")}, such as ${files[0]})`,
    );
  const rest = described.slice(NAMED_PATTERNS);
  if (rest.length > 0)
    named.push(
      `and ${count(rest.length, "more pattern")} with ${count(rest.flatMap(({ files }) => files).length, "file")}`,
    );
  if (unwritable.length > 0)
    named.push(
      `no pattern can name ${unwritable.join(", ")}: rename ${unwritable.length === 1 ? "it" : "them"}`,
    );
  const only = described[0] as Described;
  const ready =
    entries.length === 0 &&
    described.length === 1 &&
    unwritable.length === 0 &&
    new Set(only.files.map((file) => path.posix.dirname(file))).size === 1;
  const advice = ready
    ? `If these are your migrations, add {"files":${JSON.stringify([only.pattern])},"dialect":"postgresql"} to package.json#kibi.schemas, with "sqlite" as the dialect of SQLite migrations; if they never run, name them in an entry's "exclude".`
    : `Look at the files and choose, Kibi cannot tell: each pattern goes in "files" of the entry for its database, or in an entry's "exclude" if those files never run. An entry is one database, so files of different databases go in different entries.`;
  const narrow =
    new Set(wanted.map((file) => path.posix.dirname(file))).size > 1
      ? ` If the claim's files belong to different databases, narrow its "files" to one of them.`
      : "";
  return `format sql is refused while .sql files of the workspace are neither run by an entry of package.json#kibi.schemas nor named in an "exclude": ${named.join("; ")}. ${advice}${narrow}`;
}

/** Why a pattern of `entry` does not take in the files it means. */
function patternProblem(
  workspaceRoot: string,
  entry: ProjectSchemaConfig,
  match: MatchFiles,
): string | undefined {
  const broken = findBrokenLink(workspaceRoot, entry.files, entry.exclude);
  if (broken !== undefined) return broken;
  const empty = entry.files.find(
    (pattern) => match([pattern], undefined).length === 0,
  );
  return empty === undefined
    ? undefined
    : `pattern ${JSON.stringify(empty)} in package.json#kibi.schemas matches no file`;
}

/**
 * Two of `files`, run in this order, whose numbers say the other order: the
 * first segment in which their paths differ starts with a number in both.
 */
function outOfOrder(
  files: readonly string[],
): readonly [string, string] | undefined {
  const latest = new Map<string, { number: bigint; file: string }>();
  for (const file of files) {
    const segments = file.split("/");
    for (const [at, segment] of segments.entries()) {
      const digits = /^\d+/.exec(segment)?.[0];
      if (digits === undefined) continue;
      const under = segments.slice(0, at).join("/");
      const last = latest.get(under);
      const number = BigInt(digits);
      if (last && number < last.number) return [last.file, file];
      latest.set(under, { number, file });
    }
  }
  return undefined;
}

/** `file` as a pattern of the numbers as wide as its own. */
function widthPattern(file: string): string {
  const segments = file.split("/");
  const parts = segments.map((segment, at) => {
    const leaf = at === segments.length - 1;
    const sql = segment.endsWith(".sql") ? "sql" : "[sS][qQ][lL]";
    const numbered = /^(\d+)(.*)/.exec(segment);
    if (numbered === null) return leaf ? `*.${sql}` : escapeGlob(segment);
    const [, digits, rest] = numbered as unknown as [string, string, string];
    const number = "[0-9]".repeat(digits.length);
    if (leaf)
      return rest === ".sql" ? `${number}.sql` : `${number}[!0-9]*${sql}`;
    return rest === "" ? number : `${number}[!0-9]*`;
  });
  return parts.join("/");
}

/**
 * Patterns that together match what `matched` holds, the one with the smallest
 * number first, so that listed in "files" they run `matched` in number order.
 * None when the widths of the numbers cannot set that order.
 */
function orderPatterns(
  matched: readonly string[],
  take: (pattern: string) => readonly string[],
): string[] | undefined {
  const found = new Set(
    [...matched]
      .sort((left, right) =>
        left.localeCompare(right, undefined, { numeric: true }),
      )
      .map(widthPattern),
  );
  // "[0-9][!0-9]*sql" takes in what "[0-9].sql" names.
  const patterns = [...found].filter(
    (pattern) => !found.has(`${pattern.slice(0, -4)}[!0-9]*sql`),
  );
  const taken = new Set(patterns.flatMap((pattern) => take(pattern)));
  return isDeepStrictEqual(taken, new Set(matched)) &&
    outOfOrder([...taken]) === undefined
    ? patterns
    : undefined;
}

/**
 * The files `entry` runs: in the order of its "files" patterns, each pattern's
 * matches in path order, a file at its first place. Within one pattern, path
 * order that reads two numbers backwards is refused: it is rarely meant, and
 * patterns can say which order is.
 */
function runOrder(
  entry: ProjectSchemaConfig,
  match: MatchFiles,
): { files: string[] } | { problem: string } {
  const placed = new Set<string>();
  const take = (pattern: string) => match([pattern], entry.exclude);
  for (const pattern of entry.files) {
    const matched = take(pattern);
    const added = matched.filter((file) => !placed.has(file));
    const clash = outOfOrder(added);
    if (clash) {
      const patterns = orderPatterns(matched, take);
      const way = patterns
        ? `In "files", replace it with ${JSON.stringify(patterns)}, in that order.`
        : `Pad the numbers to one width, or name the files in "files" one by one in the order they run.`;
      return {
        problem: `pattern ${JSON.stringify(pattern)} in package.json#kibi.schemas runs ${clash[0]} before ${clash[1]}: files run in the order of the "files" patterns and, within one pattern, in path order, which here is not the order of their numbers. ${way} Where a migration tool reads those numbers, the SQL plugin also refuses a path order the tool would not follow: pad them then.`,
      };
    }
    for (const file of added) placed.add(file);
  }
  return { files: [...placed] };
}

/**
 * The one `kibi.schemas` entry that lists every file of `wanted`, or why there
 * is none. A file the entry excludes is left out on purpose. The whole entry is
 * read: a part of the migrations builds another schema than the database has.
 */
function coveringSchemaEntry(
  workspaceRoot: string,
  config: ProjectKibiConfig,
  wanted: readonly string[],
  match: MatchFiles,
): SchemaEntry | { problem: string } {
  const entries = (config.schemas ?? []).map((entry) => ({
    entry,
    listed: new Set(match(entry.files, undefined)),
    files: match(entry.files, entry.exclude),
  }));
  const covering = entries.filter(
    ({ listed, files }) =>
      wanted.every((file) => listed.has(file)) &&
      wanted.some((file) => files.includes(file)),
  );
  const [only, ...others] = covering;
  if (others.length > 0)
    return {
      problem: `${covering.length} entries of package.json#kibi.schemas run these files: narrow the claim's "files" to files that only one of them runs, or add to them a file that only the meant entry runs; entries of one database are narrowed by their patterns or "exclude" lists until one covers them`,
    };
  // The entries that are to be read for these files, or widened to them.
  const meant = only
    ? [only]
    : entries.filter(({ files }) =>
        wanted.some((file) => files.includes(file)),
      );
  for (const { entry } of meant) {
    const problem = patternProblem(workspaceRoot, entry, match);
    if (problem !== undefined) return { problem };
  }
  const outside = wanted.find(
    (file) => !entries.some(({ files }) => files.includes(file)),
  );
  const unrun =
    only === undefined && outside !== undefined
      ? `no entry of package.json#kibi.schemas runs ${outside}`
      : undefined;
  const unaccounted = unaccountedProblem(workspaceRoot, entries, match, wanted);
  if (unaccounted !== undefined)
    return {
      problem: unrun === undefined ? unaccounted : `${unrun}; ${unaccounted}`,
    };
  if (only) {
    const run = runOrder(only.entry, match);
    return "problem" in run ? run : { entry: only.entry, files: run.files };
  }
  return {
    problem: unrun
      ? `${unrun}, and an "exclude" names it: name in the claim's "files" migrations that an entry runs, or take it out of that "exclude"`
      : `no single entry of package.json#kibi.schemas runs all these files: narrow the claim's "files" to the migrations of one database, and give each database its own entry`,
  };
}

/** The plugin and the entry a read of `wanted` needs, each or why not. */
function schemaSources(
  workspaceRoot: string,
  wanted: readonly string[],
  match: MatchFiles,
  purpose: "read" | "compare",
): {
  reader: QualifiedSchemaReader | { problem: string };
  found: SchemaEntry | { problem: string };
} {
  const dependency = purpose === "compare" && servesKbDependency();
  let config: ProjectKibiConfig;
  try {
    config = readProjectKibiConfig(workspaceRoot, { asData: dependency });
  } catch (error) {
    const problem = { problem: message(error) };
    return { reader: problem, found: problem };
  }
  return {
    reader: dependency
      ? declaredSchemaReader(config)
      : qualifiedSchemaReader(workspaceRoot, config, purpose === "read"),
    found: coveringSchemaEntry(workspaceRoot, config, wanted, match),
  };
}

/**
 * What a read of `wanted` depends on besides those files: the migrations its
 * entry runs, the entry and the plugin. A part that cannot be resolved has no
 * text, so a receipt over it cannot pass as current.
 */
export function schemaDependencies(
  workspaceRoot: string,
  wanted: readonly string[],
  match: MatchFiles,
): { files: readonly string[]; entry?: string; reader?: string } {
  const { reader, found } = schemaSources(
    workspaceRoot,
    wanted,
    match,
    "compare",
  );
  return {
    files: "problem" in found ? [] : found.files,
    ...("problem" in found
      ? {}
      : { entry: JSON.stringify([found.entry, found.files]) }),
    ...("problem" in reader ? {} : { reader: JSON.stringify(reader) }),
  };
}

/**
 * The longest one read of a schema may run: hundreds of migrations take about
 * a minute, and a CI runner is slower than a developer's machine.
 */
export const SCHEMA_READ_TIMEOUT_MS = 300_000;

/** A name, quoted only when it would be read as more than one part. */
function part(name: string): string {
  return /[.(), "]|->/.test(name) ? `"${name.replaceAll('"', '""')}"` : name;
}

function tableName({ schema, name }: SchemaTableRefV1): string {
  return schema === "public" ? part(name) : `${part(schema)}.${part(name)}`;
}

function onDelete(
  action: SchemaDeleteActionV1,
  columns: readonly string[] | undefined,
): string {
  if (action === "no action") return "";
  const limited =
    columns === undefined ? "" : ` (${columns.map(part).join(",")})`;
  return ` on delete ${action}${limited}`;
}

/** The tables, columns and foreign keys a snapshot's shapes describe. */
function schemaEntities(objects: readonly SchemaObjectV1[]): SourceEntity[] {
  const tables = new Map<string, SourceEntity>();
  const shapes = objects.flatMap(({ shape }) => (shape ? [shape] : []));
  for (const shape of shapes)
    if (shape.kind === "table") {
      const name = tableName(shape.table);
      tables.set(name, { name, columns: [], foreign_keys: [] });
    }
  for (const shape of shapes) {
    if (shape.kind === "table") continue;
    // A column or key of a view or other relation belongs to no table.
    const table = tables.get(tableName(shape.table));
    if (table === undefined) continue;
    if (shape.kind === "column")
      table.columns.push({
        name: part(shape.column),
        nullable: shape.nullable,
        optional: false,
      });
    else
      table.foreign_keys.push(
        `${table.name}.${shape.columns.map(part).join(",")}->${tableName(shape.target)}.${shape.targetColumns.map(part).join(",")}${onDelete(shape.onDelete, shape.onDeleteColumns)}`,
      );
  }
  return [...tables.values()];
}

/**
 * The latest read of each entry, so claims over one schema run it once and a
 * long-lived server keeps no snapshot of migrations that have changed since.
 */
const reads = new Map<
  string,
  { key: string; read: Promise<SchemaSnapshotResultV1> }
>();

function refusal(reason: string): SourceCodeEvaluation {
  return { ok: false, reason };
}

function readMigrationFile(
  workspaceRoot: string,
  file: string,
): { content: string } | { problem: string } {
  let bytes: Buffer;
  try {
    bytes = readFileSync(path.join(workspaceRoot, file));
  } catch (error) {
    return { problem: `could not read ${file}: ${message(error)}` };
  }
  try {
    return { content: UTF8.decode(bytes) };
  } catch {
    return { problem: `${file} is not valid UTF-8` };
  }
}

/**
 * The tables of the schema the files `patterns` match are a part of. `match`
 * is the source reader's file matching, so both read the same files.
 */
export async function readSqlSchema(
  workspaceRoot: string,
  patterns: readonly string[],
  match: MatchFiles,
): Promise<SourceCodeEvaluation> {
  const wanted = match(patterns);
  if (wanted.length === 0) {
    const broken = findBrokenLink(workspaceRoot, patterns);
    return refusal(broken ?? `${patterns.join(", ")} matches no file`);
  }
  const { reader, found } = schemaSources(workspaceRoot, wanted, match, "read");
  // Both are named at once, so one edit of package.json answers the refusal.
  if ("problem" in reader || "problem" in found)
    return refusal(
      // An unreadable package.json is the problem of both, said once.
      [
        ...new Set(
          [reader, found].flatMap((value) =>
            "problem" in value ? [value.problem] : [],
          ),
        ),
      ].join("; "),
    );
  const { dialect, extensions } = found.entry;
  const files: { path: string; content: string }[] = [];
  for (const file of found.files) {
    const readFile = readMigrationFile(workspaceRoot, file);
    if ("problem" in readFile) return refusal(readFile.problem);
    files.push({ path: file, content: readFile.content });
  }
  const key = createHash("sha256")
    .update(JSON.stringify([reader.fingerprint, dialect, extensions, files]))
    .digest("hex");
  const slot = JSON.stringify([workspaceRoot, found.entry.files]);
  const latest = reads.get(slot);
  let read = latest?.key === key ? latest.read : undefined;
  if (read === undefined) {
    read = loadSchemaReader(workspaceRoot, reader).then(async (provider) =>
      validateSchemaSnapshotResult(
        await provider.snapshot({
          dialect,
          ...(extensions === undefined ? {} : { extensions }),
          files,
          timeoutMs: SCHEMA_READ_TIMEOUT_MS,
        }),
        found.files,
      ),
    );
    reads.set(slot, { key, read });
  }
  let result: SchemaSnapshotResultV1;
  try {
    result = await read;
  } catch (error) {
    reads.delete(slot);
    return refusal(
      `${reader.package} could not read the schema: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (result.status !== "ok") {
    // A read that timed out or failed is tried again when asked again.
    reads.delete(slot);
    const at = result.file === undefined ? "" : ` at ${result.file}`;
    const extension = /extension "([^"]+)" is not available/.exec(
      result.message,
    )?.[1];
    const hint =
      extension === undefined
        ? ""
        : `; list "${extension}" under "extensions" of the entry in package.json#kibi.schemas, and if the read then says PGlite does not bundle it, format sql cannot run these migrations`;
    return refusal(`the migrations do not run${at}: ${result.message}${hint}`);
  }
  const entities = schemaEntities(result.objects);
  // A schema without a table would pass every subset_of and excludes fact.
  if (entities.length === 0)
    return refusal(
      `the migrations leave no table (${files.length} file${files.length === 1 ? "" : "s"} run)`,
    );
  return { ok: true, entities };
}
