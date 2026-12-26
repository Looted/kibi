import { existsSync } from "node:fs";
import path from "node:path";

import {
  type ConfiguredPlugins,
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

/** The project's kibi block, for offers that look at capabilities. */
function kibiConfigOf({
  plugins = [],
  declinedPlugins = [],
  declinedLanguagePacks,
  generatedPaths,
}: ConfiguredPlugins["kibi"]): ProjectKibiConfig &
  Required<Pick<ProjectKibiConfig, "plugins" | "declinedPlugins">> {
  return {
    plugins: plugins.map(({ package: name, capabilities }) => ({
      package: canonicalKibiPackageName(name),
      capabilities:
        typeof capabilities === "object" && capabilities !== null
          ? (capabilities as ProjectPluginEntry["capabilities"])
          : {},
    })),
    declinedPlugins: declinedPlugins.map(canonicalKibiPackageName),
    ...(declinedLanguagePacks ? { declinedLanguagePacks } : {}),
    ...(generatedPaths ? { generatedPaths } : {}),
  };
}

/**
 * The text of the workspace's package.json: undefined when there is none, and
 * text no parser takes when there is one that cannot be read.
 */
async function manifestText(
  context: OperationContext,
): Promise<string | undefined> {
  const file = path.join(context.workspaceRoot, "package.json");
  try {
    // A context without file access throws here, as a missing file does.
    return await (context.fs as NonNullable<OperationContext["fs"]>).readFile(
      file,
    );
  } catch {
    // rationale: any text no parser takes says the same as the empty one.
    // Stryker disable next-line StringLiteral
    return existsSync(file) ? "" : undefined;
  }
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
 * until it is active for source proofs. Nothing is offered when package.json
 * exists but cannot be read as configuration.
 */
export async function pluginOffers(
  context: OperationContext,
  files: readonly string[],
  // Status and doctor take an activated plugin as answered, as session start
  // does; bootstrap still completes a tree-sitter activation for proofs.
  { activationAnswers = false } = {},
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
  // Plugins the project activated or declined.
  const configured = configuredPlugins(await manifestText(context));
  if (configured === null) return [];
  const { manifest } = configured;
  const config = kibiConfigOf(configured.kibi);
  const offers: PluginOffer[] = [];
  const answered =
    activationAnswers && configured.activated.has(REFERENCE_PLUGIN_PACKAGE);
  const references =
    wantsReferences && !answered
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
