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
import { readFileSync } from "node:fs";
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
import type {
  SourceCodeEvaluation,
  SourceEntity,
} from "../public/proof-sources.js";
import {
  APPROVED_SCHEMA_READERS,
  type ApprovedSourceAnalyzer,
} from "./approved-source-analyzers.js";
import { loadPluginPackage } from "./load-plugin.js";
import { verifyApprovedSourceAnalyzer } from "./maintenance-source-analysis.js";
import { readProjectKibiConfig } from "./project-config.js";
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

/** How to get the plugin this Kibi release qualified. */
function installCommand(): string {
  const version = schemaReaderApprovals.current.find(
    (item) => item.packageName === SCHEMA_PLUGIN_PACKAGE,
  )?.version;
  return `npm install --save-dev ${SCHEMA_PLUGIN_PACKAGE}${version === undefined ? "" : `@${version}`}`;
}

/**
 * The plugin activated for kibi.schema-objects.v1 whose installed bytes match
 * a release-qualified closure, or why there is none. A proof is evidence, so
 * an unqualified or modified plugin is never imported.
 */
function qualifiedSchemaReader(
  workspaceRoot: string,
  config: ProjectKibiConfig,
): QualifiedSchemaReader | { problem: string } {
  const active = (config.plugins ?? []).filter(
    (entry) => entry.capabilities[SCHEMA_OBJECTS_CAPABILITY_ID],
  );
  if (active.length === 0)
    return {
      problem: `format sql runs the migrations through the SQL plugin, which is not active here: run \`${installCommand()}\` and add ${PLUGIN_ROW} to package.json#kibi.plugins`,
    };
  const problems: string[] = [];
  for (const { package: name } of active) {
    try {
      const approval = schemaReaderApprovals.current.find(
        (item) => item.packageName === name,
      );
      if (!approval)
        throw new Error(`${name} is not a release-qualified schema reader`);
      const resolved = resolveProjectLocalPackage(workspaceRoot, name);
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
        fingerprint: verifyApprovedSourceAnalyzer(
          resolved.packageRoot,
          approval,
        ),
      };
    } catch (error) {
      problems.push(message(error));
    }
  }
  return {
    problem: `no release-qualified SQL schema reader is installed (${problems.join("; ")}): run \`${installCommand()}\``,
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
 * The one `kibi.schemas` entry that lists every file of `wanted`, or why there
 * is none. A file the entry excludes is left out on purpose. The whole entry is
 * read: a part of the migrations builds another schema than the database has.
 */
function coveringSchemaEntry(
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
  if (only !== undefined && others.length === 0)
    return { entry: only.entry, files: only.files };
  if (only !== undefined)
    return {
      problem: `${covering.length} entries of package.json#kibi.schemas run these files; keep one of them`,
    };
  const outside = wanted.find(
    (file) => !entries.some(({ files }) => files.includes(file)),
  );
  const why =
    outside === undefined
      ? "no single entry of package.json#kibi.schemas runs all these files"
      : `no entry of package.json#kibi.schemas runs ${outside}`;
  return {
    problem: `${why}: add one that does, such as {"files":${JSON.stringify(wanted)},"dialect":"postgresql"}, to package.json#kibi.schemas`,
  };
}

/** The plugin and the entry a read of `wanted` needs, each or why not. */
function schemaSources(
  workspaceRoot: string,
  wanted: readonly string[],
  match: MatchFiles,
): {
  reader: QualifiedSchemaReader | { problem: string };
  found: SchemaEntry | { problem: string };
} {
  let config: ProjectKibiConfig;
  try {
    config = readProjectKibiConfig(workspaceRoot);
  } catch (error) {
    const problem = { problem: message(error) };
    return { reader: problem, found: problem };
  }
  return {
    reader: qualifiedSchemaReader(workspaceRoot, config),
    found: coveringSchemaEntry(config, wanted, match),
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
  const { reader, found } = schemaSources(workspaceRoot, wanted, match);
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
  return /[.() "]/.test(name) ? `"${name.replaceAll('"', '""')}"` : name;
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

/** Reads of this process, so claims over one schema run it once. */
const reads = new Map<string, Promise<SchemaSnapshotResultV1>>();

function refusal(reason: string): SourceCodeEvaluation {
  return { ok: false, reason };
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
  if (wanted.length === 0)
    return refusal(`${patterns.join(", ")} matches no file`);
  const { reader, found } = schemaSources(workspaceRoot, wanted, match);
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
  const files = found.files.map((file) => ({
    path: file,
    content: readFileSync(path.join(workspaceRoot, file), "utf8"),
  }));
  const key = createHash("sha256")
    .update(JSON.stringify([reader.fingerprint, dialect, extensions, files]))
    .digest("hex");
  let read = reads.get(key);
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
    reads.set(key, read);
  }
  let result: SchemaSnapshotResultV1;
  try {
    result = await read;
  } catch (error) {
    reads.delete(key);
    return refusal(
      `${reader.package} could not read the schema: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (result.status !== "ok") {
    // A read that timed out or failed is tried again when asked again.
    reads.delete(key);
    const at = result.file === undefined ? "" : ` at ${result.file}`;
    return refusal(`the migrations do not run${at}: ${result.message}`);
  }
  const entities = schemaEntities(result.objects);
  // A schema without a table would pass every subset_of and excludes fact.
  if (entities.length === 0)
    return refusal(
      `the migrations leave no table (${files.length} file${files.length === 1 ? "" : "s"} run)`,
    );
  return { ok: true, entities };
}
