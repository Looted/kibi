/**
 * Canonical first-party runtime surface. Adapters import this package rather
 * than reaching through CLI implementation paths. The exports below are
 * intentionally explicit: adding a CLI module does not silently widen the
 * runtime package contract.
 */
export type {
  Clock,
  OperationContext,
  OperationPlugins,
  OperationRuntime,
  OperationProgress,
  ProgressReporter,
  RuntimeOptions,
  RuntimeOperationSpec,
  PrologPort,
  PrologQueryResult,
  FilesystemPort,
  GitPort,
  NetworkPort,
  EngineCommandV1 as CliEngineCommandV1,
  EnginePort as CliEnginePort,
} from "@getkibi/cli/operations/runtime-types";
export type { EngineCommandV1, EnginePort } from "./engine.js";
export { executeOperation } from "@getkibi/cli/operations/runtime-types";
export type {
  KibiResult,
  KibiResultStatus,
  OperationContent,
  OperationEffect,
  OperationInputOf,
  OperationName,
  OperationOutputOf,
  OperationRegistry,
  OperationResult,
  OperationSpec,
} from "@getkibi/cli/operations";
export {
  VALID_ENTITY_TYPES,
  OPERATION_CATALOG,
  MODEL_ROUTES,
  SKILL_ROUTES,
  dispatchComposite,
  modelSpec,
  skillsSpec,
  applyPlanSpec,
  planBootstrapSpec,
  checkSpec,
  prepareImpactReviewSpec,
  executePrepareImpactReview,
  compileIntentSpec,
  coverageSpec,
  deleteSpec,
  dedupeEntities,
  executeApplyPlan,
  preflightApplyPlan,
  executePlanBootstrap,
  advertisedInputSchema,
  operationInputShapeLines,
  executeCompileIntent,
  executeCoverage,
  executeIngestProof,
  executeFindGaps,
  executeGraph,
  executeIntentSearch,
  executeQuery,
  executeSearch,
  executeSemanticAdvisor,
  executeStatus,
  buildEntityGoal,
  findGapsSpec,
  getSpec,
  graphSpec,
  ingestProofSpec,
  loadEntities,
  listSpecs,
  modelRequirementSpec,
  nodeFilesystem,
  nodeGit,
  nodeNetwork,
  paginateResults,
  presentBootstrap,
  querySpec,
  searchSpec,
  selectBootstrapCandidates,
  semanticAdvisorSpec,
  sparqlRemoteSpec,
  statusSpec,
  suggestPredicatesSpec,
  upsertSpec,
  validateEntityType,
  validateUpsertSpec,
  withContractDefaults,
  TEST_PLAN_LANGUAGES,
  TEST_PLAN_VERSION,
  deriveTestPlan,
  analyzeTestOracleStrength,
  parseLcovExecutedLines,
  verifyTraceCoverage,
  planSymbolSpanMicroMutations,
  executeDeriveTestPlan,
  testPlanRoute,
} from "@getkibi/cli/operations";
export type {
  DeriveTestPlanArgs,
  DeriveTestPlanInput,
  ForbiddenMockSymbol,
  SkippedObligation,
  TestPlanLanguage,
  TestPlanResult,
  TestPlanTemplate,
  OracleFindingKind,
  OracleStrengthFinding,
  OracleStrengthOptions,
  OracleStrengthReport,
  SymbolLineSpan,
  SymbolTraceVerification,
  TraceCoverageResult,
  LcovFileCoverage,
  TraceRoots,
  MicroMutationSite,
  TestPlanUpsertSpec,
} from "@getkibi/cli/operations";
export type {
  ImpactReviewPreparationScope,
  PrepareImpactReviewInput,
} from "@getkibi/cli/operations";
export type { BootstrapAction, BootstrapPlanV1 } from "@getkibi/cli/operations";
export {
  skillsListSpec,
  skillsLoadSpec,
  skillsReadSpec,
} from "./skill-operations.js";
export type {
  ActivationPolicy,
  BootstrapContext,
  PlanBootstrapArgs,
  PlanBootstrapResult,
  Candidate,
  DiscoverySummary,
  SourceOnlySignal,
  CoverageInput,
  LegacyMigrationPlan,
  MigrationPlan,
  RepairPlan,
  EntityQueryInput,
} from "@getkibi/cli/operations";
export type {
  QueryInput,
  QueryPayload,
  SearchInput,
  SearchPayload,
  StatusInput,
  StatusPayload,
} from "@getkibi/cli/operations";
export type {
  ModelRequirementArgs,
  ModelRequirementResult,
} from "@getkibi/cli/operations/modeling/model-requirement";
export {
  estimateNormativeSignalConfidence,
  extractRequirementClaim,
  getWorkspaceMigrationWarning,
  strictWriteSetToApplyPlan,
  writeSetPrimaryEntityId,
} from "@getkibi/cli/operations/modeling/model-requirement";
export type {
  SemanticAdvisorArgs,
  SemanticAdvisorOperationResult,
} from "@getkibi/cli/operations/semantic-advisor/types";
export type {
  BindingProvenance,
  PredicateScoreComponents,
  PredicateSuggestion,
  RecommendedPredicateSchema,
  SuggestPredicatesArgs,
  SuggestPredicatesResult,
} from "@getkibi/cli/operations/modeling/suggest-predicates";
export type {
  DeleteInput,
  DeletePayload,
  UpsertInput,
  UpsertPayload,
  ValidateUpsertPayload,
  ValidatedUpsert,
} from "@getkibi/cli/operations/mutation/types";
export { executeDelete } from "@getkibi/cli/operations/mutation/delete";
export { executeUpsertRequest } from "@getkibi/cli/operations/mutation/implemented-by";
export { executeUpsert } from "@getkibi/cli/operations/mutation/upsert";
export { validateUpsertInput } from "@getkibi/cli/operations/mutation/validation";
export {
  formatInvalidRelationshipError,
  formatInvalidRelationshipTuple,
  formatRelationshipSourceMismatch,
  validateLiveRelationshipTargets,
} from "@getkibi/cli/operations/mutation/relationships";
export { setSymbolRefreshForTests } from "@getkibi/cli/operations/mutation/symbol-refresh";
export {
  acquireSymbolCompilerLock,
  releaseSymbolCompilerLock,
  withSymbolCompilerLock,
} from "@getkibi/cli/operations/mutation/symbol-compiler-lock";
export {
  modelRequirementClaims,
  buildStrictWriteSet,
} from "@getkibi/cli/public/check-types";
export { analyzeChangedFileImpact } from "@getkibi/cli/public/impact-diagnostics";
export {
  RULE_NAMES,
  RULES,
  getCanonicalRules,
  getDefaultRules,
  getEffectiveRules,
  getRuleDefinition,
  getRuleEnforcementClass,
  isCanonicalRule,
  ruleRunsByDefault,
} from "@getkibi/cli/public/check-types";
export type {
  RuleDefinition,
  RuleEnforcementClass,
  StrictWriteSet,
  Violation,
} from "@getkibi/cli/public/check-types";
export type {
  ChangedFileImpactResult,
  QualityDiagnostic,
} from "@getkibi/cli/public/impact-diagnostics";
export {
  branchStorePath,
  branchStoreManifestPath,
  branchStoresRoot,
  branchStoreKey,
  resolveActiveBranch,
  resolveBranchAttachment,
  isValidBranchName,
  copyCleanSnapshot,
  ensureBranchStoreManifest,
  getBranchDiagnostic,
} from "@getkibi/cli/public/branch-resolver";
export {
  BranchResolutionFailure,
  GitRequired,
  KIBI_PROTOCOL_VERSION,
  KbRejection,
  RESULT_BUDGET_CHARS,
  RESULT_CEILING_CHARS,
  RESULT_TOO_LARGE,
  RESULT_TRUNCATED,
  appendPayloadCountField,
  codedErrorOf,
  fitOperationResult,
  isKbRejection,
  publicRejectionCode,
  redactCredentialValues,
  refusalWithoutCopies,
  withCallSecrets,
  withoutCopies,
  withoutFieldSecrets,
  normalizeResultPayload,
  operationData,
  prepareOperationInput,
  LOSSY_RETRY_REASON,
  NOT_READY_PREFIX,
  RETRY_REASON,
  resultVersion,
  retryAction,
  retryOf,
  toKibiResult,
  withInputAliases,
} from "@getkibi/cli/operations/result-envelope";
export type {
  CodedErrorFields,
  InputRecovery,
  NormalizedResultPayload,
  RetryAction,
} from "@getkibi/cli/operations/result-envelope";
export { searchUsageFields } from "@getkibi/cli/search-usage";
export type { SearchTrace } from "@getkibi/cli/search-usage";
export * from "@getkibi/cli/public/branch-resolver";
export {
  EngineClient,
  EngineQueryLimitError,
  QUERY_LIMIT_EXCEEDED_CODE,
  engineSocketPath,
  queryLimitExceededOf,
} from "@getkibi/cli/engine";
export type {
  EngineLimitExceeded,
  EngineQueryLimits,
} from "@getkibi/cli/engine";
export {
  PrologProcess,
  getPrologTimeoutMs,
  resolveKbPlPath,
} from "@getkibi/cli/prolog";
export {
  escapeAtomContent,
  splitTopLevel,
  useCoreModuleGoal,
} from "@getkibi/cli/prolog/codec";
// The socket request envelope is intentionally not part of the runtime public
// surface; adapters use EnginePort and EngineCommandV1 instead.
export { createCliRuntime } from "@getkibi/cli/runtime/cli-runtime";

export {
  CapabilityRegistry,
  CapabilityRegistryCache,
  createCapabilityRegistry,
  createCapabilityRegistryCache,
  createStubBuiltinPlugin,
  ensureCapabilityRegistry,
  allowsExternalSemanticClassifier,
  EXTERNAL_SEMANTIC_CLASSIFIER_OPERATIONS,
  SourceAnalysisService,
  composeSemanticClassification,
  composeOntologyCatalog,
  composeOntologyMatches,
  loadPluginPackage,
  readProjectKibiConfig,
  resolveProjectLocalPackage,
} from "@getkibi/cli/plugins";
export type {
  BuiltinPluginFactory,
  CapabilityModeResolution,
  CapabilityProviderBinding,
  CapabilityRegistryOptions,
  ComposedOntologyCatalog,
  ComposedSemanticClassifierResult,
  ExternalSemanticClassifierOperation,
  HostSourceAnalysisResult,
  LoadedPlugin,
  StampedOntologyCandidate,
} from "@getkibi/cli/plugins";

export { createRepoIgnorePolicy } from "@getkibi/cli/ignore-policy";
export type { IgnorePolicy } from "@getkibi/cli/ignore-policy";
export {
  extractFromManifest,
  extractFromManifestString,
  readManifestWithCoordinateOverlay,
} from "@getkibi/cli/extractors/manifest";
export type { ExtractionResult as ManifestExtractionResult } from "@getkibi/cli/extractors/manifest";
export {
  extractFromMarkdown,
  extractFromMarkdownString,
  inferTypeFromPath,
} from "@getkibi/cli/extractors/markdown";
export type { ExtractionResult as MarkdownExtractionResult } from "@getkibi/cli/extractors/markdown";
export {
  analyzeSourceText,
  enrichSymbolCoordinates,
} from "@getkibi/cli/extractors/symbols-coordinator";
export type {
  ManifestSymbolEntry,
  SourceAnalysisResult,
  SourceModuleAnalysis,
  SourceSymbolAnalysis,
} from "@getkibi/cli/extractors/symbols-coordinator";

export {
  bootstrapKibiEnvironment,
  getLastBootstrapResult,
  inspectSecretSource,
  isSecretAvailable,
  isWorkspaceEnvKeyAllowed,
  parseEnvContent,
  resetKibiEnvironmentBootstrapStateForTests,
  resolveEnvFilePath,
  resolveKibiProjectEnvPath,
  resolveKibiUserEnvPath,
  resolveKibiWorkspaceRoot,
  secretSourceFromBootstrap,
  KIBI_LEGACY_ENV_FILE,
  KIBI_PROJECT_ENV_FILE,
} from "@getkibi/cli/env-bootstrap";
export type {
  BootstrapKibiEnvironmentOptions,
  BootstrapKibiEnvironmentResult,
  EnvValueSource,
  InspectSecretSourceOptions,
} from "@getkibi/cli/env-bootstrap";

/** Canonical bundled-skill registry used by first-party adapters. */
export {
  listBundledSkills,
  loadBundledSkill,
  readBundledSkillResource,
  loadBundledSkillFrom,
  readBundledSkillResourceFrom,
  resetBundledSkillsDir,
  setBundledSkillsDir,
  validateSkillBundle,
} from "./skills.js";
export type { SkillBundle, SkillManifest } from "./skills.js";
export {
  KB_DEPENDENCY_ARGUMENT,
  KB_DEPENDENCY_ENV,
  KbDependencyError,
  type ResolvedKbDependency,
  kbDependencyArgument,
  kbDependencyLabel,
  resolveKbDependency,
  withoutKbDependencyArgument,
} from "@getkibi/cli/dependencies";
/**
 * The fixed telemetry signals of an operation. kibi-mcp reads them here, from
 * the same bundle that threw the error, so a rejection is recognized by class
 * and no kibi-cli install is needed beside the server.
 */
export { operationTelemetrySignals } from "@getkibi/cli/telemetry-details";
export {
  FORBIDDEN_RUNTIME_IMPORT_PREFIXES,
  FORBIDDEN_MCP_DEPENDENCIES,
  findForbiddenLayerImports,
  type LayerBoundaryViolation,
} from "./layers.js";
export {
  SEMANTIC_ADVISOR_VERSION,
  analyzeSemanticAdvisorInput,
  semanticClaimKey,
} from "@getkibi/cli/operations/semantic-advisor/analyze-prose";
export {
  evaluateProseCoverageCorpus,
  type ProseCoverageCase,
} from "@getkibi/cli/operations/semantic-advisor/prose-coverage-evaluator";
export {
  parseEntityFromBinding,
  parseEntityFromList,
  parseListOfLists,
  parsePrologValue,
  parsePropertyList,
} from "@getkibi/cli/prolog/codec";
export {
  coordinateIdentityHash,
  coordinateSourceHash,
} from "@getkibi/cli/extractors/symbol-coordinates";
export { refreshSymbolCoordinatesForManifest } from "@getkibi/cli/operations/mutation/symbol-refresh";
export {
  type CodeCertificate,
  arithmeticCertificate,
  exhaustiveCertificate,
  writeCodeCertificate,
} from "@getkibi/cli/proof-certificates";
