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

import { requirementSemanticText } from "../../extractors/markdown.js";
import { parseAtomList, toPrologAtom } from "../../prolog/codec.js";
import { loadEntities } from "../../public/operations/discovery-entities.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import {
  MAX_TITLE,
  isCutTitle,
  isKeyShapedFactTitle,
} from "../../utils/derive-title.js";
import { countSentences } from "../../utils/first-sentence.js";

/**
 * Warnings about knowledge Kibi accepts but that reads badly later. Each
 * advises the write that caused it; none refuses a write.
 */

type Entity = Readonly<Record<string, unknown>>;
type Link = Readonly<Record<string, unknown>>;

/** Words that make a sentence a rule. */
const NORMATIVE = /\b(?:must|never|always|shall)\b/gi;
/** A requirement with this many of them may be several rules. */
const BUNDLED_NORMATIVE_WORDS = 4;
/** So may one with this many sentences. */
const BUNDLED_SENTENCES = 5;
/** A scenario or test this many current requirements share proves none well. */
const SHARED_BY_REQUIREMENTS = 4;
/** How many existing requirements a new one is set beside. */
const SIMILAR_SHOWN = 3;
/** Tags of a requirement that is meant to gather several rules. */
const GATHERING_TAGS = new Set(["umbrella", "epic"]);

/** Finds the ids of the requirements closest to a statement, best first. */
/** The ids closest to a statement, or null when the search ran out of time. */
export type SimilarSearch = (
  statement: string,
) => Promise<readonly string[] | null>;

export type QualityWarningInput = Readonly<{
  type: string;
  id: string;
  /** The entity before the write; undefined when the write created it. */
  before: Entity | undefined;
  /** The entity as written. */
  after: Entity;
  /** The body of the written document, when it has one. */
  body?: string | undefined;
  /** The relationships this write sends. */
  relationships: readonly Link[];
  prolog: Pick<PrologPort, "query">;
  /** Searches for the requirements a new one may repeat; left out, none. */
  similar?: SimilarSearch | undefined;
}>;

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** What a requirement states: its semantic_text, else its body's statement. */
function statementOf(entity: Entity, body: string | undefined): string {
  return (
    text(entity.semantic_text) || requirementSemanticText(body ?? "").trim()
  );
}

/** Whether `title` is the start of `statement` and stops inside a word. */
function cutInsideWord(title: string, statement: string): boolean {
  return (
    statement.startsWith(title) &&
    /\p{L}|\p{N}/u.test(statement.charAt(title.length)) &&
    /[\p{L}\p{N}]$/u.test(title)
  );
}

/** The warning a requirement title longer than MAX_TITLE gets, if it is. */
export function titleLongWarning(
  id: string,
  title: string,
): string | undefined {
  return title.length > MAX_TITLE
    ? `title-long: the title of ${id} is ${title.length} characters, over ${MAX_TITLE}. Pass a short title that names the rule: title in kb_record or kb_supersede, properties.title in kb_upsert.`
    : undefined;
}

function titleWarnings(
  input: QualityWarningInput,
  statement: string,
): string[] {
  const title = text(input.after.title);
  if (input.before !== undefined && text(input.before.title) === title)
    return [];
  if (isCutTitle(title) || cutInsideWord(title, statement))
    return [
      `title-cut: the title of ${input.id} is cut off ("${title}"). Give it a short title that is a whole phrase.`,
    ];
  if (input.type === "fact" && isKeyShapedFactTitle(title, input.after))
    return [
      `fact-title-key-shaped: the title of ${input.id} ("${title}") names a key or a clause number. Write the title from what the fact claims, in words.`,
    ];
  if (input.type !== "req") return [];
  const long = titleLongWarning(input.id, title);
  return long === undefined ? [] : [long];
}

function bundledWarnings(id: string, entity: Entity, statement: string) {
  const tags = Array.isArray(entity.tags) ? entity.tags : [];
  if (tags.some((tag) => GATHERING_TAGS.has(String(tag)))) return [];
  const words = statement.match(NORMATIVE)?.length ?? 0;
  const sentences = countSentences(statement);
  return words >= BUNDLED_NORMATIVE_WORDS || sentences >= BUNDLED_SENTENCES
    ? [
        `requirement-bundled: ${id} has ${words} must, never, always or shall and ${sentences} sentence(s), so it may be several rules; consider splitting it into one requirement per rule.`,
      ]
    : [];
}

/** The scenarios and tests this write links to a requirement, or writes. */
function linkedProofs(input: QualityWarningInput): string[] {
  const ids = new Set<string>(
    input.type === "scenario" || input.type === "test" ? [input.id] : [],
  );
  for (const link of input.relationships) {
    if (link.type === "specified_by" || link.type === "verified_by")
      ids.add(String(link.to));
    if (link.type === "validates") ids.add(String(link.from));
  }
  return [...ids].sort();
}

async function sharedProofWarnings(
  input: QualityWarningInput,
): Promise<string[]> {
  const warnings: string[] = [];
  for (const proof of linkedProofs(input)) {
    const atom = toPrologAtom(proof);
    const result = await input.prolog.query(
      `findall(R, ((kb_relationship(specified_by, R, ${atom}) ; kb_relationship(verified_by, R, ${atom}) ; kb_relationship(validates, ${atom}, R)), kb:current_req(R)), Rs0), sort(Rs0, Rs)`,
    );
    if (!result.success) continue;
    const ids = parseAtomList(String(result.bindings.Rs ?? "[]"));
    if (ids.length >= SHARED_BY_REQUIREMENTS)
      warnings.push(
        `linked-to-many-requirements: ${proof} is linked to ${ids.length} current requirements (${ids.join(", ")}). One passing run then stands for all of them; give each rule its own scenario and test.`,
      );
  }
  return warnings;
}

/**
 * The current requirements closest to a new one's statement, as one warning,
 * or the warning that the search was left out for time.
 */
export async function similarWarnings(
  input: Readonly<{
    id: string;
    prolog: Pick<PrologPort, "query">;
    relationships: readonly Readonly<Record<string, unknown>>[];
    similar: SimilarSearch;
  }>,
  statement: string,
): Promise<string[]> {
  const superseded = new Set(
    input.relationships
      .filter((link) => link.type === "supersedes")
      .map((link) => String(link.to)),
  );
  const ranked = await input.similar(statement);
  if (ranked === null)
    return [
      `similar-requirements: skipped for time, so ${input.id} was not compared with the requirements already recorded. Run kb_search with its statement to see them.`,
    ];
  const found = ranked.filter((id) => id !== input.id && !superseded.has(id));
  if (found.length === 0) return [];
  const current = await input.prolog.query(
    `findall(R, (member(R, [${found.map(toPrologAtom).join(",")}]), kb:current_req(R)), Rs)`,
  );
  if (!current.success) return [];
  const known = new Set(parseAtomList(String(current.bindings.Rs ?? "[]")));
  const rows: string[] = [];
  for (const id of found.filter((each) => known.has(each))) {
    if (rows.length === SIMILAR_SHOWN) break;
    const entity = (await loadEntities(input.prolog, { id, type: "req" }))[0];
    rows.push(`${id} (${text(entity?.title)})`);
  }
  return rows.length === 0
    ? []
    : [
        `similar-requirements: check that none of these already says this; if one does, supersede it or link to it instead of keeping a duplicate: ${rows.join("; ")}.`,
      ];
}

/**
 * The quality warnings of one write. A requirement is judged when the write
 * creates it or changes what it states. A failed read drops that warning: it
 * advises and never fails the write it follows.
 */
export async function qualityWarnings(
  input: QualityWarningInput,
): Promise<string[]> {
  const statement =
    input.type === "req" ? statementOf(input.after, input.body) : "";
  const restated =
    input.type === "req" &&
    statement !== "" &&
    (input.before === undefined ||
      statementOf(input.before, undefined) !== statement);
  const soft = (read: Promise<string[]>) => read.catch((): string[] => []);
  return [
    ...titleWarnings(input, statement),
    ...(restated ? bundledWarnings(input.id, input.after, statement) : []),
    ...(await soft(sharedProofWarnings(input))),
    ...(input.before === undefined && restated && input.similar
      ? await soft(
          similarWarnings({ ...input, similar: input.similar }, statement),
        )
      : []),
  ];
}
