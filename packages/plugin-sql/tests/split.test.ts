import { describe, expect, test } from "bun:test";
import { controlsTransactions, splitStatements } from "../src/split.js";

const texts = (sql: string) =>
  splitStatements(sql).map((statement) => statement.text);

describe("splitStatements", () => {
  test("splits on a semicolon between statements and drops empty ones", () => {
    expect(texts("select 1; ;\nselect 2;")).toEqual(["select 1", "select 2"]);
    expect(texts("select 1")).toEqual(["select 1"]);
    expect(texts(" -- only a comment\n/* and /* a nested */ one; */")).toEqual(
      [],
    );
  });

  test.each([
    "select 'a;b', 'it''s;'",
    'select "a;""b"',
    "select E'a\\';b'",
    "select $$ a; b $$",
    "select $tag$ a; $$ ; $tag$",
    "create rule r as on insert to t do (select 1; select 2)",
    "select 1 -- ;\n + 1",
    "select /* ; /* ; */ ; */ 1",
    "create function f() returns int language sql begin atomic select case when true then 1 end; select 2; end",
    "create or replace procedure p() language sql begin atomic insert into t values (1); end",
    "select a$$ from t",
  ])("keeps %s whole", (statement) => {
    expect(texts(`${statement};\nselect 3`)).toEqual([statement, "select 3"]);
  });

  test("a backslash does not escape in a plain string", () => {
    expect(texts("select 'a\\'; select 2")).toEqual([
      "select 'a\\'",
      "select 2",
    ]);
  });

  test.each([
    "select 'open;",
    'select "open;',
    "select $$open;",
    "select /* open;",
  ])("an unclosed span runs to the end: %s", (sql) => {
    expect(splitStatements(sql)).toHaveLength(1);
  });

  test("names the first words and ignores a stray closing parenthesis", () => {
    expect(
      splitStatements("-- x\nBEGIN Work now please;").at(0)?.words,
    ).toEqual(["begin", "work", "now", "please"]);
    expect(texts("select );select 2")).toEqual(["select )", "select 2"]);
    // begin and end are ordinary words outside a routine.
    expect(texts("select begin; select end")).toHaveLength(2);
  });

  test("knows a file that controls its own transactions", () => {
    for (const word of [
      "abort",
      "begin",
      "commit",
      "end",
      "rollback",
      "savepoint",
      "start",
    ])
      expect(controlsTransactions(splitStatements(`${word};`))).toBe(true);
    expect(controlsTransactions(splitStatements("select 1;"))).toBe(false);
  });
});

describe("splitStatements at the edges of its spans", () => {
  test.each([
    ["select '';select 2", ["select ''", "select 2"]],
    ["select E'a''\\';b';x", ["select E'a''\\';b'", "x"]],
    ["select E'abc\\';d';x", ["select E'abc\\';d'", "x"]],
    ["select x'a\\';x", ["select x'a\\'", "x"]],
    ["select e;x", ["select e", "x"]],
    ["select /*/**/;*/1;x", ["select /*/**/;*/1", "x"]],
    ["select /* a /**/ ; */;x", ["select /* a /**/ ; */", "x"]],
    ["select /**//;x", ["select /**//", "x"]],
    ["select */;x", ["select */", "x"]],
    ["select $1;select $$x$$", ["select $1", "select $$x$$"]],
    ["select 1 -- end", ["select 1 -- end"]],
    ["select 1;-- end", ["select 1"]],
    ["drop function begin;x", ["drop function begin", "x"]],
    ["create table begin;x", ["create table begin", "x"]],
    ["create or replace view begin;x", ["create or replace view begin", "x"]],
    [
      "create function f() end;create function g() begin atomic x; end",
      ["create function f() end", "create function g() begin atomic x; end"],
    ],
  ] as [string, string[]][])("splits %s", (sql, expected) => {
    expect(texts(sql)).toEqual(expected);
  });

  test("keeps no word a COPY holds in parentheses", () => {
    expect(
      splitStatements("copy (select one, two, three) to stdout")[0]?.words,
    ).toEqual(["copy", "select", "one", "two", "to", "stdout"]);
  });

  test("keeps the first four words of each statement", () => {
    expect(
      splitStatements("alter table if exists t add x int; vacuum").map(
        (statement) => statement.words,
      ),
    ).toEqual([["alter", "table", "if", "exists"], ["vacuum"]]);
  });

  test("one controlling statement among others is enough", () => {
    expect(controlsTransactions(splitStatements("select 1; commit;"))).toBe(
      true,
    );
  });
});
