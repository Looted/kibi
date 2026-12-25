import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { parse } from "yaml";

const packageRoot = path.resolve(import.meta.dir, "..");
const manifest = JSON.parse(
  fs.readFileSync(path.join(packageRoot, "package.json"), "utf8"),
);

describe("@getkibi/dsh package", () => {
  test("is a dsh bundle whose patch adds its own plugin row", () => {
    expect(manifest.dsh.bundle.patch).toBe("./cordis.patch.yml");
    const patch = parse(
      fs.readFileSync(path.join(packageRoot, "cordis.patch.yml"), "utf8"),
    );
    expect(patch).toEqual([{ insert: [{ id: "kibi", name: manifest.name }] }]);
  });

  test("ships what the patch and the plugin need", () => {
    expect(manifest.files).toEqual([
      "dist",
      "skills",
      "cordis.patch.yml",
      "README.md",
      "CHANGELOG.md",
      "LICENSE",
      "!dist/**/*.tsbuildinfo",
    ]);
    expect(manifest.dependencies["@getkibi/agent-core"]).toBeDefined();
  });

  test("states the dsh releases it was built against", () => {
    expect(manifest.engines.dsh).toBe(">=0.3.0-rc.4 <0.5.0");
    for (const [name, range] of Object.entries(manifest.peerDependencies)) {
      expect(name).toStartWith("@deepseek-ai/dsh-");
      expect(range).toBe(manifest.engines.dsh);
    }
  });
});
