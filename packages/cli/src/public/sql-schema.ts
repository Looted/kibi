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

// ---- Tokens ----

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
  /** Whether a BEGIN ... END block of a routine holds it. */
  inBlock: boolean;
};

/**
 * What the dialects disagree on. A file is read each way, and the ways must
 * agree.
 */
type Reading = {
  /** A backslash escapes the next character of a quoted string (MySQL). */
  escapes: boolean;
  /** # starts a comment and the server runs /*! ... *\/ (MySQL). */
  mysql: boolean;
};

function refuse(reason: string): never {
  throw new Error(reason);
}

/** Whether a keyword or punctuation is one of the space-separated words. */
function among(key: string | undefined, words: string): boolean {
  return words.split(" ").includes(key as string);
}

/** A statement as one line, comments dropped, for messages. */
function sqlText(tokens: readonly SqlToken[]): string {
  return tokens
    .map((token, at) =>
      at > 0 && token.start > (tokens[at - 1] as SqlToken).end
        ? ` ${token.raw}`
        : token.raw,
    )
    .join("");
}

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
// does a backslashed one where a backslash escapes.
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

// Whether only spaces and tabs stand before the position on its line.
function startsLine(text: string, at: number): boolean {
  let from = at - 1;
  while (text[from] === " " || text[from] === "\t") from--;
  const found = text[from];
  return found === undefined || found === "\n" || found === "\uFEFF";
}

// The section a marker comment opens, by each tool's own rules: goose takes
// any case and spacing, dbmate and sql-migrate only their exact words. All
// three want the comment at the start of its line.
function section(comment: string, indented: boolean): boolean | undefined {
  if (comment.includes("+goose")) {
    const word = comment
      .replaceAll("--", "")
      .replace("+goose", "")
      .trim()
      .toLowerCase();
    if (word !== "up" && word !== "down") return undefined;
    // goose rejects the file.
    if (indented) refuse(`${comment.trim()} is indented`);
    return word === "down";
  }
  if (indented) return undefined;
  const found =
    /^--\s*migrate:(up|down)(?!\S)/.exec(comment) ??
    /^-- \+migrate \s*(Up|Down)(?!\S)/.exec(comment);
  return found ? (found[1] as string).toLowerCase() === "down" : undefined;
}

// Whether only a count and a comment follow GO on its line.
function restOfLine(text: string, from: number): boolean {
  const rest = /[ \t]*\d*[ \t\r]*(?:--[^\n]*)?(?:\n|$)/y;
  rest.lastIndex = from;
  return rest.test(text);
}

// psql's own commands in a pg_dump file, which change no schema.
const PSQL_NEUTRAL =
  /\\(?:restrict|unrestrict|connect|c|echo|set|encoding|pset|timing)\b[^\n]*/y;

// The kinds of object CREATE makes. Only a trigger, function, procedure or
// event has a BEGIN ... END body.
const KINDS =
  "table view index trigger function procedure event type sequence schema domain policy";

/**
 * The statements of a file, as tokens, split at semicolons outside quotes,
 * comments, parentheses and the BEGIN ... END body of a routine, and at a
 * line holding only GO. In a migration file the down sections of goose,
 * dbmate and sql-migrate are left out.
 */
function sqlStatements(
  text: string,
  reading: Reading,
  sections = false,
): SqlToken[][] {
  const statements: SqlToken[][] = [];
  let current: SqlToken[] = [];
  let depth = 0;
  let block = 0;
  let at = 0;
  let down = false;
  // Whether the statement creates a routine, once its kind has been read.
  let routine: boolean | undefined;
  // Whether a /*! comment that the server runs is open.
  let running = false;
  const lexeme =
    /\s|--[^\n]*|\/\*|\*\/|['"`[]|\$(?:[A-Za-z_\u0080-\uffff][\w\u0080-\uffff]*)?\$|\$?[\w\u0080-\uffff][\w$\u0080-\uffff]*|./sy;
  // PostgreSQL's jsonb path operators, which a MySQL comment never looks like.
  const path = /#(?:>>?|-)\s*(?:'\{|array\b)/iy;
  const comment = (from: number) => {
    path.lastIndex = from;
    return reading.mysql && !path.test(text);
  };
  const flush = () => {
    if (current.length > 0 && !down) statements.push(current);
    current = [];
    routine = undefined;
  };
  const push = (kind: SqlToken["kind"], end: number, value: string) => {
    const raw = text.slice(at, end);
    // Quoted text keeps its quotes here, so it never compares as a keyword.
    const key = raw.toLowerCase();
    current.push({
      kind,
      raw,
      value,
      key,
      start: at,
      end,
      inBlock: block > 0,
    });
    at = end;
  };
  while (at < text.length) {
    if (running && text.startsWith("*/", at)) {
      running = false;
      at += 2;
      continue;
    }
    lexeme.lastIndex = at;
    const found = (lexeme.exec(text) as RegExpExecArray)[0];
    const next = at + found.length;
    const previous = current.at(-1);
    if (/^\s/.test(found)) at = next;
    else if (found.startsWith("--")) {
      const indented = at > 0 && !"\n\uFEFF".includes(text[at - 1] as string);
      const opened =
        sections && startsLine(text, at) ? section(found, indented) : undefined;
      if (opened !== undefined) {
        if (depth !== 0 || block !== 0)
          refuse(`a statement is cut off by ${found.trim()}`);
        flush();
        down = opened;
      }
      // Drizzle ends a statement with this comment alone.
      if (/^-->\s*statement-breakpoint/.test(found) && block === 0) {
        if (depth !== 0) refuse("a statement ends inside parentheses");
        flush();
      }
      at = next;
    } else if (found === "#" && comment(at)) {
      const line = text.indexOf("\n", at);
      at = line === -1 ? text.length : line;
    } else if (found === "/*") {
      // MariaDB guards its sandbox line with a version no server has.
      const run = /\/\*M?!(?!999999)\d*/y;
      run.lastIndex = at;
      if (reading.mysql && run.test(text)) {
        running = true;
        at = run.lastIndex;
      } else at = commentEnd(text, at);
    } else if (found === "'") {
      const escapes =
        reading.escapes || (previous?.key === "e" && previous.end === at);
      const end = quoteEnd(text, at, "'", escapes);
      push("string", end, text.slice(at + 1, end - 1).replaceAll("''", "'"));
    } else if (found === '"' || found === "`") {
      const end = quoteEnd(text, at, found, found === '"' && reading.escapes);
      push(
        "quoted",
        end,
        text.slice(at + 1, end - 1).replaceAll(found + found, found),
      );
    } else if (found === "[") {
      // text[], int[3], ARRAY[...] and x[1] are brackets; [dbo] is a name.
      const inside = /\[\s*[\]\d['-]/y;
      inside.lastIndex = at;
      const bracket =
        inside.test(text) ||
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
    } else if (/[\w\u0080-\uffff]/.test(found)) {
      // SQL Server ends a batch with a line that says GO.
      if (
        found.toLowerCase() === "go" &&
        depth === 0 &&
        block === 0 &&
        startsLine(text, at) &&
        restOfLine(text, next)
      ) {
        flush();
        const line = text.indexOf("\n", at);
        at = line === -1 ? text.length : line;
        continue;
      }
      push("word", next, found);
      const word = found.toLowerCase();
      if (
        routine === undefined &&
        (current[0] as SqlToken).key === "create" &&
        among(word, KINDS)
      )
        routine = among(word, "trigger function procedure event");
      if (!routine) continue;
      // A column may be named begin: UPDATE OF begin, new.begin, (begin int).
      if (word === "begin") {
        // A routine statement starts with CREATE, so a word precedes this one.
        const after = (previous as SqlToken).key;
        if (!among(after, "of . , ( = function procedure")) block++;
      } else if (block === 0) continue;
      else if (word === "case") block++;
      else if (word === "end") {
        const closing = /\s+(?:if|loop|while|repeat)\b/iy;
        closing.lastIndex = next;
        if (!closing.test(text)) block--;
      }
    } else if (found === ";" && depth === 0 && block === 0) {
      at = next;
      const copy =
        current[0]?.key === "copy" &&
        current.some(
          (token, index) =>
            token.key === "from" && current[index + 1]?.key === "stdin",
        );
      flush();
      if (copy) {
        // pg_dump writes a COPY's rows after it, up to a line with \.
        const data = /^\\\./gm;
        data.lastIndex = at;
        if (!data.exec(text)) refuse("a COPY ... FROM stdin has no end line");
        at = data.lastIndex;
      }
    } else if (found === "\\") {
      // \gexec, \i and their like run SQL the file does not show.
      PSQL_NEUTRAL.lastIndex = at;
      if (current.length > 0 || !PSQL_NEUTRAL.test(text))
        refuse(
          `Kibi cannot read the client command ${text.slice(at, at + 40).split("\n")[0]}`,
        );
      at = PSQL_NEUTRAL.lastIndex;
    } else {
      if (found === "(") depth++;
      if (found === ")" && --depth < 0) refuse("a ) closes nothing");
      push("punct", next, found);
    }
  }
  if (depth !== 0 || block !== 0) refuse("a ( or a BEGIN is never closed");
  flush();
  return statements;
}

/**
 * Whether a file can only be MySQL's: outside strings and comments it quotes
 * a name with backticks or names a table's ENGINE.
 */
function clearlyMysql(text: string): boolean {
  // rationale: a shortcut; lexing a file without either word finds neither.
  // Stryker disable next-line ConditionalExpression: equivalent mutant.
  if (!/`|engine/i.test(text)) return false;
  // rationale: when MySQL's reading fails, a compared reading fails too, so
  // what the catch answers changes no result.
  // Stryker disable BlockStatement: equivalent mutant (see above).
  try {
    return sqlStatements(text, { escapes: true, mysql: true }).some((tokens) =>
      tokens.some(
        (token, at) =>
          token.raw[0] === "`" ||
          (token.key === "engine" && tokens[at + 1]?.key === "="),
      ),
    );
  } catch {
    // rationale: see above.
    // Stryker disable next-line BooleanLiteral: equivalent mutant.
    return false;
  }
  // Stryker restore BlockStatement
}

// ---- Grammar ----

/** A table, column or constraint as a statement names it. */
type SqlName = {
  schema?: string;
  /** The spelling as written, quotes removed. */
  name: string;
  /** What the database compares: unquoted names fold to lowercase. */
  identity: string;
  /** Quoted as MySQL and SQL Server quote, which compare columns in any case. */
  loose: boolean;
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
      identity: last.kind === "word" ? last.key : last.value,
      loose: last.raw[0] === "`" || last.raw[0] === "[",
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

/** Refuses at the first word the grammar does not name. */
function misread(cursor: SqlCursor): never {
  const from = cursor.peek();
  return refuse(
    `Kibi cannot read ${from ? `"${from.raw.slice(0, 40)}"` : "the end"} in "${sqlText(cursor.tokens).slice(0, 80)}"`,
  );
}

/**
 * Takes the words a pattern names, or nothing. An element is a word or
 * a|b, N a name, V one word or string, G a parenthesised group; a trailing ?
 * makes it optional.
 */
function takes(cursor: SqlCursor, pattern: string): boolean {
  const start = cursor.at;
  for (const element of pattern.split(" ")) {
    const optional = element.endsWith("?");
    const wanted = optional ? element.slice(0, -1) : element;
    const before = cursor.at;
    let found: boolean;
    if (wanted === "N") found = cursor.name() !== null;
    else if (wanted === "G") found = cursor.group() !== null;
    else if (wanted === "V") {
      const kind = cursor.peek()?.kind;
      found = kind !== undefined && kind !== "punct";
      cursor.at++;
    } else {
      found = wanted.split("|").includes(cursor.key as string);
      cursor.at++;
    }
    if (found) continue;
    cursor.at = before;
    if (optional) continue;
    cursor.at = start;
    return false;
  }
  return true;
}

/** Takes the first of the patterns that is here. */
function takesOne(cursor: SqlCursor, patterns: readonly string[]): boolean {
  return patterns.some((pattern) => takes(cursor, pattern));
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
function nameList(cursor: SqlCursor): SqlName[] {
  const group = cursor.group();
  if (group === null) misread(cursor);
  return splitCommas(group).map((part) => {
    const at = new SqlCursor(part);
    const name = at.name();
    at.group();
    at.skip("asc desc");
    if (name === null || !at.done) misread(at);
    return name;
  });
}

// Skips [ ... ], nested or not.
function brackets(cursor: SqlCursor): boolean {
  if (cursor.key !== "[") return false;
  let depth = 0;
  do {
    const key = cursor.peek()?.key ?? misread(cursor);
    if (key === "[") depth++;
    if (key === "]") depth--;
    cursor.at++;
  } while (depth > 0);
  return true;
}

// The words that may follow the first word of a type.
const TYPE_WORDS =
  "precision varying unsigned signed zerofill binary ascii unicode national character char varchar nchar nvarchar int integer big small tiny medium long large object double raw byte array year month day hour minute second to";

// What can open a column's constraints, for SQLite's columns with no type.
const CONSTRAINT_WORDS =
  "constraint not null primary unique check references default collate generated as key auto_increment comment on";

/** A column type, and the name a DROP TYPE would call it by. */
function typeName(cursor: SqlCursor): string | undefined {
  if (among(cursor.key, CONSTRAINT_WORDS)) return undefined;
  const type = cursor.name();
  if (type === null) return undefined;
  while (!cursor.done && !cursor.is("character", "set")) {
    if (cursor.group() !== null || brackets(cursor)) continue;
    if (takes(cursor, "with|without local? time zone")) continue;
    if (!among(cursor.key, TYPE_WORDS)) break;
    cursor.at++;
  }
  return type.identity;
}

// One value of an expression, with its casts and subscripts.
function operand(cursor: SqlCursor): void {
  // rationale: a unary operator passed over backwards is re-read as a binary one.
  // Stryker disable next-line UpdateOperator: equivalent mutant (see above).
  while (among(cursor.key, "- + ~ ! .")) cursor.at++;
  const token = cursor.peek();
  if (token === undefined) misread(cursor);
  if (token.kind === "string" || token.kind === "dollar") cursor.at++;
  else if (cursor.group() === null) {
    if (cursor.take("case")) {
      for (let open = 1; open > 0; cursor.at++) {
        if (cursor.done) misread(cursor);
        if (cursor.key === "case") open++;
        if (cursor.key === "end") open--;
      }
    } else if (/^\d/.test(token.raw)) {
      cursor.at++;
      takes(cursor, ". V?");
    } else if (cursor.name() === null) misread(cursor);
    else {
      // date '...', _utf8mb4'...', N'...', INTERVAL '1' DAY, f(...).
      if (cursor.peek()?.kind === "string") {
        cursor.at++;
        if (token.key === "interval")
          cursor.skip("year month day hour minute second to");
      }
      cursor.group();
    }
  }
  while (!cursor.done) {
    if (cursor.take(":", ":")) typeName(cursor);
    else if (!brackets(cursor)) break;
  }
}

/** A DEFAULT's value: operands joined by operators, as PostgreSQL's b_expr. */
function expression(cursor: SqlCursor): void {
  operand(cursor);
  for (;;) {
    if (
      takes(cursor, "is not? null|true|false") ||
      takes(cursor, "is not? distinct from")
    ) {
      if ((cursor.tokens[cursor.at - 1] as SqlToken).key === "from")
        operand(cursor);
      continue;
    }
    if (
      !takes(cursor, "at time zone") &&
      !takes(cursor, "like|ilike|div|mod")
    ) {
      let joined = false;
      while (among(cursor.key, "- + * / % ^ | & = < > ! ~ # @")) {
        cursor.at++;
        joined = true;
      }
      if (!joined) return;
    }
    operand(cursor);
  }
}

/** The target of a foreign key, and what its clauses say about deletes. */
type Reference = {
  target: SqlName;
  columns: SqlName[] | undefined;
  onDelete: string;
};

const DEFERRABLE = [
  "deferrable",
  "not deferrable",
  "initially deferred|immediate",
];

/** The rest of a REFERENCES clause. */
function reference(cursor: SqlCursor): Reference {
  const target = cursor.name();
  if (target === null) misread(cursor);
  const columns = cursor.key === "(" ? nameList(cursor) : undefined;
  let onDelete = "";
  for (;;) {
    if (takes(cursor, "on delete|update")) {
      const deletes =
        (cursor.tokens[cursor.at - 1] as SqlToken).key === "delete";
      const from = cursor.at;
      if (
        !takesOne(cursor, [
          "cascade",
          "restrict",
          "no action",
          "set null|default",
        ])
      )
        misread(cursor);
      const action = cursor.tokens
        .slice(from, cursor.at)
        .map((token) => token.key)
        .join(" ");
      // PostgreSQL may name the columns SET NULL clears.
      cursor.group();
      if (deletes) onDelete = ` on delete ${action}`;
    } else if (
      !takesOne(cursor, [
        "match full|partial|simple",
        "not for replication",
        ...DEFERRABLE,
      ])
    )
      return { target, columns, onDelete };
  }
}

// Column words that change neither nullability, keys nor the column's type.
const COLUMN_OPTIONS = [
  "on conflict rollback|abort|fail|ignore|replace",
  "on update current_timestamp|now|localtime|localtimestamp G?",
  "collate N",
  "character set V",
  "charset V",
  "comment V",
  "storage V",
  "compression V",
  "column_format V",
  "invisible",
  "visible",
  "sparse",
  "rowguidcol",
  "not for replication",
  "masked with G",
  "srid V",
  "asc|desc",
  "autoincrement",
  "clustered|nonclustered",
  "check G",
  "no inherit",
  "not? enforced",
  "include G",
  "with G",
  "using index tablespace N",
  "nulls not? distinct",
  "options G",
  "virtual|stored|persistent",
  ...DEFERRABLE,
];

/** What a column definition says after the column's name. */
type ColumnSpec = {
  type: string | undefined;
  notNull: boolean;
  generated: boolean;
  primary: boolean;
  references: (Reference & { constraint: SqlName | undefined })[];
};

const SERIAL_TYPES = "serial serial2 serial4 serial8 smallserial bigserial";

/**
 * A column definition after its name. The cursor stops at the first word
 * that is no part of it.
 */
function columnSpec(cursor: SqlCursor): ColumnSpec {
  const type = typeName(cursor);
  const spec: ColumnSpec = {
    type,
    notNull: among(type, SERIAL_TYPES),
    generated: false,
    primary: false,
    references: [],
  };
  let constraint: SqlName | undefined;
  while (!cursor.done) {
    if (takes(cursor, "constraint")) {
      constraint = cursor.name() ?? misread(cursor);
    } else if (
      takesOne(cursor, [
        "not null",
        "auto_increment",
        "serial default value",
        "identity G?",
        "generated always as identity G?",
        "generated by default as identity G?",
      ])
    )
      spec.notNull = true;
    // MySQL's KEY alone is PRIMARY KEY.
    else if (takes(cursor, "primary? key")) spec.primary = true;
    else if (takes(cursor, "generated always as G") || takes(cursor, "as G"))
      spec.generated = true;
    else if (takes(cursor, "default")) expression(cursor);
    else if (takes(cursor, "references"))
      spec.references.push({ ...reference(cursor), constraint });
    else if (
      !takes(cursor, "null") &&
      !takes(cursor, "unique key?") &&
      !takesOne(cursor, COLUMN_OPTIONS)
    )
      break;
  }
  return spec;
}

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

// What may follow a table constraint's columns.
const INDEX_OPTIONS = [
  "using index tablespace N",
  "using btree|hash|gin|gist|brin|rtree",
  "with G",
  "include G",
  "where G",
  "tablespace N",
  "comment V",
  "key_block_size =? V",
  "visible",
  "invisible",
  "not valid",
  "no inherit",
  "not? enforced",
  "on conflict rollback|abort|fail|ignore|replace",
  "on N",
  ...DEFERRABLE,
];

type TableConstraint =
  | { kind: "primary"; name: SqlName | undefined; columns: SqlName[] }
  | {
      kind: "foreign";
      name: SqlName | undefined;
      columns: SqlName[];
      reference: Reference;
    }
  | { kind: "other" };

/**
 * The table constraint that fills the cursor, or null when a column starts
 * here.
 */
function tableConstraint(cursor: SqlCursor): TableConstraint | null {
  let name: SqlName | undefined;
  const named = takes(cursor, "constraint");
  if (named && !among(cursor.key, "primary unique foreign check exclude"))
    name = cursor.name() ?? misread(cursor);
  const next = cursor.peek(1)?.key;
  // rationale: a caller only compares the kind with primary and foreign.
  // Stryker disable next-line ObjectLiteral,StringLiteral: equivalent mutant.
  let found: TableConstraint = { kind: "other" };
  if (takes(cursor, "primary key")) {
    // CLUSTERED and an index name read alike.
    if (cursor.key !== "using") cursor.name();
    takes(cursor, "using btree|hash");
    found = { kind: "primary", name, columns: nameList(cursor) };
  } else if (takes(cursor, "foreign key")) {
    // MySQL allows IF NOT EXISTS and an index name before the columns.
    takes(cursor, "if not exists");
    cursor.name();
    const columns = nameList(cursor);
    if (!takes(cursor, "references")) misread(cursor);
    found = { kind: "foreign", name, columns, reference: reference(cursor) };
  } else if (
    cursor.key === "unique" ||
    (cursor.key === "check" && next === "(") ||
    (cursor.key === "exclude" && among(next, "( using")) ||
    mysqlIndex(cursor)
  ) {
    takesOne(cursor, [
      "unique key|index?",
      "fulltext|spatial? key|index",
      "fulltext|spatial",
    ]);
    takes(cursor, "clustered|nonclustered");
    // The word CHECK or EXCLUDE, or an index name.
    if (!among(cursor.key, "using nulls")) cursor.name();
    takes(cursor, "using btree|hash|gin|gist|brin|rtree|spgist");
    takes(cursor, "nulls not? distinct");
    if (cursor.group() === null) misread(cursor);
  } else {
    if (named || cursor.key === "like" || cursor.is("period", "for"))
      misread(cursor);
    return null;
  }
  while (takesOne(cursor, INDEX_OPTIONS));
  if (!cursor.done) misread(cursor);
  return found;
}

// Table options of MySQL, PostgreSQL, SQLite and SQL Server that add no
// column and change none.
const TABLE_OPTIONS = [
  ",",
  "engine =? V",
  "default? charset =? V",
  "default? character set =? V",
  "default? collate =? V",
  "auto_increment =? V",
  "comment =? V",
  "row_format =? V",
  "key_block_size =? V",
  "pack_keys =? V",
  "checksum =? V",
  "delay_key_write =? V",
  "max_rows =? V",
  "min_rows =? V",
  "avg_row_length =? V",
  "stats_persistent =? V",
  "stats_auto_recalc =? V",
  "stats_sample_pages =? V",
  "compression =? V",
  "encryption =? V",
  "page_compressed =? V",
  "page_checksum =? V",
  "transactional =? V",
  "storage disk|memory",
  "tablespace V",
  "with G",
  "without oids|rowid",
  "strict",
  "using N",
  "on commit drop",
  "on commit delete|preserve rows",
  "on V",
  "textimage_on V",
  "partition by linear? range|list|hash|key columns? G",
  "partitions V",
  "subpartition by linear? hash|key G",
  "subpartitions V",
  "G",
];

/** Whether everything after CREATE TABLE's columns is a known option. */
function tableOptions(cursor: SqlCursor): void {
  while (takesOne(cursor, TABLE_OPTIONS));
  if (!cursor.done) misread(cursor);
}

/**
 * Whether these options name a storage engine other than InnoDB. MyISAM,
 * Aria and the others accept a foreign key and then ignore it.
 */
function ignoresForeignKeys(tokens: readonly SqlToken[]): boolean {
  const at = tokens.findIndex((token) => token.key === "engine");
  if (at < 0) return false;
  // The options were already matched, so a value follows ENGINE.
  const equals = (tokens[at + 1] as SqlToken).key === "=";
  const value = tokens[at + (equals ? 2 : 1)] as SqlToken;
  return value.value.toLowerCase() !== "innodb";
}

// ALTER TABLE actions that change neither the columns, their nullability,
// their types nor the foreign keys.
const NEUTRAL_ACTIONS = [
  "enable|disable|force row level security",
  "no force row level security",
  "enable always|replica trigger|rule N",
  "enable|disable trigger|rule N",
  "enable|disable keys",
  "replica identity default|full|nothing",
  "replica identity using index N",
  "owner to N",
  "set tablespace N",
  "set logged|unlogged",
  "set without oids|cluster",
  "set access method N",
  "set G",
  "reset G",
  "cluster on N",
  "validate constraint N",
  "alter constraint N not? deferrable? initially? deferred|immediate?",
  "engine =? V",
  "auto_increment =? V",
  "comment =? V",
  "row_format =? V",
  "default? charset =? V default? collate? =? V?",
  "default? character set =? V default? collate? =? V?",
  "convert to character set V collate? V?",
  "default? collate =? V",
  "algorithm =? V",
  "lock =? V",
  "force",
];

/** Whether the whole ALTER TABLE action is one that changes nothing read. */
function neutralAction(action: readonly SqlToken[]): boolean {
  const cursor = new SqlCursor(action);
  return takesOne(cursor, NEUTRAL_ACTIONS) && cursor.done;
}

// ---- Replay ----

/** A table as a schema reader ends with it. */
export type SchemaTable = {
  name: string;
  columns: Map<string, SourceColumn>;
  foreignKeys: string[];
};

const TABLE_DDL_TEXT =
  /\b(?:create|alter|drop)\s+(?:(?:or\s+replace|global|local|unlogged|foreign|virtual)\s+)*(?:table|schema|domain)\b/i;

function lastKey(tokens: readonly SqlToken[]): string | undefined {
  return (tokens.at(-1) as SqlToken).key;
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

// The words that open a change to a schema object.
const CHANGED =
  "table schema domain type extension collation function procedure routine";

// Whether a statement holds a second one that no semicolon ends, so what it
// changes would be lost.
function swallows(tokens: readonly SqlToken[]): boolean {
  // ALTER PUBLICATION p DROP TABLE t changes membership, not the table.
  if (
    (tokens[0] as SqlToken).key === "alter" &&
    among(tokens[1]?.key, "publication extension")
  )
    return false;
  // Parentheses hold no second statement: a rule's actions run later.
  let depth = 0;
  return tokens.some((token, at) => {
    if (token.key === "(") depth++;
    if (token.key === ")") depth--;
    if (at === 0 || token.inBlock || depth > 0) return false;
    if (token.key === "do") return tokens[at + 1]?.kind === "dollar";
    if (!among(token.key, "create alter drop rename")) return false;
    let next = at + 1;
    while (
      among(
        tokens[next]?.key,
        "or replace global local temp temporary unlogged foreign virtual",
      )
    )
      next++;
    const named = tokens[next + 1];
    return (
      among(tokens[next]?.key, CHANGED) &&
      named !== undefined &&
      !among(named.key, "to from on , ) ; cascade restrict")
    );
  });
}

// Schemas an unqualified name stands for in PostgreSQL, SQL Server, SQLite.
function namedSchema(schema: string): string {
  return among(schema, "public dbo main") ? "" : schema;
}

// Whether two spellings name one thing to the database. Names that differ
// only in case cannot be told apart from here.
function sameName(
  had: { name: string; identity: string; loose: boolean },
  ref: SqlName,
  anyCase: boolean,
): void {
  const loose = (had.loose || ref.loose) && (anyCase || had.name === ref.name);
  if (had.identity !== ref.identity && !loose)
    refuse(
      `${had.identity} and ${ref.identity} differ only in case, so Kibi cannot tell whether they are one name`,
    );
}

// PostgreSQL cuts a name at 63 bytes, between characters.
function clip(name: string, bytes: number): string {
  let kept = "";
  let size = 0;
  for (const character of name) {
    size += Buffer.byteLength(character);
    if (size > bytes) break;
    kept += character;
  }
  return kept;
}

// PostgreSQL's makeObjectName: the longer of the two parts is shortened
// until table_columns_label fits.
function foreignKeyName(
  table: string,
  columns: readonly string[],
  label: string,
): string {
  const joined = clip(columns.join("_"), 63);
  const room = 61 - Buffer.byteLength(label);
  let first = Buffer.byteLength(table);
  let second = Buffer.byteLength(joined);
  while (first + second > room)
    if (first > second) first--;
    else second--;
  return `${clip(table, first)}_${clip(joined, second)}_${label}`;
}

type ConstraintName = { name: string; identity: string; loose: boolean };

function constraintName(ref: SqlName): ConstraintName {
  return {
    name: ref.name,
    identity: clip(ref.identity, 63),
    loose: ref.loose,
  };
}

type ForeignKey = {
  columns: string[];
  target: SqlName;
  targetColumns: string[];
  onDelete: string;
  /** The name DROP CONSTRAINT uses. */
  constraint: ConstraintName;
};

type SqlColumnState = {
  name: string;
  nullable: boolean;
  identity: string;
  loose: boolean;
  type: string | undefined;
  generated: boolean;
};

type SqlTable = {
  name: string;
  identity: string;
  loose: boolean;
  /** The schema that holds it; "?n" when the search_path does not say. */
  schema: string;
  /** Columns by lowercase name. */
  columns: Map<string, SqlColumnState>;
  /** Its storage engine ignores foreign keys. */
  noKeys: boolean;
  primaryKey: string[];
  foreignKeys: ForeignKey[];
};

// Functions of PostGIS that add and drop columns and tables.
const CHANGING_FUNCTIONS = [
  "addgeometrycolumn",
  "dropgeometrycolumn",
  "dropgeometrytable",
];

type Routine = {
  /** The parameters as written, which tell overloads apart. */
  signature: string;
  ddl: boolean;
  built: boolean;
  /** The names it calls, and the names a trigger it creates runs. */
  calls: Set<string>;
  triggers: Set<string>;
};

// Which routines may change tables, themselves or through one they call, in
// whatever order the migrations define them.
class Routines {
  private defined = new Map<string, Routine[]>();
  private callers = new Map<string, Set<string>>();
  /** Routines that may run table DDL. */
  readonly ddl = new Set(CHANGING_FUNCTIONS);
  /** Routines that may run SQL they build. */
  readonly built = new Set<string>();

  has(name: string): boolean {
    return this.defined.has(name);
  }

  overloads(name: string): Routine[] {
    return this.defined.get(name) ?? [];
  }

  add(name: string, routine: Routine, replace: boolean): void {
    const kept = this.overloads(name).filter(
      (other) => !replace || other.signature !== routine.signature,
    );
    // rationale: recomputing when nothing was replaced gives the same marks.
    // Stryker disable next-line ConditionalExpression,EqualityOperator: equivalent mutant.
    const lost = kept.length < this.overloads(name).length;
    this.defined.set(name, [...kept, routine]);
    for (const called of [...routine.calls, ...routine.triggers]) {
      const callers = this.callers.get(called) ?? new Set();
      this.callers.set(called, callers.add(name));
    }
    // A routine that was replaced may have been what marked others.
    // rationale: recomputing when nothing was replaced gives the same marks.
    // Stryker disable next-line ConditionalExpression: equivalent mutant.
    if (lost) this.recompute();
    else this.spread(name);
  }

  /** Forgets a routine, unless overloads leave open which one is meant. */
  drop(name: string): void {
    if (this.overloads(name).length !== 1) return;
    this.defined.delete(name);
    this.recompute();
  }

  private recompute(): void {
    this.ddl.clear();
    for (const name of CHANGING_FUNCTIONS) this.ddl.add(name);
    this.built.clear();
    for (const name of this.defined.keys()) this.spread(name);
  }

  // Marks a routine and every caller that the mark reaches.
  private spread(from: string): void {
    const open = [from];
    for (let name = open.pop(); name !== undefined; name = open.pop()) {
      const all = this.overloads(name);
      let grew = false;
      if (
        !this.ddl.has(name) &&
        all.some(
          (one) =>
            one.ddl ||
            [...one.calls, ...one.triggers].some((c) => this.ddl.has(c)),
        )
      ) {
        this.ddl.add(name);
        grew = true;
      }
      if (
        !this.built.has(name) &&
        all.some(
          (one) => one.built || [...one.calls].some((c) => this.built.has(c)),
        )
      ) {
        this.built.add(name);
        grew = true;
      }
      // rationale: a name no routine has is marked by nothing.
      // Stryker disable next-line ArrayDeclaration: equivalent mutant (see above).
      if (grew) open.push(...(this.callers.get(name) ?? []));
    }
  }
}

// The name a call at this token would run, and whether a trigger names it.
function called(
  tokens: readonly SqlToken[],
  at: number,
): { name: string; trigger: boolean } | null {
  const token = tokens[at] as SqlToken;
  if (token.kind !== "word" && token.kind !== "quoted") return null;
  if (tokens[at + 1]?.key !== "(" && tokens[at - 1]?.key !== "call")
    return null;
  let start = at;
  while (tokens[start - 1]?.key === ".") start -= 2;
  return {
    name: token.value.toLowerCase(),
    trigger: among(tokens[start - 1]?.key, "function procedure"),
  };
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
  private routines = new Routines();
  /** The schema an unqualified name is created in. */
  private current = "";
  private unknowns = 0;
  /** Whether a CREATE TABLE was read. */
  created = false;
  /** Foreign keys of the table being created, added when it is complete. */
  private later: (() => void)[] | null = null;
  /** Set while applying the one statement of a DO block that skips duplicates. */
  private tolerant = false;

  constructor(
    private readonly reading: Reading,
    // Whether the files can only be PostgreSQL's or SQLite's.
    private readonly postgres: () => boolean,
  ) {}

  private statements(code: string): SqlToken[][] {
    return sqlStatements(code, this.reading);
  }

  // A schema no name can be compared with.
  private unknownSchema(): string {
    // rationale: counting down names each unknown schema apart as well.
    // Stryker disable next-line UpdateOperator: equivalent mutant (see above).
    return `?${++this.unknowns}`;
  }

  /** A file starts: a new session may not keep a changed search_path. */
  startFile(): void {
    if (this.current !== "") this.current = this.unknownSchema();
    this.settle();
  }

  // A transaction ends.
  private settle(): void {
    this.since = this.changes;
    this.inside = false;
    // rationale: an element with no name is never found.
    // Stryker disable next-line ArrayDeclaration: equivalent mutant (see above).
    this.savepoints = [];
  }

  private transaction(tokens: SqlToken[], cursor: SqlCursor): void {
    const verb = (tokens[0] as SqlToken).key;
    if (verb === "begin" || verb === "start") {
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
    if (table === undefined) return undefined;
    sameName(table, ref, false);
    if (ref.schema === undefined) return table;
    if (table.schema.startsWith("?"))
      refuse(
        `cannot tell whether ${ref.schema}.${ref.name} is the table ${table.name}, which was created under a changed search_path`,
      );
    return namedSchema(table.schema) === namedSchema(ref.schema)
      ? table
      : undefined;
  }

  private table(ref: SqlName): SqlTable | undefined {
    const found = this.find(ref);
    return found === "temporary" ? undefined : found;
  }

  private column(table: SqlTable, ref: SqlName): SqlColumnState | undefined {
    const column = table.columns.get(ref.identity.toLowerCase());
    if (column) sameName(column, ref, true);
    return column;
  }

  private ignoredKeys(table: SqlTable): never {
    refuse(
      `${table.name} uses a storage engine that ignores foreign keys, so Kibi cannot tell whether its foreign keys exist`,
    );
  }

  private addForeignKey(
    table: SqlTable,
    name: SqlName | undefined,
    columns: SqlName[],
    reference: Reference,
  ): void {
    if (this.later !== null) {
      // It may point at a primary key of this table, declared later.
      this.later.push(() =>
        this.addForeignKey(table, name, columns, reference),
      );
      return;
    }
    if (table.noKeys) this.ignoredKeys(table);
    const { target, onDelete } = reference;
    let targetColumns = reference.columns?.map((column) => column.name);
    const referenced = this.table(target);
    if (targetColumns === undefined) {
      // Without a column list the key points at the target's primary key.
      if (referenced === undefined || referenced.primaryKey.length === 0)
        refuse(
          `a foreign key of ${table.name} references ${target.name} without naming columns, and Kibi read no primary key of it`,
        );
      targetColumns = referenced.primaryKey;
      // MariaDB points it at the columns named like its own instead, where the
      // target has them.
      const named = columns.map((column) => column.identity);
      if (
        named.every((identity) => referenced.columns.has(identity)) &&
        named.join() !== targetColumns.join() &&
        !this.postgres()
      )
        refuse(
          `a foreign key of ${table.name} references ${target.name} without naming columns, which PostgreSQL reads as its primary key and MariaDB as its ${columns.map((column) => column.name).join(", ")}`,
        );
    } else if (referenced)
      for (const column of reference.columns as SqlName[])
        this.column(referenced, column);
    const owned = columns.map(
      (column) => this.column(table, column)?.identity ?? column.identity,
    );
    const taken = (identity: string) =>
      table.foreignKeys.some((fk) => fk.constraint.identity === identity);
    let constraint: ConstraintName;
    if (name === undefined) {
      // PostgreSQL numbers the default names of further keys alike.
      let identity = foreignKeyName(table.identity, owned, "fkey");
      for (let n = 1; taken(identity); n++)
        identity = foreignKeyName(table.identity, owned, `fkey${n}`);
      constraint = { name: identity, identity, loose: table.loose };
    } else {
      constraint = constraintName(name);
      if (taken(constraint.identity)) {
        if (this.tolerant) return;
        refuse(`${table.name} already has a constraint ${name.name}`);
      }
    }
    table.foreignKeys.push({
      columns: columns.map((column) => column.name),
      target,
      targetColumns,
      onDelete,
      constraint,
    });
  }

  private setPrimaryKey(table: SqlTable, columns: readonly SqlName[]): void {
    table.primaryKey = columns.map((ref) => {
      const column = this.column(table, ref);
      if (column) column.nullable = false;
      return column?.name ?? ref.name;
    });
  }

  private defineColumn(table: SqlTable, ref: SqlName, spec: ColumnSpec): void {
    table.columns.set(ref.identity.toLowerCase(), {
      name: ref.name,
      identity: ref.identity,
      loose: ref.loose,
      type: spec.type,
      generated: spec.generated,
      nullable: !spec.notNull,
    });
    if (spec.primary) this.setPrimaryKey(table, [ref]);
    for (const reference of spec.references)
      this.addForeignKey(table, reference.constraint, [ref], reference);
  }

  private columnName(cursor: SqlCursor): SqlName {
    const ref = cursor.name();
    if (ref === null || ref.schema !== undefined) misread(cursor);
    return ref;
  }

  // One column definition; the cursor is left after it.
  private addColumn(
    table: SqlTable,
    cursor: SqlCursor,
    ifNotExists: boolean,
  ): void {
    const ref = this.columnName(cursor);
    const spec = columnSpec(cursor);
    const existing = this.column(table, ref);
    if (existing !== undefined) {
      if (ifNotExists || this.tolerant) return;
      refuse(`${table.name} already has a column ${ref.name}`);
    }
    this.defineColumn(table, ref, spec);
  }

  // MySQL's MODIFY and CHANGE give a column a whole new definition. Its keys
  // stay, so a primary key column stays NOT NULL.
  private redefineColumn(
    table: SqlTable,
    from: SqlName,
    cursor: SqlCursor,
    to: SqlName,
  ): void {
    const column = this.column(table, from);
    if (column === undefined)
      refuse(
        `${table.name} has no column ${from.name} that Kibi read (${sqlText(cursor.tokens).slice(0, 80)})`,
      );
    const spec = columnSpec(cursor);
    // MySQL versions disagree on whether an inline REFERENCES counts here.
    if (spec.references.length > 0) misread(cursor);
    this.renameColumn(table, column, to);
    column.type = spec.type;
    column.generated = spec.generated;
    column.nullable = !spec.notNull && !table.primaryKey.includes(column.name);
    if (spec.primary) this.setPrimaryKey(table, [to]);
  }

  // One element of CREATE TABLE's parentheses.
  private tableElement(table: SqlTable, element: SqlToken[]): void {
    const cursor = new SqlCursor(element);
    const constraint = tableConstraint(cursor);
    if (constraint === null) {
      this.addColumn(table, cursor, false);
      if (!cursor.done) misread(cursor);
    } else if (constraint.kind === "primary")
      this.setPrimaryKey(table, constraint.columns);
    else if (constraint.kind === "foreign")
      this.addForeignKey(
        table,
        constraint.name,
        constraint.columns,
        constraint.reference,
      );
  }

  private createTable(
    tokens: SqlToken[],
    cursor: SqlCursor,
    temporary: boolean,
  ): void {
    const ifNotExists = cursor.take("if", "not", "exists");
    const ref = cursor.name();
    if (ref === null) unreadableTable(tokens);
    const { name, identity, loose } = ref;
    const key = identity.toLowerCase();
    if (temporary) {
      if (swallows(tokens)) unreadable(tokens);
      this.addTemporary(ref);
      return;
    }
    if (this.temporary.has(key)) this.shadowed(name);
    const schema = ref.schema ?? this.current;
    const existing = this.tables.get(key);
    if (existing !== undefined) {
      sameName(existing, ref, false);
      if (namedSchema(existing.schema) !== namedSchema(schema))
        refuse(
          `two schemas may hold a table named ${name}, which Kibi cannot keep apart`,
        );
      if (!ifNotExists && !this.tolerant) refuse(`${name} is created twice`);
      if (swallows(tokens)) unreadable(tokens);
      return;
    }
    // AS SELECT, LIKE and PARTITION OF take columns from elsewhere.
    const body = cursor.group();
    if (body === null) unreadableTable(tokens);
    const options = cursor.tokens.slice(cursor.at);
    tableOptions(cursor);
    const table: SqlTable = {
      name,
      identity,
      loose,
      schema,
      columns: new Map(),
      noKeys: ignoresForeignKeys(options),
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

  private renameColumn(
    table: SqlTable,
    column: SqlColumnState,
    to: SqlName,
  ): void {
    const from = column.name;
    const rename = (names: string[]) =>
      names.map((n) => (n.toLowerCase() === from.toLowerCase() ? to.name : n));
    const taken = table.columns.get(to.identity.toLowerCase());
    if (taken && taken !== column)
      refuse(`${table.name}.${from} is renamed to ${to.name}, which exists`);
    table.columns.delete(from.toLowerCase());
    column.name = to.name;
    column.identity = to.identity;
    column.loose = to.loose;
    table.columns.set(to.identity.toLowerCase(), column);
    for (const [, fk] of this.inbound(table))
      fk.targetColumns = rename(fk.targetColumns);
    for (const fk of table.foreignKeys) fk.columns = rename(fk.columns);
    table.primaryKey = rename(table.primaryKey);
  }

  private dropColumn(table: SqlTable, ref: SqlName, cascade: boolean): void {
    // A column Kibi did not read is not there to drop.
    if (this.column(table, ref) === undefined) return;
    const lower = ref.identity.toLowerCase();
    const holds = (names: string[]) =>
      names.some((n) => n.toLowerCase() === lower);
    if (cascade)
      this.removeForeignKeys(
        this.inbound(table).filter(([, fk]) => holds(fk.targetColumns)),
      );
    table.columns.delete(lower);
    table.foreignKeys = table.foreignKeys.filter((fk) => !holds(fk.columns));
    if (holds(table.primaryKey)) table.primaryKey = [];
  }

  private foreignKey(table: SqlTable, ref: SqlName): ForeignKey | undefined {
    const wanted = clip(ref.identity, 63).toLowerCase();
    const found = table.foreignKeys.find(
      (fk) => fk.constraint.identity.toLowerCase() === wanted,
    );
    if (found)
      sameName(
        found.constraint,
        { ...ref, identity: clip(ref.identity, 63) },
        true,
      );
    return found;
  }

  // Returns why the action cannot be applied, or null.
  private dropConstraint(
    table: SqlTable,
    ref: SqlName,
    ifExists: boolean,
    cascade: boolean,
  ): string | null {
    const found = this.foreignKey(table, ref);
    if (found) {
      this.removeForeignKeys([[table, found]]);
      return null;
    }
    const name = ref.identity.toLowerCase();
    // Dropping a primary or unique key CASCADE takes the keys that use it.
    if (cascade && this.inbound(table).length > 0)
      return `drops constraint ${name} CASCADE, and Kibi cannot tell which foreign keys go with it`;
    // With IF EXISTS a constraint the replay never declared is not there.
    // Without it the database had it, so a foreign key Kibi did not read
    // would leave the schema unknown.
    if (!ifExists && /(?:_fkey|_fk)$/i.test(ref.name))
      return `drops constraint ${name}, a foreign key Kibi did not read`;
    return null;
  }

  // ALTER [COLUMN] name ...
  private alterColumn(table: SqlTable | undefined, cursor: SqlCursor): void {
    takes(cursor, "column");
    const name = this.columnName(cursor);
    const column = table && this.column(table, name);
    const change = (make: (column: SqlColumnState) => void) => {
      if (column) make(column);
    };
    if (takes(cursor, "set not null"))
      change((c) => {
        c.nullable = false;
      });
    else if (takes(cursor, "drop not null"))
      change((c) => {
        c.nullable = true;
      });
    else if (takes(cursor, "set data? type") || takes(cursor, "type")) {
      const type = typeName(cursor);
      if (type === undefined) misread(cursor);
      takes(cursor, "collate N");
      // USING converts the values, whatever its expression says.
      if (takes(cursor, "using")) {
        if (swallows(cursor.tokens)) misread(cursor);
        cursor.at = cursor.tokens.length;
      }
      change((c) => {
        c.type = type;
      });
    } else if (takes(cursor, "set default")) expression(cursor);
    else if (takes(cursor, "drop expression")) {
      takes(cursor, "if exists");
      change((c) => {
        c.generated = false;
      });
    } else if (
      !takes(cursor, "drop default") &&
      !takes(cursor, "drop identity") &&
      !takes(cursor, "set statistics|storage|compression -? V") &&
      !takes(cursor, "set|reset|options G") &&
      !takes(cursor, "add generated always as identity G?") &&
      !takes(cursor, "add generated by default as identity G?") &&
      !takes(cursor, "set generated always") &&
      !takes(cursor, "set generated by default") &&
      !takes(cursor, "restart with? V?")
    )
      misread(cursor);
    else if (cursor.tokens.some((t) => t.key === "identity"))
      takes(cursor, "if exists");
    if (!cursor.done) misread(cursor);
  }

  private alterAction(table: SqlTable, action: SqlToken[]): string | null {
    const unknown = "cannot read this ALTER TABLE form";
    const cursor = new SqlCursor(action);
    const end = () => {
      const cascade = cursor.take("cascade");
      if (!cascade) cursor.take("restrict");
      return { cascade, done: cursor.done };
    };
    // MySQL's FIRST and AFTER move the column.
    const placed = () => {
      if (!takes(cursor, "after N")) takes(cursor, "first");
      if (!cursor.done) misread(cursor);
      return null;
    };
    if (neutralAction(action)) {
      if (action.some((token) => token.key === "engine")) {
        table.noKeys = ignoresForeignKeys(action);
        if (table.noKeys && table.foreignKeys.length > 0)
          this.ignoredKeys(table);
      }
      return null;
    }
    if (cursor.take("add")) {
      const column = cursor.take("column");
      const constraint = column ? null : tableConstraint(cursor);
      if (constraint === null) {
        const ifNotExists = cursor.take("if", "not", "exists");
        this.addColumn(table, cursor, ifNotExists);
        return placed();
      }
      if (constraint.kind === "primary")
        this.setPrimaryKey(table, constraint.columns);
      else if (constraint.kind === "foreign")
        this.addForeignKey(
          table,
          constraint.name,
          constraint.columns,
          constraint.reference,
        );
      return null;
    }
    if (cursor.take("modify")) {
      cursor.take("column");
      const ref = this.columnName(cursor);
      this.redefineColumn(table, ref, cursor, ref);
      return placed();
    }
    if (cursor.take("change")) {
      cursor.take("column");
      const from = this.columnName(cursor);
      this.redefineColumn(table, from, cursor, this.columnName(cursor));
      return placed();
    }
    if (cursor.take("drop")) {
      if (takes(cursor, "primary key cascade|restrict?")) {
        table.primaryKey = [];
        return cursor.done ? null : unknown;
      }
      const foreign = cursor.take("foreign", "key");
      if (foreign || cursor.take("constraint")) {
        const ifExists = cursor.take("if", "exists");
        const ref = cursor.name();
        const { cascade, done } = end();
        if (ref === null || !done) return unknown;
        if (foreign && !this.foreignKey(table, ref))
          return `drops foreign key ${ref.name}, which Kibi did not read`;
        return this.dropConstraint(table, ref, ifExists, cascade);
      }
      // MySQL's DROP INDEX name, against a column named index.
      if (
        takes(cursor, "index|key") &&
        !among(cursor.key, "cascade restrict") &&
        takes(cursor, "N") &&
        cursor.done
      )
        return null;
      cursor.at = 1;
      cursor.take("column");
      cursor.take("if", "exists");
      const ref = cursor.name();
      const { cascade, done } = end();
      if (ref === null || !done) return unknown;
      this.dropColumn(table, ref, cascade);
      return null;
    }
    if (cursor.take("rename")) {
      if (takes(cursor, "index|key N to N") && cursor.done) return null;
      cursor.at = 1;
      const constraint = cursor.take("constraint");
      if (!constraint) cursor.take("column");
      const from = cursor.name();
      const to = cursor.take("to") ? cursor.name() : null;
      // Without a first name no TO is read either.
      if (to === null || !cursor.done) return unknown;
      if (constraint) {
        const found = this.foreignKey(table, from as SqlName);
        if (found) found.constraint = constraintName(to);
      } else {
        const column = this.column(table, from as SqlName);
        if (column) this.renameColumn(table, column, to);
      }
      return null;
    }
    if (cursor.take("set", "schema")) {
      const schema = cursor.name();
      if (schema === null || !cursor.done) return unknown;
      table.schema = schema.identity.toLowerCase();
      return null;
    }
    if (cursor.take("alter")) {
      this.alterColumn(table, cursor);
      return null;
    }
    return unknown;
  }

  // Whether an action on a table Kibi did not read leaves what it reads
  // alone: ALTER COLUMN counts unless it sets or drops NOT NULL.
  private changesNothingRead(action: SqlToken[]): boolean {
    const cursor = new SqlCursor(action);
    if (neutralAction(action) || takes(cursor, "rename constraint"))
      return true;
    if (takes(cursor, "set schema")) return true;
    if (!takes(cursor, "alter")) return false;
    this.alterColumn(undefined, cursor);
    return !action.some((token) => token.key === "null");
  }

  private alterTable(tokens: SqlToken[], cursor: SqlCursor): void {
    const ifExists = cursor.take("if", "exists");
    cursor.take("only");
    const ref = cursor.name();
    if (ref === null) unreadable(tokens);
    cursor.take("*");
    const found = this.find(ref);
    const rename = new SqlCursor(cursor.rest());
    const to = rename.take("rename", "to") ? rename.name() : null;
    if (found === "temporary") {
      if (swallows(tokens)) unreadable(tokens);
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
      if (actions.every((action) => this.changesNothingRead(action))) {
        if (swallows(tokens)) unreadable(tokens);
        return;
      }
      // PostgreSQL skips a table that is not there.
      if (ifExists && !swallows(tokens)) return;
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
    return [...this.tables.values()].some(
      (table) =>
        table.schema.startsWith("?") ||
        namedSchema(table.schema) === namedSchema(schema),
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
      // A generated column may cast to the type, which only its text says.
      lost = columns.some(
        (column) =>
          column.generated || types.includes(column.type?.toLowerCase()),
      );
    } else if (among(kind, "function routine operator cast"))
      lost = columns.some((column) => column.generated);
    else lost = columns.length > 0;
    if (lost)
      refuse(
        `DROP ${kind.toUpperCase()} ... CASCADE may drop columns Kibi read (${sqlText(tokens).slice(0, 80)})`,
      );
  }

  // Whether the code itself holds table DDL.
  private holdsDdl(code: string): boolean {
    let tokens: SqlToken[];
    try {
      tokens = this.statements(code).flat();
    } catch {
      return TABLE_DDL_TEXT.test(code);
    }
    const dynamic = runsText(tokens);
    return tokens.some((token, at) => {
      if (token.kind === "dollar" || (dynamic && token.kind === "string"))
        return this.holdsDdl(token.value);
      if (!among(token.key, "create alter drop")) return false;
      const object = new SqlCursor(tokens.slice(at + 1, at + 8));
      object.skip("or replace global local unlogged foreign virtual");
      return among(object.key, "table schema domain");
    });
  }

  // Whether the code itself may run SQL Kibi cannot see: EXECUTE of anything
  // but one whole string literal.
  private builds(code: string): boolean {
    let statements: SqlToken[][];
    try {
      statements = this.statements(code);
    } catch {
      return /\bexecute\b/i.test(code);
    }
    return statements.some((tokens) =>
      tokens.some((token, at) => {
        if (token.kind === "dollar") return this.builds(token.value);
        // A trigger's EXECUTE FUNCTION and GRANT EXECUTE ON run no text.
        if (
          token.key !== "execute" ||
          among(tokens[at + 1]?.key, "function procedure on")
        )
          return false;
        const text = tokens[at + 1];
        const next = tokens[at + 2];
        if (
          (text?.kind === "string" || text?.kind === "dollar") &&
          (next === undefined || among(next.key, "; into using loop"))
        )
          return this.builds(text.value);
        return true;
      }),
    );
  }

  // The routines the code calls, and those a trigger in it runs.
  private collect(code: string, into: Routine): void {
    let tokens: SqlToken[];
    try {
      tokens = this.statements(code).flat();
    } catch {
      return;
    }
    const dynamic = runsText(tokens);
    for (const [at, token] of tokens.entries()) {
      if (token.kind === "dollar" || (dynamic && token.kind === "string"))
        this.collect(token.value, into);
      const call = called(tokens, at);
      if (call) (call.trigger ? into.triggers : into.calls).add(call.name);
    }
  }

  private analyse(code: readonly string[], signature: string): Routine {
    const found: Routine = {
      signature,
      ddl: code.some((body) => this.holdsDdl(body)),
      built: code.some((body) => this.builds(body)),
      calls: new Set(),
      triggers: new Set(),
    };
    for (const body of code) this.collect(body, found);
    return found;
  }

  private routine(
    tokens: SqlToken[],
    cursor: SqlCursor,
    replace: boolean,
  ): void {
    const name = cursor.name()?.name.toLowerCase();
    if (name === undefined) unreadable(tokens);
    // rationale: a routine without parentheses has one signature anyway.
    // Stryker disable next-line ArrayDeclaration: equivalent mutant.
    const parameters = cursor.group() ?? [];
    // $$ bodies and MySQL's unquoted ones are in the rest of the statement; a
    // body quoted as a string after AS is read on its own.
    const rest = cursor.rest();
    const code = [
      sqlText(rest),
      ...rest
        .filter(
          (token, at) => token.kind === "string" && rest[at - 1]?.key === "as",
        )
        .map((body) => body.value),
    ];
    this.routines.add(
      name,
      // rationale: overloads are only told apart, in either case.
      // Stryker disable next-line MethodExpression: equivalent mutant.
      this.analyse(code, sqlText(parameters).toLowerCase()),
      replace,
    );
  }

  // Whether the call at this token may change tables.
  private mayChange(tokens: readonly SqlToken[], at: number): boolean {
    const call = called(tokens, at);
    if (call === null) return false;
    return (
      this.routines.ddl.has(call.name) ||
      (!call.trigger && this.routines.built.has(call.name))
    );
  }

  private doBlock(tokens: SqlToken[]): void {
    const body = tokens.find((t) => t.kind === "dollar" || t.kind === "string");
    if (body === undefined) unreadable(tokens);
    const inner = this.statements(body.value);
    const flat = inner.flat();
    // rationale: a DO block has no overloads, so its signature is unread.
    // Stryker disable next-line StringLiteral: equivalent mutant.
    const run = this.analyse([body.value], "");
    const reaches = (changing: ReadonlySet<string>, names: Set<string>) =>
      [...names].some((name) => changing.has(name));
    if (!run.ddl && !reaches(this.routines.ddl, run.calls)) {
      // PERFORM and EXECUTE run code Kibi cannot see.
      if (
        run.built ||
        reaches(this.routines.built, run.calls) ||
        runsText(flat) ||
        flat.some((t) => t.key === "perform")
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

  // Follows SET search_path, SET SCHEMA and USE: where an unqualified name
  // is created.
  private path(tokens: SqlToken[]): void {
    const cursor = new SqlCursor(tokens);
    if (takes(cursor, "use N") && cursor.done) {
      this.current = (tokens.at(-1) as SqlToken).value.toLowerCase();
      return;
    }
    cursor.at = 0;
    if (takes(cursor, "reset search_path")) {
      this.current = "";
      return;
    }
    if (
      takes(cursor, "set session|local? search_path to|=") ||
      takes(cursor, "set session|local? schema")
    ) {
      // rationale: a dotted schema name is compared with nothing.
      // Stryker disable StringLiteral: equivalent mutant (see above).
      const parts = splitCommas(cursor.rest()).map((part) =>
        part.map((token) => token.value.toLowerCase()).join(""),
      );
      // Stryker restore StringLiteral
      const names = parts.filter((name) => name !== "$user");
      const first = names[0];
      if (first === undefined || first === "public" || first === "default")
        this.current = "";
      else this.current = names.length === 1 ? first : this.unknownSchema();
      return;
    }
    // SELECT set_config('search_path', '', false), and any other way.
    const setting = tokens.findIndex(
      (token) => token.value.toLowerCase() === "search_path",
    );
    if (setting === -1 || !among((tokens[0] as SqlToken).key, "set select"))
      return;
    const value = tokens[setting + 2];
    this.current =
      value?.kind === "string" && among(value.value, " public")
        ? ""
        : this.unknownSchema();
  }

  /** Apply one statement, or refuse. */
  apply(tokens: SqlToken[]): void {
    const cursor = new SqlCursor(tokens);
    const verb = cursor.key as string;
    cursor.at++;
    this.path(tokens);
    let kind: string | undefined;
    let temporary = false;
    let replace = false;
    if (among(verb, "create alter drop")) {
      const modifiers =
        "or replace global local temp temporary unlogged unique constraint recursive fulltext spatial clustered nonclustered";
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
      tokens.some((_, at) => this.mayChange(tokens, at))
    )
      refuse(
        `a routine that changes tables may run here (${sqlText(tokens).slice(0, 80)})`,
      );
    // A table statement is read word by word; anything else must not hide one.
    if (kind !== "table" && swallows(tokens)) unreadable(tokens);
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
      if (table === undefined || to === null || !at.done) unreadable(tokens);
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
      if (
        among(
          kind,
          "type domain extension collation function routine operator cast",
        )
      )
        this.dropDependency(kind, cursor, tokens);
      // It may take foreign keys that use a unique index.
      if (kind === "index" && lastKey(tokens) === "cascade") unreadable(tokens);
      if (among(kind, "function procedure routine")) {
        cursor.take("if", "exists");
        const name = cursor.name()?.name.toLowerCase();
        this.routines.drop(name as string);
        return;
      }
    } else if (among(kind, "function procedure") && verb === "create") {
      this.routine(tokens, cursor, replace);
      return;
    } else if (among(kind, "function procedure routine")) {
      // ALTER FUNCTION f() RENAME TO g: calls of g run what f held.
      const name = cursor.name()?.name.toLowerCase() as string;
      cursor.group();
      const to = cursor.take("rename", "to") ? cursor.name() : null;
      if (to)
        for (const one of this.routines.overloads(name)) {
          // rationale: the new name holds no routine of this signature.
          // Stryker disable next-line BooleanLiteral: equivalent mutant.
          this.routines.add(to.name.toLowerCase(), one, false);
        }
      return;
    } else if (kind === "schema") {
      // CREATE SCHEMA's inline tables are a second statement; ALTER SCHEMA
      // may move tables.
      const name = cursor.name();
      if (
        verb === "alter" &&
        (name === null || this.mayHold(name.identity.toLowerCase()))
      )
        unreadable(tokens);
      return;
    } else if (kind === "domain") {
      // NOT NULL outside every parenthesis makes columns of the domain so.
      let depth = 0;
      for (const [at, token] of tokens.entries()) {
        if (token.key === "(") depth++;
        if (token.key === ")") depth--;
        if (
          depth === 0 &&
          token.key === "not" &&
          tokens[at + 1]?.key === "null" &&
          (tokens[at - 1] as SqlToken).key !== "drop"
        )
          unreadable(tokens);
      }
      return;
    } else if (kind === "type") {
      const name = cursor.name();
      const to = cursor.take("rename", "to") ? cursor.name() : null;
      if (name && to)
        for (const column of this.columns())
          if (column.type === name.identity) column.type = to.identity;
      return;
    }
    if (kind === "foreign" ? cursor.key !== "data" : !NEUTRAL_OBJECTS.has(kind))
      unreadable(tokens);
  }

  /** The tables the replay ends with. */
  result(): SchemaTable[] {
    return [...this.tables.values()].map((table) => {
      const spelled = (of: SqlTable | undefined, name: string) =>
        of?.columns.get(name.toLowerCase())?.name ?? name;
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
  "group",
  "index",
  "language",
  "large",
  "materialized",
  "operator",
  "policy",
  "publication",
  "role",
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

// The version a migration's name starts with: Flyway's V1_2__ or a number.
function version(segment: string): number[] | null {
  const found = /^(?:[vV](\d+(?:[._]\d+)*)(?=__|\.|$)|(\d+))/.exec(segment);
  return found
    ? ((found[1] ?? found[2]) as string).split(/[._]/).map(Number)
    : null;
}

// Whether the versions of two paths, in path order, say the second runs first.
function numberedBefore(first: string, second: string): boolean {
  const other = second.split("/");
  const segments = first.split("/");
  const at = segments.findIndex((segment, index) => segment !== other[index]);
  const earlier = version(segments[at] as string);
  const later = version(other[at] as string);
  if (earlier === null || later === null) return false;
  // rationale: a part neither version has compares as equal.
  // Stryker disable next-line EqualityOperator: equivalent mutant (see above).
  for (let part = 0; part < Math.max(earlier.length, later.length); part++) {
    const difference = (earlier[part] ?? 0) - (later[part] ?? 0);
    // rationale: the difference is not zero here, so > and >= agree.
    // Stryker disable next-line EqualityOperator: equivalent mutant.
    if (difference !== 0) return difference > 0;
  }
  return false;
}

type Migration = readonly [file: string, text: string];

// Flyway's names, matched as it matches them: case counts.
const VERSIONED = /^V[^/]*__[^/]*\.sql$/;
const REPEATABLE = /^R__[^/]*\.sql$/;

function fileName(path: string): string {
  return path.slice(path.lastIndexOf("/") + 1);
}

// The order Flyway runs a directory that holds both kinds: every repeatable
// after everything else, by description. Null when it is the order given.
function flywayOrder(
  migrations: readonly Migration[],
): { order: Migration[]; files: string } | null {
  const repeatable = (migration: Migration) =>
    REPEATABLE.test(fileName(migration[0]));
  const versioned = (migration: Migration) =>
    VERSIONED.test(fileName(migration[0]));
  const first = migrations.findIndex(repeatable);
  if (!migrations.some(versioned)) return null;
  const description = ([file]: Migration) =>
    fileName(file).replaceAll("_", " ");
  const order = [
    ...migrations.filter((migration) => !repeatable(migration)),
    ...migrations
      .filter(repeatable)
      .sort((one, other) => (description(one) < description(other) ? -1 : 1)),
  ];
  // rationale: replaying an unchanged order again gives the same schema.
  // Stryker disable next-line ArrowFunction,ConditionalExpression: equivalent mutant.
  if (order.every((migration, at) => migration === migrations[at])) return null;
  // A versioned file the first repeatable ran before, if there is one.
  const later = (migrations.slice(first).find(versioned) ??
    migrations.filter(versioned).at(-1)) as Migration;
  return {
    order,
    files: `${(migrations[first] as Migration)[0]} and ${later[0]}`,
  };
}

// What MariaDB and MySQL reject, as it shows in a statement's words.
const POSTGRES_MARKS = [
  /::/,
  /\bdo \$/,
  /^create extension\b/,
  /^pragma\b/,
  /^alter .*\b(?:enable|disable|force) row level security\b/,
];

// The same in a table's definition, where a query could rename to these words.
const POSTGRES_COLUMNS = [
  // A type after a column's name; a ( would make the name before it an index's.
  /(?:create table .*[(,]|alter table .*\b(?:add|column|exists)) (?!constraint )\S+ (?:bigserial|smallserial|jsonb|timestamptz|bytea)(?=$| [,)[]| (?:not|null|default|primary|unique|references|check)\b)/,
  /create table .*\bprimary key autoincrement\b(?! \()/,
  /create table .*\) without rowid\b/,
];

/**
 * A statement's words in one line, with what strings, bodies and quoted names
 * hold left out, and the two colons of a cast kept together.
 */
function words(tokens: readonly SqlToken[]): string {
  return tokens
    .map((token, at) => {
      if (token.kind === "string" || token.kind === "quoted") return ' "';
      if (token.kind === "dollar") return " $";
      const before = tokens[at - 1];
      // Whatever touches a colon stays with it, so :: reads as written.
      const touching = before?.key === ":" && before.end === token.start;
      return `${touching ? "" : " "}${token.key}`;
    })
    .join("")
    .trim();
}

/** Whether a statement holds something only PostgreSQL or SQLite accept. */
function postgresStatement(tokens: readonly SqlToken[]): boolean {
  const line = words(tokens);
  if (POSTGRES_MARKS.some((mark) => mark.test(line))) return true;
  // A function's body, before or after it names its language.
  if (
    /\blanguage plpgsql\b/.test(line) &&
    tokens.some((token) => token.kind === "dollar")
  )
    return true;
  return (
    !/\bselect\b/.test(line) && POSTGRES_COLUMNS.some((mark) => mark.test(line))
  );
}

/**
 * Whether a file holds, outside strings and comments, something only
 * PostgreSQL or SQLite accept. Both ways of finding comments must see it.
 */
function postgresFile(text: string): boolean {
  return [false, true].every((mysql) => {
    try {
      return sqlStatements(text, { escapes: mysql, mysql }).some(
        postgresStatement,
      );
      // rationale: every() takes the undefined of an empty block as false.
      // Stryker disable next-line BlockStatement: equivalent mutant (see above).
    } catch {
      return false;
    }
  });
}

// One replay under one way of reading the text.
function replay(
  migrations: readonly Migration[],
  reading: Reading,
  mysql: ReadonlySet<string>,
  postgres: () => boolean,
): SchemaTable[] | string | null {
  const state = new SqlReplay(reading, postgres);
  for (const [file, text] of migrations) {
    try {
      state.startFile();
      const as = { ...reading, mysql: reading.mysql || mysql.has(file) };
      for (const statement of sqlStatements(text, as, true))
        try {
          state.apply(statement);
        } catch (error) {
          const { message } = error as Error;
          // A word the grammar does not name says which statement holds it.
          if (!/Kibi cannot read (?:"|the end)/.test(message)) throw error;
          refuse(`${message} of ${sqlText(statement).slice(0, 80)}`);
        }
    } catch (error) {
      // A refusal, or a statement the replay could not finish reading.
      return `${file}: ${(error as Error).message}`;
    }
  }
  return state.created ? state.result() : null;
}

// What a replay says, to compare two readings. Refusals are alike.
function shape(read: SchemaTable[] | string | null): string {
  // rationale: any text that no table list prints as would do.
  // Stryker disable next-line StringLiteral: equivalent mutant (see above).
  if (typeof read === "string") return "refused";
  return JSON.stringify(
    read?.map((table) => [
      table.name,
      [...table.columns.values()],
      table.foreignKeys,
    ]) ?? null,
  );
}

/**
 * The tables migration files leave behind, replayed in the order given, which
 * the caller sorts by path. A string says why they cannot be read; null, that
 * no table was created.
 */
export function replayMigrations(
  migrations: readonly Migration[],
): SchemaTable[] | string | null {
  for (let at = 1; at < migrations.length; at++) {
    const [first] = migrations[at - 1] as Migration;
    const [second] = migrations[at] as Migration;
    if (numberedBefore(first, second))
      return `${first} and ${second}: Kibi replays files in path order, which runs ${first} first, but their version numbers put ${second} first`;
  }
  // A backslash before a quote, a # and a /*! comment mean one thing to
  // MySQL and another elsewhere. Unless a file is clearly MySQL's, both
  // readings must give one schema.
  const mysql = migrations.map(([, text]) => clearlyMysql(text));
  const unsettled = migrations.some(
    // rationale: reading more ways than needed gives the same schema.
    // Stryker disable next-line ConditionalExpression,LogicalOperator: equivalent mutant.
    ([, text], index) => !mysql[index] && /#|\/\*M?!/.test(text),
  );
  // rationale: a reading that changes no byte gives the same schema.
  // Stryker disable next-line ArrayDeclaration,BooleanLiteral: equivalent mutant.
  const marked = unsettled ? [false, true] : [false];
  const backslashed = migrations.some(
    // rationale: a backslash reading of text without one changes nothing.
    // Stryker disable next-line StringLiteral: equivalent mutant.
    ([, text]) => text.includes("\\"),
  );
  // rationale: a reading that changes no byte gives the same schema.
  // Stryker disable next-line ArrayDeclaration,BooleanLiteral: equivalent mutant (see above).
  const escapes = backslashed ? [false, true] : [false];
  const theirs = new Set(
    migrations.filter((_, index) => mysql[index]).map(([file]) => file),
  );
  // Asked only where MariaDB would read a REFERENCES another way.
  let onlyPostgres: boolean | undefined;
  const postgres = () => {
    onlyPostgres ??=
      !mysql.includes(true) &&
      migrations.some(([, text]) => postgresFile(text));
    return onlyPostgres;
  };
  const under = (order: readonly Migration[]) =>
    escapes.flatMap((escaping) =>
      marked.map((asMysql) =>
        replay(order, { escapes: escaping, mysql: asMysql }, theirs, postgres),
      ),
    );
  const reads = under(migrations);
  const flyway = flywayOrder(migrations);
  if (flyway) {
    const after = under(flyway.order);
    const differs = reads.findIndex(
      (read, at) => shape(read) !== shape(after[at] as SchemaTable[]),
    );
    if (differs !== -1) {
      const failed = [reads[differs], after[differs]].find(
        (read) => typeof read === "string",
      );
      return `${flyway.files}: Flyway runs repeatable migrations after every versioned one, while Kibi replays files in path order, and the two orders give different schemas${failed ? ` (${failed})` : ""}`;
    }
  }
  const [first] = reads;
  if (reads.every((read) => shape(read) === shape(first as SchemaTable[])))
    return first as SchemaTable[] | string | null;
  const failed = reads.find((read) => typeof read === "string");
  const marking = migrations
    .filter(([, text]) => /\\|#|\/\*M?!/.test(text))
    .map(([file]) => file);
  return `${marking.slice(0, 3).join(", ")}: Kibi cannot tell what a backslash in a string, a # or a /*! comment means here, and the readings give different schemas${failed ? ` (${failed})` : ""}`;
}
