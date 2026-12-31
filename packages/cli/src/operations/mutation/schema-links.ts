/**
 * Implements links to objects of a SQL schema: the name an entry may use and
 * the object it means. The symbol record keeps the object's full name as its
 * title and a migration of its schema as its sourceFile, and nothing else.
 */
import { existsSync } from "node:fs";
import path from "node:path";
import type { SchemaObjectV1 } from "@getkibi/plugin-sdk";
import {
  type MigrationSchema,
  isSchemaMigration,
  readMigrationSchema,
} from "../../plugins/schema-sources.js";
import { matchWorkspaceFiles } from "../../public/proof-sources.js";
import { normalizeRepoRelativePath } from "../../utils/repo-relative-path.js";

export type { MigrationSchema };

const matcher =
  (workspaceRoot: string) =>
  (patterns: readonly string[], exclude?: readonly string[]) =>
    matchWorkspaceFiles(workspaceRoot, patterns, exclude);

/** The schema `file` is a migration of; nothing for any other file. */
export function workspaceSchema(
  workspaceRoot: string,
  file: string,
): Promise<MigrationSchema | undefined> {
  return readMigrationSchema(workspaceRoot, file, matcher(workspaceRoot));
}

/**
 * The words before an object's own name. A record of a migration is a schema
 * object when its title starts with one of them.
 */
const KIND =
  /^(table|column|constraint|unique index|index|policy|trigger|function|aggregate|enum|composite type|sequence|view|materialized view|virtual table) +(?=\S)/;

/** `name` as its kind and the rest, such as `policy` and `docs.tenant`. */
export function objectNameParts(name: string): { kind: string; bare: string } {
  const found = KIND.exec(name);
  return found === null
    ? { kind: "", bare: name }
    : { kind: found[1] as string, bare: name.slice(found[0].length) };
}

/**
 * Whether `file` is a migration of a configured schema, read from the
 * configuration alone, so no migration runs and no plugin is loaded.
 */
export function isMigrationFile(workspaceRoot: string, file: string): boolean {
  try {
    return isSchemaMigration(workspaceRoot, file, matcher(workspaceRoot));
  } catch {
    // A configuration that cannot be read configures no schema here.
    return false;
  }
}

/** Whether a symbol record stands for a schema object. */
export function isSchemaObjectRecord(
  workspaceRoot: string,
  sourceFile: string,
  title: string,
): boolean {
  return (
    objectNameParts(title).kind !== "" &&
    isMigrationFile(workspaceRoot, sourceFile)
  );
}

/**
 * Whether the stored record of a schema object is that of an object of this
 * schema: its file is one of the migrations, or is gone, as after a squash,
 * and the patterns of this entry alone would have run it.
 */
export function recordsSchemaFile(
  workspaceRoot: string,
  stored: string,
  schema: Readonly<{
    files: ReadonlySet<string>;
    held: (file: string) => boolean;
  }>,
): boolean {
  if (schema.files.has(stored)) return true;
  return (
    /\.sql$/i.test(stored) &&
    !existsSync(path.join(workspaceRoot, stored)) &&
    schema.held(stored)
  );
}

/**
 * A retry with "planned" left off every entry that names a migration: a schema
 * object cannot be planned, so a retry that kept it would be refused again.
 * The same input when no entry carries it.
 */
export function withoutSchemaPlanned<T>(input: T, workspaceRoot: string): T {
  let out = input;
  for (const [list, field] of [
    ["implementedBy", "sourceFile"],
    ["code", "file"],
  ] as const) {
    const sent = (out as Record<string, unknown>)[list];
    if (!Array.isArray(sent)) continue;
    const kept = sent.map((entry: unknown) => {
      const { planned, ...rest } = (entry ?? {}) as Record<string, unknown>;
      const file = rest[field];
      if (planned !== true || typeof file !== "string") return entry;
      const relative = normalizeRepoRelativePath(workspaceRoot, file);
      // Outside the workspace there is no path, and "null" is no migration.
      return isMigrationFile(workspaceRoot, String(relative)) ? rest : entry;
    });
    if (kept.some((entry, index) => entry !== sent[index]))
      out = { ...out, [list]: kept };
  }
  return out;
}

/** What `asked` means among `objects`. */
export type ObjectLookup =
  | Readonly<{ kind: "object"; object: SchemaObjectV1 }>
  | Readonly<{ kind: "several" | "unknown"; names: readonly string[] }>;

/** Edits, insertions and deletions that turn one text into the other. */
function distance(left: string, right: string): number {
  let row = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const next = [i];
    for (let j = 1; j <= right.length; j++)
      next.push(
        Math.min(
          (row[j] as number) + 1,
          (next[j - 1] as number) + 1,
          (row[j - 1] as number) + (left[i - 1] === right[j - 1] ? 0 : 1),
        ),
      );
    row = next;
  }
  return row[right.length] as number;
}

/**
 * `names` ordered by how close each is to the name asked for, with or without
 * its kind. A name that holds the other counts as close.
 */
export function nearestNames(
  asked: string,
  names: readonly string[],
): string[] {
  const wanted = asked.toLowerCase();
  const score = (name: string) => {
    const lower = name.toLowerCase();
    return Math.min(
      ...[lower, objectNameParts(lower).bare].map((form) =>
        form.includes(wanted) || wanted.includes(form)
          ? Math.abs(form.length - wanted.length) / (form.length + 1)
          : distance(wanted, form),
      ),
    );
  };
  return names
    .map((name) => ({ name, score: score(name) }))
    .sort((a, b) => a.score - b.score || a.name.localeCompare(b.name))
    .map((entry) => entry.name);
}

/**
 * The object `asked` names: by its full name, or without the kind when only
 * one object goes by the rest.
 */
export function lookupObject(
  objects: readonly SchemaObjectV1[],
  asked: string,
): ObjectLookup {
  const exact = objects.find((object) => object.name === asked);
  if (exact !== undefined) return { kind: "object", object: exact };
  const bare = objects.filter(
    (object) => objectNameParts(object.name).bare === asked,
  );
  if (bare.length === 1)
    return { kind: "object", object: bare[0] as SchemaObjectV1 };
  return bare.length > 0
    ? { kind: "several", names: bare.map((object) => object.name) }
    : {
        kind: "unknown",
        names: nearestNames(
          asked,
          objects.map((object) => object.name),
        ),
      };
}

/** The names to offer when none was asked for, columns after the rest. */
export function objectNames(objects: readonly SchemaObjectV1[]): string[] {
  const names = objects.map((object) => object.name);
  const isColumn = (name: string) => objectNameParts(name).kind === "column";
  return [
    ...names.filter((name) => !isColumn(name)),
    ...names.filter(isColumn),
  ];
}
