import {
  type Payload,
  normalizeKey,
  normalizeSubjectKey,
  singularize,
  strictSuggestion,
} from "./shared.js";
import {
  DATA_SIZE_TOKEN,
  INT_PATTERN,
  NEGATED_SUBJECT,
  namesDataSize,
  numberToken,
} from "./strict-count-rules.js";
import type {
  SemanticModelingSuggestion,
  SemanticStrictPropertyClaim,
} from "./types.js";

// Units matched in any casing. Every value is one packages/core/src/units.pl
// converts, or a unit with no fixed ratio that it compares only with itself.
export const UNIT_MAP: ReadonlyMap<string, string> = new Map([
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
  ["char", "characters"],
  ["chars", "characters"],
  ["character", "characters"],
  ["characters", "characters"],
  ["word", "words"],
  ["words", "words"],
  ["px", "pixels"],
  ["pixel", "pixels"],
  ["pixels", "pixels"],
  ["%", "percent"],
  ["percent", "percent"],
]);

// Data-size symbols are case-sensitive, as in units.pl: MB is a megabyte and
// Mb a megabit. Any casing not listed here is ambiguous and yields no claim.
export const DATA_SIZE_SYMBOLS: ReadonlySet<string> = new Set([
  "B",
  "kB",
  "MB",
  "GB",
  "TB",
  "KiB",
  "MiB",
  "GiB",
  "TiB",
]);

export const DATA_SIZE_WORDS: ReadonlyMap<string, string> = new Map(
  ["", "kilo", "mega", "giga", "tera", "kibi", "mebi", "gibi", "tebi"].flatMap(
    (prefix) => [
      [`${prefix}byte`, `${prefix}bytes`],
      [`${prefix}bytes`, `${prefix}bytes`],
    ],
  ),
);

/** The unit a matched unit word stands for; null when it is ambiguous. */
function resolveUnit(raw: string): string | null {
  if (!DATA_SIZE_TOKEN.test(raw)) {
    return UNIT_MAP.get(raw.toLowerCase()) ?? null;
  }
  if (DATA_SIZE_SYMBOLS.has(raw)) return raw;
  return DATA_SIZE_WORDS.get(raw.toLowerCase()) ?? null;
}

// The units units.pl does not convert: only these are part of a property key,
// as in "output_budget_chars". A converted unit (time, data size) goes in the
// claim's unit alone, so bounds in seconds and ms share one key.
const UNIT_SUFFIX: ReadonlyMap<string, string> = new Map([
  ["characters", "chars"],
  ["words", "words"],
  ["pixels", "px"],
  ["months", "months"],
  ["years", "years"],
  ["percent", "percent"],
]);

// A phrase that opens a sentence with the case it holds in, after an optional
// label or list marker. "At most" and "At least" open a bound, not a case.
const LEADING_SCOPE =
  /(?:^(?:[-*+]|\d+[.)])?|:)\s*(?:if|when|whenever|unless|while|once|where|in|during|for|after|before|on|at(?!\s+(?:most|least))|by|with|without|under|per|upon|behind|within|inside|outside|until|since|from|as)(?![-\w])/i;
const CONDITION =
  /\b(?:if|when|whenever|unless|while|where|except|until|during|provided that|in case|as long as)\b/i;
const QUOTED = /`[^`]*`/g;
// A sentence's subject ends at its modal or verb, and starts after any list
// marker.
const SUBJECT_END =
  /\b(?:must|shall|should|expires?|(?:caps?|capped) at)(?![-\w])/i;
const LIST_MARKER = /^[-*+\d.) ]+/;
// "Production:" or "R1:" before the subject names a case or a tag, which no
// claim key may absorb.
const LABEL = /[:\n]/;
// The values a subject lists ("in GBP, ILS and ZAR", "the a, b columns of"),
// whose commas separate no case from the subject.
const VALUES_AFTER_IN = /^((?:every|each|all) [^,]* in ).*/i;
const VALUES_BEFORE_FIELDS =
  /^(?:the )?[\w`-]+(?:(?:,(?: and| or)?| and| or) [\w`-]+)*( (?:columns?|fields?|propert(?:y|ies)) )/i;
// What shows that a subject holds more than the thing it names: a comma, or an
// opening quantifier or adverb ("Most", "Typically").
const UNCLEAR_SUBJECT =
  /,|^(?:most|some|many|few|several|certain|other|otherwise|often|sometimes|[a-z]+ly)(?![-\w])/i;
// A later article ("Today the timeout") or a relative clause. The subject of a
// "reported as" sentence describes the case its code names, so it has both.
const NARROWED_SUBJECT =
  /(?<!\b(?:of|all|both))\s(?:the|a|an)(?![-\w])|\s(?:that|which|who|whom|whose)\s/i;
// A preposition other than "of" scopes or qualifies the subject ("in
// production", "for admins", "per tenant"), with or without an article.
const PREPOSITION_SCOPE =
  / (?:in|on|for|per|under|at|after|before|during|from|to|with|without|within|by|into|onto|over|upon|behind|inside|outside|until|since|between|among|across|through|throughout|via|against|near|around|about|toward|towards|beyond|below|above|beside|besides|except|like|unlike|as|off|past|amid|alongside|regarding|concerning|following) \S/i;
// Words and hyphenated forms that qualify a subject the way a preposition does
// ("including retries"), so its last word is not the quantity.
const SUBJECT_QUALIFIER =
  /(?<![-\w])(?:including|excluding|vs|versus|plus|minus|using|assuming|given|regardless of|irrespective of|instead of|other than|incl|excl|net of|inclusive of|exclusive of|excepting|not counting|sans)(?![-\w])| w\//i;
// A closing "on-prem" or "per-tenant" narrows the subject; "per-test report"
// only modifies the word after it.
const SCOPE_TAIL = / (?:on|off|per|post|pre|in|intra|cross|mid)-[\w-]+$/i;
// "size allowed", "files stored locally": a subject that ends in a participle
// or an adverb names no property with its last word.
const QUALIFIED_TAIL = /(?:ed|ing|ly)$/i;
// Closing words that are not the quantity either ("size max", "timeout here").
const NON_NOUN_TAIL =
  /(?<![\w])(?:max|min|maximum|minimum|here|end-to-end|itself|too|alone|now|today|therefore|tbd|hard|soft|case)$/i;
// A bracket or a spaced dash or slash sets a scope beside the subject, as in
// "the timeout (for admins)".
const ASIDE = /[()[\]{}]| [-–—/] /;
// "NFR-12 Timeout" opens with the requirement's id, not its subject.
const ID_PREFIX = /^[A-Z]{2,}-\d+ /;
const PRONOUN_SUBJECT = /^(?:it|this|that|they|these|those|both)$/i;
// A bracketed tag or a discourse word would become part of the subject key.
const TAGGED_SUBJECT =
  /^(?:[([]|(?:todo|also|today|then|even|given|zero|now|however|thus|hence|perhaps|maybe)(?![-\w]))/i;
// A number of an expiry states no plain value: the modeler takes no expiry.
const EXPIRY_WORD = /\bexpir(?:e|es|ed|y|ation)\b/i;
// "1.000 MB" is a thousand in some locales and one in others.
const THOUSANDS_LIKE = /\.\d{3}$/;
const TRAILING_PREPOSITION = / (?:for|in|after|within)$/i;
const REPORTED_AS = /\bbe reported as\b/i;
const POST_MODAL_NEGATION =
  /\b(?:must|shall|should) (?:[a-z]+ ){0,3}(?:not|never|no longer)\b/i;
const MODAL_WORDS = /\b(?:must|shall|should)\b/gi;
const MULTI_SENTENCE = /[?!;\n]|\. [A-Z]/;
const RESOURCE_CONNECTOR =
  /\b(?:and|or|if|when|unless|while|before|after|without|with)\b/i;

// "snake_case", "camelCase": the name of a style, not of anything.
const CASE_STYLE = /[_-][Cc][Aa][Ss][Ee]$|[a-z]Case$/;
// "AES-256", "BCP-47": a standard or an algorithm. Other capitals followed by
// numbers ("REQ-001") are ids.
const STANDARD_NAME =
  /^(?:ISO|IEC|RFC|AES|SHA|RSA|BCP|FIPS|PEP|HS|ES|PS|TLS|SSL|UTF|IEEE|NIST|OWASP|PCI|SOC|X|ECDSA|ED|UUID|ULID|GUID|POSIX)(?:[-_]?\d)+$|^E\.\d+$/;
// The letter groups of "vX.Y.Z", "HH:MM" and "YYYY-MM-DD" stand for a value.
const PLACEHOLDER =
  /^v?(?:x{1,4}|y{1,4}|z|n|m{1,2}|d{1,2}|h{1,2}|s{1,3}|ddthh|major|minor|patch)$/i;
// A pattern keeps its placeholders beside literal parts: "app-YYYY-MM-DD.log",
// "release-x.y.z", "app.log.n". "20.x" is a wildcard of the same kind.
const DOTTED_PLACEHOLDER = /\.[xyzn](?![A-Za-z0-9])/i;
// A group made of date tokens only, such as "yyyyMMddHHmmss" or "DDMMYYYY",
// with an optional zone "Z". No English word is one.
const DATE_RUN = /^(?:yyyy|yy|mm|ddd|dd|hh|ss|ww|qq|t)+z?$/i;
const DATE_TOKEN = /yyyy|yy|mm|ddd|dd|hh|ss|ww|qq|t/gi;
const YEAR_OR_HOUR: ReadonlySet<string> = new Set(["yyyy", "yy", "hh"]);
const FOUR_YEARS = /^yyyy$/i;
// "NNNN-title.md", "RFC-XXXX.md", "release-MAJOR.MINOR", "orders.vN".
const COUNTER_GROUP = /^(?:N{2,}|n{3,}|X{3,}|v[NX]|v?(?:MAJOR|MINOR|PATCH))$/;
// "kibi-ENV-logs", "VERSION-amd64": a whole group of capitals beside lower case
// stands for a value, whatever digits sit elsewhere. A standard or algorithm
// before its number ("UTF-8") is a real one. Without a digit, three capitals in
// a row count even inside a word.
const CAPITAL_GROUP =
  /(?<![A-Za-z])(?!(?:ISO|IEC|RFC|AES|SHA|RSA|BCP|FIPS|PEP|TLS|SSL|UTF|IEEE|NIST|OWASP|PCI|SOC|ECDSA|UUID|ULID|GUID|POSIX)[-_]?\d)[A-Z](?:_?[A-Z]){2,}(?![A-Za-z])/;
const CAPITAL_RUN = /[A-Z]{3,}/;
const LOWER_CASE = /[a-z]/;
// "release-Major.Minor", "/sitemap-N.xml".
const VERSION_WORDS = /(?<![A-Za-z])(?:major\.minor|minor\.patch)(?![A-Za-z])/i;
const NUMBERED_FILE = /[-.]N\.[a-z]+$/;
const SHORT_DATE_GROUP = /^(?:yy|mm|dd|hh|ss)$/i;
const CAPITALS = /^[A-Z]+$/;
// "ALL_CAPS", "lower_camel", "dot.separated": a style named in words.
const STYLE_WORD =
  /(?<![A-Za-z])(?:caps|snake|camel|kebab|pascal)(?![A-Za-z])|^dot[._-](?:case|separated)$/i;
const ENCODING_NAME = /^(?:windows|latin|cp)[-_]\d+$/i;
// "02:00-04:00" is a window, not one time.
const TIME_RANGE = /^\d{1,2}:\d{2}(?:-|\.\.)\d{1,2}:\d{2}$/;
const FILE_SUFFIX = /\.[a-z]+$/;
const FORMAT_NOUNS: ReadonlySet<string> = new Set([
  "format",
  "convention",
  "pattern",
  "style",
]);
// A hyphenated value with none of these marks is a name only if the subject
// asks for one; elsewhere it describes ("IPv6-ready", "non-interactive").
const LITERAL_MARK = /[._:/]/;
const NAMING_NOUNS: ReadonlySet<string> = new Set([
  "id",
  "code",
  "identifier",
  "slug",
  "command",
  "version",
  "rule",
  "name",
  "key",
  "tag",
  "step",
  "fence",
  "folder",
  "file",
]);
// Endings and joining words of a description, however long it is.
const ADJECTIVE_VALUE =
  /-(?:only|readable|sensitive|insensitive|safe|free|based|specific|aware|friendly|compatible|local|closed|deleted|wide|level|time|formed|terminated|column|case|bit|byte|encoded)$|-(?:to|of|by|and|or)-|^(?:utf|iso)-\d|^\d+-[a-z]/i;
const NEGATIVE_NUMBER = /^-\.?\d/;
const DECIMAL_VALUE = /^(?:0|[1-9]\d*)\.\d+$/;
const VERSION_WORD = /\bversion\b/i;
const NUMERIC_RANGE = /^\d+(?:\.\d+)?[a-z%]*(?:-|\.{2,})\d+(?:\.\d+)?[a-z%]*$/i;
const SLASHED_ALTERNATIVES = /^[a-z]+(?:\/[a-z]+)+$/i;
const FILE_EXTENSION = /\.[a-z][a-z0-9]*$/i;
// A last part such as "compliant" or "encrypted" states a quality.
const QUALITY_ENDING =
  /-[a-z]*(?:ed|able|ible|ant|ent|ive|ful|less|ready|valid|safe|only|free|based|aware|proof)$/;

// A bare "b" needs its space: "3B" is not three bytes.
const UNIT_PATTERN =
  "ms|milliseconds?|s|secs?|seconds?|mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?|(?:kilo|mega|giga|tera|kibi|mebi|gibi|tebi)?bytes?|[kmgt]i?b|(?<= )b|chars?|characters?|words?|px|pixels?|%|percent";
const NUMBER_PATTERN = `${INT_PATTERN}(?:\\.\\d+)?`;
const WORD_NUMBERS = "zero|one|two|three|four|five|six|seven|eight|nine|ten";
const INT_OR_WORD_PATTERN = `${INT_PATTERN}|${WORD_NUMBERS}`;
const MODAL_PREFIX = "^(?<subject>.+?) (?:must|shall|should)";

const COMPARATIVE_WITH_UNIT = new RegExp(
  `${MODAL_PREFIX} (?:always )?be (?<operator>less than or equal to|greater than or equal to|less than|greater than|below|above|minimum|maximum|at least|at most|no more than|no less than|no fewer than|up to) (?<value>${NUMBER_PATTERN}|(?:${WORD_NUMBERS})(?= )) ?(?<unit>${UNIT_PATTERN})$`,
  "i",
);

const EXACT_NUMERIC = new RegExp(
  `${MODAL_PREFIX} (?:always )?be (?<value>-?${NUMBER_PATTERN})(?: ?(?<unit>${UNIT_PATTERN}))?$`,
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

function parseNumberValue(raw: string): number | null {
  // "0600" is a file mode or an identifier, not the number 600.
  if (/^-?0\d/.test(raw)) return null;
  const parsed = numberToken(raw) ?? Number(raw.replaceAll(",", ""));
  // Too large to hold exactly: an integer past 2^53, or Infinity.
  return Math.abs(parsed) <= Number.MAX_SAFE_INTEGER ? parsed : null;
}

/**
 * Whether a sentence states something for some cases only. A typed claim holds
 * everywhere, so none is read from such a sentence. Quoted text is a value,
 * not a condition.
 */
export function isScopedOrConditional(statement: string): boolean {
  const unquoted = statement.trim().replace(QUOTED, "`value`");
  const lead = unquoted.split(SUBJECT_END)[0] as string;
  const subject = lead
    .replace(LIST_MARKER, "")
    .replace(/[ \t]+/g, " ")
    .replace(VALUES_AFTER_IN, "$1")
    .replace(VALUES_BEFORE_FIELDS, "$1");
  const named = subject.trim();
  return (
    LEADING_SCOPE.test(unquoted) ||
    CONDITION.test(unquoted) ||
    LABEL.test(lead) ||
    UNCLEAR_SUBJECT.test(subject) ||
    PRONOUN_SUBJECT.test(named) ||
    TAGGED_SUBJECT.test(subject) ||
    ID_PREFIX.test(subject) ||
    ASIDE.test(named) ||
    (!REPORTED_AS.test(unquoted) &&
      (NARROWED_SUBJECT.test(subject) ||
        PREPOSITION_SCOPE.test(subject) ||
        SUBJECT_QUALIFIER.test(subject) ||
        SCOPE_TAIL.test(named) ||
        // Without a modal or verb to end it, the lead is the whole sentence
        // and has no last word of its own.
        (lead !== unquoted &&
          (QUALIFIED_TAIL.test(named) || NON_NOUN_TAIL.test(named)))))
  );
}

/**
 * Whether a sentence is one unconditional, affirmative clause with exactly one
 * modal, the only kind a typed or counted claim is read from.
 */
export function isSingleAffirmativeClause(statement: string): boolean {
  const cleaned = cleanStatement(statement);
  return !(
    isScopedOrConditional(cleaned) ||
    POST_MODAL_NEGATION.test(cleaned) ||
    MULTI_SENTENCE.test(cleaned) ||
    NEGATED_SUBJECT.test(cleaned) ||
    cleaned.match(MODAL_WORDS)?.length !== 1
  );
}

function cleanStatement(statement: string): string {
  return statement
    .trim()
    .replace(/[ \t]+/g, " ")
    .replace(/\.$/, "");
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

function headTokens(subject: string): string[] {
  // A dotted product or file name ("Node.js") is one word.
  const head = (stripDeterminer(subject).split(/ of /i)[0] as string).replace(
    /(?<=[a-z])\.(?=[a-z])/gi,
    "",
  );
  return normalizeKey(head).split("_");
}

// Three or more lowercase words, such as "branch-store-not-compiled", are a code
// even when the last one reads as a quality.
const COMPOUND_CODE = /^[a-z]+(?:-[a-z]+){2,}$/;

/**
 * Two parts around a slash are a choice ("amd64/arm64"), unless they read as
 * a path: a leading ".", a scheme, or a file extension. A leading or trailing
 * slash, or a third part, is a path too.
 */
function isSlashChoice(value: string): boolean {
  const parts = value.split("/");
  return (
    parts.length === 2 &&
    parts.every(Boolean) &&
    !value.startsWith(".") &&
    !value.includes(":") &&
    !FILE_EXTENSION.test(value)
  );
}

/**
 * Whether a value holds a date or time placeholder as a whole letter group.
 * A lone lower-case pair ("comm-dd") may be a word, so it counts only in
 * capitals or beside another pair.
 */
function isDateRun(group: string): boolean {
  if (!DATE_RUN.test(group)) return false;
  const tokens = group.match(DATE_TOKEN) as string[];
  return (
    tokens.length > 1 &&
    tokens.some((token) => YEAR_OR_HOUR.has(token.toLowerCase()))
  );
}

function holdsDatePlaceholder(groups: string[]): boolean {
  const pairs = groups.filter((group) => SHORT_DATE_GROUP.test(group));
  return (
    groups.some((group) => FOUR_YEARS.test(group) || isDateRun(group)) ||
    pairs.some((pair) => CAPITALS.test(pair)) ||
    pairs.length > 1
  );
}

/** Whether a value writes a placeholder in capitals beside lower-case text. */
function holdsCapitalPlaceholder(value: string): boolean {
  return (
    LOWER_CASE.test(value) &&
    (CAPITAL_GROUP.test(value) ||
      (!/\d/.test(value) && CAPITAL_RUN.test(value)))
  );
}

/** Whether a value describes the shape of values rather than being one. */
function isFormatValue(value: string): boolean {
  const groups = value.split(/[^A-Za-z]/);
  const words = value
    .replace(FILE_SUFFIX, "")
    .split(/[^A-Za-z]/)
    .filter(Boolean);
  return (
    CASE_STYLE.test(value) ||
    STANDARD_NAME.test(value) ||
    holdsDatePlaceholder(groups) ||
    groups.some((group) => COUNTER_GROUP.test(group)) ||
    DOTTED_PLACEHOLDER.test(value) ||
    VERSION_WORDS.test(value) ||
    NUMBERED_FILE.test(value) ||
    holdsCapitalPlaceholder(value) ||
    STYLE_WORD.test(value) ||
    ENCODING_NAME.test(value) ||
    // A lone lowercase letter ("1.5x", "1-2x_y") is no placeholder by itself.
    (words.some((word) => word.length > 1 || word !== word.toLowerCase()) &&
      words.every((word) => PLACEHOLDER.test(word)))
  );
}

/** Whether an exact value names something, not describes or offers a choice. */
function isIdentifierValue(
  value: string,
  verb: string,
  subject: string,
  propertyKey: string,
): boolean {
  const noun = singularize(headTokens(subject).at(-1) as string);
  if (
    (isFormatValue(value) && !FORMAT_NOUNS.has(noun)) ||
    NEGATIVE_NUMBER.test(value) ||
    NUMERIC_RANGE.test(value) ||
    TIME_RANGE.test(value) ||
    SLASHED_ALTERNATIVES.test(value) ||
    isSlashChoice(value)
  ) {
    return false;
  }
  // "default to" and "reported as" introduce a literal, and so do its marks.
  if (!/be$/i.test(verb)) return true;
  if (
    !value.includes("/") &&
    QUALITY_ENDING.test(value) &&
    !COMPOUND_CODE.test(value)
  ) {
    return false;
  }
  if (LITERAL_MARK.test(value)) return true;
  if (!NAMING_NOUNS.has(noun) || ADJECTIVE_VALUE.test(value)) {
    return false;
  }
  // Without a digit, a compound name has three parts or more, and needs a key
  // of its own.
  return (
    /\d/.test(value) || (value.split("-").length > 2 && propertyKey !== "value")
  );
}

function stripDeterminer(subject: string): string {
  return subject.replace(/^(?:the|a|an|each|every) /i, "");
}

function propertyFromSubject(
  subject: string,
  unit?: string,
  prefix?: string,
): string {
  const tokens = headTokens(subject);
  const last = tokens[tokens.length - 1] as string;
  const noun =
    tokens.length >= 2
      ? GENERIC_HEAD_NOUNS.has(last)
        ? `${tokens[tokens.length - 2]}_${last}`
        : last
      : "value";
  const base = prefix && noun !== prefix ? `${prefix}_${noun}` : noun;
  const suffix = unit && UNIT_SUFFIX.get(unit);
  if (!suffix) return base;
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

function quantityPropertyKey(verb: string, quantity: string): string {
  const action = normalizeKey(verb.replace(/always /i, ""));
  return action === "be" ? quantity : `${action}_${quantity}`;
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
  if (!isSingleAffirmativeClause(statement)) return null;
  const cleaned = cleanStatement(statement);

  const numeric = !EXPIRY_WORD.test(cleaned);

  const comparative = numeric && cleaned.match(COMPARATIVE_WITH_UNIT)?.groups;
  if (comparative) {
    const subject = comparative.subject as string;
    const operatorText = comparative.operator as string;
    const valueText = comparative.value as string;
    const unitRaw = comparative.unit as string;
    const unit = resolveUnit(unitRaw);
    const operator = comparativeOperator(operatorText);
    const parsed = parseNumberValue(valueText);
    if (unit === null || parsed === null || THOUSANDS_LIKE.test(valueText)) {
      return null;
    }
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

  const exactNum = numeric && cleaned.match(EXACT_NUMERIC)?.groups;
  if (exactNum) {
    const subject = exactNum.subject as string;
    const valueText = exactNum.value as string;
    const unitRaw = exactNum.unit;
    const unit = unitRaw ? resolveUnit(unitRaw) : undefined;
    const parsed = parseNumberValue(valueText);
    if (
      unit === null ||
      parsed === null ||
      (unit !== undefined && THOUSANDS_LIKE.test(valueText))
    ) {
      return null;
    }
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
    const verbLower = verb.toLowerCase();
    const propertyKey =
      verbLower === "be reported as"
        ? "reported_code"
        : propertyFromSubject(
            subject,
            undefined,
            verbLower.endsWith("to") ? "default" : undefined,
          );
    if (isIdentifierValue(value, verb, subject, propertyKey)) {
      return strictSuggestion(
        payload,
        `${verb} ${value}`,
        {
          subject_key: normalizeSubjectKey(stripDeterminer(subject)),
          property_key: propertyKey,
          operator: "eq",
          // "default to 1.5" states the number "be 1.5" does; a version
          // stays as written.
          ...(numeric &&
          verbLower.endsWith("to") &&
          DECIMAL_VALUE.test(value) &&
          !VERSION_WORD.test(subject)
            ? numericValueFields(Number(value))
            : { value_type: "string" as const, value_string: value }),
        },
        "An exact identifier or path requirement value is a string strict property.",
        0.86,
      );
    }
  }

  if (!includeBoundedCardinality || !numeric) return null;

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
      // A data size is read only as one exact unit: "KB" and "MB of logs"
      // would lose or guess the quantity.
      const unit = namesDataSize(resource)
        ? resolveUnit(resource)
        : UNIT_MAP.get(resource.toLowerCase());
      if (unit === null || parsed === null) return null;
      // "run for no fewer than 10 minutes" bounds when something happens, not
      // a quantity of the subject.
      if (unit && !UNIT_SUFFIX.has(unit) && TRAILING_PREPOSITION.test(verb)) {
        return null;
      }
      // A converted unit is the quantity, not a thing to count: its bounds
      // share one key whatever the unit and the operator. The verb stays in
      // the key, since what a cache holds and what it evicts differ.
      const propertyKey =
        unit && !UNIT_SUFFIX.has(unit)
          ? quantityPropertyKey(
              verb,
              namesDataSize(resource) ? "size" : "duration",
            )
          : cardinalityPropertyKey(operator, resourceKey);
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
