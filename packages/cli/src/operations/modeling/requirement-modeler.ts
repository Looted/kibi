import { InputError, KbRejection } from "../../cli-errors.js";
import { assertNoCredentialValue } from "../../credential-values.js";
import type { SemanticClaim } from "../../public/check-types.js";
import { retryAction } from "../../public/operations/input-recovery.js";
import { detectStrictSuggestion } from "../semantic-advisor/strict-rules.js";
import {
  isScopedOrConditional,
  isSingleAffirmativeClause,
} from "../semantic-advisor/typed-claim-rules.js";
import type { SemanticStrictPropertyClaim } from "../semantic-advisor/types.js";
import {
  buildFallbackClaim,
  extractHeuristicClaim,
} from "./requirement-heuristics.js";
import type {
  ExtractedRequirementClaim,
  ModelRequirementArgs,
} from "./requirement-types.js";
import {
  clampConfidence,
  normalizeClaimValue,
  normalizeOptionalString,
  normalizeSourceFiles,
  normalizeText,
  stripListPrefix,
} from "./requirement-utils.js";

const SET_OPERATORS: ReadonlySet<string> = new Set([
  "includes",
  "subset_of",
  "excludes",
]);

const NORMATIVE_SECTION_PATTERN = /\b(requirements?|polic(?:y|ies)|rules?)\b/i;
const SUBJECT_DETERMINER_PREFIX = /^(?:the|a|an|each|every)\./;
// "007" or "030": a number read from it would drop its zero.
const LEADING_ZERO = /(?<![\w.,])-?0\d/;

function stripSubjectKeyDeterminer(subjectKey: string): string {
  return subjectKey.replace(SUBJECT_DETERMINER_PREFIX, "");
}

function hasExplicitClaimFields(args: ModelRequirementArgs): boolean {
  return (
    args.subjectKey !== undefined ||
    args.propertyKey !== undefined ||
    args.operator !== undefined ||
    args.value !== undefined
  );
}

// A claim's keys are turned into fact keys, blanks and punctuation becoming
// "_", and Kibi's own claims are spaced ("Retention Years"). So a blank passes;
// what that step would hide, an assignment or a hidden character, does not.
const HIDDEN_BY_NORMALIZING_RE = /[\p{Cc}\p{Cf}=]/u;

/** Refuse a claim key that holds a secret value, an assignment or a hidden character. */
function assertClaimKeys(
  keys: Readonly<{ subjectKey: string; propertyKey: string }>,
): void {
  assertNoCredentialValue(keys);
  const refused = Object.entries(keys)
    .filter(([, value]) => HIDDEN_BY_NORMALIZING_RE.test(value))
    .map(([field]) => `'${field}'`);
  if (refused.length === 0) return;
  throw new InputError(
    "VALIDATION_FAILED",
    `${refused.join(" and ")} must name a key, such as billing.invoice.retention, with no control or format characters and no "=value" part. The value sent is not repeated here.`,
  );
}

export function estimateNormativeSignalConfidence(
  statement: string,
  heading?: string,
): number {
  const normalizedStatement = stripListPrefix(statement).toLowerCase();
  if (!/\b(must|shall|should)\b/.test(normalizedStatement)) return 0;
  let confidence = normalizedStatement.includes(" shall ")
    ? 0.86
    : normalizedStatement.includes(" must ")
      ? 0.84
      : 0.78;
  if (heading && NORMATIVE_SECTION_PATTERN.test(heading)) confidence += 0.08;
  return Math.round(Math.min(0.95, confidence) * 100) / 100;
}

export function extractRequirementClaim(
  args: ModelRequirementArgs,
): ExtractedRequirementClaim & {
  statement: string;
  source: string;
  sourceFiles: string[];
} {
  const statement = normalizeText(args.text);
  const sourceFiles = normalizeSourceFiles(args.sourceFiles);
  const source = normalizeOptionalString(args.source) ?? sourceFiles[0];
  if (!source) {
    throw new KbRejection(
      "VALIDATION_FAILED",
      "Requirement modeling failed: provide source or at least one sourceFiles entry",
      [{ rule: "required", field: "source" }],
    );
  }
  const provenance = normalizeOptionalString(args.provenance);
  const confidence = clampConfidence(args.confidence);

  if (hasExplicitClaimFields(args)) {
    const subjectKey = normalizeOptionalString(args.subjectKey);
    const propertyKey = normalizeOptionalString(args.propertyKey);
    if (
      !subjectKey ||
      !propertyKey ||
      args.operator === undefined ||
      args.value === undefined
    ) {
      const {
        subjectKey: _subjectKey,
        propertyKey: _propertyKey,
        operator: _operator,
        value: _value,
        ...withoutPartialClaim
      } = args;
      if (withoutPartialClaim.source === "mcp://kibi/model-requirement") {
        Reflect.deleteProperty(withoutPartialClaim, "source");
      }
      throw new KbRejection(
        "VALIDATION_FAILED",
        'Requirement modeling failed: subjectKey, propertyKey, operator, and value must all be provided when any extracted claim field is supplied (omit partial claim fields to extract automatically from text, or pass subjectHint to mode: "analyze" / "predicates")',
        [{ rule: "incomplete_claim", field: "subjectKey" }],
        retryAction(
          "kb_model",
          { mode: "requirement", ...withoutPartialClaim },
          "Partial extracted claim fields were omitted so kb_model (mode: requirement) can extract the claim automatically from text.",
        ),
      );
    }
    // The keys become a fact's subject_key and property_key, so they are
    // screened as a write screens those, before anything repeats them.
    assertClaimKeys({ subjectKey, propertyKey });
    const value = normalizeClaimValue(args.value);
    const setOperator = SET_OPERATORS.has(args.operator);
    if (setOperator && !Array.isArray(value))
      throw new KbRejection(
        "VALIDATION_FAILED",
        `Requirement modeling failed: operator ${args.operator} takes a set value (a list of strings)`,
        [{ rule: "operator_value_mismatch", field: "operator" }],
      );
    if (Array.isArray(value) && !setOperator && args.operator !== "eq")
      throw new KbRejection(
        "VALIDATION_FAILED",
        `Requirement modeling failed: a set value takes operator eq, includes, subset_of or excludes, not ${args.operator}`,
        [{ rule: "operator_value_mismatch", field: "operator" }],
      );
    const claim: SemanticClaim = {
      source,
      subjectKey,
      propertyKey,
      operator: args.operator,
      value,
      confidence,
      ...(provenance ? { provenance } : {}),
    };
    return {
      statement,
      source,
      sourceFiles,
      claim,
      extractionMode: "provided",
      extractionWarnings: [],
    };
  }

  // Set, pattern, typed and count claims come from the advisor's strict
  // grammar; retention and enabled stay in requirement-heuristics.ts so
  // existing KBs keep their property keys intact.
  const strict = strictAdvisorClaim(statement, source, confidence, provenance);
  if (strict) return { statement, source, sourceFiles, ...strict };

  const heuristic = extractHeuristicClaim(
    statement,
    source,
    confidence,
    provenance,
  );
  if (heuristic) return { statement, source, sourceFiles, ...heuristic };
  return {
    statement,
    source,
    sourceFiles,
    ...buildFallbackClaim(statement, source, confidence, provenance),
  };
}

/**
 * The claim value of the advisor's strict shapes (set, regex matches, exact
 * string/identifier, comparative and bounded claims). Retention and
 * enabled/disabled stay with the heuristics so existing keys remain
 * backward-compatible, and an expiry duration stays unpromoted. A generic `count` claim is left out: its subject
 * is the counted noun, so unrelated requirements would share one key. So is a
 * cap claim, and an active-session count not stated by one affirmative clause.
 */
function strictAdvisorValue(
  strict: SemanticStrictPropertyClaim,
  evidence: string,
  statement: string,
): SemanticClaim["value"] | undefined {
  if (
    strict.property_key === "count" ||
    // The cap rule's subject takes in the modal ("the.queue.must").
    evidence.startsWith("cap at ") ||
    (strict.property_key === "active_count" &&
      !isSingleAffirmativeClause(statement)) ||
    strict.property_key.startsWith("expiry_") ||
    strict.property_key.startsWith("retention_")
  ) {
    return undefined;
  }
  if (strict.value_set !== undefined) return [...strict.value_set];
  if (strict.value_string !== undefined) return strict.value_string;
  if (strict.value_int !== undefined) return strict.value_int;
  return strict.value_number;
}

/** A typed strict claim from the advisor's strict grammar, or null. */
function strictAdvisorClaim(
  statement: string,
  source: string,
  confidence: number,
  provenance: string | undefined,
): ExtractedRequirementClaim | null {
  const normalized = stripListPrefix(statement);
  // Only the claim is read; the payload feeds suggestion metadata alone.
  const suggestion = detectStrictSuggestion({}, normalized);
  if (suggestion?.kind !== "strict_property") return null;
  const strict: SemanticStrictPropertyClaim = suggestion.claim;
  const value = strictAdvisorValue(strict, suggestion.evidence, normalized);
  if (value === undefined) return null;
  // A scalar claim holds everywhere, so a scoped sentence states none. Set
  // and pattern claims are read as the advisor reads them.
  const scalar =
    strict.value_set === undefined && strict.operator !== "matches";
  if (
    (scalar && isScopedOrConditional(normalized)) ||
    (typeof value === "number" && LEADING_ZERO.test(normalized))
  ) {
    return null;
  }
  return {
    claim: {
      source,
      // A set or pattern claim keeps the key a source proof derives.
      subjectKey:
        strict.value_set !== undefined || strict.operator === "matches"
          ? strict.subject_key
          : stripSubjectKeyDeterminer(strict.subject_key),
      propertyKey: strict.property_key,
      operator: strict.operator as SemanticClaim["operator"],
      value,
      confidence,
      ...(provenance ? { provenance } : {}),
      ...(strict.unit ? { unit: strict.unit } : {}),
    },
    extractionMode: "heuristic",
    extractionWarnings: [],
  };
}
