import { describe, expect, test } from "bun:test";
import { flywayConflict } from "../src/flyway.js";

const conflict = (paths: string[], content = "") =>
  flywayConflict(paths.map((path) => ({ path, content })));

describe("Flyway names", () => {
  test.each([
    [["db/V1__a.sql", "db/V2__b.sql", "db/V3__c.sql"]],
    [["db/V01__a.sql", "db/V02__b.sql", "db/V10__c.sql"]],
    [["db/V1_1__a.sql", "db/V1_2__b.sql", "db/V2__c.sql"]],
    [["a/V1__x.sql", "z/R__Alpha.sql", "z/R__beta.sql"]],
    [["000_stubs.sql", "V1__a.sql", "V2__b.sql"]],
    // Numeric prefixes are not Flyway's: these run in path order.
    [["202410181114246_x/migration.sql", "20241018121846_y/migration.sql"]],
    [["10_b.sql", "2_a.sql"]],
    [["U1__a.sql"]],
    [["v10__lower.sql", "v2__lower.sql", "V__none.sql", "R_one.sql"]],
    // Flyway's prefixes start the name.
    [["XV10__a.sql", "XV2__b.sql"]],
    [["AR__x.sql", "V1__a.sql"]],
    [["AU1__x.sql", "V1__a.sql"]],
    [["V1.0.2__b.sql", "V1.1__a.sql"]],
    // A baseline with only the versions above it.
    [["B2__base.sql", "V3__a.sql", "V4__b.sql", "R__v.sql"]],
    [["B2__base.sql"]],
    [["B2__base.sql", "notes.sql", "XV1__a.sql"]],
    [["B__none.sql", "XB1__a.sql", "B1_a.sql", "V1__a.sql"]],
    // The suffix is read whatever its case.
    [["R__a.SQL", "R__a_b.sql"]],
  ])("%p runs in path order", (paths) => {
    expect(conflict(paths)).toBeUndefined();
  });

  test.each([
    [
      ["db/V10__b.sql", "db/V2__a.sql"],
      "db/V10__b.sql",
      "V2__a.sql before V10__b.sql",
    ],
    [
      ["V1.10__b.sql", "V1.9__a.sql"],
      "V1.10__b.sql",
      "V1.9__a.sql before V1.10__b.sql",
    ],
    [
      ["V1__a.sql", "V1_2__c.sql", "V1_1__b.sql"],
      "V1_2__c.sql",
      "V1_1__b.sql before V1_2__c.sql",
    ],
    [
      ["db/R__views.sql", "db/V1__a.sql"],
      "db/R__views.sql",
      "V1__a.sql before R__views.sql",
    ],
    [
      ["a/R__b_b.sql", "b/R__a_a.sql"],
      "a/R__b_b.sql",
      "R__a_a.sql before R__b_b.sql",
    ],
    [
      ["V99999999999999999999__b.sql", "V9__a.sql"],
      "V99999999999999999999__b.sql",
      "V9__a.sql before",
    ],
    [
      ["V1.1__b.sql", "V1__a.sql"],
      "V1.1__b.sql",
      "V1__a.sql before V1.1__b.sql",
    ],
    [
      ["V1.0.1__b.sql", "V1.0.0__a.sql"],
      "V1.0.1__b.sql",
      "V1.0.0__a.sql before",
    ],
    [
      ["R__a-b.sql", "R__a_b.sql"],
      "R__a-b.sql",
      "R__a_b.sql before R__a-b.sql",
    ],
    [["a/R__z", "b/V1__a.sql"], "a/R__z", "V1__a.sql before R__z"],
    [
      ["V3__a.sql", "V1__b.sql", "V2__c.sql", "V0__d.sql"],
      "V3__a.sql",
      "V1__b.sql before V3__a.sql",
    ],
    [["V10__b.sql", "V1__a.sql"], "V10__b.sql", "V1__a.sql before V10__b.sql"],
  ])("%p is refused", (paths, path, order) => {
    expect(conflict(paths)).toEqual({
      path,
      message: expect.stringContaining(`Flyway runs ${order}`),
    });
  });

  test.each(["U12__a.sql", "U1.23__a.sql", "U1_2__a.sql"])(
    "%s is an undo migration",
    (undo) => {
      expect(conflict([undo, "V1__a.sql"])?.path).toBe(undo);
    },
  );

  test.each([
    [["B2__base.sql", "V1__a.sql", "V3__c.sql"], "V1__a.sql", "B2__base.sql"],
    [["B2__base.sql", "V2__a.sql"], "V2__a.sql", "B2__base.sql"],
    [["B1__old.sql", "B2__new.sql"], "B1__old.sql", "B2__new.sql"],
    [["a/B2__new.sql", "b/B1__old.sql"], "b/B1__old.sql", "B2__new.sql"],
    [["a/B2__x.sql", "b/B2__y.sql"], "b/B2__y.sql", "B2__x.sql"],
    [["a/B2__x.sql", "b/B2__x.sql"], "b/B2__x.sql", "B2__x.sql"],
    [["B1.2__base.sql", "V1_1__a.sql"], "V1_1__a.sql", "B1.2__base.sql"],
    [["B12__base.sql", "V3__a.sql"], "V3__a.sql", "B12__base.sql"],
    [["B__none.sql", "B2__base.sql", "V1__a.sql"], "V1__a.sql", "B2__base.sql"],
  ])("%p runs what Flyway skips", (paths, path, baseline) => {
    expect(conflict(paths)).toEqual({
      path,
      message: `Flyway starts a new database at ${baseline} and does not run ${path.replace(/.*\//, "")}; leave one of them out with exclude`,
    });
  });

  test("a baseline runs before the versions above it", () => {
    expect(conflict(["V3__a.sql", "z/B2__base.sql"])?.message).toContain(
      "Flyway runs B2__base.sql before V3__a.sql",
    );
  });

  test("an undo migration beside versions is refused", () => {
    expect(conflict(["U1__a.sql", "V1__a.sql"])).toEqual({
      path: "U1__a.sql",
      message:
        "Flyway does not run an undo migration on the way up; leave it out with exclude",
    });
  });

  test.each([
    "beforeClean",
    "afterClean",
    "afterCleanError",
    "beforeMigrate",
    "beforeEachMigrate",
    "beforeEachMigrateStatement",
    "afterEachMigrateStatement",
    "afterEachMigrateStatementError",
    "afterEachMigrate",
    "afterEachMigrateError",
    "beforeRepeatables",
    "afterVersioned",
    "afterMigrateApplied",
    "afterMigrate",
    "afterMigrateError",
    "beforeUndo",
    "beforeEachUndo",
    "beforeEachUndoStatement",
    "afterEachUndoStatement",
    "afterEachUndoStatementError",
    "afterEachUndo",
    "afterEachUndoError",
    "afterUndo",
    "afterUndoError",
    "beforeValidate",
    "afterValidate",
    "afterValidateError",
    "beforeBaseline",
    "afterBaseline",
    "afterBaselineError",
    "beforeRepair",
    "afterRepair",
    "afterRepairError",
    "beforeInfo",
    "afterInfo",
    "afterInfoError",
    "afterMigrateOperationFinish",
    "afterInfoOperationFinish",
    "afterCleanOperationFinish",
    "afterValidateOperationFinish",
    "afterUndoOperationFinish",
    "afterRepairOperationFinish",
    "afterBaselineOperationFinish",
    "afterReportGenerated",
    "createSchema",
    "beforeCreateSchema",
    "beforeConnect",
    "afterConnect",
  ])("the callback %s is refused beside Flyway names", (event) => {
    for (const name of [`${event}.sql`, `${event}__x.SQL`])
      expect(conflict(["db/V1__a.sql", `db/${name}`])).toEqual({
        path: `db/${name}`,
        message: `Flyway runs ${name} as a callback, not as a migration in path order; leave it out with kibi.schemas exclude`,
      });
  });

  test.each(["R__v.sql", "B1__b.sql", "U1__u.sql"])(
    "a callback beside %s is refused",
    (name) => {
      expect(conflict(["afterMigrate.sql", name])?.path).toBe(
        "afterMigrate.sql",
      );
    },
  );

  test.each([
    // Without Flyway names a callback's name is an ordinary file's.
    [["001_a.sql", "afterMigrate.sql"]],
    // Names Flyway does not take as callbacks.
    [["V1__a.sql", "XafterMigrate.sql"]],
    [["V1__a.sql", "afterMigrateX.sql"]],
    [["V1__a.sql", "afterMigrate_x.sql"]],
    [["V1__a.sql", "aftermigrate.sql"]],
    [["V1__a.sql", "afterMigrate.sql.bak"]],
    [["V1__a.sql", "afterMigrate.txt"]],
  ])("%p has no callback", (paths) => {
    expect(conflict(paths)).toBeUndefined();
  });

  test.each([
    [["db/V1__a.sql", "db/V1__b.sql"], "V1__a.sql and V1__b.sql"],
    [["db/V1__b.sql", "db/V1.0__a.sql"], "V1__b.sql and V1.0__a.sql"],
    [["a/R__x.sql", "b/R__x.sql"], "R__x.sql and R__x.sql"],
  ])("%p holds one migration twice", (paths, both) => {
    expect(conflict(paths)).toEqual({
      path: paths[1] as string,
      message: `Flyway finds ${both} to be the same migration and runs neither`,
    });
  });

  test.each([
    "'${flyway:database}'",
    "'${environment}'",
    "${schema}.t",
    "$$ ${x} $$",
  ])("%s is a placeholder Flyway replaces", (text) => {
    expect(conflict(["V1__a.sql"], `select ${text};`)?.message).toContain(
      "Flyway replaces ${",
    );
  });

  test("a placeholder before a comment is still found", () => {
    expect(conflict(["V1__a.sql"], "select '${a}'; -- why")?.path).toBe(
      "V1__a.sql",
    );
  });

  test("a placeholder in a comment, or outside a Flyway set, is left alone", () => {
    const comments = "-- ${a}\nselect 1; /* ${b} */";
    expect(conflict(["V1__a.sql"], comments)).toBeUndefined();
    expect(conflict(["1.sql"], "select '${a}';")).toBeUndefined();
  });
});
