import { describe, expect, test } from "bun:test";
import {
  PluginValidationError,
  SCHEMA_OBJECTS_CAPABILITY_ID,
  isCapabilityId,
  validateKibiPlugin,
  validateProjectKibiConfig,
  validateSchemaObjects,
  validateSchemaSnapshotResult,
} from "../src/index.js";

const CONTRACT = "kibi.schema-objects.v1";

const reason = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    expect(error).toBeInstanceOf(PluginValidationError);
    return `${(error as PluginValidationError).code}: ${(error as Error).message}`;
  }
  throw new Error("expected a refusal");
};

describe("the schemaObjects capability", () => {
  const provider = {
    id: " sql ",
    label: "kept on this",
    async snapshot(this: { label: string }): Promise<string> {
      return this.label;
    },
  };

  test("is a known capability and keeps snapshot bound to its provider", async () => {
    expect(SCHEMA_OBJECTS_CAPABILITY_ID).toBe(CONTRACT);
    expect(isCapabilityId(CONTRACT)).toBe(true);
    const valid = validateSchemaObjects(provider);
    expect(valid.id).toBe("sql");
    expect(String(await valid.snapshot({ dialect: "x", files: [] }))).toBe(
      "kept on this",
    );
    const plugin = validateKibiPlugin({
      apiVersion: "kibi.plugin.v1",
      id: "p",
      version: "1.0.0",
      permissions: { network: false, metered: false, secrets: [] },
      capabilities: { schemaObjects: provider },
    });
    expect(plugin.capabilities.schemaObjects?.id).toBe("sql");
  });

  test.each([
    [null, "schemaObjects must expose snapshot()"],
    [[], "schemaObjects must expose snapshot()"],
    [{ id: "a" }, "schemaObjects must expose snapshot()"],
    [
      { snapshot: (): number => 1 },
      "schemaObjects.id must be a non-empty string",
    ],
    [
      { id: "  ", snapshot: (): number => 1 },
      "schemaObjects.id must be a non-empty string",
    ],
  ])("refuses %p", (value, message) => {
    expect(reason(() => validateSchemaObjects(value))).toBe(
      `INVALID_CAPABILITY: ${message}`,
    );
  });

  test("activates only in augment mode", () => {
    const config = (mode: string) => ({
      plugins: [{ package: "a", capabilities: { [CONTRACT]: { mode } } }],
    });
    expect(validateProjectKibiConfig(config("augment")).plugins).toHaveLength(
      1,
    );
    for (const mode of ["replace", "shadow"])
      expect(reason(() => validateProjectKibiConfig(config(mode)))).toBe(
        `INVALID_MODE: ${CONTRACT} supports only mode 'augment'`,
      );
  });
});

describe("a schema snapshot result", () => {
  const object = { name: "table t", definition: "table", file: "m/1.sql" };
  const check = (value: unknown) =>
    validateSchemaSnapshotResult(value, ["m/1.sql"]);
  const ok = (objects: unknown) => ({
    contractVersion: CONTRACT,
    status: "ok",
    objects,
  });
  const refused = (extra: object) => ({
    contractVersion: CONTRACT,
    status: "failed",
    code: "migration",
    message: "boom",
    ...extra,
  });

  test("accepts a result exactly at each limit", () => {
    const longest = { ...object, name: "n".repeat(32_000) };
    expect(() => check(ok([longest]))).not.toThrow();
    const most = Array.from({ length: 200_000 }, (_, index) => ({
      ...object,
      name: `table t${index}`,
    }));
    expect(() => check(ok(most))).not.toThrow();
  });

  test("keeps only the contract's fields", () => {
    expect(check({ ...ok([{ ...object, extra: 1 }]), extra: 2 })).toEqual(
      ok([object]) as never,
    );
    expect(check(refused({ file: "m/1.sql", extra: 1 }))).toEqual(
      refused({ file: "m/1.sql" }) as never,
    );
  });

  test.each(["failed", "unsupported"])(
    "passes on a %s result that names no file, without one",
    (status) => {
      expect(check(refused({ status }))).toStrictEqual(
        refused({ status }) as never,
      );
    },
  );

  test("passes on a failure whose database message is empty", () => {
    const empty = refused({ message: "", file: "m/1.sql" });
    expect(check(empty)).toEqual(empty as never);
    expect(() =>
      check(refused({ message: "m".repeat(1_000_000) })),
    ).not.toThrow();
  });

  test("takes a function named by sixty arguments", () => {
    const named = Array.from(
      { length: 60 },
      (_, index) => `a_rather_descriptive_parameter_${index} text`,
    ).join(", ");
    const long = { ...object, name: `function f(${named})` };
    expect(() => check(ok([long]))).not.toThrow();
  });

  const table = { schema: "public", name: "t" };
  const column = {
    kind: "column",
    table,
    column: "c",
    nullable: true,
    hasDefault: false,
  };
  const key = {
    kind: "foreignKey",
    table,
    columns: ["a", "b"],
    target: { schema: "app", name: "u" },
    targetColumns: ["x", "y"],
    onDelete: "cascade",
  };
  const shaped = (shape: unknown) => ok([{ ...object, shape }]);

  test("keeps the data of a table, column and foreign key", () => {
    const limited = { ...key, onDelete: "set null", onDeleteColumns: ["b"] };
    for (const shape of [{ kind: "table", table }, column, key, limited])
      expect(check(shaped(shape))).toStrictEqual(shaped(shape) as never);
    const extra = { ...table, extra: 1 };
    expect(
      check(shaped({ kind: "table", table: extra, extra: 1 })),
    ).toStrictEqual(shaped({ kind: "table", table }) as never);
  });

  test.each([
    [3, " must be an object"],
    [{ kind: "table" }, ": table must name a schema and a table"],
    [
      { kind: "table", table: { name: "t" } },
      ": table schema must be a non-empty string of at most 32000 characters",
    ],
    [
      { kind: "table", table: { schema: "s" } },
      ": table name must be a non-empty string of at most 32000 characters",
    ],
    [
      { ...column, column: "" },
      ": column must be a non-empty string of at most 32000 characters",
    ],
    [{ ...column, nullable: 1 }, ": nullable must be a boolean"],
    [{ ...column, hasDefault: undefined }, ": hasDefault must be a boolean"],
    [{ ...key, kind: "view" }, ": kind must be table, column or foreignKey"],
    [
      { ...key, columns: [] },
      ": columns must be a non-empty array of column names",
    ],
    [
      { ...key, targetColumns: "x" },
      ": targetColumns must be a non-empty array of column names",
    ],
    [
      { ...key, columns: ["a", 3] },
      ": columns entry must be a non-empty string of at most 32000 characters",
    ],
    [
      { ...key, targetColumns: ["x"] },
      ": columns and targetColumns must pair up",
    ],
    [{ ...key, target: null }, ": target must name a schema and a table"],
    [
      { ...key, onDelete: "nothing" },
      ": onDelete must be one of no action, restrict, cascade, set null, set default",
    ],
    [
      { ...key, onDeleteColumns: [] },
      ": onDeleteColumns must be a non-empty array of column names",
    ],
  ])("refuses a malformed shape (%#)", (shape, message) => {
    expect(reason(() => check(shaped(shape)))).toBe(
      `INVALID_CAPABILITY_RESULT: shape of table t${message}`,
    );
  });

  test.each([
    [null, "a schema snapshot must be an object"],
    [{ status: "ok" }, `contractVersion must be ${CONTRACT}`],
    [ok(3), "objects must be an array of at most 200000 objects"],
    [
      ok(Array(200_001).fill(object)),
      "objects must be an array of at most 200000 objects",
    ],
    [ok([3]), "objects must be objects"],
    [
      ok([{ ...object, name: "" }]),
      "object name must be a non-empty string of at most 32000 characters",
    ],
    [
      ok([{ ...object, name: "n".repeat(32_001) }]),
      "object name must be a non-empty string of at most 32000 characters",
    ],
    [ok([object, object]), "object table t is listed twice"],
    [
      ok([{ ...object, definition: 3 }]),
      "definition must be a non-empty string of at most 1000000 characters",
    ],
    [
      ok([{ ...object, file: "other.sql" }]),
      "object table t names a file that was not passed",
    ],
    [
      ok([{ ...object, file: 3 }]),
      "object table t names a file that was not passed",
    ],
    [refused({ status: "maybe" }), "status must be ok, unsupported or failed"],
    [
      refused({ code: "" }),
      "code must be a non-empty string of at most 32000 characters",
    ],
    [
      refused({ message: 1 }),
      "message must be a string of at most 1000000 characters",
    ],
    [
      refused({ message: "m".repeat(1_000_001) }),
      "message must be a string of at most 1000000 characters",
    ],
    [
      refused({ file: "other.sql" }),
      "a refusal names a file that was not passed",
    ],
    [refused({ file: 3 }), "a refusal names a file that was not passed"],
  ])("refuses a malformed result (%#)", (value, message) => {
    expect(reason(() => check(value))).toBe(
      `INVALID_CAPABILITY_RESULT: ${message}`,
    );
  });
});

describe("package.json kibi.schemas", () => {
  const schema = {
    files: ["db/*.sql"],
    dialect: "postgresql" as const,
  };
  const read = (schemas: unknown) =>
    validateProjectKibiConfig({ schemas }).schemas;

  test("is read with or without plugins", () => {
    const full = {
      ...schema,
      extensions: ["vector"],
      exclude: ["db/*.down.sql"],
    };
    const sqlite = { ...schema, dialect: "sqlite" as const };
    expect(read([schema, full, sqlite])).toStrictEqual([schema, full, sqlite]);
    expect(validateProjectKibiConfig({}).schemas).toBeUndefined();
    expect(
      validateProjectKibiConfig({ schemas: [schema], plugins: [] }).schemas,
    ).toEqual([schema]);
  });

  test.each([
    [{}, "kibi.schemas must be an array"],
    [[1], "kibi.schemas[0] must be an object"],
    [
      [{ ...schema, file: [] }],
      "kibi.schemas[0].file is not a schema setting; use files, dialect, extensions or exclude",
    ],
    [
      [{ dialect: "postgresql" }],
      "kibi.schemas[0].files must be an array of gitignore-style globs",
    ],
    [[{ ...schema, files: [] }], "kibi.schemas[0].files must name a glob"],
    [
      [{ ...schema, extensions: "vector" }],
      "kibi.schemas[0].extensions must be an array of extension names",
    ],
    [
      [{ ...schema, exclude: "x" }],
      "kibi.schemas[0].exclude must be an array of gitignore-style globs",
    ],
  ])("refuses %p", (schemas, message) => {
    expect(reason(() => read(schemas))).toBe(
      `INVALID_PROJECT_CONFIG: ${message}`,
    );
  });

  test.each([
    "/abs/*.sql",
    "!db/1.sql",
    "db\\*.sql",
    "../x/*.sql",
    "db/../../x/*.sql",
    "db/..",
    "C:/x/*.sql",
  ])("refuses the glob %s", (glob) => {
    for (const key of ["files", "exclude"])
      expect(reason(() => read([{ ...schema, [key]: [glob] }]))).toContain(
        `kibi.schemas[0].${key}[0] must be a glob relative to the repository root`,
      );
  });

  test.each([undefined, "", "postgres", "mysql", "SQLite", 3])(
    "refuses the dialect %p",
    (dialect) => {
      expect(reason(() => read([{ ...schema, dialect }]))).toBe(
        'INVALID_PROJECT_CONFIG: kibi.schemas[0].dialect must be "postgresql" or "sqlite", the ones Kibi reads; SQL proofs are refused on MySQL',
      );
    },
  );

  test("takes dots that leave no directory", () => {
    const files = ["db/..schema/*.sql", "db/v1../*.sql", "db/a:b.sql"];
    expect(read([{ ...schema, files }])?.[0]?.files).toEqual(files);
  });

  test("refuses blank names", () => {
    for (const bad of [
      { ...schema, files: [""] },
      { ...schema, extensions: [""] },
      { ...schema, files: [3] },
    ])
      expect(reason(() => read([bad]))).toContain(
        "INVALID_PROJECT_CONFIG: kibi.schemas[0].",
      );
  });
});
