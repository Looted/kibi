import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const manifest = JSON.parse(
  fs.readFileSync(path.join(import.meta.dir, "..", "package.json"), "utf8"),
) as {
  dependencies: Record<string, string>;
  optionalDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  engines: { node: string };
};

describe("the plugin's install-time dependencies", () => {
  test("no hard dependency pulls in the TUI toolkit, which needs a newer Node than the plugin", () => {
    // `@opentui/core` (and `@opentui/solid`, which depends on it) declare
    // node >=26.4, so a hard dependency makes `npm install` warn EBADENGINE
    // on every Node version this package supports (>=22), and installing it
    // under pnpm or Yarn reports its own unmet peers. The server entry never
    // imports it; only `dist/tui.js` does, inside OpenCode, which provides it.
    // It is therefore an optional peer: nothing is installed or warned about.
    expect(manifest.engines.node).toBe(">=22");
    expect(Object.keys(manifest.dependencies)).not.toContain("@opentui/core");
    expect(Object.keys(manifest.dependencies)).not.toContain("@opentui/solid");
    expect(Object.keys(manifest.optionalDependencies ?? {})).not.toContain(
      "@opentui/core",
    );
    expect(manifest.peerDependencies?.["@opentui/core"]).toBeDefined();
    expect(manifest.peerDependenciesMeta?.["@opentui/core"]?.optional).toBe(
      true,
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
