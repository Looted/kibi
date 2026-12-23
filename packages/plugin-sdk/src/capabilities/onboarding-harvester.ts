/**
 * kibi.onboarding-harvester.v1 — offline read-only bootstrap harvesting and
 * code/test-to-requirement traceability advice.
 *
 * Pre-scans repository Markdown lines, exported code symbol signatures, and
 * test blocks during `kb_plan_bootstrap`:
 *  1. Classifies non-modal doc spans (`normative_intent`, `rationale`,
 *     `observation`, `open_question`, `ignore`).
 *  2. Classifies symbol roles (`behavioral`, `type_only`, `wiring`,
 *     `config_invariant`) so undocumented policy constants surface as cited
 *     observation facts rather than silent firm requirements.
 *  3. Ranks cross-modal `symbol -> requirement` and `test -> requirement`
 *     matches against supplied candidate requirements (or `no_match`).
 *
 * Results are read-only bootstrap advice only. The host enforces strict closed-
 * set containment against supplied keys and requirement targets.
 */

export const ONBOARDING_NO_MATCH_CHOICE = "no_match" as const;

export const HARVESTED_DOC_SPAN_KINDS = [
  "normative_intent",
  "rationale",
  "observation",
  "open_question",
  "ignore",
] as const;

export type HarvestedDocSpanKind = (typeof HARVESTED_DOC_SPAN_KINDS)[number];

export const HARVESTED_SYMBOL_ROLES = [
  "behavioral",
  "type_only",
  "wiring",
  "config_invariant",
] as const;

export type HarvestedSymbolRole = (typeof HARVESTED_SYMBOL_ROLES)[number];

export interface OnboardingDocSpanInput {
  readonly spanKey: string;
  readonly path: string;
  readonly line: number;
  readonly heading?: string;
  readonly text: string;
}

export interface OnboardingSymbolInput {
  readonly symbolKey: string;
  readonly path: string;
  readonly name: string;
  readonly kind: string;
  readonly signature: string;
}

export interface OnboardingTestBlockInput {
  readonly testKey: string;
  readonly path: string;
  readonly line: number;
  readonly suiteTitle?: string;
  readonly testTitle: string;
}

export interface OnboardingRequirementTarget {
  readonly requirementKey: string;
  readonly statement: string;
  readonly subjectKey?: string;
}

export interface HarvestOnboardingInput {
  readonly docSpans?: readonly OnboardingDocSpanInput[];
  readonly symbols?: readonly OnboardingSymbolInput[];
  readonly testBlocks?: readonly OnboardingTestBlockInput[];
  readonly requirementTargets?: readonly OnboardingRequirementTarget[];
}

export interface OnboardingDocDecision {
  readonly spanKey: string;
  readonly kind: HarvestedDocSpanKind;
  readonly confidence: number;
}

export interface OnboardingSymbolDecision {
  readonly symbolKey: string;
  readonly role: HarvestedSymbolRole;
  /** A supplied requirementTargets[].requirementKey or `no_match`. */
  readonly matchedRequirementKey: string;
  readonly confidence: number;
}

export interface OnboardingTestDecision {
  readonly testKey: string;
  /** A supplied requirementTargets[].requirementKey or `no_match`. */
  readonly matchedRequirementKey: string;
  readonly confidence: number;
}

export interface HarvestOnboardingResult {
  readonly docDecisions: readonly OnboardingDocDecision[];
  readonly symbolDecisions: readonly OnboardingSymbolDecision[];
  readonly testDecisions: readonly OnboardingTestDecision[];
}

export interface OnboardingHarvesterV1 {
  readonly id: string;
  readonly model?: string;
  harvest(
    input: HarvestOnboardingInput,
  ): HarvestOnboardingResult | Promise<HarvestOnboardingResult>;
}
