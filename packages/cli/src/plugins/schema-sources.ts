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
 * How a proof or a link reads a SQL schema: the SQL plugin runs the migrations
 * of one `kibi.schemas` entry, and the database it built is what is read. Kibi reads no SQL itself. Only a release-qualified plugin is imported,
 * because what it reads is evidence.
 */

import { createHash } from "node:crypto";
import type { Stats } from "node:fs";
import {
  lstatSync,
  readFileSync,
  readlinkSync,
  realpathSync,
  statSync,
} from "node:fs";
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

/** How a refusal names the read and what to change in the call that asked. */
type Wording = Readonly<{
  subject: string;
  /** What to do when several entries run the files. */
  several: string;
  /** What to do when an "exclude" leaves a file out. */
  excluded: string;
}>;

const PROOF_WORDING: Wording = {
  subject: "format sql",
  several: `narrow the claim's "files" to files that only one of them runs, or add to them a file that only the meant entry runs; entries of one database are narrowed by their patterns or "exclude" lists until one covers them`,
  excluded: `name in the claim's "files" migrations that an entry runs`,
};

const LINK_WORDING: Wording = {
  subject: "linking a schema object",
  several: "name as sourceFile a migration that only the meant entry runs",
  excluded: "name as sourceFile a migration that an entry runs",
};

const GATE_WORDING: Wording = {
  ...LINK_WORDING,
  subject: "the commit check",
};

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
  wording: Wording,
): QualifiedSchemaReader | { problem: string } {
  const active = (config.plugins ?? []).filter(
    (entry) => entry.capabilities[SCHEMA_OBJECTS_CAPABILITY_ID],
  );
  if (active.length === 0)
    return {
      problem: `${wording.subject} runs the migrations through the SQL plugin, which is not active here: run \`${installCommand(workspaceRoot)}\` and add ${PLUGIN_ROW} to package.json#kibi.plugins`,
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
  // Folders share a pattern only when their names start with a number: "mysql"
  // and "postgres", or "v1" and "v2", side by side may be two databases.
  const beside = (item: Item) => {
    const name = path.posix.basename(item.folder);
    return JSON.stringify([
      path.posix.dirname(item.folder),
      item.leaf,
      /^\d/.test(name) ? null : name,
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
    .filter((file) => !target(path.join(workspaceRoot, file)));
}

/** What `file` leads to, or nothing where it leads nowhere. */
// rationale: equivalent, an empty catch returns the same nothing.
// Stryker disable BlockStatement
function target(file: string): Stats | undefined {
  try {
    return statSync(file);
  } catch {
    return undefined;
  }
}
// Stryker restore BlockStatement

function inspectSymlink(
  workspaceRoot: string,
  rel: string,
): string | undefined {
  const full = path.join(workspaceRoot, rel);
  if (!lstatSync(full).isSymbolicLink()) return undefined;
  return target(full)?.isDirectory()
    ? `symbolic link to directory ${rel} is not followed: if no migration is behind it, add ${JSON.stringify(escapeGlob(rel))} to the entry's "exclude"`
    : undefined;
}

/** Where a link that leaves the repository points in a copy of a Git tree. */
export const NOWHERE = ".kibi-outside-the-repository";

/** Why links that lead nowhere are refused, and what to do about them. */
function danglingProblem(
  workspaceRoot: string,
  found: Iterable<string>,
): string | undefined {
  const links = [...new Set(found)].sort(naturalOrder);
  if (links.length === 0) return undefined;
  const out = links.filter((link) =>
    readlinkSync(path.join(workspaceRoot, link)).endsWith(NOWHERE),
  );
  if (out.length > 0)
    return `these symbolic links leave the repository: ${out.join(", ")}. Make each a relative link inside it.`;
  const one = links.length === 1;
  return `${one ? "a symbolic link leads" : "symbolic links lead"} to no file, so what ${one ? "it stands" : "they stand"} for would be left out of the schema: ${links.join(", ")}. Restore ${one ? "the file" : "each file"}, or name ${one ? "the link" : "each link"} in an entry's "exclude".`;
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
  const dangling = new Set<string>();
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
        if (!target(path.join(workspaceRoot, entry))) dangling.add(entry);
      }
    }
  }
  // Named with every other .sql link that leads nowhere, to mend them at once.
  if (dangling.size === 0) return undefined;
  const others = danglingLinks(workspaceRoot, [`**/${SQL_FILE}`], exclude);
  return danglingProblem(workspaceRoot, [...dangling, ...others]);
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
  wording: Wording,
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
  const dangling = danglingProblem(
    workspaceRoot,
    left.filter((file) => !target(path.join(workspaceRoot, file))),
  );
  if (dangling !== undefined) return dangling;
  const { described, unwritable } = describeFiles(left, (pattern) =>
    find([pattern], undefined),
  );
  // The order an entry would run them in, as far as the names tell.
  described.sort((one, other) =>
    naturalOrder(one.files[0] as string, other.files[0] as string),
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
    : `Look at the files and choose, Kibi cannot tell: each pattern goes in "files" of the entry for its database, or in an entry's "exclude" if those files never run. An entry is one database, so files of different databases go in different entries. The patterns above are listed by name, which is not a run order. Files run in the order an entry lists them, so put each pattern where its files belong, not simply at the end. A file listed by its own path runs exactly where it stands.`;
  const narrow =
    new Set(wanted.map((file) => path.posix.dirname(file))).size > 1
      ? ` If the claim's files belong to different databases, narrow its "files" to one of them.`
      : "";
  return `${wording.subject} is refused while .sql files of the workspace are neither run by an entry of package.json#kibi.schemas nor named in an "exclude": ${named.join("; ")}. ${advice}${narrow}`;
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

/** The files each pattern of a "files" list runs, and those it names. */
type Run = Readonly<{ files: string[]; stated: ReadonlySet<string> }>;

/**
 * The files of `patterns`, in their order. A pattern that is one literal path
 * states where that file runs; the others give their matches in path order,
 * without the stated files, a file at its first place.
 */
function runOf(
  patterns: readonly string[],
  take: (pattern: string) => readonly string[],
): Run {
  const taken = patterns.map((pattern) => {
    const files = take(pattern);
    const [first] = files;
    const literal =
      files.length === 1 &&
      (pattern === first || pattern === escapeGlob(first as string));
    return { files, literal };
  });
  const stated = new Set(
    taken.filter(({ literal }) => literal).flatMap(({ files }) => files),
  );
  const run = taken.flatMap(({ files, literal }) =>
    literal ? files : files.filter((file) => !stated.has(file)),
  );
  return { files: [...new Set(run)], stated };
}

/** Where a folder or file name ends; no name holds it. */
const END = "/";

/** A "." between digits, which goes on with a version. */
const VERSION = "\uffff";

/**
 * The digit runs and characters of each folder and name of `file`, the ".sql"
 * ending left out, each name followed by where it ends.
 */
function nameParts(file: string): string[] {
  return file
    .replace(/\.sql$/i, "")
    .split("/")
    .flatMap((name) => {
      const marked = name.replace(/(?<=[0-9])\.(?=[0-9])/g, VERSION);
      // A file called ".sql" has an empty name, which holds no part.
      return [...(marked.match(/[0-9]+|[^0-9]/g) ?? []), END];
    });
}

// rationale: equivalent without "^", a token is one character or a run of digits.
// Stryker disable next-line Regex
const isNumber = (token: string) => /^[0-9]/.test(token);

/** `file` as a text that sorts where natural order puts it. */
function naturalKey(file: string): string {
  const parts = nameParts(file).map((part) => {
    if (part === END) return "\u0000";
    if (!isNumber(part)) return part;
    // Where digits sort, and a longer number after a shorter one.
    const digits = String(BigInt(part));
    return `0${String.fromCharCode(digits.length)}${digits}`;
  });
  // rationale: equivalent, the same text between all parts changes no order.
  // Stryker disable next-line StringLiteral
  return parts.join("");
}

/**
 * Natural order, to list paths in: folder by folder, digit runs as numbers, and
 * a name or version that starts another first. Paths it reads alike, as "01"
 * and "1", keep path order.
 */
function naturalOrder(left: string, right: string): number {
  const [one, other] = [naturalKey(left), naturalKey(right)];
  // rationale: equivalent for "<=", keys and paths compared here differ.
  // Stryker disable next-line EqualityOperator
  return (one === other ? left < right : one < other) ? -1 : 1;
}

/** A file of a run: its place in it, and whether the entry names it. */
type Placed = Readonly<{
  file: string;
  parts: readonly string[];
  at: number;
  stated: boolean;
}>;

const placed = (
  files: readonly string[],
  stated: ReadonlySet<string>,
): Placed[] =>
  files.map((file, at) => ({
    file,
    parts: nameParts(file),
    at,
    stated: stated.has(file),
  }));

/**
 * Look at each place where the paths of files that agree so far go on in
 * different ways, until `look` finds something. `sides` holds the files of each
 * way, `ways` the way of each file of `files`.
 */
function atForks<T>(
  files: readonly Placed[],
  look: (
    files: readonly Placed[],
    ways: readonly string[],
    sides: ReadonlyMap<string, readonly Placed[]>,
  ) => T | undefined,
  depth = 0,
): T | undefined {
  const ways = files.map(({ parts }) => {
    const part = parts[depth] ?? "";
    // The same number with more zeros is the same way.
    return isNumber(part) ? String(BigInt(part)) : part;
  });
  const sides = new Map<string, Placed[]>();
  for (const [index, file] of files.entries()) {
    const way = ways[index] as string;
    const side = sides.get(way);
    if (side) side.push(file);
    else sides.set(way, [file]);
  }
  let found = look(files, ways, sides);
  // Paths that ended have nothing left to tell them apart.
  for (const [way, side] of sides)
    found ??= way === "" ? undefined : atForks(side, look, depth + 1);
  return found;
}

/**
 * Two files that run against the order of `groups`, whose files have to run
 * before those of each later group, unless the entry names both.
 */
function against(
  groups: readonly (readonly Placed[])[],
): [string, string] | undefined {
  // The last to run so far, of all files and of those the entry does not name.
  let last: Placed | undefined;
  let lastMatched: Placed | undefined;
  for (const group of groups) {
    for (const file of group) {
      const held = file.stated ? lastMatched : last;
      // rationale: equivalent for ">=", two files never share a place.
      // Stryker disable next-line EqualityOperator
      if (held !== undefined && held.at > file.at)
        return [file.file, held.file];
    }
    for (const file of group) {
      // rationale: equivalent for ">=", two files never share a place.
      // Stryker disable next-line EqualityOperator
      if (last === undefined || file.at > last.at) last = file;
      // A file no pattern names runs after all of the groups before.
      if (!file.stated) lastMatched = file;
    }
  }
  return undefined;
}

/**
 * Two files of a run that their names order the other way, the earlier first.
 * The names decide where two paths first differ in a number, or where one name
 * or version starts the other; there the entry has to run them so, or name both.
 */
function unsettled({ files, stated }: Run): [string, string] | undefined {
  return atForks(placed(files, stated), (here, ways, sides) => {
    const ended = sides.get(END);
    const longer = sides.get(VERSION);
    const rest = (...left: string[]) =>
      here.filter((_, index) => !left.includes(ways[index] as string));
    // rationale: equivalent, two sides never hold the same number.
    // Stryker disable EqualityOperator
    const numbers = [...sides.keys()]
      .filter(isNumber)
      .sort((left, right) => (BigInt(left) < BigInt(right) ? -1 : 1))
      .map((way) => sides.get(way) as readonly Placed[]);
    // Stryker restore EqualityOperator
    return (
      (ended && against([ended, rest(END, "")])) ??
      against(numbers) ??
      (longer && against([rest(VERSION), longer]))
    );
  });
}

/** How many files of another side run before each of `files`. */
function othersBefore(
  files: readonly string[],
  sides: ReadonlyMap<string, string>,
): Map<string, number> {
  const seen = new Map<string | undefined, number>();
  return new Map(
    files.map((file, at) => {
      const side = sides.get(file);
      const same = seen.get(side) ?? 0;
      seen.set(side, same + 1);
      return [file, at - same];
    }),
  );
}

/**
 * Whether running `after` swaps two files of `before` whose order their names
 * do not decide: paths that first differ in a letter or sign, or that the
 * numbers read alike. No two such files changed places exactly when each file
 * has as many of another side before it as it had.
 */
function swapsUndecided(
  before: readonly string[],
  after: readonly string[],
): boolean {
  const now = new Map(after.map((file, at) => [file, at]));
  const place = (file: string) => now.get(file) as number;
  return (
    atForks(placed(before, new Set()), (here, ways) => {
      const sides = new Map<string, string>();
      for (const [index, { file }] of here.entries()) {
        const way = ways[index] as string;
        // A name or version that ends here is ordered against every other.
        // An empty name (a file called ".sql") is not ordered against a path
        // that ran out here.
        if (way === VERSION || (way === END && !ways.includes(""))) continue;
        // Numbers decide among themselves; paths that ended do not.
        // rationale: equivalent for "", no other way is empty.
        // Stryker disable next-line StringLiteral
        sides.set(file, isNumber(way) ? "0" : way || file);
      }
      const held = [...sides.keys()];
      const moved = [...held].sort((left, right) => place(left) - place(right));
      const then = othersBefore(moved, sides);
      return [...othersBefore(held, sides)].some(
        ([file, count]) => then.get(file) !== count,
      )
        ? true
        : undefined;
    }) === true
  );
}

/** `file` as a pattern of numbers as wide as its own first ones. */
function widthPattern(file: string): string {
  const segments = file.split("/");
  const parts = segments.map((segment, at) => {
    const leaf = at === segments.length - 1;
    const sql = segment.endsWith(".sql") ? "sql" : "[sS][qQ][lL]";
    // rationale: equivalent without "^" or "$", the first match starts the
    // segment and takes all the rest.
    // Stryker disable next-line Regex
    const numbered = /^([^0-9]*)([0-9]+)(.*)$/.exec(segment);
    if (numbered === null) return leaf ? `*.${sql}` : escapeGlob(segment);
    const [, before, digits, rest] = numbered as unknown as string[];
    const number =
      escapeGlob(before as string) + "[0-9]".repeat((digits as string).length);
    if (leaf)
      return rest === ".sql" ? `${number}.sql` : `${number}[!0-9]*${sql}`;
    return rest === "" ? number : `${number}[!0-9]*`;
  });
  return parts.join("/");
}

/** Patterns for the widths of `files`, the first in natural order first. */
function widthPatterns(files: readonly string[]): string[] {
  const found = new Set(
    [...files].sort(naturalOrder).map((file) => widthPattern(file)),
  );
  // "[0-9][!0-9]*sql" takes in what "[0-9].sql" names.
  return [...found].filter(
    (pattern) => !found.has(`${pattern.slice(0, -4)}[!0-9]*sql`),
  );
}

/**
 * A "files" list of number widths that runs the files of `run` as their names
 * order them, for where the numbers are the order; none when widths give no
 * such list, or one that would swap files their names do not order or files the
 * entry states.
 */
function numberPatterns(
  entry: ProjectSchemaConfig,
  run: Run,
  take: (pattern: string) => readonly string[],
): string[] | undefined {
  // First only the patterns that run their own files out of order are
  // replaced, then the whole list.
  const candidates = [
    entry.files.flatMap((pattern) => {
      const own = runOf([pattern], take);
      return unsettled(own) ? widthPatterns(own.files) : [pattern];
    }),
    widthPatterns(run.files),
  ];
  const wanted = new Set(run.files);
  const inStatedOrder = (files: readonly string[]) =>
    files.filter((file) => run.stated.has(file));
  return candidates.find((patterns) => {
    const after = runOf(patterns, take);
    return (
      isDeepStrictEqual(new Set(after.files), wanted) &&
      isDeepStrictEqual(inStatedOrder(after.files), inStatedOrder(run.files)) &&
      !swapsUndecided(run.files, after.files) &&
      !unsettled(after)
    );
  });
}

/**
 * The pattern of `entry` before which naming just `pair` by their own paths
 * settles the whole run, or none when it would not. Which of the two comes first
 * changes nothing about the other files.
 */
function pairPlace(
  entry: ProjectSchemaConfig,
  run: Run,
  pair: readonly string[],
  take: (pattern: string) => readonly string[],
): string | undefined {
  if (pair.some((file) => run.stated.has(file))) return undefined;
  const at = entry.files.findIndex((pattern) =>
    take(pattern).some((file) => pair.includes(file)),
  );
  const named = pair.map(escapeGlob);
  const patterns = [...entry.files];
  patterns.splice(at, 0, ...named);
  const after = runOf(patterns, take);
  return swapsUndecided(run.files, after.files) || unsettled(after)
    ? undefined
    : entry.files[at];
}

/**
 * The files `entry` runs: in the order of its "files" patterns, each pattern's
 * matches in path order, a file named by its own path where it stands. Where
 * the names of two files decide their order it has to be followed, unless the
 * entry names both; elsewhere the order of the patterns states it.
 */
function runOrder(
  entry: ProjectSchemaConfig,
  match: MatchFiles,
): { files: string[] } | { problem: string } {
  const matches = new Map<string, readonly string[]>();
  const take = (pattern: string) => {
    const files = matches.get(pattern) ?? match([pattern], entry.exclude);
    // rationale: equivalent, not remembering only matches a pattern again.
    // Stryker disable next-line CallExpression
    matches.set(pattern, files);
    return files;
  };
  const run = runOf(entry.files, take);
  const clash = unsettled(run);
  if (!clash) return { files: run.files };
  const patterns = numberPatterns(entry, run, take);
  const before = pairPlace(entry, run, clash, take);
  const listed =
    before === undefined
      ? `list the files in "files" one by one in the order they run.`
      : `put ${JSON.stringify(clash.map(escapeGlob))} before ${JSON.stringify(before)} in the entry's "files", these two in the order they run.`;
  const way = patterns
    ? `If the numbers are the order, replace the entry's "files" with ${JSON.stringify(patterns)}, in that order. Otherwise ${listed}`
    : `In package.json#kibi.schemas, ${listed}`;
  return {
    problem: `the "files" of an entry in package.json#kibi.schemas run ${clash[0]} before ${clash[1]}, but by their names ${clash[1]} comes first: where two paths first differ in a number, or one name starts the other, that decides unless "files" names both by their own paths. ${way} Where a migration tool reads those numbers, the SQL plugin also refuses an order the tool would not follow.`,
  };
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
  wording: Wording,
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
      problem: `${covering.length} entries of package.json#kibi.schemas run these files: ${wording.several}`,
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
  const unaccounted = unaccountedProblem(
    workspaceRoot,
    entries,
    match,
    wanted,
    wording,
  );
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
      ? `${unrun}, and an "exclude" names it: ${wording.excluded}, or take it out of that "exclude"`
      : `no single entry of package.json#kibi.schemas runs all these files: narrow the claim's "files" to the migrations of one database, and give each database its own entry`,
  };
}

/** The plugin and the entry a read of `wanted` needs, each or why not. */
function schemaSources(
  workspaceRoot: string,
  wanted: readonly string[],
  match: MatchFiles,
  purpose: "read" | "compare",
  wording: Wording = PROOF_WORDING,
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
      : qualifiedSchemaReader(
          workspaceRoot,
          config,
          purpose === "read",
          wording,
        ),
    found: coveringSchemaEntry(workspaceRoot, config, wanted, match, wording),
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

function refusal(reason: string): Readonly<{ ok: false; reason: string }> {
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

/** The schema of the one entry that runs `wanted`, as its migrations leave it. */
type SchemaRead =
  | Readonly<{
      ok: true;
      objects: readonly SchemaObjectV1[];
      entry: ProjectSchemaConfig;
      /** Every migration the entry runs. */
      files: readonly string[];
    }>
  | Readonly<{ ok: false; reason: string }>;

async function readSchema(
  workspaceRoot: string,
  wanted: readonly string[],
  match: MatchFiles,
  wording: Wording,
): Promise<SchemaRead> {
  const { reader, found } = schemaSources(
    workspaceRoot,
    wanted,
    match,
    "read",
    wording,
  );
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
  return runEntry(workspaceRoot, workspaceRoot, reader, found, wording);
}

/** Run the migrations of one entry, which `root` holds, through `reader`. */
async function runEntry(
  root: string,
  pluginRoot: string,
  reader: QualifiedSchemaReader,
  found: SchemaEntry,
  wording: Wording,
): Promise<SchemaRead> {
  const { dialect, extensions } = found.entry;
  const files: { path: string; content: string }[] = [];
  for (const file of found.files) {
    const readFile = readMigrationFile(root, file);
    if ("problem" in readFile) return refusal(readFile.problem);
    files.push({ path: file, content: readFile.content });
  }
  const key = createHash("sha256")
    .update(JSON.stringify([reader.fingerprint, dialect, extensions, files]))
    .digest("hex");
  const slot = JSON.stringify([root, found.entry.files]);
  const latest = reads.get(slot);
  let read = latest?.key === key ? latest.read : undefined;
  if (read === undefined) {
    read = loadSchemaReader(pluginRoot, reader).then(async (provider) =>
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
        : `; list "${extension}" under "extensions" of the entry in package.json#kibi.schemas, and if the read then says PGlite does not bundle it, ${wording.subject} cannot run these migrations`;
    return refusal(`the migrations do not run${at}: ${result.message}${hint}`);
  }
  return {
    ok: true,
    objects: result.objects,
    entry: found.entry,
    files: found.files,
  };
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
  const read = await readSchema(workspaceRoot, wanted, match, PROOF_WORDING);
  if (!read.ok) return refusal(read.reason);
  const entities = schemaEntities(read.objects);
  // A schema without a table would pass every subset_of and excludes fact.
  if (entities.length === 0)
    return refusal(
      `the migrations leave no table (${read.files.length} file${read.files.length === 1 ? "" : "s"} run)`,
    );
  return { ok: true, entities };
}

/**
 * Whether `file` is a migration a `kibi.schemas` entry names. Only a .sql file
 * is looked at, so no configuration is read for code.
 */
export function isSchemaMigration(
  workspaceRoot: string,
  file: string,
  match: MatchFiles,
): boolean {
  if (!/\.sql$/i.test(file)) return false;
  const { schemas = [] } = readProjectKibiConfig(workspaceRoot);
  return schemas.some((entry) => match(entry.files).includes(file));
}

/** The objects of the schema a migration belongs to, or why there are none. */
export type MigrationSchema =
  | Readonly<{
      ok: true;
      objects: readonly SchemaObjectV1[];
      /** Every migration of its entry. */
      files: ReadonlySet<string>;
      /** Those that another entry runs too, which name no entry. */
      shared: ReadonlySet<string>;
      /** The entry these are the migrations of, as one text. */
      entry: string;
      /**
       * Whether a path that is gone was a migration of this entry and of no
       * other, as far as the patterns tell.
       */
      held: (file: string) => boolean;
    }>
  | Readonly<{ ok: false; reason: string }>;

/**
 * Whether the patterns of `entry` would run a file at `file`, which need not
 * be there: fast-glob matches them over a folder tree that holds that path
 * alone, so no disk is read.
 */
export function takesPath(entry: ProjectSchemaConfig, file: string): boolean {
  const root = path.resolve(sep);
  const full = path.join(root, file);
  // A path that is not on the way to the file is a folder of nothing: a match
  // only ever counts when it names the file.
  const found = (at: string, name: string) => {
    const here = path.resolve(at);
    // rationale: equivalent, a method that answers nothing also says no.
    // Stryker disable next-line ArrowFunction,BooleanLiteral
    const no = () => false;
    // fast-glob copies every one of these from the stats of a pattern that
    // names a file, so all of them are there.
    return {
      name,
      // rationale: equivalent, the match asks of no entry whether it is a
      // file.
      // Stryker disable next-line ArrowFunction,ConditionalExpression,EqualityOperator
      isFile: () => here === full,
      isDirectory: () => full.startsWith(path.join(here, sep)),
      isSymbolicLink: no,
      isBlockDevice: no,
      isCharacterDevice: no,
      isFIFO: no,
      isSocket: no,
    };
  };
  const stats = (at: string) => found(at, path.basename(at));
  const readdirSync = (folder: string) => {
    const [name] = path.relative(folder, full).split(sep) as [string];
    return [found(path.join(folder, name), name)];
  };
  return fg
    .sync([...entry.files], {
      cwd: root,
      // rationale: equivalent, no migration has the name a mutant adds.
      // Stryker disable next-line ArrayDeclaration
      ignore: [...DEFAULT_IGNORE, ...(entry.exclude ?? [])],
      dot: true,
      // rationale: equivalent, the tree holds one file and no link.
      // Stryker disable next-line BooleanLiteral
      onlyFiles: false,
      // Stryker disable next-line BooleanLiteral
      followSymbolicLinks: false,
      fs: { lstatSync: stats, statSync: stats, readdirSync } as never,
    })
    .includes(file);
}

/**
 * Whether the patterns of `entry`, less its exclude patterns, could run a file
 * somewhere inside `folder`: fast-glob walks a tree that holds that folder
 * alone, and what it asks of the folder's inside tells.
 */
export function reachesInto(
  entry: ProjectSchemaConfig,
  folder: string,
): boolean {
  const root = path.resolve(sep);
  const full = path.join(root, folder);
  let reached = false;
  const within = (at: string) => at.startsWith(`${full}${sep}`);
  const found = (at: string, name: string) => {
    const here = path.resolve(at);
    // rationale: equivalent, a method that answers nothing also says no.
    // Stryker disable next-line ArrowFunction,BooleanLiteral
    const no = () => false;
    reached ||= within(here);
    return {
      name,
      isFile: no,
      isDirectory: () => `${full}${sep}`.startsWith(`${here}${sep}`),
      isSymbolicLink: no,
      isBlockDevice: no,
      isCharacterDevice: no,
      isFIFO: no,
      isSocket: no,
    };
  };
  const stats = (at: string) => found(at, path.basename(at));
  const readdirSync = (at: string) => {
    const here = path.resolve(at);
    if (here === full || within(here)) {
      reached = true;
      return [];
    }
    const [name] = path.relative(here, full).split(sep) as [string];
    return [found(path.join(here, name), name)];
  };
  fg.sync([...entry.files], {
    cwd: root,
    // rationale: equivalent, no submodule has the name a mutant adds.
    // Stryker disable next-line ArrayDeclaration
    ignore: [...DEFAULT_IGNORE, ...(entry.exclude ?? [])],
    dot: true,
    // rationale: equivalent, nothing is taken from what the walk lists.
    // Stryker disable next-line BooleanLiteral
    onlyFiles: false,
    // rationale: equivalent, the walked tree holds no link.
    // Stryker disable next-line BooleanLiteral
    followSymbolicLinks: false,
    fs: { lstatSync: stats, statSync: stats, readdirSync } as never,
  });
  return reached;
}

/**
 * The schema `file` is a migration of, for a link to one of its objects:
 * nothing when it is no migration of a `kibi.schemas` entry, so the file is
 * read as code and no plugin is loaded.
 */
export async function readMigrationSchema(
  workspaceRoot: string,
  file: string,
  match: MatchFiles,
): Promise<MigrationSchema | undefined> {
  try {
    if (!isSchemaMigration(workspaceRoot, file, match)) return undefined;
  } catch {
    // The read below says why the configuration cannot be read.
  }
  const read = await readSchema(workspaceRoot, [file], match, LINK_WORDING);
  if (!read.ok) return read;
  // The read above found the entry, so the configuration lists some.
  const schemas = readProjectKibiConfig(workspaceRoot)
    .schemas as readonly ProjectSchemaConfig[];
  const own = JSON.stringify(read.entry);
  return {
    ok: true,
    objects: read.objects,
    entry: own,
    held: (gone) => {
      const taking = schemas
        .filter((entry) => takesPath(entry, gone))
        .map((entry) => JSON.stringify(entry));
      return taking.length === 1 && taking[0] === own;
    },
    files: new Set(read.files),
    shared: new Set(
      schemas
        .filter((entry) => JSON.stringify(entry) !== own)
        .flatMap((entry) => match(entry.files, entry.exclude)),
    ),
  };
}

/** Why one entry cannot be read; `plugin` when no reader may run it. */
export type EntryRead =
  | Readonly<{ ok: true; objects: readonly SchemaObjectV1[] }>
  | Readonly<{ ok: false; reason: string; plugin: boolean }>;

/** The files one entry runs in `root`, in order, or why it cannot be read. */
function checkedRun(
  root: string,
  schemas: readonly ProjectSchemaConfig[],
  entry: ProjectSchemaConfig,
  match: MatchFiles,
): { files: string[] } | { problem: string } {
  const entries = schemas.map((each) => ({
    entry: each,
    files: match(each.files, each.exclude),
  }));
  // rationale: equivalent, a claimed file that no pattern finds adds nothing.
  // Stryker disable next-line ArrayDeclaration
  const claimed: string[] = [];
  const problem =
    patternProblem(root, entry, match) ??
    unaccountedProblem(root, entries, match, claimed, GATE_WORDING);
  return problem === undefined ? runOrder(entry, match) : { problem };
}

/**
 * The migrations an entry of `root` runs, in order, each with its text;
 * undefined where the entry cannot be read. Nothing is run.
 */
export function entryMigrations(
  root: string,
  schemas: readonly ProjectSchemaConfig[],
  entry: ProjectSchemaConfig,
  match: MatchFiles,
): { path: string; content: string }[] | undefined {
  const run = checkedRun(root, schemas, entry, match);
  if ("problem" in run) return undefined;
  const files: { path: string; content: string }[] = [];
  for (const file of run.files) {
    const read = readMigrationFile(root, file);
    if ("problem" in read) return undefined;
    files.push({ path: file, content: read.content });
  }
  return files;
}

/**
 * The schema one `kibi.schemas` entry builds from the files `root` holds, which
 * may be a copy of a Git tree. The plugin is the one installed in `pluginRoot`,
 * chosen by `plugins`. Nothing of the read is kept: a copy is gone after it.
 */
export async function readEntrySchema(input: {
  root: string;
  pluginRoot: string;
  plugins: ProjectKibiConfig;
  schemas: readonly ProjectSchemaConfig[];
  entry: ProjectSchemaConfig;
  match: MatchFiles;
}): Promise<EntryRead> {
  const { root, pluginRoot, entry, match } = input;
  const reader = qualifiedSchemaReader(
    pluginRoot,
    input.plugins,
    true,
    GATE_WORDING,
  );
  if ("problem" in reader)
    return { ok: false, reason: reader.problem, plugin: true };
  const run = checkedRun(root, input.schemas, entry, match);
  if ("problem" in run)
    return { ok: false, reason: run.problem, plugin: false };
  const read = await runEntry(
    root,
    pluginRoot,
    reader,
    { entry, files: run.files },
    GATE_WORDING,
  );
  reads.delete(JSON.stringify([root, entry.files]));
  return read.ok
    ? { ok: true, objects: read.objects }
    : { ok: false, reason: read.reason, plugin: false };
}
