import path from "node:path";

import {
  type OptionalPluginOffer,
  configuredPlugins,
  documentsToEnrich,
  optionalPluginOffers,
  uiComponentFiles,
} from "@getkibi/agent-core/plugin-offers";
import {
  type ProjectKibiConfig,
  type ProjectPluginEntry,
  canonicalKibiPackageName,
} from "@getkibi/plugin-sdk";
import { REFERENCE_PLUGIN_PACKAGE } from "../../plugins/proof-reference-extractors.js";
import {
  describeReferenceLanguageSuggestion,
  manifestDeclares,
  pinnedPackVersions,
  referenceLanguageSuggestion,
  workspaceInstalledVersion,
  workspacePackRelevance,
} from "../../plugins/reference-language-suggestion.js";
import type { OperationContext } from "../../public/operations/runtime-types.js";
import {
  PLUGIN_LANGUAGE_PACKS,
  pluginReferenceLanguage,
} from "../proof/code-languages.js";

/** An optional plugin bootstrap offers because the workspace looks like it fits. */
export type PluginOffer = OptionalPluginOffer;

/**
 * The project's kibi block as written, for offers that look at capabilities.
 * `kibi` is the block itself, already known to be a mapping.
 */
function kibiConfigOf(
  kibi: Record<string, unknown>,
): ProjectKibiConfig &
  Required<Pick<ProjectKibiConfig, "plugins" | "declinedPlugins">> {
  const { plugins, declinedPlugins, declinedLanguagePacks, generatedPaths } =
    kibi;
  return {
    plugins: Array.isArray(plugins)
      ? plugins.flatMap((entry) => {
          // Scalar entries have no fields, so only null needs care.
          const { package: name, capabilities } = (entry ?? {}) as Record<
            string,
            unknown
          >;
          return typeof name === "string"
            ? [
                {
                  package: canonicalKibiPackageName(name),
                  capabilities:
                    typeof capabilities === "object" && capabilities !== null
                      ? (capabilities as ProjectPluginEntry["capabilities"])
                      : {},
                },
              ]
            : [];
        })
      : [],
    declinedPlugins: Array.isArray(declinedPlugins)
      ? declinedPlugins
          .filter((name): name is string => typeof name === "string")
          .map(canonicalKibiPackageName)
      : [],
    // A non-string entry names no pack and matches no path, so these lists
    // are passed on as written; a value that is not a list is ignored.
    ...(Array.isArray(declinedLanguagePacks) ? { declinedLanguagePacks } : {}),
    ...(Array.isArray(generatedPaths) ? { generatedPaths } : {}),
  };
}

/** The workspace's package.json, or undefined when it cannot be read. */
async function readManifest(context: OperationContext): Promise<unknown> {
  try {
    // A context without file access throws here, as a missing file does.
    return JSON.parse(
      await (context.fs as NonNullable<OperationContext["fs"]>).readFile(
        path.join(context.workspaceRoot, "package.json"),
      ),
    );
  } catch {
    // No readable package.json.
  }
  return undefined;
}

/**
 * Optional plugins worth offering for this workspace. kibi-plugin-ui is
 * offered when production React or Angular component files exist, unless the
 * project activated or declined it. kibi-plugin-search-hints is never offered:
 * it is bundled and active unless the project declines it.
 * kibi-plugin-local-semantic is offered when at least five Markdown documents
 * besides README, changelog, license, community and agent instruction files
 * exist, and
 * kibi-plugin-onboarding when two code or test files exist next to them.
 * kibi-plugin-treesitter is offered for sources in any language it reads until
 * it is listed, and for Go, Java, C#, Rust, PHP, C, Bash and Terraform sources
 * until it is active for source proofs.
 */
export async function pluginOffers(
  context: OperationContext,
  files: readonly string[],
): Promise<readonly PluginOffer[]> {
  // Any language the plugin reads (for symbols, or for proofs too).
  const wantsReferences = files.some(
    (file) =>
      pluginReferenceLanguage(file) !== null ||
      PLUGIN_LANGUAGE_PACKS.some((language) => language.pattern.test(file)),
  );
  if (
    !wantsReferences &&
    uiComponentFiles(files).length === 0 &&
    documentsToEnrich(files).length === 0
  )
    return [];
  const manifest = await readManifest(context);
  // Scalar manifests have no fields, so only null needs care.
  const kibi = (manifest as { kibi?: unknown } | null | undefined)?.kibi;
  // Plugins the project activated or declined.
  const configured = configuredPlugins(kibi);
  if (configured === null) return [];
  const config = kibiConfigOf((kibi ?? {}) as Record<string, unknown>);
  const offers: PluginOffer[] = [];
  const references = wantsReferences
    ? referenceLanguageSuggestion(
        files,
        config,
        workspaceInstalledVersion(context.workspaceRoot),
        pinnedPackVersions(context.workspaceRoot),
        undefined,
        manifestDeclares(manifest, REFERENCE_PLUGIN_PACKAGE),
        workspacePackRelevance(context.workspaceRoot, files, config),
      )
    : null;
  if (references !== null && references.capabilities.length > 0) {
    const [capability, ...more] = references.capabilities;
    offers.push({
      package: references.package,
      capability: capability as string,
      mode: "augment",
      reason: describeReferenceLanguageSuggestion(
        references,
        context.workspaceRoot,
      ),
      fileCount: references.languages.reduce(
        (total, language) => total + language.files,
        0,
      ),
      evidence: references.evidence,
      ...(references.packs.length > 0 ? { alsoInstall: references.packs } : {}),
      ...(more.length > 0
        ? {
            alsoActivate: Object.fromEntries(
              more.map((name) => [name, "augment" as const]),
            ),
          }
        : {}),
    });
  }
  offers.push(...optionalPluginOffers(files, configured));
  return offers;
}
