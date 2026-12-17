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

/**
 * A requirement's statement is the agent's wording of what the person said.
 * "X is fine to send" becomes "only X may be sent" when the agent closes a
 * list the person left open, and a later change their reason allows then
 * reads as an exception to a rule they never made. So a write that records a
 * person's words as origin.ref and whose statement has a closing word those
 * words lack gets a note. It is advice: the write still succeeds.
 */

type Entity = Readonly<Record<string, unknown>>;

const CLOSING_WORDS = [
  "only",
  "solely",
  "exclusively",
  "nothing but",
  "nothing else",
  "no other",
] as const;

const QUOTE_CHARS = 160;

function closingWordRegex(word: string): RegExp {
  return new RegExp(`\\b${word.replace(" ", "\\s+")}\\b`, "i");
}

const CLOSING_PATTERNS = CLOSING_WORDS.map(
  (word) => [word, closingWordRegex(word)] as const,
);

function text(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function statementOf(entity: Entity): string {
  return text(entity.semantic_text) || text(entity.title);
}

/** The first closing word in a text, in the order of CLOSING_WORDS. */
function closingWordIn(value: string): string | undefined {
  return CLOSING_PATTERNS.find(([, pattern]) => pattern.test(value))?.[0];
}

/** The person's words the write cites, when a person is the origin. */
function personsWords(entity: Entity): string | undefined {
  const origin = entity.origin;
  if (typeof origin !== "object" || origin === null) return undefined;
  const { kind, ref } = origin as Record<string, unknown>;
  if (kind !== "human" || typeof ref !== "string") return undefined;
  return ref.trim() === "" ? undefined : ref.trim();
}

/**
 * A note when a requirement's statement says "only" (or another closing
 * word) and the person's words it cites say none. Nothing for an update that
 * leaves the statement as it was, for an origin that is not a person, or for
 * words that close the list themselves.
 */
export function closingWordNote(
  id: string,
  before: Entity | undefined,
  after: Entity,
): string | undefined {
  const statement = statementOf(after);
  if (before !== undefined && statementOf(before) === statement)
    return undefined;
  const quote = personsWords(after);
  if (quote === undefined || closingWordIn(quote) !== undefined)
    return undefined;
  const word = closingWordIn(statement);
  if (word === undefined) return undefined;
  return `${id}'s statement says "${word}", and the person's words do not: "${quote.slice(0, QUOTE_CHARS)}". Unless they closed the list, write the statement in their scope (what they allowed is allowed; it does not exclude the rest), so a later change their reason allows is not read as an exception.`;
}
