import { describe, expect, test } from "bun:test";
import { runSnapshot } from "../src/index.js";

const read = (files: [string, string][]) =>
  runSnapshot({
    dialect: "postgresql",
    files: files.map(([path, content]) => ({ path, content })),
  });

describe("a migration tool's files are refused, not half read", () => {
  // biome-ignore format: one case a line.
  test.each([
    "-- +goose Up", "--  +goose  Down", "-- +migrate Up", "-- +migrate down",
    "  -- migrate:up", "-- migrate:down transaction:false", "-- Down Migration",
    "--down migration", "--  Down Migration   ",
    "---- create above / drop below ----", "-- //@UNDO",
  ])(
    "refuses a file with the marker %j",
    async (marker) => {
      expect(
        await read([["1.sql", `create table a ();\n${marker}\n`]]),
      ).toMatchObject({
        status: "failed",
        code: "tool-file",
        file: "1.sql",
        message: expect.stringContaining(`"${marker.trim()}" reads`),
      });
    },
    60_000,
  );

  test("takes ordinary comments", async () => {
    expect(
      await read([
        [
          "1.sql",
          "-- clean up old rows\n-- set up the tables\n-- Down to one column, then up again.\n-- goose creates this table\n-- migrate concurrency expressions\nselect 1; -- +goose Up\n-- the down migration cannot delete a value\n-- down migration is not possible\ncreate table a ();",
        ],
      ]),
    ).toMatchObject({ status: "ok" });
  }, 60_000);

  test.each([
    [["db/V1__a.sql"], "db/V1__a.sql", "Flyway"],
    [["V1.2__more.sql"], "V1.2__more.sql", "Flyway"],
    [["B12_3__base.sql"], "B12_3__base.sql", "Flyway"],
    [["db/R__views.sql"], "db/R__views.sql", "Flyway"],
    [["1_a.down.sql", "1_a.up.sql"], "1_a.down.sql", "exclude"],
    [["1.sql", "1.sql"], "1.sql", "passed twice"],
  ])(
    "refuses the set %j",
    async (paths, file, message) => {
      expect(
        await read(paths.map((path) => [path, "select 1;"])),
      ).toMatchObject({
        status: "failed",
        file,
        message: expect.stringContaining(message),
      });
    },
    60_000,
  );

  test.each([
    [["XV1__a.sql"]],
    [["V1__a/1.sql"]],
    [["V1_a.sql"]],
    [["1.down.sql.txt", "1.up.sql.txt"]],
  ])(
    "takes the names %j",
    async (paths) => {
      expect(
        await read(paths.map((path) => [path, "select 1;"])),
      ).toMatchObject({ status: "ok" });
    },
    60_000,
  );

  test("takes up files and a down file that has no up beside it", async () => {
    expect(
      await read([
        ["1_a.up.sql", "create table a ();"],
        ["2_break.down.sql", "create table b ();"],
      ]),
    ).toMatchObject({ status: "ok" });
  }, 60_000);
});
