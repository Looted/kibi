import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { enrichSymbolCoordinates } from "../../../src/extractors/symbols-coordinator.js";
import { IMPLEMENTED_BY_DEPS } from "../../../src/operations/mutation/implemented-by.js";
import {
  isMigrationFile,
  lookupObject,
  nearestNames,
  objectNameParts,
  objectNames,
  recordsSchemaFile,
  withoutSchemaPlanned,
} from "../../../src/operations/mutation/schema-links.js";

const object = (name: string) => ({ name, definition: name, file: "a.sql" });

let root: string;

function write(file: string, content: string): void {
  mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
  writeFileSync(path.join(root, file), content);
}

function manifest(schemas: unknown): void {
  write("package.json", JSON.stringify({ name: "s", kibi: { schemas } }));
}

beforeAll(() => {
  root = mkdtempSync(path.join(os.tmpdir(), "kibi-schema-links-"));
  write("db/001.sql", "create table a ();\n-- end");
  write("loose/001.sql", "create table a ();\n");
  manifest([{ files: ["db/*.sql"], dialect: "postgresql" }]);
});

afterAll(() => rmSync(root, { recursive: true, force: true }));

describe("names of schema objects", () => {
  test("split into the kind and the rest", () => {
    for (const [name, kind, bare] of [
      ["table docs", "table", "docs"],
      ["unique index docs_slug", "unique index", "docs_slug"],
      ["composite type address", "composite type", "address"],
      ["function share(doc uuid)", "function", "share(doc uuid)"],
      ["policy  docs.p", "policy", "docs.p"],
    ] as const)
      expect(objectNameParts(name)).toEqual({ kind, bare });
    for (const name of [
      "rotateKeys",
      "tables of docs",
      "the table docs",
      "table",
      "table ",
    ])
      expect(objectNameParts(name)).toEqual({ kind: "", bare: name });
  });

  test("resolve by the full name, then without the kind when one has it", () => {
    const objects = [
      object("table docs"),
      object("unique index docs"),
      object("policy docs.p"),
    ];
    expect(lookupObject(objects, "table docs")).toEqual({
      kind: "object",
      object: objects[0] as (typeof objects)[number],
    });
    expect(lookupObject(objects, "docs.p")).toMatchObject({
      kind: "object",
      object: { name: "policy docs.p" },
    });
    expect(lookupObject(objects, "docs")).toEqual({
      kind: "several",
      names: ["table docs", "unique index docs"],
    });
    expect(lookupObject(objects, "policy docs.q")).toEqual({
      kind: "unknown",
      names: ["policy docs.p", "table docs", "unique index docs"],
    });
  });

  test("list the nearest first, whatever their case and kind", () => {
    const names = ["table users", "table docs", "policy docs.tenant_rule"];
    expect(nearestNames("table Dosc", names)[0]).toBe("table docs");
    expect(nearestNames("tenant", names)[0]).toBe("policy docs.tenant_rule");
    expect(nearestNames("usres", names)[0]).toBe("table users");
    expect(nearestNames("docs", names)[0]).toBe("table docs");
    expect(nearestNames("x", ["table b", "table a"])).toEqual([
      "table a",
      "table b",
    ]);
  });

  test("count every letter that differs, and weigh a shorter match", () => {
    expect(nearestNames("kkkz", ["kkqq", "wkkz"])).toEqual(["wkkz", "kkqq"]);
    expect(nearestNames("abcd", ["abcdef", "abc"])).toEqual(["abc", "abcdef"]);
  });

  test("offer columns last", () => {
    expect(
      objectNames([object("column a.b"), object("table a"), object("enum e")]),
    ).toEqual(["table a", "enum e", "column a.b"]);
  });
});

describe("symbol records of schema objects", () => {
  test("are filed under a migration an entry names", () => {
    expect(isMigrationFile(root, "db/001.sql")).toBe(true);
    expect(isMigrationFile(root, "loose/001.sql")).toBe(false);
    manifest("broken");
    expect(isMigrationFile(root, "db/001.sql")).toBe(false);
    manifest([{ files: ["db/*.sql"], dialect: "postgresql" }]);
  });

  test("belong to a schema by a migration of it, or a gone one its patterns held", () => {
    const asked: string[] = [];
    const held = {
      files: new Set(["db/001.sql", "db/both.sql"]),
      shared: new Set(["db/both.sql", "db/theirs.sql"]),
      held: (file: string) => {
        asked.push(file);
        return !file.startsWith("lite/");
      },
    };
    expect(recordsSchemaFile(root, "db/001.sql", held)).toBe(true);
    // Run by two schemas, a file does not say which one the record is of.
    expect(recordsSchemaFile(root, "db/both.sql", held)).toBe(false);
    expect(asked).toEqual([]);
    expect(recordsSchemaFile(root, "db/000.SQL", held)).toBe(true);
    expect(recordsSchemaFile(root, "lite/000.sql", held)).toBe(false);
    // A file that is there belongs where it is run, and only .sql goes.
    expect(recordsSchemaFile(root, "loose/001.sql", held)).toBe(false);
    expect(recordsSchemaFile(root, "db/000.ts", held)).toBe(false);
    expect(recordsSchemaFile(root, "db/000.sqlite", held)).toBe(false);
    expect(asked).toEqual(["db/000.SQL", "lite/000.sql"]);
  });

  test("lose planned from a retry, and only there", () => {
    const sent = {
      implementedBy: [
        { sourceFile: "./db/001.sql", symbol: "table a", planned: true },
        { sourceFile: "src/a.ts", symbol: "a", planned: true },
        { sourceFile: "db/001.sql", symbol: "table a", planned: false },
        { symbol: "table a", planned: true },
        null,
      ],
      code: [{ file: "db/001.sql", symbol: "table a", planned: true }],
    };
    expect(withoutSchemaPlanned<unknown>(sent, root)).toStrictEqual({
      implementedBy: [
        { sourceFile: "./db/001.sql", symbol: "table a" },
        ...sent.implementedBy.slice(1),
      ],
      code: [{ file: "db/001.sql", symbol: "table a" }],
    });
    const plain = {
      code: [{ file: "../db/001.sql", symbol: "table a", planned: true }],
      implementedBy: "none",
    };
    expect(withoutSchemaPlanned(plain, root)).toBe(plain);
  });

  test("are placed over their whole migration without reading the schema", async () => {
    const [placed, other, prose] = await enrichSymbolCoordinates(
      [
        { id: "A", title: "table a", sourceFile: "db/001.sql" },
        { id: "B", title: "policy a.p", sourceFile: "loose/001.sql" },
        { id: "C", title: "cleanup", sourceFile: "db/001.sql" },
      ],
      root,
    );
    expect(placed).toMatchObject({
      sourceLine: 1,
      sourceColumn: 0,
      sourceEndLine: 2,
      sourceEndColumn: 6,
    });
    expect(other?.coordinateRefreshFailure).toBeDefined();
    // Only a title that starts with an object's kind is one.
    expect(prose?.coordinateRefreshFailure).toBeDefined();
  });

  test("leave a file that is no migration unread", async () => {
    expect(
      await IMPLEMENTED_BY_DEPS.schemaObjects(root, "loose/001.sql"),
    ).toBeUndefined();
    expect(
      await IMPLEMENTED_BY_DEPS.schemaObjects(root, "src/a.ts"),
    ).toBeUndefined();
    expect(
      await IMPLEMENTED_BY_DEPS.schemaObjects(root, "db/001.sql"),
    ).toMatchObject({
      ok: false,
    });
  });
});
