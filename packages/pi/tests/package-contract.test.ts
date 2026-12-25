import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dir, "..");
const manifest = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8"),
);

describe("the @getkibi/pi package", () => {
  test("is a Pi package that names its extension and skills", () => {
    expect(manifest.name).toBe("@getkibi/pi");
    expect(manifest.keywords).toContain("pi-package");
    expect(manifest.pi).toEqual({
      extensions: ["./dist/index.js"],
      skills: ["./skills"],
    });
    expect(manifest.files).toEqual(
      expect.arrayContaining(["dist", "skills", "README.md", "LICENSE"]),
    );
    expect(manifest.publishConfig).toEqual({ access: "public" });
  });

  test("leaves Pi to the host and depends on the shared hook code", () => {
    expect(manifest.peerDependencies).toEqual({
      "@earendil-works/pi-coding-agent": "*",
    });
    expect(Object.keys(manifest.dependencies)).toEqual(["@getkibi/agent-core"]);
  });

  test("ships every canonical Kibi skill", () => {
    const canonical = path.resolve(root, "../runtime/src/skills");
    const ids = fs
      .readdirSync(canonical, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
    for (const id of ids) {
      const skill = fs.readFileSync(
        path.join(root, "skills", id, "SKILL.md"),
        "utf8",
      );
      expect(skill).toContain(`name: ${id}`);
    }
    expect(
      fs
        .readdirSync(path.join(root, "skills"), { withFileTypes: true })
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort(),
    ).toEqual(ids);
  });
});
