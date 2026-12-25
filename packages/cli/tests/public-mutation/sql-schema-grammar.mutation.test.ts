import { describe, expect, test } from "bun:test";

import { replayMigrations } from "../../src/public/sql-schema.js";

/**
 * The grammar is positive: every option it accepts is listed, so each one is
 * named here. "read" is the tables, "column!" for NOT NULL.
 */
function read(sql: string): string {
  const result = replayMigrations([["m.sql", sql]]);
  if (!Array.isArray(result)) return String(result);
  return result
    .map(
      (table) =>
        `${table.name}(${[...table.columns.values()].map((column) => `${column.name}${column.nullable ? "" : "!"}`).join(" ")})`,
    )
    .join(" ");
}

const COLUMN_OPTIONS = [
  "not deferrable",
  "deferrable",
  "initially deferred",
  "initially immediate",
  "not for replication",
  "on conflict rollback",
  "on conflict replace",
  "on update current_timestamp",
  "on update current_timestamp(3)",
  "on update now()",
  "on update localtime",
  "on update localtimestamp",
  "character set utf8",
  "charset utf8",
  "collate utf8_bin",
  "comment 'x'",
  "storage plain",
  "compression lz4",
  "column_format dynamic",
  "invisible",
  "visible",
  "sparse",
  "rowguidcol",
  "masked with (function = 'default()')",
  "srid 4326",
  "asc",
  "desc",
  "autoincrement",
  "clustered",
  "nonclustered",
  "no inherit",
  "not enforced",
  "enforced",
  "include (y)",
  "with (fillfactor = 70)",
  "using index tablespace ts",
  "nulls distinct",
  "nulls not distinct",
  "options (a 'b')",
];

const CONSTRAINT_OPTIONS = [
  "using btree",
  "using index tablespace ts",
  "with (fillfactor = 70)",
  "include (y)",
  "where (x > 0)",
  "tablespace ts",
  "comment 'x'",
  "key_block_size = 4",
  "key_block_size 4",
  "visible",
  "invisible",
  "not valid",
  "no inherit",
  "not enforced",
  "on conflict replace",
  "on filegroup",
  "deferrable initially deferred",
];

const TABLE_OPTIONS = [
  "engine=InnoDB",
  "default character set = utf8",
  "character set utf8",
  "default collate = utf8_bin",
  "auto_increment = 5",
  "comment = 'x'",
  "row_format = dynamic",
  "key_block_size = 4",
  "pack_keys = 1",
  "checksum = 1",
  "delay_key_write = 1",
  "max_rows = 9",
  "min_rows = 1",
  "avg_row_length = 8",
  "stats_persistent = 1",
  "stats_auto_recalc = 1",
  "stats_sample_pages = 2",
  "compression = 'lz4'",
  "encryption = 'n'",
  "page_compressed = 1",
  "page_checksum = 1",
  "transactional = 1",
  "storage disk",
  "storage memory",
  "tablespace ts",
  "with (fillfactor = 70)",
  "without oids",
  "without rowid",
  "strict",
  "using heap",
  "on commit drop",
  "on commit delete rows",
  "on commit preserve rows",
  "on filegroup",
  "textimage_on filegroup",
  "partition by linear hash (x)",
  "partition by range columns (x)",
  "partitions 4",
  "subpartition by linear key (x)",
  "subpartitions 2",
  "(partition p0 values less than (1))",
];

const ACTIONS = [
  "enable row level security",
  "no force row level security",
  "enable always trigger g",
  "disable rule r",
  "disable keys",
  "replica identity full",
  "replica identity using index i",
  "owner to bob",
  "set tablespace ts",
  "set unlogged",
  "set without cluster",
  "set access method heap",
  "set (fillfactor = 70)",
  "reset (fillfactor)",
  "cluster on i",
  "validate constraint c",
  "alter constraint c not deferrable initially immediate",
  "engine = InnoDB",
  "auto_increment = 5",
  "comment = 'x'",
  "row_format = dynamic",
  "default charset = utf8 default collate = utf8_bin",
  "charset utf8",
  "default character set utf8 collate utf8_bin",
  "convert to character set utf8 collate utf8_bin",
  "default collate utf8_bin",
  "algorithm = inplace",
  "lock = none",
  "force",
];

describe("options that change nothing read", () => {
  test.each(COLUMN_OPTIONS)("after a column's type: %s", (option) => {
    expect(read(`create table a(x int ${option}, y int)`)).toBe("a(x y)");
  });

  test.each(CONSTRAINT_OPTIONS)("after a table constraint: %s", (option) => {
    expect(read(`create table a(x int, y int, unique (x) ${option})`)).toBe(
      "a(x y)",
    );
  });

  test.each(TABLE_OPTIONS)("after CREATE TABLE's columns: %s", (option) => {
    expect(read(`create table a(x int) ${option}`)).toBe("a(x)");
  });

  test.each(ACTIONS)("as an ALTER TABLE action: %s", (action) => {
    expect(read(`create table a(x int); alter table a ${action}`)).toBe("a(x)");
    expect(
      read(`create table a(x int); alter table a ${action} x y`),
    ).toContain("cannot read");
  });
});

/** Each row: what it shows, the SQL, and the exact read or part of a refusal. */
const ROWS: [name: string, sql: string, expected: string | RegExp][] = [];
const P = "create table p(id int primary key); ";
const reads = (name: string, sql: string, expected: string) =>
  ROWS.push([name, sql, expected]);
const refuses = (name: string, sql: string, part: string) =>
  ROWS.push([
    name,
    sql,
    new RegExp(part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
  ]);

// Lines, markers and GO.
reads(
  "GO after a tab",
  "create table a(x int)\n\tGO\ncreate table b(y int)",
  "a(x) b(y)",
);
reads("GO with a count", "create table a(x int)\nGO 5\n", "a(x)");
reads("GO with spaces and CRLF", "create table a(x int)\r\nGO \r\n", "a(x)");
reads(
  "GO with a comment",
  "create table a(x int)\nGO -- and more words\n",
  "a(x)",
);
refuses("GO with a word", "create table a(x int)\nGO and\n", '"GO"');
reads(
  "GO inside a routine",
  "create procedure f() begin\ngo\ncreate table z(y int);\nend; create table a(x int)",
  "a(x)",
);
reads(
  "a marker after a byte order mark",
  "\uFEFF-- +goose Down\ncreate table z(y int)\n-- +goose Up\ncreate table a(x int)",
  "a(x)",
);
refuses(
  "an indented marker with CRLF",
  "create table a(x int);\r\n  -- +goose Down\r\n",
  "-- +goose Down is indented",
);
reads(
  "migrate later in a comment",
  "create table a(x int); \n-- see -- +migrate Down\nalter table a add y int",
  "a(x y)",
);
reads(
  "sql-migrate with more spaces",
  "create table a(x int);\n-- +migrate   Down\ndrop table a",
  "a(x)",
);
refuses("a stray comment end", "create table a(x int) */", '"*/"');
refuses(
  "a second comment end",
  "/*!40101 set x=1 */; create table `a`(x int) */",
  '"*/"',
);
reads(
  "a routine's columns named begin",
  "create table a(begin int); create trigger t before update of begin on a for each row execute function f()",
  "a(begin)",
);
reads(
  "a function renamed begin",
  "alter function f() rename to begin; create table a(x int)",
  "a(x)",
);
reads(
  "a table named stdin",
  "create table a(x int); copy stdin from '/tmp/rows'",
  "a(x)",
);

// Which files are clearly MySQL's.
refuses(
  "a backtick in a # comment",
  "create table a(x int default 'engine=') ; # `note`\n",
  "Kibi cannot tell",
);
refuses(
  "a backtick inside an escaped string",
  "create table a(x text default 'a\\' `b` '); # c\n",
  "Kibi cannot tell",
);
refuses(
  "a column named engine",
  "create table a(engine int) # c\n",
  "Kibi cannot tell",
);
refuses(
  "an equals sign elsewhere",
  "create table a(engine int check (x = 1)) # c\n",
  "Kibi cannot tell",
);
reads(
  "a statement ending in engine",
  "select engine; create table `a`(x int) # c\n",
  "a(x)",
);
reads(
  "a backslash ending a backtick name",
  "create table `a\\`(x int)",
  "a\\(x)",
);
reads(
  "a jsonb operator without ?",
  "create table `a`(j json, x bool default (j #> '{a}'))",
  "a(j x)",
);
reads(
  "a jsonb operator without a space",
  "create table `a`(j json, x text default (j #>>'{a}'))",
  "a(j x)",
);

// Names and their case.
reads(
  "backtick table names",
  "create table `Users`(x int); alter table Users add y int",
  "Users(x y)",
);
reads(
  "bracket table names",
  "create table [Users](x int); alter table Users add y int",
  "Users(x y)",
);
refuses(
  "a backtick table in another case",
  "create table `t`(x int); alter table `T` add y int",
  "differ only in case",
);
reads(
  "a backtick column in another case",
  "create table t(`Id` int); alter table t modify ID int not null",
  "t(ID!)",
);
refuses(
  "a backtick table made twice in another case",
  "create table `t`(x int); create table if not exists `T`(x int)",
  "differ only in case",
);
refuses(
  "a referenced column in another case",
  'create table p("Id" int primary key); create table c(a int references p(id))',
  "differ only in case",
);
reads(
  "a foreign key dropped by another case",
  `${P}create table c(a int, constraint fk_x foreign key (a) references p(id)); alter table c drop foreign key \`FK_X\``,
  "p(id!) c(a)",
);
reads(
  "use",
  "use App; create table t(x int); alter table App.t add y int",
  "t(x y)",
);
reads(
  "a public search_path in an earlier statement",
  "set search_path to public; create table t(x int); alter table public.t add y int",
  "t(x y)",
);
reads(
  "a search_path of the user alone",
  'set search_path = "$user"; create table t(x int); alter table public.t add y int',
  "t(x y)",
);
reads(
  "another setting",
  "set statement_timeout = 5; create table t(x int); alter table public.t add y int",
  "t(x y)",
);
refuses(
  "the word search_path in a value",
  "select 'search_path'; create table t(x int); alter table public.t add y int",
  "changed search_path",
);
refuses(
  "set_config with an unquoted value",
  "select set_config('search_path', public, false); create table t(x int); alter table public.t add y int",
  "changed search_path",
);
refuses(
  "ALTER SCHEMA under an unknown search_path",
  "set search_path = a, b; create table t(x int); alter schema s rename to u",
  "cannot read this statement",
);

// Words of the grammar, and where it stops.
refuses(
  "a long word",
  `create table a(x int ${"w".repeat(60)})`,
  `"${"w".repeat(40)}" in`,
);
refuses(
  "a long part",
  `create table a(x int default 1 ${"w ".repeat(60)})`,
  `in "x int default 1 ${"w ".repeat(32)}" of`,
);
refuses(
  "an option without its value",
  "create table a(x int) auto_increment =",
  '"auto_increment"',
);
refuses(
  "a symbol for a value",
  "create table a(x int) comment = +",
  '"comment"',
);
reads(
  "time zones",
  "create table a(x timestamp with time zone, y time(3) without local time zone not null)",
  "a(x y!)",
);
reads(
  "a character set",
  "create table a(x varchar(5) character set utf8 not null)",
  "a(x!)",
);
reads(
  "an unary operator after another",
  "create table a(x int default 1 + - 2 not null)",
  "a(x!)",
);
refuses("a default with nothing", "create table a(x int default)", "the end");
reads(
  "a dollar default",
  "create table a(x text default $$x$$ not null)",
  "a(x!)",
);
reads(
  "a function with a digit",
  "create table a(x uuid default gen_uuid4() not null)",
  "a(x!)",
);
refuses("an operator alone", "create table a(x int default = 1)", '"="');
refuses(
  "a typed string is no interval",
  "create table a(x int default f '1' year)",
  '"year"',
);
refuses("a quoted operator", "create table a(x int default 1 '-')", `"'-'"`);
reads(
  "deferrable references",
  `${P}create table c(a int references p not deferrable initially immediate, foreign key (a) references p not for replication)`,
  "p(id!) c(a)",
);
refuses(
  "an action that is none",
  `${P}create table c(a int references p on delete deferrable)`,
  '"deferrable"',
);
reads(
  "SET NULL with columns",
  `${P}create table c(a int, foreign key (a) references p on delete set null (a))`,
  "p(id!) c(a)",
);
reads(
  "identity spellings",
  "create table a(x bigint serial default value, y int identity(1,1), z int as (x + 1))",
  "a(x! y! z)",
);
reads(
  "key and index names",
  "create table a(x int, primary key clustered (x), unique clustered u (x), foreign key if not exists i (x) references a)",
  "a(x!)",
);
refuses(
  "a constraint without columns",
  "create table a(x int, constraint u unique)",
  "the end",
);
reads(
  "an engine after a comment option",
  `${P}create table c(a int references p) comment 'x'`,
  "p(id!) c(a)",
);
refuses("an unclosed bracket", "create table a(x int[)", "the end");

// Actions.
refuses(
  "ALTER COLUMN with nothing",
  "create table a(x int); alter table a alter x",
  "the end",
);
refuses(
  "a type without a type",
  "create table a(x int); alter table a alter x type",
  "the end",
);
reads(
  "a type with a collation",
  'create table a(x int); alter table a alter x type text collate "C"',
  "a(x)",
);
refuses(
  "a word after a type",
  "create table a(x int); alter table a alter x type int junk",
  '"junk"',
);
refuses(
  "a statement after USING",
  "create table a(x int); alter table a alter x type int using x::int drop table a",
  "cannot read",
);
reads(
  "an expression dropped",
  "create table a(x int, y int generated always as (x) stored); alter table a alter y drop expression if exists; drop type t cascade",
  "a(x y)",
);
refuses(
  "IF EXISTS after DROP DEFAULT",
  "create table a(x int); alter table a alter x drop default if exists",
  '"if"',
);
refuses(
  "a neutral action keeps the engine",
  `${P}create table d(x int) engine=myisam; alter table d comment='x'; alter table d add foreign key (x) references p`,
  "ignores foreign keys",
);
reads(
  "CHANGE COLUMN",
  "create table a(x int); alter table a change column x y int not null",
  "a(y!)",
);
reads(
  "MODIFY to a primary key",
  "create table a(x int); alter table a modify x int primary key; create table c(y int references a)",
  "a(x!) c(y)",
);
refuses(
  "MODIFY of a missing column",
  `create table a(x int); alter table a modify z varchar(9) default '${"d".repeat(90)}'`,
  `(modify z varchar(9) default '${"d".repeat(51)})`,
);
refuses(
  "RENAME INDEX with more",
  "create table a(x int); alter table a rename index i to j k",
  "cannot read",
);
refuses(
  "SET SCHEMA with more",
  "create table a(x int); alter table a set schema s t",
  "cannot read",
);
refuses(
  "an unread table's column change",
  "create table a(x int); alter table ghost alter column y frobnicate",
  "frobnicate",
);
refuses(
  "a statement after an unread rename",
  "create table a(x int); alter table ghost rename constraint c to d drop table a",
  "cannot read this statement",
);
refuses(
  "a statement after a temporary ALTER",
  "create temp table q(x int); create table a(x int); alter table q add y int drop table a",
  "cannot read this statement",
);
refuses(
  "a statement after a temporary CREATE",
  "create table a(x int); create temp table q(x int) drop table a",
  "cannot read this statement",
);
refuses(
  "a statement after a repeated CREATE",
  "create table a(x int); create table if not exists a(x int) drop table a",
  "cannot read this statement",
);
reads(
  "a column named engine beside a key",
  `${P}create table c(engine int, a int references p)`,
  "p(id!) c(engine a)",
);
refuses(
  "RENAME TABLE without TO",
  "create table a(x int); rename table a",
  "cannot read this statement",
);

// A second statement no semicolon ends.
refuses(
  "a statement after an ALTER of another kind",
  "create table a(x int); alter sequence s restart drop table a",
  "cannot read this statement",
);
refuses(
  "a statement after CREATE EXTENSION",
  "create table a(x int); create extension x create table b(y int)",
  "cannot read this statement",
);
refuses(
  "ALTER alone",
  "create table a(x int); alter",
  "cannot read this statement (alter)",
);
refuses(
  "a DO block after a view",
  "create table a(x int); create view v as select 1 do $$ begin drop table a; end $$",
  "cannot read this statement",
);
reads(
  "DO as a word",
  "create table a(x int); insert into a values (1) on conflict do nothing",
  "a(x)",
);
reads(
  "a rule's DO at the end",
  "create table a(x int); grant select on a to do",
  "a(x)",
);
reads(
  "CREATE at the end",
  "create table a(x int); create view v as select 1 create",
  "a(x)",
);
reads(
  "DROP TABLE at the end",
  "create table a(x int); comment on table a is 'x' drop table",
  "a(x)",
);
reads(
  "privileges named like statements",
  "create table a(x int); grant create, alter routine on database d to u; grant create table to r; revoke drop procedure from r",
  "a(x)",
);
refuses(
  "EXPLAIN of a CREATE TABLE AS",
  "create table a(x int); explain analyze create table b as select 1",
  "cannot read this statement",
);

// Domains and types.
reads(
  "a domain with DEFAULT NULL",
  "create table a(x int); create domain d as int default null",
  "a(x)",
);
reads(
  "a domain check added later",
  "create table a(x int); alter domain d add constraint c check (value > 0) not valid",
  "a(x)",
);
reads(
  "a domain ending in not",
  "create table a(x int); create domain d as int not",
  "a(x)",
);
reads(
  "a column with no type",
  "create table a(x, y int); drop type t cascade",
  "a(x y)",
);

// Routines.
const DDL = "as $$ alter table a add y int $$";
const call = (sql: string) => `create table a(x int); ${sql}`;
refuses(
  "DropGeometryTable",
  call("select DropGeometryTable('a')"),
  "may run here",
);
refuses(
  "an overload that stays dangerous",
  call(
    `create function f(int) ${DDL}; create or replace function f(text) as $$ select 1 $$; select f(1)`,
  ),
  "may run here",
);
refuses(
  "an overload that builds SQL",
  call(
    "create function f(int) as $$ begin execute v; end $$; create function f(text) as $$ select 1 $$; select f(1)",
  ),
  "may run here",
);
refuses(
  "a drop that leaves open which overload",
  call(
    `create function f(int) ${DDL}; create function f(text) as $$ select 1 $$; drop function f; select f(1)`,
  ),
  "may run here",
);
refuses(
  "PostGIS after a routine was replaced",
  call(
    `create function f() ${DDL}; create or replace function f() as $$ select 1 $$; select AddGeometryColumn('a')`,
  ),
  "may run here",
);
refuses(
  "another routine after a drop",
  call(
    `create function f() ${DDL}; create function g() as $$ select 1 $$; drop function g; select f()`,
  ),
  "may run here",
);
reads(
  "routines that call each other",
  call(
    "create function f() as $$ select g() $$; create function g() as $$ select f() $$; select f()",
  ),
  "a(x)",
);
refuses(
  "a chain that ends in built SQL",
  call(
    "create function a1() as $$ select b1() $$; create function b1() as $$ select c1() $$; create function c1() as $$ begin execute v; end $$; select a1()",
  ),
  "may run here",
);
refuses(
  "a call inside executed text",
  call(
    `create function g() ${DDL}; create function f() as $$ begin execute 'select g()'; end $$; select f()`,
  ),
  "may run here",
);
reads(
  "a procedure without parentheses",
  call("create procedure p as $$ select 1 $$; call p()"),
  "a(x)",
);
reads(
  "a string that is no body",
  call(
    "create function f() returns text language sql as 'select 1' comment 'drop table a'; select f()",
  ),
  "a(x)",
);
reads(
  "a column named like a statement",
  call(
    'create function f() returns int language sql begin atomic select 1 as "drop table a"; end; select f()',
  ),
  "a(x)",
);
reads(
  "a procedure of one string",
  call("create procedure p() 'x'; call p()"),
  "a(x)",
);

reads(
  "a marker at the start of the file",
  "-- +goose Down\ncreate table z(y int)\n-- +goose Up\ncreate table a(x int)",
  "a(x)",
);
reads(
  "a table named stdin before more statements",
  "create table a(x int); copy stdin from '/tmp/rows'; select 1;",
  "a(x)",
);
refuses(
  "a backtick only a literal backslash shows",
  "select 'x\\' `y` -- '\n; create table a(x int) # c\n",
  "Kibi cannot tell",
);
refuses(
  "a table statement in a body that does not lex",
  call(
    `create function f() as $$ it's create  or  replace  global   table q $$ language plpython3u; select f()`,
  ),
  "may run here",
);
refuses(
  "an overload that turns dangerous",
  call(
    `create function f(text) as $$ select 1 $$; create function f(int) ${DDL}; select f(1)`,
  ),
  "may run here",
);
refuses(
  "an overload that turns out to build SQL",
  call(
    "create function f(text) as $$ select 1 $$; create function f(int) as $$ begin execute v; end $$; select f(1)",
  ),
  "may run here",
);
reads(
  "a quoted name that is not folded",
  `${P}create table c(\`A\` int, foreign key (\`a\`) references p); alter table c drop constraint "c_A_fkey"`,
  "p(id!) c(A)",
);
reads(
  "a foreign key on a column that is not there",
  `${P}create table c(a int, foreign key (zz) references p)`,
  "p(id!) c(a)",
);
refuses(
  "SET SCHEMA without a name",
  "create table a(x int); alter table a set schema",
  "cannot read",
);
reads(
  "USE without a name",
  "use; create table t(x int); alter table public.t add y int",
  "t(x y)",
);

reads(
  "USE with more than a name",
  "use a b; create table t(x int); alter table public.t add y int",
  "t(x y)",
);

describe("where the grammar stops", () => {
  test.each(ROWS)("%s", (_name, sql, expected) => {
    if (typeof expected === "string") expect(read(sql)).toBe(expected);
    else expect(read(sql)).toMatch(expected);
  });
});

describe("files read together", () => {
  test("a search_path does not last into the next file", () => {
    expect(
      replayMigrations([
        ["1.sql", "set search_path = app"],
        ["2.sql", "create table t(x int); alter table public.t add y int"],
      ]),
    ).toContain("changed search_path");
  });

  test("one file's backslash is read both ways whatever the others hold", () => {
    expect(
      replayMigrations([
        ["1.sql", "create table a(x int)"],
        ["2.sql", "create table b(y text default 'c:\\', z int)"],
      ]),
    ).toContain("2.sql: Kibi cannot tell");
  });

  test("a public search_path leaves the next file's schema known", () => {
    expect(
      replayMigrations([
        ["1.sql", "set search_path = public"],
        ["2.sql", "create table t(x int); alter table public.t add y int"],
      ]),
    ).toHaveLength(1);
  });

  test("names at most three files that may read two ways", () => {
    const marked = ["1", "2", "3", "4"].map(
      (n) => [`${n}.sql`, `create table t${n}(x int) # c\n`] as const,
    );
    expect(replayMigrations([["0.sql", "select 1"], ...marked])).toStartWith(
      "1.sql, 2.sql, 3.sql: Kibi cannot tell",
    );
  });

  test("cuts a long statement in a refusal", () => {
    const sql = `create table a(x int ${"z".repeat(100)})`;
    expect(replayMigrations([["1.sql", sql]])).toBe(
      `1.sql: Kibi cannot read "${"z".repeat(40)}" in "x int ${"z".repeat(74)}" of ${sql.slice(0, 80)}`,
    );
  });

  const order = (first: string, second: string) =>
    replayMigrations([
      [first, "create table t(x int)"],
      [second, "create table u(x int)"],
    ]);

  test.each([
    ["x10_a.sql", "x9_b.sql"],
    ["m/10_a.sql", "n/9_b.sql"],
    ["seed.sql", "1_a.sql"],
  ])("takes %s and %s in path order", (first, second) => {
    expect(order(first, second)).toHaveLength(2);
  });

  test.each([
    ["m/10_a.sql", "m/9_b.sql"],
    ["V1_1__a.sql", "V1__b.sql"],
  ])("refuses %s before %s", (first, second) => {
    expect(order(first, second)).toContain("version numbers put");
  });
});
