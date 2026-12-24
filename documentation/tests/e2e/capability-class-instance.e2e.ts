/*
 * E2E: a project-local plugin is loaded from node_modules, validated, and every
 * method of every validated capability is called the way a host, or a caller
 * trying to change its receiver, would call it.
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
  #self = this;
  supports() {
    return this === this.#self;
  }
  analyze() {
    return this === this.#self;
  }
}
// Each method answers whether it ran on the very object the plugin exported.
function capability(id, ...methods) {
  const exported = { id, model: "example-model" };
  for (const name of methods) {
    exported[name] = function () {
      return this === exported;
    };
  }
  return exported;
}
export const kibiPlugin = {
  apiVersion: "kibi.plugin.v1",
  id: "example-class-plugin",
  version: "1.0.0",
  permissions: { network: false, metered: false, secrets: [] },
  capabilities: {
    semanticClassifier: capability("example.classifier", "classify"),
    ontologyPack: capability("example.ontology", "schemas", "match"),
    symbolExtractor: new Extractor(),
    symbolExtractorV2: capability("example.extractor-v2", "supports", "analyze"),
    vocabularyAlignment: capability("example.vocabulary", "rankSubjects", "compareClaims"),
    propertyAlignment: capability("example.property", "rankProperties"),
    searchHints: capability("example.hints", "hint"),
    referenceExtractor: capability("example.references", "supports", "extract"),
    onboardingHarvester: capability("example.harvester", "harvest"),
  },
};
`,
  );

  const { plugin } = await loadPluginPackage(root, "example-class-plugin");
  const called: string[] = [];
  const rebound: string[] = [];
  for (const [key, validated] of Object.entries(plugin.capabilities)) {
    for (const [name, member] of Object.entries(validated as object)) {
      if (typeof member !== "function") continue;
      called.push(`${key}.${name}`);
      // Detached from the validated object, then forced onto another receiver.
      const detached = await member({ filePath: "a.ts" });
      const forced = await member.call({}, { filePath: "a.ts" });
      if (detached !== true || forced !== true) rebound.push(`${key}.${name}`);
    }
  }
  assert.deepEqual(
    called.sort(),
    [
      "ontologyPack.match",
      "ontologyPack.schemas",
      "onboardingHarvester.harvest",
      "propertyAlignment.rankProperties",
      "referenceExtractor.extract",
      "referenceExtractor.supports",
      "searchHints.hint",
      "semanticClassifier.classify",
      "symbolExtractor.analyze",
      "symbolExtractor.supports",
      "symbolExtractorV2.analyze",
      "symbolExtractorV2.supports",
      "vocabularyAlignment.compareClaims",
      "vocabularyAlignment.rankSubjects",
    ].sort(),
  );
  assert.deepEqual(rebound, [], "methods that lost the exported object");
  console.log("capability class instance e2e: ok");
} finally {
  rmSync(root, { recursive: true, force: true });
}
