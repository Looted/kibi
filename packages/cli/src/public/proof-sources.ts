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
 * Project sources Kibi reads by itself for the `source` proof kind, and for
 * source-backed rule domains, rule predicates and count value sources: a
 * JSON or YAML file, the files a glob matches, an OpenAPI document, the
 * references the code makes (environment variables, imports, calls, string
 * arguments, thrown error codes, property values), a data schema (drizzle,
 * Prisma or SQL migrations), a web app's route table (Hono, Express), a
 * validator object (zod and anything with safeParse) and the facts of a
 * SWI-Prolog file (a pack's requires/1).
 *
 * Every reader is exact or refuses: a member Kibi cannot read statically (a
 * computed environment variable name, a dynamic import, an ALTER TABLE form
 * it does not know, a router mounted on a pattern) fails the read with its
 * location, so a set claim is never decided over a set Kibi only partly saw.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync, statSync } from "node:fs";
import path from "node:path";
import fg from "fast-glob";
import { parse as parseYaml } from "yaml";
import { schemaDependencies } from "../plugins/schema-sources.js";

export const SOURCE_READERS = [
  "json",
  "yaml",
  "glob",
  "openapi",
  "references",
  "schema",
  "routes",
  "validator",
  "prolog",
] as const;

export type SourceReader = (typeof SOURCE_READERS)[number];

/** A source spec as a proof contract states it; see sourceSpecErrors. */
export type SourceSpec = Readonly<Record<string, unknown>> &
  Readonly<{ reader: SourceReader }>;

/** A column of a table, or a field of a validator object. */
export type SourceColumn = {
  name: string;
  nullable: boolean;
  optional: boolean;
};

/** A table (schema reader) or object (validator reader). */
export type SourceEntity = {
  name: string;
  columns: SourceColumn[];
  foreign_keys: string[];
};

/** One endpoint of a route table and the middleware that runs before it. */
export type SourceRoute = {
  method: string;
  path: string;
  middleware: string[];
};

/**
 * What Kibi read: the selected members (sorted, unique), and for schema,
 * validator and routes readers the structure the field and middleware
 * obligations are decided on.
 */
export type SourceModel = {
  members: string[];
  /** A list read in document order, duplicates kept, for precedes claims. */
  sequence?: string[];
  entities?: SourceEntity[];
  routes?: SourceRoute[];
};

export type SourceRead =
  | { ok: true; model: SourceModel }
  | { ok: false; reason: string };

/** A place in a file Kibi could not read statically. */
export type UnresolvedReference = Readonly<{
  file: string;
  line: number;
  text: string;
}>;

const SELECTS: Readonly<Partial<Record<SourceReader, readonly string[]>>> = {
  json: ["keys", "values", "items"],
  yaml: ["keys", "values", "items"],
  openapi: [
    "operations",
    "unsecured_operations",
    "security_schemes",
    "responses",
  ],
  schema: [
    "tables",
    "columns",
    "required_columns",
    "nullable_columns",
    "foreign_keys",
  ],
  routes: ["routes", "middleware"],
  validator: ["fields", "required_fields", "optional_fields"],
};

export const REFERENCE_EXTRACTS = [
  "env",
  "imports",
  "calls",
  "string_args",
  "thrown",
  "property",
] as const;

const KEYS: Readonly<Record<SourceReader, readonly string[]>> = {
  json: ["reader", "file", "path", "select", "field"],
  yaml: ["reader", "file", "path", "select", "field"],
  glob: ["reader", "pattern", "capture", "ignore"],
  openapi: ["reader", "file", "select"],
  references: ["reader", "files", "extract", "callee", "key", "ignore"],
  schema: ["reader", "format", "file", "files", "exports", "table", "select"],
  routes: [
    "reader",
    "file",
    "export",
    "framework",
    "path_prefix",
    "names_from",
    "select",
  ],
  validator: ["reader", "file", "export", "select"],
  prolog: ["reader", "file", "functor", "arg"],
};

function record(value: unknown): Record<string, unknown> | null {
  // typeof null is "object", and null is returned as is.
  return typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown> | null)
    : null;
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

function stringList(value: unknown): value is string[] {
  return Array.isArray(value) && value.length > 0 && value.every(nonEmpty);
}

function relativeSafe(value: string): boolean {
  return !path.isAbsolute(value) && !value.split(/[\\/]/).includes("..");
}

/**
 * Why a source spec is not one Kibi can read, or [] when it is. `label`
 * names the field in the messages (proof_contract.source, ...).
 */
export function sourceSpecErrors(value: unknown, label: string): string[] {
  const row = record(value);
  if (!row || !(SOURCE_READERS as readonly unknown[]).includes(row.reader))
    return [
      `${label} must be an object whose reader is one of: ${SOURCE_READERS.join(", ")}`,
    ];
  const reader = row.reader as SourceReader;
  const errors: string[] = [];
  const unknown = Object.keys(row).filter((key) => !KEYS[reader].includes(key));
  if (unknown.length > 0)
    errors.push(
      `${label} (reader ${reader}) does not take ${unknown.join(", ")}; it takes ${KEYS[reader].join(", ")}`,
    );
  // Every reader that names a file requires it.
  const file = (key: string) => {
    const raw = row[key];
    if (raw === undefined) {
      errors.push(`${label}.${key} is required for reader ${reader}`);
      return;
    }
    if (!nonEmpty(raw) || !relativeSafe(raw))
      errors.push(
        `${label}.${key} must be a repository-relative path inside the workspace`,
      );
  };
  const globs = (key: string, required: boolean) => {
    const raw = row[key];
    if (raw === undefined) {
      if (required)
        errors.push(`${label}.${key} is required for reader ${reader}`);
      return;
    }
    const list = typeof raw === "string" ? [raw] : raw;
    if (!stringList(list) || !list.every(relativeSafe))
      errors.push(
        `${label}.${key} must be a repository-relative glob or a list of them`,
      );
  };
  const select = SELECTS[reader];
  if (
    row.select !== undefined &&
    (select === undefined || !select.includes(String(row.select)))
  )
    errors.push(
      select === undefined
        ? `${label}.select does not apply to reader ${reader}`
        : `${label}.select must be one of: ${select.join(", ")}`,
    );
  switch (reader) {
    case "json":
    case "yaml":
      file("file");
      if (row.path !== undefined && typeof row.path !== "string")
        errors.push(`${label}.path must be a dotted path or a JSON pointer`);
      if (row.field !== undefined && !nonEmpty(row.field))
        errors.push(
          `${label}.field must name the key read from each item of the list`,
        );
      if (
        row.field !== undefined &&
        row.select !== undefined &&
        row.select !== "items"
      )
        errors.push(`${label}.field applies only to select items`);
      break;
    case "glob":
      globs("pattern", true);
      globs("ignore", false);
      if (row.capture !== undefined && typeof row.capture !== "boolean")
        errors.push(`${label}.capture must be true or false`);
      break;
    case "openapi":
      file("file");
      break;
    case "references":
      globs("files", true);
      globs("ignore", false);
      if (!(REFERENCE_EXTRACTS as readonly unknown[]).includes(row.extract))
        errors.push(
          `${label}.extract must be one of: ${REFERENCE_EXTRACTS.join(", ")}`,
        );
      if (row.extract === "string_args" && !nonEmpty(row.callee))
        errors.push(
          `${label}.callee is required for extract string_args: name the function whose first argument is read`,
        );
      if (row.callee !== undefined && !nonEmpty(row.callee))
        errors.push(`${label}.callee must be a function name`);
      if (row.extract === "property" && !nonEmpty(row.key))
        errors.push(
          `${label}.key is required for extract property: name the property whose string values are read`,
        );
      if (row.key !== undefined && row.extract !== "property")
        errors.push(`${label}.key applies only to extract property`);
      break;
    case "schema":
      if (!["drizzle", "prisma", "sql"].includes(String(row.format)))
        errors.push(`${label}.format must be drizzle, prisma or sql`);
      if (row.format === "sql") {
        globs("files", true);
        if (row.file !== undefined)
          errors.push(`${label}.file does not apply to format sql; use files`);
      } else {
        file("file");
        if (row.files !== undefined)
          errors.push(`${label}.files applies only to format sql`);
      }
      if (
        row.exports !== undefined &&
        (!stringList(row.exports) || row.format !== "drizzle")
      )
        errors.push(
          `${label}.exports must be a list of export names, for format drizzle only`,
        );
      if (row.table !== undefined && !nonEmpty(row.table))
        errors.push(
          `${label}.table must be a table name or a glob of table names`,
        );
      break;
    case "routes":
      file("file");
      if (!nonEmpty(row.export))
        errors.push(
          `${label}.export is required for reader routes: name the app (or a function returning it)`,
        );
      if (
        row.framework !== undefined &&
        !["hono", "express"].includes(String(row.framework))
      )
        errors.push(`${label}.framework must be hono or express`);
      if (
        row.path_prefix !== undefined &&
        (!nonEmpty(row.path_prefix) || !String(row.path_prefix).startsWith("/"))
      )
        errors.push(`${label}.path_prefix must be a path starting with /`);
      if (
        row.names_from !== undefined &&
        (!stringList(row.names_from) || !row.names_from.every(relativeSafe))
      )
        errors.push(
          `${label}.names_from must list repository-relative module files whose exports name middleware`,
        );
      break;
    case "validator":
      file("file");
      if (!nonEmpty(row.export))
        errors.push(
          `${label}.export is required for reader validator: name the object schema`,
        );
      break;
    case "prolog":
      file("file");
      if (
        typeof row.functor !== "string" ||
        !/^[a-z][A-Za-z0-9_]*\/(?:0|[1-9][0-9]*)$/.test(row.functor)
      )
        errors.push(
          `${label}.functor is required for reader prolog: name the facts read as Name/Arity (requires/1)`,
        );
      if (
        row.arg !== undefined &&
        !(Number.isInteger(row.arg) && (row.arg as number) >= 1)
      )
        errors.push(
          `${label}.arg must be the 1-based argument of each fact that holds the member`,
        );
      break;
  }
  return errors;
}

/** The spec with only the keys its reader takes, for contract hashing. */
export function normalizeSourceSpec(value: unknown): SourceSpec | undefined {
  const row = record(value);
  if (!row || !(SOURCE_READERS as readonly unknown[]).includes(row.reader))
    return undefined;
  const reader = row.reader as SourceReader;
  const out: Record<string, unknown> = {};
  for (const key of KEYS[reader])
    if (row[key] !== undefined) out[key] = row[key];
  return out as SourceSpec;
}

function globList(value: unknown): string[] {
  if (typeof value === "string") return [value];
  return Array.isArray(value) ? value.filter(nonEmpty) : [];
}

const DEFAULT_IGNORE = ["**/node_modules/**", "**/.git/**", "**/.kb/**"];

/** Workspace-relative files a glob list matches, sorted. */
export function matchWorkspaceFiles(
  workspaceRoot: string,
  patterns: readonly string[],
  ignore?: readonly string[],
  caseSensitive = true,
): string[] {
  // A symbolic link to a file is read as that file (git and compilers read
  // it so); links to folders are not walked.
  return fg
    .sync([...patterns], {
      cwd: workspaceRoot,
      ignore:
        ignore === undefined ? DEFAULT_IGNORE : [...DEFAULT_IGNORE, ...ignore],
      caseSensitiveMatch: caseSensitive,
      dot: true,
      // Links are listed as entries and kept when they name a file.
      onlyFiles: false,
      followSymbolicLinks: false,
    })
    .filter(
      (file) =>
        statSync(path.join(workspaceRoot, file), {
          throwIfNoEntry: false,
        })?.isFile() === true,
    )
    .map((file) => file.split(path.sep).join("/"))
    .sort();
}

function readText(workspaceRoot: string, relative: string): string | null {
  const absolute = path.resolve(workspaceRoot, relative);
  const root = path.resolve(workspaceRoot);
  // The root itself is a folder, so only paths below it are read.
  if (!absolute.startsWith(root + path.sep)) return null;
  if (!existsSync(absolute) || !statSync(absolute).isFile()) return null;
  return readFileSync(absolute, "utf8");
}

function sha256(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}

const MISSING_FILE_HASH = "missing";

export type SourceDependency = Readonly<{ id: string; hash: string }>;

/**
 * What a read of `spec` depends on, so a receipt goes stale when any of it
 * changes: each file the reader parses (its contents), the set of files a
 * glob matches (their paths), and for the readers that evaluate a module
 * (drizzle schemas, route tables, validators) every workspace module that
 * module imports through relative or tsconfig path imports.
 */
export function sourceDependencies(
  workspaceRoot: string,
  spec: SourceSpec,
): SourceDependency[] {
  const files = new Set<string>();
  const out: SourceDependency[] = [];
  const addFile = (relative: string) =>
    files.add(relative.split(path.sep).join("/"));
  switch (spec.reader) {
    case "json":
    case "yaml":
    case "openapi":
    case "validator":
      addFile(String(spec.file));
      break;
    case "glob": {
      const matched = matchWorkspaceFiles(
        workspaceRoot,
        globList(spec.pattern),
        globList(spec.ignore),
      );
      out.push({
        id: `source-glob:${globList(spec.pattern).join(",")}`,
        hash: sha256(matched.join("\n")),
      });
      break;
    }
    case "references": {
      const matched = matchWorkspaceFiles(
        workspaceRoot,
        globList(spec.files),
        globList(spec.ignore),
      );
      for (const file of matched) addFile(file);
      out.push({
        id: `source-glob:${globList(spec.files).join(",")}`,
        hash: sha256(matched.join("\n")),
      });
      break;
    }
    case "schema":
      if (spec.format === "sql") {
        const matched = matchWorkspaceFiles(
          workspaceRoot,
          globList(spec.files),
        );
        for (const file of matched) addFile(file);
        const globs = globList(spec.files).join(",");
        out.push({
          id: `source-glob:${globs}`,
          hash: sha256(matched.join("\n")),
        });
        // The read runs a whole kibi.schemas entry through the SQL plugin, so
        // the entry, its migrations and the plugin's bytes are read too.
        const { files, entry, reader } = schemaDependencies(
          workspaceRoot,
          matched,
          (patterns, exclude) =>
            matchWorkspaceFiles(workspaceRoot, patterns, exclude),
        );
        for (const file of files) addFile(file);
        for (const [id, value] of [
          ["source-schema-entry", entry],
          ["source-schema-reader", reader],
        ] as const)
          out.push({
            id: `${id}:${globs}`,
            hash: value === undefined ? MISSING_FILE_HASH : sha256(value),
          });
      } else addFile(String(spec.file));
      break;
    case "routes":
      addFile(String(spec.file));
      for (const file of globList(spec.names_from)) addFile(file);
      break;
    case "prolog":
      addFile(String(spec.file));
      break;
  }
  if (
    spec.reader === "routes" ||
    spec.reader === "validator" ||
    (spec.reader === "schema" && spec.format === "drizzle")
  )
    for (const file of [...files])
      for (const imported of importClosure(workspaceRoot, file))
        addFile(imported);
  // Sorted by id: the files ("source-file:...") come before the one glob
  // ("source-glob:...") a reader may list.
  return [
    ...[...files].sort().map((file) => {
      const text = readText(workspaceRoot, file);
      return {
        id: `source-file:${file}`,
        hash: text === null ? MISSING_FILE_HASH : sha256(text),
      };
    }),
    ...out,
  ];
}

const IMPORT_SPECIFIER =
  // `export * from` is read through its `from`. A call may name its module in
  // a template literal that holds no `${}`.
  /(?:\bfrom\s*|\bimport\s+)["']([^"']+)["']|(?:\bimport|\brequire(?:\.resolve)?)\s*\(\s*(?:["']([^"']+)["']|`([^`$]+)`)/g;

const MODULE_SUFFIXES = [
  "",
  ".ts",
  ".tsx",
  ".mts",
  ".cts",
  ".js",
  ".jsx",
  ".mjs",
  ".cjs",
  "/index.ts",
  "/index.tsx",
  "/index.js",
  "/index.mjs",
  // Types alone, which a typecheck reads.
  ".d.ts",
  "/index.d.ts",
];

type PathAliases = { base: string; paths: [string, string[]][] } | null;

// The text without its // and /* */ comments. Strings are kept whole, so
// a "@app/*" path pattern or a "https://" URL is not a comment.
function stripJsonComments(text: string): string {
  let out = "";
  let index = 0;
  while (index < text.length) {
    const char = text[index] as string;
    if (char === '"') {
      const end = text
        .slice(index)
        .match(/^"(?:[^"\\]|\\.)*"?/s) as RegExpMatchArray;
      out += end[0];
      index += end[0].length;
    } else if (text.startsWith("//", index)) {
      const newline = text.indexOf("\n", index);
      index = newline === -1 ? text.length : newline;
    } else if (text.startsWith("/*", index)) {
      const close = text.indexOf("*/", index + 2);
      index = close === -1 ? text.length : close + 2;
    } else {
      out += char;
      index += 1;
    }
  }
  return out;
}

function readJsonc(file: string): Record<string, unknown> | null {
  try {
    const text = stripJsonComments(readFileSync(file, "utf8")).replace(
      /,(\s*[}\]])/g,
      "$1",
    );
    return record(JSON.parse(text));
  } catch {
    return null;
  }
}

// The paths a tsconfig declares, following `extends` (a relative file, or a
// list of them) the way tsc does: the nearest declaration of paths wins, and
// its targets resolve against baseUrl, else against the file declaring them.
function tsconfigPaths(file: string, depth = 0): PathAliases {
  const config = readJsonc(file);
  if (config === null || depth > 10) return null;
  const dir = path.dirname(file);
  const options = record(config.compilerOptions);
  const paths = record(options?.paths);
  if (paths) {
    // paths came from compilerOptions, so they are there.
    const baseUrl = (options as Record<string, unknown>).baseUrl;
    return {
      base: path.resolve(dir, typeof baseUrl === "string" ? baseUrl : ""),
      paths: Object.entries(paths)
        .filter((entry): entry is [string, unknown[]] =>
          Array.isArray(entry[1]),
        )
        .map(([key, targets]) => [key, targets.map(String)]),
    };
  }
  const parents = (
    Array.isArray(config.extends) ? config.extends : [config.extends]
  ).filter((parent): parent is string => typeof parent === "string");
  for (const parent of parents.reverse()) {
    if (!parent.startsWith(".")) continue;
    const target = path.resolve(dir, parent);
    // A missing file reads as no config.
    const candidate = existsSync(target) ? target : `${target}.json`;
    const inherited = tsconfigPaths(candidate, depth + 1);
    if (inherited === null) continue;
    // A baseUrl in the child re-roots inherited paths.
    return typeof options?.baseUrl === "string"
      ? { ...inherited, base: path.resolve(dir, options.baseUrl) }
      : inherited;
  }
  return null;
}

function tsconfigAliases(workspaceRoot: string, fromFile: string): PathAliases {
  const root = path.resolve(workspaceRoot);
  let dir = path.dirname(path.resolve(root, fromFile));
  for (;;) {
    const config = path.join(dir, "tsconfig.json");
    if (existsSync(config)) return tsconfigPaths(config);
    // The walk starts inside the workspace, so it reaches the root.
    if (dir === root) return null;
    dir = path.dirname(dir);
  }
}

// rationale: every base is checked for a file before it is used, so a
// placeholder entry in an empty list names no file and changes nothing.
// Stryker disable next-line ArrayDeclaration
const NO_BASES: readonly string[] = [];

const EXPORT_CONDITIONS = [
  "source",
  "import",
  "module",
  "default",
  "require",
  "node",
];

// The entry files a package export (a path or a condition object) names.
function exportEntries(value: unknown): readonly string[] {
  if (typeof value === "string") return [value];
  const row = record(value);
  return row === null
    ? NO_BASES
    : EXPORT_CONDITIONS.flatMap((key) => exportEntries(row[key]));
}

// A bare specifier that names a workspace package: node_modules/<name> is a
// link into the repository (pnpm, yarn and npm workspaces), so its source is
// part of the closure. A package installed from a registry resolves outside
// the workspace or under node_modules, and resolveModule refuses it.
function workspacePackageBases(
  root: string,
  fromFile: string,
  specifier: string,
): readonly string[] {
  const parts = specifier.split("/");
  const nameLength = specifier.startsWith("@") ? 2 : 1;
  if (parts.length < nameLength || parts.includes("")) return NO_BASES;
  const name = parts.slice(0, nameLength).join("/");
  const subpath = parts.slice(nameLength).join("/");
  let dir = path.dirname(path.resolve(root, fromFile));
  for (;;) {
    const link = path.join(dir, "node_modules", name);
    // realpathSync throws for a missing or dangling link, which is the
    // same as no package at this level.
    let real: string | null = null;
    try {
      real = realpathSync(link);
    } catch {}
    if (real !== null) {
      if (subpath !== "")
        return [path.join(real, subpath), path.join(real, "src", subpath)];
      const manifest = readJsonc(path.join(real, "package.json"));
      const entries = [
        ...exportEntries(record(manifest?.exports)?.["."] ?? manifest?.exports),
        ...["source", "module", "main"].flatMap((key) =>
          exportEntries(manifest?.[key]),
        ),
      ];
      return [
        ...entries
          .filter((entry) => !entry.endsWith(".d.ts"))
          .map((entry) => path.resolve(real, entry)),
        path.join(real, "src", "index"),
        path.join(real, "index"),
      ];
    }
    // The walk starts inside the workspace, so it reaches the root.
    if (dir === root) return NO_BASES;
    dir = path.dirname(dir);
  }
}

function resolveModule(
  workspaceRoot: string,
  fromFile: string,
  specifier: string,
  aliases: PathAliases,
): string | null {
  const root = path.resolve(workspaceRoot);
  const bases: string[] = [];
  if (specifier.startsWith("."))
    bases.push(path.resolve(root, path.dirname(fromFile), specifier));
  else if (aliases !== null)
    for (const [key, targets] of aliases.paths) {
      const star = key.indexOf("*");
      if (star === -1) {
        if (specifier === key)
          for (const target of targets)
            bases.push(path.resolve(aliases.base, target));
        continue;
      }
      const prefix = key.slice(0, star);
      const suffix = key.slice(star + 1);
      if (!specifier.startsWith(prefix) || !specifier.endsWith(suffix))
        continue;
      const middle = specifier.slice(
        prefix.length,
        specifier.length - suffix.length,
      );
      for (const target of targets)
        bases.push(path.resolve(aliases.base, target.replace("*", middle)));
    }
  // A relative specifier always has its base; an absolute one names no
  // package (its first part is empty).
  if (bases.length === 0)
    bases.push(...workspacePackageBases(root, fromFile, specifier));
  for (const base of bases) {
    const stripped = base.replace(/\.[cm]?js$/, "");
    for (const candidate of [
      base,
      ...MODULE_SUFFIXES.map((suffix) => stripped + suffix),
    ]) {
      if (!existsSync(candidate) || !statSync(candidate).isFile()) continue;
      // existsSync follows links, so a dangling link never gets here.
      const real = realpathSync(candidate);
      const relative = path.relative(root, real);
      if (relative.startsWith("..") || path.isAbsolute(relative)) return null;
      if (relative.split(path.sep).includes("node_modules")) return null;
      return relative.split(path.sep).join("/");
    }
  }
  return null;
}

/**
 * The workspace modules `file` imports, directly or not, through relative
 * imports, the nearest tsconfig's `paths` aliases (following `extends`) and
 * workspace packages linked into node_modules (packages installed from a
 * registry are left out: a lockfile change stales nothing here).
 */
export function importClosure(workspaceRoot: string, file: string): string[] {
  const start = file.split(path.sep).join("/");
  // Each module is queued once, when it is first seen.
  const seen = new Set([start]);
  const queue = [start];
  while (queue.length > 0 && seen.size < 5000) {
    const current = queue.pop() as string;
    const text = readText(workspaceRoot, current);
    if (text === null) continue;
    for (const resolved of scriptImports(workspaceRoot, current, text))
      if (!seen.has(resolved)) {
        seen.add(resolved);
        queue.push(resolved);
      }
  }
  seen.delete(start);
  return [...seen].sort();
}

/** The workspace modules one TypeScript or JavaScript `file` imports itself. */
export function scriptImports(
  workspaceRoot: string,
  file: string,
  text: string,
): string[] {
  const aliases = tsconfigAliases(workspaceRoot, file);
  return [...text.matchAll(IMPORT_SPECIFIER)].flatMap((match) => {
    const resolved = resolveModule(
      workspaceRoot,
      file,
      (match[1] ?? match[2] ?? match[3]) as string,
      aliases,
    );
    return resolved === null ? [] : [resolved];
  });
}

function sortedUnique(values: Iterable<string>): string[] {
  return [...new Set(values)].sort();
}

function scalarText(value: unknown): string | null {
  if (typeof value === "string") return value;
  // JSON and YAML documents hold no bigint.
  if (typeof value === "number" || typeof value === "boolean")
    return String(value);
  return null;
}

function navigate(
  document: unknown,
  rawPath: string,
): { ok: true; value: unknown } | { ok: false; reason: string } {
  const trimmed = rawPath.trim();
  if (trimmed === "" || trimmed === "/") return { ok: true, value: document };
  const parts = trimmed.startsWith("/")
    ? trimmed
        .slice(1)
        .split("/")
        .map((part) => part.replace(/~1/g, "/").replace(/~0/g, "~"))
    : trimmed.split(".");
  let value: unknown = document;
  for (const part of parts) {
    if (
      Array.isArray(value) &&
      /^\d+$/.test(part) &&
      Number(part) < value.length
    )
      value = value[Number(part)];
    else if (
      record(value) !== null &&
      part in (value as Record<string, unknown>)
    )
      value = (value as Record<string, unknown>)[part];
    else
      return {
        ok: false,
        reason: `the document has nothing at ${rawPath} (no ${part})`,
      };
  }
  return { ok: true, value };
}

function parseDocument(
  workspaceRoot: string,
  file: string,
  yaml: boolean,
): { ok: true; value: unknown } | { ok: false; reason: string } {
  const text = readText(workspaceRoot, file);
  if (text === null)
    return { ok: false, reason: `${file} does not exist in the workspace` };
  try {
    return {
      ok: true,
      value:
        yaml || /\.ya?ml$/i.test(file) ? parseYaml(text) : JSON.parse(text),
    };
  } catch (error) {
    return {
      ok: false,
      reason: `Kibi could not parse ${file}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`,
    };
  }
}

function readDocumentMembers(
  workspaceRoot: string,
  spec: SourceSpec,
): SourceRead {
  const parsed = parseDocument(
    workspaceRoot,
    String(spec.file),
    spec.reader === "yaml",
  );
  if (!parsed.ok) return parsed;
  const at = navigate(
    parsed.value,
    typeof spec.path === "string" ? spec.path : "",
  );
  if (!at.ok) return at;
  const value = at.value;
  // A valid spec's select and field are strings when present.
  const select = spec.select as string | undefined;
  const field = spec.field as string | undefined;
  let raw: unknown[];
  if (Array.isArray(value)) {
    if (select === "keys")
      return {
        ok: false,
        reason: `${spec.path ?? "the document"} is a list, which has no keys (use select items)`,
      };
    // With field, each item is an object and the member is its value at
    // that key; an item without the key has no member (a step list where
    // only some steps have a name).
    raw =
      field === undefined
        ? value
        : value
            .map((item) => record(item)?.[field])
            .filter((item) => item !== undefined);
  } else if (field !== undefined) {
    return {
      ok: false,
      reason: `${spec.path ?? "the document"} is not a list, so it has no items to read ${field} from`,
    };
  } else if (record(value) !== null) {
    const object = value as Record<string, unknown>;
    if (select === "items")
      return {
        ok: false,
        reason: `${spec.path ?? "the document"} is an object, not a list (use select keys or values)`,
      };
    raw = select === "values" ? Object.values(object) : Object.keys(object);
  } else if (scalarText(value) !== null) raw = [value];
  else return { ok: false, reason: `${spec.path ?? "the document"} is empty` };
  const members: string[] = [];
  for (const item of raw) {
    const text = scalarText(item);
    if (text === null)
      return {
        ok: false,
        reason: `${spec.path ?? "the document"} holds a value that is not a string, number or boolean, so it cannot be a member (select keys, point path at the list, or name the item field to read)`,
      };
    members.push(text);
  }
  return {
    ok: true,
    model: Array.isArray(value)
      ? { members: sortedUnique(members), sequence: members }
      : { members: sortedUnique(members) },
  };
}

function globCaptureRegex(pattern: string): RegExp {
  let out = "";
  for (let index = 0; index < pattern.length; index++) {
    const char = pattern[index] as string;
    if (char === "*" && pattern[index + 1] === "*") {
      index++;
      // "**/" is any number of directories, captured without the slash.
      if (pattern[index + 1] === "/") {
        out += "(?:(.*)/)?";
        index++;
      } else out += "(.*)";
    } else if (char === "*") out += "([^/]*)";
    else if (char === "?") out += "([^/])";
    else out += char.replace(/[.+^${}()|[\]\\]/g, "\\$&");
  }
  return new RegExp(`^${out}$`);
}

function readGlob(workspaceRoot: string, spec: SourceSpec): SourceRead {
  const patterns = globList(spec.pattern);
  const matched = matchWorkspaceFiles(
    workspaceRoot,
    patterns,
    globList(spec.ignore),
  );
  // No match proves nothing: a mistyped pattern would pass every subset_of
  // and excludes fact.
  if (matched.length === 0)
    return { ok: false, reason: `${patterns.join(", ")} matches no file` };
  if (spec.capture !== true) return { ok: true, model: { members: matched } };
  const members: string[] = [];
  for (const file of matched) {
    const match = patterns
      .map((pattern) => file.match(globCaptureRegex(pattern)))
      .find((result) => result !== null);
    if (!match)
      return {
        ok: false,
        reason: `capture reads only *, ** and ? in the pattern; ${file} matched a pattern Kibi cannot capture from (braces or classes)`,
      };
    members.push(
      match
        .slice(1)
        .filter((part): part is string => part !== undefined && part !== "")
        .join("/"),
    );
  }
  return { ok: true, model: { members: sortedUnique(members) } };
}

const HTTP_METHODS = [
  "get",
  "put",
  "post",
  "delete",
  "options",
  "head",
  "patch",
  "trace",
];

function readOpenApi(workspaceRoot: string, spec: SourceSpec): SourceRead {
  const parsed = parseDocument(workspaceRoot, String(spec.file), false);
  if (!parsed.ok) return parsed;
  const document = record(parsed.value);
  if (
    !document ||
    (document.openapi === undefined && document.swagger === undefined)
  )
    return {
      ok: false,
      reason: `${spec.file} is not an OpenAPI or Swagger document`,
    };
  const select = typeof spec.select === "string" ? spec.select : "operations";
  if (select === "security_schemes") {
    const schemes =
      record(record(document.components)?.securitySchemes) ??
      record(document.securityDefinitions) ??
      {};
    return { ok: true, model: { members: sortedUnique(Object.keys(schemes)) } };
  }
  const rootSecurity = document.security;
  const members: string[] = [];
  for (const [route, rawItem] of Object.entries(record(document.paths) ?? {})) {
    const item = record(rawItem) ?? {};
    for (const method of HTTP_METHODS) {
      const operation = record(item[method]);
      if (!operation) continue;
      const name = `${method.toUpperCase()} ${route}`;
      if (select === "operations") members.push(name);
      else if (select === "responses")
        for (const code of Object.keys(record(operation.responses) ?? {}))
          members.push(`${name} ${code}`);
      else {
        const security = operation.security ?? rootSecurity;
        const unsecured =
          !Array.isArray(security) ||
          security.length === 0 ||
          security.some(
            (row) =>
              record(row) !== null && Object.keys(row as object).length === 0,
          );
        if (unsecured) members.push(name);
      }
    }
  }
  return { ok: true, model: { members: sortedUnique(members) } };
}

// ---------------------------------------------------------------- schemas

type Table = {
  name: string;
  columns: Map<string, SourceColumn>;
  foreignKeys: string[];
};

const PRISMA_SCALARS = new Set([
  "String",
  "Boolean",
  "Int",
  "BigInt",
  "Float",
  "Decimal",
  "DateTime",
  "Json",
  "Bytes",
]);

function readPrismaSchema(
  workspaceRoot: string,
  spec: SourceSpec,
): Table[] | string {
  const text = readText(workspaceRoot, String(spec.file));
  if (text === null) return `${spec.file} does not exist in the workspace`;
  const source = text.replace(/\/\/[^\n]*/g, "");
  const enums = new Set(
    [...source.matchAll(/\benum\s+(\w+)\s*\{/g)].map((m) => m[1] as string),
  );
  const types = new Set(
    [...source.matchAll(/\b(?:type)\s+(\w+)\s*\{/g)].map((m) => m[1] as string),
  );
  const models = [...source.matchAll(/\bmodel\s+(\w+)\s*\{([^}]*)\}/g)];
  // Each model's table name: its @@map, else the model name.
  const tableNames = new Map(
    models.map((model) => [
      model[1] as string,
      (model[2] as string).match(/@@map\(\s*"([^"]+)"\s*\)/)?.[1] ??
        (model[1] as string),
    ]),
  );
  const tables: Table[] = [];
  for (const model of models) {
    const body = model[2] as string;
    const name = tableNames.get(model[1] as string) as string;
    const table: Table = {
      name,
      columns: new Map(),
      foreignKeys: [],
    };
    const fieldNames = new Map<string, string>();
    for (const line of body.split("\n")) {
      const field = line.trim().match(/^(\w+)\s+(\w+)(\[\])?(\?)?(.*)/);
      if (!field) continue;
      const [, fieldName, type, list, optional, attributes] = field as [
        string,
        string,
        string,
        string | undefined,
        string | undefined,
        string,
      ];
      const columnName =
        attributes.match(/@map\(\s*"([^"]+)"\s*\)/)?.[1] ?? fieldName;
      fieldNames.set(fieldName, columnName);
      if (
        // A list of composite type values is not a column.
        PRISMA_SCALARS.has(type) ||
        enums.has(type) ||
        (types.has(type) && list === undefined)
      ) {
        table.columns.set(columnName, {
          name: columnName,
          nullable: optional === "?",
          optional: false,
        });
      }
    }
    for (const line of body.split("\n")) {
      const relation = line.match(/^\s*\w+\s+(\w+)\??\s.*@relation\(([^)]*)\)/);
      if (!relation) continue;
      const args = relation[2] as string;
      const fields = args.match(/fields:\s*\[([^\]]*)\]/)?.[1];
      const references = args.match(/references:\s*\[([^\]]*)\]/)?.[1];
      if (!fields || !references) continue;
      const target = relation[1] as string;
      const targetName = tableNames.get(target) ?? target;
      const onDelete = args.match(/onDelete:\s*(\w+)/)?.[1];
      const columns = fields
        .split(",")
        .map((f) => f.trim())
        .map((f) => fieldNames.get(f) ?? f)
        .join(",");
      const targetColumns = references
        .split(",")
        .map((f) => f.trim())
        .join(",");
      table.foreignKeys.push(
        `${name}.${columns}->${targetName}.${targetColumns}${
          onDelete
            ? ` on delete ${onDelete.replace(/([a-z])([A-Z])/g, "$1 $2").toLowerCase()}`
            : ""
        }`,
      );
    }
    tables.push(table);
  }
  if (tables.length === 0) return `${spec.file} declares no model`;
  return tables;
}

function globMatcher(pattern: string | undefined): (name: string) => boolean {
  if (pattern === undefined) return () => true;
  const regex = new RegExp(
    `^${pattern
      .replace(/[.+^${}()|[\]\\]/g, "\\$&")
      .replace(/\*/g, ".*")
      .replace(/\?/g, ".")}$`,
  );
  return (name) => regex.test(name);
}

/** The entities (tables or validator objects) a spec's table filter selects. */
export function selectedEntities(
  spec: SourceSpec,
  model: SourceModel,
): SourceEntity[] {
  return selectEntities(spec, model.entities ?? []);
}

function selectEntities(
  spec: SourceSpec,
  entities: readonly SourceEntity[],
): SourceEntity[] {
  // A valid spec's table is a string when present.
  const matches = globMatcher(spec.table as string | undefined);
  return entities.filter((entity) => matches(entity.name));
}

function entityMembers(spec: SourceSpec, entities: SourceEntity[]): string[] {
  const select =
    typeof spec.select === "string"
      ? spec.select
      : spec.reader === "validator"
        ? "fields"
        : "tables";
  const prefix = (entity: SourceEntity, column: SourceColumn) =>
    spec.reader === "validator" ? column.name : `${entity.name}.${column.name}`;
  const members: string[] = [];
  for (const entity of entities) {
    if (select === "tables") members.push(entity.name);
    else if (select === "foreign_keys") members.push(...entity.foreign_keys);
    else
      for (const column of entity.columns) {
        const required = !column.nullable && !column.optional;
        if (
          select === "columns" ||
          select === "fields" ||
          ((select === "required_columns" || select === "required_fields") &&
            required) ||
          (select === "nullable_columns" && column.nullable) ||
          (select === "optional_fields" && !required)
        )
          members.push(prefix(entity, column));
      }
  }
  return sortedUnique(members);
}

// Items in code-unit order of their names; items that share a name keep
// their order.
function sortedByName<T extends { name: string }>(items: T[]): T[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    groups.set(item.name, [...(groups.get(item.name) ?? []), item]);
  }
  return [...groups.keys()].sort().flatMap((name) => groups.get(name) as T[]);
}

function finishEntities(
  spec: SourceSpec,
  tables: Table[] | SourceEntity[],
): SourceRead {
  const entities: SourceEntity[] = sortedByName(
    tables.map((table) =>
      "columns" in table && table.columns instanceof Map
        ? {
            name: table.name,
            columns: sortedByName(
              [...table.columns.values()].map((column) => ({ ...column })),
            ),
            foreign_keys: sortedUnique((table as Table).foreignKeys),
          }
        : (table as SourceEntity),
    ),
  );
  const selected = selectEntities(spec, entities);
  if (typeof spec.table === "string" && selected.length === 0)
    return {
      ok: false,
      // A validator spec takes no table filter, so this names tables.
      reason: `no table matches ${spec.table} (${
        entities
          .map((e) => e.name)
          .slice(0, 10)
          .join(", ") || "none read"
      })`,
    };
  return {
    ok: true,
    model: { members: entityMembers(spec, selected), entities: selected },
  };
}

/** The routes a spec's path_prefix selects. */
export function selectedRoutes(
  spec: SourceSpec,
  routes: SourceRoute[],
): SourceRoute[] {
  const prefix =
    typeof spec.path_prefix === "string"
      ? spec.path_prefix.replace(/\/+$/, "")
      : "";
  return routes.filter(
    (route) =>
      prefix === "" ||
      route.path === prefix ||
      route.path.startsWith(`${prefix}/`),
  );
}

/**
 * Read `spec` from the workspace. Readers that evaluate code (drizzle
 * schemas, route tables, validators) and the references reader go through
 * `evaluate`, which the CLI supplies; a read without it refuses those.
 */
export async function readSource(
  workspaceRoot: string,
  spec: SourceSpec,
  evaluate?: SourceCodeEvaluator,
): Promise<SourceRead> {
  const errors = sourceSpecErrors(spec, "source");
  if (errors.length > 0) return { ok: false, reason: errors.join("; ") };
  switch (spec.reader) {
    case "json":
    case "yaml":
      return readDocumentMembers(workspaceRoot, spec);
    case "glob":
      return readGlob(workspaceRoot, spec);
    case "openapi":
      return readOpenApi(workspaceRoot, spec);
    case "schema": {
      if (spec.format === "prisma") {
        const tables = readPrismaSchema(workspaceRoot, spec);
        return typeof tables === "string"
          ? { ok: false, reason: tables }
          : finishEntities(spec, tables);
      }
      break;
    }
  }
  if (evaluate === undefined)
    return {
      ok: false,
      reason: `reader ${spec.reader} needs Kibi's code evaluator`,
    };
  const evaluated = await evaluate(workspaceRoot, spec);
  if (!evaluated.ok) return evaluated;
  if (spec.reader === "references")
    return {
      ok: true,
      model: { members: sortedUnique(evaluated.members ?? []) },
    };
  if (spec.reader === "prolog")
    return {
      ok: true,
      model: {
        members: sortedUnique(evaluated.members ?? []),
        sequence: evaluated.sequence ?? [],
      },
    };
  if (spec.reader === "routes") {
    const routes = selectedRoutes(spec, evaluated.routes ?? []).sort((a, b) =>
      `${a.path} ${a.method}` < `${b.path} ${b.method}` ? -1 : 1,
    );
    if (typeof spec.path_prefix === "string" && routes.length === 0)
      return {
        ok: false,
        reason: `no route of ${spec.export} is under ${spec.path_prefix}`,
      };
    const members =
      spec.select === "middleware"
        ? routes.flatMap((route) =>
            route.middleware.map(
              (name) => `${route.method} ${route.path} ${name}`,
            ),
          )
        : routes.map((route) => `${route.method} ${route.path}`);
    return { ok: true, model: { members: sortedUnique(members), routes } };
  }
  return finishEntities(spec, evaluated.entities ?? []);
}

/** What the CLI's code evaluator returns for a reader that runs code. */
export type SourceCodeEvaluation =
  | {
      ok: true;
      members?: string[];
      /** The prolog reader's members in file order, duplicates kept. */
      sequence?: string[];
      entities?: SourceEntity[];
      routes?: SourceRoute[];
    }
  | { ok: false; reason: string };

export type SourceCodeEvaluator = (
  workspaceRoot: string,
  spec: SourceSpec,
) => Promise<SourceCodeEvaluation>;

/** A short description of a spec, for messages. */
export function describeSource(spec: SourceSpec): string {
  switch (spec.reader) {
    case "json":
    case "yaml":
    case "openapi":
      return `${spec.reader} ${spec.file}${spec.path ? ` at ${spec.path}` : ""}${spec.field ? ` (${spec.field} of each item)` : ""}`;
    case "glob":
      return `files matching ${globList(spec.pattern).join(", ")}`;
    case "references":
      return `${spec.extract} references in ${globList(spec.files).join(", ")}`;
    case "schema":
      return `${spec.format} schema ${spec.file ?? globList(spec.files).join(", ")}${spec.table ? ` (tables ${spec.table})` : ""}`;
    case "routes":
      return `routes of ${spec.export} in ${spec.file}${spec.path_prefix ? ` under ${spec.path_prefix}` : ""}`;
    case "validator":
      return `validator ${spec.export} in ${spec.file}`;
    case "prolog":
      return `${spec.functor} facts in ${spec.file}${spec.arg ? ` (argument ${spec.arg})` : ""}`;
  }
}

/** Unresolved references, as one rejection reason naming the first few. */
export function unresolvedReason(
  what: string,
  unresolved: readonly UnresolvedReference[],
): string {
  const shown = unresolved
    .slice(0, 5)
    .map((row) => `${row.file}:${row.line} ${row.text}`)
    .join("; ");
  return `Kibi cannot read ${unresolved.length} ${what} statically, so the set is not known exactly: ${shown}${unresolved.length > 5 ? "; ..." : ""}`;
}
