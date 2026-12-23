import { describe, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "../helpers/isolated-env.js";
import { consumerWorkspaceAt, localeEnv, stemPath } from "./workspace.js";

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

  test("a workspace env of localeEnv('unset') reaches every CLI run with no locale variable, whatever the host sets", () => {
    const root = mkdtempSync(path.join(os.tmpdir(), "kibi-locale-env-"));
    const cli = path.join(root, "print-locale.js");
    writeFileSync(
      cli,
      `#!/usr/bin/env node\nconsole.log(JSON.stringify(Object.keys(process.env).filter((k) => /^(LANG|LANGUAGE|LC_)/.test(k)).sort().join(",")));\n`,
    );
    chmodSync(cli, 0o755);
    const saved = { LANG: process.env.LANG, LC_ALL: process.env.LC_ALL };
    process.env.LANG = "en_US.UTF-8";
    process.env.LC_ALL = "C.UTF-8";
    try {
      const ws = consumerWorkspaceAt(root, { cli, env: localeEnv("unset") });
      expect(ws.kibi(["x"]).stdout.trim()).toBe('""');
      expect(ws.text(["x"]).trim()).toBe('""');
      expect(ws.json(["x"]) as unknown).toBe("");
    } finally {
      for (const [key, value] of Object.entries(saved)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
      rmSync(root, { recursive: true, force: true });
    }
  });
});
