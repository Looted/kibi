import {
  type Payload,
  normalizeKey,
  normalizeSubjectKey,
  singularize,
  strictSuggestion,
} from "./shared.js";
import type { SemanticModelingSuggestion } from "./types.js";

const NUMBER_WORDS = new Map<string, number>([
  ["zero", 0],
  ["one", 1],
  ["two", 2],
  ["three", 3],
  ["four", 4],
  ["five", 5],
  ["six", 6],
  ["seven", 7],
  ["eight", 8],
  ["nine", 9],
  ["ten", 10],
]);

/** A whole number, comma-grouped or not: "1200", "1,200". */
export const INT_PATTERN = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)";
const INT_TOKEN = new RegExp(`^${INT_PATTERN}$`);

// A number too large to hold exactly is not read at all.
export function numberToken(value: string): number | null {
  if (!INT_TOKEN.test(value)) {
    return NUMBER_WORDS.get(value.toLowerCase()) ?? null;
  }
  const parsed = Number(value.replaceAll(",", ""));
  return Number.isSafeInteger(parsed) ? parsed : null;
}

/**
 * A subject that negates its clause: "No timeout shall be 0 ms" states the
 * opposite of "A timeout shall be 0 ms", and so does "Not every …". "No more
 * than" is a bound, not one.
 */
export const NEGATED_SUBJECT =
  /^(?:(?:no|not)(?![-\w]| (?:more|fewer|less) than\b)|none\b|neither\b|nothing\b|nobody\b)/i;

/**
 * A data-size or bit-size word in any casing. Which quantity it is depends on
 * its exact casing (MB, Mb), so it is never a thing to count.
 */
export const DATA_SIZE_TOKEN =
  /^(?:[kmgtpe]?i?bs?|(?:kilo|mega|giga|tera|peta|kibi|mebi|gibi|tebi)?(?:byte|bit)s?)$/i;

// Only the first word: "3 KB of memory" is a size, "one file kb_upsert reads"
// is not.
export function namesDataSize(resource: string): boolean {
  return DATA_SIZE_TOKEN.test(resource.split(/\s/)[0] as string);
}

const CARDINALITY = new RegExp(
  `\\b(?<operator>at\\s+most|at\\s+least|exactly|no\\s+more\\s+than|up\\s+to)\\s+(?<value>${INT_PATTERN}|zero|one|two|three|four|five|six|seven|eight|nine|ten)\\s+(?<resource>[a-z][a-z\\s_-]*?)(?:\\s+(?:under|in|below)\\s+\`?(?<scope>\\/[^\\s\`]*)\`?)?\\.?$`,
  "i",
);

const CAPPED = new RegExp(
  `^(?<subject>.+?)\\s+cap(?:s|ped)?\\s+at\\s+(?:(?<property>[a-z][a-z\\s_-]*?)\\s+)?(?<value>${INT_PATTERN}|zero|one|two|three|four|five|six|seven|eight|nine|ten)\\.?$`,
  "i",
);

export function whenParsedNumber<T>(
  value: number | null,
  then: (value: number) => T,
): T | null {
  if (value === null) return null;
  return then(value);
}

type CardinalityGroups = Readonly<{
  operator: string;
  value: string;
  resource: string;
  scope?: string;
}>;

type CappedGroups = Readonly<{
  subject: string;
  property?: string;
  value: string;
}>;

export function detectCountStrictSuggestion(
  payload: Payload,
  statement: string,
): SemanticModelingSuggestion | null {
  if (NEGATED_SUBJECT.test(statement)) return null;
  // Every group but `scope` is mandatory, so a match carries them all, and the
  // value group only admits tokens numberToken parses.
  const cardinality = statement.match(CARDINALITY)?.groups as
    | CardinalityGroups
    | undefined;
  if (cardinality && !namesDataSize(cardinality.resource)) {
    const {
      operator: operatorText,
      value: valueText,
      resource: resourceText,
      scope,
    } = cardinality;
    return whenParsedNumber(numberToken(valueText), (parsed) => {
      const normalized = normalizeKey(resourceText);
      const tail = singularize(
        normalized.slice(normalized.lastIndexOf("_") + 1),
      );
      const operator = /at\s+least/i.test(operatorText)
        ? "gte"
        : /exactly/i.test(operatorText)
          ? "eq"
          : "lte";
      return strictSuggestion(
        payload,
        `${operatorText} ${valueText}`,
        {
          // "at least 30 routes under /api/orgs" counts the routes under the
          // prefix, the subject a source proof with path_prefix reads.
          subject_key: scope
            ? normalizeSubjectKey(`${resourceText} ${scope}`)
            : tail === "session"
              ? "user.session"
              : normalized.replace(/_/g, "."),
          property_key: normalized.includes("active_session")
            ? "active_count"
            : "count",
          operator,
          value_type: "int",
          value_int: parsed,
        },
        "Bounded cardinality is a strict numeric property and should be modeled explicitly.",
        0.9,
      );
    });
  }
  const capped = statement.match(CAPPED)?.groups as CappedGroups | undefined;
  if (!capped) return null;
  const {
    subject: subjectText,
    property: propertyText,
    value: valueText,
  } = capped;
  return whenParsedNumber(numberToken(valueText), (parsed) =>
    strictSuggestion(
      payload,
      `cap at ${valueText}`,
      {
        subject_key: normalizeSubjectKey(subjectText),
        property_key: propertyText
          ? `${normalizeKey(propertyText)}_cap`
          : "count",
        operator: "lte",
        value_type: "int",
        value_int: parsed,
      },
      "Cap-at prose is an upper-bound strict property and should be modeled explicitly.",
      0.9,
    ),
  );
}
