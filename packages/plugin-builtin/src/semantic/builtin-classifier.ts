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

import type {
  SemanticClassificationDecision,
  SemanticClassifierInput,
  SemanticClassifierResult,
  SemanticClassifierV1,
  SemanticLane,
  SemanticSignalKind,
} from "@getkibi/plugin-sdk";

type SignalPattern = {
  readonly kind: SemanticSignalKind;
  readonly candidateLane: SemanticLane;
  readonly confidence: number;
  readonly pattern: RegExp;
};

const NUMBER_OR_WORD =
  "(?:(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?|zero|one|two|three|four|five|six|seven|eight|nine|ten)";

/**
 * Same patterns as CLI analyze-prose SIGNAL_PATTERNS.
 *
 * `numeric_cardinality` requires an explicit comparator/cardinality prefix,
 * modal exact numeric value (`shall be <number>`), numeric range
 * (`between <a> and <b>`), or a number attached to a real unit/count noun so
 * bare references ("one", "404", "3xx", "v1", "2.0", "SHA-256", "#1099",
 * "-001") do not fire `strict_property`.
 */
const SIGNAL_PATTERNS = [
  {
    kind: "numeric_cardinality",
    candidateLane: "strict_property",
    confidence: 0.92,
    pattern: new RegExp(
      `(?:\\b(?:at\\s+most|at\\s+least|exactly|no\\s+more\\s+than|no\\s+fewer\\s+than|no\\s+less\\s+than|fewer\\s+than|more\\s+than|less\\s+than|greater\\s+than|up\\s+to|(?:rate\\s+)?limited\\s+to|cap(?:s|ped)?\\s+at|(?:must|shall|should)\\s+(?:always\\s+)?be)\\s+${NUMBER_OR_WORD}(?![A-Za-z0-9_])|\\bbetween\\s+(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?\\s+and\\s+(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?(?![A-Za-z0-9_])|(?:<=|>=|<|>)\\s*(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?(?![A-Za-z0-9_])|(?<![A-Za-z0-9_#.-])${NUMBER_OR_WORD}(?:\\s*%(?!\\w)|\\s?(?:ms|s|m|h|d|kb|kib|mb|mib|gb|gib|tb|tib|ns|us|px)(?![A-Za-z0-9_])|\\s+(?:percent(?:age)?|bytes?|bits?|kilobytes?|megabytes?|gigabytes?|nanoseconds?|microseconds?|milliseconds?|secs?|seconds?|mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?|chars?|characters?|words?|fps|rps|rpm|hz)\\b|\\s+(?:[a-z]+\\s+)?(?:entries|items?|rows?|records?|requests?|retries|attempts?|sessions?|replicas?|users?|seats?|files?|fields?|columns?|keys?|tokens?|routes?|endpoints?|events?|pixels?|frames?|tools?)\\b))`,
      "i",
    ),
  },
  {
    kind: "numeric_threshold",
    candidateLane: "strict_property",
    confidence: 0.86,
    pattern:
      /\b(?:(?:maximum|minimum)(?:\s+of)?|under|within|below|above|expires?(?:\s+after)?|retained\s+for)\s+(?:\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten)\b|\b(?:older|newer)\s+than\s+(?:(?:version|schema)\s+)?\d+(?:\.\d+)*\b|\bschema\s+version\s+\d+\b/i,
  },
  {
    kind: "conditional",
    candidateLane: "predicate",
    confidence: 0.82,
    pattern: /\b(?:if|when|unless|except|only\s+if|provided\s+that)\b/i,
  },
  {
    kind: "permission",
    candidateLane: "predicate",
    confidence: 0.8,
    // Grants ("permitted", "able to", "entitled to", "permission to") are
    // permissions as much as "allowed" and the prohibition cues are.
    pattern:
      /\b(?:only|may|can|allowed|permitted|denied|forbidden|must\s+not|cannot|can't|able\s+to|entitled\s+to|permission\s+to)\b/i,
  },
  {
    kind: "state_or_default",
    candidateLane: "predicate",
    confidence: 0.74,
    pattern:
      /\b(?:state|mode|defaults?\s+to|ready|disabled|enabled|terminal)\b/i,
  },
  {
    kind: "normative_modal",
    candidateLane: "observation_review",
    confidence: 0.65,
    // Modal-free validity, rejection, prohibition, invariant ("never",
    // "always", "do not", "does not"), and failure-outcome assertions are
    // normative even when they omit must/shall. Question sentences are
    // excluded in detectSignals.
    pattern:
      /\b(?:must|shall|should|may|must\s+not|cannot|can't|never|always|do\s+not|does\s+not|invalid|unresolved|reject(?:ed|ion)?|prohibited|forbidden|fail(?:s|ed|ure)?\s+(?:clearly|explicitly|with)|required\s+outcome)\b/i,
  },
] as const satisfies readonly SignalPattern[];

interface DetectedSignal {
  readonly kind: SemanticSignalKind;
  readonly evidence: string;
  readonly candidateLane: SemanticLane;
  readonly confidence: number;
}

/** Strip question sentences so modal-free cues do not flag interrogatives. */
function withoutQuestionSentences(prose: string): string {
  return prose
    .split(/(?<=[.!?])\s|\n/)
    .filter((sentence) => !sentence.endsWith("?"))
    .join("\n");
}

export function detectSignals(prose: string): readonly DetectedSignal[] {
  const nonQuestionProse = withoutQuestionSentences(prose);
  // Each kind appears once in SIGNAL_PATTERNS, so every kind is reported at
  // most once without further de-duplication.
  return SIGNAL_PATTERNS.flatMap((candidate) => {
    const haystack =
      candidate.kind === "normative_modal" ? nonQuestionProse : prose;
    const evidence = haystack.match(candidate.pattern)?.[0];
    if (!evidence) return [];
    return [
      {
        kind: candidate.kind,
        evidence,
        candidateLane: candidate.candidateLane,
        confidence: candidate.confidence,
      },
    ];
  });
}

/** Lane each signal kind points to, as declared by SIGNAL_PATTERNS. */
const LANE_OF_KIND: ReadonlyMap<SemanticSignalKind, SemanticLane> = new Map(
  SIGNAL_PATTERNS.map(({ kind, candidateLane }) => [kind, candidateLane]),
);

/** Lanes in precedence order: the first lane any signal points to wins. */
const LANE_PRECEDENCE = [
  "strict_property",
  "predicate",
  "observation_review",
] as const satisfies readonly SemanticLane[];

/**
 * Lane selection shared with the host analysis receipt.
 * Host snake_case receipts may omit candidateLane; only `kind` is required.
 */
export function chooseLane(
  signals: readonly { readonly kind: SemanticSignalKind }[],
): SemanticLane {
  return (
    LANE_PRECEDENCE.find((lane) =>
      signals.some(({ kind }) => LANE_OF_KIND.get(kind) === lane),
    ) ?? "none"
  );
}

/**
 * Confidence of the strongest detected signal, or 0 without any. Lane
 * precedence follows signal confidence (strict_property cues outscore
 * predicate cues, which outscore normative_modal), so the strongest signal
 * always points to the lane chooseLane picks.
 */
function strongestConfidence(signals: readonly DetectedSignal[]): number {
  return Math.max(0, ...signals.map(({ confidence }) => confidence));
}

export class BuiltinSemanticClassifier implements SemanticClassifierV1 {
  readonly id = "kibi-plugin-builtin.classifier";

  classify(input: SemanticClassifierInput): SemanticClassifierResult {
    const decisions: SemanticClassificationDecision[] = input.propositions.map(
      (proposition) => {
        const signals = detectSignals(proposition.statement);
        const lane = chooseLane(signals);
        const decision: SemanticClassificationDecision = {
          claimKey: proposition.claimKey,
          lane,
          confidence: strongestConfidence(signals),
        };
        if (signals.length > 0) {
          return {
            ...decision,
            signals: signals.map((signal) => signal.kind),
          };
        }
        return decision;
      },
    );
    return { decisions };
  }
}

export function createBuiltinSemanticClassifier(): SemanticClassifierV1 {
  return new BuiltinSemanticClassifier();
}
