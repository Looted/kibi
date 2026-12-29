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
const NUMBERED = /\d/;
/** How many folders one refusal names. */
const NAMED_FOLDERS = 10;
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
  /** The files the entry runs, in path order. */
  files: readonly string[];
}>;

/**
 * Escape glob metacharacters without backslashes (`kibi.schemas` forbids `\`):
 * `[x]` matches literal `x` on every OS, and `@(!)` matches literal `!`
 * (since `[!]` is an empty negated class in picomatch and leading `!` negates).
 */
function escapeGlob(value: string): string {
  return value.replace(/[*?[\]{}()@+]/g, "[$&]").replaceAll("!", "@(!)");
}

/** The .sql files of the folders in `parent`, each with the name of its folder. */
function inFoldersOf(
  parent: string,
  exclude: readonly string[] | undefined,
  find: MatchFiles,
): [file: string, folder: string][] {
  const depth = parent === "." ? 0 : parent.split("/").length;
  return find(
    [path.posix.join(escapeGlob(parent), "*", "**", SQL_FILE)],
    exclude,
  ).map((file) => [file, file.split("/")[depth] as string]);
}

/**
 * The .sql files in the numbered folders beside a numbered `folder`, as in
 * `0001_init` beside `0002_add` or `2024` beside `2025`: there the sequence of
 * migrations may go on from folder to folder.
 */
function numberedNeighbours(
  folder: string,
  exclude: readonly string[] | undefined,
  find: MatchFiles,
): string[] {
  const name = path.posix.basename(folder);
  if (!NUMBERED.test(name)) return [];
  return inFoldersOf(path.posix.dirname(folder), exclude, find).flatMap(
    ([file, other]) => (other !== name && NUMBERED.test(other) ? [file] : []),
  );
}

function leafPattern(file: string): string {
  return `*${escapeGlob(path.posix.extname(file))}`;
}

/** The glob of the files like `file` in its folder. */
function folderPattern(file: string): string {
  const dir = path.posix.dirname(file);
  return dir === "."
    ? leafPattern(file)
    : `${escapeGlob(dir)}/${leafPattern(file)}`;
}

/** The glob of the files like `file` in every numbered folder beside its own. */
function sequencePattern(file: string, match: MatchFiles): string {
  const parent = path.posix.dirname(path.posix.dirname(file));
  // A folder without a number is no part of the sequence, so it is not matched.
  const others = inFoldersOf(parent, undefined, match).some(
    ([, folder]) => !NUMBERED.test(folder),
  );
  return path.posix.join(
    escapeGlob(parent),
    others ? "*[0-9]*" : "*",
    leafPattern(file),
  );
}

/** Whether the numbered folders beside the one of `file` hold .sql files. */
function inSequence(file: string, match: MatchFiles): boolean {
  return (
    numberedNeighbours(path.posix.dirname(file), undefined, match).length > 0
  );
}

/** Directory globs covering the whole schema sequence of each file in `wanted`. */
function suggestedSchemaPatterns(
  wanted: readonly string[],
  match: MatchFiles,
): string[] {
  return [
    ...new Set(
      wanted.map((file) =>
        inSequence(file, match)
          ? sequencePattern(file, match)
          : folderPattern(file),
      ),
    ),
  ];
}

function suggestedEntry(files: readonly string[]): string {
  return `{"files":${JSON.stringify(files)},"dialect":"postgresql"}`;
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

/**
 * What to add to an entry for the files `left` under the subfolders of a folder
 * it runs: both ways, since only the files tell migrations from other SQL. Each
 * subfolder is named whole, down to where it holds no file the entry `run`s.
 */
function subfolderAnswers(
  left: readonly string[],
  run: readonly string[],
): string {
  const targets = new Map<string, string[]>();
  for (const file of left) {
    const parts = file.split("/");
    // The file itself holds no run file, so there is always one such path.
    const target = parts
      .map((_, index) => parts.slice(0, index + 1).join("/"))
      .find(
        (dir) => !run.some((other) => other.startsWith(`${dir}/`)),
      ) as string;
    targets.set(target, [...(targets.get(target) ?? []), file]);
  }
  const named = [...targets].slice(0, NAMED_FOLDERS).map(([target, held]) => {
    const glob = escapeGlob(target);
    if (target === held[0]) return { exclude: glob, files: glob };
    const leaf = held.every((file) => file.endsWith(".sql"))
      ? "*.sql"
      : SQL_FILE;
    return { exclude: `${glob}/**`, files: `${glob}/**/${leaf}` };
  });
  const more =
    targets.size > NAMED_FOLDERS
      ? ` (the first ${NAMED_FOLDERS} of ${targets.size}: the next read names more)`
      : "";
  return `If they never run, add to "exclude" ${JSON.stringify(named.map((item) => item.exclude))}${more}. If they are migrations of this database, add to "files" ${JSON.stringify(named.map((item) => item.files))}${more}.`;
}

/**
 * An entry that runs some .sql files and leaves out others that may be of the
 * same database without saying so may build another schema than the database
 * has: those in a folder it runs, in a folder under it, or in the numbered
 * folders beside it. A file some entry runs (`accounted`) is in that entry's
 * database.
 */
function leftOutProblem(
  workspaceRoot: string,
  { entry, files }: SchemaEntry,
  accounted: ReadonlySet<string>,
  match: MatchFiles,
): string | undefined {
  // A link that leads nowhere is a migration that is not there to run.
  const find: MatchFiles = (patterns, exclude) => [
    ...match(patterns, exclude),
    ...danglingLinks(workspaceRoot, patterns, exclude),
  ];
  const unrun = (found: readonly string[]) =>
    found.filter((file) => !accounted.has(file));
  const folders = [...new Set(files.map((file) => path.posix.dirname(file)))];
  const under = folders.map((folder) => ({
    folder,
    left: unrun(
      find(
        [path.posix.join(escapeGlob(folder), "**", SQL_FILE)],
        entry.exclude,
      ),
    ),
  }));
  const refused = (folder: string, left: string, then: string) =>
    inspectSymlink(workspaceRoot, left) ??
    `the entry of package.json#kibi.schemas with files ${JSON.stringify(entry.files)} runs some .sql files of ${folder === "." ? "the project root" : folder} but not ${left}${then}`;
  const unsure = "Kibi cannot tell, so look at the files and choose.";
  // A folder's own files come first: there is one answer for those.
  for (const { folder, left } of under) {
    const own = left.find((file) => path.posix.dirname(file) === folder);
    if (own !== undefined)
      return refused(
        folder,
        own,
        `: set its "files" to take in every migration of that database, such as ${JSON.stringify(suggestedSchemaPatterns([...files, own], match))}, name in "exclude" the files that never run, such as down migrations, and give another database its own entry`,
      );
  }
  for (const { folder, left } of under) {
    const [first] = left;
    if (first !== undefined)
      return refused(
        folder,
        first,
        `, in a subfolder. ${unsure} ${subfolderAnswers(left, files)}`,
      );
  }
  for (const folder of folders) {
    const [first] = unrun(numberedNeighbours(folder, entry.exclude, find));
    if (first !== undefined) {
      const sequence = sequencePattern(
        path.posix.join(folder, path.posix.basename(first)),
        match,
      );
      return refused(
        folder,
        first,
        `, in a numbered folder beside it. ${unsure} If they are migrations of this database, add to "files" ${JSON.stringify([sequence])}; if they are another database, give that database its own entry, such as ${suggestedEntry([folderPattern(first)])}. Files that never run are named in "exclude".`,
      );
    }
  }
  return undefined;
}

/** Why the files of `found` are not all the migrations its entry means. */
function incompleteProblem(
  workspaceRoot: string,
  found: SchemaEntry,
  accounted: ReadonlySet<string>,
  match: MatchFiles,
): string | undefined {
  const broken = findBrokenLink(
    workspaceRoot,
    found.entry.files,
    found.entry.exclude,
  );
  if (broken !== undefined) return broken;
  const empty = found.entry.files.find(
    (pattern) => match([pattern], undefined).length === 0,
  );
  return empty === undefined
    ? leftOutProblem(workspaceRoot, found, accounted, match)
    : `pattern ${JSON.stringify(empty)} in package.json#kibi.schemas matches no file`;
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
  const run = new Set(entries.flatMap((entry) => entry.files));
  const [only, ...others] = covering;
  if (only !== undefined && others.length === 0) {
    const problem = incompleteProblem(workspaceRoot, only, run, match);
    return problem === undefined
      ? { entry: only.entry, files: only.files }
      : { problem };
  }
  if (only !== undefined)
    return {
      problem: `${covering.length} entries of package.json#kibi.schemas run these files: narrow the claim's "files" to files that only one of them runs, or add to them a file that only the meant entry runs; entries of one database are narrowed by their patterns or "exclude" lists until one covers them`,
    };
  // An entry that runs a part of these files and leaves some of their folder
  // out is the one to widen; a second entry would run them twice.
  for (const candidate of entries) {
    if (!wanted.some((file) => candidate.files.includes(file))) continue;
    const problem = incompleteProblem(workspaceRoot, candidate, run, match);
    if (problem !== undefined) return { problem };
  }
  const whole = suggestedEntry(suggestedSchemaPatterns(wanted, match));
  const every = `An entry lists every migration of its database, and names in "exclude" the files that never run, such as down migrations ("exclude":["**/*.down.sql"])`;
  const outside = wanted.find(
    (file) => !entries.some(({ files }) => files.includes(file)),
  );
  return {
    problem:
      outside === undefined
        ? `no single entry of package.json#kibi.schemas runs all these files: narrow the claim's "files" to the migrations of one database; if they are all one database, give one entry all of them, such as ${whole}, in package.json#kibi.schemas. ${every}`
        : `no entry of package.json#kibi.schemas runs ${outside}: ${
            wanted.some((file) => inSequence(file, match))
              ? `add one to package.json#kibi.schemas. Kibi cannot tell whether the numbered folders beside it are the same database, so look at the files and choose: if they are, ${whole}; if each is a database of its own, ${suggestedEntry([...new Set(wanted.map(folderPattern))])}`
              : `add one that runs all migrations of that schema, such as ${whole}, to package.json#kibi.schemas`
          }. ${every}`,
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
