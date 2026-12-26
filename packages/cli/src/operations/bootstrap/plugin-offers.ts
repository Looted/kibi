import path from "node:path";

import {
  type PluginMode,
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
export type PluginOffer = {
  readonly package: string;
  readonly capability: string;
  /** The mode to activate the capability in. */
  readonly mode: PluginMode;
  readonly reason: string;
  readonly fileCount: number;
  readonly evidence: readonly string[];
  /** Further capabilities of the same package to activate, with their modes. */
  readonly alsoActivate?: Readonly<Record<string, PluginMode>>;
  /** Data packages to install next to it, such as kibi-lang-* grammar packs. */
  readonly alsoInstall?: readonly string[];
};

const UI_PLUGIN = "@getkibi/plugin-ui";
const UI_CAPABILITY = "kibi.check-policy.v1";
const UI_SOURCE = /(?:\.(?:tsx|jsx)|\.component\.ts)$/i;
const LOCAL_SEMANTIC_PLUGIN = "@getkibi/plugin-local-semantic";
const JEV_PLUGIN = "@getkibi/plugin-jev";
const ONBOARDING_PLUGIN = "@getkibi/plugin-onboarding";
/**
 * The mode the local semantics offer activates each capability in: shadow
 * until retrained weights pass docs/ml-model-iteration.md.
 */
export const LOCAL_SEMANTIC_OFFER_MODES = {
  "kibi.semantic-classifier.v1": "shadow",
  "kibi.vocabulary-alignment.v1": "shadow",
  "kibi.property-alignment.v1": "shadow",
  "kibi.ontology-pack.v1": "shadow",
} as const satisfies Readonly<Record<string, PluginMode>>;
const REPO_MARKDOWN_SOURCE = /\.md$/i;
const TYPED_KB_DIR = /^(?:\.kb|documentation)\//i;
// Markdown nearly every repository carries, agent instruction files (kibi init
// writes three) and release or host bookkeeping:
// none of it says what the product must do.
const BOILERPLATE_MARKDOWN =
  /(?:^|\/)(?:\.git|\.github|\.changeset)\/|(?:^|\/)(?:(?:README|CHANGELOG|LICEN[CS]E)[^/]*|(?:AGENTS|CLAUDE|GEMINI|CONTRIBUTING|CODE_OF_CONDUCT|SECURITY)(?:[._-][a-z]{2}(?:[_-][a-z]{2})?)?)\.md$/i;
/** Fewer prose documents than this are too little to enrich. */
const MIN_PROSE_DOCS = 5;
const CODE_OR_TEST_SOURCE =
  /\.(?:ts|tsx|mts|cts|js|jsx|mjs|cjs|py|rb|go|rs|java|kt|swift|php|c|cc|cpp|cs|gd|kts|dart|lua|scala|sc|ex|exs|ps1|psm1|zig)$/i;
const NOT_PRODUCTION =
  /(?:^|\/)(?:node_modules|dist|build|coverage|tests?|__tests__|e2e)\/|\.(?:test|spec|stories)\.[^/]+$/i;
const IGNORED_ARTIFACT_DIR =
  /(?:^|\/)(?:node_modules|dist|build|coverage|vendor|vendors|third[_-]party|\.venv|venv|target)\//i;
const EVIDENCE_LIMIT = 5;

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
 * The Markdown documents offline semantics would have something to read in:
 * those that are not boilerplate, typed knowledge or vendored output. Empty
 * when there are fewer than five.
 */
export function documentsToEnrich(files: readonly string[]): readonly string[] {
  const documents = files.filter(
    (file) =>
      REPO_MARKDOWN_SOURCE.test(file) &&
      !BOILERPLATE_MARKDOWN.test(file) &&
      !TYPED_KB_DIR.test(file) &&
      !IGNORED_ARTIFACT_DIR.test(file),
  );
  return documents.length >= MIN_PROSE_DOCS ? documents : [];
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
  const uiFiles = files.filter(
    (file) => UI_SOURCE.test(file) && !NOT_PRODUCTION.test(file),
  );
  const proseDocFiles = documentsToEnrich(files);
  const wantsLocalSemantic = proseDocFiles.length > 0;
  const codeOrTestFiles = files.filter(
    (file) =>
      CODE_OR_TEST_SOURCE.test(file) && !IGNORED_ARTIFACT_DIR.test(file),
  );
  const wantsOnboarding = wantsLocalSemantic && codeOrTestFiles.length >= 2;
  // Any language the plugin reads (for symbols, or for proofs too).
  const wantsReferences = files.some(
    (file) =>
      pluginReferenceLanguage(file) !== null ||
      PLUGIN_LANGUAGE_PACKS.some((language) => language.pattern.test(file)),
  );
  if (uiFiles.length === 0 && !wantsReferences && !wantsLocalSemantic)
    return [];
  const manifest = await readManifest(context);
  // Scalar manifests have no fields, so only null needs care.
  const kibi = (manifest as { kibi?: unknown } | null | undefined)?.kibi;
  // A malformed kibi block is reported by every other operation; offering a
  // plugin into it would only add noise.
  if (
    kibi !== undefined &&
    (typeof kibi !== "object" || kibi === null || Array.isArray(kibi))
  )
    return [];
  const config = kibiConfigOf((kibi ?? {}) as Record<string, unknown>);
  // Plugins the project activated or declined.
  const configured = new Set([
    ...config.plugins.map((entry) => entry.package),
    ...config.declinedPlugins,
  ]);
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
  if (uiFiles.length > 0 && !configured.has(UI_PLUGIN))
    offers.push({
      package: UI_PLUGIN,
      capability: UI_CAPABILITY,
      mode: "augment",
      reason: `${uiFiles.length} UI component file(s) found`,
      fileCount: uiFiles.length,
      evidence: uiFiles.slice(0, EVIDENCE_LIMIT),
    });
  if (
    wantsLocalSemantic &&
    !configured.has(LOCAL_SEMANTIC_PLUGIN) &&
    !configured.has(JEV_PLUGIN)
  ) {
    const { "kibi.semantic-classifier.v1": mode, ...alsoActivate } =
      LOCAL_SEMANTIC_OFFER_MODES;
    offers.push({
      package: LOCAL_SEMANTIC_PLUGIN,
      capability: "kibi.semantic-classifier.v1",
      mode,
      alsoActivate,
      reason: `${proseDocFiles.length} prose documentation file(s) found for offline semantic classification, vocabulary/property alignment, and 78-schema ontology matching; until it is retrained the model runs in shadow mode and its answers are not applied`,
      fileCount: proseDocFiles.length,
      evidence: proseDocFiles.slice(0, EVIDENCE_LIMIT),
    });
  }
  if (wantsOnboarding && !configured.has(ONBOARDING_PLUGIN)) {
    offers.push({
      package: ONBOARDING_PLUGIN,
      capability: "kibi.onboarding-harvester.v1",
      mode: "augment",
      reason: `${proseDocFiles.length} documentation and ${codeOrTestFiles.length} code/test file(s) found for offline onboarding span harvesting and code/test linking`,
      fileCount: proseDocFiles.length + codeOrTestFiles.length,
      evidence: [...proseDocFiles.slice(0, 2), ...codeOrTestFiles.slice(0, 3)],
    });
  }
  return offers;
}
