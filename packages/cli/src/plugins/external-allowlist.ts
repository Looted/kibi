/**
 * External capability plugins may be imported only from these operation
 * boundaries. sync / check / validate-upsert / upsert / migration / status /
 * proof / doctor / coverage / suggest-predicates must never import a
 * third-party plugin module — allowlisting the classifier call is not enough.
 */
export const EXTERNAL_SEMANTIC_CLASSIFIER_OPERATIONS = [
  "kb_semantic_advisor",
  "kb_compile_intent",
  "kb_plan_bootstrap",
] as const;

export type ExternalSemanticClassifierOperation =
  (typeof EXTERNAL_SEMANTIC_CLASSIFIER_OPERATIONS)[number];

const ALLOWED = new Set<string>(EXTERNAL_SEMANTIC_CLASSIFIER_OPERATIONS);

export function allowsExternalSemanticClassifier(
  operationName: string,
): boolean {
  return ALLOWED.has(operationName);
}

/**
 * Operations that may call external kibi.vocabulary-alignment.v1 providers.
 * kb_check and every other operation stay builtin-only: vocabulary alignment is
 * modeling-time advice and never participates in pass/fail checks.
 */
export const EXTERNAL_VOCABULARY_ALIGNMENT_OPERATIONS = [
  "kb_model_requirement",
  "kb_plan_bootstrap",
] as const;

export function allowsExternalVocabularyAlignment(
  operationName: string,
): boolean {
  return (
    EXTERNAL_VOCABULARY_ALIGNMENT_OPERATIONS as readonly string[]
  ).includes(operationName);
}

/**
 * Operations that may call external kibi.property-alignment.v1 providers.
 * Mirrors vocabulary alignment: modeling-time advice only, never kb_check.
 */
export const EXTERNAL_PROPERTY_ALIGNMENT_OPERATIONS = [
  "kb_model_requirement",
  "kb_plan_bootstrap",
] as const;

export function allowsExternalPropertyAlignment(
  operationName: string,
): boolean {
  return (EXTERNAL_PROPERTY_ALIGNMENT_OPERATIONS as readonly string[]).includes(
    operationName,
  );
}

/**
 * Operations that may call external kibi.onboarding-harvester.v1 providers.
 * Onboarding harvesting runs only during read-only bootstrap planning.
 */
export const EXTERNAL_ONBOARDING_HARVESTER_OPERATIONS = [
  "kb_plan_bootstrap",
] as const;

export function allowsExternalOnboardingHarvester(
  operationName: string,
): boolean {
  return (
    EXTERNAL_ONBOARDING_HARVESTER_OPERATIONS as readonly string[]
  ).includes(operationName);
}

/**
 * Read-only planning operations where external providers are permitted ONLY
 * when they declare `permissions.network === false`, keeping plans offline,
 * deterministic, and hash-stable.
 */
export const EXTERNAL_OFFLINE_ONLY_OPERATIONS = ["kb_plan_bootstrap"] as const;

export function requiresOfflineExternalProvider(
  operationName: string,
): boolean {
  return (EXTERNAL_OFFLINE_ONLY_OPERATIONS as readonly string[]).includes(
    operationName,
  );
}

export function filterResolutionForOperation<
  TBinding extends Readonly<{ permissions: Readonly<{ network: boolean }> }>,
>(
  resolution: Readonly<{
    builtin: TBinding;
    replace: TBinding | null;
    augment: readonly TBinding[];
    shadow: readonly TBinding[];
  }>,
  operationName: string,
): Readonly<{
  builtin: TBinding;
  replace: TBinding | null;
  augment: readonly TBinding[];
  shadow: readonly TBinding[];
}> {
  if (!requiresOfflineExternalProvider(operationName)) return resolution;
  return {
    builtin: resolution.builtin,
    replace:
      resolution.replace?.permissions.network === false
        ? resolution.replace
        : null,
    augment: resolution.augment.filter(
      (binding) => binding.permissions.network === false,
    ),
    shadow: resolution.shadow.filter(
      (binding) => binding.permissions.network === false,
    ),
  };
}

/**
 * Operations that may call external kibi.search-hints.v1 providers. Hints are
 * advice next to a search answer; checks, proofs and every write stay
 * builtin-only.
 */
export const EXTERNAL_SEARCH_HINTS_OPERATIONS = ["kb_search"] as const;

export function allowsExternalSearchHints(operationName: string): boolean {
  return (EXTERNAL_SEARCH_HINTS_OPERATIONS as readonly string[]).includes(
    operationName,
  );
}

/**
 * Operations that may call external kibi.search-rerank.v1 providers. A
 * reranker only orders the cards of a search answer.
 */
export const EXTERNAL_SEARCH_RERANK_OPERATIONS = ["kb_search"] as const;

export function allowsExternalSearchRerank(operationName: string): boolean {
  return (EXTERNAL_SEARCH_RERANK_OPERATIONS as readonly string[]).includes(
    operationName,
  );
}
