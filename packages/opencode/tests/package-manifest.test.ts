import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const manifest = JSON.parse(
  fs.readFileSync(path.join(import.meta.dir, "..", "package.json"), "utf8"),
) as {
  dependencies: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  engines: { node: string };
};

describe("the plugin's install-time dependencies", () => {
  test("no hard dependency pulls in the TUI toolkit, which needs a newer Node than the plugin", () => {
    // `@opentui/core` (and `@opentui/solid`, which depends on it) declare
    // node >=26.4, so a hard dependency makes `npm install` warn EBADENGINE
    // on every Node version this package supports (>=22). The server entry
    // never imports it; only `dist/tui.js` does, inside OpenCode.
    expect(manifest.engines.node).toBe(">=22");
    expect(Object.keys(manifest.dependencies)).not.toContain("@opentui/core");
    expect(Object.keys(manifest.dependencies)).not.toContain("@opentui/solid");
    expect(Object.keys(manifest.optionalDependencies ?? {})).toContain(
      "@opentui/core",
    );
  });

  test("the server entry does not import the TUI toolkit", () => {
    const entry = fs.readFileSync(
      path.join(import.meta.dir, "..", "src", "index.ts"),
      "utf8",
    );
    expect(entry).not.toContain("@opentui");
    const plugin = fs.readFileSync(
      path.join(import.meta.dir, "..", "src", "plugin.ts"),
      "utf8",
    );
    expect(plugin).not.toContain("@opentui");
  });
});
