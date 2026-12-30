import {
  type Payload,
  normalizeKey,
  normalizeSubjectKey,
  strictSuggestion,
} from "./shared.js";
import { numberToken } from "./strict-count-rules.js";
import type {
  SemanticModelingSuggestion,
  SemanticStrictPropertyClaim,
} from "./types.js";

const UNIT_MAP: ReadonlyMap<string, string> = new Map([
  ["ms", "ms"],
  ["millisecond", "ms"],
  ["milliseconds", "ms"],
  ["s", "seconds"],
  ["sec", "seconds"],
  ["secs", "seconds"],
  ["second", "seconds"],
  ["seconds", "seconds"],
  ["min", "minutes"],
  ["mins", "minutes"],
  ["minute", "minutes"],
  ["minutes", "minutes"],
  ["hr", "hours"],
  ["hrs", "hours"],
  ["hour", "hours"],
  ["hours", "hours"],
  ["day", "days"],
  ["days", "days"],
  ["week", "weeks"],
  ["weeks", "weeks"],
  ["month", "months"],
  ["months", "months"],
  ["year", "years"],
  ["years", "years"],
  ["byte", "bytes"],
  ["bytes", "bytes"],
  ["kb", "kb"],
  ["kib", "kib"],
  ["mb", "mb"],
  ["mib", "mib"],
  ["gb", "gb"],
  ["gib", "gib"],
  ["char", "characters"],
  ["chars", "characters"],
  ["character", "characters"],
  ["characters", "characters"],
  ["word", "words"],
  ["words", "words"],
  ["px", "pixels"],
  ["pixel", "pixels"],
  ["pixels", "pixels"],
  ["p", "pixels"],
  ["%", "percent"],
  ["percent", "percent"],
]);

const UNIT_SUFFIX: ReadonlyMap<string, string> = new Map([
  ["characters", "chars"],
  ["pixels", "px"],
]);

const CONDITIONAL_CLAUSE =
  /\b(?:if|when|whenever|unless)\b|^(?:while|once|where|for each)\b/i;
const POST_MODAL_NEGATION =
  /\b(?:must|shall|should) (?:[a-z]+ ){0,3}(?:not|never|no longer)\b/i;
const MODAL_WORDS = /\b(?:must|shall|should)\b/gi;
const MULTI_SENTENCE = /[?!;\n]|\. [A-Z]/;
const RESOURCE_CONNECTOR =
  /\b(?:and|or|if|when|unless|while|before|after|without|with)\b/i;

const HYPHENATED_PROSE_PREFIXES = [
  "non-",
  "re-",
  "pre-",
  "post-",
  "self-",
  "multi-",
] as const;

const HYPHENATED_PROSE_WORDS: ReadonlySet<string> = new Set([
  "read-only",
  "write-only",
  "built-in",
  "in-memory",
  "end-to-end",
  "real-time",
  "up-to-date",
  "case-sensitive",
  "case-insensitive",
  "soft-deleted",
  "hard-deleted",
]);

const UNIT_PATTERN =
  "ms|milliseconds?|s|secs?|seconds?|mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?|bytes?|kb|kib|mb|mib|gb|gib|chars?|characters?|words?|px|pixels?|%|percent";
const INT_PATTERN = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)";
const NUMBER_PATTERN = `${INT_PATTERN}(?:\\.\\d+)?`;
const WORD_NUMBERS = "zero|one|two|three|four|five|six|seven|eight|nine|ten";
const NUMBER_OR_WORD_PATTERN = `${NUMBER_PATTERN}|${WORD_NUMBERS}`;
const INT_OR_WORD_PATTERN = `${INT_PATTERN}|${WORD_NUMBERS}`;
const MODAL_PREFIX = "^(?<subject>.+?) (?:must|shall|should)";

const COMPARATIVE_WITH_UNIT = new RegExp(
  `${MODAL_PREFIX} (?:always )?be (?<operator>less than or equal to|greater than or equal to|less than|greater than|below|above|minimum|maximum|at least|at most|no more than|no less than|no fewer than|up to) (?<value>${NUMBER_OR_WORD_PATTERN}) ?(?<unit>${UNIT_PATTERN}|p)$`,
  "i",
);

const EXACT_NUMERIC = new RegExp(
  `${MODAL_PREFIX} (?:always )?be (?<value>${NUMBER_PATTERN})(?: ?(?<unit>${UNIT_PATTERN}))?$`,
  "i",
);

const EXACT_IDENTIFIER = new RegExp(
  `${MODAL_PREFIX} (?<verb>(?:always )?be|defaults? to|be reported as) (?<value>[A-Za-z0-9._:/-]*[_:/-][A-Za-z0-9._:/-]*|\\.?[A-Za-z0-9]+\\.[A-Za-z0-9.]+)$`,
  "i",
);

const MODAL_BOUNDED_CARDINALITY = new RegExp(
  `${MODAL_PREFIX} (?<verb>[a-z]+(?: [a-z][a-z0-9_-]*){0,5}) (?<operator>at most|at least|exactly|no more than|no fewer than|up to) (?<value>${INT_OR_WORD_PATTERN}) (?<resource>[a-z][a-z0-9_-]*(?: [a-z][a-z0-9_-]*){0,2})$`,
  "i",
);

function isHyphenatedProse(value: string): boolean {
  const lower = value.toLowerCase();
  return (
    HYPHENATED_PROSE_WORDS.has(lower) ||
    HYPHENATED_PROSE_PREFIXES.some((prefix) => lower.startsWith(prefix))
  );
}

function parseNumberValue(raw: string): number {
  const fromWord = numberToken(raw);
  if (fromWord !== null) return fromWord;
  return Number(raw.replaceAll(",", ""));
}

const GENERIC_HEAD_NOUNS: ReadonlySet<string> = new Set([
  "version",
  "file",
  "variable",
  "id",
  "code",
  "fence",
  "command",
  "rule",
  "step",
  "folder",
  "directory",
  "limit",
  "cap",
  "budget",
  "age",
]);

function stripDeterminer(subject: string): string {
  return subject.replace(/^(?:the|a|an|each|every) /i, "");
}

function propertyFromSubject(
  subject: string,
  unit?: string,
  prefix?: string,
): string {
  const head = stripDeterminer(subject).split(/ of /i)[0] as string;
  const tokens = normalizeKey(head).split("_");
  const last = tokens[tokens.length - 1] as string;
  const noun =
    tokens.length >= 2
      ? GENERIC_HEAD_NOUNS.has(last)
        ? `${tokens[tokens.length - 2]}_${last}`
        : last
      : "value";
  const base = prefix && noun !== prefix ? `${prefix}_${noun}` : noun;
  if (!unit) return base;
  const suffix = UNIT_SUFFIX.get(unit) ?? unit;
  return base === suffix ? base : `${base}_${suffix}`;
}

function numericValueFields(
  value: number,
  unit?: string,
): Pick<
  SemanticStrictPropertyClaim,
  "value_type" | "value_int" | "value_number" | "unit"
> {
  return {
    ...(Number.isInteger(value)
      ? { value_type: "int" as const, value_int: value }
      : { value_type: "number" as const, value_number: value }),
    ...(unit ? { unit } : {}),
  };
}

function comparativeOperator(
  operatorText: string,
): "lt" | "lte" | "gt" | "gte" {
  const lower = operatorText.toLowerCase();
  if (/less than or equal|maximum|at most|no more|up to/.test(lower)) {
    return "lte";
  }
  if (/greater than or equal|minimum|at least|no (?:less|fewer)/.test(lower)) {
    return "gte";
  }
  return /less|below/.test(lower) ? "lt" : "gt";
}

function cardinalityOperator(operatorText: string): "eq" | "gte" | "lte" {
  if (/at least|no fewer/i.test(operatorText)) return "gte";
  if (/exactly/i.test(operatorText)) return "eq";
  return "lte";
}

function cardinalityPropertyKey(
  operator: "eq" | "gte" | "lte",
  resourceKey: string,
): string {
  if (operator === "lte") return `max_${resourceKey}`;
  if (operator === "gte") return `min_${resourceKey}`;
  return `${resourceKey}_count`;
}

/**
 * High-precision deterministic typed claim patterns for single normative
 * clauses: comparative bounds with units, exact numeric values (including
 * comma-formatted numbers, decimals, and units), unquoted exact code/identifier
 * values, and modal-anchored bounded cardinality (`at most` -> `lte`,
 * `at least` -> `gte`, `exactly` -> `eq`).
 */
export function detectTypedStrictSuggestion(
  payload: Payload,
  statement: string,
  includeBoundedCardinality = true,
): SemanticModelingSuggestion | null {
  const cleaned = statement
    .trim()
    .replace(/[ \t]+/g, " ")
    .replace(/\.$/, "");
  if (
    CONDITIONAL_CLAUSE.test(cleaned) ||
    POST_MODAL_NEGATION.test(cleaned) ||
    MULTI_SENTENCE.test(cleaned) ||
    cleaned.match(MODAL_WORDS)?.length !== 1
  ) {
    return null;
  }

  const comparative = cleaned.match(COMPARATIVE_WITH_UNIT)?.groups;
  if (comparative) {
    const subject = comparative.subject as string;
    const operatorText = comparative.operator as string;
    const valueText = comparative.value as string;
    const unitRaw = comparative.unit as string;
    const unit = UNIT_MAP.get(unitRaw.toLowerCase()) as string;
    const operator = comparativeOperator(operatorText);
    const parsed = parseNumberValue(valueText);
    return strictSuggestion(
      payload,
      `${operatorText} ${valueText} ${unitRaw}`,
      {
        subject_key: normalizeSubjectKey(stripDeterminer(subject)),
        property_key: propertyFromSubject(subject, unit),
        operator,
        ...numericValueFields(parsed, unit),
      },
      "Comparative numeric prose with units is a typed strict property constraint.",
      0.88,
    );
  }

  const exactNum = cleaned.match(EXACT_NUMERIC)?.groups;
  if (exactNum) {
    const subject = exactNum.subject as string;
    const valueText = exactNum.value as string;
    const unitRaw = exactNum.unit;
    const unit = unitRaw ? UNIT_MAP.get(unitRaw.toLowerCase()) : undefined;
    const parsed = parseNumberValue(valueText);
    return strictSuggestion(
      payload,
      unitRaw ? `be ${valueText} ${unitRaw}` : `be ${valueText}`,
      {
        subject_key: normalizeSubjectKey(stripDeterminer(subject)),
        property_key: propertyFromSubject(subject, unit),
        operator: "eq",
        ...numericValueFields(parsed, unit),
      },
      "An exact numeric requirement value is a typed strict property.",
      0.88,
    );
  }

  const exactId = cleaned.match(EXACT_IDENTIFIER)?.groups;
  if (exactId) {
    const subject = exactId.subject as string;
    const verb = exactId.verb as string;
    const value = exactId.value as string;
    if (!isHyphenatedProse(value)) {
      const verbLower = verb.toLowerCase();
      const propertyKey =
        verbLower === "be reported as"
          ? "reported_code"
          : propertyFromSubject(
              subject,
              undefined,
              verbLower.endsWith("to") ? "default" : undefined,
            );
      return strictSuggestion(
        payload,
        `${verb} ${value}`,
        {
          subject_key: normalizeSubjectKey(stripDeterminer(subject)),
          property_key: propertyKey,
          operator: "eq",
          value_type: "string",
          value_string: value,
        },
        "An exact identifier or path requirement value is a string strict property.",
        0.86,
      );
    }
  }

  if (!includeBoundedCardinality) return null;

  const bounded = cleaned.match(MODAL_BOUNDED_CARDINALITY)?.groups;
  if (bounded) {
    const subject = bounded.subject as string;
    const verb = bounded.verb as string;
    const resource = bounded.resource as string;
    if (
      verb.toLowerCase() !== "be" &&
      !RESOURCE_CONNECTOR.test(resource) &&
      !/\bsessions?$/i.test(resource)
    ) {
      const operatorText = bounded.operator as string;
      const valueText = bounded.value as string;
      const operator = cardinalityOperator(operatorText);
      const parsed = parseNumberValue(valueText);
      const resourceKey = normalizeKey(resource);
      const propertyKey = cardinalityPropertyKey(operator, resourceKey);
      const unit = UNIT_MAP.get(resource.toLowerCase());
      return strictSuggestion(
        payload,
        `${operatorText} ${valueText} ${resource}`,
        {
          subject_key: normalizeSubjectKey(stripDeterminer(subject)),
          property_key: propertyKey,
          operator,
          ...numericValueFields(parsed, unit),
        },
        "Modal-bounded cardinality is a typed strict numeric property.",
        0.9,
      );
    }
  }

  return null;
}
