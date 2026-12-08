import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import {
  loadBundledSkill,
  loadBundledSkillFrom,
  readBundledSkillResource,
  readBundledSkillResourceFrom,
} from "../src/public/skills";

describe("bundled skill parity", () => {
  test("canonical guidance avoids unsupported typed fact values", () => {
    const bundle = loadBundledSkill("kibi-usage");

    expect(bundle.body).not.toContain("value_type: list");
    expect(bundle.body).not.toContain("value_json");
  });

  test("canonical and runtime usage skills preserve scoped guidance and resources", () => {
    const runtimeRoot = resolve(import.meta.dir, "../../runtime/src/skills");
    const canonical = loadBundledSkill("kibi-usage");
    const runtime = loadBundledSkillFrom(runtimeRoot, "kibi-usage");
    const scopedGuidance = [
      "## 1. Search for prior intent",
      "is a question, not a task",
    ];

    expect(runtime.body).toBe(canonical.body);
    expect(runtime.manifest).toEqual(canonical.manifest);
    for (const guidance of scopedGuidance) {
      expect(canonical.body).toContain(guidance);
    }
    for (const resource of canonical.manifest.resources ?? []) {
      expect(
        readBundledSkillResourceFrom(runtimeRoot, "kibi-usage", resource),
      ).toBe(readBundledSkillResource("kibi-usage", resource));
    }
    expect(canonical.manifest.version).toBe("3.3.0");
  });

  test("every bundled skill file matches the runtime source byte for byte", () => {
    const runtimeRoot = resolve(import.meta.dir, "../../runtime/src/skills");
    const cliRoot = resolve(import.meta.dir, "../src/public/skills");
    const listFiles = (root: string): string[] =>
      readdirSync(root, { recursive: true, withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name !== ".canon-hash.json")
        .map((entry) =>
          relative(root, join(entry.parentPath, entry.name))
            .split("\\")
            .join("/"),
        )
        .sort();

    const runtimeFiles = listFiles(runtimeRoot);
    expect(listFiles(cliRoot)).toEqual(runtimeFiles);
    for (const rel of runtimeFiles) {
      expect(readFileSync(join(cliRoot, rel), "utf8")).toBe(
        readFileSync(join(runtimeRoot, rel), "utf8"),
      );
    }
  });
});
