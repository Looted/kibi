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
  /** Cues where letter case matters, tried when `pattern` finds nothing. */
  readonly casedPattern?: RegExp;
};

const NUMBER = "(?:\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d+)?";
const NUMBER_WORD = "(?:zero|one|two|three|four|five|six|seven|eight|nine|ten)";
const NUMBER_OR_WORD = `(?:${NUMBER}|${NUMBER_WORD})`;
/** `one of the values` names membership in a set, not a count. */
const NUMBER_OR_UNCOUNTED_WORD = `(?:${NUMBER}|${NUMBER_WORD}(?!\\s+of\\b))`;
/**
 * A glued single-letter time unit (`30s`, `5m`) counts only after an explicit
 * bound or modal cue; on its own it also reads as a plural (`400s`, `1990s`)
 * or a label (`3D`).
 */
const SHORT_TIME_UNIT = "(?:ms|s|m|h|d)?";
/** `2D`, `3D` and `4D` name dimensions, not days. */
const NOT_DIMENSION = "(?![234]d(?![A-Za-z0-9_]))";
const END_OF_TOKEN = "(?![A-Za-z0-9_])";

/** A number that counts several things: not `1`, and not `one`. */
const PLURAL_COUNT =
  "(?:[1-9]\\d{0,2}(?:,\\d{3})+|[1-9]\\d+|[02-9]|zero|two|three|four|five|six|seven|eight|nine|ten)";
/** Function words, which are neither the adjective nor the noun of a count. */
const FUNCTION_WORD =
  "(?:a|an|the|of|or|and|nor|to|in|on|at|by|for|from|with|without|as|is|are|was|be|if|when|where|which|whatever|while|until|before|after|outside|inside|within|under|over|also|instead|only|each|another|means|then|than|that|this|these|those|its|it|per|must|shall|should|may|can|will|not|no|but|so|has|does|do)\\b";
/** Words ending in `s`; `status`, `access` and `analysis` are singular. */
const PLURAL_NOUN = `(?!${FUNCTION_WORD}|(?:always|perhaps|plus|versus)\\b)(?:[a-z][a-z-]*(?<!s|u|si)s|people|children|women|men|criteria|indices|matrices)\\b`;
/** A number after one of these names a thing rather than counting it. */
const LABEL_WORD =
  "(?:adr|appendix|chapter|code|example|exit|fig\\.?|figure|http|item|java|kibi|line|milestone|mode|node|page|phase|port|pr|python|req|requirement|rfc|scenario|schema|section|sprint|status|ticket|tier|lane|version|windows)";
const LABEL_BEFORE = `(?<!\\b${LABEL_WORD}\\s+)`;
/** `Phase 2` reads as `Phase #2` to the cues that keep letter case. */
const NUMBER_AFTER_LABEL = new RegExp(`\\b(${LABEL_WORD}\\s+)(?=\\d)`, "gi");
/** Where a counted number may start: not inside a tag or after an arrow. */
const COUNT_START = `(?<![A-Za-z0-9_#.,:/$-])(?<![-=]>\\s*)${LABEL_BEFORE}`;
/** Whitespace on one line: a count never runs into the next line. */
const GAP = "[^\\S\\r\\n]";
const OR_MORE = `(?:${GAP}+or${GAP}+(?:more|fewer|less))?`;
const STATUS_CODE =
  "(?:200|201|202|204|301|302|304|400|401|403|404|405|409|410|415|422|429|500|501|502|503|504)\\b";
const NOT_STATUS_CODE = `(?!(?<=\\b(?:returns?|returned|returning|responds?\\s+with|fails?\\s+with)\\s+)${STATUS_CODE})(?!${STATUS_CODE}\\s+(?:[a-z-]+\\s+)?(?:errors?|responses?|codes?|status(?:es)?)\\b)`;
const NOT_YEAR =
  "(?!(?<=\\b(?:in|since|from|during|of|the|until|before|after)\\s+)(?:19|20)\\d\\d\\b)";
const WORD = `(?!${FUNCTION_WORD})[a-z][a-z-]*`;
/** Words between a count and its noun: `three built-in Prolog rules`. */
const MODIFIERS = `(?:${WORD}${GAP}+){0,3}?`;
/** A plain count: `3 backups`, `five concurrent uploads`, `7 or more words`. */
const COUNTED_PLURAL = `${COUNT_START}${NOT_STATUS_CODE}${NOT_YEAR}${PLURAL_COUNT}\\+?${OR_MORE}${GAP}+${MODIFIERS}${PLURAL_NOUN}`;
/** After a `1` these say where or how, not what is counted: `returns 1 otherwise`. */
const ADVERB =
  "(?:above|afterwards|again|always|anyway|automatically|below|directly|explicitly|first|here|immediately|implicitly|initially|later|never|now|otherwise|silently|successfully|there|too|unconditionally|whenever|yet)\\b";
/** A count of one written as a digit, before any noun: `1 approval`. */
const COUNTED_DIGIT_ONE = `${COUNT_START}1${OR_MORE}${GAP}+(?!${ADVERB})(?:${WORD}${GAP}+)?${WORD}`;
/**
 * `one` is mostly an article, so it counts only after a modal and its verb
 * (`must run one worker`) or a requirement verb (`needs one owner`), but not
 * in `uses one serializer`.
 */
const MODAL_VERB = `(?:must|shall|should|may|can|will)${GAP}+(?:(?:not|never|always|only)${GAP}+)?[a-z]+`;
const REQUIREMENT_VERB =
  "(?:requires?|needs?|gets?|keeps?|allows?|have|has|permits?)";
const COUNTED_WORD_ONE = `\\b(?:${MODAL_VERB}|${REQUIREMENT_VERB})${GAP}+(?:(?:only|exactly)${GAP}+)?one${OR_MORE}${GAP}+(?:${WORD}${GAP}+)?${WORD}`;

/**
 * `one` also counts in an imperative that opens a sentence or a list item:
 * `Run one migration at a time.` A determiner or `day one` is not a verb.
 */
const IMPERATIVE_ONE = `(?<=(?:^|[.!?;]\\s|\\n)\\s*(?:[-*]\\s+)?)(?!${FUNCTION_WORD}|(?:any|day|either|every|neither|some)\\b)[a-z]+${GAP}+(?:(?:only|exactly)${GAP}+)?${LABEL_BEFORE}one${OR_MORE}${GAP}+(?:${WORD}${GAP}+)?${WORD}`;

/** `Only one instance` opening a sentence or a list item is a bound. */
const LEADING_ONLY_ONE = `(?<=(?:^|[.!?;]\\s|\\n)\\s*(?:[-*]\\s+)?)only${GAP}+one${OR_MORE}${GAP}+(?:${WORD}${GAP}+)?${WORD}`;

/**
 * The one value a sentence assigns: `12`, `0.8`, `30s`. `one` must end its
 * clause, and a version, a ratio, `3D` or `1990s` is not a value.
 */
const SINGLE_VALUE = `${NOT_DIMENSION}(?!(?:19|20)\\d0s\\b)(?:${NUMBER}${SHORT_TIME_UNIT}|(?!one\\b)${NUMBER_WORD}(?!\\s+(?:of|another)\\b)|one(?=\\s*(?:[.!?;,]|$)))(?![A-Za-z0-9_-]|[.:]\\d)`;
/** Nouns that name a measurable setting: `pool size of 10`, `Max retries: 5`. */
const MEASURE_NOUN =
  "(?:attempts|budget|capacity|concurrency|confidence|count|default|delay|depth|duration|height|interval|length|limit|max|maximum|min|minimum|parallelism|period|probability|quota|rate|ratio|replicas|retries|score|similarity|size|threshold|timeout|ttl|weight|width|workers)";

/**
 * A number word joined to a unit: `three-member quorum`. Other nouns are not
 * counts here: `two-factor`, `three-way`.
 */
const HYPHENATED_WORD_COUNT = `\\b(?!one\\b|zero\\b)${NUMBER_WORD}-(?:nanosecond|microsecond|millisecond|second|minute|hour|day|week|month|year|byte|node|member|replica|character|word|line|item|row|record|request|user|seat|key|file)\\b`;

/** Words that name a design or a kind, not a measure: `3-way`, `2-factor`. */
const NOT_A_MEASURE =
  "(?:based|click|dimensional|factor|fold|indexed|legged|phase|star|tier|to|way|wheel)";

/**
 * Digits joined to a lowercase word that modifies the next one: `6-digit
 * code`, `256-bit AES`. Not `2-d` or `3-dimensional`, a range, a version, an identifier with more
 * parts, or the `24-hour format` of a clock.
 */
const HYPHENATED_COUNT = `(?<![A-Za-z0-9_#.,$-])(?!0-day\\b)(?!24-hour${GAP}+(?:format|clock|notation)\\b)(?:\\d{1,3}(?:,\\d{3})+|\\d+)-(?!${NOT_A_MEASURE}\\b)[a-z]{2,}(?=${GAP}+[A-Za-z(]|-[a-z]|,${GAP}+[a-z])`;

/**
 * A count of an acronym plural: `2 CPUs`, `1,000 MAUs`, `4 vGPUs`. Letter case
 * tells `CPUs` from `status`.
 */
const ACRONYM_COUNT = `(?<![A-Za-z0-9_#.,:/$-])(?<![-=]>\\s*)(?!(?<=\\b(?:[Ii]n|[Ss]ince|[Ff]rom|[Dd]uring|[Oo]f|[Tt]he|[Uu]ntil|[Bb]efore|[Aa]fter)\\s+)(?:19|20)\\d\\d\\b)${PLURAL_COUNT}\\+?${GAP}+(?:${WORD}${GAP}+){0,2}?[a-z]?[A-Z]{2,}s\\b`;

/**
 * An HTTP status code reads as one when one of these words is among the two
 * before it: `Handle 404 URLs`, not `Handle 150 APIs`. The acronym then loses
 * its plural `s`, unless `per` makes it a rate: `500 RPCs per second`.
 */
const ACRONYM_AFTER_STATUS =
  /(?<=\b(?:[Rr]eturns?|[Rr]esponds?|[Rr]eply|[Ss]ends?|[Hh]andles?|[Tt]hrows?|[Ee]mits?|[Ww]ith|HTTP|[Ss]tatus|[Cc]ode|[Ee]rror)\s+(?:[\w-]+\s+)?)((?:10[0-3]|2[01]\d|22[0-6]|30[0-8]|4[0-4]\d|45[01]|50\d|51[01])\+?[^\S\r\n]+(?:[a-z]+[^\S\r\n]+){0,2}[a-z]?[A-Z]{2,})s\b(?![^\S\r\n]+per[^\S\r\n]+\w)/g;

const CURRENCY_CODE =
  "(?:AUD|BRL|CAD|CHF|CNY|CZK|DKK|EUR|GBP|HKD|HUF|INR|JPY|KRW|MXN|NOK|NZD|PLN|SEK|SGD|USD|ZAR)";
/** An amount with an ISO 4217 code: `EUR 10,000`, `50 EUR`. */
const CODED_AMOUNT = `\\b${CURRENCY_CODE}${GAP}?${NUMBER}(?![A-Za-z0-9_])|(?<![A-Za-z0-9_#.,-])${NUMBER}${GAP}?${CURRENCY_CODE}\\b`;

/**
 * An amount of money: `$1,000`, `€50`. A single digit after `$` is a shell
 * parameter unless a money word or `per` goes with it.
 */
const MONEY_AMOUNT = `(?:[€£]${GAP}?${NUMBER}|(?<![A-Za-z0-9_$])\\$(?:\\d{2,}|\\d(?=[,.]\\d)|(?<=\\b(?:charges?|costs?|pays?|fees?|price|exceeds?|under|over|above|below|than|most|least)${GAP}+\\$)\\d|\\d(?=${GAP}+per\\b))(?:,\\d{3})*(?:\\.\\d+)?)(?![A-Za-z0-9_{]|\\.\\d)`;

/**
 * Labels that are verbs too (`we test 3 browsers`), so they name a thing only
 * when capitalised. Matched case-sensitively, apart from the patterns.
 */
const VERB_LABEL =
  "(?:Case|Issue|Level|Option|Part|Rule|Stage|Step|Table|Test)";
/** Verbs that can follow a label and take a preposition: `Step 3 runs after`. */
const AFTER_LABEL_VERB =
  "(?:applies|asks|becomes|begins|belongs|checks|comes|consists|continues|covers|deals|depends|ends|exits|fails|falls|finishes|focuses|follows|goes|happens|lists|lives|looks|moves|occurs|operates|passes|refers|relates|remains|reports|resolves|restarts|returns|runs|shows|sits|starts|stays|stops|succeeds|switches|waits|works)\\b";
/**
 * An imperative that opens a sentence with such a verb and counts a plural:
 * `Test 3 browsers before each release`, `Stage 3 canary pods.`
 */
const IMPERATIVE_COUNT = `(?<=(?:^|[.!?;:]\\s)\\s*(?:[-*]\\s+)?)${VERB_LABEL}\\s+${PLURAL_COUNT}\\s+(?!${AFTER_LABEL_VERB})(?:${WORD}\\s+){0,3}?${PLURAL_NOUN}(?=\\s+(?:after|against|at|before|each|every|for|in|on|per)\\b|\\s*(?:[.!?;,]|$))`;
/** A capitalised verb-label that names a thing: `Test 2 covers the parser`. */
const VERB_LABEL_BEFORE_NUMBER = new RegExp(
  `(?!${IMPERATIVE_COUNT})\\b(${VERB_LABEL}\\s+)(?=\\d|(?:one|two|three|four|five|six|seven|eight|nine|ten)\\b)`,
  "gm",
);

const NUMERIC_CARDINALITY_BRANCHES = [
  // Explicit bound: `at most 3`.
  `\\b(?:at\\s+most|at\\s+least|exactly|no\\s+more\\s+than|no\\s+fewer\\s+than|no\\s+less\\s+than|fewer\\s+than|more\\s+than|less\\s+than|greater\\s+than|up\\s+to|(?:rate\\s+)?limited\\s+to|cap(?:s|ped)?\\s+at)\\s+${NUMBER_OR_WORD}${SHORT_TIME_UNIT}${END_OF_TOKEN}`,
  // Modal exact value: `shall be 30s`.
  `\\b(?:must|shall|should)\\s+(?:always\\s+)?be\\s+${NOT_DIMENSION}${NUMBER_OR_UNCOUNTED_WORD}${SHORT_TIME_UNIT}${END_OF_TOKEN}`,
  // Range: `between 1 and 5`.
  `\\bbetween\\s+${NUMBER}${SHORT_TIME_UNIT}\\s+and\\s+${NUMBER}${SHORT_TIME_UNIT}${END_OF_TOKEN}`,
  // Comparator, but not the head of an arrow (`->`, `=>`).
  `(?<![-=])(?:<=|>=|<|>)\\s*${NUMBER}${SHORT_TIME_UNIT}${END_OF_TOKEN}`,
  // Fractional seconds: `0.1s`.
  `(?<![A-Za-z0-9_#.-])\\d+\\.\\d+s${END_OF_TOKEN}`,
  // A number with a percent sign or a unit.
  `(?<![A-Za-z0-9_#.-])${NUMBER_OR_UNCOUNTED_WORD}\\+?(?:${GAP}*%(?!\\w)|${GAP}?(?:ms|kb|kib|mb|mib|gb|gib|tb|tib|ns|us|px)${END_OF_TOKEN}|${GAP}+[smhd](?![A-Za-z0-9_'])|${GAP}+(?:percent(?:age)?|bytes?|bits?|kilobytes?|megabytes?|gigabytes?|nanoseconds?|microseconds?|milliseconds?|secs?|seconds?|mins?|minutes?|hrs?|hours?|days?|weeks?|months?|years?|chars?|characters?|words?|fps|rps|rpm|hz)\\b)`,
  // A number before a listed noun, unless it is labelled: not `ADR 2 records`.
  `${COUNT_START}${NUMBER_OR_UNCOUNTED_WORD}${GAP}+(?:[a-z]+${GAP}+)?(?:entries|items?|rows?|records?|requests?|retries|attempts?|sessions?|replicas?|users?|seats?|files?|fields?|columns?|keys?|tokens?|routes?|endpoints?|events?|pixels?|frames?|tools?)\\b`,
  COUNTED_PLURAL,
  COUNTED_DIGIT_ONE,
  COUNTED_WORD_ONE,
  IMPERATIVE_ONE,
  LEADING_ONLY_ONE,
  HYPHENATED_WORD_COUNT,
  MONEY_AMOUNT,
  // An assignment: `set to 8`, but not a flag `set to 1 when ready`.
  `\\bsets?${GAP}+(?:[a-z][a-z_-]*${GAP}+){0,4}?to${GAP}+(?![01]${GAP}+(?:when\\b|${ADVERB}))${SINGLE_VALUE}`,
  // A bound or an equality as a verb: `not exceed 8`, `equal 5`.
  `\\b(?:exceeds?|equals?)${GAP}+${SINGLE_VALUE}`,
  // A measure and its value: `length is 12`, `size of 10`, `retries: 5`.
  `\\b${MEASURE_NOUN}(?:${GAP}+(?:of|is|are|equals)${GAP}+|${GAP}*[=:]${GAP}*)${SINGLE_VALUE}`,
  // A ceiling: `cap concurrency at 8`.
  `\\b(?:cap|caps|capped|limit|limits|limited)${GAP}+(?:[a-z][a-z_-]*${GAP}+){0,3}?at${GAP}+${SINGLE_VALUE}`,
  // A default: `defaults to 30`, `four by default`.
  `\\bdefaults?\\s+to\\s+${NUMBER_OR_UNCOUNTED_WORD}${SHORT_TIME_UNIT}(?!\\.?[A-Za-z0-9_])`,
  `(?<![A-Za-z0-9_#.-])${NUMBER_OR_UNCOUNTED_WORD}\\s+by\\s+default\\b`,
  // A named measure: `a similarity of 0.8`, `the scorer rates at 100`.
  `\\b(?:(?:threshold|similarity|confidence|score|ratio|weight|probability)\\s+(?:of\\s+)?\\d+\\.\\d+|(?:rates|scores)\\s+at\\s+${NUMBER})(?!\\.?\\d)`,
  // A named field or permission mode: `telemetry_version 2`, `mode 0600`.
  "\\b(?:[a-z]+_[a-z_]+\\s+\\d+|mode\\s+`?0[0-7]{3})(?![A-Za-z0-9_]|\\.\\d)",
  // A dimension count: `16-dimensional`.
  "(?<![A-Za-z0-9_#.-])(?:[5-9]|[1-9]\\d+)-dimensional\\b",
];

const NUMERIC_THRESHOLD_BRANCHES = [
  `\\b(?:(?:maximum|minimum)(?:\\s+of)?|under|within|below|above|expires?(?:\\s+after)?|retained\\s+for)\\s+${NOT_DIMENSION}(?:\\d+${SHORT_TIME_UNIT}|${NUMBER_WORD}(?!\\s+of\\b))\\b`,
  "\\b(?:older|newer)\\s+than\\s+(?:(?:version|schema)\\s+)?\\d+(?:\\.\\d+)*\\b",
  // A whole schema version, not the major part of `2.0`.
  "\\bschema\\s+version\\s+\\d+\\b(?!\\.\\d)",
];

/**
 * Same patterns as CLI analyze-prose SIGNAL_PATTERNS.
 *
 * `numeric_cardinality` requires an explicit comparator/cardinality prefix,
 * modal exact numeric value (`shall be <number>`), numeric range
 * (`between <a> and <b>`), a number attached to a real unit/count noun, or a
 * count of a noun (`3 backups`, `1 approval`, `needs one owner`), so
 * bare references ("one", "404", "3xx", "v1", "2.0", "SHA-256", "#1099",
 * "-001") do not fire `strict_property`.
 */
const SIGNAL_PATTERNS = [
  {
    kind: "numeric_cardinality",
    candidateLane: "strict_property",
    confidence: 0.92,
    pattern: new RegExp(NUMERIC_CARDINALITY_BRANCHES.join("|"), "i"),
    casedPattern: new RegExp(
      [HYPHENATED_COUNT, ACRONYM_COUNT, CODED_AMOUNT].join("|"),
    ),
  },
  {
    kind: "numeric_threshold",
    candidateLane: "strict_property",
    confidence: 0.86,
    pattern: new RegExp(NUMERIC_THRESHOLD_BRANCHES.join("|"), "i"),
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
  // `Test 2` reads as `Test #2`, which no count pattern starts at. Only the
  // count patterns read a label, so the other patterns see the same matches.
  const unlabelled = prose
    .replace(VERB_LABEL_BEFORE_NUMBER, "$1#")
    .replace(ACRONYM_AFTER_STATUS, "$1");
  // Each kind appears once in SIGNAL_PATTERNS, so every kind is reported at
  // most once without further de-duplication.
  return SIGNAL_PATTERNS.flatMap((candidate: SignalPattern) => {
    const haystack =
      candidate.kind === "normative_modal" ? nonQuestionProse : unlabelled;
    const evidence =
      haystack.match(candidate.pattern)?.[0] ??
      (candidate.casedPattern &&
        haystack
          .replace(NUMBER_AFTER_LABEL, "$1#")
          .match(candidate.casedPattern)?.[0]);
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
