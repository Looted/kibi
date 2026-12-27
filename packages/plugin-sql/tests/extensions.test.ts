import { describe, expect, test } from "bun:test";
import { loadExtensions } from "../src/extensions.js";

/** What CREATE EXTENSION may name, typed here to pin what is offered. */
const NAMES = [
  "vector",
  "amcheck",
  "auto_explain",
  "bloom",
  "btree_gin",
  "btree_gist",
  "citext",
  "cube",
  "dict_int",
  "dict_xsyn",
  "earthdistance",
  "file_fdw",
  "fuzzystrmatch",
  "hstore",
  "intarray",
  "isn",
  "lo",
  "ltree",
  "pg_trgm",
  "pgcrypto",
  "seg",
  "tablefunc",
  "tcn",
  "tsm_system_rows",
  "tsm_system_time",
  "unaccent",
  "uuid-ossp",
];

describe("bundled extensions", () => {
  test.each(NAMES)("loads %s", async (name) => {
    const { extensions, unknown } = await loadExtensions([name]);
    expect(unknown).toEqual([]);
    const key = name.replace("-", "_");
    expect(Object.keys(extensions)).toEqual([key]);
    expect(extensions[key]).toBeDefined();
  });

  test("names what is not bundled", async () => {
    expect(await loadExtensions(["postgis", "citext", "nope"])).toMatchObject({
      unknown: ["postgis", "nope"],
    });
  });
});
