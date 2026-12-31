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
import { splitStatements } from "./split.js";

/**
 * The section markers of goose, dbmate and sql-migrate, each read by that
 * tool's own rules: github.com/pressly/goose v3 internal/sqlparser,
 * github.com/amacneil/dbmate v2 pkg/dbmate/migration.go and
 * github.com/rubenv/sql-migrate sqlparse. All three read line by line.
 */
type Tool = "goose" | "dbmate" | "sql-migrate";

type Marker = Readonly<{ line: number; tool: Tool; up: boolean }>;

const DBMATE = /^--[\t\f\r ]*migrate:(up|down)(?!\S)/;
const SQL_MIGRATE = /^-- \+migrate \s*(Up|Down)(?!\S)/;
const SQL_MIGRATE_BLOCK =
  /^-- \+migrate \s*(StatementBegin|StatementEnd)(?!\S)/;

/**
 * A comment that is a migration tool's section marker, or reads like one: what
 * follows it may undo what precedes it.
 */
// The first part is a line holding up, down or undo after at most one tool word.
// Play reads its "!Ups" and "!Downs" anywhere on a line that starts with # or --.
const MARKER_LINE =
  /^\s*(?:--(?:[-\s/@]*(?:\+?[a-z][\w-]*[\s:]+|\+)?(?:up|down|undo)(?:[\s_-]*(?:migrations?|script|section|sql))?[\s:.\-=*]*$|.*(?:\+goose|\+migrate|\bmigrate:(?:up|down))|[-\s]*create above\s*\/\s*drop below)|(?:#|--).*!(?:ups|downs)\b)/i;

/** A comment that names a tool, or the word its markers hold. */
const NAMES_TOOL = /goose|\bmigrate\b/i;
/** How a comment that names each tool's own markers reads. */
const OWN_PREFIX: Readonly<Record<Tool, RegExp>> = {
  goose: /goose/i,
  dbmate: /\bmigrate\b/i,
  "sql-migrate": /\bmigrate\b/i,
};
/** A comment that says what follows goes down. */
const DOWNWARD = /down|undo|drop below/i;

/** What goose reads after `+goose` on a comment line, in lower case. */
function gooseCommand(line: string): string | undefined {
  if (!line.trim().startsWith("--") || !line.includes("+goose"))
    return undefined;
  return line.replaceAll("--", "").replace("+goose", "").trim().toLowerCase();
}

const GOOSE_COMMANDS = new Set([
  "up",
  "down",
  "statementbegin",
  "statementend",
  "no transaction",
  "envsub on",
  "envsub off",
]);

function markerAt(text: string, line: number): Marker | undefined {
  const goose = gooseCommand(text);
  if (goose === "up" || goose === "down")
    return { line, tool: "goose", up: goose === "up" };
  const dbmate = DBMATE.exec(text);
  if (dbmate) return { line, tool: "dbmate", up: dbmate[1] === "up" };
  const sqlMigrate = SQL_MIGRATE.exec(text);
  if (sqlMigrate)
    return { line, tool: "sql-migrate", up: sqlMigrate[1] === "Up" };
  return undefined;
}

/** Whether `line` is a marker or annotation one of the tools knows. */
function isExact(line: string): boolean {
  return (
    GOOSE_COMMANDS.has(gooseCommand(line) as string) ||
    markerAt(line, 0) !== undefined ||
    SQL_MIGRATE_BLOCK.test(line)
  );
}

/** Where a tool reads a `StatementBegin` or `StatementEnd`. */
function blockEdge(tool: Tool, line: string): string | undefined {
  if (tool === "goose") return gooseCommand(line);
  // rationale: equivalent without the second `?.`, the first ends the chain when nothing matches.
  // Stryker disable next-line OptionalChaining
  return SQL_MIGRATE_BLOCK.exec(line)?.[1]?.toLowerCase();
}

/** goose and sql-migrate end a statement at a line whose code ends in `;`. */
function endsStatement(line: string): boolean {
  // A word that starts with "--" comments out the rest of the line.
  return /;\s*$/.test(line.replace(/(?:^|\s)--.*/, ""));
}

/** Whether no string, body, comment or bracket is still open after `sql`. */
function closed(sql: string, split: Split): boolean {
  return split(`${sql}\n;kibi`).at(-1)?.text === "kibi";
}

/**
 * Cut the Up lines as goose and sql-migrate do, and refuse what they would
 * reject or cut inside a body.
 */
function checkStatements(
  tool: Tool,
  lines: readonly string[],
  markers: readonly Marker[],
  split: Split,
): void {
  // rationale: equivalent, nothing is collected to cut before the first marker.
  // Stryker disable next-line BooleanLiteral
  let up = false;
  let block = false;
  let chunk: string[] = [];
  // sql-migrate parses what goes down as well, and goose does not on the way up.
  let parsed = false;
  const unmatched = () => {
    throw new Error(
      `${tool} needs every StatementBegin closed by a StatementEnd in its section`,
    );
  };
  const sectionEnds = () => {
    if (block) unmatched();
    if (split(chunk.join("\n")).length > 0)
      throw new Error(
        `${tool} rejects a statement that no line ends with a semicolon`,
      );
    chunk = [];
  };
  const cut = () => {
    if (up && !closed(chunk.join("\n"), split))
      throw new Error(
        `a line inside a body ends with a semicolon, where ${tool} cuts the statement; wrap it in StatementBegin and StatementEnd`,
      );
    chunk = [];
  };
  for (const [index, line] of lines.entries()) {
    const marker = markers.find((entry) => entry.line === index);
    if (marker) {
      sectionEnds();
      up = marker.up;
      parsed = up || tool === "sql-migrate";
      continue;
    }
    const edge = blockEdge(tool, line);
    if (edge === "statementbegin") {
      if (block) unmatched();
      block = true;
    } else if (edge === "statementend") {
      if (!block) unmatched();
      block = false;
      cut();
    } else if (parsed) {
      chunk.push(line);
      if (!block && endsStatement(line)) cut();
    }
  }
  sectionEnds();
}

/** How the tool runs what it reads. */
export type Migration = Readonly<{
  /** The statements run on the way up, on the lines they are written on. */
  sql: string;
  tool?: Tool;
  /**
   * "transaction": in one transaction. "query": as one query of its own.
   * "each": statement by statement. "any": the tool is not known.
   */
  runs: "transaction" | "query" | "each" | "any";
}>;

function howItRuns(tool: Tool, lines: readonly string[]): Migration["runs"] {
  if (tool === "goose")
    return lines.some((line) => gooseCommand(line) === "no transaction")
      ? "each"
      : "transaction";
  if (tool === "dbmate")
    return lines.some((line) => /migrate:up.*transaction:false/.test(line))
      ? "query"
      : "transaction";
  return lines.some((line) => /\+migrate\s+Up\s.*notransaction/.test(line))
    ? "each"
    : "transaction";
}

/** Refuse what goose itself would reject or change, line by line. */
function checkGoose(lines: readonly string[]): void {
  for (const line of lines) {
    const command = gooseCommand(line);
    if (command === undefined) continue;
    if (/^\s/.test(line))
      throw new Error(`goose rejects "${line.trim()}" because it is indented`);
    if (!GOOSE_COMMANDS.has(command))
      throw new Error(`goose does not know the annotation "${line.trim()}"`);
    if (command === "envsub on")
      throw new Error(
        "goose fills environment variables into this file, so what it runs is not what is written",
      );
  }
}

/** Refuse an order of markers the tool would not run. */
function checkOrder(tool: Tool, markers: readonly Marker[]): void {
  const order = markers.map((marker) => (marker.up ? "u" : "d")).join("");
  if (tool === "goose" && !/^ud?$/.test(order))
    throw new Error(
      'goose takes one "+goose Up" and after it at most one "+goose Down"',
    );
  if (tool === "dbmate" && !/^(?:ud)+$/.test(order))
    throw new Error(
      'dbmate takes a "migrate:up" followed by its "migrate:down", each time',
    );
}

/**
 * The statements a migration runs on the way up. A file of goose, sql-migrate
 * or dbmate keeps its Up sections only; any other file is all Up. A file whose
 * tool would reject it, or whose tool cannot be told, is refused.
 */
export function upSection(
  sql: string,
  split: Split = splitStatements,
): Migration {
  const marked = sql.startsWith("\uFEFF");
  const text = marked ? sql.slice(1) : sql;
  const lines: string[] = [];
  const starts: number[] = [];
  const breaks: string[] = [];
  let offset = 0;
  for (const match of text.matchAll(/\r\n|\r|\n/g)) {
    lines.push(text.slice(offset, match.index));
    starts.push(offset);
    breaks.push(match[0]);
    offset = match.index + match[0].length;
  }
  lines.push(text.slice(offset));
  starts.push(offset);
  breaks.push("");
  // rationale: equivalent, an entry that is no span holds no line.
  // Stryker disable next-line ArrayDeclaration
  const spans: Array<readonly [number, number]> = [];
  split(text, spans);
  const quoted = (line: number) =>
    spans.some(([from, to]) => {
      const at = starts[line] as number;
      // rationale: equivalent, a marker line starts with "-", where no span starts, and no span ends at a line's start.
      // Stryker disable next-line EqualityOperator
      return from < at && at < to;
    });
  const lookalikes = () =>
    lines
      .map((line, index) => ({ line, index }))
      .filter(
        ({ line, index }) =>
          MARKER_LINE.test(line) && !isExact(line) && !quoted(index),
      );
  /** Whether no statement is open where the line `index` stands. */
  const betweenStatements = (index: number) =>
    (
      split(`${text.slice(0, starts[index])}\nkibi`).pop() as {
        words: readonly string[];
      }
    ).words.length === 1;
  // A file cut or ordered by a marker this reader does not know would run too much.
  const refuse = (line: string | undefined) => {
    if (line !== undefined)
      throw new Error(
        `"${line.trim()}" reads like a section marker, but goose, dbmate and sql-migrate do not read it as one`,
      );
  };
  const found = lines
    .map((line, index) => markerAt(line, index))
    .filter((marker) => marker !== undefined);
  const markers = found.filter((marker) => !quoted(marker.line));
  const [first] = markers;
  // Without a marker of its own, such a line is only the text it is part of.
  if (first === undefined) {
    const found = lookalikes();
    // A comment such as "-- up" matters only where something goes down again.
    const bare = found.filter(
      ({ line, index }) => !NAMES_TOOL.test(line) && betweenStatements(index),
    );
    const down = bare.find(({ line }) => DOWNWARD.test(line));
    refuse((found.find(({ line }) => NAMES_TOOL.test(line)) ?? down)?.line);
    return { sql: text, runs: "any" };
  }
  const { tool } = first;
  const other = markers.find((marker) => marker.tool !== tool);
  if (other)
    throw new Error(
      `the file holds section markers of ${tool} and of ${other.tool}, so which tool runs it is unknown`,
    );
  if (found.length > markers.length)
    throw new Error(
      `a section marker stands inside a string or comment, where ${tool} still takes it as a marker`,
    );
  if (marked && first.line === 0 && tool !== "dbmate")
    throw new Error(
      `a byte order mark hides the first marker from ${tool}; remove it`,
    );
  if (tool === "goose") checkGoose(lines);
  checkOrder(tool, markers);
  const before = text.slice(0, starts[first.line]);
  // sql-migrate runs nothing above its first marker; the others reject it.
  if (tool !== "sql-migrate" && split(before).length > 0)
    throw new Error(
      `${tool} rejects statements above the first section marker`,
    );
  refuse(lookalikes().find(({ line }) => OWN_PREFIX[tool].test(line))?.line);
  if (tool !== "dbmate") checkStatements(tool, lines, markers, split);
  let up = false;
  const kept = lines.map((line, index) => {
    const marker = markers.find((entry) => entry.line === index);
    if (marker) up = marker.up;
    const end =
      breaks[index] === "\r" ? "\r" : breaks[index] === "" ? "" : "\n";
    // Blank lines keep the line numbers of database messages.
    return `${up ? line : ""}${end}`;
  });
  return { sql: kept.join(""), tool, runs: howItRuns(tool, lines) };
}
