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

import { effectiveFirmness, firmnessRef } from "./decision-firmness.js";
import { requirementSemanticText } from "./extractors/markdown.js";
import { isRetiredAuthoredStatus } from "./public/operations/entity-context.js";
import { markdownSections, requirementReason } from "./search-answer.js";
import { deriveTitle, isCutTitle } from "./utils/derive-title.js";

/** A requirement or ADR as authored: front matter and Markdown body. */
export type DecisionDocument = Readonly<{
  type: string;
  data: Readonly<Record<string, unknown>>;
  body: string;
}>;

/** The parts of a decision's claim an in-place edit may change. */
export type DecisionClaimField =
  | "title"
  | "statement"
  | "reason"
  | "source"
  | "body"
  | "status"
  | "firmness";

function normalized(value: unknown): string {
  return typeof value === "string" ? value.replace(/\s+/g, " ").trim() : "";
}

/**
 * What a requirement states: its authored `semantic_text`, else the
 * statement its body derives. Context sections are not part of it.
 */
function requirementStatement(document: DecisionDocument): string {
  const authored = normalized(document.data.semantic_text);
  return authored !== ""
    ? authored
    : normalized(requirementSemanticText(document.body));
}

/**
 * The reason readers quote for a requirement: its `rationale` field, else
 * its Why, Rationale or Context section, else its "Why this changed"
 * section, as kb_search and the hooks read it; undefined when none is recorded
 * ("Reason not stated" records none).
 */
function quotedReason(document: DecisionDocument): string | undefined {
  // rationale: with no linked ADR excerpts the reason is the record's own or
  // none; an excerpt would give both versions the same unrecorded text.
  // Stryker disable ArrayDeclaration
  const reason = requirementReason(
    { rationale: document.data.rationale },
    document.body,
    [],
  );
  // Stryker restore ArrayDeclaration
  return reason.recorded ? normalized(reason.text) : undefined;
}

/** The requirement's Source section: the person's words it was recorded from. */
function sourceSection(document: DecisionDocument): string {
  return normalized(
    (markdownSections(document.body).sections.get("source") ?? []).join(" "),
  );
}

/**
 * The claim fields that differ between two versions of one decision. A
 * requirement's claim is its title, its stated meaning, the statement its
 * body derives and its recorded reason (other context may change freely);
 * an ADR's claim is its
 * title and whole body. Lowering a firm decision's firmness changes it too,
 * and so does retiring it or bringing it back from a retired status.
 */
export function decisionClaimChanges(
  before: DecisionDocument,
  after: DecisionDocument,
): DecisionClaimField[] {
  const changed: DecisionClaimField[] = [];
  if (normalized(before.data.title) !== normalized(after.data.title))
    changed.push("title");
  if (before.type === "req") {
    if (
      requirementStatement(before) !== requirementStatement(after) ||
      normalized(requirementSemanticText(before.body)) !==
        normalized(requirementSemanticText(after.body))
    )
      changed.push("statement");
    // The reason is quoted as the person's, wherever it is kept (the field
    // or a body section), so rewriting it changes the decision too, and so
    // does giving one where none was recorded ("Reason not stated"): search
    // would credit the person with words they never said.
    if (quotedReason(before) !== quotedReason(after)) changed.push("reason");
    // The Source section quotes the person's words.
    const source = sourceSection(before);
    if (source !== "" && source !== sourceSection(after))
      changed.push("source");
  } else if (normalized(before.body) !== normalized(after.body)) {
    changed.push("body");
  }
  // Retiring a rule drops it, and reopening one brings back whatever was
  // written while it was retired.
  if (
    isRetiredAuthoredStatus(before.data.status) !==
    isRetiredAuthoredStatus(after.data.status)
  )
    changed.push("status");
  if (
    effectiveFirmness(before.type, before.data.firmness, before.data.origin) ===
      "firm" &&
    effectiveFirmness(after.type, after.data.firmness, after.data.origin) !==
      "firm"
  )
    changed.push("firmness");
  return changed;
}

/**
 * Whether `after` cites human words `before` did not: the reference a person
 * gave for this change. Kibi checks that a new reference is present, not that
 * it is genuine.
 */
export function citesNewHumanWords(
  before: DecisionDocument,
  after: DecisionDocument,
): boolean {
  // origin.ref and a requirement's approval_ref are each a place for the
  // person's words; a new one in either releases the edit.
  const refs = (document: DecisionDocument) => [
    firmnessRef({ type: document.type, origin: document.data.origin }),
    firmnessRef({
      type: document.type,
      approval_ref: document.data.approval_ref,
    }),
  ];
  const old = refs(before);
  return refs(after).some(
    (ref, index) => ref !== undefined && ref !== old[index],
  );
}

/**
 * The claim fields an edit changes on a firm decision without citing new
 * human words; empty when the edit is allowed. Only a decision that is firm
 * before the edit is guarded.
 */
export function unapprovedFirmEdit(
  before: DecisionDocument,
  after: DecisionDocument,
): DecisionClaimField[] {
  if (
    effectiveFirmness(before.type, before.data.firmness, before.data.origin) !==
    "firm"
  )
    return [];
  const changed = decisionClaimChanges(before, after);
  return citesNewHumanWords(before, after) ? [] : changed;
}

/**
 * Whether `after` is Kibi's own retitle of a requirement: only its title
 * changed, from one cut with an ellipsis to the one Kibi derives from the
 * unchanged statement. It says nothing new, so it needs no approval.
 */
export function isKibiRetitle(
  before: DecisionDocument,
  after: DecisionDocument,
): boolean {
  if (before.type !== "req" || !isCutTitle(normalized(before.data.title)))
    return false;
  const changed = decisionClaimChanges(before, after);
  return (
    changed.join() === "title" &&
    after.data.title === deriveTitle(requirementStatement(after)).title
  );
}

/** What to do instead of editing a firm decision in place. */
export function firmEditGuidance(type: string): string {
  const refFields =
    type === "req" ? "origin.ref or approval_ref" : "origin.ref";
  const withWords = `With the words of the person who stated it, either write the change with ${refFields} pointing at them, or supersede it with a new firmness: firm decision that cites them. That ${refFields} must quote the person's new words agreeing to this change, not the words already recorded`;
  return type === "req"
    ? `${withWords}. Without their words, do not stop to wait: leave it as it is and, if you recommend a change, record the statement you would put there with kibi signoff --assume - (kind "supersede"), so the person settles it before the pull request`
    : `${withWords}. Without their words, leave it and propose the change at the end of your work`;
}
