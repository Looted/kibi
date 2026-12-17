import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

type Marketplace = { plugins: Array<{ name: string; source: string }> };

const marketplace = JSON.parse(
  fs.readFileSync(
    path.join(repoRoot, ".claude-plugin", "marketplace.json"),
    "utf8",
  ),
) as Marketplace;

/**
 * The Claude desktop app syncs marketplaces through claude.ai, which refuses
 * plugins that ship files in `bin/` and skips entries without a Claude
 * manifest.
 */
describe("Claude marketplace distribution contract", () => {
  test("lists at least one plugin", () => {
    expect(marketplace.plugins.length).toBeGreaterThan(0);
  });

  test("every listed plugin source has .claude-plugin/plugin.json", () => {
    for (const plugin of marketplace.plugins) {
      expect(
        fs.existsSync(
          path.join(repoRoot, plugin.source, ".claude-plugin", "plugin.json"),
        ),
        `${plugin.name} (${plugin.source}) has no .claude-plugin/plugin.json`,
      ).toBe(true);
    }
  });

  test("no listed plugin has a tracked bin/ directory", () => {
    for (const plugin of marketplace.plugins) {
      const tracked = spawnSync(
        "git",
        ["ls-files", "--", path.posix.join(plugin.source, "bin")],
        { cwd: repoRoot, encoding: "utf8" },
      );
      expect(tracked.status, tracked.stderr).toBe(0);
      expect(
        tracked.stdout.trim(),
        `${plugin.name} tracks files under bin/, which claude.ai refuses`,
      ).toBe("");
    }
  });
});
