import path from "node:path";
import { isScopedOrConditional } from "../semantic-advisor/typed-claim-rules.js";
import type { ExtractedRequirementClaim } from "./requirement-types.js";
import {
  cleanPredicate,
  cleanSubject,
  stripListPrefix,
} from "./requirement-utils.js";

const STRICT_FALLBACK_CONFIDENCE = 0.69;
const MAX_POLARITY_PREDICATE_TOKENS = 6;

function fallbackSubjectFromSource(source: string): string {
  const basename = path
    .basename(source, path.extname(source))
    .replace(/[-_]+/g, " ")
    .trim();
  return basename || "Requirement";
}

/**
 * A predicate too long to read as one behaviour. Expiry sentences keep their
 * polarity claim at any length.
 */
function isOverlongPredicate(predicate: string, statement: string): boolean {
  const tokens = predicate.split(/[^a-z0-9]/i).filter(Boolean);
  return (
    tokens.length > MAX_POLARITY_PREDICATE_TOKENS && !/\bexpir/i.test(statement)
  );
}

type HeuristicGroups = Readonly<
  Record<"subject" | "predicate" | "value" | "unit" | "state", string>
>;

/**
 * The named groups of a match. Every group in these patterns is mandatory, so
 * a match always captures a non-empty string for each.
 */
function groupsOf(match: RegExpMatchArray): HeuristicGroups {
  return match.groups as HeuristicGroups;
}

export function buildFallbackClaim(
  statement: string,
  source: string,
  confidence: number,
  provenance: string | undefined,
): ExtractedRequirementClaim {
  return {
    claim: {
      source,
      subjectKey: fallbackSubjectFromSource(source),
      propertyKey: "statement",
      operator: "eq",
      value: statement,
      confidence: Math.min(confidence, STRICT_FALLBACK_CONFIDENCE),
      ...(provenance ? { provenance } : {}),
    },
    extractionMode: "fallback",
    extractionWarnings: [
      "Deterministic claim extraction could not infer a strict semantic claim; emitted a review artifact instead.",
    ],
  };
}

export function extractHeuristicClaim(
  statement: string,
  source: string,
  confidence: number,
  provenance: string | undefined,
): ExtractedRequirementClaim | null {
  const normalized = stripListPrefix(statement);
  // A conditional or scoped sentence states no value that holds everywhere,
  // so it takes only a polarity claim.
  const unconditional = !isScopedOrConditional(normalized);
  const retentionMatch =
    unconditional &&
    normalized.match(
      /^(?<subject>.+?)\s+(?:must|shall|should)\s+be\s+retained\s+for\s+(?<value>\d+)\s+(?<unit>day|days|month|months|year|years)\.?$/i,
    );
  if (retentionMatch) {
    const { unit, subject, value } = groupsOf(retentionMatch);
    const normalizedUnit = unit.toLowerCase().startsWith("day")
      ? "Days"
      : unit.toLowerCase().startsWith("month")
        ? "Months"
        : "Years";
    return {
      claim: {
        source,
        subjectKey: cleanSubject(subject),
        propertyKey: `Retention ${normalizedUnit}`,
        operator: "eq",
        value: Number(value),
        confidence,
        ...(provenance ? { provenance } : {}),
      },
      extractionMode: "heuristic",
      extractionWarnings: [],
    };
  }

  const enabledMatch =
    unconditional &&
    normalized.match(
      /^(?<subject>.+?)\s+(?:must|shall|should)\s+be\s+(?<state>enabled|disabled)\.?$/i,
    );
  if (enabledMatch) {
    const { subject, state } = groupsOf(enabledMatch);
    return {
      claim: {
        source,
        subjectKey: cleanSubject(subject),
        propertyKey: "enabled",
        operator: "bool",
        value: state.toLowerCase() === "enabled",
        confidence,
        ...(provenance ? { provenance } : {}),
      },
      extractionMode: "heuristic",
      extractionWarnings: [],
    };
  }

  const forbiddenMatch = normalized.match(
    /^(?<subject>.+?)\s+(?:must|shall|should)\s+not\s+(?<predicate>.+?)\.?$/i,
  );
  if (forbiddenMatch) {
    const { subject, predicate } = groupsOf(forbiddenMatch);
    const propertyKey = cleanPredicate(predicate);
    // Avoid emitting degenerate sentence-boolean keys when no strict shape matched.
    if (isOverlongPredicate(propertyKey, statement)) {
      return buildFallbackClaim(statement, source, confidence, provenance);
    }
    return {
      claim: {
        source,
        subjectKey: cleanSubject(subject),
        propertyKey,
        operator: "polarity",
        value: "forbid",
        confidence,
        ...(provenance ? { provenance } : {}),
      },
      extractionMode: "heuristic",
      extractionWarnings: [],
    };
  }

  const requiredMatch = normalized.match(
    /^(?<subject>.+?)\s+(?:must|shall|should)\s+(?<predicate>.+?)\.?$/i,
  );
  if (requiredMatch) {
    const { subject, predicate } = groupsOf(requiredMatch);
    const propertyKey = cleanPredicate(predicate);
    // Avoid emitting degenerate sentence-boolean keys when no strict shape matched.
    if (isOverlongPredicate(propertyKey, statement)) {
      return buildFallbackClaim(statement, source, confidence, provenance);
    }
    return {
      claim: {
        source,
        subjectKey: cleanSubject(subject),
        propertyKey,
        operator: "polarity",
        value: "require",
        confidence,
        ...(provenance ? { provenance } : {}),
      },
      extractionMode: "heuristic",
      extractionWarnings: [],
    };
  }
  return null;
}
