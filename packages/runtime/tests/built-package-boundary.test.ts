import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { findForbiddenLayerImports } from "../src/layers.js";

const REPO_ROOT = path.resolve(import.meta.dir, "../../..");

function builtModules(dir: string): string[] {
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".js"))
    .map((name) => path.join(dir, name));
}

describe("built @getkibi/runtime and @getkibi/mcp packages", () => {
  test("load nothing from the CLI package", () => {
    const modules = [
      ...builtModules(path.join(REPO_ROOT, "packages/runtime/dist")),
      ...builtModules(path.join(REPO_ROOT, "packages/mcp/dist")),
    ];
    expect(modules).toContain(
      path.join(REPO_ROOT, "packages/runtime/dist/index.js"),
    );
    expect(
      modules.flatMap((file) =>
        findForbiddenLayerImports(
          path.relative(REPO_ROOT, file),
          readFileSync(file, "utf8"),
          ["@getkibi/cli"],
        ),
      ),
    ).toEqual([]);
  });
});
