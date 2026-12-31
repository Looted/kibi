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

import type {
  SchemaDeleteActionV1,
  SchemaObjectV1,
  SchemaShapeV1,
  SchemaSnapshotInput,
  SchemaSnapshotResultV1,
} from "@getkibi/plugin-sdk";
import type { Database, Sqlite3Static } from "@sqlite.org/sqlite-wasm";
import { type Split, failure, prepare } from "./prepare.js";
import { type SqliteSplit, splitSqlite } from "./split-sqlite.js";
import type { Migration } from "./up-section.js";

const CONTRACT = "kibi.schema-objects.v1";

/** What Drizzle writes between the statements it runs one by one. */
const BREAKPOINT = "--> statement-breakpoint";

/**
 * The shape of the default schema, `main`: the contract names it as Postgres
 * names its own, so that `table users` means the same for both dialects.
 */
const DEFAULT_SCHEMA = "public";

/** The one virtual table module in this build whose columns are what it declares. */
const TEXT_SEARCH = "fts5";

let loading: Promise<Sqlite3Static> | undefined;

/** SQLite, loaded once and only when a project asks for this dialect. */
function loadSqlite(): Promise<Sqlite3Static> {
  loading ??= import("@sqlite.org/sqlite-wasm").then(async (module) => {
    const sqlite = await module.default();
    // It logs each failed statement, and a plugin's output is its host's.
    (sqlite as unknown as { config: { warn: () => void } }).config.warn =
      () => {};
    return sqlite;
  });
  return loading;
}

/** SQLite folds only the ASCII letters of a name. */
const fold = (name: string) =>
  name.replace(/[A-Z]/g, (letter) => letter.toLowerCase());

/** `name`, quoted only when it would be read as more than one part. */
const part = (name: string) =>
  /[.(), "]|->/.test(name) ? `"${name.replaceAll('"', '""')}"` : name;

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`;

/**
 * The rows of a statement, each value taken from its place in the row: a
 * migration can change what SQLite calls a result column, so no name it gives
 * is trusted.
 */
function rows<Row>(
  db: Database,
  places: Readonly<Record<keyof Row & string, number>>,
  sql: string,
): Row[] {
  const found = db.exec(sql, {
    rowMode: "array",
    returnValue: "resultRows",
  }) as unknown as unknown[][];
  return found.map(
    (row) =>
      Object.fromEntries(
        Object.entries<number>(places).map(([name, at]) => [name, row[at]]),
      ) as Row,
  );
}

/**
 * The settings of one connection that change what a later statement does, apart
 * from case_sensitive_like, which cannot be read.
 */
const SETTINGS = [
  "foreign_keys",
  "full_column_names",
  "ignore_check_constraints",
  "query_only",
  "recursive_triggers",
  "reverse_unordered_selects",
  "short_column_names",
  "trusted_schema",
];

/** What puts the settings back as a new connection has them. */
const asNew = (db: Database) =>
  [
    ...SETTINGS.map(
      (name) => `pragma ${name} = ${db.selectValue(`pragma ${name}`)}`,
    ),
    "pragma case_sensitive_like = off",
  ].join(";");

/**
 * Refuse what would leave the database other than its statements say: another
 * database attached or the schema table made writable. `refused` hears why, and
 * `vacuuming` tells the attach that a plain VACUUM makes for itself.
 */
function guard(
  sqlite: Sqlite3Static,
  db: Database,
  refused: (why: string) => void,
  vacuuming: () => boolean,
): void {
  const { capi } = sqlite;
  capi.sqlite3_set_authorizer(
    db,
    (_: number, action: number, name: string | 0, value: string | 0) => {
      const why =
        (action === capi.SQLITE_ATTACH || action === capi.SQLITE_DETACH) &&
        !vacuuming()
          ? "attaches another database, which the schema read does not allow; VACUUM INTO does that too"
          : action === capi.SQLITE_PRAGMA &&
              fold(name as string) === "writable_schema" &&
              value
            ? "sets PRAGMA writable_schema, which lets a statement rewrite the schema behind SQLite's back"
            : undefined;
      if (why === undefined) return capi.SQLITE_OK;
      refused(`the file ${why}`);
      return capi.SQLITE_DENY;
    },
    0 as never,
  );
}

/** Refuse a text SQLite or Drizzle would read other than as written. */
function checkText(sql: string, split: Split): void {
  if (sql.includes("\0"))
    throw new Error(
      "the file holds a NUL character, where SQLite stops reading it",
    );
  // rationale: equivalent, an entry that is no span holds no position.
  // Stryker disable next-line ArrayDeclaration
  const spans: Array<readonly [number, number]> = [];
  split(sql, spans);
  for (
    let at = sql.indexOf(BREAKPOINT);
    // rationale: equivalent for "> 0", no span holds the first character.
    // Stryker disable next-line EqualityOperator
    at >= 0;
    at = sql.indexOf(BREAKPOINT, at + 1)
  )
    // rationale: equivalent for "from <= at", no string or block comment starts as a breakpoint does.
    // Stryker disable next-line EqualityOperator
    if (spans.some(([from, to]) => from < at && at < to))
      throw new Error(
        `"${BREAKPOINT}" stands inside a string, name or comment, where Drizzle still cuts the file`,
      );
}

/**
 * The tables that are there and that a foreign key references, by their folded
 * names.
 */
function referenced(db: Database): string[] {
  const names = [...tableKinds(db).keys()];
  const there = new Set(names.map(fold));
  return names
    .flatMap((name) => keyRows(db, name))
    .map((key) => fold(key.table))
    .filter((target) => there.has(target));
}

/**
 * Run one migration statement by statement, as its tool does. A VACUUM that
 * writes no file leaves the schema as it is and attaches a database of its own,
 * which `vacuum` is told of. A referenced table renamed under
 * legacy_alter_table is refused: whether the key follows the new name depends on
 * foreign_keys, which a tool that opens the transaction itself leaves as it was.
 */
function runFile(
  db: Database,
  migration: Migration,
  split: SqliteSplit,
  vacuum: (running: boolean) => void,
): void {
  const { sql, runs } = migration;
  // A failed file fails the whole read, so nothing has to be rolled back.
  if (runs === "transaction") db.exec("begin");
  for (const { words, from, to } of split(sql)) {
    const keys =
      words[0] === "alter" && db.selectValue("pragma legacy_alter_table") !== 0
        ? referenced(db)
        : [];
    vacuum(words[0] === "vacuum" && !words.includes("into"));
    db.exec(sql.slice(from, to));
    // Of what ALTER TABLE does, only renaming the table takes a name away. The
    // tables are listed only for a statement that could, as listing them after
    // every statement grows with statements times tables.
    let left: Set<string> | undefined;
    const names = () => new Set([...tableKinds(db).keys()].map(fold));
    if (keys.some((name) => !(left ??= names()).has(name)))
      throw new Error(
        "the file renames a table that a foreign key references while PRAGMA legacy_alter_table is on, so whether the key follows the new name depends on how the tool that runs the file starts; leave legacy_alter_table off, and to rebuild a table, create it under another name, drop the old one and rename the new one",
      );
  }
  if (runs === "transaction") db.exec("commit");
}

/** Drop what only this connection sees, as the next file starts without it. */
function dropTemporary(db: Database): void {
  const found = () =>
    rows<{ type: string; name: string }>(
      db,
      { type: 0, name: 1 },
      "select type, name from temp.sqlite_schema where type in ('view', 'trigger', 'table') and name not like 'sqlite!_%' escape '!' order by type = 'table', type desc",
    );
  // Dropping a table takes its triggers along, so the list is read again.
  for (let left = found(); left.length > 0; left = found()) {
    const { type, name } = left[0] as { type: string; name: string };
    db.exec(`drop ${type} temp.${quoted(name)}`);
  }
}

/** One row of the schema table. */
type Entry = Readonly<{
  type: string;
  name: string;
  tbl_name: string;
  sql: string | null;
}>;

const readSchema = (db: Database) =>
  rows<Entry>(
    db,
    { type: 0, name: 1, tbl_name: 2, sql: 3 },
    "select type, name, tbl_name, sql from main.sqlite_schema where name not like 'sqlite!_%' escape '!' order by type, name",
  );

/** What SQLite calls each table: table, virtual, shadow or view. */
function tableKinds(db: Database): Map<string, string> {
  return new Map(
    // PRAGMA statements, as a table of the project can take the name of the
    // pragma_* function that answers the same.
    rows<{ name: string; type: string }>(
      db,
      { name: 1, type: 2 },
      "pragma main.table_list",
    ).map((row) => [row.name, row.type]),
  );
}

/** The module of a `CREATE VIRTUAL TABLE`, read outside its quoted parts. */
function moduleOf(sql: string, split: Split): string {
  // rationale: equivalent, an entry that is no span leaves the text as it is.
  // Stryker disable ArrayDeclaration
  const spans: Array<readonly [number, number]> = [];
  const comments: Array<readonly [number, number]> = [];
  // Stryker restore ArrayDeclaration
  split(sql, spans, comments);
  const code = sql.split("");
  // rationale: equivalent for "", SQLite stores one space before the name, so
  // blanked quotes cannot join "using" to the word before it.
  // Stryker disable next-line StringLiteral
  for (const [from, to] of [...spans, ...comments]) code.fill(" ", from, to);
  return fold(/\susing\s+(\w+)/i.exec(code.join(""))?.[1] ?? "unknown");
}

type Column = Readonly<{
  name: string;
  type: string;
  notnull: number;
  dflt_value: string | null;
  pk: number;
  /** 1 hidden in a virtual table, 2 or 3 generated. */
  hidden: number;
}>;

/** The collation a column compares by, which no PRAGMA tells. */
function collationOf(
  sqlite: Sqlite3Static,
  db: Database,
  table: string,
  column: string,
): string {
  const { wasm, capi } = sqlite;
  const scope = wasm.scopedAllocPush();
  const [type, collation, notNull, key, auto] = wasm.scopedAllocPtr(
    5,
  ) as unknown as number[];
  capi.sqlite3_table_column_metadata(
    db,
    "main",
    table,
    column,
    type as number,
    collation as number,
    notNull as number,
    key as number,
    auto as number,
  );
  const name = wasm.cstrToJs(wasm.peekPtr(collation as number)) as string;
  // A failure fails the whole read, so the scope is not freed on the way out.
  // rationale: equivalent, a scope left open only holds memory.
  // Stryker disable next-line CallExpression
  wasm.scopedAllocPop(scope);
  return name;
}

const indexes = (db: Database, table: string) =>
  rows<{ name: string; unique: number; origin: string }>(
    db,
    { name: 1, unique: 2, origin: 3 },
    `pragma main.index_list(${quoted(table)})`,
  );

type Table = Readonly<{
  name: string;
  sql: string;
  columns: readonly Column[];
  /** The column that is the row id, which never holds NULL. */
  rowId: string | undefined;
}>;

function readTable(db: Database, { name, sql }: Entry): Table {
  const columns = rows<Column>(
    db,
    { name: 1, type: 2, notnull: 3, dflt_value: 4, pk: 5, hidden: 6 },
    `pragma main.table_xinfo(${quoted(name)})`,
  ).filter((column) => column.hidden !== 1);
  const key = columns.filter((column) => column.pk > 0);
  // The row id is the one primary key SQLite keeps no index for.
  const indexed = indexes(db, name).some((index) => index.origin === "pk");
  const rowId =
    key.length === 1 && !indexed ? (key[0] as Column).name : undefined;
  return { name, sql: sql as string, columns, rowId };
}

/** A column as Kibi names it, with what a change to it changes. */
function columnObject(
  sqlite: Sqlite3Static,
  db: Database,
  table: Table,
  column: Column,
): Omit<SchemaObjectV1, "file"> {
  const { dflt_value: given } = column;
  // Hidden columns were left out, so what is marked here is generated.
  const generated = column.hidden !== 0;
  const collation = collationOf(sqlite, db, table.name, column.name);
  return {
    name: `column ${part(table.name)}.${part(column.name)}`,
    definition: [
      column.type || "no type",
      collation === "BINARY" ? "" : `collate ${collation}`,
      column.notnull ? "not null" : "",
      given === null ? "" : `default (${given})`,
      column.pk > 0 ? `primary key ${column.pk}` : "",
      // No PRAGMA tells what a generated column computes.
      generated ? `generated in ${table.sql}` : "",
    ]
      .filter((text) => text !== "")
      .join(" "),
    shape: {
      kind: "column",
      table: { schema: DEFAULT_SCHEMA, name: table.name },
      column: column.name,
      nullable: !(column.notnull || column.name === table.rowId),
      hasDefault:
        column.name === table.rowId ||
        generated ||
        // DEFAULT ((NULL)) keeps a pair of its parentheses, and its comments.
        // A string keeps its quote, so it never comes out as null.
        (given !== null &&
          fold(given).replace(/\/\*[\s\S]*?\*\/|--.*|[\s()]/g, "") !== "null"),
    },
  };
}

type KeyRow = Readonly<{
  id: number;
  table: string;
  from: string;
  to: string | null;
  on_update: string;
  on_delete: string;
}>;

/** The rows of the foreign keys of `table`, in the order of their declaration. */
const keyRows = (db: Database, table: string) =>
  rows<KeyRow>(
    db,
    { id: 0, table: 2, from: 3, to: 4, on_update: 5, on_delete: 6 },
    `pragma main.foreign_key_list(${quoted(table)})`,
  ).sort((left, right) => right.id - left.id);

/**
 * The foreign keys of `table`, each with the names its two tables declare.
 * SQLite takes a key it can never check, so one is refused.
 */
function foreignKeys(
  db: Database,
  table: Table,
  tables: ReadonlyMap<string, Table>,
): Omit<SchemaObjectV1, "file">[] {
  const found = keyRows(db, table.name);
  // rationale: equivalent, without keys nothing below finds or refuses anything.
  // Stryker disable next-line ConditionalExpression
  if (found.length === 0) return [];
  const broken = (why: string) =>
    new Error(
      `table ${table.name} has a foreign key SQLite can never check: ${why}`,
    );
  const declared = (of: Table, name: string) =>
    of.columns.find((column) => fold(column.name) === fold(name))
      ?.name as string;
  const names = new Map<string, number>();
  const keys = [...new Set(found.map((row) => row.id))].map((id) => {
    const parts = found.filter((row) => row.id === id);
    const [first] = parts as [KeyRow];
    const target = tables.get(fold(first.table));
    if (target === undefined) throw broken(`there is no table ${first.table}`);
    return { parts, first, target };
  });
  try {
    // Fails on a target that is no primary key or unique index of those columns.
    db.exec(`pragma main.foreign_key_check(${quoted(table.name)})`);
  } catch (error) {
    // rationale: equivalent without "^", the first match of a lazy run starts there.
    // Stryker disable next-line Regex
    throw broken((error as Error).message.replace(/^.*?: /, ""));
  }
  return keys.map(({ parts, first, target }) => {
    const columns = parts.map((row) => declared(table, row.from));
    const primary = target.columns
      .filter((column) => column.pk > 0)
      .sort((left, right) => left.pk - right.pk)
      .map((column) => column.name);
    const targetColumns = parts.map((row, at) =>
      row.to === null ? (primary[at] as string) : declared(target, row.to),
    );
    const base = `${table.name}_${columns.join("_")}_fkey`;
    const nth = names.get(base) ?? 0;
    names.set(base, nth + 1);
    const onDelete = fold(first.on_delete) as SchemaDeleteActionV1;
    return {
      name: `constraint ${part(table.name)}.${part(nth === 0 ? base : `${base}${nth}`)}`,
      // Whether the key is deferred is only in the table's own text.
      definition: `FOREIGN KEY (${columns.join(", ")}) REFERENCES ${target.name} (${targetColumns.join(", ")}) ON UPDATE ${first.on_update} ON DELETE ${first.on_delete} in ${table.sql}`,
      shape: {
        kind: "foreignKey",
        table: { schema: DEFAULT_SCHEMA, name: table.name },
        columns,
        target: { schema: DEFAULT_SCHEMA, name: target.name },
        targetColumns,
        onDelete,
      } satisfies SchemaShapeV1,
    };
  });
}

/** The objects the database holds now. */
function readObjects(
  sqlite: Sqlite3Static,
  db: Database,
  schema: readonly Entry[],
  split: Split,
): Map<string, Omit<SchemaObjectV1, "file">> {
  const kinds = tableKinds(db);
  const objects = new Map<string, Omit<SchemaObjectV1, "file">>();
  const add = (object: Omit<SchemaObjectV1, "file">) =>
    objects.set(object.name, object);
  const tables = new Map<string, Table>();
  for (const entry of schema) {
    if (entry.type === "view")
      add({
        name: `view ${part(entry.name)}`,
        definition: entry.sql as string,
      });
    else if (entry.type === "trigger")
      add({
        name: `trigger ${part(entry.tbl_name)}.${part(entry.name)}`,
        definition: entry.sql as string,
      });
    else if (entry.type === "table") {
      const kind = kinds.get(entry.name) as string;
      // The tables a virtual table keeps its data in are not the project's.
      if (kind === "shadow") continue;
      if (kind === "virtual") {
        const module = moduleOf(entry.sql as string, split);
        if (module !== TEXT_SEARCH)
          throw new Error(
            `table ${entry.name} is a virtual table of ${module}, whose columns cannot be read exactly; only full text search tables are read`,
          );
      }
      tables.set(fold(entry.name), readTable(db, entry));
    }
  }
  // The indexes a constraint made have names of SQLite's and were not read.
  for (const entry of schema)
    if (entry.type === "index") {
      const index = indexes(db, entry.tbl_name).find(
        (found) => found.name === entry.name,
      ) as { unique: number };
      if (index.unique)
        add({
          name: `unique index ${part(entry.name)}`,
          definition: entry.sql as string,
        });
    }
  for (const table of tables.values()) {
    add({
      name: `table ${part(table.name)}`,
      definition: table.sql,
      shape: {
        kind: "table",
        table: { schema: DEFAULT_SCHEMA, name: table.name },
      },
    });
    for (const column of table.columns)
      add(columnObject(sqlite, db, table, column));
  }
  return objects;
}

/** The foreign keys of the final schema; an earlier one may still be mended. */
function readForeignKeys(
  db: Database,
  schema: readonly Entry[],
): { table: string; key: Omit<SchemaObjectV1, "file"> }[] {
  const tables = new Map(
    schema
      .filter((entry) => entry.type === "table")
      .map((entry) => [fold(entry.name), readTable(db, entry)]),
  );
  return [...tables.values()].flatMap((table) =>
    foreignKeys(db, table, tables).map((key) => ({ table: table.name, key })),
  );
}

/**
 * Run the files in order in a new in-memory SQLite database and read what they
 * leave. What cannot be read exactly fails the whole snapshot.
 */
export async function runSqlite(
  input: SchemaSnapshotInput,
  started?: (path: string) => void,
): Promise<SchemaSnapshotResultV1> {
  const extensions = input.extensions ?? [];
  if (extensions.length > 0)
    return {
      contractVersion: CONTRACT,
      status: "unsupported",
      code: "extension",
      message: `SQLite entries take no "extensions": the read cannot load ${extensions.join(", ")}`,
    };
  const sqlite = await loadSqlite();
  const split = splitSqlite((sql) => sqlite.capi.sqlite3_complete(sql) !== 0);
  const prepared = prepare(input.files, split);
  if ("status" in prepared) return prepared;
  // rationale: equivalent, "" is a throwaway database too.
  // Stryker disable next-line StringLiteral
  const db = new sqlite.oo1.DB(":memory:", "c");
  try {
    const { capi } = sqlite;
    // As stock SQLite, "x" that names nothing is a string. Defensive mode keeps
    // sqlite_dbpage and the other ways under the schema closed.
    for (const option of [
      capi.SQLITE_DBCONFIG_DQS_DDL,
      capi.SQLITE_DBCONFIG_DQS_DML,
      capi.SQLITE_DBCONFIG_DEFENSIVE,
    ])
      capi.sqlite3_db_config(db, option, 1, 0);
    const reset = asNew(db);
    let why: string | undefined;
    // rationale: equivalent, it is set anew before every statement.
    // Stryker disable next-line BooleanLiteral
    let vacuuming = false;
    guard(
      sqlite,
      db,
      (reason) => {
        why = reason;
      },
      () => vacuuming,
    );
    const files = new Map<string, string>();
    let objects = new Map<string, Omit<SchemaObjectV1, "file">>();
    // rationale: equivalent, reading the empty schema again finds nothing.
    // Stryker disable next-line StringLiteral
    let last = "[]";
    for (const [index, file] of prepared.files.entries()) {
      started?.(file.path);
      try {
        checkText(file.migration.sql, split);
        runFile(db, file.migration, split, (running) => {
          vacuuming = running;
        });
        if (!sqlite.capi.sqlite3_get_autocommit(db))
          throw new Error(
            "the file ends inside a transaction; end it with commit or rollback",
          );
        // Tools differ in whether one file's connection runs the next.
        if (
          index < prepared.files.length - 1 &&
          db.selectValue("pragma legacy_alter_table") !== 0
        )
          throw new Error(
            "the file leaves PRAGMA legacy_alter_table on for the files after it, and migration tools differ in whether that carries over; turn it off at the end of the file",
          );
        // Before the drop, which a file's query_only would stop.
        db.exec(reset);
        dropTemporary(db);
      } catch (error) {
        return failure("migration", why ?? error, file.path);
      }
      const schema = readSchema(db);
      const stamp = JSON.stringify(schema);
      // rationale: equivalent, reading an unchanged schema again gives the same objects.
      // Stryker disable next-line ConditionalExpression
      if (stamp === last) continue;
      last = stamp;
      let next: typeof objects;
      try {
        next = readObjects(sqlite, db, schema, split);
      } catch (error) {
        return failure("migration", error, file.path);
      }
      for (const [name, object] of next)
        if (objects.get(name)?.definition !== object.definition)
          files.set(name, file.path);
      objects = next;
    }
    try {
      // A key changes with its table's text, so it has the table's file.
      for (const { table, key } of readForeignKeys(db, readSchema(db))) {
        objects.set(key.name, key);
        files.set(key.name, files.get(`table ${part(table)}`) as string);
      }
    } catch (error) {
      return failure("migration", error, prepared.files.at(-1)?.path as string);
    }
    const ordered = [...objects.values()].sort((left, right) =>
      // rationale: equivalent for "<=", two objects never share a name.
      // Stryker disable next-line EqualityOperator
      left.name < right.name ? -1 : 1,
    );
    // rationale: what follows only closes the database, which holds memory.
    // Stryker disable BlockStatement,CallExpression: equivalent, nothing reads it again.
    return {
      contractVersion: CONTRACT,
      status: "ok",
      objects: ordered.map((object) => ({
        ...object,
        file: files.get(object.name) as string,
      })),
    };
  } finally {
    db.close();
  }
  // Stryker restore BlockStatement,CallExpression
}
