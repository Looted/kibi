import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const packageRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const repoRoot = path.resolve(packageRoot, "..", "..");

/**
 * ZCode (verified against the 4.2.1 client) resolves a marketplace added by
 * GitHub repository, git URL or directory by reading
 * `.claude-plugin/marketplace.json` before a root `marketplace.json`, so the
 * Kibi repository's Claude marketplace would shadow a root ZCode manifest. The
 * ZCode marketplace is therefore a separate `zcode-marketplace.json`, added to
 * ZCode by its raw URL (a `url` source) or as a local file, and its plugin
 * entry names the plugin directory with an object source because a marketplace
 * added by URL has no checkout to resolve a relative path against. The
 * `.claude-plugin/` marketplace is Claude-only and must not list kibi-zcode.
 */
describe("kibi-zcode ZCode marketplace", () => {
  const marketplacePath = path.join(repoRoot, "zcode-marketplace.json");
  const claudeMarketplacePath = path.join(
    repoRoot,
    ".claude-plugin",
    "marketplace.json",
  );

  test("defines the repo marketplace with the kibi-zcode plugin", () => {
    const raw = fs.readFileSync(marketplacePath, "utf8");
    const marketplace = JSON.parse(raw) as {
      name?: string;
      description?: string;
      plugins?: Array<{
        name?: string;
        source?: { source?: string; repo?: string; path?: string };
        description?: string;
        category?: string;
      }>;
    };

    expect(marketplace.name).toBe("kibi");
    expect(typeof marketplace.description).toBe("string");

    const plugin = marketplace.plugins?.find(
      (entry) => entry.name === "kibi-zcode",
    );
    expect(plugin).toBeTruthy();
    expect(plugin?.source).toEqual({
      source: "github",
      repo: "Looted/kibi",
      path: "packages/zcode",
    });
    expect(plugin?.category).toBe("Productivity");
    expect(plugin?.description).toEqual(expect.stringContaining("Kibi"));
  });

  test("lists only kibi-zcode, and the Claude marketplace does not list it", () => {
    const zcode = JSON.parse(fs.readFileSync(marketplacePath, "utf8")) as {
      owner?: { name?: string };
      plugins: Array<{ name: string; icon?: string }>;
    };
    expect(zcode.owner?.name).toBeTruthy();
    expect(zcode.plugins.map((entry) => entry.name)).toEqual(["kibi-zcode"]);
    expect(zcode.plugins[0]?.icon).toBe(
      "https://raw.githubusercontent.com/Looted/kibi/master/packages/vscode/icon.png",
    );

    const claude = JSON.parse(
      fs.readFileSync(claudeMarketplacePath, "utf8"),
    ) as { plugins: Array<{ name: string }> };
    expect(claude.plugins.map((entry) => entry.name)).not.toContain(
      "kibi-zcode",
    );
  });

  test("a root marketplace.json does not exist to be shadowed or confused", () => {
    expect(fs.existsSync(path.join(repoRoot, "marketplace.json"))).toBe(false);
  });

  test("marketplace has no unsupported npm/pip source kinds", () => {
    const raw = fs.readFileSync(marketplacePath, "utf8");
    expect(raw).not.toContain('"npm"');
    expect(raw).not.toContain('"pip"');
  });

  test("the referenced plugin directory carries a complete plugin payload", () => {
    for (const required of [
      path.join(".zcode-plugin", "plugin.json"),
      path.join("hooks", "hooks.json"),
      path.join("bin", "mcp-launcher.cjs"),
      path.join("commands", "kibi-bootstrap.md"),
      path.join("commands", "kibi-signoff.md"),
      "skills",
    ]) {
      expect(
        fs.existsSync(path.join(packageRoot, required)),
        `plugin payload missing ${required}`,
      ).toBe(true);
    }
  });
});
