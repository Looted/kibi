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

import { PGlite } from "@electric-sql/pglite";
import type {
  SchemaObjectV1,
  SchemaShapeV1,
  SchemaSnapshotInput,
  SchemaSnapshotResultV1,
} from "@getkibi/plugin-sdk";
import { CATALOG_QUERY, CATALOG_STAMP_QUERY, SHAPE_QUERY } from "./catalog.js";
import { loadExtensions } from "./extensions.js";
import { flywayConflict, namesFlyway } from "./flyway.js";
import { type ToolFile, orderConflict } from "./order.js";
import {
  type SqlStatement,
  controlsTransactions,
  splitStatements,
} from "./split.js";
import { type Migration, upSection } from "./up-section.js";

const CONTRACT = "kibi.schema-objects.v1";

type Refusal = Readonly<{ path: string; message: string }>;

/**
 * SQLSTATEs a file raises only because it ran inside one transaction: a command
 * that cannot run in one, a new enum value used in it, a procedure that commits.
 */
const NEEDS_NO_TRANSACTION = new Set(["25001", "2D000", "55P04"]);

/** Where a COPY ... FROM reads what only a client or a shell can give it. */
const CLIENT_SOURCES = new Set(["program", "stdin", "stdout"]);

/**
 * PGlite hangs on a COPY that waits for a client and reports success for one
 * that runs a program, so neither is run.
 */
function refuseClientCopy({ words }: SqlStatement): void {
  if (words[0] !== "copy") return;
  const source = words[words.indexOf("from") + 1] as string;
  if (words.includes("from") && CLIENT_SOURCES.has(source))
    throw new Error(
      source === "program"
        ? "COPY ... FROM PROGRAM runs a program, which the schema read cannot do"
        : `COPY ... FROM ${source.toUpperCase()} waits for data from a client, and the schema read has none`,
    );
}

/** `sql` with the comments between its statements blank. */
function withoutComments(sql: string): string {
  // rationale: equivalent, a stray entry that is no pair of offsets blanks nothing.
  // Stryker disable next-line ArrayDeclaration
  const comments: Array<readonly [number, number]> = [];
  splitStatements(sql, undefined, comments);
  const code = sql.split("");
  for (const [from, to] of comments) code.fill(" ", from, to);
  return code.join("");
}

/**
 * Where the code goes on after the spaces, `_` and comments at `start`, block
 * comments nested as Postgres nests them.
 */
function afterGap(code: string, start: number): number {
  let depth = 0;
  let line = false;
  let at = start;
  // rationale: equivalent, one step past the end is no space and no comment.
  // Stryker disable next-line EqualityOperator
  for (; at < code.length; at += 1) {
    const char = code[at] as string;
    const pair = code.slice(at, at + 2);
    if (line) line = char !== "\n" && char !== "\r";
    else if (pair === "/*") {
      depth += 1;
      at += 1;
    } else if (depth > 0) {
      if (pair === "*/") {
        depth -= 1;
        at += 1;
      }
    } else if (pair === "--") line = true;
    else if (!/[\s_]/.test(char)) break;
  }
  return at;
}

/**
 * Whether `session` and `authorization` stand together, however they are
 * spaced and with any comments between them. The gap is scanned, not matched by
 * one pattern, so comments cost no backtracking.
 */
function namesSessionAuthorization(code: string): boolean {
  return Array.from(code.matchAll(/(?<![\w$])session/gi)).some((found) => {
    const from = found.index + "session".length;
    const at = afterGap(code, from);
    AUTHORIZATION.lastIndex = at;
    return at > from && AUTHORIZATION.test(code);
  });
}

const AUTHORIZATION = /authorization(?![\w$])/iy;

/**
 * PGlite ignores RESET SESSION AUTHORIZATION and its other ways back to the
 * first user, so what follows one would be owned by the wrong user. Which way a
 * file takes cannot be told from a body or a string, so all are refused.
 */
function refuseSessionAuthorization(sql: string): void {
  if (namesSessionAuthorization(withoutComments(sql)))
    throw new Error(
      "the file uses session authorization, and the embedded database cannot switch the session user back; use SET ROLE instead",
    );
}

/**
 * A way back that no statement shows, as in a function the file calls, leaves
 * the other user in place, so a file has to end as the user it started as.
 */
async function requireFirstUser(database: PGlite): Promise<void> {
  const [row] = await select<{ login: string }>(
    database,
    "select session_user as login",
  );
  const { login } = row as { login: string };
  if (login !== "postgres")
    throw new Error(
      `the file ends as the session user ${login}, and the embedded database cannot switch the session user back; use SET ROLE instead`,
    );
}

/** Run one migration as its tool does: whole, or statement by statement. */
async function runFile(database: PGlite, migration: Migration): Promise<void> {
  const { sql, runs } = migration;
  const statements = splitStatements(sql);
  statements.forEach(refuseClientCopy);
  refuseSessionAuthorization(sql);
  const oneByOne = async () => {
    for (const statement of statements) await database.exec(statement.text);
  };
  if (runs === "each" || controlsTransactions(statements)) await oneByOne();
  else if (runs === "transaction") {
    // A failed file fails the whole read, so nothing has to be rolled back.
    await database.exec("begin");
    await database.exec(sql);
    await database.exec("commit");
  } else
    try {
      // One query runs as one transaction, so a failure leaves nothing behind.
      await database.exec(sql);
    } catch (error) {
      const { code } = error as { code: string };
      // Where the tool is unknown, the file may be one it runs one by one.
      if (runs === "query" || !NEEDS_NO_TRANSACTION.has(code)) throw error;
      await oneByOne();
    }
}

/** The rows of one statement. */
async function select<Row>(database: PGlite, sql: string): Promise<Row[]> {
  const [result] = await database.exec(sql);
  return (result as unknown as { rows: Row[] }).rows;
}

/**
 * Give the connection the settings of a new one. Time zone would otherwise
 * follow the host's.
 */
async function resetSession(database: PGlite): Promise<void> {
  await database.exec(
    "reset role; reset all; discard temp; set timezone = 'UTC'",
  );
}

type Session = Readonly<{
  path: string;
  schemas: string;
  /** A schema the path names that does not exist, other than "$user". */
  missing: boolean;
  role: string;
}>;

/** Whether a name on the path, quoted or folded, is no schema yet. */
const MISSING_SCHEMA = `exists (select 1 from (select coalesce(replace(m[1], '""', '"'), lower(m[2])) as name from regexp_matches(current_setting('search_path'), '"((?:[^"]|"")*)"|([^",[:space:]]+)', 'g') as m) named where named.name <> '$user' and named.name !~ '^pg_(catalog|temp)$' and to_regnamespace(quote_ident(named.name)) is null)`;

/** An empty path as set_config and SET ... TO '' leave it. */
const EMPTY_PATHS = new Set(["", '""']);

/** `schemas` is what the path resolves to, without the implied pg_catalog. */
async function session(database: PGlite): Promise<Session> {
  const [state] = await select<Session>(
    database,
    `select current_setting('search_path') as path, array_remove(current_schemas(false), 'pg_catalog')::text as schemas, ${MISSING_SCHEMA} as missing, current_user as role`,
  );
  return state as Session;
}

/**
 * Migration tools differ in whether one file's session reaches the next, so a
 * file that leaves other schemas on its path, or another role, has no one
 * meaning. An empty path, as pg_dump leaves it, can only be meant for the dump
 * itself. Resets the session, to compare against a new one on the same catalog.
 */
async function requireNothingCarried(database: PGlite): Promise<void> {
  const left = await session(database);
  await resetSession(database);
  const fresh = await session(database);
  const what =
    left.role !== fresh.role
      ? `the role ${left.role}`
      : !EMPTY_PATHS.has(left.path) &&
          left.path !== fresh.path &&
          (left.missing || left.schemas !== fresh.schemas)
        ? `search_path ${left.path}`
        : undefined;
  if (what !== undefined)
    throw new Error(
      `the file leaves ${what} set for the files after it, and migration tools differ in whether that carries over; reset it at the end of the file`,
    );
}

/** The definitions of all objects, read under one set of settings. */
async function readCatalog(database: PGlite): Promise<Map<string, string>> {
  await database.exec("select set_config('search_path', '', false)");
  const rows = await select<{ name: string; definition: string }>(
    database,
    CATALOG_QUERY,
  );
  return new Map(rows.map((row) => [row.name, row.definition]));
}

async function readShapes(
  database: PGlite,
): Promise<Map<string, SchemaShapeV1>> {
  const rows = await select<{ name: string; shape: SchemaShapeV1 }>(
    database,
    SHAPE_QUERY,
  );
  return new Map(rows.map((row) => [row.name, row.shape]));
}

async function stamp(database: PGlite): Promise<string> {
  const rows = await select<{ stamp: string }>(database, CATALOG_STAMP_QUERY);
  // rationale: equivalent, every part starts with its table's name, so parts read apart without a space.
  // Stryker disable next-line StringLiteral
  return rows.map((row) => row.stamp).join(" ");
}

function failure(
  code: string,
  error: unknown,
  file: string,
): SchemaSnapshotResultV1 {
  const message = error instanceof Error ? error.message : String(error);
  return {
    contractVersion: CONTRACT,
    status: "failed",
    code,
    message:
      message === 'syntax error at or near "\\"'
        ? `${message}; psql meta commands such as \\restrict are not SQL`
        : message,
    file,
  };
}

/**
 * A file that leaves its transaction open means different things to different
 * runners: psql rolls it back, and a migration tool may commit it.
 */
async function requireClosedTransaction(database: PGlite): Promise<void> {
  try {
    // Postgres takes a savepoint only inside a transaction block.
    await database.exec("savepoint kibi_probe");
  } catch {
    return;
  }
  throw new Error(
    "the file ends inside a transaction; end it with commit or rollback",
  );
}

const byName = (left: SchemaObjectV1, right: SchemaObjectV1) =>
  // rationale: equivalent, names are unique, so no two compare equal.
  // Stryker disable next-line EqualityOperator
  left.name < right.name ? -1 : 1;

/**
 * Run the files in order in a new in-memory database and read the objects
 * they leave, each with the file that last created or changed it. A file that
 * fails to run fails the whole snapshot. `started` hears each file before it
 * runs.
 */
export async function runSnapshot(
  input: SchemaSnapshotInput,
  started?: (path: string) => void,
): Promise<SchemaSnapshotResultV1> {
  if (input.dialect !== "postgresql")
    return {
      contractVersion: CONTRACT,
      status: "unsupported",
      code: "dialect",
      message: `@getkibi/plugin-sql reads dialect "postgresql" only, not "${input.dialect}"`,
    };
  const { extensions, unknown } = await loadExtensions(input.extensions ?? []);
  if (unknown.length > 0)
    return {
      contractVersion: CONTRACT,
      status: "unsupported",
      code: "extension",
      message: `PGlite does not bundle the Postgres extension(s) ${unknown.join(", ")}`,
    };
  const refused = (code: string, { path, message }: Refusal) =>
    failure(code, message, path);
  const paths = new Set<string>();
  for (const { path } of input.files) {
    if (paths.has(path))
      return refused("input", { path, message: "the file is passed twice" });
    paths.add(path);
  }
  // The tools that number files are held to path order, however the caller
  // ordered the input, and the input itself must not run against them either.
  const byPath = <T extends { path: string }>(files: readonly T[]) =>
    [...files].sort((left, right) =>
      // rationale: equivalent, a path passed twice was refused above, so no two compare equal.
      // Stryker disable next-line EqualityOperator
      left.path < right.path ? -1 : 1,
    );
  const flyway =
    flywayConflict(byPath(input.files)) ?? flywayConflict(input.files);
  if (flyway) return refused("order", flyway);
  const files: (ToolFile & Readonly<{ migration: Migration }>)[] = [];
  for (const file of input.files) {
    try {
      const migration = upSection(file.content);
      files.push({ ...file, tool: migration.tool, migration });
    } catch (error) {
      return failure("migration", error, file.path);
    }
  }
  const order = orderConflict(byPath(files)) ?? orderConflict(files);
  if (order) return refused("order", order);
  // Flyway starts every file in a new session itself.
  const carries = !namesFlyway([...paths]);
  const database = await PGlite.create({ extensions });
  try {
    let objects = new Map<string, SchemaObjectV1>();
    await resetSession(database);
    let last = await stamp(database);
    for (const [index, file] of files.entries()) {
      await resetSession(database);
      started?.(file.path);
      try {
        await runFile(database, file.migration);
        await requireClosedTransaction(database);
        await requireFirstUser(database);
        // rationale: equivalent, what the last file leaves behind reaches no other file.
        // Stryker disable next-line ConditionalExpression,EqualityOperator,ArithmeticOperator
        if (carries && index < files.length - 1)
          await requireNothingCarried(database);
      } catch (error) {
        return failure("migration", error, file.path);
      }
      await resetSession(database);
      const now = await stamp(database);
      // rationale: equivalent, reading an unchanged catalog again gives the same objects.
      // Stryker disable next-line ConditionalExpression
      if (now === last) continue;
      last = now;
      const read = await readCatalog(database);
      const next = new Map<string, SchemaObjectV1>();
      for (const [name, definition] of read) {
        const before = objects.get(name);
        next.set(
          name,
          before?.definition === definition
            ? before
            : { name, definition, file: file.path },
        );
      }
      objects = next;
    }
    const shapes = await readShapes(database);
    return {
      contractVersion: CONTRACT,
      status: "ok",
      objects: [...objects.values()].sort(byName).map((object) => {
        const shape = shapes.get(object.name);
        return shape === undefined ? object : { ...object, shape };
      }),
    };
  } finally {
    await database.close();
  }
}
