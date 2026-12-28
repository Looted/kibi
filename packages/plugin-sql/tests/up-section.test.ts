import { describe, expect, test } from "bun:test";
import { upSection } from "../src/up-section.js";

/** The lines that are left, so a case reads as what would run. */
const runs = (sql: string) =>
  upSection(sql)
    .sql.split("\n")
    .filter((line) => line.trim() !== "" && !/^--/.test(line.trim()))
    .join(" | ");

describe("a file of one tool", () => {
  test.each([
    ["goose", "-- +goose Up\na;\n-- +goose Down\nb;", "a;"],
    ["goose in any case", "-- +goose up\na;\n-- +goose DOWN\nb;", "a;"],
    [
      "goose with wide spaces",
      "--  +goose  Up\na;\n--  +goose  Down\nb;",
      "a;",
    ],
    ["goose without a space", "--+goose Up\na;\n--+goose Down\nb;", "a;"],
    [
      "goose with a doubled --",
      "-- -- +goose Up\na;\n-- -- +goose Down\nb;",
      "a;",
    ],
    [
      "goose annotations",
      "-- +goose NO TRANSACTION\n-- +goose Up\n-- +goose StatementBegin\na;\n-- +goose StatementEnd\n-- +goose ENVSUB OFF\n-- +goose Down\n-- +goose StatementBegin\nb;\n-- +goose StatementEnd",
      "a;",
    ],
    ["goose with CRLF", "-- +goose Up\r\na;\r\n-- +goose Down\r\nb;", "a;"],
    ["goose with only Up", "-- +goose Up\na;", "a;"],
    ["dbmate", "-- migrate:up\na;\n-- migrate:down\nb;", "a;"],
    [
      "dbmate with options",
      "--migrate:up transaction:false\na;\n--    migrate:down\nb;",
      "a;",
    ],
    [
      "dbmate again",
      "-- migrate:up\na;\n-- migrate:down\nb;\n-- migrate:up\nc;\n-- migrate:down\nd;",
      "a; | c;",
    ],
    [
      "dbmate after a byte order mark",
      "\uFEFF-- migrate:up\na;\n-- migrate:down\nb;",
      "a;",
    ],
    ["sql-migrate", "-- +migrate Up\na;\n-- +migrate Down\nb;", "a;"],
    [
      "sql-migrate with more spaces and options",
      "-- +migrate   Up notransaction\na;\n-- +migrate   Down\nb;",
      "a;",
    ],
    [
      "sql-migrate Up after Down",
      "-- +migrate Up\na;\n-- +migrate Down\nb;\n-- +migrate Up\nc;",
      "a; | c;",
    ],
    [
      "sql-migrate, which skips what is above its first marker",
      "z;\n-- +migrate Up\na;",
      "a;",
    ],
    ["sql-migrate with only Down", "z;\n-- +migrate Down\nb;", ""],
    [
      "comments above the first marker",
      "-- note\n/* about */\n\n-- +goose Up\na;",
      "a;",
    ],
    [
      "quotes and comments that are closed before a marker",
      "-- migrate:up\nselect 'x', \"y\", $$z$$, E'\\'' /* c */; -- don't\n-- migrate:down\nb;",
      "select 'x', \"y\", $$z$$, E'\\'' /* c */; -- don't",
    ],
  ])("%s keeps its Up part", (_name, sql, left) => {
    expect(runs(sql)).toBe(left);
  });

  test("goose's word in code is no annotation", () => {
    expect(runs("-- +goose Up\nselect '+goose';")).toBe("select '+goose';");
  });

  test("another tool's file may mention goose", () => {
    expect(runs("-- migrate:up\n-- see goose docs\na;\n-- migrate:down")).toBe(
      "a;",
    );
  });

  test("keeps a carriage return inside a line", () => {
    expect(upSection("-- +goose Up\r\nselect 'a\rb';\r\n").sql).toBe(
      "-- +goose Up\nselect 'a\rb';\n",
    );
  });

  test("keeps the line numbers", () => {
    expect(upSection("-- +goose Up\na;\n-- +goose Down\nb;").sql).toBe(
      "-- +goose Up\na;\n\n",
    );
  });
});

describe("a file without a marker is all Up", () => {
  test.each([
    [
      "a plain file",
      "a;\n-- down the road\n-- clean up old rows\n-- we migrate: later\nb;",
    ],
    ["a marker after code", "a; -- +goose Down\nb;"],
    ["goose's word outside a comment", "a;\n+goose Down\nb;"],
    ["a marker in a string", "select '\n-- migrate:down\n';\nb;"],
    ["a marker in an E string", "select E'\\'\n-- migrate:down\n';\nb;"],
    ["a marker in a quoted name", 'select "\n-- +goose Down\n";\nb;'],
    ["a marker in a body", "do $x$\n-- +goose Down\n$x$;\nb;"],
    ["a marker in a block comment", "a;\n/*\n-- +goose Down\n*/\nb;"],
  ])("%s", (_name, sql) => {
    expect(upSection(sql)).toEqual({ sql, runs: "any" });
  });

  test("and loses its byte order mark", () => {
    expect(upSection("\uFEFFa;").sql).toBe("a;");
  });
});

describe("a file its tool would reject or read another way is refused", () => {
  test.each([
    [
      "an indented goose marker",
      "a;\r\n  -- +goose Down\r\n",
      'goose rejects "-- +goose Down" because it is indented',
    ],
    [
      "an indented goose annotation",
      "-- +goose Up\n\t-- +goose StatementBegin\na;",
      'goose rejects "-- +goose StatementBegin" because it is indented',
    ],
    [
      "an unknown goose annotation",
      "-- +goose Up\n-- +goose Downgrade notes   \na;",
      'goose does not know the annotation "-- +goose Downgrade notes"',
    ],
    [
      "environment substitution",
      "-- +goose Up\n-- +goose ENVSUB ON\na;",
      "goose fills environment variables into this file, so what it runs is not what is written",
    ],
    [
      "goose Down first",
      "-- +goose Down\nb;\n-- +goose Up\na;",
      'goose takes one "+goose Up" and after it at most one "+goose Down"',
    ],
    [
      "goose without Up",
      "a;\n-- +goose Down\nb;",
      'goose takes one "+goose Up" and after it at most one "+goose Down"',
    ],
    [
      "goose Up twice",
      "-- +goose Up\na;\n-- +goose Down\nb;\n-- +goose Up\nc;",
      'goose takes one "+goose Up" and after it at most one "+goose Down"',
    ],
    [
      "dbmate that starts downward",
      "-- migrate:down\n-- migrate:up\n-- migrate:down",
      'dbmate takes a "migrate:up"',
    ],
    [
      "dbmate that ends upward",
      "-- migrate:up\n-- migrate:down\n-- migrate:up",
      'dbmate takes a "migrate:up"',
    ],
    [
      "dbmate without Down",
      "-- migrate:up\na;",
      'dbmate takes a "migrate:up" followed by its "migrate:down", each time',
    ],
    [
      "dbmate without Up",
      "a;\n-- migrate:down\nb;",
      'dbmate takes a "migrate:up" followed by its "migrate:down", each time',
    ],
    [
      "code above goose Up",
      "a;\n-- +goose Up\nb;",
      "goose rejects statements above the first section marker",
    ],
    [
      "code above dbmate up",
      "a;\n-- migrate:up\nb;\n-- migrate:down",
      "dbmate rejects statements above the first section marker",
    ],
    [
      "a marker in a string of a marked file",
      "-- +goose Up\nselect '\n-- +goose Down\n';",
      "a section marker stands inside a string or comment, where goose still takes it as a marker",
    ],
    [
      "a marker in a comment of a marked file",
      "-- migrate:up\n/*\n-- migrate:down\n*/\n-- migrate:down",
      "a section marker stands inside a string or comment, where dbmate still takes it as a marker",
    ],
    [
      "a marker in a body of a marked file",
      "-- +migrate Up\ndo $$\n-- +migrate Down\n$$;",
      "a section marker stands inside a string or comment, where sql-migrate still takes it as a marker",
    ],
    [
      "markers of two tools",
      "-- +goose Up\na;\n-- migrate:down\nb;",
      "the file holds section markers of goose and of dbmate, so which tool runs it is unknown",
    ],
    [
      "a byte order mark before goose",
      "\uFEFF-- +goose Up\na;",
      "a byte order mark hides the first marker from goose; remove it",
    ],
    [
      "a byte order mark before sql-migrate",
      "\uFEFF-- +migrate Up\na;",
      "a byte order mark hides the first marker from sql-migrate; remove it",
    ],
  ])("%s", (_name, sql, message) => {
    expect(() => upSection(sql)).toThrow(message);
  });

  test("a byte order mark above an earlier line hides nothing", () => {
    expect(runs("\uFEFF\n-- +goose Up\na;")).toBe("a;");
  });
});

describe("a comment that only reads like a section marker", () => {
  const REFUSED =
    /reads like a section marker|goose rejects|goose does not know/;
  const marked = (line: string) => `-- +goose Up\na;\n${line}\nb;`;

  test.each([
    "  -- migrate:down",
    "-- see -- migrate:down",
    "-- goose up",
    "-- migrate down",
    "-- migrate :  down",
    "-- +migrate up",
    "--  +migrate Down",
    "-- see -- +migrate Down",
    "-- +GOOSE Down",
    "-- Down Migration",
    "---- create above / drop below ----",
    "-- //@UNDO",
    "-- down",
    "\t--- UNDO:",
    "-- down  migration :  ",
    "-- create above  /  drop below",
    "-- create above/drop below",
    "-- !Downs",
    "-- --- !Downs",
    "# --- !Downs",
    "-- rambler down",
    "-- +micrate Down",
    "-- sql-migrate down",
    "-- scale down",
  ])("%j is refused in a plain file", (line) => {
    expect(() => upSection(`a;\n${line}\nb;`)).toThrow(REFUSED);
  });

  test.each([
    "-- +goose Up migration",
    "-- +goose Up: add",
    "-- +GOOSE Down",
    "-- goose up",
    "-- goose down",
  ])("%j is refused in a goose file", (line) => {
    expect(() => upSection(marked(line))).toThrow(REFUSED);
  });

  test.each([
    ["+migrate", "-- migrate down"],
    ["+migrate", "-- +migrate up"],
    ["migrate:", "-- migrate :  down"],
  ])("a %s file refuses %j", (word, line) => {
    const file =
      word === "+migrate"
        ? `-- +migrate Up\na;\n${line}\nb;`
        : `-- migrate:up\na;\n${line}\nb;\n-- migrate:down`;
    expect(() => upSection(file)).toThrow("reads like a section marker");
  });

  // What the tool reads is certain, and to it these are comments.
  test.each([
    "-- +goose Up\n-- Up migration\na;\n-- +goose Down\n-- Down migration\nb;",
    "-- +migrate Up\n-- undo\na;\n-- +migrate Down\nb;",
    "-- migrate:up\n-- down\na;\n-- see +goose Up migration\n-- migrate:down",
    "-- +goose Up\na;\n-- migrate down\nb;",
    "-- +migrate Up\na;\n-- goose down\nb;",
    "-- +goose Up\n-- !Downs\n-- rambler down\na;",
  ])("%j keeps its tool's reading", (sql) => {
    expect(() => upSection(sql)).not.toThrow();
  });

  test.each([
    "-- Up Migration\na;",
    "-- up\na;\nb;",
    "create view v as\n-- down\nselect 1;",
    "a;\ncreate view v as select\n-- undo\n1;",
    "-- clean up old rows\na;",
    "-- Down to one column, then up again.\na;",
    "-- !Ups\na;",
    "-- rambler up\na;",
    "-- +micrate Up\na;",
    "-- set up\na;",
    "-- clean up the old rows\na;",
    "-- we scale down later\na;",
    "a;\n-- 2 down\nb;",
    "-- goose creates this table\na;",
    "-- migrate concurrency expressions\na;",
    "-- we migrate: later\na;",
    "select '\n-- down\n';\na;",
    "/*\n-- down\n*/\na;",
  ])("%j is an ordinary file", (sql) => {
    expect(upSection(sql).runs).toBe("any");
  });

  test("a down comment after the last statement is refused", () => {
    expect(() => upSection("a;\n-- down")).toThrow(REFUSED);
    expect(() => upSection("-- Up Migration\na;\n-- Down Migration")).toThrow(
      '"-- Down Migration" reads',
    );
    expect(() => upSection("a;\r-- Down Migration\rb;")).toThrow(
      '"-- Down Migration" reads',
    );
    expect(() => upSection("-- +goose Up\nselect '\n-- +goose Down")).toThrow(
      "a section marker stands inside a string or comment",
    );
  });
});

test("the refusal quotes the comment without its indent", () => {
  expect(() => upSection("a;\n  -- down  \nb;")).toThrow('"-- down" reads');
});

describe("goose and sql-migrate cut a file at lines ending in a semicolon", () => {
  const BODY =
    "create function f() returns int language plpgsql as $$\nbegin\n return 1;\nend $$;";

  test.each(["+goose", "+migrate"])("%s", (word) => {
    const file = (up: string) => `-- ${word} Up\n${up}\n-- ${word} Down\nb;`;
    const block = (sql: string) =>
      `-- ${word} StatementBegin\n${sql}\n-- ${word} StatementEnd`;
    for (const fine of [
      block(BODY),
      "a; -- note\nb;\n\n-- the end",
      "select '\n' as x; select 2;",
      block("select 1"),
      "a;  ",
    ])
      expect(() => upSection(file(fine)), fine).not.toThrow();
    for (const [sql, message] of [
      ["a", "no line ends with a semicolon"],
      ["a; /* why */", "no line ends with a semicolon"],
      [BODY, "a line inside a body ends with a semicolon"],
      [`-- why\n${BODY}`, "a line inside a body ends with a semicolon"],
      ["-- why\na", "no line ends with a semicolon"],
      ["a -- b;", "no line ends with a semicolon"],
      ["a\n-- b;", "no line ends with a semicolon"],
      ["/*\n a;\n*/\nb;", "a line inside a body ends with a semicolon"],
      [`-- ${word} StatementBegin\na;`, "every StatementBegin closed"],
      [`a;\n-- ${word} StatementEnd`, "every StatementBegin closed"],
      [
        `-- ${word} StatementBegin\n${block("a;")}`,
        "every StatementBegin closed",
      ],
    ])
      expect(() => upSection(file(sql as string)), sql).toThrow(message);
    // goose parses what goes down only on the way down; sql-migrate always.
    const down = () => upSection(`-- ${word} Up\na;\n-- ${word} Down\nb`);
    if (word === "+goose") expect(down).not.toThrow();
    else expect(down).toThrow("no line ends with a semicolon");
  });

  test.each([
    ["-- +goose Up\na;", "transaction"],
    ["-- +goose NO TRANSACTION\n-- +goose Up\na;", "each"],
    ["-- +migrate Up\na;", "transaction"],
    ["-- +migrate Up notransaction\na;", "each"],
    ["-- migrate:up\na;\n-- migrate:down", "transaction"],
    ["-- migrate:up transaction:false\na;\n-- migrate:down", "query"],
    ["a;", "any"],
  ])("%j runs as its tool runs it: %s", (sql, runs) => {
    expect(upSection(sql).runs).toBe(runs as never);
  });
});

describe.each(["+goose", "+migrate"])("the sections %s checks", (word) => {
  test("a statement may end before a comment", () => {
    expect(() => upSection(`-- ${word} Up\na; -- note`)).not.toThrow();
  });

  test("an unterminated statement is found at the end of any Up", () => {
    expect(() => upSection(`-- ${word} Up\na`)).toThrow(
      "no line ends with a semicolon",
    );
  });

  test("a comment line above does not hide a cut inside a comment", () => {
    expect(() => upSection(`-- ${word} Up\n-- why\n/*\n a;\n*/\nb;`)).toThrow(
      "a line inside a body ends with a semicolon",
    );
  });
});

test("sql-migrate reads each section and marker by its own rules", () => {
  for (const fine of [
    "a\n-- +migrate Up\nb;",
    "-- +migrate Up\na; -- +migrate StatementBegin\nb;",
  ])
    expect(() => upSection(fine), fine).not.toThrow();
  for (const [sql, message] of [
    [
      "-- +migrate Up\na\n-- +migrate Down\nb;\n-- +migrate Up\nc;",
      "no line ends with a semicolon",
    ],
    [
      "-- +migrate Up\n-- +migrate  StatementBegin\na;",
      "every StatementBegin closed",
    ],
    ["-- +migrate Up\n-- +migrate StatementBeginning\na;", "reads like"],
  ])
    expect(() => upSection(sql as string), sql).toThrow(message);
  // dbmate hands a section over whole.
  expect(() => upSection("-- migrate:up\na\n-- migrate:down")).not.toThrow();
});

test.each([
  ["-- migrate:up  transaction:false\na;\n-- migrate:down", "query"],
  ["-- +migrate  Up  notransaction\na;", "each"],
])("%j with wide spaces runs as %s", (sql, runs) => {
  expect(upSection(sql).runs).toBe(runs as never);
});
