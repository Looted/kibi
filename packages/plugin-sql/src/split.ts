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

export type SqlStatement = Readonly<{
  /** The statement as written, without its closing semicolon. */
  text: string;
  /**
   * Its first words in lower case, comments skipped. A COPY statement keeps
   * every word outside parentheses, so where it reads from is among them.
   */
  words: readonly string[];
}>;

const WORD_START = /[A-Za-z_\u0080-\uffff]/;
const WORD_PART = /[A-Za-z0-9_$\u0080-\uffff]/;
const DOLLAR_QUOTE =
  /^\$(?:[A-Za-z_\u0080-\uffff][A-Za-z0-9_\u0080-\uffff]*)?\$/;
const KEPT_WORDS = 4;

/** The end (exclusive) of the quoted span that opens at `start`. */
function quotedEnd(
  sql: string,
  start: number,
  quote: string,
  backslash: boolean,
): number {
  let at = start + 1;
  // rationale: equivalent, one step past the end matches no quote and the same length is returned.
  // Stryker disable next-line EqualityOperator
  while (at < sql.length) {
    if (backslash && sql[at] === "\\") at += 2;
    else if (sql[at] !== quote) at += 1;
    // A doubled quote stays inside the span.
    else if (sql[at + 1] === quote) at += 2;
    else return at + 1;
  }
  return sql.length;
}

function blockCommentEnd(sql: string, start: number): number {
  let depth = 0;
  let at = start;
  // rationale: equivalent, one step past the end opens or closes nothing.
  // Stryker disable next-line EqualityOperator
  while (at < sql.length) {
    if (sql.startsWith("/*", at)) {
      depth += 1;
      at += 2;
    } else if (sql.startsWith("*/", at)) {
      depth -= 1;
      at += 2;
      if (depth === 0) return at;
    } else at += 1;
  }
  return sql.length;
}

const LINE_COMMENT = /--[^\r\n]*/y;

/** The end (exclusive) of the `--` comment at `start`, before its line break. */
function lineCommentEnd(sql: string, start: number): number {
  LINE_COMMENT.lastIndex = start;
  LINE_COMMENT.exec(sql);
  return LINE_COMMENT.lastIndex;
}

/** `CREATE [OR REPLACE] FUNCTION|PROCEDURE`, whose body may hold `;`. */
function definesRoutine(words: readonly string[]): boolean {
  if (words[0] !== "create") return false;
  const kind = words[1] === "or" ? words[3] : words[1];
  return kind === "function" || kind === "procedure";
}

/**
 * Split SQL into statements the way psql does: a `;` ends a statement only
 * outside strings, quoted names, dollar quotes, comments, parentheses and the
 * `BEGIN ATOMIC ... END` body of a routine. `spans` collects where the block
 * comments, strings, quoted names and dollar quoted bodies are, and `comments`
 * where the line and block comments are.
 */
export function splitStatements(
  sql: string,
  // rationale: equivalent, the default is only written to, never read.
  // Stryker disable next-line ArrayDeclaration
  spans: Array<readonly [number, number]> = [],
  // rationale: equivalent, the default is only written to, never read.
  // Stryker disable next-line ArrayDeclaration
  comments: Array<readonly [number, number]> = [],
): SqlStatement[] {
  const statements: SqlStatement[] = [];
  let start = 0;
  let parens = 0;
  let blocks = 0;
  let words: string[] = [];
  let code = false;
  const finish = (end: number) => {
    if (code) statements.push({ text: sql.slice(start, end).trim(), words });
    start = end + 1;
    parens = 0;
    blocks = 0;
    words = [];
    code = false;
  };
  let at = 0;
  while (at < sql.length) {
    const char = sql[at] as string;
    if (sql.startsWith("--", at)) {
      const end = lineCommentEnd(sql, at);
      comments.push([at, end]);
      at = end;
      continue;
    }
    if (sql.startsWith("/*", at)) {
      const end = blockCommentEnd(sql, at);
      spans.push([at, end]);
      comments.push([at, end]);
      at = end;
      continue;
    }
    if (char === ";" && parens === 0 && blocks === 0) {
      finish(at);
      at += 1;
      continue;
    }
    if (/\s/.test(char)) {
      at += 1;
      continue;
    }
    code = true;
    if (char === "'" || char === '"') {
      const end = quotedEnd(sql, at, char, false);
      spans.push([at, end]);
      at = end;
      continue;
    }
    const tag =
      // rationale: equivalent, only a `$` can start a match of the anchored pattern.
      // Stryker disable next-line ConditionalExpression
      char === "$" ? DOLLAR_QUOTE.exec(sql.slice(at))?.[0] : undefined;
    if (tag !== undefined) {
      const close = sql.indexOf(tag, at + tag.length);
      const from = at;
      // rationale: equivalent, a closing tag is never at index 0.
      // Stryker disable next-line EqualityOperator
      at = close < 0 ? sql.length : close + tag.length;
      spans.push([from, at]);
      continue;
    }
    if (WORD_START.test(char)) {
      let end = at + 1;
      // rationale: equivalent, one step past the end slices the same word.
      // Stryker disable next-line EqualityOperator
      while (end < sql.length && WORD_PART.test(sql[end] as string)) end += 1;
      const word = sql.slice(at, end).toLowerCase();
      // E'...' is the one string that reads backslash escapes.
      if (word === "e" && sql[end] === "'") {
        at = quotedEnd(sql, end, "'", true);
        spans.push([end, at]);
        continue;
      }
      if (words.length < KEPT_WORDS || (words[0] === "copy" && parens === 0))
        words.push(word);
      if (definesRoutine(words)) {
        if (word === "begin" || word === "case") blocks += 1;
        else if (word === "end" && blocks > 0) blocks -= 1;
      }
      at = end;
      continue;
    }
    if (char === "(") parens += 1;
    else if (char === ")" && parens > 0) parens -= 1;
    at += 1;
  }
  finish(sql.length);
  return statements;
}

const TRANSACTION_WORDS = new Set([
  "abort",
  "begin",
  "commit",
  "end",
  "rollback",
  "savepoint",
  "start",
]);

export function controlsTransactions(
  statements: readonly SqlStatement[],
): boolean {
  return statements.some((statement) =>
    TRANSACTION_WORDS.has(statement.words[0] as string),
  );
}
