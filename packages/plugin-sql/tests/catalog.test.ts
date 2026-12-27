import { describe, expect, test } from "bun:test";
import {
  CATALOG_QUERY,
  CATALOG_STAMP_QUERY,
  SHAPE_QUERY,
} from "../src/catalog.js";

/** Catalogs that are read and need no part in the stamp, each with why. */
const CANNOT_CHANGE_ALONE: Readonly<Record<string, string>> = {
  pg_range:
    "a range keeps its subtype for life; creating or dropping one writes pg_type",
};

describe("the stamp that says whether a file changed the catalog", () => {
  const read = `${CATALOG_QUERY} ${SHAPE_QUERY}`;
  const stamped = new Set(
    [...CATALOG_STAMP_QUERY.matchAll(/from pg_catalog\.(pg_\w+)/g)].map(
      (match) => match[1] as string,
    ),
  );

  test("covers every catalog the queries read", () => {
    const used = [...read.matchAll(/pg_catalog\.(pg_\w+)\b(?!\s*\()/g)].map(
      (match) => match[1] as string,
    );
    expect(used).toContain("pg_class");
    // Role names are read through pg_get_userbyid, which names no catalog.
    used.push("pg_authid");
    expect(
      [...new Set(used)].filter(
        (name) => !stamped.has(name) && !(name in CANNOT_CHANGE_ALONE),
      ),
    ).toEqual([]);
  });

  test("sees every catalog, which all are read by their full name", () => {
    expect(
      read.match(/\b(?:from|join) pg_(?!catalog\.)\w+(?!\w|\()/g),
    ).toBeNull();
  });
});
