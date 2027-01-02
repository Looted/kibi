import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

const CANONICAL_SVG = "assets/logo.svg";
const CANONICAL_PNG = "packages/vscode/icon.png";

const SVG_COPIES = [
  "packages/antigravity/assets/logo.svg",
  "packages/codex/assets/composer-icon.svg",
  "packages/cursor/assets/logo.svg",
  "packages/vscode/icon.svg",
] as const;

const PNG_COPIES = [
  "packages/claude/.claude-plugin/icon.png",
  "packages/claude/assets/logo.png",
  "packages/codex/assets/logo.png",
] as const;

describe("harness plugin icon assets", () => {
  test("every bundled SVG icon matches canonical assets/logo.svg", () => {
    const canonical = fs.readFileSync(path.join(repoRoot, CANONICAL_SVG));
    expect(canonical.length).toBeGreaterThan(0);
    for (const relPath of SVG_COPIES) {
      const actual = fs.readFileSync(path.join(repoRoot, relPath));
      expect(
        actual.equals(canonical),
        `${relPath} drifted from ${CANONICAL_SVG}`,
      ).toBe(true);
    }
  });

  test("every bundled PNG icon matches canonical packages/vscode/icon.png", () => {
    const canonical = fs.readFileSync(path.join(repoRoot, CANONICAL_PNG));
    expect(canonical.length).toBeGreaterThan(0);
    for (const relPath of PNG_COPIES) {
      const actual = fs.readFileSync(path.join(repoRoot, relPath));
      expect(
        actual.equals(canonical),
        `${relPath} drifted from ${CANONICAL_PNG}`,
      ).toBe(true);
    }
  });

  test("only the ZCode marketplace entry carries an icon, and the canonical PNG exists", () => {
    const read = (...segments: string[]) =>
      JSON.parse(fs.readFileSync(path.join(repoRoot, ...segments), "utf8")) as {
        plugins: Array<{ name: string; icon?: string }>;
      };
    // Claude warns on an unknown `icon` field, so its marketplace omits it.
    for (const plugin of read(".claude-plugin", "marketplace.json").plugins) {
      expect(plugin.icon, plugin.name).toBeUndefined();
    }
    // ZCode reads the icon from the marketplace entry.
    for (const plugin of read("zcode-marketplace.json").plugins) {
      expect(plugin.icon, plugin.name).toBe(
        `https://raw.githubusercontent.com/Looted/kibi/master/${CANONICAL_PNG}`,
      );
    }
    expect(fs.existsSync(path.join(repoRoot, CANONICAL_PNG))).toBe(true);
  });
});
