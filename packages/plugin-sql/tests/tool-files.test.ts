import { describe, expect, test } from "bun:test";
import { runSnapshot } from "../src/index.js";
import { input, objects } from "./support.js";

describe("a migration tool's files", () => {
  test("refuses Flyway names that path order would run wrongly", async () => {
    const files = ["V10__b.sql", "V2__a.sql"].map((path) => ({
      path,
      content: "select 1;",
    }));
    expect(await runSnapshot({ dialect: "postgresql", files })).toEqual({
      contractVersion: "kibi.schema-objects.v1",
      status: "failed",
      code: "order",
      file: "V10__b.sql",
      message: expect.stringContaining(
        "Flyway runs V2__a.sql before V10__b.sql",
      ),
    });
  });

  test("a migration its tool would reject is refused", async () => {
    const result = await runSnapshot(
      input(["create table a ();\n-- +goose Down\ndrop table a;"]),
    );
    expect(result).toMatchObject({
      status: "failed",
      code: "migration",
      file: "1.sql",
      message: expect.stringContaining("goose takes one"),
    });
  }, 60_000);

  test("reads only the Up part of a migration", async () => {
    const found = await objects([
      "-- +goose Up\ncreate table t (a int);\n-- +goose Down\ndrop table t;",
    ]);
    expect(found.has("table t")).toBe(true);
  });
});

describe("a tool's file runs as its tool runs it", () => {
  const read = (files: [string, string][]) =>
    runSnapshot({
      dialect: "postgresql",
      files: files.map(([path, content]) => ({ path, content })),
    });
  const INDEX =
    "create table t (a int);\ncreate unique index concurrently u on t (a);";

  test.each([
    `-- +goose Up\n${INDEX}`,
    `-- +migrate Up\n${INDEX}`,
    `-- migrate:up\n${INDEX}\n-- migrate:down`,
    `-- migrate:up transaction:false\n${INDEX}\n-- migrate:down`,
  ])(
    "what its transaction cannot hold fails: %j",
    async (sql) => {
      expect(await read([["1.sql", sql]])).toMatchObject({
        status: "failed",
        message: expect.stringContaining("CONCURRENTLY"),
      });
    },
    60_000,
  );

  test.each([
    `-- +goose NO TRANSACTION\n-- +goose Up\n${INDEX}`,
    `-- +migrate Up notransaction\n${INDEX}`,
    INDEX,
  ])(
    "without one it runs: %j",
    async (sql) => {
      expect(await read([["1.sql", sql]])).toMatchObject({ status: "ok" });
    },
    60_000,
  );

  test("Flyway resets the session itself, so nothing is carried", async () => {
    const found = await read([
      ["V1__a.sql", "create schema app; set search_path = app;"],
      ["V2__b.sql", "create table t ();"],
    ]);
    expect(found).toMatchObject({
      status: "ok",
      objects: [{ name: "table t" }],
    });
  }, 60_000);

  // Every statement of one transaction, or of one query, sees the same now().
  const TWICE =
    "create table t (at timestamptz unique); insert into t values (now()); select pg_sleep(0.05); insert into t values (now());";

  test.each([
    "-- +goose NO TRANSACTION\n-- +goose Up\n",
    "-- +migrate Up notransaction\n",
  ])(
    "%j runs each statement on its own",
    async (head) => {
      expect(await read([["1.sql", `${head}${TWICE}`]])).toMatchObject({
        status: "ok",
      });
    },
    60_000,
  );

  test.each(["+goose", "+migrate"])(
    "one statement is still inside the %s transaction",
    async (word) => {
      expect(
        await read([
          ["1.sql", "create table t (a int);"],
          ["2.sql", `-- ${word} Up\ncreate index concurrently i on t (a);`],
        ]),
      ).toMatchObject({
        status: "failed",
        file: "2.sql",
        message: expect.stringContaining("CONCURRENTLY"),
      });
    },
    60_000,
  );

  test.each([
    [["10_c.sql", "2_b.sql"], "-- +goose Up\nselect 1;", "goose runs 2_b.sql"],
    [["1_a.down.sql", "1_a.up.sql"], "select 1;", "kibi.schemas exclude"],
    [["1.sql", "1.sql"], "select 1;", "passed twice"],
  ])(
    "the set %j is refused",
    async (paths, sql, message) => {
      expect(
        await read(paths.map((path) => [path, sql as string])),
      ).toMatchObject({
        status: "failed",
        code: paths[0] === paths[1] ? "input" : "order",
        file: expect.any(String),
        message: expect.stringContaining(message),
      });
    },
    60_000,
  );
});

describe("a file PostgreSQL cannot parse", () => {
  test("says that a psql meta command is not SQL", async () => {
    expect(
      await runSnapshot(input(["\\restrict abc\ncreate table a();"])),
    ).toMatchObject({
      status: "failed",
      message:
        'syntax error at or near "\\"; psql meta commands such as \\restrict are not SQL',
    });
  });
});

const passed = (paths: string[]) =>
  runSnapshot({
    dialect: "postgresql",
    files: paths.map((path, at) => ({
      path,
      content: `create table t${at} ();`,
    })),
  });

describe("the order the files are passed in", () => {
  test.each([
    // Flyway's order, but not path order: path order binds it anyway.
    [["V9__a.sql", "V10__b.sql"], "Flyway runs V9__a.sql before V10__b.sql"],
    // Path order is Flyway's, the given order is not.
    [["V2__b.sql", "V1__a.sql"], "Flyway runs V1__a.sql before V2__b.sql"],
    [["2_b.up.sql", "1_a.up.sql"], "golang-migrate runs 1_a.up.sql before"],
  ])("never runs a tool's files against its order: %j", async (paths, said) => {
    expect(await passed(paths)).toMatchObject({
      status: "failed",
      code: "order",
      message: expect.stringContaining(said),
    });
  });

  test("runs a tool's unpadded numbers in the tool's order", async () => {
    expect(await passed(["9_a.up.sql", "10_b.up.sql"])).toMatchObject({
      status: "ok",
    });
  }, 60_000);

  test("is the order files of no tool run in", async () => {
    expect(await passed(["b.sql", "a.sql"])).toMatchObject({ status: "ok" });
  }, 60_000);
});
