/**
 * kibi.property-alignment.v1 — modeling-time property-key alignment advice.
 *
 * Aligns a proposed property key on an already-resolved subject against
 * property keys previously recorded on that same subject, or returns
 * `new_property` when the clause constrains a distinct property.
 *
 * Results are modeling-time advice only. The host enforces candidate-set
 * containment and physical-dimension compatibility; Prolog checks remain the
 * only pass/fail authority.
 */

/** Choice value meaning "none of the candidates; declare a new property". */
export const NEW_PROPERTY_CHOICE = "new_property" as const;

export const PROPERTY_VALUE_DIMENSIONS = [
  "seconds",
  "bytes",
  "percent",
  "rate",
  "scalar",
  "string",
  "bool",
  "unknown",
] as const;

export type PropertyValueDimension = (typeof PROPERTY_VALUE_DIMENSIONS)[number];

export interface PropertyCandidate {
  readonly propertyKey: string;
  readonly valueDimension?: PropertyValueDimension;
  readonly sampleText?: string;
}

export interface PropertyRankingClause {
  readonly claimKey: string;
  readonly text: string;
  readonly subjectKey?: string;
  /** Property key the host would use if no existing property is chosen. */
  readonly proposedPropertyKey: string;
  readonly valueDimension?: PropertyValueDimension;
  /** Existing property candidates already recorded on the resolved subject. */
  readonly candidates: readonly PropertyCandidate[];
}

export interface RankPropertiesInput {
  readonly clauses: readonly PropertyRankingClause[];
}

export interface PropertyRankingDecision {
  readonly claimKey: string;
  /** One of the clause candidates' propertyKey values, or `new_property`. */
  readonly choice: string;
  readonly confidence: number;
}

export interface RankPropertiesResult {
  readonly decisions: readonly PropertyRankingDecision[];
}

export interface PropertyAlignmentV1 {
  readonly id: string;
  /** Optional provider model id copied onto provenance stamps. */
  readonly model?: string;
  rankProperties(
    input: RankPropertiesInput,
  ): RankPropertiesResult | Promise<RankPropertiesResult>;
}
