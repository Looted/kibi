/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  KIBI_PLUGIN_API_VERSION,
  type KibiPluginV1,
  type OntologyPackV1,
  type PropertyAlignmentV1,
  type SemanticClassifierV1,
  type VocabularyAlignmentV1,
  defineKibiPlugin,
} from "@getkibi/plugin-sdk";

import { loadKlsmBundle, verifyBundleIntegrityAndParity } from "./runtime.js";

export {
  loadKlsmBundle,
  verifyBundleIntegrityAndParity,
} from "./runtime.js";
export { WordPieceTokenizer } from "./tokenizer.js";

const packageRoot = path.resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);
const packageJson = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

type LoadedEngine = ReturnType<typeof loadKlsmBundle>;

/**
 * Create a lazy-loading offline local-semantic plugin backed by the KLSM v3
 * quantized int8 bundle at `bundleDir` (defaults to this package's root).
 */
export function createLocalSemanticPlugin(
  bundleDir: string = packageRoot,
  version: string = packageJson.version,
): KibiPluginV1 {
  let cached: LoadedEngine | undefined;
  const ensureEngine = (): LoadedEngine => {
    cached ??= loadKlsmBundle(bundleDir);
    return cached;
  };

  const semanticClassifier: SemanticClassifierV1 = {
    id: "kibi-plugin-local-semantic.classifier",
    model: "klsm-v3-int8",
    classify(input) {
      return ensureEngine().semanticClassifier.classify(input);
    },
  };

  const vocabularyAlignment: VocabularyAlignmentV1 = {
    id: "kibi-plugin-local-semantic.vocabulary-alignment",
    model: "klsm-v3-int8",
    rankSubjects(input) {
      return ensureEngine().vocabularyAlignment.rankSubjects(input);
    },
    compareClaims(input) {
      return ensureEngine().vocabularyAlignment.compareClaims(input);
    },
  };

  const propertyAlignment: PropertyAlignmentV1 = {
    id: "kibi-plugin-local-semantic.property-alignment",
    model: "klsm-v3-int8",
    rankProperties(input) {
      const engine = ensureEngine();
      if (!engine.propertyAlignment) {
        throw new Error(
          `KLSM bundle at '${bundleDir}' does not include propertyAlignment weights`,
        );
      }
      return engine.propertyAlignment.rankProperties(input);
    },
  };

  const ontologyPack: OntologyPackV1 = {
    id: "kibi-plugin-local-semantic.ontology-pack",
    schemas() {
      const engine = ensureEngine();
      if (!engine.ontologyPack) {
        throw new Error(
          `KLSM bundle at '${bundleDir}' does not include ontologyPack assets`,
        );
      }
      return engine.ontologyPack.schemas();
    },
    match(context) {
      const engine = ensureEngine();
      if (!engine.ontologyPack) {
        throw new Error(
          `KLSM bundle at '${bundleDir}' does not include ontologyPack assets`,
        );
      }
      return engine.ontologyPack.match(context);
    },
  };

  return defineKibiPlugin({
    apiVersion: KIBI_PLUGIN_API_VERSION,
    id: "kibi-plugin-local-semantic",
    version,
    permissions: {
      network: false,
      metered: false,
      secrets: [],
    },
    capabilities: {
      semanticClassifier,
      vocabularyAlignment,
      propertyAlignment,
      ontologyPack,
    },
  });
}

export const kibiPlugin = createLocalSemanticPlugin();

export default kibiPlugin;
