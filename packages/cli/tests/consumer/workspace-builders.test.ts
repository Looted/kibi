import { describe, expect, test } from "bun:test";
import path from "node:path";
import { spawnSync } from "../helpers/isolated-env.js";
import { localeEnv, stemPath } from "./workspace.js";

describe("consumer workspace dimension builders", () => {
  test("stemPath names a document by id, lowercase, slug or in a sub-folder", () => {
    const id = "REQ-canvas-open";
    expect(stemPath("requirements", id)).toBe(
      ".kb/requirements/REQ-canvas-open.md",
    );
    expect(stemPath("requirements", id, "lowercase")).toBe(
      ".kb/requirements/req-canvas-open.md",
    );
    expect(stemPath("requirements", id, "slug")).toBe(
      ".kb/requirements/canvas-open-notes.md",
    );
    expect(stemPath("requirements", id, "nested")).toBe(
      ".kb/requirements/team/requirements-group/REQ-canvas-open.md",
    );
    // No point keeps the id as a stem except the conventional one and the
    // sub-folder, so each of them is a distinct file name.
    const stems = (["id", "lowercase", "slug"] as const).map((style) =>
      path.basename(stemPath("facts", "FACT-a-b", style), ".md"),
    );
    expect(new Set(stems).size).toBe(3);
  });

  test("localeEnv unsets every locale variable or pins LC_ALL", () => {
    for (const key of [
      "LANG",
      "LANGUAGE",
      "LC_ALL",
      "LC_CTYPE",
      "LC_COLLATE",
    ]) {
      expect(localeEnv("unset")).toHaveProperty(key, undefined);
    }
    expect(localeEnv("c").LC_ALL).toBe("C");
    expect(localeEnv("utf8").LC_ALL).toBe("C.UTF-8");
    expect(localeEnv("utf8").LANG).toBeUndefined();
  });

  test("KIBI_CONSUMER_CLI selects the CLI the workspace spawns", () => {
    const cliOf = (env: NodeJS.ProcessEnv) =>
      spawnSync(
        "bun",
        [
          "-e",
          `import("${path.resolve(import.meta.dir, "workspace.ts")}").then((m) => console.log(m.KIBI_CLI))`,
        ],
        { encoding: "utf8", env },
      ).stdout.trim();
    expect(cliOf({ KIBI_CONSUMER_CLI: "/opt/other/bin/kibi" })).toBe(
      "/opt/other/bin/kibi",
    );
    expect(cliOf({ KIBI_CONSUMER_CLI: "" })).toBe(
      path.resolve(import.meta.dir, "../../bin/kibi"),
    );
    expect(cliOf({ KIBI_CONSUMER_CLI: undefined })).toBe(
      path.resolve(import.meta.dir, "../../bin/kibi"),
    );
  });
});
