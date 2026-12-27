import { describe, expect, test } from "bun:test";
import { runSnapshot } from "../src/index.js";
import { input, objects } from "./support.js";

/** Raises unless the setting has the value a new connection gives it. */
const fresh = (setting: string, value: string) =>
  `do $$ begin if current_setting('${setting}') <> '${value}' then raise exception '${setting} carried over'; end if; end $$;`;

describe("each file starts from a new session", () => {
  test.each([
    ["set timezone = 'Asia/Tokyo';", fresh("timezone", "UTC")],
    [
      "set standard_conforming_strings = off;",
      fresh("standard_conforming_strings", "on"),
    ],
    ["set statement_timeout = 5;", fresh("statement_timeout", "0")],
    ["create temp table x (a int);", "create temp table x (a int);"],
    ["set search_path = public;", fresh("search_path", "public")],
  ])(
    "%s does not reach the next file",
    async (first, second) => {
      await objects([first, second]);
    },
    60_000,
  );

  // biome-ignore format: one case a line.
  test.each(['"$user", public', 'public, "$user"', "public, pg_catalog"])(
    "a search_path of %s reaches the same schemas as the default",
    async (path) => {
      await objects([`set search_path to ${path};`, "create table a ();"]);
    },
    60_000,
  );

  test("a file may drop the schema the default search_path names", async () => {
    await objects(["drop schema public;", "create schema public;"]);
  }, 60_000);

  test("an empty search_path, as pg_dump leaves it, is reset", async () => {
    const found = await objects([
      "SET statement_timeout = 0;\nSELECT pg_catalog.set_config('search_path', '', false);\ncreate table public.a (id int);",
      "create table b (id int);",
    ]);
    expect(found.has("table a") && found.has("table b")).toBe(true);
  }, 60_000);

  test.each([
    ["create schema app; set search_path = app;", "search_path app"],
    ["set search_path = app, public;", "search_path app, public"],
    ['set search_path to public, "No Such";', 'search_path public, "No Such"'],
    ['set search_path = "$user";', 'search_path "$user"'],
    ["create role app; set role app;", "the role app"],
  ])(
    "refuses a file that leaves %s for a later one",
    async (first, left) => {
      expect(await runSnapshot(input([first, "select 1;"]))).toMatchObject({
        status: "failed",
        file: "1.sql",
        message: expect.stringContaining(`leaves ${left} set`),
      });
    },
    60_000,
  );

  test("what the last file leaves set reaches nothing", async () => {
    const found = await objects([
      "create schema app;",
      "set search_path = app; create table t ();",
    ]);
    expect([...found.keys()]).toEqual(["table app.t"]);
  }, 60_000);

  test("an empty search_path set as '' is reset too", async () => {
    const found = await objects([
      "set search_path to ''; create table public.a ();",
      "create table b ();",
    ]);
    expect(found.has("table a") && found.has("table b")).toBe(true);
  }, 60_000);
});

describe("a session user the database cannot switch back", () => {
  // biome-ignore format: one case a line.
  test.each([
    "set session authorization r;",
    "RESET   Session\n\tAUTHORIZATION;",
    "reset session_authorization;",
    "set session /* back */ authorization default;",
    "set session/* back */authorization default;",
    "select set_config('session_authorization', 'r', false);",
    "do $$ begin reset session authorization; end $$;",
    "do $$ begin reset session /* to me */ authorization; end $$;",
    "do $$ begin reset session -- the first\n  authorization; end $$;",
    "set app.note = 'session authorization';",
    'create table "session authorization" ();',
    "select '--'; reset session authorization;",
    "set session-- back\rauthorization default;",
    "do $$ begin reset session /* to /* me */ */ authorization; end $$;",
    "do $$ begin reset session -- back\r authorization; end $$;",
  ])(
    "the words refuse the file whole: %s",
    async (words) => {
      const sql = `create role r superuser; ${words}`;
      expect(await runSnapshot(input([sql]))).toMatchObject({
        status: "failed",
        file: "1.sql",
        message: expect.stringContaining("use SET ROLE instead"),
      });
    },
    60_000,
  );

  test("the words in a comment are not read", async () => {
    const found = await objects([
      "-- reset session authorization\ncreate table t ();",
      "/* session authorization */ discard all;",
      "select 1; -- session authorization\nselect 2; /* session authorization */",
    ]);
    expect(found.has("table t")).toBe(true);
  }, 60_000);

  test("a longer word is not session authorization", async () => {
    const found = await objects([
      "create table session_authorizations ();",
      "create table my_session_authorization ();",
      "create table sessionauthorization ();",
      "-- next line\rcreate table after_return ();",
    ]);
    for (const name of [
      "session_authorizations",
      "my_session_authorization",
      "sessionauthorization",
      "after_return",
    ])
      expect(found.has(`table ${name}`)).toBe(true);
  }, 60_000);

  // Words the file puts together as it runs, which no reading of it shows.
  const taken =
    "do $$ begin execute 'set session ' || 'authorization r'; end $$;";
  const back =
    "create function back() returns void language plpgsql as $$ begin execute 'reset session ' || 'authorization'; end $$;";

  // biome-ignore format: one case a line.
  test.each([
    `create role r; ${taken}`,
    `create role r superuser; ${back} ${taken} select back(); create table t ();`,
    `create role r superuser; ${taken} set role postgres;`,
  ])(
    "a file that ends as another session user is refused: %s",
    async (sql) => {
      expect(await runSnapshot(input(["create table a ();", sql]))).toMatchObject({
        status: "failed",
        file: "2.sql",
        message: expect.stringContaining("ends as the session user r, and"),
      });
    },
    60_000,
  );
});

describe("what the read says instead of guessing", () => {
  test("runs a procedure that commits", async () => {
    const found = await objects([
      "create procedure p() language plpgsql as $$ begin create table x(); commit; create table y(); end $$; call p();",
    ]);
    expect(found.has("table x") && found.has("table y")).toBe(true);
  }, 60_000);

  test("a table may be called what a COPY reads from", async () => {
    const found = await objects([
      "create table program (a int); select from program;",
    ]);
    expect(found.has("table program")).toBe(true);
  }, 60_000);

  test("names psql meta commands", async () => {
    expect(
      await runSnapshot(input(["\\restrict abc\ncreate table a();"])),
    ).toMatchObject({
      status: "failed",
      message: expect.stringContaining("psql meta commands such as \\restrict"),
    });
  }, 60_000);

  test("passes on an error that has no words", async () => {
    expect(
      await runSnapshot(input(["do $$ begin raise exception ''; end $$;"])),
    ).toMatchObject({ status: "failed", message: "", file: "1.sql" });
  }, 60_000);
});
