import { expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";

test("runs nothing of the plugin SDK", () => {
  const source = path.resolve(import.meta.dirname, "../src");
  const transpiler = new Bun.Transpiler({ loader: "ts" });
  // What is left of each import once the types are gone.
  const imported = readdirSync(source).flatMap((file) =>
    transpiler
      .scanImports(readFileSync(path.join(source, file), "utf8"))
      .map((found) => found.path),
  );
  expect(imported).toContain("@electric-sql/pglite");
  expect(imported.filter((name) => name.startsWith("@getkibi/"))).toEqual([]);
});
