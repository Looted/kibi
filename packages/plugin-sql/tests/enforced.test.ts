import { describe, expect, test } from "bun:test";
import { objects } from "./support.js";

const BASE = `
create role app; create role anon;
create table t (id int primary key, tenant int not null, email text unique);
alter table t enable row level security;
create policy p on t using (tenant = 1);
create view v as select * from t;
create function f() returns int security definer language sql as 'select 1';
create table c (id int references t (id), tid int);
`;
const PARTITIONED = `
create table pt (id int) partition by range (id);
alter table pt enable row level security;
create table pt1 partition of pt for values from (0) to (10);
alter table pt1 enable row level security;
alter table pt1 add constraint ck check (id <> 3);
`;
const DOMAIN = `
create domain mail as text check (value like '%@%');
create table d (e mail);
`;
const CI =
  "create collation ci (provider = icu, locale = 'und-u-ks-level2', deterministic = false);";
const FOLDED = `${CI} create domain em as text collate ci; create table u (e em unique);`;
const PLAIN =
  "drop domain em; create domain em as text; create table u (e em unique);";
const FOREIGN =
  "create foreign data wrapper w; create server s foreign data wrapper w; create foreign table ft (a int) server s options (filename '/a');";
const LEVEL1 = `drop collation ci; ${CI.replace("level2", "level1")} create table u (e text collate ci unique);`;

/** The definition of each object, by name. */
async function definitions(files: string[]) {
  const found = await objects(files);
  return {
    found,
    text: new Map([...found].map(([name, o]) => [name, o.definition])),
  };
}

describe("a definition changes when what the object enforces changes", () => {
  // biome-ignore format: one case a line.
  test.each([
    [FOLDED, `drop table u; ${PLAIN}`, "column u.e"],
    [FOLDED, `drop table u; ${PLAIN}`, "constraint u.u_e_key"],
    [`${CI} create table u (e text collate ci unique);`, `drop table u; ${LEVEL1}`, "column u.e"],
    [`${CI} create table u (e text collate ci unique);`, `drop table u; ${LEVEL1}`, "constraint u.u_e_key"],
    ["", "alter table t owner to app;", "table t"],
    ["", "alter view v owner to app;", "view v"],
    ["alter table t owner to app;", "revoke insert on t from app;", "table t"],
    ["alter function f() owner to app;", "revoke execute on function f() from app;", "function f()"],
    [FOREIGN, "alter foreign table ft options (set filename '/b');", "table ft"],
    [`${DOMAIN} create type mails as range (subtype = mail); create table r (e mails, m mails_multirange);`, "alter domain mail drop constraint mail_check;", "column r.e"],
    [`${DOMAIN} create type mails as range (subtype = mail); create table r (e mails, m mails_multirange);`, "alter domain mail drop constraint mail_check;", "column r.m"],
    ["", "alter function f() owner to app;", "function f()"],
    [`${CI} create table u (email text unique);`, "alter table u alter column email type text collate ci;", "column u.email"],
    [`${CI} create table u (email text unique);`, "alter table u alter column email type text collate ci;", "constraint u.u_email_key"],
    ["create table u (email text);", 'alter table u alter column email type text collate "C";', "column u.email"],
    [`${DOMAIN} create table arrays (e mail[]);`, "alter domain mail drop constraint mail_check;", "column arrays.e"],
    [`${CI} create table u (email text collate ci unique);`, "alter table u alter column email type text;", "constraint u.u_email_key"],
    ['create table u (email text collate "C" unique);', "alter table u alter column email type text;", "constraint u.u_email_key"],
    [`${CI} create table u (email text collate ci); create unique index ui on u (email);`, "alter table u alter column email type text;", "unique index ui"],
    ["", "grant select (email) on v to anon;", "view v"],
    ["", "alter table c disable trigger all;", "constraint c.c_id_fkey"],
    ["", "alter table c disable trigger all;", "table c"],
    ["", "alter table t disable trigger all;", "table t"],
    ["", "create rule r as on delete to t do instead nothing;", "table t"],
    ["create rule r as on delete to t do instead nothing;", "alter table t disable rule r;", "table t"],
    ["", "create rule r as on insert to v do instead nothing;", "view v"],
    [DOMAIN, "alter domain mail drop constraint mail_check;", "column d.e"],
    ["create table t2 (like t);", "alter table t2 inherit t;", "table t"],
    ["create table t2 (like t);", "alter table t2 inherit t;", "table t2"],
    ["grant select on t to app;", "alter role app rename to app2;", "table t"],
    ["", "create or replace view v as select * from t where tenant = 2;", "view v"],
    ["", "alter view v alter column tenant set default 5;", "view v"],
    [PARTITIONED, "alter table pt1 disable row level security; grant all on pt1 to public;", "table pt1"],
    [PARTITIONED, "alter table pt1 drop constraint ck; alter table pt1 add constraint ck check (id <> 4);", "constraint pt1.ck"],
    [PARTITIONED, "drop table pt; create table pt (id int) partition by hash (id);", "table pt"],
    ["create table p (id int) partition by range (id); create table c1 (id int);", "alter table p attach partition c1 for values from (0) to (1);", "table c1"],
    ["create materialized view mv as select id from t; create unique index mvi on mv (id);", "drop index mvi; create unique index mvi on mv (id) where id > 0;", "unique index mvi"],
    ["create aggregate ag (int) (sfunc = int4pl, stype = int);", "grant execute on function ag (int) to anon;", "aggregate ag(integer)"],
    ["create sequence s;", "grant all on sequence s to public;", "sequence s"],
    ["create table i (a int generated always as identity);", "alter table i alter column a set increment by 5;", "sequence i_a_seq"],
    ["create type ct as (a int);", "alter type ct add attribute b int;", "composite type ct"],
    [`${DOMAIN} create type ct as (a mail);`, "alter domain mail drop constraint mail_check;", "composite type ct"],
    ["create type ee as enum ();", "alter type ee add value 'x';", "enum ee"],
    ["create table w (a int);", "alter table w set unlogged;", "table w"],
    ["", "alter table t alter column tenant drop not null;", "column t.tenant"],
    [`${PARTITIONED} create function g() returns trigger language plpgsql as $$ begin return new; end $$; create trigger x before insert on pt for each row execute function g();`, "alter table pt1 disable trigger x;", "trigger pt1.x"],
    // A temporary table must not stand in for the catalog that is read.
    ["", "create temp table pg_policy as select * from pg_catalog.pg_policy; drop policy p on t; create policy p on t using (true);", "policy t.p"],
  ])(
    "%s %s shows on %s",
    async (more, change, name) => {
      const before = await definitions([BASE + more]);
      const after = await definitions([BASE + more, change]);
      expect(before.text.get(name)).toBeDefined();
      expect(after.text.get(name)).toBeDefined();
      expect(after.text.get(name)).not.toBe(before.text.get(name));
      expect(after.found.get(name)?.file).toBe("2.sql");
    },
    60_000,
  );

  // biome-ignore format: one case a line.
  test.each([
    ["", "create materialized view mv as select id from t; create unique index mvi on mv (id);", "unique index mvi"],
    ["", "create aggregate ag (int) (sfunc = int4pl, stype = int);", "aggregate ag(integer)"],
    ["", "create sequence s;", "sequence s"],
    ["", "create type ct as (a int);", "composite type ct"],
    ["", "create type ee as enum ();", "enum ee"],
    ["create function tg() returns trigger language plpgsql as $$ begin return new; end $$;", "create trigger x instead of update on v for each row execute function tg();", "trigger v.x"],
  ])(
    "%s %s adds %s",
    async (more, change, name) => {
      const { found } = await definitions([BASE + more, change]);
      expect(found.get(name)?.file).toBe("2.sql");
    },
    60_000,
  );

  // biome-ignore format: one case a line.
  test.each([
    ["create policy q on t to app, anon using (true);", "drop policy q on t; create policy q on t to anon, app using (true);"],
    ["create table z (a timestamptz check (a > '2020-01-01 00:00+00'));", "set timezone = 'Asia/Tokyo'; create table zz ();"],
    ["", "set quote_all_identifiers = on; create table zz ();"],
    ["", "set datestyle = 'German'; create table zz ();"],
    ["create role other; grant select on t to app with grant option; grant select on t to other;", "set role app; grant select on t to other; reset role;"],
  ])(
    "%s %s changes no earlier definition",
    async (more, change) => {
      const before = await definitions([BASE + more]);
      const after = await definitions([BASE + more, change]);
      for (const [name, definition] of before.text)
        expect(after.text.get(name), name).toBe(definition);
    },
    60_000,
  );

  test("a renamed role is read at once, in the file that renamed it", async () => {
    const { found } = await definitions([
      "create role app; create table t (); grant select on t to app;",
      "alter role app rename to app2;",
      "create table unrelated ();",
    ]);
    expect(found.get("table t")).toMatchObject({
      file: "2.sql",
      definition: "table; row level security disabled; grants app2:SELECT",
    });
  }, 60_000);

  test("says what each further kind of object holds", async () => {
    const { text } = await definitions([
      `create sequence s; create type ct as (a int, b text collate "C");
       create type ee as enum ();
       create aggregate total (int) (sfunc = int4pl, stype = int, initcond = '0');`,
    ]);
    expect(text.get("sequence s")).toBe(
      "as bigint increment 1 min 1 max 9223372036854775807 start 1 cache 1; grants none",
    );
    expect(text.get("composite type ct")).toBe(
      '(a integer, b text collate "C")',
    );
    expect(text.get("enum ee")).toBe("no values");
    expect(text.get("aggregate total(integer)")).toBe(
      "kind n, sfunc int4pl, stype integer, initcond '0', finalfunc_modify r, parallel u; grants public:EXECUTE",
    );
  }, 60_000);

  test("names a function with its argument names and modes", async () => {
    const many = Array.from(
      { length: 60 },
      (_, index) => `a_rather_descriptive_parameter_${index} text`,
    ).join(", ");
    const found = await objects([
      `create function share(doc uuid, who text default 'x', variadic r int[] default '{}') returns int language sql as 'select 1';
       create function long(${many}) returns int language sql as 'select 1';`,
    ]);
    const names = [...found.keys()];
    expect(names).toContain(
      "function share(doc uuid, who text, VARIADIC r integer[])",
    );
    expect(
      names.find((name) => name.startsWith("function long("))?.length,
    ).toBeGreaterThan(2000);
  }, 60_000);
});
