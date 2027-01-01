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
} from "../../plugins/schema-sources.js";
import { matchWorkspaceFiles } from "../../public/proof-sources.js";
import { normalizeRepoRelativePath } from "../../utils/repo-relative-path.js";

export type { MigrationSchema };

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
    const match = matchWorkspaceFiles.bind(null, workspaceRoot);
    return isSchemaMigration(workspaceRoot, file, match);
  } catch {
    // A configuration that cannot be read configures no schema here.
    return false;
  }
}

/**
 * Whether the stored record of a schema object is that of an object of this
 * schema and no other: its file is a migration this schema alone runs, or is
 * gone, as after a squash, and the patterns of this entry alone would have run
 * it.
 */
export function recordsSchemaFile(
  workspaceRoot: string,
  stored: string,
  schema: Readonly<{
    files: ReadonlySet<string>;
    shared: ReadonlySet<string>;
    held: (file: string) => boolean;
  }>,
): boolean {
  // A file that another entry runs too does not say whose record it is.
  if (schema.files.has(stored)) return !schema.shared.has(stored);
  return (
    /\.sql$/i.test(stored) &&
    !existsSync(path.join(workspaceRoot, stored)) &&
    schema.held(stored)
  );
}

/**
 * A retry with "planned" left off every entry that names a migration: a schema
 * object cannot be planned, so a retry that kept it would be refused again.
 * The same input when no entry carries it. A call refused for its shape never
 * gets this far, so its retry keeps what was sent.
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

/**
 * The symbol a retry offers for `requested`. The names a schema offers come
 * from its own lookup, nearest first, so they are not ranked again.
 */
export function retrySymbol(
  declared: Readonly<{
    names: readonly string[];
    behavioralCount?: number;
    choices?: (symbol: string) => readonly string[];
  }>,
  requested: string,
  choose: (
    names: readonly string[],
    requested?: string,
    behavioralCount?: number,
  ) => string,
): string {
  return declared.choices
    ? choose(declared.choices(requested))
    : choose(declared.names, requested, declared.behavioralCount);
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
