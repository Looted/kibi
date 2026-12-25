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
 * The SQL migrations reader of the `source` proof kind. Migrations are
 * tokenised once and replayed statement by statement. A statement is applied,
 * known to leave tables, columns, nullability and foreign keys alone, or
 * refused: nothing is skipped by default.
 */

import type { SourceColumn } from "./proof-sources.js";

/** A table as a schema reader ends with it. */
export type SchemaTable = {
  name: string;
  columns: Map<string, SourceColumn>;
  foreignKeys: string[];
};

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
  // rationale: one step past the end reads undefined, which matches nothing.
  // Stryker disable next-line EqualityOperator: equivalent mutant (see above).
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
// In a migration file the down sections of goose, dbmate and sql-migrate are
// left out.
function sqlStatements(text: string, sections = false): SqlToken[][] {
  const statements: SqlToken[][] = [];
  let current: SqlToken[] = [];
  let depth = 0;
  let block = 0;
  let at = 0;
  let down = false;
  const lexeme =
    /\s|--[^\n]*|\/\*|['"`[]|\$(?:[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$|\$?[\w\u0080-\uffff][\w$\u0080-\uffff]*|./sy;
  const flush = () => {
    if (current.length > 0 && !down) statements.push(current);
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
      // A section marker is a comment at the start of a line.
      const marker =
        sections && /^$|[\n\uFEFF]$/.test(text.slice(0, at))
          ? /^--\s*(?:\+(?:goose|migrate)\s+(?:Up|Down)|migrate:(?:up|down))\b/.exec(
              found,
            )
          : null;
      if (marker) {
        if (depth !== 0 || block !== 0)
          refuse(`a statement is cut off by ${found.trim()}`);
        flush();
        down = marker[0].toLowerCase().endsWith("down");
      }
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
      // rationale: what follows a [ is a bracket whatever its kind.
      // Stryker disable next-line StringLiteral: equivalent mutant (see above).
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
  // How many statements changed a table, and where a ROLLBACK goes back to:
  // the BEGIN, or else the last COMMIT or the start of the file, in case a
  // migration tool runs the file in a transaction of its own.
  private changes = 0;
  private since!: number;
  private inside!: boolean;
  private savepoints!: { name: string | undefined; at: number }[];
  private tables = new Map<string, SqlTable>();
  private temporary = new Set<string>();
  private routines = new Set<string>();
  private ddlRoutines = new Set<string>();
  private builtRoutines = new Set<string>();
  private searchPath = false;
  /** Whether a CREATE TABLE was read. */
  created = false;
  /** Foreign keys of the table being created, added when it is complete. */
  private later: (() => void)[] | null = null;
  /** Set while applying the one statement of a DO block that skips duplicates. */
  private tolerant = false;

  /** A file, or a transaction, starts afresh. */
  settle(): void {
    this.since = this.changes;
    this.inside = false;
    // rationale: an element with no name is never found.
    // Stryker disable next-line ArrayDeclaration: equivalent mutant (see above).
    this.savepoints = [];
  }

  private transaction(tokens: SqlToken[], cursor: SqlCursor): void {
    const verb = (tokens[0] as SqlToken).key;
    if (verb === "begin" || verb === "start") {
      // Statements after a BEGIN that no semicolon ends would be lost.
      if (tokens.some((t) => among(t.key, "create alter drop")))
        unreadable(tokens);
      if (!this.inside) this.since = this.changes;
      this.inside = true;
      return;
    }
    if (verb === "commit" || verb === "end") {
      this.settle();
      return;
    }
    cursor.skip("work transaction");
    const to = cursor.take("to");
    cursor.take("savepoint");
    // rationale: either case folds the same names together.
    // Stryker disable next-line MethodExpression: equivalent mutant (see above).
    const name = cursor.name()?.identity.toLowerCase();
    const found = this.savepoints.map((mark) => mark.name).lastIndexOf(name);
    if (verb === "savepoint") this.savepoints.push({ name, at: this.changes });
    else if (verb === "release") {
      if (found !== -1) this.savepoints.length = found;
    } else {
      const from = to ? this.savepoints[found]?.at : undefined;
      if (this.changes > (from ?? this.since))
        refuse(
          `${sqlText(tokens)} undoes table changes, so the schema after it is unknown`,
        );
      if (to) this.savepoints.length = found + 1;
      else this.settle();
    }
  }

  // Unqualified names mean the temporary table, which Kibi does not model, so
  // a permanent one of the same name cannot be told apart from it.
  private shadowed(name: string): never {
    refuse(
      `a temporary table and a permanent one are both named ${name}, so Kibi cannot tell which later statements change`,
    );
  }

  private addTemporary(ref: SqlName): void {
    const key = ref.identity.toLowerCase();
    if (this.tables.has(key)) this.shadowed(ref.name);
    this.temporary.add(key);
  }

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
      this.addTemporary(ref);
      return;
    }
    if (this.temporary.has(key)) this.shadowed(name);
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

  private dropTable(
    tokens: SqlToken[],
    cursor: SqlCursor,
    temporary: boolean,
  ): void {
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
      // MySQL's DROP TEMPORARY TABLE leaves a permanent table alone.
      else if (found !== undefined && !temporary) {
        if (cascade) this.removeForeignKeys(this.inbound(found));
        this.tables.delete(found.identity.toLowerCase());
      }
    }
  }

  private renameTable(table: SqlTable, to: SqlName): void {
    const key = to.identity.toLowerCase();
    if (this.temporary.has(key)) this.shadowed(to.name);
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
        this.addTemporary(to);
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
      if (this.calls(this.ddlRoutines, tokens, at)) return true;
      if (!among(token.key, "create alter drop")) return false;
      const object = new SqlCursor(tokens.slice(at + 1));
      object.skip("or replace global local unlogged foreign virtual");
      return among(object.key, "table schema domain");
    });
  }

  // Whether code may run SQL Kibi cannot see: EXECUTE of anything but one
  // whole string literal, itself or through a routine.
  private builds(code: string): boolean {
    let statements: SqlToken[][];
    try {
      statements = sqlStatements(code);
    } catch {
      return /\bexecute\b/i.test(code);
    }
    return statements.some((tokens) =>
      tokens.some((token, at) => {
        if (token.kind === "dollar") return this.builds(token.value);
        if (this.callsBuilt(tokens, at)) return true;
        // A trigger's EXECUTE FUNCTION and GRANT EXECUTE ON run no text.
        if (
          token.key !== "execute" ||
          among(tokens[at + 1]?.key, "function procedure on")
        )
          return false;
        const [text, next] = tokens.slice(at + 1);
        if (
          (text?.kind === "string" || text?.kind === "dollar") &&
          (next === undefined || among(next.key, "; into using loop"))
        )
          return this.builds(text.value);
        return true;
      }),
    );
  }

  // A call of a routine that builds its SQL. A trigger only names it.
  private callsBuilt(tokens: readonly SqlToken[], at: number): boolean {
    let start = at;
    while (tokens[start - 1]?.key === ".") start -= 2;
    return (
      this.calls(this.builtRoutines, tokens, at) &&
      !among(tokens[start - 1]?.key, "function procedure")
    );
  }

  private calls(
    routines: ReadonlySet<string>,
    tokens: readonly SqlToken[],
    at: number,
  ): boolean {
    const token = tokens[at] as SqlToken;
    const named = token.kind === "word" || token.kind === "quoted";
    return (
      named &&
      routines.has(token.value.toLowerCase()) &&
      (tokens[at + 1]?.key === "(" || tokens[at - 1]?.key === "call")
    );
  }

  private routine(tokens: SqlToken[], cursor: SqlCursor): void {
    const name = cursor.name()?.name.toLowerCase();
    if (name === undefined) unreadable(tokens);
    this.routines.add(name);
    // The statement itself holds $$ bodies and MySQL's unquoted ones; a
    // body quoted as a string after AS is read on its own.
    const code = [
      sqlText(tokens),
      ...tokens
        .filter(
          (token, at) =>
            token.kind === "string" &&
            (tokens[at - 1] as SqlToken).key === "as",
        )
        .map((body) => body.value),
    ];
    this.ddlRoutines.delete(name);
    this.builtRoutines.delete(name);
    if (code.some((body) => this.holdsDdl(body))) this.ddlRoutines.add(name);
    else if (code.some((body) => this.builds(body)))
      this.builtRoutines.add(name);
  }

  private doBlock(tokens: SqlToken[]): void {
    const body = tokens.find((t) => t.kind === "dollar" || t.kind === "string");
    if (body === undefined) unreadable(tokens);
    const inner = sqlStatements(body.value);
    const flat = inner.flat();
    if (!this.holdsDdl(body.value)) {
      // PERFORM and EXECUTE run code Kibi cannot see.
      if (
        runsText(flat) ||
        flat.some((t) => t.key === "perform") ||
        this.builds(body.value)
      )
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
        this.addTemporary(ref);
        this.changes++;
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
      tokens.some(
        (_, at) =>
          this.calls(this.ddlRoutines, tokens, at) ||
          this.callsBuilt(tokens, at),
      )
    )
      refuse(
        `a routine that changes tables may run here (${sqlText(tokens).slice(0, 80)})`,
      );
    if (kind !== undefined) {
      this.define(tokens, cursor, { verb, kind, temporary, replace });
      return;
    }
    if (among(verb, "begin start commit end abort rollback savepoint release"))
      this.transaction(tokens, cursor);
    else if (verb === "do") this.doBlock(tokens);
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
    this.changes++;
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
    if (among(kind, "table schema domain")) this.changes++;
    if (kind === "table") {
      if (verb === "alter") this.alterTable(tokens, cursor);
      else if (verb === "drop") this.dropTable(tokens, cursor, temporary);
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
        this.builtRoutines.delete(name as string);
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
  result(): SchemaTable[] {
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
  "analyze",
  "attach",
  "checkpoint",
  "close",
  "cluster",
  "comment",
  "copy",
  "deallocate",
  "declare",
  "delete",
  "detach",
  "discard",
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
  "replace",
  "reset",
  "revoke",
  "security",
  "set",
  "show",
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

/**
 * The tables migration files leave behind, read in the order given. A string
 * says why they cannot be read; null, that no table was created.
 */
export function replayMigrations(
  migrations: readonly (readonly [file: string, text: string])[],
): SchemaTable[] | string | null {
  const replay = new SqlReplay();
  for (const [file, text] of migrations) {
    try {
      replay.settle();
      for (const statement of sqlStatements(text, true))
        replay.apply(statement);
    } catch (error) {
      // A refusal, or a statement the replay could not finish reading.
      return `${file}: ${(error as Error).message}`;
    }
  }
  return replay.created ? replay.result() : null;
}
