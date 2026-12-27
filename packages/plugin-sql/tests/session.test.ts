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
    ["create role app; set session authorization app;", "the role app"],
    [
      "create role app superuser; set session authorization app; set role postgres;",
      "the role postgres",
    ],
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

  test("reads what a last file that takes another user leaves", async () => {
    const found = await objects([
      "create role app; create table t ();",
      "set session authorization app;",
    ]);
    expect([...found.keys()]).toEqual(["table t"]);
  }, 60_000);
});

describe("a way back to the first user that the database ignores", () => {
  const taken = "create role r superuser; set session authorization r;";

  // biome-ignore format: one case a line.
  test.each([
    "reset session authorization;",
    "RESET /* back */ SESSION AUTHORIZATION;",
    "set session authorization default;",
    "set local session authorization default;",
    "do $$ begin reset session authorization; end $$;",
    "discard all;",
    "reset  session\n authorization;",
    "reset/* to me */session authorization;",
    "set session  authorization  default;",
    "set session\n\tauthorization default; discard all;",
  ])(
    "%s is refused with the file",
    async (back) => {
      expect(await runSnapshot(input([`${taken} ${back}`]))).toMatchObject({
        status: "failed",
        file: "1.sql",
        message: expect.stringContaining("name the user instead"),
      });
    },
    60_000,
  );

  test("discard all after a user taken with any spacing is refused", async () => {
    const sql =
      "create role r superuser; set session\n  authorization r; discard all;";
    expect(await runSnapshot(input([sql]))).toMatchObject({ status: "failed" });
  }, 60_000);

  test("naming the user, or discarding with none taken, runs", async () => {
    const found = await objects([
      `${taken} set session authorization postgres; create table t ();`,
      "discard all;",
      "set session authorization postgres; discard plans; reset all;",
      "do $$ begin -- never reset session authorization here\n null; end $$;",
    ]);
    expect(found.get("table t")?.definition).not.toContain("owner");
  }, 60_000);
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
