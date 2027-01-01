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
 * Titles Kibi writes from prose. A derived title is the first sentence whole.
 * A long one is shortened only where what stands before the break is already a
 * whole rule; where there is no such place it is kept whole, because a title
 * cut anywhere else says something the statement does not.
 */

/** The length past which a title is shortened, where that can be done. */
export const MAX_TITLE = 100;

/** The shortest phrase worth taking. */
const MIN_PHRASE = 30;

/** Abbreviations whose dot does not end a sentence. */
const ABBREVIATION = /(?:^|[\s(])(?:e\.g|i\.e|etc|vs|cf|approx)\.$/i;

/**
 * Where a sentence may be shortened: before a semicolon or a dash, and before
 * a comma that opens an explanation.
 */
const BREAK = /;| [—–] |, (?:which|so|because)\b/g;

/** What follows a break and narrows the rule, so it may not be left off. */
const NARROWS =
  /^(?:;| [—–] )\s*(?:and |or |but )?(?:only|not|except|unless|if|when|while|until|where|provided|excluding|other than)\b/i;

/** What a rule requires: its modal and the word after it. */
const PREDICATE = /\b(?:must|shall|should|never|may|can)\b \S+/i;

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
      return value.slice(0, match.index).replace(/[\s…]+$/, "");
  }
  return value.replace(/[\s,;:…]+$/, "");
}

/** The longest part of `sentence` that is a whole rule and fits MAX_TITLE. */
function wholeRuleWithin(sentence: string): string | undefined {
  const inside = nesting(sentence);
  let best: string | undefined;
  for (const match of sentence.matchAll(BREAK)) {
    if (inside[match.index]) continue;
    if (NARROWS.test(sentence.slice(match.index))) continue;
    const text = sentence.slice(0, match.index).trimEnd();
    if (text.length > MAX_TITLE) break;
    if (text.length >= MIN_PHRASE && PREDICATE.test(text)) best = text;
  }
  return best;
}

/** A derived title, and whether the first sentence had to be shortened. */
export type DerivedTitle = Readonly<{ title: string; shortened: boolean }>;

/**
 * The title of a statement: its first sentence, shortened to a whole rule
 * when it is longer than MAX_TITLE and holds one.
 */
export function deriveTitle(statement: string): DerivedTitle {
  const sentence = sentenceOf(statement.replace(/\s+/g, " ").trim());
  const part =
    sentence.length > MAX_TITLE ? wholeRuleWithin(sentence) : undefined;
  return part === undefined
    ? { title: sentence, shortened: false }
    : { title: part, shortened: true };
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
