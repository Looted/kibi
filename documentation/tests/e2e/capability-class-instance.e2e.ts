/*
 * E2E: a project-local plugin that exports its capability as a class instance
 * is loaded from node_modules, validated, and called by the host.
 *
 * REQ-every-capability-method-validated-plugin-run: every capability method of
 * a validated plugin runs with the exported capability object as `this`.
 *
 * Run via `bun run documentation/tests/e2e/capability-class-instance.e2e.ts`.
 */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadPluginPackage } from "../../../packages/cli/src/plugins/index.ts";

const root = mkdtempSync(join(tmpdir(), "kibi-e2e-class-capability-"));
try {
  const pluginRoot = join(root, "node_modules", "example-class-plugin");
  mkdirSync(pluginRoot, { recursive: true });
  writeFileSync(
    join(root, "package.json"),
    JSON.stringify({
      name: "consumer",
      dependencies: { "example-class-plugin": "1.0.0" },
    }),
  );
  writeFileSync(
    join(pluginRoot, "package.json"),
    JSON.stringify({
      name: "example-class-plugin",
      version: "1.0.0",
      type: "module",
      main: "index.js",
    }),
  );
  writeFileSync(
    join(pluginRoot, "index.js"),
    `class Extractor {
  id = "example.extractor";
  #extension = ".ts";
  supports(input) {
    return input.filePath.endsWith(this.#extension);
  }
  analyze() {
    return { symbols: [], extension: this.#extension };
  }
}
export const kibiPlugin = {
  apiVersion: "kibi.plugin.v1",
  id: "example-class-plugin",
  version: "1.0.0",
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: { symbolExtractor: new Extractor() },
};
`,
  );

  const { plugin } = await loadPluginPackage(root, "example-class-plugin");
  const extractor = plugin.capabilities.symbolExtractor;
  assert.ok(extractor, "the validated plugin keeps its symbol extractor");
  // Called detached from the plugin's own object, as a host holding the
  // validated capability calls it.
  const { supports, analyze } = extractor;
  assert.equal(supports({ filePath: "a.ts" } as never), true);
  assert.equal(supports({ filePath: "a.py" } as never), false);
  assert.deepEqual(await analyze({} as never), {
    symbols: [],
    extension: ".ts",
  });
  console.log("capability class instance e2e: ok");
} finally {
  rmSync(root, { recursive: true, force: true });
}
