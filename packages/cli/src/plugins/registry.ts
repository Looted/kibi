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

import {
  CHECK_POLICY_CAPABILITY_ID,
  CHECK_POLICY_CONTRACT_VERSION,
  type CapabilityId,
  type CheckPolicyV1,
  KIBI_PLUGIN_API_VERSION,
  type KibiPluginV1,
  NEW_PROPERTY_CHOICE,
  ONBOARDING_HARVESTER_CAPABILITY_ID,
  ONBOARDING_NO_MATCH_CHOICE,
  ONTOLOGY_PACK_CAPABILITY_ID,
  type OnboardingHarvesterV1,
  type OntologyPackV1,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  type PluginMode,
  type PluginPermissions,
  type PluginProviderStamp,
  type ProjectKibiConfig,
  type ProjectPluginEntry,
  type PropertyAlignmentV1,
  REFERENCE_EXTRACTOR_CAPABILITY_ID,
  type ReferenceExtractorV1,
  SCHEMA_OBJECTS_CAPABILITY_ID,
  SEARCH_HINTS_CAPABILITY_ID,
  SEARCH_RERANK_CAPABILITY_ID,
  SEMANTIC_CLASSIFIER_CAPABILITY_ID,
  SYMBOL_EXTRACTOR_CAPABILITY_ID,
  SYMBOL_EXTRACTOR_V2_CAPABILITY_ID,
  type SchemaObjectsV1,
  type SearchHintsV1,
  type SearchRerankV1,
  type SemanticClassifierV1,
  type SymbolExtractorV1,
  type SymbolExtractorV2,
  VOCABULARY_ALIGNMENT_CAPABILITY_ID,
  type VocabularyAlignmentV1,
  defineKibiPlugin,
  validateKibiPlugin,
} from "@getkibi/plugin-sdk";

import { scoreThroughEngine } from "../engine.js";
import { type LoadPluginOptions, loadPluginPackage } from "./load-plugin.js";
import { readProjectKibiConfig, servesKbDependency } from "./project-config.js";
import { PluginResolutionError } from "./resolve-package.js";

export type BuiltinPluginFactory = () => KibiPluginV1 | Promise<KibiPluginV1>;
export type BundledSearchHintsFactory = BuiltinPluginFactory;

export type CapabilityProviderBinding<T> = Readonly<{
  pluginId: string;
  pluginVersion: string;
  packageName: string | null;
  mode: PluginMode | "builtin";
  permissions: PluginPermissions;
  external: boolean;
  capability: T;
  stamp: PluginProviderStamp;
}>;

export type CapabilityModeResolution<T> = Readonly<{
  builtin: CapabilityProviderBinding<T>;
  /** At most one replace provider for this capability. */
  replace: CapabilityProviderBinding<T> | null;
  /** Augment providers in package.json activation order. */
  augment: readonly CapabilityProviderBinding<T>[];
  /** Shadow providers never participate in canonical results. */
  shadow: readonly CapabilityProviderBinding<T>[];
}>;

export type CapabilityRegistryOptions = Readonly<{
  workspaceRoot: string;
  /** Injected builtin plugin; defaults to a local stub. */
  builtinFactory?: BuiltinPluginFactory;
  /** Injected bundled search hints plugin; defaults to kibi-plugin-search-hints. */
  bundledSearchHints?: BundledSearchHintsFactory;
  /** Injected bundled reranker plugin; defaults to kibi-plugin-search-rerank. */
  bundledSearchRerank?: BundledSearchHintsFactory;
  /** Pre-validated project config; skips package.json when provided. */
  projectConfig?: ProjectKibiConfig;
  /** Injectable project-config reader for tests. */
  readConfig?: (workspaceRoot: string) => ProjectKibiConfig;
  /** Injectable plugin loader for tests. */
  loadPlugin?: (
    workspaceRoot: string,
    packageName: string,
    options?: LoadPluginOptions,
  ) => Promise<Awaited<ReturnType<typeof loadPluginPackage>>>;
  loadPluginOptions?: LoadPluginOptions;
}>;

type CapabilitySlot =
  | "semanticClassifier"
  | "ontologyPack"
  | "symbolExtractor"
  | "symbolExtractorV2"
  | "vocabularyAlignment"
  | "propertyAlignment"
  | "onboardingHarvester"
  | "checkPolicy"
  | "searchHints"
  | "searchRerank"
  | "referenceExtractor"
  | "schemaObjects";

const CAPABILITY_SLOT: Record<CapabilityId, CapabilitySlot> = {
  [SEMANTIC_CLASSIFIER_CAPABILITY_ID]: "semanticClassifier",
  [ONTOLOGY_PACK_CAPABILITY_ID]: "ontologyPack",
  [SYMBOL_EXTRACTOR_CAPABILITY_ID]: "symbolExtractor",
  [SYMBOL_EXTRACTOR_V2_CAPABILITY_ID]: "symbolExtractorV2",
  [VOCABULARY_ALIGNMENT_CAPABILITY_ID]: "vocabularyAlignment",
  [PROPERTY_ALIGNMENT_CAPABILITY_ID]: "propertyAlignment",
  [ONBOARDING_HARVESTER_CAPABILITY_ID]: "onboardingHarvester",
  [CHECK_POLICY_CAPABILITY_ID]: "checkPolicy",
  [SEARCH_HINTS_CAPABILITY_ID]: "searchHints",
  [SEARCH_RERANK_CAPABILITY_ID]: "searchRerank",
  // Read only by source proofs, through the qualified loader.
  [REFERENCE_EXTRACTOR_CAPABILITY_ID]: "referenceExtractor",
  [SCHEMA_OBJECTS_CAPABILITY_ID]: "schemaObjects",
};

/** The package Kibi ships as the default search hints provider. */
export const BUNDLED_SEARCH_HINTS_PACKAGE = "@getkibi/plugin-search-hints";

/**
 * Search hints have no builtin answer. Without a configured provider the
 * bundled kibi-plugin-search-hints answers them; a project that declined it,
 * and a builtin package that predates the capability, resolve to this host
 * no-op instead of failing the search.
 */
export const NO_SEARCH_HINTS: SearchHintsV1 = {
  id: "kibi-host.search-hints.none",
  model: "none",
  hint: () => ({ hints: [] }),
};

/** The package Kibi ships as the default search reranker. */
export const BUNDLED_SEARCH_RERANK_PACKAGE = "@getkibi/plugin-search-rerank";

/**
 * The reranker slot without a provider: a project that declined the bundled
 * one and configures no other.
 */
export const NO_SEARCH_RERANK: SearchRerankV1 = {
  id: "kibi-host.search-rerank.none",
  model: "none",
  rerank: async () => ({ state: "unavailable", reason: "no reranker" }),
  status: async () => ({ state: "disabled", detail: "no reranker" }),
};

/**
 * Fallback property-alignment provider when a custom builtin stub predates
 * kibi.property-alignment.v1.
 */
export const NO_PROPERTY_ALIGNMENT: PropertyAlignmentV1 = {
  id: "kibi-host.property-alignment.none",
  rankProperties: (input) => ({
    decisions: input.clauses.map((clause) => ({
      claimKey: clause.claimKey,
      choice: NEW_PROPERTY_CHOICE,
      confidence: 0,
    })),
  }),
};

/**
 * Fallback onboarding-harvester provider when a custom builtin stub predates
 * kibi.onboarding-harvester.v1.
 */
export const NO_ONBOARDING_HARVESTER: OnboardingHarvesterV1 = {
  id: "kibi-host.onboarding-harvester.none",
  harvest: (input) => ({
    docDecisions: (input.docSpans ?? []).map((span) => ({
      spanKey: span.spanKey,
      kind: "ignore",
      confidence: 0,
    })),
    symbolDecisions: (input.symbols ?? []).map((sym) => ({
      symbolKey: sym.symbolKey,
      role: "behavioral",
      matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
      confidence: 0,
    })),
    testDecisions: (input.testBlocks ?? []).map((test) => ({
      testKey: test.testKey,
      matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
      confidence: 0,
    })),
  }),
};

/**
 * Minimal builtin used when no factory is injected and the builtin package is
 * not yet wired. Satisfies kibi.plugin.v1 validation.
 */
export function createStubBuiltinPlugin(): KibiPluginV1 {
  return validateKibiPlugin(
    defineKibiPlugin({
      apiVersion: KIBI_PLUGIN_API_VERSION,
      id: "kibi-plugin-builtin-stub",
      version: "0.0.0-stub",
      permissions: {
        network: false,
        metered: false,
        secrets: [],
      },
      capabilities: {
        semanticClassifier: {
          id: "kibi-plugin-builtin-stub.classifier",
          classify: () => ({ decisions: [] }),
        },
        ontologyPack: {
          id: "kibi-plugin-builtin-stub.ontology",
          schemas: () => [],
          match: () => [],
        },
        symbolExtractor: {
          id: "kibi-plugin-builtin-stub.symbols",
          supports: () => false,
          analyze: (input) => ({
            sourceFile: input.path,
            language: "unknown",
            module: {
              title: "stub",
              language: "unknown",
              analysisMode: "fallback",
              fallbackReason: "builtin_stub",
            },
            symbols: [],
          }),
        },
        vocabularyAlignment: {
          id: "kibi-plugin-builtin-stub.vocabulary",
          rankSubjects: (input) => ({
            decisions: input.clauses.map((clause) => ({
              claimKey: clause.claimKey,
              choice: "new_subject",
              confidence: 0,
            })),
          }),
          compareClaims: (input) => ({
            judgments: input.pairs.map((pair) => ({
              pairKey: pair.pairKey,
              sameObligation: false,
              confidence: 0,
            })),
          }),
        },
        propertyAlignment: {
          id: "kibi-plugin-builtin-stub.property-alignment",
          rankProperties: (input) => ({
            decisions: input.clauses.map((clause) => ({
              claimKey: clause.claimKey,
              choice: NEW_PROPERTY_CHOICE,
              confidence: 0,
            })),
          }),
        },
        onboardingHarvester: {
          id: "kibi-plugin-builtin-stub.onboarding-harvester",
          harvest: (input) => ({
            docDecisions: (input.docSpans ?? []).map((span) => ({
              spanKey: span.spanKey,
              kind: "ignore",
              confidence: 0,
            })),
            symbolDecisions: (input.symbols ?? []).map((sym) => ({
              symbolKey: sym.symbolKey,
              role: "behavioral",
              matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
              confidence: 0,
            })),
            testDecisions: (input.testBlocks ?? []).map((test) => ({
              testKey: test.testKey,
              matchedRequirementKey: ONBOARDING_NO_MATCH_CHOICE,
              confidence: 0,
            })),
          }),
        },
        checkPolicy: {
          id: "kibi-plugin-builtin-stub.check-policy",
          document: {
            contractVersion: CHECK_POLICY_CONTRACT_VERSION,
            id: "builtin-stub",
            title: "Builtin stub check policy",
          },
        },
      },
    }),
  );
}

/** Default host builtin from the published kibi-plugin-builtin package. */
async function defaultBuiltinFactory(): Promise<KibiPluginV1> {
  const mod = (await import("@getkibi/plugin-builtin")) as {
    kibiPlugin: KibiPluginV1;
  };
  // Validation rejects a missing export.
  const validated = validateKibiPlugin(mod.kibiPlugin);
  let packageVersion = validated.version;
  let builtinPackageJson: { version?: unknown } = {};
  try {
    const { createRequire } = await import("node:module");
    const require = createRequire(import.meta.url);
    builtinPackageJson = require("@getkibi/plugin-builtin/package.json");
  } catch {
    // Fall back to the export version when package.json is not resolvable.
  }
  if (
    typeof builtinPackageJson.version === "string" &&
    builtinPackageJson.version.trim()
  ) {
    packageVersion = builtinPackageJson.version.trim();
  }
  if (validated.version !== packageVersion) {
    throw new Error(
      `kibi-plugin-builtin export version '${validated.version}' does not match package.json version '${packageVersion}'`,
    );
  }
  return validated;
}

/**
 * The search hints plugin Kibi ships as its own dependency, loaded from the
 * host's install and never from the workspace.
 */
async function defaultBundledSearchHints(): Promise<KibiPluginV1> {
  const mod = (await import("@getkibi/plugin-search-hints")) as {
    kibiPlugin: KibiPluginV1;
  };
  // The plugin reads its version from its own package.json, so the export
  // and the installed package cannot disagree.
  const validated = validateKibiPlugin(mod.kibiPlugin);
  return validated;
}

/**
 * The reranker plugin Kibi ships, loaded from the host's install. It scores in
 * the engine running for the workspace, which keeps the model loaded between
 * commands, and in this process when that fails.
 */
async function defaultBundledSearchRerank(
  workspaceRoot: string,
): Promise<KibiPluginV1> {
  const mod = (await import("@getkibi/plugin-search-rerank")) as {
    createKibiPlugin(options: {
      shared: (request: unknown) => Promise<unknown>;
    }): KibiPluginV1;
  };
  return validateKibiPlugin(
    mod.createKibiPlugin({
      shared: (request) => scoreThroughEngine(workspaceRoot, request),
    }),
  );
}

function stampFor(
  plugin: KibiPluginV1,
  capability: CapabilityId,
  mode: PluginMode | "builtin",
  external: boolean,
  model?: string,
): PluginProviderStamp {
  return {
    pluginId: plugin.id,
    pluginVersion: plugin.version,
    capability,
    mode: mode === "builtin" ? "augment" : mode,
    external,
    network: plugin.permissions.network,
    metered: plugin.permissions.metered,
    ...(model !== undefined ? { model } : {}),
  };
}

function disclosedModel(capability: unknown): string | undefined {
  // Validated capabilities are objects.
  const model = (capability as { model?: unknown }).model;
  return typeof model === "string" && model.trim() !== ""
    ? model.trim()
    : undefined;
}

function bindingFor<T>(
  plugin: KibiPluginV1,
  packageName: string | null,
  mode: PluginMode | "builtin",
  capabilityId: CapabilityId,
  capability: T,
): CapabilityProviderBinding<T> {
  const external = packageName !== null;
  return {
    pluginId: plugin.id,
    pluginVersion: plugin.version,
    packageName,
    mode,
    permissions: plugin.permissions,
    external,
    capability,
    stamp: stampFor(
      plugin,
      capabilityId,
      mode,
      external,
      disclosedModel(capability),
    ),
  };
}

function capabilityFromPlugin(
  plugin: KibiPluginV1,
  capabilityId: CapabilityId,
):
  | SemanticClassifierV1
  | OntologyPackV1
  | SymbolExtractorV1
  | SymbolExtractorV2
  | VocabularyAlignmentV1
  | PropertyAlignmentV1
  | OnboardingHarvesterV1
  | CheckPolicyV1
  | SearchHintsV1
  | SearchRerankV1
  | ReferenceExtractorV1
  | SchemaObjectsV1
  | undefined {
  const slot = CAPABILITY_SLOT[capabilityId];
  return plugin.capabilities[slot];
}

/**
 * Per-workspace capability registry. Builtin providers are always present;
 * configured packages load lazily the first time a capability is resolved.
 * Not a process-wide singleton — inject or construct per test/runtime.
 */
export class CapabilityRegistry {
  readonly workspaceRoot: string;
  private readonly builtinFactory: BuiltinPluginFactory;
  private readonly bundledSearchHints: BundledSearchHintsFactory;
  private readonly bundledSearchRerank: BundledSearchHintsFactory;
  private readonly readConfig: (workspaceRoot: string) => ProjectKibiConfig;
  private readonly loadPlugin: NonNullable<
    CapabilityRegistryOptions["loadPlugin"]
  >;
  private readonly loadPluginOptions: LoadPluginOptions | undefined;
  private readonly injectedConfig: ProjectKibiConfig | undefined;

  private builtinPluginPromise: Promise<KibiPluginV1> | undefined;
  private configPromise: Promise<ProjectKibiConfig> | undefined;
  private readonly loadedPackages = new Map<
    string,
    Promise<Awaited<ReturnType<typeof loadPluginPackage>>>
  >();
  private readonly capabilityCache = new Map<
    CapabilityId,
    Promise<CapabilityModeResolution<unknown>>
  >();

  constructor(options: CapabilityRegistryOptions) {
    this.workspaceRoot = options.workspaceRoot;
    this.builtinFactory = options.builtinFactory ?? defaultBuiltinFactory;
    this.bundledSearchHints =
      options.bundledSearchHints ?? defaultBundledSearchHints;
    this.bundledSearchRerank =
      options.bundledSearchRerank ??
      (() => defaultBundledSearchRerank(options.workspaceRoot));
    this.readConfig = options.readConfig ?? readProjectKibiConfig;
    this.loadPlugin = options.loadPlugin ?? loadPluginPackage;
    this.loadPluginOptions = options.loadPluginOptions;
    this.injectedConfig = options.projectConfig;
  }

  async getBuiltinPlugin(): Promise<KibiPluginV1> {
    this.builtinPluginPromise ??= Promise.resolve(this.builtinFactory()).then(
      (plugin) => validateKibiPlugin(plugin),
    );
    return this.builtinPluginPromise;
  }

  async getProjectConfig(): Promise<ProjectKibiConfig> {
    if (this.injectedConfig !== undefined) {
      return this.injectedConfig;
    }
    this.configPromise ??= Promise.resolve(this.readConfig(this.workspaceRoot));
    return this.configPromise;
  }

  async resolveSemanticClassifiers(): Promise<
    CapabilityModeResolution<SemanticClassifierV1>
  > {
    return this.resolveCapability(SEMANTIC_CLASSIFIER_CAPABILITY_ID) as Promise<
      CapabilityModeResolution<SemanticClassifierV1>
    >;
  }

  async resolveOntologyPacks(): Promise<
    CapabilityModeResolution<OntologyPackV1>
  > {
    return this.resolveCapability(ONTOLOGY_PACK_CAPABILITY_ID) as Promise<
      CapabilityModeResolution<OntologyPackV1>
    >;
  }

  async resolveSymbolExtractors(): Promise<
    CapabilityModeResolution<SymbolExtractorV1>
  > {
    return this.resolveCapability(SYMBOL_EXTRACTOR_CAPABILITY_ID) as Promise<
      CapabilityModeResolution<SymbolExtractorV1>
    >;
  }

  async resolveSymbolExtractorsV2(): Promise<
    CapabilityModeResolution<SymbolExtractorV2>
  > {
    return this.resolveCapability(SYMBOL_EXTRACTOR_V2_CAPABILITY_ID) as Promise<
      CapabilityModeResolution<SymbolExtractorV2>
    >;
  }

  async resolveVocabularyAlignment(): Promise<
    CapabilityModeResolution<VocabularyAlignmentV1>
  > {
    return this.resolveCapability(
      VOCABULARY_ALIGNMENT_CAPABILITY_ID,
    ) as Promise<CapabilityModeResolution<VocabularyAlignmentV1>>;
  }

  async resolvePropertyAlignment(): Promise<
    CapabilityModeResolution<PropertyAlignmentV1>
  > {
    return this.resolveCapability(PROPERTY_ALIGNMENT_CAPABILITY_ID) as Promise<
      CapabilityModeResolution<PropertyAlignmentV1>
    >;
  }

  async resolveOnboardingHarvester(): Promise<
    CapabilityModeResolution<OnboardingHarvesterV1>
  > {
    return this.resolveCapability(
      ONBOARDING_HARVESTER_CAPABILITY_ID,
    ) as Promise<CapabilityModeResolution<OnboardingHarvesterV1>>;
  }

  async resolveSearchHints(): Promise<CapabilityModeResolution<SearchHintsV1>> {
    return this.resolveCapability(SEARCH_HINTS_CAPABILITY_ID) as Promise<
      CapabilityModeResolution<SearchHintsV1>
    >;
  }

  async resolveSearchRerank(): Promise<
    CapabilityModeResolution<SearchRerankV1>
  > {
    return this.resolveCapability(SEARCH_RERANK_CAPABILITY_ID) as Promise<
      CapabilityModeResolution<SearchRerankV1>
    >;
  }

  async resolveCapability(
    capabilityId: CapabilityId,
  ): Promise<CapabilityModeResolution<unknown>> {
    const cached = this.capabilityCache.get(capabilityId);
    if (cached) return cached;

    const promise = this.buildCapabilityResolution(capabilityId);
    this.capabilityCache.set(capabilityId, promise);
    try {
      return await promise;
    } catch (error) {
      this.capabilityCache.delete(capabilityId);
      throw error;
    }
  }

  /**
   * Canonical providers only (builtin + optional replace + augment).
   * Shadow bindings are excluded.
   */
  canonicalProviders<T>(
    resolution: CapabilityModeResolution<T>,
  ): readonly CapabilityProviderBinding<T>[] {
    if (resolution.replace) {
      return [resolution.replace, ...resolution.augment];
    }
    return [resolution.builtin, ...resolution.augment];
  }

  private async buildCapabilityResolution(
    capabilityId: CapabilityId,
  ): Promise<CapabilityModeResolution<unknown>> {
    const builtinPlugin = await this.getBuiltinPlugin();
    const builtinCapability =
      capabilityFromPlugin(builtinPlugin, capabilityId) ??
      (capabilityId === SEARCH_HINTS_CAPABILITY_ID
        ? NO_SEARCH_HINTS
        : capabilityId === SEARCH_RERANK_CAPABILITY_ID
          ? NO_SEARCH_RERANK
          : capabilityId === PROPERTY_ALIGNMENT_CAPABILITY_ID
            ? NO_PROPERTY_ALIGNMENT
            : capabilityId === ONBOARDING_HARVESTER_CAPABILITY_ID
              ? NO_ONBOARDING_HARVESTER
              : undefined);
    if (!builtinCapability) {
      throw new PluginResolutionError(
        "BUILTIN_MISSING_CAPABILITY",
        `Builtin plugin '${builtinPlugin.id}' does not provide ${capabilityId}`,
      );
    }

    const builtin = bindingFor(
      builtinPlugin,
      null,
      "builtin",
      capabilityId,
      builtinCapability,
    );

    const config = await this.getProjectConfig();
    const entries = config.plugins ?? [];

    let replace: CapabilityProviderBinding<unknown> | null = null;
    const augment: CapabilityProviderBinding<unknown>[] = [];
    const shadow: CapabilityProviderBinding<unknown>[] = [];
    const pluginIds = new Map<string, string>([
      [builtinPlugin.id, "@getkibi/plugin-builtin"],
    ]);
    const providerIds = new Set<string>([builtinCapability.id]);

    for (const entry of entries) {
      const modeConfig = entry.capabilities[capabilityId];
      if (!modeConfig) continue;
      const loaded = await this.ensurePackageLoaded(entry);
      const owner = pluginIds.get(loaded.plugin.id);
      if (owner !== undefined && owner !== entry.package) {
        throw new PluginResolutionError(
          "DUPLICATE_PLUGIN_ID",
          `Plugin id '${loaded.plugin.id}' is claimed by both '${owner}' and '${entry.package}'`,
        );
      }
      pluginIds.set(loaded.plugin.id, entry.package);
      const capability = capabilityFromPlugin(loaded.plugin, capabilityId);
      if (!capability) {
        throw new PluginResolutionError(
          "PLUGIN_MISSING_CAPABILITY",
          `Plugin package '${entry.package}' is activated for ${capabilityId} but does not export that capability`,
        );
      }
      // Plugin validation gives every capability a string id.
      if (providerIds.has(capability.id)) {
        throw new PluginResolutionError(
          "DUPLICATE_PROVIDER_ID",
          `Provider id '${capability.id}' for ${capabilityId} is not unique`,
        );
      }
      providerIds.add(capability.id);
      const binding = bindingFor(
        loaded.plugin,
        entry.package,
        modeConfig.mode,
        capabilityId,
        capability,
      );
      if (modeConfig.mode === "replace") {
        if (replace !== null) {
          throw new PluginResolutionError(
            "MULTIPLE_REPLACE_PROVIDERS",
            `At most one replace provider is allowed for ${capabilityId}; both '${replace.packageName}' and '${entry.package}' requested replace`,
          );
        }
        replace = binding;
      } else if (modeConfig.mode === "augment") {
        augment.push(binding);
      } else {
        shadow.push(binding);
      }
    }

    // Search hints and reranking are on by default: a project that names no
    // provider for the capability and has not declined the plugin gets the
    // bundled one. Any configured provider, in any mode, wins; so does a
    // decline. A process serving a KB dependency reads it with builtin
    // providers only.
    const bundled =
      capabilityId === SEARCH_HINTS_CAPABILITY_ID
        ? {
            package: BUNDLED_SEARCH_HINTS_PACKAGE,
            load: this.bundledSearchHints,
          }
        : capabilityId === SEARCH_RERANK_CAPABILITY_ID
          ? {
              package: BUNDLED_SEARCH_RERANK_PACKAGE,
              load: this.bundledSearchRerank,
            }
          : undefined;
    if (
      bundled !== undefined &&
      !entries.some((entry) => entry.capabilities[capabilityId]) &&
      !config.declinedPlugins?.includes(bundled.package) &&
      !servesKbDependency()
    ) {
      const plugin = validateKibiPlugin(await bundled.load());
      const capability = capabilityFromPlugin(plugin, capabilityId);
      if (!capability) {
        throw new PluginResolutionError(
          "PLUGIN_MISSING_CAPABILITY",
          `Bundled plugin '${plugin.id}' does not export ${capabilityId}`,
        );
      }
      const bound = bindingFor(
        plugin,
        bundled.package,
        "replace",
        capabilityId,
        capability,
      );
      // Kibi's own dependency, not code the project chose: the stamp reads
      // as not external, which tells it from a configured replace provider.
      replace = {
        ...bound,
        external: false,
        stamp: { ...bound.stamp, external: false },
      };
    }

    return { builtin, replace, augment, shadow };
  }

  private async ensurePackageLoaded(
    entry: ProjectPluginEntry,
  ): Promise<Awaited<ReturnType<typeof loadPluginPackage>>> {
    const existing = this.loadedPackages.get(entry.package);
    if (existing) return existing;

    const loadOptions = this.loadPluginOptions;
    const promise = this.loadPlugin(
      this.workspaceRoot,
      entry.package,
      loadOptions,
    );
    this.loadedPackages.set(entry.package, promise);
    try {
      return await promise;
    } catch (error) {
      this.loadedPackages.delete(entry.package);
      throw error;
    }
  }
}

/**
 * Explicit cache keyed by workspace root. Injectable — not a hidden global.
 */
export class CapabilityRegistryCache {
  private readonly registries = new Map<string, CapabilityRegistry>();

  get(workspaceRoot: string): CapabilityRegistry | undefined {
    return this.registries.get(workspaceRoot);
  }

  getOrCreate(
    workspaceRoot: string,
    options?: Omit<CapabilityRegistryOptions, "workspaceRoot">,
  ): CapabilityRegistry {
    const existing = this.registries.get(workspaceRoot);
    if (existing) return existing;
    const registry = new CapabilityRegistry({
      workspaceRoot,
      ...options,
    });
    this.registries.set(workspaceRoot, registry);
    return registry;
  }

  set(workspaceRoot: string, registry: CapabilityRegistry): void {
    this.registries.set(workspaceRoot, registry);
  }

  clear(): void {
    this.registries.clear();
  }
}

export function createCapabilityRegistry(
  options: CapabilityRegistryOptions,
): CapabilityRegistry {
  return new CapabilityRegistry(options);
}

export function createCapabilityRegistryCache(): CapabilityRegistryCache {
  return new CapabilityRegistryCache();
}

export type EnsureCapabilityRegistryOptions = CapabilityRegistryOptions & {
  readonly cache?: CapabilityRegistryCache;
};

/**
 * Lazily construct and cache a registry per workspace root.
 * Callers should supply a cache instance — there is no process-global store.
 */
export function ensureCapabilityRegistry(
  workspaceRootOrOptions: string | EnsureCapabilityRegistryOptions,
  options?: Omit<CapabilityRegistryOptions, "workspaceRoot"> & {
    readonly cache?: CapabilityRegistryCache;
  },
): CapabilityRegistry {
  if (typeof workspaceRootOrOptions === "string") {
    const { cache, ...registryOptions } = options ?? {};
    if (cache) {
      return cache.getOrCreate(workspaceRootOrOptions, registryOptions);
    }
    return new CapabilityRegistry({
      workspaceRoot: workspaceRootOrOptions,
      ...registryOptions,
    });
  }

  const { workspaceRoot, cache, ...registryOptions } = workspaceRootOrOptions;
  if (cache) {
    return cache.getOrCreate(workspaceRoot, registryOptions);
  }
  return new CapabilityRegistry({
    workspaceRoot,
    ...registryOptions,
  });
}
