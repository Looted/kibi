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
  type OnboardingHarvesterV1,
  defineKibiPlugin,
} from "@getkibi/plugin-sdk";

import { type LoadedKlomEngine, loadVerifiedKlomBundle } from "./runtime.js";

export {
  type LoadedKlomEngine,
  loadKlomBundle,
  loadVerifiedKlomBundle,
  verifyBundleIntegrityAndParity,
} from "./runtime.js";
export { WordPieceTokenizer } from "./tokenizer.js";

const packageRoot = path.resolve(
  fileURLToPath(new URL("../", import.meta.url)),
);
const packageJson = createRequire(import.meta.url)("../package.json") as {
  version: string;
};

/**
 * Create a lazy-loading offline onboarding plugin backed by the KLOM v1
 * quantized int8 bundle at `bundleDir` (defaults to this package's root).
 */
export function createOnboardingPlugin(
  bundleDir: string = packageRoot,
  version: string = packageJson.version,
): KibiPluginV1 {
  let cached: LoadedKlomEngine | undefined;
  const ensureEngine = (): LoadedKlomEngine => {
    cached ??= loadVerifiedKlomBundle(bundleDir);
    return cached;
  };

  const onboardingHarvester: OnboardingHarvesterV1 = {
    id: "kibi-plugin-onboarding.harvester",
    model: "klom-v1-int8",
    harvest(input) {
      return ensureEngine().onboardingHarvester.harvest(input);
    },
  };

  return defineKibiPlugin({
    apiVersion: KIBI_PLUGIN_API_VERSION,
    id: "kibi-plugin-onboarding",
    version,
    permissions: {
      network: false,
      metered: false,
      secrets: [],
    },
    capabilities: {
      onboardingHarvester,
    },
  });
}

export const kibiPlugin: KibiPluginV1 = createOnboardingPlugin();
export default kibiPlugin;
