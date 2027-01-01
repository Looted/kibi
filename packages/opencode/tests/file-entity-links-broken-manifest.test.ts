import { afterEach, describe, expect, test } from "bun:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getFileLinkedEntityIds } from "../src/file-entity-links.js";
import { resetClient, setClient } from "../src/logger.js";

const dirs: string[] = [];
afterEach(() => {
  resetClient();
  for (const dir of dirs.splice(0))
    fs.rmSync(dir, { recursive: true, force: true });
});

describe("a symbols.yaml with a YAML error", () => {
  test("is still read where it can be, and warned about once", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "kibi-broken-yaml-"));
    dirs.push(root);
    fs.mkdirSync(path.join(root, ".kb"));
    fs.writeFileSync(
      path.join(root, ".kb", "symbols.yaml"),
      [
        "symbols:",
        "  - id: SYM-ok",
        "    sourceFile: src/a.ts",
        "    relationships:",
        "      - type: implements",
        "        target: REQ-ok",
        "  - id: SYM-broken",
        '    title: "never closed',
        "    sourceFile: src/b.ts",
        "",
      ].join("\n"),
    );
    const warnings: string[] = [];
    const errors: unknown[] = [];
    setClient({
      app: {
        log: async (payload) => {
          const body = payload.body as {
            level: string;
            message: string;
            error?: unknown;
          };
          if (body.level !== "warn") return;
          warnings.push(body.message);
          errors.push(body.error);
        },
      },
    });

    for (let call = 0; call < 2; call += 1) {
      expect(getFileLinkedEntityIds(root, "src/a.ts")).toEqual({
        ids: ["REQ-ok"],
        source: "symbols",
      });
    }
    expect(warnings).toEqual([expect.stringContaining("has a YAML error")]);
    expect(errors).toEqual([expect.any(String)]);
  });
});
