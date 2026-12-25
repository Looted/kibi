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
        out.push({
          id: `source-glob:${globList(spec.files).join(",")}`,
          hash: sha256(matched.join("\n")),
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
  // `export * from` is read through its `from`.
  /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+|\brequire\s*\(\s*)["']([^"']+)["']/g;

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
    const aliases = tsconfigAliases(workspaceRoot, current);
    for (const match of text.matchAll(IMPORT_SPECIFIER)) {
      const resolved = resolveModule(
        workspaceRoot,
        current,
        match[1] as string,
        aliases,
      );
      if (resolved !== null && !seen.has(resolved)) {
        seen.add(resolved);
        queue.push(resolved);
      }
    }
  }
  seen.delete(start);
  return [...seen].sort();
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

// SQL migrations are tokenised once and replayed statement by statement. A
// statement is applied, known to leave tables, columns, nullability and
// foreign keys alone, or refused: nothing is skipped by default.

function refuse(reason: string): never {
  throw new Error(reason);
}

type SqlToken = {
  kind: "word" | "quoted" | "string" | "dollar" | "punct";
  /** The token as written. */
  raw: string;
  /** The name a quoted token holds, or the text of a string or $$ body. */
  value: string;
  /** What keywords compare with: the lowercase word, or the punctuation. */
  key: string;
  start: number;
  end: number;
};

const TABLE_DDL_TEXT =
  /\b(?:create|alter|drop)\s+(?:(?:or\s+replace|global|local|unlogged|foreign|virtual)\s+)*(?:table|schema|domain)\b/i;

// psql's own commands in a pg_dump file, which change no schema.
const PSQL_NEUTRAL =
  /\\(?:restrict|unrestrict|connect|c|echo|set|encoding|pset|timing)\b[^\n]*/y;

// The end of a /* comment */, which PostgreSQL nests.
function commentEnd(text: string, from: number): number {
  const mark = /\/\*|\*\//g;
  mark.lastIndex = from;
  let depth = 0;
  for (let found = mark.exec(text); found; found = mark.exec(text)) {
    if (found[0] === "/*") depth++;
    else if (--depth === 0) return mark.lastIndex;
  }
  return refuse("a /* comment is never closed");
}

// The end of a quoted name or string. A doubled quote stays inside, and so
// does a backslashed one in an E'...' string.
function quoteEnd(
  text: string,
  from: number,
  close: string,
  escapes: boolean,
): number {
  // Stryker disable next-line EqualityOperator: one step past the end reads undefined, which matches nothing.
  for (let at = from + 1; at < text.length; at++) {
    if (escapes && text[at] === "\\") at++;
    else if (text[at] === close) {
      if (text[at + 1] !== close) return at + 1;
      at++;
    }
  }
  return refuse(`a ${text[from]} quote is never closed`);
}

// In 'it\'s' MySQL keeps the quote inside the string and PostgreSQL ends the
// string there, so text that goes on after it has no one reading.
function ambiguousBackslash(text: string, end: number): boolean {
  const slashes = /\\*$/.exec(text.slice(0, end - 1))?.[0].length as number;
  return slashes % 2 === 1 && /^[^\s,);|\]:.]/.test(text.slice(end));
}

// The statements of a file, as tokens, split at semicolons outside quotes,
// comments, parentheses and the BEGIN ... END body of a trigger or routine.
function sqlStatements(text: string): SqlToken[][] {
  const statements: SqlToken[][] = [];
  let current: SqlToken[] = [];
  let depth = 0;
  let block = 0;
  let at = 0;
  const lexeme =
    /\s|--[^\n]*|\/\*|['"`[]|\$(?:[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$|\$?[\w\u0080-\uffff][\w$\u0080-\uffff]*|./sy;
  const flush = () => {
    if (current.length > 0) statements.push(current);
    current = [];
  };
  const push = (kind: SqlToken["kind"], end: number, value: string) => {
    const raw = text.slice(at, end);
    // Quoted text keeps its quotes here, so it never compares as a keyword.
    const key = raw.toLowerCase();
    current.push({ kind, raw, value, key, start: at, end });
    at = end;
  };
  while (at < text.length) {
    lexeme.lastIndex = at;
    const found = (lexeme.exec(text) as RegExpExecArray)[0];
    const next = at + found.length;
    const previous = current.at(-1);
    if (/^\s/.test(found)) at = next;
    else if (found.startsWith("--")) {
      // Drizzle ends a statement with this comment alone.
      if (/^-->\s*statement-breakpoint/.test(found) && block === 0) {
        if (depth !== 0) refuse("a statement ends inside parentheses");
        flush();
      }
      at = next;
    } else if (found === "/*") {
      const end = commentEnd(text, at);
      // MySQL runs what /*! ... */ holds.
      const body = text.slice(at, end);
      if (body.startsWith("/*!") && TABLE_DDL_TEXT.test(body))
        refuse(`Kibi cannot read this statement (${body.slice(0, 80)})`);
      at = end;
    } else if (found === "'") {
      const escapes = previous?.key === "e" && previous.end === at;
      const end = quoteEnd(text, at, "'", escapes);
      if (!escapes && ambiguousBackslash(text, end))
        refuse(`cannot tell where a string ends (${text.slice(at, end + 20)})`);
      push("string", end, text.slice(at + 1, end - 1).replaceAll("''", "'"));
    } else if (found === '"' || found === "`") {
      const end = quoteEnd(text, at, found, false);
      push(
        "quoted",
        end,
        text.slice(at + 1, end - 1).replaceAll(found + found, found),
      );
    } else if (found === "[") {
      // text[], int[3], ARRAY[...] and x[1] are brackets; [dbo] is a name.
      const bracket =
        /^\[\s*[\]\d['-]/.test(text.slice(at)) ||
        previous?.key === "array" ||
        (previous?.end === at &&
          (previous.kind !== "punct" || among(previous.key, ") ] [")));
      // Stryker disable next-line StringLiteral: what follows a [ is a bracket whatever its kind.
      if (bracket) push("punct", next, "[");
      else {
        const end = quoteEnd(text, at, "]", false);
        push("quoted", end, text.slice(at + 1, end - 1));
      }
    } else if (
      found.length > 1 &&
      found.startsWith("$") &&
      found.endsWith("$")
    ) {
      const close = text.indexOf(found, next);
      if (close === -1) refuse(`a ${found} body is never closed`);
      push("dollar", close + found.length, text.slice(next, close));
    } else if (/[\w$\u0080-\uffff]/.test(found)) push("word", next, found);
    else if (found === ";" && depth === 0 && block === 0) {
      at = next;
      const copy =
        current[0]?.key === "copy" && hasKeys(current, "from", "stdin");
      flush();
      if (copy) {
        // pg_dump writes a COPY's rows after it, up to a line with \.
        const data = /^\\\./gm;
        data.lastIndex = at;
        if (!data.exec(text)) refuse("a COPY ... FROM stdin has no end line");
        at = data.lastIndex;
      }
    } else {
      PSQL_NEUTRAL.lastIndex = at;
      const command = current.length === 0 ? PSQL_NEUTRAL.exec(text) : null;
      if (command) {
        at = PSQL_NEUTRAL.lastIndex;
        continue;
      }
      if (found === "(") depth++;
      if (found === ")" && --depth < 0) refuse("a ) closes nothing");
      push("punct", next, found);
      continue;
    }
    const word = current.at(-1);
    if (word?.kind !== "word" || word.end !== at || !isRoutine(current))
      continue;
    if (word.key === "begin") block++;
    else if (block === 0) continue;
    else if (word.key === "case") block++;
    else if (
      word.key === "end" &&
      !/^\s+(?:if|loop|while|repeat)\b/i.test(text.slice(at, at + 20))
    )
      block--;
  }
  if (depth !== 0 || block !== 0) refuse("a ( or a BEGIN is never closed");
  flush();
  return statements;
}

// Whether a keyword or punctuation is one of the space-separated words.
function among(key: string | undefined, words: string): boolean {
  return words.split(" ").includes(key as string);
}

function lastKey(tokens: readonly SqlToken[]): string | undefined {
  return (tokens.at(-1) as SqlToken).key;
}

// Whether the tokens hold these words next to each other.
function hasKeys(tokens: readonly SqlToken[], ...keys: string[]): boolean {
  return tokens.some((_, at) =>
    keys.every((key, offset) => tokens[at + offset]?.key === key),
  );
}

function isRoutine(tokens: readonly SqlToken[]): boolean {
  return (
    (tokens[0] as SqlToken).key === "create" &&
    tokens.some((t) => among(t.key, "trigger function procedure"))
  );
}

// A statement as one line, comments dropped, for messages and patterns.
function sqlText(tokens: readonly SqlToken[]): string {
  return tokens
    .map((token, at) =>
      at > 0 && token.start > (tokens[at - 1] as SqlToken).end
        ? ` ${token.raw}`
        : token.raw,
    )
    .join("");
}

function unreadable(tokens: readonly SqlToken[]): never {
  return refuse(
    `Kibi cannot read this statement (${sqlText(tokens).slice(0, 80)})`,
  );
}

function unreadableTable(tokens: readonly SqlToken[]): never {
  return refuse(
    `Kibi cannot read this CREATE TABLE form (${sqlText(tokens).slice(0, 80)})`,
  );
}

/** A table or column as a statement names it. */
type SqlName = {
  schema?: string;
  /** The spelling as written, quotes removed. */
  name: string;
  /** What the database compares: unquoted names fold to lowercase. */
  identity: string;
};

class SqlCursor {
  at = 0;
  constructor(readonly tokens: readonly SqlToken[]) {}
  peek(ahead = 0): SqlToken | undefined {
    return this.tokens[this.at + ahead];
  }
  get key(): string | undefined {
    return this.peek()?.key;
  }
  get done(): boolean {
    return this.at >= this.tokens.length;
  }
  is(...keys: string[]): boolean {
    return keys.every((key, ahead) => this.peek(ahead)?.key === key);
  }
  take(...keys: string[]): boolean {
    if (!this.is(...keys)) return false;
    this.at += keys.length;
    return true;
  }
  /** Skips any of these words. */
  skip(words: string): void {
    while (among(this.key, words)) this.at++;
  }
  /** A name, schema-qualified or not, or null when none is here. */
  name(): SqlName | null {
    const parts: SqlToken[] = [];
    do {
      const part = this.peek();
      if (
        part === undefined ||
        !(
          part.kind === "quoted" ||
          (part.kind === "word" && /^[^\d$]/.test(part.raw))
        )
      )
        return null;
      parts.push(part);
      this.at++;
    } while (this.take("."));
    const last = parts.at(-1) as SqlToken;
    const schema = parts.at(-2);
    return {
      ...(schema ? { schema: schema.value.toLowerCase() } : {}),
      name: last.value,
      identity: last.kind === "word" ? last.raw.toLowerCase() : last.value,
    };
  }
  /** The tokens inside the parentheses here, or null when there are none. */
  group(): SqlToken[] | null {
    if (this.key !== "(") return null;
    const start = this.at;
    let depth = 0;
    do {
      const key = (this.tokens[this.at] as SqlToken).key;
      if (key === "(") depth++;
      if (key === ")") depth--;
      this.at++;
    } while (depth > 0);
    return this.tokens.slice(start + 1, this.at - 1);
  }
  rest(): SqlToken[] {
    return this.tokens.slice(this.at);
  }
}

// The parts between top-level commas; a trailing comma adds no part.
function splitCommas(tokens: readonly SqlToken[]): SqlToken[][] {
  const parts: SqlToken[][] = [[]];
  let depth = 0;
  for (const token of tokens) {
    if (token.key === "(" || token.key === "[") depth++;
    if (token.key === ")" || token.key === "]") depth--;
    if (token.key === "," && depth === 0) parts.push([]);
    else (parts.at(-1) as SqlToken[]).push(token);
  }
  if ((parts.at(-1) as SqlToken[]).length === 0) parts.pop();
  return parts;
}

// The column names of a parenthesised list. MySQL may follow one with a
// prefix length and a direction.
function nameList(cursor: SqlCursor): string[] {
  const group = cursor.group();
  if (group === null) unreadable(cursor.tokens);
  return splitCommas(group).map((part) => {
    const at = new SqlCursor(part);
    const name = at.name()?.name;
    at.group();
    at.skip("asc desc");
    if (name === undefined || !at.done) unreadable(cursor.tokens);
    return name;
  });
}

// The tokens outside every parenthesis.
function outside(tokens: readonly SqlToken[]): SqlToken[] {
  let depth = 0;
  return tokens.filter((token) => {
    if (token.key === ")") depth--;
    const top = depth === 0;
    if (token.key === "(") depth++;
    return top;
  });
}

// Schemas an unqualified name stands for in PostgreSQL, SQL Server, SQLite.
function namedSchema(schema: string | undefined): string {
  return schema === undefined || among(schema, "public dbo main") ? "" : schema;
}

type ForeignKey = {
  columns: string[];
  target: SqlName;
  targetColumns: string[];
  onDelete: string;
  /** The name DROP CONSTRAINT uses, lowercase. */
  constraint: string;
};

type SqlColumnState = {
  name: string;
  nullable: boolean;
  identity: string;
  type: string | undefined;
  generated: boolean;
};

type SqlTable = {
  name: string;
  identity: string;
  schema: string | undefined;
  /** Columns by lowercase name. */
  columns: Map<string, SqlColumnState>;
  primaryKey: string[];
  foreignKeys: ForeignKey[];
};

// PostgreSQL keeps 63 characters of a name.
const constraintKey = (name: string) => name.toLowerCase().slice(0, 63);

const SERIAL_TYPES = new Set([
  "serial",
  "serial2",
  "serial4",
  "serial8",
  "smallserial",
  "bigserial",
]);

// MySQL's KEY [name] (columns), against a column named key: key varchar(10).
function mysqlIndex(cursor: SqlCursor): boolean {
  const special = cursor.key === "fulltext" || cursor.key === "spatial";
  if (special && among(cursor.peek(1)?.key, "key index")) return true;
  if (!special && !among(cursor.key, "key index")) return false;
  const name = cursor.peek(1);
  if (name?.key === "(" || name?.key === "using") return true;
  const after = cursor.peek(2);
  if (after?.key === "using") return true;
  if (after?.key !== "(") return false;
  // A type's parentheses hold numbers, max, strings or geometry's words.
  const argument = cursor.peek(3) as SqlToken;
  return !(
    argument.kind === "string" ||
    argument.key === "max" ||
    /^\d/.test(argument.raw) ||
    among((name as SqlToken).key, "geometry geography")
  );
}

type Constraint = {
  kind?: "primary" | "foreign";
  name?: string | undefined;
};

// A constraint that names no column and no foreign key.
const OTHER_CONSTRAINT: Constraint = {};

// The table constraint that starts here, or null when a column does. The
// cursor is left after the constraint's keywords.
function tableConstraint(cursor: SqlCursor): Constraint | null {
  let name: string | undefined;
  const named = cursor.take("constraint");
  if (named && !among(cursor.key, "primary unique foreign check exclude"))
    name = cursor.name()?.name;
  if (cursor.take("primary", "key")) return { kind: "primary", name };
  if (cursor.take("foreign", "key")) return { kind: "foreign", name };
  const next = cursor.peek(1)?.key;
  if (
    cursor.key === "unique" ||
    (cursor.key === "check" && next === "(") ||
    (cursor.key === "exclude" && among(next, "( using")) ||
    mysqlIndex(cursor)
  )
    return OTHER_CONSTRAINT;
  if (named || cursor.key === "like" || cursor.is("period", "for"))
    unreadable(cursor.tokens);
  return null;
}

// The ON DELETE action a foreign key's trailing clauses name.
function onDelete(tokens: readonly SqlToken[]): string {
  const action =
    /\bon delete (cascade|restrict|set null|set default|no action)\b/i.exec(
      sqlText(tokens),
    )?.[1];
  return action === undefined ? "" : ` on delete ${action.toLowerCase()}`;
}

class SqlReplay {
  private tables = new Map<string, SqlTable>();
  private temporary = new Set<string>();
  private routines = new Set<string>();
  private ddlRoutines = new Set<string>();
  private searchPath = false;
  /** Whether a CREATE TABLE was read. */
  created = false;
  /** Foreign keys of the table being created, added when it is complete. */
  private later: (() => void)[] | null = null;
  /** Set while applying the one statement of a DO block that skips duplicates. */
  private tolerant = false;

  // The replayed table a name means, "temporary" for a temporary table, or
  // undefined.
  private find(ref: SqlName): SqlTable | "temporary" | undefined {
    const key = ref.identity.toLowerCase();
    if (
      this.temporary.has(key) &&
      (ref.schema === undefined || ref.schema === "pg_temp")
    )
      return "temporary";
    const table = this.tables.get(key);
    if (table === undefined || ref.schema === undefined) return table;
    if (table.schema !== undefined)
      return namedSchema(table.schema) === namedSchema(ref.schema)
        ? table
        : undefined;
    if (namedSchema(ref.schema) === "") return table;
    if (this.searchPath)
      refuse(
        `cannot tell whether ${ref.schema}.${ref.name} is the table ${table.name}, which was created under a changed search_path`,
      );
    return undefined;
  }

  private table(ref: SqlName): SqlTable | undefined {
    const found = this.find(ref);
    return found === "temporary" ? undefined : found;
  }

  private column(table: SqlTable, name: string): SqlColumnState | undefined {
    return table.columns.get(name.toLowerCase());
  }

  // A name the database tells apart from one that differs only in case would
  // merge with it here.
  private distinct(
    existing: { identity: string; name: string } | undefined,
    ref: SqlName,
  ): void {
    if (existing !== undefined && existing.identity !== ref.identity)
      refuse(
        `${existing.name} and ${ref.name} differ only in case, so Kibi cannot tell them apart`,
      );
  }

  private addForeignKey(
    table: SqlTable,
    name: string | undefined,
    columns: string[],
    cursor: SqlCursor,
  ): void {
    if (this.later !== null) {
      // It may point at a primary key of this table, declared later.
      const here = new SqlCursor(cursor.tokens);
      here.at = cursor.at;
      this.later.push(() => this.addForeignKey(table, name, columns, here));
      return;
    }
    const target = cursor.name();
    if (target === null) unreadable(cursor.tokens);
    let targetColumns: string[];
    if (cursor.key === "(") targetColumns = nameList(cursor);
    else {
      // Without a column list the key points at the target's primary key.
      const referenced = this.table(target);
      if (referenced === undefined || referenced.primaryKey.length === 0)
        refuse(
          `a foreign key of ${table.name} references ${target.name} without naming columns, and Kibi read no primary key of it`,
        );
      targetColumns = referenced.primaryKey;
    }
    let constraint = constraintKey(
      name ?? `${table.name}_${columns.join("_")}_fkey`,
    );
    const taken = () =>
      table.foreignKeys.some((fk) => fk.constraint === constraint);
    if (name !== undefined && taken()) {
      if (this.tolerant) return;
      refuse(`${table.name} already has a constraint ${name}`);
    }
    // PostgreSQL numbers the default names of further keys on the same columns.
    const base = constraint;
    for (let n = 1; taken(); n++) constraint = `${base}${n}`;
    table.foreignKeys.push({
      columns,
      target,
      targetColumns,
      onDelete: onDelete(cursor.rest()),
      constraint,
    });
  }

  private setPrimaryKey(table: SqlTable, columns: string[]): void {
    table.primaryKey = columns;
    for (const name of columns) {
      const column = this.column(table, name);
      if (column) column.nullable = false;
    }
  }

  // One column definition, with its inline constraints read outside every
  // parenthesis.
  private addColumn(
    table: SqlTable,
    definition: readonly SqlToken[],
    ifNotExists: boolean,
  ): void {
    const cursor = new SqlCursor(definition);
    const ref = cursor.name();
    if (ref === null || ref.schema !== undefined) unreadable(definition);
    const existing = this.column(table, ref.name);
    this.distinct(existing, ref);
    if (existing !== undefined) {
      if (ifNotExists || this.tolerant) return;
      refuse(`${table.name} already has a column ${ref.name}`);
    }
    const typeAt = new SqlCursor(definition.slice(cursor.at));
    const type = typeAt.name()?.identity.toLowerCase();
    const column: SqlColumnState = {
      name: ref.name,
      identity: ref.identity,
      type,
      generated: false,
      nullable: !SERIAL_TYPES.has(type as string),
    };
    table.columns.set(ref.name.toLowerCase(), column);
    let constraint: string | undefined;
    while (!cursor.done) {
      if (cursor.group() !== null) continue;
      if (cursor.take("constraint")) constraint = cursor.name()?.name;
      else if (cursor.take("not", "null") || cursor.take("as", "identity"))
        column.nullable = false;
      else if (cursor.take("primary", "key"))
        this.setPrimaryKey(table, [ref.name]);
      else if (cursor.is("as", "(")) {
        column.generated = true;
        cursor.at++;
      } else if (cursor.take("references"))
        this.addForeignKey(table, constraint, [ref.name], cursor);
      else cursor.at++;
    }
  }

  private tableElement(table: SqlTable, element: SqlToken[]): void {
    const cursor = new SqlCursor(element);
    const constraint = tableConstraint(cursor);
    if (constraint === null) this.addColumn(table, element, false);
    else if (constraint.kind === "primary") this.applyPrimaryKey(table, cursor);
    else if (constraint.kind === "foreign")
      this.applyForeignKey(table, constraint.name, cursor);
  }

  private applyPrimaryKey(table: SqlTable, cursor: SqlCursor): void {
    // MySQL may say USING BTREE first. PostgreSQL's USING INDEX names no
    // columns, so it has no list to read.
    while (!cursor.done && cursor.key !== "(") cursor.at++;
    this.setPrimaryKey(table, nameList(cursor));
  }

  private applyForeignKey(
    table: SqlTable,
    name: string | undefined,
    cursor: SqlCursor,
  ): void {
    // MySQL allows an index name before the column list.
    cursor.name();
    const columns = nameList(cursor);
    if (!cursor.take("references")) unreadable(cursor.tokens);
    this.addForeignKey(table, name, columns, cursor);
  }

  private createTable(
    tokens: SqlToken[],
    cursor: SqlCursor,
    temporary: boolean,
  ): void {
    const ifNotExists = cursor.take("if", "not", "exists");
    const ref = cursor.name();
    if (ref === null) unreadableTable(tokens);
    const { name, identity, schema } = ref;
    const key = identity.toLowerCase();
    if (temporary) {
      this.temporary.add(key);
      return;
    }
    const existing = this.tables.get(key);
    this.distinct(existing, ref);
    if (existing !== undefined) {
      if (namedSchema(existing.schema) !== namedSchema(schema))
        refuse(
          `two schemas hold a table named ${name}, which Kibi cannot keep apart`,
        );
      if (ifNotExists || this.tolerant) return;
      refuse(`${name} is created twice`);
    }
    const body = cursor.group();
    // INHERITS, AS SELECT and LIKE take columns from elsewhere.
    if (
      body === null ||
      cursor.rest().some((t) => among(t.key, "inherits as select like"))
    )
      unreadableTable(tokens);
    const table: SqlTable = {
      name,
      identity,
      schema,
      columns: new Map(),
      primaryKey: [],
      foreignKeys: [],
    };
    this.tables.set(key, table);
    this.created = true;
    const later: (() => void)[] = [];
    this.later = later;
    for (const element of splitCommas(body)) this.tableElement(table, element);
    this.later = null;
    for (const add of later) add();
  }

  // Foreign keys that point at a table, with the table that holds each.
  private inbound(target: SqlTable): [SqlTable, ForeignKey][] {
    return [...this.tables.values()].flatMap((table) =>
      table.foreignKeys
        .filter((fk) => this.table(fk.target) === target)
        .map((fk): [SqlTable, ForeignKey] => [table, fk]),
    );
  }

  private removeForeignKeys(keys: readonly [SqlTable, ForeignKey][]): void {
    for (const [table, key] of keys)
      table.foreignKeys = table.foreignKeys.filter((fk) => fk !== key);
  }

  private dropTable(tokens: SqlToken[], cursor: SqlCursor): void {
    cursor.take("if", "exists");
    const cascade = lastKey(tokens) === "cascade";
    const list = cursor.rest();
    if (among(list.at(-1)?.key, "cascade restrict")) list.pop();
    for (const part of splitCommas(list)) {
      const at = new SqlCursor(part);
      const ref = at.name();
      if (ref === null || !at.done) unreadable(tokens);
      const found = this.find(ref);
      if (found === "temporary")
        this.temporary.delete(ref.identity.toLowerCase());
      else if (found !== undefined) {
        if (cascade) this.removeForeignKeys(this.inbound(found));
        this.tables.delete(found.identity.toLowerCase());
      }
    }
  }

  private renameTable(table: SqlTable, to: SqlName): void {
    const key = to.identity.toLowerCase();
    if (this.tables.has(key) && this.tables.get(key) !== table)
      refuse(`${table.name} is renamed to ${to.name}, which exists`);
    for (const [, fk] of this.inbound(table))
      fk.target = { ...fk.target, name: to.name, identity: to.identity };
    this.tables.delete(table.identity.toLowerCase());
    table.name = to.name;
    table.identity = to.identity;
    this.tables.set(key, table);
  }

  private renameColumn(table: SqlTable, from: string, to: SqlName): void {
    const rename = (names: string[]) =>
      names.map((n) => (n.toLowerCase() === from.toLowerCase() ? to.name : n));
    const column = this.column(table, from);
    if (column) {
      const taken = this.column(table, to.name);
      if (taken && taken !== column)
        refuse(`${table.name}.${from} is renamed to ${to.name}, which exists`);
      table.columns.delete(from.toLowerCase());
      column.name = to.name;
      column.identity = to.identity;
      table.columns.set(to.name.toLowerCase(), column);
    }
    for (const [, fk] of this.inbound(table))
      fk.targetColumns = rename(fk.targetColumns);
    for (const fk of table.foreignKeys) fk.columns = rename(fk.columns);
    table.primaryKey = rename(table.primaryKey);
  }

  private dropColumn(table: SqlTable, name: string, cascade: boolean): void {
    const holds = (names: string[]) =>
      names.some((n) => n.toLowerCase() === name.toLowerCase());
    if (cascade)
      this.removeForeignKeys(
        this.inbound(table).filter(([, fk]) => holds(fk.targetColumns)),
      );
    table.columns.delete(name.toLowerCase());
    table.foreignKeys = table.foreignKeys.filter((fk) => !holds(fk.columns));
    if (holds(table.primaryKey)) table.primaryKey = [];
  }

  // Returns why the action cannot be applied, or null.
  private dropConstraint(
    table: SqlTable,
    name: string,
    ifExists: boolean,
    cascade: boolean,
  ): string | null {
    const key = constraintKey(name);
    if (table.foreignKeys.some((fk) => fk.constraint === key)) {
      table.foreignKeys = table.foreignKeys.filter(
        (fk) => fk.constraint !== key,
      );
      return null;
    }
    // Dropping a primary or unique key CASCADE takes the keys that use it.
    if (cascade && this.inbound(table).length > 0)
      return `drops constraint ${key} CASCADE, and Kibi cannot tell which foreign keys go with it`;
    // With IF EXISTS a constraint the replay never declared is not there.
    // Without it the database had it, so a foreign key Kibi did not read
    // would leave the schema unknown.
    if (!ifExists && /(?:_fkey|_fk)$/i.test(key))
      return `drops constraint ${key}, a foreign key Kibi did not read`;
    return null;
  }

  private alterAction(table: SqlTable, action: SqlToken[]): string | null {
    const unknown = "cannot read this ALTER TABLE form";
    const cursor = new SqlCursor(action);
    const end = () => {
      const cascade = cursor.take("cascade");
      if (!cascade) cursor.take("restrict");
      return { cascade, done: cursor.done };
    };
    if (cursor.take("add")) {
      const column = cursor.take("column");
      const constraint = column ? null : tableConstraint(cursor);
      if (constraint === null) {
        const ifNotExists = cursor.take("if", "not", "exists");
        this.addColumn(table, cursor.rest(), ifNotExists);
      } else if (constraint.kind === "primary")
        this.applyPrimaryKey(table, cursor);
      else if (constraint.kind === "foreign")
        this.applyForeignKey(table, constraint.name, cursor);
      return null;
    }
    if (cursor.take("drop")) {
      if (cursor.take("primary", "key")) {
        table.primaryKey = [];
        return null;
      }
      const foreign = cursor.take("foreign", "key");
      if (foreign || cursor.take("constraint")) {
        const ifExists = cursor.take("if", "exists");
        const name = cursor.name()?.name;
        const { cascade, done } = end();
        if (name === undefined || !done) return unknown;
        if (
          foreign &&
          !table.foreignKeys.some((fk) => fk.constraint === constraintKey(name))
        )
          return `drops foreign key ${name}, which Kibi did not read`;
        return this.dropConstraint(table, name, ifExists, cascade);
      }
      // MySQL's DROP INDEX name, against a column named index.
      if (
        among(cursor.key, "index key") &&
        cursor.peek(1) !== undefined &&
        !among((cursor.peek(1) as SqlToken).key, "cascade restrict")
      )
        return null;
      cursor.take("column");
      cursor.take("if", "exists");
      const name = cursor.name()?.name;
      const { cascade, done } = end();
      if (name === undefined || !done) return unknown;
      this.dropColumn(table, name, cascade);
      return null;
    }
    if (cursor.take("rename")) {
      if (among(cursor.key, "index key")) return null;
      const constraint = cursor.take("constraint");
      if (!constraint) cursor.take("column");
      const from = cursor.name()?.name;
      const to = cursor.take("to") ? cursor.name() : null;
      // Without a first name no TO is read either.
      if (to === null || !cursor.done) return unknown;
      if (!constraint) this.renameColumn(table, from as string, to);
      else
        for (const fk of table.foreignKeys)
          if (fk.constraint === constraintKey(from as string))
            fk.constraint = constraintKey(to.name);
      return null;
    }
    if (cursor.take("set", "schema")) {
      const schema = cursor.name();
      if (schema === null) return unknown;
      table.schema = schema.identity.toLowerCase();
      return null;
    }
    const nullability = new SqlCursor(action);
    if (nullability.take("alter")) {
      nullability.take("column");
      const name = nullability.name()?.name;
      const set = nullability.take("set", "not", "null");
      // Without a name neither SET nor DROP NOT NULL follows.
      if (
        (set || nullability.take("drop", "not", "null")) &&
        nullability.done
      ) {
        const column = this.column(table, name as string);
        if (column) column.nullable = !set;
        return null;
      }
    }
    return SCHEMA_NEUTRAL_ALTER.test(sqlText(action)) ? null : unknown;
  }

  private alterTable(tokens: SqlToken[], cursor: SqlCursor): void {
    cursor.take("if", "exists");
    cursor.take("only");
    const ref = cursor.name();
    if (ref === null) unreadable(tokens);
    cursor.take("*");
    const found = this.find(ref);
    const rename = new SqlCursor(cursor.rest());
    const to = rename.take("rename", "to") ? rename.name() : null;
    if (found === "temporary") {
      if (to) {
        this.temporary.delete(ref.identity.toLowerCase());
        this.temporary.add(to.identity.toLowerCase());
      }
      return;
    }
    const actions = splitCommas(cursor.rest());
    // A statement-wide neutral form needs no table: RLS on a table another
    // tool created changes nothing Kibi reads.
    if (found === undefined) {
      if (
        actions.every(
          (action) =>
            /^(?:set schema|rename constraint)\b/i.test(sqlText(action)) ||
            SCHEMA_NEUTRAL_ALTER.test(sqlText(action)),
        )
      )
        return;
      refuse(`ALTER TABLE ${ref.name} before Kibi read its CREATE TABLE`);
    }
    if (to && rename.done) {
      this.renameTable(found, to);
      return;
    }
    const name = found.name;
    for (const action of actions) {
      const problem = this.alterAction(found, action);
      if (problem !== null)
        refuse(
          `ALTER TABLE ${name} ${problem} (${sqlText(tokens).slice(0, 80)}), so the schema after it is unknown`,
        );
    }
  }

  // Whether any replayed table may be in the schema.
  private mayHold(schema: string): boolean {
    return [...this.tables.values()].some((table) =>
      table.schema === undefined
        ? this.searchPath || namedSchema(schema) === ""
        : namedSchema(table.schema) === namedSchema(schema),
    );
  }

  private columns(): SqlColumnState[] {
    return [...this.tables.values()].flatMap((table) => [
      ...table.columns.values(),
    ]);
  }

  // DROP ... CASCADE also drops the columns that depend on what is dropped.
  private dropDependency(
    kind: string,
    cursor: SqlCursor,
    tokens: SqlToken[],
  ): void {
    if (lastKey(tokens) !== "cascade") return;
    cursor.take("if", "exists");
    const columns = this.columns();
    let lost: boolean;
    if (among(kind, "type domain")) {
      const types = splitCommas(cursor.rest()).map((part) =>
        new SqlCursor(part).name()?.identity.toLowerCase(),
      );
      lost = columns.some((column) => types.includes(column.type));
    } else if (among(kind, "function routine"))
      lost = columns.some((column) => column.generated);
    else lost = columns.length > 0;
    if (lost)
      refuse(
        `DROP ${kind.toUpperCase()} ... CASCADE may drop columns Kibi read (${sqlText(tokens).slice(0, 80)})`,
      );
  }

  // Whether the code holds table DDL, itself or through a routine that does.
  private holdsDdl(code: string): boolean {
    let tokens: SqlToken[];
    try {
      tokens = sqlStatements(code).flat();
    } catch {
      return TABLE_DDL_TEXT.test(code);
    }
    const dynamic = runsText(tokens);
    return tokens.some((token, at) => {
      if (token.kind === "dollar" || (dynamic && token.kind === "string"))
        return this.holdsDdl(token.value);
      if (this.calls(tokens, at)) return true;
      if (!among(token.key, "create alter drop")) return false;
      const object = new SqlCursor(tokens.slice(at + 1));
      object.skip("or replace global local unlogged foreign virtual");
      return among(object.key, "table schema domain");
    });
  }

  private calls(tokens: readonly SqlToken[], at: number): boolean {
    const token = tokens[at] as SqlToken;
    const named = token.kind === "word" || token.kind === "quoted";
    return (
      named &&
      this.ddlRoutines.has(token.value.toLowerCase()) &&
      (tokens[at + 1]?.key === "(" || tokens[at - 1]?.key === "call")
    );
  }

  private routine(tokens: SqlToken[], cursor: SqlCursor): void {
    const name = cursor.name()?.name.toLowerCase();
    if (name === undefined) unreadable(tokens);
    this.routines.add(name);
    const bodies = tokens.filter(
      (token, at) =>
        token.kind === "dollar" ||
        (token.kind === "string" && (tokens[at - 1] as SqlToken).key === "as"),
    );
    const atomic = tokens.findIndex((token) => token.key === "atomic");
    const holds =
      bodies.some((body) => this.holdsDdl(body.value)) ||
      // Stryker disable next-line ConditionalExpression,UnaryOperator: without ATOMIC the slice is the last token, which the bodies cover.
      (atomic !== -1 && this.holdsDdl(sqlText(tokens.slice(atomic))));
    if (holds) this.ddlRoutines.add(name);
    else this.ddlRoutines.delete(name);
  }

  private doBlock(tokens: SqlToken[]): void {
    const body = tokens.find((t) => t.kind === "dollar" || t.kind === "string");
    if (body === undefined) unreadable(tokens);
    const inner = sqlStatements(body.value);
    const flat = inner.flat();
    if (!this.holdsDdl(body.value)) {
      // PERFORM and EXECUTE run code Kibi cannot see.
      if (runsText(flat) || flat.some((t) => t.key === "perform"))
        unreadable(tokens);
      return;
    }
    // BEGIN statement; ... [EXCEPTION WHEN duplicate_... THEN null;] END
    const statements = [...inner];
    const last = statements.pop();
    if (
      statements.flat()[0]?.key !== "begin" ||
      sqlText(last as SqlToken[]).toLowerCase() !== "end"
    )
      unreadable(tokens);
    statements[0] = (statements[0] as SqlToken[]).slice(1);
    const handler = statements.findIndex((s) => s[0]?.key === "exception");
    let tolerant = false;
    if (handler !== -1) {
      const handlers = statements
        .splice(handler)
        .map((s) => sqlText(s))
        .join(" ");
      const skips =
        /exception( when duplicate_(?:object|table|column)( or duplicate_(?:object|table|column))* then null)+$/i;
      // A second statement would be rolled back with a duplicate first one.
      if (!skips.test(handlers) || statements.length !== 1) unreadable(tokens);
      tolerant = true;
    }
    for (const statement of statements) {
      const cursor = new SqlCursor(statement);
      if (
        !among(cursor.key, "create alter drop") ||
        !statement.some((t) => t.key === "table")
      )
        unreadable(tokens);
      this.tolerant = tolerant;
      this.apply(statement);
      this.tolerant = false;
    }
  }

  private selectInto(tokens: SqlToken[]): void {
    let depth = 0;
    for (const [at, token] of tokens.entries()) {
      if (token.key === "(") depth++;
      if (token.key === ")") depth--;
      if (token.key !== "into" || depth !== 0) continue;
      if (among((tokens[at - 1] as SqlToken).key, "insert merge")) continue;
      const cursor = new SqlCursor(tokens.slice(at + 1));
      const temporary = cursor.take("temp") || cursor.take("temporary");
      cursor.take("table");
      if (temporary) {
        const ref = cursor.name();
        if (ref === null) unreadable(tokens);
        this.temporary.add(ref.identity.toLowerCase());
      } else if (!among(cursor.key, "@ outfile dumpfile")) unreadable(tokens);
    }
  }

  /** Apply one statement, or refuse. */
  apply(tokens: SqlToken[]): void {
    const cursor = new SqlCursor(tokens);
    const verb = cursor.key as string;
    cursor.at++;
    if (
      tokens.some((t) => t.value.toLowerCase() === "search_path") &&
      among(verb, "set select alter")
    )
      this.searchPath = true;
    let kind: string | undefined;
    let temporary = false;
    let replace = false;
    if (among(verb, "create alter drop")) {
      const modifiers =
        "or replace global local temp temporary unlogged unique constraint recursive";
      while (among(cursor.key, modifiers)) {
        temporary ||= among(cursor.key, "temp temporary");
        replace ||= cursor.key === "replace";
        cursor.at++;
      }
      kind = cursor.key;
      cursor.at++;
    }
    const routine = among(kind, "function procedure routine");
    if (
      !routine &&
      !among(verb, "comment grant revoke") &&
      tokens.some((_, at) => this.calls(tokens, at))
    )
      refuse(
        `a routine that changes tables may run here (${sqlText(tokens).slice(0, 80)})`,
      );
    if (kind !== undefined) {
      this.define(tokens, cursor, { verb, kind, temporary, replace });
      return;
    }
    if (verb === "do") this.doBlock(tokens);
    else if (verb === "select" || verb === "with" || verb === "values")
      this.selectInto(tokens);
    else if (verb === "rename") this.renameStatement(tokens, cursor);
    else if (verb === "call") {
      const name = cursor.name()?.name.toLowerCase();
      if (!this.routines.has(name as string)) unreadable(tokens);
    } else if (
      !NEUTRAL_STATEMENTS.has(verb) ||
      (verb === "explain" && hasKeys(tokens, "create")) ||
      (verb === "prepare" && tokens[2]?.key === "from")
    )
      unreadable(tokens);
  }

  // MySQL's RENAME TABLE a TO b, c TO d.
  private renameStatement(tokens: SqlToken[], cursor: SqlCursor): void {
    if (!cursor.take("table")) unreadable(tokens);
    for (const part of splitCommas(cursor.rest())) {
      const at = new SqlCursor(part);
      const from = at.name();
      const to = at.take("to") ? at.name() : null;
      const table = from ? this.table(from) : undefined;
      if (table === undefined || to === null) unreadable(tokens);
      this.renameTable(table, to);
    }
  }

  private define(
    tokens: SqlToken[],
    cursor: SqlCursor,
    {
      verb,
      kind,
      temporary,
      replace,
    }: { verb: string; kind: string; temporary: boolean; replace: boolean },
  ): void {
    if (kind === "table") {
      if (verb === "alter") this.alterTable(tokens, cursor);
      else if (verb === "drop") this.dropTable(tokens, cursor);
      else if (replace) unreadableTable(tokens);
      else this.createTable(tokens, cursor, temporary);
      return;
    }
    if (verb === "drop") {
      if (kind === "schema") {
        cursor.take("if", "exists");
        for (const part of splitCommas(cursor.rest())) {
          const name = new SqlCursor(part).name();
          if (name === null || this.mayHold(name.identity.toLowerCase()))
            unreadable(tokens);
        }
        return;
      }
      if (among(kind, "type domain extension collation function routine"))
        this.dropDependency(kind, cursor, tokens);
      if (among(kind, "function procedure routine")) {
        cursor.take("if", "exists");
        const name = cursor.name()?.name.toLowerCase();
        this.ddlRoutines.delete(name as string);
        return;
      }
    } else if (among(kind, "function procedure") && verb === "create") {
      this.routine(tokens, cursor);
      return;
    } else if (kind === "schema") {
      // CREATE SCHEMA may create tables inline; ALTER SCHEMA may move them.
      const name = cursor.name();
      if (
        hasKeys(tokens, "table") ||
        (verb === "alter" &&
          (name === null || this.mayHold(name.identity.toLowerCase())))
      )
        unreadable(tokens);
      return;
    } else if (kind === "domain") {
      const top = outside(tokens);
      if (hasKeys(top, "not", "null") && !hasKeys(top, "drop", "not", "null"))
        unreadable(tokens);
      return;
    } else if (kind === "type") {
      const name = cursor.name();
      const to = cursor.take("rename", "to") ? cursor.name() : null;
      if (name && to)
        for (const column of this.columns())
          if (column.type === name.identity.toLowerCase())
            column.type = to.identity.toLowerCase();
      return;
    }
    if (kind === "foreign" ? cursor.key !== "data" : !NEUTRAL_OBJECTS.has(kind))
      unreadable(tokens);
  }

  /** The tables the replay ends with. */
  result(): Table[] {
    return [...this.tables.values()].map((table) => {
      const spelled = (of: SqlTable | undefined, name: string) =>
        (of && this.column(of, name)?.name) ?? name;
      return {
        name: table.name,
        columns: new Map(
          [...table.columns.values()].map((column) => [
            column.name,
            { name: column.name, nullable: column.nullable, optional: false },
          ]),
        ),
        foreignKeys: table.foreignKeys.map((fk) => {
          const target = this.table(fk.target);
          const from = fk.columns.map((c) => spelled(table, c)).join(",");
          const to = fk.targetColumns.map((c) => spelled(target, c)).join(",");
          return `${table.name}.${from}->${target?.name ?? fk.target.name}.${to}${fk.onDelete}`;
        }),
      };
    });
  }
}

// Whether code runs SQL text it builds: EXECUTE, other than a trigger's
// EXECUTE FUNCTION.
function runsText(tokens: readonly SqlToken[]): boolean {
  return tokens.some(
    (token, at) =>
      token.key === "execute" &&
      !among(tokens[at + 1]?.key, "function procedure"),
  );
}

// Objects that hold no table column, nullability or foreign key.
const NEUTRAL_OBJECTS = new Set([
  "access",
  "aggregate",
  "cast",
  "collation",
  "conversion",
  "database",
  "default",
  "domain",
  "event",
  "extension",
  "function",
  "group",
  "index",
  "language",
  "large",
  "materialized",
  "operator",
  "policy",
  "procedure",
  "publication",
  "role",
  "routine",
  "rule",
  "sequence",
  "server",
  "statistics",
  "subscription",
  "system",
  "tablespace",
  "text",
  "transform",
  "trigger",
  "type",
  "user",
  "view",
]);

// Statements that change no table, column, nullability or foreign key.
const NEUTRAL_STATEMENTS = new Set([
  "abort",
  "analyze",
  "attach",
  "begin",
  "checkpoint",
  "close",
  "cluster",
  "comment",
  "commit",
  "copy",
  "deallocate",
  "declare",
  "delete",
  "detach",
  "discard",
  "end",
  "execute",
  "explain",
  "fetch",
  "grant",
  "insert",
  "listen",
  "lock",
  "merge",
  "move",
  "notify",
  "pragma",
  "prepare",
  "reassign",
  "refresh",
  "reindex",
  "release",
  "replace",
  "reset",
  "revoke",
  "rollback",
  "savepoint",
  "security",
  "set",
  "show",
  "start",
  "truncate",
  "unlisten",
  "unlock",
  "update",
  "use",
  "vacuum",
]);

// ALTER TABLE actions that change neither the columns, their nullability nor
// the foreign keys: row level security, triggers, ownership, storage,
// defaults, column types, statistics and comments.
const SCHEMA_NEUTRAL_ALTER =
  /^(?:(?:enable|disable|force|no force) row level security|(?:enable|disable) (?:always |replica )?(?:trigger|rule)\b|replica identity\b|owner to\b|set (?:tablespace|logged|unlogged|without (?:oids|cluster)|access method)\b|set ?\(|reset ?\(|cluster on\b|inherit\b|no inherit\b|validate constraint\b|alter constraint\b|alter (?:column )?(?:"[^"]*"|\S+) (?:set default|drop default|(?:set data )?type|set statistics|set storage|set compression|add generated|set generated|drop identity|drop expression|reset ?\(|set ?\(|options ?\())/i;

function readSqlSchema(
  workspaceRoot: string,
  spec: SourceSpec,
): Table[] | string {
  const files = matchWorkspaceFiles(workspaceRoot, globList(spec.files));
  if (files.length === 0)
    return `${globList(spec.files).join(", ")} matches no file`;
  const replay = new SqlReplay();
  for (const file of files) {
    // Every matched file is a regular file inside the workspace.
    const text = readText(workspaceRoot, file) as string;
    try {
      for (const statement of sqlStatements(text)) replay.apply(statement);
    } catch (error) {
      // A refusal, or a statement the replay could not finish reading.
      return `${file}: ${(error as Error).message}`;
    }
  }
  // A replay that read no table proves nothing about the schema: a
  // mistyped pattern or a folder of TypeScript migrations would otherwise
  // pass every subset_of and excludes fact.
  if (!replay.created)
    return `${globList(spec.files).join(", ")} holds no CREATE TABLE statement Kibi can read (${files.length} file${files.length === 1 ? "" : "s"})`;
  return replay.result();
}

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
      if (spec.format === "sql") {
        const tables = readSqlSchema(workspaceRoot, spec);
        return typeof tables === "string"
          ? { ok: false, reason: tables }
          : finishEntities(spec, tables);
      }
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
