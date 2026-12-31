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

import type { Split } from "./prepare.js";
import type { SqlStatement } from "./split.js";

/** The words kept of each statement, enough to tell one kind from another. */
const KEPT_WORDS = 4;

/**
 * What SQLite's tokenizer reads as one piece: a line comment, a block comment,
 * which does not nest, a string or quoted name, a word, a `;`, a space or any
 * other character. An unclosed quote or comment runs to the end.
 */
const PIECE =
  // rationale: equivalent for "(\s)" and "[\S\S]", spaces are skipped one by one or
  // together and are taken before the last group.
  // Stryker disable next-line Regex
  /(--[^\n]*)|(\/\*[\s\S]*?(?:\*\/|$))|('(?:[^']|'')*'?|"(?:[^"]|"")*"?|`(?:[^`]|``)*`?|\[[^\]]*\]?)|([A-Za-z_\u0080-\uffff][A-Za-z0-9_$\u0080-\uffff]*)|(;)|(\s+)|([\s\S])/g;

/** Splits SQLite SQL, saying where in the text each statement stands. */
export type SqliteSplit = (
  ...args: Parameters<Split>
) => (SqlStatement & Readonly<{ from: number; to: number }>)[];

/**
 * Split SQLite SQL into statements. A `;` outside strings, names and comments
 * ends one where `complete`, SQLite's own `sqlite3_complete`, says it does,
 * which keeps the body of a trigger together.
 */
export function splitSqlite(
  complete: (sql: string) => boolean,
): SqliteSplit {
  // rationale: equivalent, what a default array holds is never read.
  // Stryker disable next-line ArrayDeclaration
  return (sql, spans = [], comments = []) => {
    const statements: ReturnType<SqliteSplit> = [];
    let start = 0;
    let words: string[] = [];
    let code = false;
    const finish = (end: number) => {
      if (code) {
        const text = sql.slice(start, end).trim();
        statements.push({ text, words, from: start, to: end });
      }
      start = end + 1;
      words = [];
      code = false;
    };
    for (const piece of sql.matchAll(PIECE)) {
      const [text, line, block, quoted, word, semicolon, space] = piece;
      const at = piece.index;
      const span = [at, at + text.length] as const;
      if (line !== undefined) comments.push(span);
      else if (block !== undefined) {
        comments.push(span);
        spans.push(span);
      } else if (semicolon !== undefined) {
        if (complete(sql.slice(start, at + 1))) finish(at);
      } else if (space === undefined) {
        code = true;
        if (quoted !== undefined) spans.push(span);
        if (word !== undefined && words.length < KEPT_WORDS)
          words.push(word.toLowerCase());
      }
    }
    finish(sql.length);
    return statements;
  };
}
