import { describe, expect, test } from "bun:test";
import { orderConflict } from "../src/order.js";

const files = (paths: string[], tool?: string) =>
  paths.map((path) => ({ path, content: "", tool }));

describe("the order goose, sql-migrate and golang-migrate run files in", () => {
  test.each([
    ["goose", ["m/02_b.sql", "m/10_c.sql"]],
    ["goose", ["a/2_x.sql", "b/1_y.sql"]],
    ["goose", ["m/seed.sql", "m/zz.sql"]],
    ["sql-migrate", ["m/1_a.sql", "m/1_b.sql"]],
    [undefined, ["m/10_c.sql", "m/2_b.sql"]],
    [undefined, ["m/000002_b.up.sql", "m/000010_c.up.sql"]],
    [undefined, ["m/1_a.down.sql", "m/2_b.up.sql"]],
    [undefined, ["m/a.down.sql.txt", "m/a.up.sql.txt"]],
    [undefined, ["m/10_c.up.sql", "m/v2_b.up.sql"]],
    [undefined, ["m/001.do.sql", "m/002.undo.b.sql"]],
    [undefined, ["a/001.do.x.sql", "b/001.undo.x.sql"]],
    [undefined, ["m/1.redo.sql", "m/1.undo.sql"]],
    [undefined, ["m/a1.do.sql", "m/a1.undo.sql"]],
    [undefined, ["m/1.do.sql", "m/1.undo.sql.bak"]],
  ])("%s: %j runs as given", (tool, paths) => {
    expect(orderConflict(files(paths, tool))).toBeUndefined();
  });

  test.each([
    [
      "goose",
      ["m/10_c.sql", "m/2_b.sql"],
      "goose runs 2_b.sql before 10_c.sql",
    ],
    ["sql-migrate", ["m/10_c.sql", "m/2_b.sql"], "sql-migrate runs 2_b.sql"],
    [undefined, ["m/10_c.up.sql", "m/2_b.up.sql"], "golang-migrate runs 2_b"],
    ["sql-migrate", ["m/1_b.sql", "m/1_a.sql"], "sql-migrate runs 1_a.sql"],
    ["goose", ["m/1_a.sql", "m/01_b.sql"], "goose rejects two migrations"],
    [undefined, ["1_a.up.sql", "1_b.up.sql"], "golang-migrate rejects two"],
    [undefined, ["m/1_a.up.sql", "m/1_a.down.sql"], "kibi.schemas exclude"],
    [undefined, ["m/001.do.x.sql", "m/001.undo.x.sql"], "undo migration"],
    [undefined, ["m/001.do.sql", "m/1.undo.other.sql"], "undo migration"],
    [
      undefined,
      ["m/10.do.b.sql", "m/2.do.c.sql"],
      "postgrator runs 2.do.c.sql",
    ],
  ])("%s: %j is refused", (tool, paths, message) => {
    expect(orderConflict(files(paths, tool))).toEqual({
      path: paths[1] as string,
      message: expect.stringContaining(message),
    });
  });

  test.each([
    [["m/10_c.sql", "m/2_b.sql"]],
    [["m/1_a.sql", "n/0_z.sql", "m/2_b.sql"]],
  ])("dbmate: %j runs in name order", (paths) => {
    expect(orderConflict(files(paths, "dbmate"))).toBeUndefined();
  });

  test("dbmate: an order its names do not give is refused", () => {
    expect(orderConflict(files(["m/2_b.sql", "m/10_c.sql"], "dbmate"))).toEqual(
      {
        path: "m/10_c.sql",
        message:
          "dbmate runs 10_c.sql before 2_b.sql, but here it runs after it; pad the numbers to one width",
      },
    );
    expect(
      orderConflict(files(["m/a.sql", "m/a.sql.sql", "m/0.sql"], "dbmate"))
        ?.path,
    ).toBe("m/0.sql");
  });
});
