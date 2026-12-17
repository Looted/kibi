/**
 * Which of a requirement's recorded assumptions (`rests_on`) a row or card
 * shows, and how each is cut. Rows, cards and hook output share this, so the
 * condition a rule rests on is the part that survives a short budget, not the
 * story around it.
 */

/** Words that say outright that what a reason rests on holds only for now. */
export const STRONG_STOPGAP_CUE =
  /\b(for now|for the time being|temporar(?:y|ily)|stopgap|since (?:no ?one|nobody)|nobody|no one|at the moment|simplest thing)\b/i;

/** Words that often mark a stopgap but just as often mean something else. */
export const WEAK_STOPGAP_CUE = /\b(until|as long as|currently only)\b/i;

const MAX_STOPGAP_SENTENCES = 2;

const CUE_ANY = new RegExp(
  `${STRONG_STOPGAP_CUE.source}|${WEAK_STOPGAP_CUE.source}`,
  "i",
);

/** The sentences of a text, trimmed, in reading order. */
export function sentencesOf(reason: string): string[] {
  return reason
    .split(/(?<=[.!?])\s+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

/**
 * The sentences of a reason that read like a stopgap, strongest cue first and
 * in reading order within a strength, at most two. A weak cue such as "until"
 * often matches an unrelated sentence, so every matching sentence is quoted
 * rather than the first.
 */
export function stopgapSentences(reason: string): string[] {
  const sentences = sentencesOf(reason);
  const strong = sentences.filter((part) => STRONG_STOPGAP_CUE.test(part));
  const weak = sentences.filter(
    (part) => !STRONG_STOPGAP_CUE.test(part) && WEAK_STOPGAP_CUE.test(part),
  );
  return [...strong, ...weak].slice(0, MAX_STOPGAP_SENTENCES);
}

/** Words that say a thing no longer holds, in a sentence quoting the person. */
export const ENDING_CUE =
  /\b(?:no longer|not anymore|anymore|gone|deleted|removed|drop(?:ped)?|doesn'?t apply|does not apply|isn'?t true|is not true|stopped)\b/i;

const STOPWORDS = new Set(
  "the and for are was were with that this from have has had not but its they them their there then than into out all any can will would should must may too our your".split(
    " ",
  ),
);

/** A word cut to a rough stem: lower case, without a plural, `ed`/`ing` or final `e`. */
function stem(word: string): string {
  return word.replace(/(?:ing|ed|s)$/, "").replace(/e$/, "");
}

/** The meaningful terms of a text: stems of words of three letters or more that are not stopwords. */
export function meaningfulTerms(text: string): Set<string> {
  const terms = new Set<string>();
  for (const word of text.toLowerCase().match(/[a-z0-9']+/g) ?? []) {
    const bare = word.replace(/'/g, "");
    if (bare.length >= 3 && !STOPWORDS.has(bare)) terms.add(stem(bare));
  }
  return terms;
}

/** Terms two texts must share for one to be about the other. */
const SHARED_TERMS = 2;

/** Whether two texts share at least {@link SHARED_TERMS} meaningful terms. */
function shareTerms(left: string, right: string): boolean {
  const wanted = meaningfulTerms(left);
  let shared = 0;
  for (const term of meaningfulTerms(right)) if (wanted.has(term)) shared++;
  return shared >= SHARED_TERMS;
}

/**
 * Whether `quoted` (what the person said, as cited in `origin.ref`) says that
 * `item` no longer holds: one of its sentences ends with a cue such as "no
 * longer" or "deleted" and shares at least two meaningful terms with the item.
 */
export function saysNoLongerHolds(quoted: string, item: string): boolean {
  return sentencesOf(quoted).some(
    (sentence) => ENDING_CUE.test(sentence) && shareTerms(sentence, item),
  );
}

/**
 * Words that say a statement leaves something out of its own rule: "left
 * untouched", "except", "apart from", "other than", "excluding", "does not
 * apply to", "does not touch", and "leave/keep ... as it is".
 */
export const EXCEPTION_CUE =
  /\b(?:left (?:untouched|alone)|untouched|except|apart from|other than|exclud(?:e|es|ed|ing)|(?:does|do) not (?:apply to|touch)|not apply to|(?:leave|leaves|left|keep|keeps|kept)\b[^.!?]{0,60}\bas (?:it is|they are|is))\b/i;

/** Longest exception clause quoted back. */
const EXCEPTION_CLAUSE_CHARS = 160;

/**
 * The sentences of a statement that leave something out of its rule (see
 * {@link EXCEPTION_CUE}), each cut with {@link clipClause}, in reading order.
 */
export function exceptionClauses(statement: string): string[] {
  return sentencesOf(statement.replace(/\s+/g, " "))
    .filter((sentence) => EXCEPTION_CUE.test(sentence))
    .map((sentence) => clipClause(sentence, EXCEPTION_CLAUSE_CHARS));
}

/**
 * Whether `restsOn` holds something the person said about `clause`: an entry
 * that occurs in `quoted` (their words as cited in `origin.ref`, compared
 * without case, punctuation or spacing) and shares at least two meaningful
 * terms with the clause. An entry the person did not say, such as a fact the
 * agent read in the code, never covers it, however many terms it shares.
 */
export function restsOnCoversException(
  clause: string,
  restsOn: readonly string[],
  quoted: string | undefined,
): boolean {
  const said = ` ${normalized(quoted ?? "")} `;
  return restsOn.some((entry) => {
    const own = normalized(entry);
    return own !== "" && said.includes(` ${own} `) && shareTerms(entry, clause);
  });
}

/** An assumption this long or shorter is shown whole. */
export const WHOLE_ASSUMPTION_CHARS = 220;
/** Assumptions a row or card shows before `+N more`. */
export const MAX_SHOWN_ASSUMPTIONS = 2;

/** The boundaries a cut may fall on: a sentence end, `,`, `;` or a dash. */
const BOUNDARY = /[.!?](?=\s)|[,;](?=\s)|\s[—–]\s|\s-{1,2}\s/g;

/**
 * `text` cut at a sentence or clause boundary to at most `limit`
 * characters, or whole when it fits. A cut that leaves a clause ends in an
 * ellipsis; one at a sentence end does not. When no boundary leaves a third
 * of the room, the cut falls on a word instead.
 */
export function clipClause(text: string, limit: number): string {
  if (text.length <= limit) return text;
  const floor = Math.min(40, Math.floor(limit / 3));
  let best: string | undefined;
  for (const match of text.slice(0, limit).matchAll(BOUNDARY)) {
    const sentenceEnd = /^[.!?]$/.test(match[0]);
    const end = match.index + (sentenceEnd ? 1 : 0);
    // A clause cut also takes an ellipsis, so it needs one character more.
    if (end + (sentenceEnd ? 0 : 1) > limit || end < floor) continue;
    best = `${text.slice(0, end).trimEnd()}${sentenceEnd ? "" : "…"}`;
  }
  if (best !== undefined) return best;
  const head = text.slice(0, Math.max(limit - 1, 1));
  const space = head.lastIndexOf(" ");
  return `${(space > limit / 2 ? head.slice(0, space) : head).trimEnd()}…`;
}

/**
 * `text` cut at the first boundary that leaves at least `min` characters and
 * at most `max`, or whole when it fits `max`; when no boundary does, the
 * best cut {@link clipClause} finds within `max`.
 */
export function clipClauseAtLeast(
  text: string,
  min: number,
  max: number,
): string {
  if (text.length <= max) return text;
  for (const match of text.slice(0, max).matchAll(BOUNDARY)) {
    const sentenceEnd = /^[.!?]$/.test(match[0]);
    const end = match.index + (sentenceEnd ? 1 : 0);
    if (end >= min && end + (sentenceEnd ? 0 : 1) <= max)
      return `${text.slice(0, end).trimEnd()}${sentenceEnd ? "" : "…"}`;
  }
  return clipClause(text, max);
}

function normalized(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

/** Cue strength of an assumption: 0 strong, 1 weak, 2 narrative. */
function cueRank(text: string): number {
  if (STRONG_STOPGAP_CUE.test(text)) return 0;
  return WEAK_STOPGAP_CUE.test(text) ? 1 : 2;
}

/** Words that make a clause carry the condition an assumption rests on. */
const CONDITION_CUE = new RegExp(
  `${CUE_ANY.source}|\\b(?:only|assum(?:e|es|ed|ing|ption)|while|unless|so far|for the moment|right now)\\b`,
  "i",
);

/** The clauses of a sentence, each with the comma, semicolon or dash that ended it. */
function clausesOf(sentence: string): string[] {
  return sentence
    .split(/(?<=[,;])\s+|\s(?=[—–]\s)/)
    .map((clause) => clause.trim())
    .filter((clause) => clause !== "");
}

/** A clause as it stands before an ellipsis: no trailing comma, semicolon or dash. */
function bare(clause: string): string {
  return clause.replace(/\s*[,;—–-]+$/, "");
}

/**
 * The clauses of `sentence` that carry a condition, joined in reading order
 * with an ellipsis where clauses between or around them were left out, when
 * that fits `limit`; otherwise the shortest single one that does; otherwise
 * the first one cut at a word. Undefined when no clause carries a cue.
 */
function conditionClauses(sentence: string, limit: number): string | undefined {
  const clauses = clausesOf(sentence);
  const cued = clauses.flatMap((clause, index) =>
    CONDITION_CUE.test(clause) ? [index] : [],
  );
  if (cued.length === 0) return undefined;
  const render = (kept: readonly number[]): string => {
    const pieces = kept.map((index, position) => {
      const clause = clauses[index] as string;
      const next = kept[position + 1];
      const gap =
        next === undefined ? index < clauses.length - 1 : next !== index + 1;
      return gap ? `${bare(clause)}…` : clause;
    });
    return `${(kept[0] as number) > 0 ? "…" : ""}${pieces.join(" ")}`;
  };
  const all = render(cued);
  if (all.length <= limit) return all;
  const single = [...cued]
    .map((index) => render([index]))
    .sort((left, right) => left.length - right.length);
  const fits = single.find((text) => text.length <= limit);
  if (fits !== undefined) return fits;
  const first = clauses[cued[0] as number] as string;
  return `${cued[0] === 0 ? "" : "…"}${clipClause(bare(first), limit - (cued[0] === 0 ? 0 : 1))}`;
}

/**
 * One assumption as shown: whole when it fits, else the sentences that carry
 * a condition (the first sentence when none does); when even those do not
 * fit, the clauses of them that carry the cue, with an ellipsis only where
 * clauses were left out, and a cut at a word only when one such clause alone
 * does not fit.
 */
function shownForm(
  text: string,
  limit: number,
): { text: string; whole: boolean } {
  if (text.length <= limit) return { text, whole: true };
  const cue = stopgapSentences(text);
  const core = cue.length > 0 ? cue.join(" ") : (sentencesOf(text)[0] ?? text);
  if (core.length <= limit || cue.length === 0)
    return { text: clipClause(core, limit), whole: core.length <= limit };
  const kept = conditionClauses(core, limit);
  return {
    text: kept ?? clipClause(core, limit),
    whole: false,
  };
}

/**
 * The room the first assumption a row would show needs to be read as its
 * condition (its quoted text and the ` (rests on: )` around it), or 0 for
 * none.
 */
export function conditionRoom(
  restsOn: readonly string[] | undefined,
  options: Pick<AssumptionOptions, "why" | "cuedOnly"> = {},
): number {
  const [first] = chooseAssumptions(restsOn, { ...options, maxItems: 1 }).items;
  return first === undefined
    ? 0
    : JSON.stringify(first).length + " (rests on: )".length;
}

export type ShownAssumptions = {
  /** The assumptions to show, in the order to show them. */
  items: string[];
  /** Recorded assumptions that are not among them. */
  more: number;
};

export type AssumptionOptions = {
  /** The requirement's reason: an assumption that only repeats it is skipped. */
  why?: string;
  /** Leave the narrative assumptions out when one carries a condition. */
  cuedOnly?: boolean;
  /** Assumptions to show, at most. */
  maxItems?: number;
  /**
   * Characters the shown items may take together, counting each as a JSON
   * string and the `; ` between them. An item that does not fit whole is not
   * shown, so a short budget shows fewer assumptions rather than cut ones;
   * the first is cut at a clause boundary only when it alone is too long.
   */
  maxChars?: number;
};

/**
 * Which assumptions to show. Those that carry a condition or stopgap cue
 * come first, the narrative ones after them, each group in stored order. An assumption that repeats
 * the requirement's reason is skipped unless that would leave none.
 */
export function chooseAssumptions(
  restsOn: readonly string[] | undefined,
  options: AssumptionOptions = {},
): ShownAssumptions {
  const all = [
    ...new Set((restsOn ?? []).map((value) => value.trim()).filter(Boolean)),
  ];
  if (all.length === 0) return { items: [], more: 0 };
  const why = options.why === undefined ? "" : normalized(options.why);
  const fresh = all.filter((value) => {
    const own = normalized(value);
    return why === "" || own.length < 20 || !why.includes(own);
  });
  const pool = fresh.length > 0 ? fresh : all;
  const ranked = pool
    .map((value, index) => ({ value, index, rank: cueRank(value) }))
    .sort((a, b) => a.rank - b.rank || a.index - b.index);
  const best = ranked[0]?.rank ?? 2;
  const candidates = ranked
    .filter((entry) => !options.cuedOnly || entry.rank < 2 || best === 2)
    .map((entry) => entry.value);
  const maxItems = options.maxItems ?? MAX_SHOWN_ASSUMPTIONS;
  const items: string[] = [];
  let used = 0;
  for (const value of candidates.slice(0, maxItems)) {
    const separator = items.length > 0 ? 2 : 0;
    const left =
      options.maxChars === undefined
        ? Number.POSITIVE_INFINITY
        : options.maxChars - used - separator - 2;
    const form = shownForm(
      value,
      Math.max(1, Math.min(WHOLE_ASSUMPTION_CHARS, left)),
    );
    // Past the first, an assumption is shown whole or not at all.
    if (items.length > 0 && !form.whole) break;
    const cost = JSON.stringify(form.text).length + separator;
    if (
      items.length > 0 &&
      used + cost > (options.maxChars ?? Number.POSITIVE_INFINITY)
    )
      break;
    items.push(form.text);
    used += cost;
  }
  return { items, more: all.length - items.length };
}

function normalizedAssumption(text: string): string {
  return text
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.;]+$/, "")
    .trim();
}

/** Whether two assumptions say the same thing, ignoring case, spacing and a closing stop. */
export function sameAssumption(left: string, right: string): boolean {
  return normalizedAssumption(left) === normalizedAssumption(right);
}

/** Whether `given` holds `item`, word for word or inside one longer entry. */
export function holdsAssumption(
  given: readonly string[],
  item: string,
): boolean {
  const wanted = normalizedAssumption(item);
  return given.some((entry) => normalizedAssumption(entry).includes(wanted));
}

/** What a closed requirement rested on that a current one no longer holds. */
export type StillRestedOn = {
  /** The closed requirement. */
  from: string;
  /** Its `rests_on` items that the current requirement's does not hold. */
  items: string[];
};

/**
 * The items each closed requirement rested on that `held` (the current
 * requirement's own `rests_on`) does not hold, one entry per closed
 * requirement that has any, in the order given.
 */
export function stillRestedOn(
  held: readonly string[] | undefined,
  closed: ReadonlyArray<{ id: string; restsOn?: readonly string[] }>,
): StillRestedOn[] {
  const rows: StillRestedOn[] = [];
  for (const old of closed) {
    const items = [
      ...new Set(
        (old.restsOn ?? []).map((item) => item.trim()).filter(Boolean),
      ),
    ].filter((item) => !holdsAssumption(held ?? [], item));
    if (items.length > 0) rows.push({ from: old.id, items });
  }
  return rows;
}

/** Closed requirements a row names at most. */
const MAX_STILL_REQUIREMENTS = 2;

/**
 * One `still rested on by REQ-old (closed): "…"; "…" +1 more` text per closed
 * requirement a current one supersedes that rested on items it does not hold.
 * Items are chosen and cut like {@link chooseAssumptions}; with `maxChars`
 * the texts together, with ` (` and `)` around each, fit it.
 */
export function stillRestedOnTexts(
  rows: readonly StillRestedOn[] | undefined,
  options: { maxChars?: number } = {},
): string[] {
  const texts: string[] = [];
  let used = 0;
  for (const row of (rows ?? []).slice(0, MAX_STILL_REQUIREMENTS)) {
    const head = `still rested on by ${row.from} (closed): `;
    const left =
      options.maxChars === undefined
        ? undefined
        : options.maxChars - used - head.length - 3;
    if (left !== undefined && left < 20) break;
    const chosen = chooseAssumptions(
      row.items,
      left === undefined ? {} : { maxChars: left },
    );
    if (chosen.items.length === 0) break;
    const shown = chosen.items.map((value) => JSON.stringify(value)).join("; ");
    const more = chosen.more > 0 ? ` +${chosen.more} more` : "";
    let text = `${head}${shown}${more}`;
    if (left !== undefined && text.length > left + head.length)
      text = `${head}${shown}`;
    texts.push(text);
    used += text.length + 3;
  }
  return texts;
}

/** {@link stillRestedOnTexts} as ` (…)` after a row, or "" for none. */
export function describeStillRestedOn(
  rows: readonly StillRestedOn[] | undefined,
  options: { maxChars?: number } = {},
): string {
  return stillRestedOnTexts(rows, options)
    .map((text) => ` (${text})`)
    .join("");
}
