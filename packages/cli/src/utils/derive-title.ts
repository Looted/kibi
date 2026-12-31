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

/**
 * Titles Kibi writes from prose. A derived title is a whole phrase of the
 * first sentence: the sentence itself when it fits, else its longest part
 * that ends at a clause boundary. It is never cut inside a word and never
 * carries an ellipsis.
 */

/** The longest title Kibi derives. */
export const MAX_TITLE = 100;

/** The shortest phrase a cut at a boundary is worth taking. */
const MIN_PHRASE = 30;

/** A punctuation cut this long is taken before a longer cut at a word. */
const GOOD_PHRASE = 50;

/** Abbreviations whose dot does not end a sentence. */
const ABBREVIATION = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|approx)\.$/i;

/** Words a phrase cannot end on: it would break off before its object. */
const DANGLING = new Set(
  "a an the of to in on for with by from and or but nor as at is are was were be been being that which whose who when if unless than then its their his her this these those each every any all no not must should shall may can could will would into onto per via over under between without within about against after before while where whether how what why so such only also both either neither instead rather except own same other has have had does".split(
    " ",
  ),
);

/** Words that open a new clause; a phrase may end just before one. */
const CLAUSE_WORD =
  /^(?:but|unless|because|when|while|where|if|which|that|until|whether|so|whose|instead|rather|except|even)$/i;

/** Words that open a modifying phrase; a weaker place to end. */
const PHRASE_WORD =
  /^(?:for|in|on|with|from|by|to|as|at|of|without|within|before|after|over|under|into|through|against|during|between)$/i;

/** A comma that separates the items of a list: another item follows soon. */
const LIST_COMMA = /^,\s*(?:[^\s,;]+\s+){0,1}?[^\s,;]+(?:,|\s+(?:and|or)\s)/;

/** The word that opens what a rule requires, and the two words after it. */
const PREDICATE = /\b(?:must|shall|should|never|may|can)\b(?: \S+){2}/i;

/** Whether a dot, bang or question mark at `index` closes a sentence. */
function closesSentence(value: string, index: number): boolean {
  const next = value[index + 1];
  if (next !== undefined && !/\s/.test(next)) return false;
  return !ABBREVIATION.test(value.slice(0, index + 1));
}

/**
 * Which positions of `value` lie inside brackets, backticks or quotes, where
 * no phrase may end.
 */
function nesting(value: string): boolean[] {
  const inside: boolean[] = [];
  let depth = 0;
  let backtick = false;
  let quote = false;
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index] as string;
    inside.push(depth > 0 || backtick || quote);
    if (char === "`") backtick = !backtick;
    else if (backtick) continue;
    else if (char === '"') quote = !quote;
    else if (quote) continue;
    else if (char === "(" || char === "[" || char === "{") depth += 1;
    else if (/[)\]}]/.test(char)) depth = Math.max(0, depth - 1);
  }
  return inside;
}

/** The first sentence of prose, without its closing punctuation. */
function sentenceOf(value: string): string {
  const inside = nesting(value);
  for (const match of value.matchAll(/[.!?]/g)) {
    if (!inside[match.index] && closesSentence(value, match.index))
      return value.slice(0, match.index).trimEnd();
  }
  return value.replace(/[\s,;:]+$/, "");
}

const HANGING_ONE = /(?:^| )(?:in|on|of|with|for|by|from|to|at|than)$/i;

/** `value` without trailing punctuation and words that leave it hanging. */
function tidy(value: string): string {
  let text = value;
  for (;;) {
    const trimmed = text.replace(/[\s,;:—–\-(]+$/, "");
    const space = trimmed.lastIndexOf(" ");
    const last = trimmed.slice(space + 1).toLowerCase();
    const before = trimmed.slice(0, space);
    // "one" hangs after a preposition ("in one"), not after "a new".
    const hanging =
      DANGLING.has(last) || (last === "one" && HANGING_ONE.test(before));
    text = space > 0 && hanging ? before : trimmed;
    if (text === trimmed) return text;
  }
}

/** The places a phrase of `sentence` may end, by how good an end each is. */
function cutPoints(sentence: string): [number[], number[], number[]] {
  const inside = nesting(sentence);
  const punctuation: number[] = [];
  const clause: number[] = [];
  const phrase: number[] = [];
  // Set while the commas read so far belong to one list.
  let listing = false;
  for (const match of sentence.matchAll(/[;,]|:(?=\s)| [—–-] | \(| /g)) {
    const { index } = match;
    if (inside[index]) continue;
    if (match[0] === ",") {
      const rest = sentence.slice(index);
      const item = LIST_COMMA.test(rest);
      // The comma before the last "and" still stands inside the list.
      if (!item && !(listing && /^,\s*(?:and|or)\s/.test(rest)))
        punctuation.push(index);
      listing = item;
      continue;
    }
    if (match[0] !== " ") {
      punctuation.push(index);
      continue;
    }
    const word = /^\S*/.exec(sentence.slice(index + 1))?.[0] as string;
    if (CLAUSE_WORD.test(word)) clause.push(index);
    else if (PHRASE_WORD.test(word)) phrase.push(index);
  }
  return [punctuation, clause, phrase];
}

/** The longest tidy, balanced phrase ending at one of `cuts`. */
function longest(
  sentence: string,
  cuts: readonly number[],
  minimum: number,
  keeps: (text: string) => boolean,
): string | undefined {
  const inside = nesting(sentence);
  let best: string | undefined;
  for (const cut of cuts) {
    if (cut > MAX_TITLE) break;
    const text = tidy(sentence.slice(0, cut));
    // Tidying may not step back into a bracket or a quote.
    if (text.length >= minimum && !inside[text.length] && keeps(text))
      best = text;
  }
  return best;
}

/** A derived title, and whether the first sentence had to be shortened. */
export type DerivedTitle = Readonly<{ title: string; shortened: boolean }>;

/**
 * The title of a statement: its first sentence when it fits MAX_TITLE, else
 * the longest part of it that ends at punctuation, a conjunction or a
 * preposition, else at a word. A single word longer than MAX_TITLE is kept
 * whole.
 */
export function deriveTitle(statement: string): DerivedTitle {
  const sentence = sentenceOf(statement.replace(/\s+/g, " ").trim());
  if (sentence.length <= MAX_TITLE)
    return { title: sentence, shortened: false };
  const [punctuation, clause, phrase] = cutPoints(sentence);
  const words = [...sentence.matchAll(/ /g)].map((match) => match.index);
  const choose = (keeps: (text: string) => boolean) =>
    longest(sentence, punctuation, GOOD_PHRASE, keeps) ??
    longest(sentence, clause, GOOD_PHRASE, keeps) ??
    longest(sentence, punctuation, MIN_PHRASE, keeps) ??
    longest(sentence, clause, MIN_PHRASE, keeps) ??
    longest(sentence, phrase, MIN_PHRASE, keeps);
  // A title that says what is required beats one that stops at the subject.
  const title =
    (PREDICATE.test(sentence)
      ? choose((text) => PREDICATE.test(text))
      : undefined) ??
    choose(() => true) ??
    longest(sentence, words, 1, () => true) ??
    (sentence.split(" ")[0] as string);
  return { title, shortened: true };
}

/** How many sentences prose has; a trailing part without a stop counts. */
export function countSentences(text: string): number {
  const value = text.replace(/\s+/g, " ").trim();
  const inside = nesting(value);
  let count = 0;
  let end = 0;
  for (const match of value.matchAll(/[.!?]/g))
    if (!inside[match.index] && closesSentence(value, match.index)) {
      count += 1;
      end = match.index + 1;
    }
  return value.slice(end).trim() === "" ? count : count + 1;
}

/** A title that was cut: it ends in an ellipsis. */
export function isCutTitle(title: string): boolean {
  return /(?:…|\.{3})\s*$/.test(title);
}

/**
 * A fact title that names a key and its value, or a numbered clause, in place
 * of what the fact claims.
 */
export function isKeyShapedFactTitle(title: string): boolean {
  return /\s(?:=|==|!=|>=|<=)\s|\bclause\s+\d+\s*$/i.test(title);
}
