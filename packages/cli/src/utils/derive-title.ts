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
 * Titles Kibi writes from prose. A derived title is the first sentence whole:
 * it is never cut or shortened, because a part of a rule says something the
 * rule does not. A caller who wants a shorter name passes one.
 */

import { firstSentence } from "./first-sentence.js";

/** The length past which a requirement title is warned about. */
export const MAX_TITLE = 100;

/** The title of a statement: its first sentence, whole. */
export function deriveTitle(statement: string): string {
  return firstSentence(statement.replace(/\s+/g, " ")).replace(
    /[\s,;:….!?]+$/,
    "",
  );
}

/** A title that was cut: it ends in an ellipsis. */
export function isCutTitle(title: string): boolean {
  return /(?:…|\.{3})\s*$/.test(title);
}

/** `<key> <op> <value>`, as a generator wrote a fact's title. */
const KEY_VALUE = /^(.+?) (?:=|==|!=|>=|<=|>|<) (?:.+)$/;
/** A key that is one identifier: no spaces. */
const IDENTIFIER = /^[\p{L}\p{N}_./-]+$/u;
/** `<label> clause <N>`, where a generator numbered a claim. */
const CLAUSE = /^(.*?) ?\bclause \d+$/i;
/** A label of at most two words with no modal is a name, not a sentence. */
const MODAL = /\b(?:must|shall|should|may|can|never)\b/i;

/** A key as the old generators spelled it in a title: `max_age` as `Max Age`. */
function humanizedKey(key: string): string {
  return key
    .split(/[._-]/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/** What a fact's front matter says its title could have been generated from. */
export type FactTitleSource = Readonly<{
  property_key?: unknown;
  claim_text?: unknown;
}>;

/**
 * A fact title a generator wrote in place of what the fact claims: a key and
 * its value, or a numbered clause. The key is one identifier, or the fact's
 * own property key spelled as words. A title Kibi derives from the fact's
 * claim text is never one, whatever it looks like.
 */
export function isKeyShapedFactTitle(
  title: string,
  fact: FactTitleSource = {},
): boolean {
  const text = title.trim();
  if (
    typeof fact.claim_text === "string" &&
    text === deriveTitle(fact.claim_text)
  )
    return false;
  const clause = CLAUSE.exec(text);
  if (clause) {
    const label = clause[1] as string;
    return label.split(" ").length <= 2 && !MODAL.test(label);
  }
  const key = KEY_VALUE.exec(text)?.[1];
  if (key === undefined) return false;
  return (
    IDENTIFIER.test(key) ||
    (typeof fact.property_key === "string" &&
      key.toLowerCase() === humanizedKey(fact.property_key).toLowerCase())
  );
}
