import {
  CHECK_POLICY_CONTRACT_VERSION,
  type CheckPolicyDocument,
  type CheckPolicyMarkerRule,
  type CheckPolicyOwnershipRule,
  type CheckPolicyV1,
} from "./capabilities/check-policy.js";
import {
  ONTOLOGY_POLARITIES,
  type OntologyMatchCandidate,
  type OntologyPackV1,
  type PredicateSchemaDefinition,
} from "./capabilities/ontology-pack.js";
import {
  NEW_PROPERTY_CHOICE,
  type PropertyAlignmentV1,
  type PropertyValueDimension,
  type RankPropertiesResult,
} from "./capabilities/property-alignment.js";
import {
  SEMANTIC_LANES,
  SEMANTIC_SIGNAL_KINDS,
  type SemanticClassificationDecision,
  type SemanticClassifierResult,
  type SemanticClassifierV1,
  type SemanticSignalKind,
} from "./capabilities/semantic-classifier.js";
import {
  SOURCE_ANALYSIS_V2_MAX_CLAUSE_RANGES,
  SOURCE_ANALYSIS_V2_MAX_INPUT_CODE_UNITS,
  type SourceAnalysisClauseRangeV2,
  type SourceAnalysisDiagnosticV2,
  type SourceAnalysisRangeV2,
  type SourceAnalysisResult,
  type SourceAnalysisResultV2,
  type SourceAnalysisStatusV2,
  type SourceAnalysisUncoveredRangeV2,
  type SourceSymbolAnalysisV2,
  type SourceSymbolKind,
  type SymbolExtractorV1,
  type SymbolExtractorV2,
  type SymbolExtractorV2AnalyzeInput,
  type ValidateSourceAnalysisResultV2Options,
} from "./capabilities/symbol-extractor.js";
import {
  type CompareClaimsResult,
  NEW_SUBJECT_CHOICE,
  type RankSubjectsResult,
  type VocabularyAlignmentV1,
} from "./capabilities/vocabulary-alignment.js";
import {
  CHECK_POLICY_CAPABILITY_ID,
  type CapabilityId,
  KIBI_PLUGIN_API_VERSION,
  type KibiPluginV1,
  ONBOARDING_HARVESTER_CAPABILITY_ID,
  ONTOLOGY_PACK_CAPABILITY_ID,
  PLUGIN_MODES,
  PROPERTY_ALIGNMENT_CAPABILITY_ID,
  type PluginMode,
  type PluginPermissions,
  type ProjectKibiConfig,
  type ProjectPluginEntry,
  type ProjectSchemaConfig,
  REFERENCE_EXTRACTOR_CAPABILITY_ID,
  SCHEMA_OBJECTS_CAPABILITY_ID,
  SEARCH_HINTS_CAPABILITY_ID,
  SEARCH_RERANK_CAPABILITY_ID,
  SEMANTIC_CLASSIFIER_CAPABILITY_ID,
  SYMBOL_EXTRACTOR_CAPABILITY_ID,
  SYMBOL_EXTRACTOR_V2_CAPABILITY_ID,
  VOCABULARY_ALIGNMENT_CAPABILITY_ID,
} from "./protocol.js";
import {
  validateHarvestOnboardingResult,
  validateOnboardingHarvester,
} from "./validate-onboarding-harvester.js";
import {
  validateReferenceExtractionResult,
  validateReferenceExtractor,
} from "./validate-reference-extractor.js";
import {
  validateSchemaObjects,
  validateSchemaSnapshotResult,
} from "./validate-schema-objects.js";
import {
  validateSearchHints,
  validateSearchHintsResult,
} from "./validate-search-hints.js";
import {
  validateSearchRerank,
  validateSearchRerankResult,
} from "./validate-search-rerank.js";
import { PluginValidationError } from "./validation-error.js";

export {
  PluginValidationError,
  validateHarvestOnboardingResult,
  validateOnboardingHarvester,
  validateReferenceExtractionResult,
  validateReferenceExtractor,
  validateSchemaObjects,
  validateSchemaSnapshotResult,
  validateSearchHintsResult,
  validateSearchRerank,
  validateSearchRerankResult,
};

const SOURCE_SYMBOL_KINDS = [
  "function",
  "class",
  "method",
  "property",
  "accessor",
  "interface",
  "type",
  "enum",
  "variable",
  "unknown",
] as const satisfies readonly SourceSymbolKind[];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requireString(
  value: unknown,
  field: string,
  code = "INVALID_PLUGIN",
): string {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new PluginValidationError(
      code,
      `${field} must be a non-empty string`,
    );
  }
  return value.trim();
}

function requireBoolean(value: unknown, field: string): boolean {
  if (typeof value !== "boolean") {
    throw new PluginValidationError(
      "INVALID_PERMISSIONS",
      `${field} must be a boolean`,
    );
  }
  return value;
}

function requireFiniteNumber(value: unknown, field: string): number {
  // Number.isFinite is false for every non-number, so no typeof guard.
  if (!Number.isFinite(value)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `${field} must be a finite number`,
    );
  }
  return value as number;
}

export function isCapabilityId(value: string): value is CapabilityId {
  return (
    value === SEMANTIC_CLASSIFIER_CAPABILITY_ID ||
    value === ONTOLOGY_PACK_CAPABILITY_ID ||
    value === SYMBOL_EXTRACTOR_CAPABILITY_ID ||
    value === SYMBOL_EXTRACTOR_V2_CAPABILITY_ID ||
    value === VOCABULARY_ALIGNMENT_CAPABILITY_ID ||
    value === PROPERTY_ALIGNMENT_CAPABILITY_ID ||
    value === CHECK_POLICY_CAPABILITY_ID ||
    value === SEARCH_HINTS_CAPABILITY_ID ||
    value === SEARCH_RERANK_CAPABILITY_ID ||
    value === REFERENCE_EXTRACTOR_CAPABILITY_ID ||
    value === SCHEMA_OBJECTS_CAPABILITY_ID ||
    value === ONBOARDING_HARVESTER_CAPABILITY_ID
  );
}

export function isPluginMode(value: string): value is PluginMode {
  return (PLUGIN_MODES as readonly string[]).includes(value);
}

export function validatePermissions(value: unknown): PluginPermissions {
  if (!isRecord(value)) {
    throw new PluginValidationError(
      "INVALID_PERMISSIONS",
      "permissions must be an object",
    );
  }
  const network = requireBoolean(value.network, "permissions.network");
  const metered = requireBoolean(value.metered, "permissions.metered");
  if (!Array.isArray(value.secrets)) {
    throw new PluginValidationError(
      "INVALID_PERMISSIONS",
      "permissions.secrets must be an array of secret names",
    );
  }
  const secrets = value.secrets.map((entry, index) =>
    requireString(
      entry,
      `permissions.secrets[${index}]`,
      "INVALID_PERMISSIONS",
    ),
  );
  if (new Set(secrets).size !== secrets.length) {
    throw new PluginValidationError(
      "INVALID_PERMISSIONS",
      "permissions.secrets must not contain duplicate names",
    );
  }
  return { network, metered, secrets };
}

function validateSemanticClassifier(value: unknown): SemanticClassifierV1 {
  if (!isRecord(value) || typeof value.classify !== "function") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "semanticClassifier must expose classify()",
    );
  }
  const model = optionalClassifierModel(value.model);
  return {
    id: requireString(value.id, "semanticClassifier.id", "INVALID_CAPABILITY"),
    classify: (value.classify as SemanticClassifierV1["classify"]).bind(value),
    ...(model !== undefined ? { model } : {}),
  };
}

function optionalClassifierModel(value: unknown): string | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "string" || value.trim() === "") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "semanticClassifier.model must be a non-empty string when provided",
    );
  }
  return value.trim();
}

function validateOntologyPack(value: unknown): OntologyPackV1 {
  if (
    !isRecord(value) ||
    typeof value.schemas !== "function" ||
    typeof value.match !== "function"
  ) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "ontologyPack must expose schemas() and match()",
    );
  }
  return {
    id: requireString(value.id, "ontologyPack.id", "INVALID_CAPABILITY"),
    schemas: (value.schemas as OntologyPackV1["schemas"]).bind(value),
    match: (value.match as OntologyPackV1["match"]).bind(value),
  };
}

function validateSymbolExtractor(value: unknown): SymbolExtractorV1 {
  if (
    !isRecord(value) ||
    typeof value.supports !== "function" ||
    typeof value.analyze !== "function"
  ) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "symbolExtractor must expose supports() and analyze()",
    );
  }
  return {
    id: requireString(value.id, "symbolExtractor.id", "INVALID_CAPABILITY"),
    supports: (value.supports as SymbolExtractorV1["supports"]).bind(value),
    analyze: (value.analyze as SymbolExtractorV1["analyze"]).bind(value),
  };
}

function validateVocabularyAlignment(value: unknown): VocabularyAlignmentV1 {
  if (
    !isRecord(value) ||
    typeof value.rankSubjects !== "function" ||
    typeof value.compareClaims !== "function"
  ) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "vocabularyAlignment must expose rankSubjects() and compareClaims()",
    );
  }
  let model: string | undefined;
  if (value.model !== undefined) {
    if (typeof value.model !== "string" || value.model.trim() === "") {
      throw new PluginValidationError(
        "INVALID_CAPABILITY",
        "vocabularyAlignment.model must be a non-empty string when provided",
      );
    }
    model = value.model.trim();
  }
  return {
    id: requireString(value.id, "vocabularyAlignment.id", "INVALID_CAPABILITY"),
    rankSubjects: (
      value.rankSubjects as VocabularyAlignmentV1["rankSubjects"]
    ).bind(value),
    compareClaims: (
      value.compareClaims as VocabularyAlignmentV1["compareClaims"]
    ).bind(value),
    ...(model !== undefined ? { model } : {}),
  };
}

function validatePropertyAlignment(value: unknown): PropertyAlignmentV1 {
  if (!isRecord(value) || typeof value.rankProperties !== "function") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "propertyAlignment must expose rankProperties()",
    );
  }
  let model: string | undefined;
  if (value.model !== undefined) {
    if (typeof value.model !== "string" || value.model.trim() === "") {
      throw new PluginValidationError(
        "INVALID_CAPABILITY",
        "propertyAlignment.model must be a non-empty string when provided",
      );
    }
    model = value.model.trim();
  }
  return {
    id: requireString(value.id, "propertyAlignment.id", "INVALID_CAPABILITY"),
    rankProperties: (
      value.rankProperties as PropertyAlignmentV1["rankProperties"]
    ).bind(value),
    ...(model !== undefined ? { model } : {}),
  };
}

function validateSymbolExtractorV2(value: unknown): SymbolExtractorV2 {
  if (
    !isRecord(value) ||
    typeof value.supports !== "function" ||
    typeof value.analyze !== "function"
  ) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "symbolExtractorV2 must expose supports() and analyze()",
    );
  }
  return {
    id: requireString(value.id, "symbolExtractorV2.id", "INVALID_CAPABILITY"),
    supports: (value.supports as SymbolExtractorV2["supports"]).bind(value),
    analyze: (value.analyze as SymbolExtractorV2["analyze"]).bind(value),
  };
}

type PluginCapabilityKey = keyof KibiPluginV1["capabilities"];
type CapabilityValidatorMap = {
  readonly [K in PluginCapabilityKey]-?: (
    value: unknown,
  ) => NonNullable<KibiPluginV1["capabilities"][K]>;
};

const CAPABILITY_VALIDATORS: CapabilityValidatorMap = {
  semanticClassifier: validateSemanticClassifier,
  ontologyPack: validateOntologyPack,
  symbolExtractor: validateSymbolExtractor,
  symbolExtractorV2: validateSymbolExtractorV2,
  vocabularyAlignment: validateVocabularyAlignment,
  propertyAlignment: validatePropertyAlignment,
  checkPolicy: validateCheckPolicy,
  searchHints: validateSearchHints,
  searchRerank: validateSearchRerank,
  referenceExtractor: validateReferenceExtractor,
  schemaObjects: validateSchemaObjects,
  onboardingHarvester: validateOnboardingHarvester,
};

const CAPABILITY_KEYS = Object.keys(
  CAPABILITY_VALIDATORS,
) as readonly PluginCapabilityKey[];

export function validateKibiPlugin(value: unknown): KibiPluginV1 {
  if (!isRecord(value)) {
    throw new PluginValidationError(
      "INVALID_PLUGIN",
      "Plugin export must be an object",
    );
  }
  const apiVersion = requireString(value.apiVersion, "apiVersion");
  if (apiVersion !== KIBI_PLUGIN_API_VERSION) {
    throw new PluginValidationError(
      "UNSUPPORTED_API_VERSION",
      `Unsupported plugin apiVersion '${apiVersion}'; expected '${KIBI_PLUGIN_API_VERSION}'`,
    );
  }
  const id = requireString(value.id, "id");
  const version = requireString(value.version, "version");
  const permissions = validatePermissions(value.permissions);
  if (!isRecord(value.capabilities)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "capabilities must be an object",
    );
  }

  const capabilities: Record<string, unknown> = {};
  const capabilityIds: string[] = [];
  for (const key of CAPABILITY_KEYS) {
    const raw = value.capabilities[key];
    if (raw === undefined) continue;
    const validated = CAPABILITY_VALIDATORS[key](raw);
    capabilities[key] = validated;
    capabilityIds.push(validated.id);
  }

  if (capabilityIds.length === 0) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "Plugin must declare at least one supported capability",
    );
  }

  if (new Set(capabilityIds).size !== capabilityIds.length) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "capability provider ids must be unique within a plugin",
    );
  }

  return {
    apiVersion: KIBI_PLUGIN_API_VERSION,
    id,
    version,
    permissions,
    capabilities: capabilities as KibiPluginV1["capabilities"],
  };
}

export function validateProjectKibiConfig(value: unknown): ProjectKibiConfig {
  if (value === undefined) return {};
  if (!isRecord(value)) {
    throw new PluginValidationError(
      "INVALID_PROJECT_CONFIG",
      "package.json kibi field must be an object",
    );
  }
  const declinedPlugins = validateDeclinedPlugins(value.declinedPlugins);
  const declinedLanguagePacks = validateDeclinedLanguagePacks(
    value.declinedLanguagePacks,
  );
  const generatedPaths = validateGeneratedPaths(value.generatedPaths);
  const schemas = validateSchemas(value.schemas);
  const declined = {
    ...(schemas !== undefined ? { schemas } : {}),
    ...(declinedPlugins !== undefined ? { declinedPlugins } : {}),
    ...(declinedLanguagePacks !== undefined ? { declinedLanguagePacks } : {}),
    ...(generatedPaths !== undefined ? { generatedPaths } : {}),
  };
  if (value.plugins === undefined) return declined;
  if (!Array.isArray(value.plugins)) {
    throw new PluginValidationError(
      "INVALID_PROJECT_CONFIG",
      "kibi.plugins must be an array",
    );
  }

  const plugins: ProjectPluginEntry[] = value.plugins.map((entry, index) => {
    if (!isRecord(entry)) {
      throw new PluginValidationError(
        "INVALID_PROJECT_CONFIG",
        `kibi.plugins[${index}] must be an object`,
      );
    }
    const packageName = canonicalKibiPackageName(
      requireString(
        entry.package,
        `kibi.plugins[${index}].package`,
        "INVALID_PROJECT_CONFIG",
      ),
    );
    if (
      packageName.startsWith(".") ||
      packageName.startsWith("/") ||
      packageName.includes(":") ||
      packageName.includes("\\")
    ) {
      throw new PluginValidationError(
        "INVALID_PACKAGE_REFERENCE",
        `kibi.plugins[${index}].package must be a bare package name; paths and URLs are rejected in v1`,
      );
    }
    if (!isRecord(entry.capabilities)) {
      throw new PluginValidationError(
        "INVALID_PROJECT_CONFIG",
        `kibi.plugins[${index}].capabilities must be an object`,
      );
    }
    const capabilities: ProjectPluginEntry["capabilities"] = {};
    for (const [capabilityId, config] of Object.entries(entry.capabilities)) {
      if (!isCapabilityId(capabilityId)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY",
          `Unknown capability '${capabilityId}' in kibi.plugins[${index}]`,
        );
      }
      if (!isRecord(config) || typeof config.mode !== "string") {
        throw new PluginValidationError(
          "INVALID_PROJECT_CONFIG",
          `kibi.plugins[${index}].capabilities.${capabilityId}.mode is required`,
        );
      }
      if (!isPluginMode(config.mode)) {
        throw new PluginValidationError(
          "INVALID_MODE",
          `Unsupported mode '${config.mode}' for ${capabilityId}`,
        );
      }
      // A check policy only adds rules; it cannot replace or shadow Kibi's.
      if (
        capabilityId === CHECK_POLICY_CAPABILITY_ID &&
        config.mode !== "augment"
      ) {
        throw new PluginValidationError(
          "INVALID_MODE",
          `${capabilityId} supports only mode 'augment'`,
        );
      }
      // One provider answers for a schema; there is no builtin to replace.
      if (
        capabilityId === SCHEMA_OBJECTS_CAPABILITY_ID &&
        config.mode !== "augment"
      ) {
        throw new PluginValidationError(
          "INVALID_MODE",
          `${capabilityId} supports only mode 'augment'`,
        );
      }
      // Proofs read references from every configured provider together.
      if (
        capabilityId === REFERENCE_EXTRACTOR_CAPABILITY_ID &&
        config.mode !== "augment"
      ) {
        throw new PluginValidationError(
          "INVALID_MODE",
          `${capabilityId} supports only mode 'augment'`,
        );
      }
      // Search hints have no builtin result to refine: a provider either
      // owns the hints or is only compared.
      if (
        capabilityId === SEARCH_HINTS_CAPABILITY_ID &&
        config.mode === "augment"
      ) {
        throw new PluginValidationError(
          "INVALID_MODE",
          `${capabilityId} supports only modes 'replace' and 'shadow'`,
        );
      }
      // Rerankers own the order or are not used: there is nothing to add to
      // and no comparison is recorded.
      if (
        capabilityId === SEARCH_RERANK_CAPABILITY_ID &&
        config.mode !== "replace"
      ) {
        throw new PluginValidationError(
          "INVALID_MODE",
          `${capabilityId} supports only mode 'replace'`,
        );
      }
      Object.assign(capabilities, {
        [capabilityId]: { mode: config.mode },
      });
    }
    return { package: packageName, capabilities };
  });

  const seenPackages = new Set<string>();
  const replaceOwners = new Map<CapabilityId, string>();
  for (const plugin of plugins) {
    if (seenPackages.has(plugin.package)) {
      throw new PluginValidationError(
        "INVALID_PROJECT_CONFIG",
        `kibi.plugins activates '${plugin.package}' more than once`,
      );
    }
    seenPackages.add(plugin.package);
    // Packages are unique and capabilities are object keys, so a
    // package/capability pair cannot repeat.
    for (const [capabilityId, config] of Object.entries(plugin.capabilities)) {
      if ((config as { mode: PluginMode }).mode === "replace") {
        const existing = replaceOwners.get(capabilityId as CapabilityId);
        if (existing !== undefined) {
          throw new PluginValidationError(
            "INVALID_PROJECT_CONFIG",
            `At most one replace provider is allowed for ${capabilityId}; both '${existing}' and '${plugin.package}' requested replace`,
          );
        }
        replaceOwners.set(capabilityId as CapabilityId, plugin.package);
      }
    }
  }

  return { plugins, ...declined };
}

function isBarePackageName(name: string): boolean {
  return !(
    name.startsWith(".") ||
    name.startsWith("/") ||
    name.includes(":") ||
    name.includes("\\")
  );
}

/**
 * The @getkibi name of a Kibi plugin or grammar pack that a project config
 * may still list under its earlier unscoped name (kibi-plugin-*,
 * kibi-lang-*). Every other name is returned unchanged.
 */
export function canonicalKibiPackageName(name: string): string {
  const legacy = /^kibi-((?:plugin|lang)-[a-z0-9][a-z0-9-]*)$/.exec(name);
  return legacy ? `@getkibi/${legacy[1]}` : name;
}

/**
 * The earlier unscoped name of a @getkibi plugin or grammar pack, or
 * undefined for any other package.
 */
export function legacyKibiPackageName(name: string): string | undefined {
  const scoped = /^@getkibi\/((?:plugin|lang)-[a-z0-9][a-z0-9-]*)$/.exec(name);
  return scoped ? `kibi-${scoped[1]}` : undefined;
}

function validateDeclinedPlugins(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new PluginValidationError(
      "INVALID_PROJECT_CONFIG",
      "kibi.declinedPlugins must be an array of package names",
    );
  }
  return value.map((entry, index) => {
    const name = requireString(
      entry,
      `kibi.declinedPlugins[${index}]`,
      "INVALID_PROJECT_CONFIG",
    );
    if (!isBarePackageName(name)) {
      throw new PluginValidationError(
        "INVALID_PACKAGE_REFERENCE",
        `kibi.declinedPlugins[${index}] must be a bare package name`,
      );
    }
    return canonicalKibiPackageName(name);
  });
}

function validateGeneratedPaths(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new PluginValidationError(
      "INVALID_PROJECT_CONFIG",
      "kibi.generatedPaths must be an array of gitignore-style globs",
    );
  }
  return value.map((entry, index) => {
    const pattern = requireString(
      entry,
      `kibi.generatedPaths[${index}]`,
      "INVALID_PROJECT_CONFIG",
    );
    // requireString has refused a blank pattern already.
    if (/^!?\//.test(pattern) || pattern.includes("\\")) {
      throw new PluginValidationError(
        "INVALID_PROJECT_CONFIG",
        `kibi.generatedPaths[${index}] must be a non-empty glob relative to the repository root, such as "src/gen/**" or "!src/gen/keep.ts"`,
      );
    }
    return pattern;
  });
}

const SCHEMA_KEYS = new Set(["dialect", "exclude", "extensions", "files"]);

function configError(message: string): never {
  throw new PluginValidationError("INVALID_PROJECT_CONFIG", message);
}

function validateGlobs(value: unknown, field: string): string[] {
  if (!Array.isArray(value))
    configError(`${field} must be an array of gitignore-style globs`);
  return value.map((entry, index) => {
    const pattern = requireString(
      entry,
      `${field}[${index}]`,
      "INVALID_PROJECT_CONFIG",
    );
    // These globs choose files that are read and run, so none may leave the root.
    if (
      /^(?:!|\/|[A-Za-z]:)|(?:^|\/)\.\.(?:\/|$)/.test(pattern) ||
      pattern.includes("\\")
    )
      configError(
        `${field}[${index}] must be a glob relative to the repository root, without "!", such as "supabase/migrations/*.sql"`,
      );
    return pattern;
  });
}

function validateSchemas(value: unknown): ProjectSchemaConfig[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) configError("kibi.schemas must be an array");
  return value.map((entry, index) => {
    const field = `kibi.schemas[${index}]`;
    if (!isRecord(entry)) configError(`${field} must be an object`);
    const unknown = Object.keys(entry).find((key) => !SCHEMA_KEYS.has(key));
    if (unknown !== undefined)
      configError(
        `${field}.${unknown} is not a schema setting; use files, dialect, extensions or exclude`,
      );
    const files = validateGlobs(entry.files, `${field}.files`);
    if (files.length === 0) configError(`${field}.files must name a glob`);
    const { dialect } = entry;
    if (dialect !== "postgresql" && dialect !== "sqlite")
      configError(
        `${field}.dialect must be "postgresql" or "sqlite", the ones Kibi reads; SQL proofs are refused on MySQL`,
      );
    if (entry.extensions !== undefined && !Array.isArray(entry.extensions))
      configError(`${field}.extensions must be an array of extension names`);
    const extensions = (entry.extensions as unknown[] | undefined)?.map(
      (name, position) =>
        requireString(
          name,
          `${field}.extensions[${position}]`,
          "INVALID_PROJECT_CONFIG",
        ),
    );
    return {
      files,
      dialect,
      ...(extensions === undefined ? {} : { extensions }),
      ...(entry.exclude === undefined
        ? {}
        : { exclude: validateGlobs(entry.exclude, `${field}.exclude`) }),
    };
  });
}

function validateDeclinedLanguagePacks(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) {
    throw new PluginValidationError(
      "INVALID_PROJECT_CONFIG",
      "kibi.declinedLanguagePacks must be an array of language pack names (@getkibi/lang-* or kibi-lang-*)",
    );
  }
  return value.map((entry, index) => {
    const name = requireString(
      entry,
      `kibi.declinedLanguagePacks[${index}]`,
      "INVALID_PROJECT_CONFIG",
    );
    if (!/^(?:@getkibi\/lang-|kibi-lang-)[a-z0-9][a-z0-9-]*$/.test(name)) {
      throw new PluginValidationError(
        "INVALID_PACKAGE_REFERENCE",
        `kibi.declinedLanguagePacks[${index}] must be a @getkibi/lang-* or kibi-lang-* package name such as @getkibi/lang-cpp`,
      );
    }
    return canonicalKibiPackageName(name);
  });
}

export function validateSemanticClassifierResult(
  value: unknown,
  options?: Readonly<{ expectedClaimKeys?: readonly string[] }>,
): SemanticClassifierResult {
  if (!isRecord(value) || !Array.isArray(value.decisions)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "semantic classifier result must include decisions[]",
    );
  }
  const seenClaimKeys = new Set<string>();
  const decisions: SemanticClassificationDecision[] = value.decisions.map(
    (decision, index) => {
      if (!isRecord(decision)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `decisions[${index}] must be an object`,
        );
      }
      const lane = requireString(
        decision.lane,
        `decisions[${index}].lane`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (!(SEMANTIC_LANES as readonly string[]).includes(lane)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `decisions[${index}].lane '${lane}' is not a supported lane`,
        );
      }
      const confidence = requireFiniteNumber(
        decision.confidence,
        `decisions[${index}].confidence`,
      );
      if (confidence < 0 || confidence > 1) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `decisions[${index}].confidence must be between 0 and 1`,
        );
      }
      const claimKey = requireString(
        decision.claimKey,
        `decisions[${index}].claimKey`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (seenClaimKeys.has(claimKey)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `duplicate decision for claimKey '${claimKey}'`,
        );
      }
      seenClaimKeys.add(claimKey);
      if (
        options?.expectedClaimKeys &&
        !options.expectedClaimKeys.includes(claimKey)
      ) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `foreign claimKey '${claimKey}' is not in the supplied classifier input`,
        );
      }
      let ambiguity: SemanticClassificationDecision["ambiguity"] | undefined;
      if (decision.ambiguity !== undefined) {
        if (!isRecord(decision.ambiguity)) {
          throw new PluginValidationError(
            "INVALID_CAPABILITY_RESULT",
            `decisions[${index}].ambiguity must be an object`,
          );
        }
        const ambiguityConfidence = requireFiniteNumber(
          decision.ambiguity.confidence,
          `decisions[${index}].ambiguity.confidence`,
        );
        if (ambiguityConfidence < 0 || ambiguityConfidence > 1) {
          throw new PluginValidationError(
            "INVALID_CAPABILITY_RESULT",
            `decisions[${index}].ambiguity.confidence must be between 0 and 1`,
          );
        }
        ambiguity = {
          ambiguous: requireBoolean(
            decision.ambiguity.ambiguous,
            `decisions[${index}].ambiguity.ambiguous`,
          ),
          confidence: ambiguityConfidence,
        };
      }
      return {
        claimKey,
        lane: lane as SemanticClassificationDecision["lane"],
        confidence,
        ...(ambiguity ? { ambiguity } : {}),
        ...(Array.isArray(decision.signals)
          ? {
              signals: decision.signals.map((signal, signalIndex) => {
                const kind = requireString(
                  signal,
                  `decisions[${index}].signals[${signalIndex}]`,
                  "INVALID_CAPABILITY_RESULT",
                );
                if (
                  !(SEMANTIC_SIGNAL_KINDS as readonly string[]).includes(kind)
                ) {
                  throw new PluginValidationError(
                    "INVALID_CAPABILITY_RESULT",
                    `decisions[${index}].signals[${signalIndex}] '${kind}' is not a supported signal`,
                  );
                }
                return kind as SemanticSignalKind;
              }),
            }
          : {}),
      };
    },
  );
  return { decisions };
}

export function validatePredicateSchema(
  value: unknown,
): PredicateSchemaDefinition {
  if (!isRecord(value)) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_SCHEMA",
      "predicate schema must be an object",
    );
  }
  const argumentNames = Array.isArray(value.argumentNames)
    ? value.argumentNames.map((entry, index) =>
        requireString(
          entry,
          `argumentNames[${index}]`,
          "INVALID_ONTOLOGY_SCHEMA",
        ),
      )
    : null;
  const argumentTypes = Array.isArray(value.argumentTypes)
    ? value.argumentTypes.map((entry, index) =>
        requireString(
          entry,
          `argumentTypes[${index}]`,
          "INVALID_ONTOLOGY_SCHEMA",
        ),
      )
    : null;
  if (argumentNames === null || argumentTypes === null) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_SCHEMA",
      "argumentNames and argumentTypes must be string arrays",
    );
  }
  if (argumentNames.length !== argumentTypes.length) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_SCHEMA",
      "argumentNames and argumentTypes must have the same length",
    );
  }
  return {
    schemaId: requireString(
      value.schemaId,
      "schemaId",
      "INVALID_ONTOLOGY_SCHEMA",
    ),
    predicateName: requireString(
      value.predicateName,
      "predicateName",
      "INVALID_ONTOLOGY_SCHEMA",
    ),
    argumentNames,
    argumentTypes,
    ...(typeof value.title === "string" ? { title: value.title } : {}),
    ...(typeof value.description === "string"
      ? { description: value.description }
      : {}),
    ...(Array.isArray(value.aliases)
      ? {
          aliases: value.aliases.map((entry, index) =>
            requireString(
              entry,
              `aliases[${index}]`,
              "INVALID_ONTOLOGY_SCHEMA",
            ),
          ),
        }
      : {}),
  };
}

export function validateOntologyMatchCandidate(
  value: unknown,
  schemas: readonly PredicateSchemaDefinition[],
): OntologyMatchCandidate {
  if (!isRecord(value)) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_CANDIDATE",
      "ontology match candidate must be an object",
    );
  }
  const schemaId = requireString(
    value.schemaId,
    "schemaId",
    "INVALID_ONTOLOGY_CANDIDATE",
  );
  const schema = schemas.find((entry) => entry.schemaId === schemaId);
  if (!schema) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_CANDIDATE",
      `Candidate schemaId '${schemaId}' is not declared by an active ontology pack`,
    );
  }
  const predicateName = requireString(
    value.predicateName,
    "predicateName",
    "INVALID_ONTOLOGY_CANDIDATE",
  );
  if (predicateName !== schema.predicateName) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_CANDIDATE",
      `Candidate predicateName '${predicateName}' does not match schema '${schema.predicateName}'`,
    );
  }
  if (!Array.isArray(value.arguments)) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_CANDIDATE",
      "arguments must be a string array",
    );
  }
  if (value.arguments.length !== schema.argumentNames.length) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_CANDIDATE",
      `Candidate arity ${value.arguments.length} does not match schema arity ${schema.argumentNames.length}`,
    );
  }
  const polarity = requireString(
    value.polarity,
    "polarity",
    "INVALID_ONTOLOGY_CANDIDATE",
  );
  if (!(ONTOLOGY_POLARITIES as readonly string[]).includes(polarity)) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_CANDIDATE",
      `Unsupported polarity '${polarity}'`,
    );
  }
  const confidence = requireFiniteNumber(value.confidence, "confidence");
  if (confidence < 0 || confidence > 1) {
    throw new PluginValidationError(
      "INVALID_ONTOLOGY_CANDIDATE",
      "confidence must be between 0 and 1",
    );
  }
  return {
    schemaId,
    predicateName,
    arguments: value.arguments.map((entry, index) =>
      requireString(entry, `arguments[${index}]`, "INVALID_ONTOLOGY_CANDIDATE"),
    ),
    polarity: polarity as OntologyMatchCandidate["polarity"],
    confidence,
    evidence: requireString(
      value.evidence,
      "evidence",
      "INVALID_ONTOLOGY_CANDIDATE",
    ),
    ...(typeof value.rationale === "string"
      ? { rationale: value.rationale }
      : {}),
  };
}

export function validateSourceAnalysisResult(
  value: unknown,
): SourceAnalysisResult {
  if (
    !isRecord(value) ||
    !isRecord(value.module) ||
    !Array.isArray(value.symbols)
  ) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "symbol analysis result must include module and symbols[]",
    );
  }
  const analysisMode = requireString(
    value.module.analysisMode,
    "module.analysisMode",
    "INVALID_CAPABILITY_RESULT",
  );
  if (analysisMode !== "parser" && analysisMode !== "fallback") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `Unsupported analysisMode '${analysisMode}'`,
    );
  }
  return {
    sourceFile: requireString(
      value.sourceFile,
      "sourceFile",
      "INVALID_CAPABILITY_RESULT",
    ),
    language: requireString(
      value.language,
      "language",
      "INVALID_CAPABILITY_RESULT",
    ),
    module: {
      title: requireString(
        value.module.title,
        "module.title",
        "INVALID_CAPABILITY_RESULT",
      ),
      language: requireString(
        value.module.language,
        "module.language",
        "INVALID_CAPABILITY_RESULT",
      ),
      analysisMode,
      ...(typeof value.module.fallbackReason === "string"
        ? { fallbackReason: value.module.fallbackReason }
        : {}),
    },
    symbols: value.symbols.map((symbol, index) => {
      if (!isRecord(symbol)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}] must be an object`,
        );
      }
      const kind = requireString(
        symbol.kind,
        `symbols[${index}].kind`,
        "INVALID_CAPABILITY_RESULT",
      );
      if (!(SOURCE_SYMBOL_KINDS as readonly string[]).includes(kind)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}].kind '${kind}' is not a supported SourceSymbolKind`,
        );
      }
      const startLine = requireFiniteNumber(
        symbol.startLine,
        `symbols[${index}].startLine`,
      );
      const startColumn = requireFiniteNumber(
        symbol.startColumn,
        `symbols[${index}].startColumn`,
      );
      const endLine = requireFiniteNumber(
        symbol.endLine,
        `symbols[${index}].endLine`,
      );
      const endColumn = requireFiniteNumber(
        symbol.endColumn,
        `symbols[${index}].endColumn`,
      );
      if (!Number.isInteger(startLine) || startLine < 1) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}].startLine must be an integer >= 1`,
        );
      }
      if (!Number.isInteger(endLine) || endLine < 1) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}].endLine must be an integer >= 1`,
        );
      }
      if (!Number.isInteger(startColumn) || startColumn < 0) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}].startColumn must be an integer >= 0`,
        );
      }
      if (!Number.isInteger(endColumn) || endColumn < 0) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}].endColumn must be an integer >= 0`,
        );
      }
      if (
        endLine < startLine ||
        (endLine === startLine && endColumn < startColumn)
      ) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}] end position must not precede start position`,
        );
      }
      return {
        name: requireString(
          symbol.name,
          `symbols[${index}].name`,
          "INVALID_CAPABILITY_RESULT",
        ),
        kind: kind as SourceSymbolKind,
        startLine,
        startColumn,
        endLine,
        endColumn,
        ...(typeof symbol.directiveText === "string"
          ? { directiveText: symbol.directiveText }
          : {}),
      };
    }),
  };
}

/** Ensure analysis sourceFile matches the requested path when provided. */
export function validateSourceAnalysisResultForPath(
  value: unknown,
  requestedPath: string,
): SourceAnalysisResult {
  const result = validateSourceAnalysisResult(value);
  if (result.sourceFile !== requestedPath) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `result sourceFile '${result.sourceFile}' does not match requested path '${requestedPath}'`,
    );
  }
  if (result.module.language !== result.language) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "module.language must match result.language",
    );
  }
  return result;
}

function requireUnitInterval(value: unknown, field: string): number {
  const number = requireFiniteNumber(value, field);
  if (number < 0 || number > 1) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `${field} must be between 0 and 1`,
    );
  }
  return number;
}

/**
 * Validate a rankSubjects result against the clauses that were sent. Every
 * choice must be one of that clause's candidates or `new_subject`; unknown or
 * duplicate claim keys are rejected so a provider cannot invent subjects.
 */
export function validateRankSubjectsResult(
  value: unknown,
  clauses: readonly {
    readonly claimKey: string;
    readonly candidates: readonly { readonly subjectKey: string }[];
  }[],
): RankSubjectsResult {
  if (!isRecord(value) || !Array.isArray(value.decisions)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "rankSubjects result must include decisions[]",
    );
  }
  const allowed = new Map(
    clauses.map((clause) => [
      clause.claimKey,
      new Set([
        NEW_SUBJECT_CHOICE as string,
        ...clause.candidates.map((candidate) => candidate.subjectKey),
      ]),
    ]),
  );
  const seen = new Set<string>();
  const decisions = value.decisions.map((decision, index) => {
    if (!isRecord(decision)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `decisions[${index}] must be an object`,
      );
    }
    const claimKey = requireString(
      decision.claimKey,
      `decisions[${index}].claimKey`,
      "INVALID_CAPABILITY_RESULT",
    );
    const choices = allowed.get(claimKey);
    if (choices === undefined) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `foreign claimKey '${claimKey}' is not in the supplied rankSubjects input`,
      );
    }
    if (seen.has(claimKey)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `duplicate decision for claimKey '${claimKey}'`,
      );
    }
    seen.add(claimKey);
    const choice = requireString(
      decision.choice,
      `decisions[${index}].choice`,
      "INVALID_CAPABILITY_RESULT",
    );
    if (!choices.has(choice)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `decisions[${index}].choice '${choice}' is neither a supplied candidate nor ${NEW_SUBJECT_CHOICE}`,
      );
    }
    return {
      claimKey,
      choice,
      confidence: requireUnitInterval(
        decision.confidence,
        `decisions[${index}].confidence`,
      ),
    };
  });
  return { decisions };
}

/** Validate a compareClaims result against the pairs that were sent. */
export function validateCompareClaimsResult(
  value: unknown,
  pairKeys: readonly string[],
): CompareClaimsResult {
  if (!isRecord(value) || !Array.isArray(value.judgments)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "compareClaims result must include judgments[]",
    );
  }
  const expected = new Set(pairKeys);
  const seen = new Set<string>();
  const judgments = value.judgments.map((judgment, index) => {
    if (!isRecord(judgment)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `judgments[${index}] must be an object`,
      );
    }
    const pairKey = requireString(
      judgment.pairKey,
      `judgments[${index}].pairKey`,
      "INVALID_CAPABILITY_RESULT",
    );
    if (!expected.has(pairKey)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `foreign pairKey '${pairKey}' is not in the supplied compareClaims input`,
      );
    }
    if (seen.has(pairKey)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `duplicate judgment for pairKey '${pairKey}'`,
      );
    }
    seen.add(pairKey);
    if (typeof judgment.sameObligation !== "boolean") {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `judgments[${index}].sameObligation must be a boolean`,
      );
    }
    return {
      pairKey,
      sameObligation: judgment.sameObligation,
      confidence: requireUnitInterval(
        judgment.confidence,
        `judgments[${index}].confidence`,
      ),
    };
  });
  return { judgments };
}

function propertyDimensionsIncompatible(
  left: PropertyValueDimension | undefined,
  right: PropertyValueDimension | undefined,
): boolean {
  if (!left || !right || left === "unknown" || right === "unknown") {
    return false;
  }
  return left !== right;
}

/**
 * Validate a rankProperties result against the clauses and candidates that
 * were sent, enforcing both candidate-set containment and physical-dimension
 * compatibility.
 */
export function validateRankPropertiesResult(
  value: unknown,
  clauses: readonly {
    readonly claimKey: string;
    readonly valueDimension?: PropertyValueDimension;
    readonly candidates: readonly {
      readonly propertyKey: string;
      readonly valueDimension?: PropertyValueDimension;
    }[];
  }[],
): RankPropertiesResult {
  if (!isRecord(value) || !Array.isArray(value.decisions)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "rankProperties result must include decisions[]",
    );
  }
  const byClause = new Map(
    clauses.map((clause) => [
      clause.claimKey,
      {
        valueDimension: clause.valueDimension,
        candidates: new Map(
          clause.candidates.map((candidate) => [
            candidate.propertyKey,
            candidate,
          ]),
        ),
      },
    ]),
  );
  const seen = new Set<string>();
  const decisions = value.decisions.map((decision, index) => {
    if (!isRecord(decision)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `decisions[${index}] must be an object`,
      );
    }
    const claimKey = requireString(
      decision.claimKey,
      `decisions[${index}].claimKey`,
      "INVALID_CAPABILITY_RESULT",
    );
    const clauseMeta = byClause.get(claimKey);
    if (clauseMeta === undefined) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `foreign claimKey '${claimKey}' is not in the supplied rankProperties input`,
      );
    }
    if (seen.has(claimKey)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `duplicate decision for claimKey '${claimKey}'`,
      );
    }
    seen.add(claimKey);
    const choice = requireString(
      decision.choice,
      `decisions[${index}].choice`,
      "INVALID_CAPABILITY_RESULT",
    );
    if (choice !== NEW_PROPERTY_CHOICE) {
      const matched = clauseMeta.candidates.get(choice);
      if (matched === undefined) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `decisions[${index}].choice '${choice}' is neither a supplied candidate nor ${NEW_PROPERTY_CHOICE}`,
        );
      }
      if (
        propertyDimensionsIncompatible(
          clauseMeta.valueDimension,
          matched.valueDimension,
        )
      ) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `decisions[${index}].choice '${choice}' has incompatible dimension '${matched.valueDimension}' for clause dimension '${clauseMeta.valueDimension}'`,
        );
      }
    }
    return {
      claimKey,
      choice,
      confidence: requireUnitInterval(
        decision.confidence,
        `decisions[${index}].confidence`,
      ),
    };
  });
  return { decisions };
}

const V2_FORBIDDEN_PROVENANCE_FIELDS = [
  "provenance",
  "provider",
  "providerStamp",
  "pluginId",
  "pluginVersion",
  "capability",
  "mode",
  "external",
  "network",
  "metered",
  "fallbackUsed",
  "model",
] as const;

const DEFAULT_V2_MAX_SYMBOLS = 100_000;
const DEFAULT_V2_MAX_INPUT_SIZE = SOURCE_ANALYSIS_V2_MAX_INPUT_CODE_UNITS;

function validateV2Limit(
  value: number | undefined,
  fallback: number,
  field: string,
): number {
  if (value === undefined) return fallback;
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `${field} must be a non-negative safe integer`,
    );
  }
  return value;
}

function validateSourceAnalysisRangeV2(
  value: unknown,
  field: string,
  lineLengths: readonly number[],
): SourceAnalysisRangeV2 {
  if (!isRecord(value)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `${field} must be a source range object`,
    );
  }
  const startLine = requireFiniteNumber(value.startLine, `${field}.startLine`);
  const startColumn = requireFiniteNumber(
    value.startColumn,
    `${field}.startColumn`,
  );
  const endLine = requireFiniteNumber(value.endLine, `${field}.endLine`);
  const endColumn = requireFiniteNumber(value.endColumn, `${field}.endColumn`);
  for (const [name, number] of [
    ["startLine", startLine],
    ["endLine", endLine],
  ] as const) {
    if (!Number.isSafeInteger(number) || number < 1) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `${field}.${name} must be a positive safe integer`,
      );
    }
  }
  for (const [name, number] of [
    ["startColumn", startColumn],
    ["endColumn", endColumn],
  ] as const) {
    if (!Number.isSafeInteger(number) || number < 0) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `${field}.${name} must be a non-negative safe integer`,
      );
    }
  }
  if (startLine > lineLengths.length || endLine > lineLengths.length) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `${field} line is outside the supplied source content`,
    );
  }
  // Both lines are within 1..lineLengths.length here.
  const startLength = lineLengths[startLine - 1] as number;
  const endLength = lineLengths[endLine - 1] as number;
  if (startColumn > startLength || endColumn > endLength) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `${field} column is outside the supplied source line`,
    );
  }
  if (
    endLine < startLine ||
    (endLine === startLine && endColumn < startColumn)
  ) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `${field} end position must not precede start position`,
    );
  }
  return { startLine, startColumn, endLine, endColumn };
}

function compareV2Position(
  left: Pick<SourceAnalysisRangeV2, "startLine" | "startColumn">,
  right: Pick<SourceAnalysisRangeV2, "startLine" | "startColumn">,
): number {
  return (
    left.startLine - right.startLine || left.startColumn - right.startColumn
  );
}

function compareV2EndPosition(
  left: Pick<SourceAnalysisRangeV2, "endLine" | "endColumn">,
  right: Pick<SourceAnalysisRangeV2, "endLine" | "endColumn">,
): number {
  return left.endLine - right.endLine || left.endColumn - right.endColumn;
}

/**
 * The clause ranges of a symbol, when it has them: sorted, not overlapping,
 * inside the symbol's lines and no more than the contract allows.
 */
function validateV2ClauseRanges(
  value: unknown,
  symbol: SourceAnalysisRangeV2,
  field: string,
): SourceAnalysisClauseRangeV2[] | undefined {
  if (value === undefined) return undefined;
  const fail = (message: string): never => {
    throw new PluginValidationError("INVALID_CAPABILITY_RESULT", message);
  };
  if (!Array.isArray(value) || value.length === 0)
    return fail(`${field} must be a non-empty array when provided`);
  if (value.length > SOURCE_ANALYSIS_V2_MAX_CLAUSE_RANGES)
    return fail(
      `${field} exceeds the ${SOURCE_ANALYSIS_V2_MAX_CLAUSE_RANGES} range limit`,
    );
  let previousEnd = 0;
  // `Array.from` visits the holes of a sparse array, which `map` would keep.
  return Array.from(value, (range: unknown, index) => {
    const at = `${field}[${index}]`;
    if (!isRecord(range)) return fail(`${at} must be a line range object`);
    const { startLine, endLine } = range;
    if (!Number.isInteger(startLine) || !Number.isInteger(endLine))
      return fail(`${at} must have integer startLine and endLine`);
    const start = startLine as number;
    const end = endLine as number;
    if (end < start) return fail(`${at} must not end before it starts`);
    if (start < symbol.startLine || end > symbol.endLine)
      return fail(`${at} must be inside its symbol range`);
    if (start <= previousEnd)
      return fail(`${at} must start after the range before it ends`);
    previousEnd = end;
    return { startLine: start, endLine: end };
  });
}

function validateOptionalV2String(
  record: Record<string, unknown>,
  key: "qualifiedName" | "containerName" | "nativeKind" | "signature",
  field: string,
): string | undefined {
  if (record[key] === undefined) return undefined;
  return requireString(record[key], field, "INVALID_CAPABILITY_RESULT");
}

/**
 * Validate an untrusted v2 result against the exact source path and content
 * supplied to the extractor. Columns use JavaScript UTF-16 code units and
 * line splitting preserves CRLF boundaries.
 */
export function validateSourceAnalysisResultV2(
  value: unknown,
  input: SymbolExtractorV2AnalyzeInput,
  options?: ValidateSourceAnalysisResultV2Options,
): SourceAnalysisResultV2 {
  if (!isRecord(value)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "symbol analysis v2 result must be an object",
    );
  }
  for (const field of V2_FORBIDDEN_PROVENANCE_FIELDS) {
    if (Object.hasOwn(value, field)) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `symbol analysis v2 result must not provide host provenance field '${field}'`,
      );
    }
  }
  if (!isRecord(input)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "symbol analysis v2 input must include path and content",
    );
  }
  if (typeof input.path !== "string" || input.path.trim().length === 0) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "input.path must be a non-empty string",
    );
  }
  const requestedPath = input.path;
  if (typeof input.content !== "string") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "input.content must be a string",
    );
  }
  if (input.language !== undefined && typeof input.language !== "string") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "input.language must be a string when provided",
    );
  }

  const maxSymbols = validateV2Limit(
    options?.maxSymbols,
    DEFAULT_V2_MAX_SYMBOLS,
    "maxSymbols",
  );
  const maxInputSize = validateV2Limit(
    options?.maxInputSize,
    DEFAULT_V2_MAX_INPUT_SIZE,
    "maxInputSize",
  );
  const inputExceedsLimit = input.content.length > maxInputSize;
  if (value.contractVersion !== "kibi.symbol-extractor.v2") {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "contractVersion must be 'kibi.symbol-extractor.v2'",
    );
  }
  const status = requireString(
    value.status,
    "status",
    "INVALID_CAPABILITY_RESULT",
  );
  if (
    !(["ok", "partial", "unsupported", "failed"] as const).includes(
      status as SourceAnalysisStatusV2,
    )
  ) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `Unsupported symbol analysis status '${status}'`,
    );
  }
  if (!Array.isArray(value.symbols)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "symbol analysis v2 result must include symbols[]",
    );
  }
  const sourceSymbols = value.symbols;
  if (sourceSymbols.length > maxSymbols) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `symbols[] exceeds the ${maxSymbols} symbol limit`,
    );
  }
  if (!Array.isArray(value.diagnostics)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "symbol analysis v2 result must include diagnostics[]",
    );
  }
  if (!Array.isArray(value.uncoveredRanges)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "symbol analysis v2 result must include uncoveredRanges[]",
    );
  }
  if (value.sourceFile !== requestedPath) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `result sourceFile '${String(value.sourceFile)}' does not match requested path '${requestedPath}'`,
    );
  }

  // Oversized input still needs a representable host-level failure result.
  // Accept only a failure with no source-derived ranges, so validation does
  // not split or scan the over-limit content to establish line coordinates.
  if (inputExceedsLimit) {
    if (status !== "failed") {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        `input.content exceeds the ${maxInputSize} UTF-16 code unit limit; oversized input requires a failed result`,
      );
    }
    if (sourceSymbols.length > 0) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        "oversized failed input must not include symbols",
      );
    }
    if (value.uncoveredRanges.length > 0) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        "oversized failed input must not include uncovered source ranges",
      );
    }
    if (
      value.diagnostics.some(
        (diagnostic) => isRecord(diagnostic) && diagnostic.range !== undefined,
      )
    ) {
      throw new PluginValidationError(
        "INVALID_CAPABILITY_RESULT",
        "oversized failed input diagnostics must not include source ranges",
      );
    }
  }

  const lineLengths = inputExceedsLimit
    ? // rationale: an oversized failed result has no ranges left to check.
      // Stryker disable next-line ArrayDeclaration
      []
    : input.content.split(/\r\n|\n|\r/).map((line) => line.length);
  const legacy = validateSourceAnalysisResult(value);
  if (legacy.module.language !== legacy.language) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "module.language must match result.language",
    );
  }
  const symbols: SourceSymbolAnalysisV2[] = legacy.symbols.map(
    (legacySymbol, index) => {
      // validateSourceAnalysisResult has checked every entry is a record.
      const sourceSymbol = sourceSymbols[index] as Record<string, unknown>;
      const symbolRange = validateSourceAnalysisRangeV2(
        sourceSymbol,
        `symbols[${index}]`,
        lineLengths,
      );
      const qualifiedName = validateOptionalV2String(
        sourceSymbol,
        "qualifiedName",
        `symbols[${index}].qualifiedName`,
      );
      const containerName = validateOptionalV2String(
        sourceSymbol,
        "containerName",
        `symbols[${index}].containerName`,
      );
      const nativeKind = validateOptionalV2String(
        sourceSymbol,
        "nativeKind",
        `symbols[${index}].nativeKind`,
      );
      const signature = validateOptionalV2String(
        sourceSymbol,
        "signature",
        `symbols[${index}].signature`,
      );
      if (
        sourceSymbol.directiveText !== undefined &&
        typeof sourceSymbol.directiveText !== "string"
      ) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}].directiveText must be a string when provided`,
        );
      }
      if (
        sourceSymbol.callable !== undefined &&
        typeof sourceSymbol.callable !== "boolean"
      ) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}].callable must be a boolean when provided`,
        );
      }
      if (
        sourceSymbol.exported !== undefined &&
        typeof sourceSymbol.exported !== "boolean"
      ) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `symbols[${index}].exported must be a boolean when provided`,
        );
      }
      const clauses = validateV2ClauseRanges(
        sourceSymbol.clauses,
        symbolRange,
        `symbols[${index}].clauses`,
      );
      let nameRange: SourceAnalysisRangeV2 | undefined;
      if (sourceSymbol.nameRange !== undefined) {
        nameRange = validateSourceAnalysisRangeV2(
          sourceSymbol.nameRange,
          `symbols[${index}].nameRange`,
          lineLengths,
        );
        if (
          compareV2Position(nameRange, symbolRange) < 0 ||
          compareV2EndPosition(nameRange, symbolRange) > 0
        ) {
          throw new PluginValidationError(
            "INVALID_CAPABILITY_RESULT",
            `symbols[${index}].nameRange must be inside its symbol range`,
          );
        }
      }
      return {
        ...legacySymbol,
        ...(qualifiedName !== undefined ? { qualifiedName } : {}),
        ...(containerName !== undefined ? { containerName } : {}),
        ...(nativeKind !== undefined ? { nativeKind } : {}),
        ...(signature !== undefined ? { signature } : {}),
        ...(nameRange !== undefined ? { nameRange } : {}),
        ...(sourceSymbol.callable === true ? { callable: true } : {}),
        ...(sourceSymbol.exported === false ? { exported: false } : {}),
        ...(clauses !== undefined ? { clauses } : {}),
        ...(clauses !== undefined && sourceSymbol.apart === true
          ? { apart: true as const }
          : {}),
      };
    },
  );
  const diagnostics: SourceAnalysisDiagnosticV2[] = value.diagnostics.map(
    (diagnostic, index) => {
      if (!isRecord(diagnostic)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `diagnostics[${index}] must be an object`,
        );
      }
      let range: SourceAnalysisRangeV2 | undefined;
      if (diagnostic.range !== undefined) {
        range = validateSourceAnalysisRangeV2(
          diagnostic.range,
          `diagnostics[${index}].range`,
          lineLengths,
        );
      }
      return {
        code: requireString(
          diagnostic.code,
          `diagnostics[${index}].code`,
          "INVALID_CAPABILITY_RESULT",
        ),
        message: requireString(
          diagnostic.message,
          `diagnostics[${index}].message`,
          "INVALID_CAPABILITY_RESULT",
        ),
        ...(range !== undefined ? { range } : {}),
      };
    },
  );
  const uncoveredRanges: SourceAnalysisUncoveredRangeV2[] =
    value.uncoveredRanges.map((entry, index) => {
      if (!isRecord(entry)) {
        throw new PluginValidationError(
          "INVALID_CAPABILITY_RESULT",
          `uncoveredRanges[${index}] must be an object`,
        );
      }
      return {
        ...validateSourceAnalysisRangeV2(
          entry,
          `uncoveredRanges[${index}]`,
          lineLengths,
        ),
        reason: requireString(
          entry.reason,
          `uncoveredRanges[${index}].reason`,
          "INVALID_CAPABILITY_RESULT",
        ),
      };
    });

  if (status !== "ok" && diagnostics.length === 0) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `status '${status}' requires at least one diagnostic`,
    );
  }
  if (status === "partial" && uncoveredRanges.length === 0) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "status 'partial' requires at least one uncovered range",
    );
  }
  if (status === "ok" && uncoveredRanges.length > 0) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      "status 'ok' cannot include uncovered ranges; use 'partial'",
    );
  }
  if ((status === "failed" || status === "unsupported") && symbols.length > 0) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY_RESULT",
      `status '${status}' must not include symbols`,
    );
  }

  return {
    contractVersion: "kibi.symbol-extractor.v2",
    status: status as SourceAnalysisStatusV2,
    sourceFile: input.path,
    language: legacy.language,
    module: legacy.module,
    symbols,
    diagnostics,
    uncoveredRanges,
  };
}

const CHECK_POLICY_ID_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const PREDICATE_NAME_PATTERN = /^[a-z][a-z0-9_]*$/;

function invalidPolicy(message: string): PluginValidationError {
  return new PluginValidationError("INVALID_CHECK_POLICY", message);
}

function policyString(value: unknown, field: string): string {
  return requireString(value, field, "INVALID_CHECK_POLICY");
}

function policyId(value: unknown, field: string): string {
  const id = policyString(value, field);
  if (!CHECK_POLICY_ID_PATTERN.test(id)) {
    throw invalidPolicy(`${field} must be kebab-case`);
  }
  return id;
}

function policyStringList(
  value: unknown,
  field: string,
  nonEmpty: boolean,
): string[] {
  if (!Array.isArray(value) || (nonEmpty && value.length === 0)) {
    throw invalidPolicy(
      `${field} must be ${nonEmpty ? "a non-empty" : "an"} array of strings`,
    );
  }
  return value.map((entry, index) => policyString(entry, `${field}[${index}]`));
}

function policyPredicateNames(value: unknown, field: string): string[] {
  const names = policyStringList(value, field, true);
  for (const [index, name] of names.entries()) {
    if (!PREDICATE_NAME_PATTERN.test(name)) {
      throw invalidPolicy(`${field}[${index}] must be a snake_case name`);
    }
  }
  return names;
}

function policyPredicateName(value: unknown, field: string): string {
  return policyPredicateNames([value], field)[0] as string;
}

function policyArgumentIndex(value: unknown, field: string): number {
  // Number.isInteger is false for every non-number.
  if (!Number.isInteger(value) || (value as number) < 0) {
    throw invalidPolicy(`${field} must be a non-negative integer`);
  }
  return value as number;
}

function policyRegex(value: unknown, field: string): string {
  const pattern = policyString(value, field);
  try {
    new RegExp(pattern);
  } catch {
    throw invalidPolicy(`${field} must be a valid regular expression`);
  }
  return pattern;
}

function validateOwnershipRule(
  value: unknown,
  field: string,
): CheckPolicyOwnershipRule {
  if (!isRecord(value)) throw invalidPolicy(`${field} must be an object`);
  return {
    id: policyId(value.id, `${field}.id`),
    description: policyString(value.description, `${field}.description`),
    include: policyStringList(value.include, `${field}.include`, true),
    ...(value.exclude !== undefined
      ? {
          exclude: policyStringList(value.exclude, `${field}.exclude`, false),
        }
      : {}),
    ...(value.symbolTitlePattern !== undefined
      ? {
          symbolTitlePattern: policyRegex(
            value.symbolTitlePattern,
            `${field}.symbolTitlePattern`,
          ),
        }
      : {}),
    requirePredicates: policyPredicateNames(
      value.requirePredicates,
      `${field}.requirePredicates`,
    ),
    ...(value.exemptTag !== undefined
      ? { exemptTag: policyString(value.exemptTag, `${field}.exemptTag`) }
      : {}),
  };
}

function validateMarkerRule(
  value: unknown,
  field: string,
): CheckPolicyMarkerRule {
  if (!isRecord(value)) throw invalidPolicy(`${field} must be an object`);
  const siblingExtensions =
    value.siblingExtensions !== undefined
      ? policyStringList(
          value.siblingExtensions,
          `${field}.siblingExtensions`,
          false,
        )
      : undefined;
  for (const [index, extension] of (siblingExtensions ?? []).entries()) {
    if (!/^\.[a-z0-9]+$/.test(extension)) {
      throw invalidPolicy(
        `${field}.siblingExtensions[${index}] must look like '.html'`,
      );
    }
  }
  return {
    id: policyId(value.id, `${field}.id`),
    description: policyString(value.description, `${field}.description`),
    patternPredicate: policyPredicateName(
      value.patternPredicate,
      `${field}.patternPredicate`,
    ),
    patternArgument: policyArgumentIndex(
      value.patternArgument,
      `${field}.patternArgument`,
    ),
    markerPredicate: policyPredicateName(
      value.markerPredicate,
      `${field}.markerPredicate`,
    ),
    markerPatternArgument: policyArgumentIndex(
      value.markerPatternArgument,
      `${field}.markerPatternArgument`,
    ),
    markerArgument: policyArgumentIndex(
      value.markerArgument,
      `${field}.markerArgument`,
    ),
    ...(siblingExtensions !== undefined ? { siblingExtensions } : {}),
  };
}

function uniqueRuleIds(
  rules: readonly { readonly id: string }[],
  field: string,
): void {
  const seen = new Set<string>();
  for (const rule of rules) {
    if (seen.has(rule.id)) {
      throw invalidPolicy(`${field} repeats rule id '${rule.id}'`);
    }
    seen.add(rule.id);
  }
}

/**
 * Validate a `kibi.check-policy.v1` document. Kibi runs this on the data it
 * reads from a plugin package before any rule uses it.
 */
export function validateCheckPolicyDocument(
  value: unknown,
): CheckPolicyDocument {
  if (!isRecord(value)) {
    throw invalidPolicy("check policy document must be an object");
  }
  if (value.contractVersion !== CHECK_POLICY_CONTRACT_VERSION) {
    throw invalidPolicy(
      `check policy contractVersion must be '${CHECK_POLICY_CONTRACT_VERSION}'`,
    );
  }
  const ownership =
    value.ownership !== undefined
      ? (() => {
          if (!Array.isArray(value.ownership)) {
            throw invalidPolicy("ownership must be an array");
          }
          return value.ownership.map((rule, index) =>
            validateOwnershipRule(rule, `ownership[${index}]`),
          );
        })()
      : // rationale: an absent list adds no rule ids and is left out.
        // Stryker disable next-line ArrayDeclaration
        [];
  const markers =
    value.markers !== undefined
      ? (() => {
          if (!Array.isArray(value.markers)) {
            throw invalidPolicy("markers must be an array");
          }
          return value.markers.map((rule, index) =>
            validateMarkerRule(rule, `markers[${index}]`),
          );
        })()
      : // rationale: an absent list adds no rule ids and is left out.
        // Stryker disable next-line ArrayDeclaration
        [];
  uniqueRuleIds([...ownership, ...markers], "check policy");
  return {
    contractVersion: CHECK_POLICY_CONTRACT_VERSION,
    id: policyId(value.id, "id"),
    title: policyString(value.title, "title"),
    ...(value.ownership !== undefined ? { ownership } : {}),
    ...(value.markers !== undefined ? { markers } : {}),
  };
}

function validateCheckPolicy(value: unknown): CheckPolicyV1 {
  if (!isRecord(value)) {
    throw new PluginValidationError(
      "INVALID_CAPABILITY",
      "checkPolicy must be an object with id and document",
    );
  }
  return {
    id: requireString(value.id, "checkPolicy.id", "INVALID_CAPABILITY"),
    document: validateCheckPolicyDocument(value.document),
  };
}
