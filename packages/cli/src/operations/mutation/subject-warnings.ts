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

import path from "node:path";
import { contradictionQuestionText } from "@getkibi/agent-core/code-contradictions";
import { describeCodeChange } from "@getkibi/agent-core/code-drift";
import {
  type EntitySummary,
  readEntitySummary,
} from "@getkibi/agent-core/knowledge-index";
import { rankSubjectCandidates } from "@getkibi/plugin-builtin";
import { contextProse } from "../../entity-body-context.js";
import { resolveKbPlPath } from "../../prolog.js";
import { toPrologAtom, useCoreModuleGoal } from "../../prolog/codec.js";
import { readAuthoredEntity } from "../../public/operations/entity-context.js";
import type { PrologPort } from "../../public/operations/runtime-types.js";
import {
  KEY_FIELDS,
  isMalformedKey,
} from "../../public/operations/secret-echo.js";
import {
  definitionQuote,
  readSubjectNeighbours,
} from "../../public/operations/subject-domain.js";
import {
  INACTIVE_FACT_STATUSES,
  MIN_DEFINITION_WORDS,
  SUBJECT_DUPLICATE_JACCARD,
  type SubjectEntry,
  activeSubjects,
  assessDefinition,
  subjectHierarchyCycles,
  subjectSimilarity,
} from "../../public/operations/subject-layer.js";
import { readKbManifest } from "../../utils/kb-manifest.js";
import { listLaneMarkdownSources } from "../migration/kb-sources.js";
import { readSubjectVocabulary } from "../modeling/vocabulary-alignment.js";

/** The schema that made subjects domain definitions (claim anchors). */
const SUBJECT_LAYER_SCHEMA_VERSION = 16;

/** Roles whose unmodeled claims must name their subjects (claim-subject-missing). */
const ANCHORED_ROLES = new Set([
  "normative",
  "condition",
  "exception",
  "definition",
]);
const UNMODELED_STATUSES = new Set(["ambiguous", "ontology_gap", "missing"]);

/** At most this many subjects a requirement write reports neighbours for. */
const MAX_SUBJECTS_REPORTED = 5;
/** At most this many neighbouring requirements one subject line names. */
const MAX_NEIGHBOURS_NAMED = 8;
/** How many existing subjects a claim without anchors is offered. */
const SUGGESTED_SUBJECTS = 3;

/** The fact kind each grounding relationship states a claim with. */
const GROUNDING_KINDS = new Map([
  ["constrains", "subject"],
  ["requires_property", "property_value"],
  ["requires_predicate", "predicate"],
  ["requires_rule", "rule"],
]);
/** The fact kinds that state a claim about their subject. */
const CLAIM_KINDS = new Set(
  [...GROUNDING_KINDS.values()].filter((kind) => kind !== "subject"),
);
/** The relationships whose facts property-key-restates-claim judges. */
const PROPERTY_GROUNDING_TYPES = new Set([
  "requires_property",
  "requires_predicate",
]);
/** A property key of this many words or more restates a claim. */
const RESTATING_PROPERTY_WORDS = 7;
/** How many claims left on a retired subject a note names. */
const MAX_FACTS_NAMED = 8;

type Entry = Readonly<Record<string, unknown>>;
/** A write's relationships, as the payload carries them. */
type LinkedRelationships = readonly Entry[];

function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/**
 * A key the notes may read and print. Stored text that is not shaped like a
 * key counts as none: it may be a secret pasted there.
 */
function keyText(value: unknown): string {
  return isMalformedKey(value) ? "" : text(value);
}

/**
 * The note on a fact whose stored key is not shaped like a key. It names the
 * field and repeats nothing of what it holds.
 */
function malformedKeyNotes(
  id: string,
  entity: Readonly<Record<string, unknown>>,
): string[] {
  const fields = KEY_FIELDS.filter((field) => isMalformedKey(entity[field]));
  return fields.length === 0
    ? []
    : [
        `fact-key-malformed: the stored ${fields.join(" and ")} of ${id} ${fields.length === 1 ? "is" : "are"} not shaped like a key, so ${fields.length === 1 ? "it is" : "they are"} not repeated here. Send ${fields.map((field) => `properties.${field}`).join(" and ")} to repair ${fields.length === 1 ? "it" : "them"}.`,
      ];
}

function strings(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is string => typeof item === "string" && item !== "",
      )
    : [];
}

function inventory(entity: Readonly<Record<string, unknown>>): Entry[] {
  const raw = entity.semantic_inventory;
  return Array.isArray(raw)
    ? raw.filter(
        (entry): entry is Entry =>
          entry !== null && typeof entry === "object" && !Array.isArray(entry),
      )
    : [];
}

/** Whether an inventory entry must name its subjects and does not. */
export function claimNeedsSubjects(entry: Entry): boolean {
  return (
    ANCHORED_ROLES.has(text(entry.role)) &&
    UNMODELED_STATUSES.has(text(entry.status)) &&
    strings(entry.subjects).length === 0
  );
}

/** The subject keys a requirement payload's inventory anchors name. */
export function anchoredSubjects(
  entity: Readonly<Record<string, unknown>>,
): string[] {
  return [
    ...new Set(inventory(entity).flatMap((entry) => strings(entry.subjects))),
  ].sort();
}

/**
 * A pair review against a requirement that is in doubt (recorded as contradicted by the code, or whose code changed
 * after the change it records): a no_conflict or interacts verdict with it says nothing about whether it still holds,
 * so the person who approves the verdict needs to see the doubt first.
 */
export function pairReviewDoubtWarnings(
  id: string,
  withIds: readonly string[],
  workspaceRoot: string,
  summarize: (entityId: string) => EntitySummary = (entityId) =>
    readEntitySummary(workspaceRoot, entityId),
): string[] {
  return withIds.flatMap((partner) => {
    const summary = summarize(partner);
    const reason =
      summary.contradicted !== undefined
        ? `the code was recorded as contradicting it (${summary.contradicted.symbol} in ${summary.contradicted.sourceFile})${summary.contradicted.madeBy ?? ""}${contradictionQuestionText(summary.contradicted)}`
        : summary.codeChanged !== undefined
          ? describeCodeChange(summary.codeChanged)
          : undefined;
    return reason === undefined
      ? []
      : [
          `pair-review-partner-in-doubt: ${id} has a pair review with ${partner}, which is in doubt: ${reason}. A verdict that the two do not conflict does not show that ${partner} still holds. Before the person approves this verdict, show them the doubt and that change and ask whether ${partner} still holds; if it does not, it is superseded, not reviewed.`,
        ];
  });
}

/** The `with` partners a requirement payload's pair_reviews name. */
export function pairReviewPartners(
  entity: Readonly<Record<string, unknown>>,
): string[] {
  const raw = entity.pair_reviews;
  if (!Array.isArray(raw)) return [];
  return [
    ...new Set(
      raw
        .map((review) =>
          review !== null && typeof review === "object"
            ? text((review as Entry).with)
            : "",
        )
        .filter((id) => id !== ""),
    ),
  ].sort();
}

/**
 * kb_upsert notes for the domain definition layer. For a requirement: each
 * unmodeled claim that names no subject, with the existing subjects its words
 * suggest; for each subject its claims name, the other current requirements
 * the check pairs with it (on that subject, a narrower or a broader one), so
 * the writer compares them first; and a pair review whose partner is not a
 * current requirement. For a subject fact: a body that does not define it,
 * another active subject fact with the same key, existing subjects it
 * reads as a duplicate of, an area it writes under a second form, and, when
 * it is retired, the claims left on its key. For any other fact, and for each
 * fact a requirement links: a subject no active subject fact defines; and for
 * a fact, a property key that restates a claim. A store below schema 16 has
 * no subject layer and gets no notes. Best effort: a store read that fails
 * leaves the notes out, never the write.
 */
export async function subjectLayerWarnings(
  input: Readonly<{
    id: string;
    type: string;
    relationships?: LinkedRelationships | undefined;
  }>,
  entity: Readonly<Record<string, unknown>>,
  body: string,
  prolog: Pick<PrologPort, "query"> | undefined,
  workspaceRoot: string,
): Promise<string[]> {
  if (prolog === undefined) return [];
  const schemaVersion = readKbManifest(workspaceRoot)?.schemaVersion ?? 0;
  if (schemaVersion < SUBJECT_LAYER_SCHEMA_VERSION) return [];
  try {
    if (input.type === "req") {
      const warnings = await requirementWarnings(
        input.id,
        entity,
        prolog,
        workspaceRoot,
      );
      return [
        ...warnings,
        ...(await linkedFactWarnings(input, entity, prolog, workspaceRoot)),
      ];
    }
    if (input.type === "fact") {
      const malformed = malformedKeyNotes(input.id, entity);
      if (malformed.length > 0) return malformed;
    }
    if (input.type === "fact" && entity.fact_kind !== "subject") {
      return await claimFactWarnings(input.id, entity, prolog, workspaceRoot);
    }
    if (input.type === "fact" && entity.fact_kind === "subject") {
      return await subjectFactWarnings(
        input.id,
        entity,
        body,
        prolog,
        workspaceRoot,
      );
    }
  } catch {
    // The notes are advice; the write stands without them.
  }
  return [];
}

/**
 * Whether a subject's title says more than its key: a placeholder such as
 * "Subject report_export.pdf" only restates the key, so a suggestion shows
 * the key alone.
 */
function informativeTitle(subjectKey: string, title: string | undefined) {
  const words = (value: string) =>
    value
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  const keyWords = new Set([...words(subjectKey), "subject"]);
  return words(title ?? "").some((word) => !keyWords.has(word));
}

/** An unmodeled claim that names no subjects, with the existing subjects its words suggest. */
export type ClaimSubjectGap = Readonly<{
  claimKey: string;
  claimText: string;
  /** Subject keys, closest first. */
  candidates: readonly string[];
  /** How each candidate reads in a note: its key, and its title when that says more. */
  labels: readonly string[];
}>;

/**
 * The claims of a requirement entity that claim-subject-missing reports,
 * each with up to three existing subjects its words suggest.
 */
export async function claimSubjectGaps(
  entity: Readonly<Record<string, unknown>>,
  prolog: Pick<PrologPort, "query">,
): Promise<ClaimSubjectGap[]> {
  const missing = inventory(entity).filter(claimNeedsSubjects);
  if (missing.length === 0) return [];
  const vocabulary = (await readSubjectVocabulary(prolog as PrologPort)).filter(
    (entry) => entry.reqDerived !== true,
  );
  return missing.map((entry) => {
    const ranked = rankSubjectCandidates(text(entry.claim_text), vocabulary, {
      limit: SUGGESTED_SUBJECTS,
    });
    return {
      claimKey: text(entry.claim_key),
      claimText: text(entry.claim_text),
      candidates: ranked.map((candidate) => candidate.subjectKey),
      labels: ranked.map(
        (candidate) =>
          `${candidate.subjectKey}${informativeTitle(candidate.subjectKey, candidate.title) ? ` ("${candidate.title}")` : ""}`,
      ),
    };
  });
}

/** How every claim-subject-missing note on `id` starts. */
export function claimSubjectMissingPrefix(id: string): string {
  return `claim-subject-missing: ${id} is recorded;`;
}

async function requirementWarnings(
  id: string,
  entity: Readonly<Record<string, unknown>>,
  prolog: Pick<PrologPort, "query">,
  workspaceRoot: string,
): Promise<string[]> {
  const warnings: string[] = [];
  for (const gap of await claimSubjectGaps(entity, prolog)) {
    warnings.push(
      `${claimSubjectMissingPrefix(id)} its inventory claim ${gap.claimKey} ("${gap.claimText}") is not modeled and names no subjects yet, which kb_check reports until it does, and Kibi cannot pair it with the other requirements on its subjects until then. Next: add subjects: [<subject_key>, ...] to that entry${gap.labels.length > 0 ? `; existing subjects its words suggest: ${gap.labels.join(", ")}` : ""}. Define a missing subject as a subject fact first.`,
    );
  }
  const subjectKeys = anchoredSubjects(entity).slice(0, MAX_SUBJECTS_REPORTED);
  const withIds = pairReviewPartners(entity);
  warnings.push(...pairReviewDoubtWarnings(id, withIds, workspaceRoot));
  if (subjectKeys.length === 0 && withIds.length === 0) return warnings;
  const neighbours = await readSubjectNeighbours(prolog, workspaceRoot, {
    requirementId: id,
    subjectKeys,
    withIds,
  });
  for (const subject of neighbours.subjects) {
    const subjectKey = subject.subjectKey;
    if (!subject.defined) {
      warnings.push(
        `claim-subject-undefined: ${id} names subject ${subjectKey}, which no active subject fact defines. Define it (fact_kind subject, a body that says what it is and is not) or name an existing subject.`,
      );
      continue;
    }
    const others = subject.requirements;
    if (others.length === 0) continue;
    const definition = definitionQuote(subject);
    const named = others
      .slice(0, MAX_NEIGHBOURS_NAMED)
      .map((req) => `${req.id} ("${req.title}")`)
      .join(", ");
    const more =
      others.length > MAX_NEIGHBOURS_NAMED
        ? ` and ${others.length - MAX_NEIGHBOURS_NAMED} more`
        : "";
    warnings.push(
      `Subject ${subjectKey}${definition === "" ? "" : ` (${definition})`} is also governed by ${named}${more} (on it, a narrower or a broader subject). Read them: if one contradicts ${id}, or restricts what ${id} describes in a way its text does not say, ask the human which rule holds before relying on either. kb_query {"factKind":"subject","subjectKey":"${subjectKey}"} shows the whole subject.`,
    );
  }
  const unpaired = await readUnpairedReviewPartners(
    prolog,
    id,
    withIds.filter((withId) => !neighbours.notCurrent.includes(withId)),
  );
  if (unpaired.length > 0) {
    warnings.push(
      `related-requirement-unmodeled: a pair review on ${id} names ${unpaired.join(", ")}, ${unpaired.length === 1 ? `which shares no subject with ${id} (on it, a narrower or a broader one) and has no relates_to edge to it, so kibi check never pairs the two and that review settles` : `which share no subject with ${id} (on it, a narrower or a broader one) and have no relates_to edge to it, so kibi check never pairs them with ${id} and those reviews settle`} nothing. Check the id in its with field; if the requirements do interact, add a relates_to link between them (a verdict counts only while one links the pair), otherwise drop the review.`,
    );
  }
  if (neighbours.notCurrent.length > 0) {
    warnings.push(
      `related-requirement-unmodeled: a pair review on ${id} names ${neighbours.notCurrent.join(", ")}, which ${neighbours.notCurrent.length === 1 ? "is not a current requirement, so that review settles" : "are not current requirements, so those reviews settle"} nothing. Check the id in its with field; a review of a superseded or removed requirement can be dropped.`,
    );
  }
  return warnings;
}

/**
 * The current requirements among withIds that kibi check never pairs with the
 * current requirement reqId: they share no subject with it (on it, a narrower
 * or a broader one) and no relates_to edge links them, so a pair review that
 * names one settles nothing. Empty when reqId is not current itself.
 */
async function readUnpairedReviewPartners(
  prolog: Pick<PrologPort, "query">,
  reqId: string,
  withIds: readonly string[],
): Promise<string[]> {
  if (withIds.length === 0) return [];
  const loadGoal = useCoreModuleGoal(
    path.join(path.dirname(resolveKbPlPath()), "domain_subjects.pl"),
  );
  const req = toPrologAtom(reqId);
  // json_write is module-qualified: SWI-Prolog 9.0 resolves it in `user` before
  // the use_module runs, and its toplevel then waits on a "correct to
  // json:json_write?" prompt instead of answering.
  return await readIdList(
    prolog,
    `(use_module(library(http/json)), ${loadGoal}, kb:current_req(${req}), findall(W, (member(W, [${withIds.map(toPrologAtom).join(",")}]), W \\== ${req}, kb:current_req(W), \\+ ( call(domain_subjects:requirement_subject_pair(${req}, W, _)) ; call(domain_subjects:requirement_subject_pair(W, ${req}, _)) ; kb:kb_relationship(relates_to, ${req}, W) ; kb:kb_relationship(relates_to, W, ${req}) )), Found), sort(Found, Unpaired), with_output_to(string(Json), json:json_write(current_output, Unpaired, [width(0)])))`,
  );
}

/** The ids a query binds as a JSON list in Json; none when it fails. */
async function readIdList(
  prolog: Pick<PrologPort, "query">,
  goal: string,
): Promise<string[]> {
  const result = await prolog.query(goal);
  if (!result.success) return [];
  let parsed: unknown = result.bindings.Json;
  // The binding is the JSON text, sometimes quoted once more.
  while (typeof parsed === "string") parsed = JSON.parse(parsed);
  return Array.isArray(parsed) ? parsed.map(String) : [];
}

async function subjectFactWarnings(
  id: string,
  entity: Readonly<Record<string, unknown>>,
  body: string,
  prolog: Pick<PrologPort, "query">,
  workspaceRoot: string,
): Promise<string[]> {
  const warnings: string[] = [];
  const subjectKey = text(entity.subject_key);
  const title = text(entity.title);
  const definition = contextProse("fact", body).trim();
  const assessment = assessDefinition({ subjectKey, title, definition });
  if (!assessment.ok) {
    warnings.push(
      `subject-definition-missing: subject ${subjectKey} (${id}) needs a definition as its body: at least ${MIN_DEFINITION_WORDS} words saying what it is in the product and what it is not. kb_check blocks a subject without one.`,
    );
  }
  const written = {
    subjectKey,
    title,
    distinctFrom: strings(entity.distinct_from),
    broader: [...strings(entity.part_of), ...strings(entity.kind_of)],
    partOf: strings(entity.part_of),
    kindOf: strings(entity.kind_of),
  };
  const vocabulary = await readSubjectVocabulary(prolog as PrologPort);
  const [sameKey] = (
    await readSubjectNeighbours(prolog, workspaceRoot, {
      requirementId: "",
      subjectKeys: [subjectKey],
      withIds: [],
    })
  ).subjects;
  const twins = (sameKey?.subjectFacts ?? []).filter((fact) => fact.id !== id);
  if (twins.length > 0) {
    warnings.push(
      `subject-duplicate: subject ${subjectKey} is already defined by ${twins.map((fact) => fact.id).join(", ")}. Two active subject facts with one key make the term mean two things: extend the existing definition instead, or retire one of them.`,
    );
  }
  // The same key is reported above from the active subject facts; the
  // vocabulary also lists retired ones. Otherwise the check's own
  // similarity decides, so upsert and kb_check agree.
  const similar = vocabulary.filter((entry) => {
    if (entry.factId === id || entry.subjectKey === subjectKey) return false;
    if (isMalformedKey(entry.subjectKey)) return false;
    const similarity = subjectSimilarity(written, {
      subjectKey: entry.subjectKey,
      title: entry.title ?? "",
      distinctFrom: [],
      broader: [],
    });
    return similarity !== null && similarity >= SUBJECT_DUPLICATE_JACCARD;
  });
  if (similar.length > 0) {
    warnings.push(
      `subject-duplicate: subject ${subjectKey} reads like existing ${similar.map((entry) => `${entry.subjectKey} (${entry.factId})`).join(", ")}. Reuse the existing subject, or name it under distinct_from (or part_of or kind_of when this subject is a part or kind of it) and say in the definition how they differ; kb_check blocks the pair otherwise.`,
    );
  }
  warnings.push(...hierarchyWarnings(id, written, workspaceRoot));
  warnings.push(
    ...(INACTIVE_FACT_STATUSES.has(text(entity.status))
      ? orphanedClaimWarnings(id, subjectKey, workspaceRoot)
      : namespaceSplitWarnings(id, subjectKey, workspaceRoot)),
  );
  return warnings;
}

type StoredFact = Readonly<{
  id: string;
  kind: string;
  subjectKey: string;
  status: string;
  title: string;
  propertyKey: string;
}>;

/** The active subjects whose key is shaped like one. */
function shapedSubjects(
  entities: Parameters<typeof activeSubjects>[0],
): SubjectEntry[] {
  const malformed = new Set(
    entities
      .filter((entity) => isMalformedKey(entity.data.subject_key))
      .map((entity) => entity.id),
  );
  return activeSubjects(entities, new Set()).filter(
    (subject) => !malformed.has(subject.id),
  );
}

/** The facts authored in the workspace and the active subjects among them. */
function storedFacts(workspaceRoot: string): {
  facts: StoredFact[];
  subjects: SubjectEntry[];
} {
  const entities = listLaneMarkdownSources(workspaceRoot, ["facts"]).flatMap(
    (file) => {
      const entity = readAuthoredEntity(file.content, file.relativePath);
      return entity === null ? [] : [entity];
    },
  );
  return {
    facts: entities.map((entity) => ({
      id: entity.id,
      kind: text(entity.data.fact_kind),
      subjectKey: keyText(entity.data.subject_key),
      status: text(entity.data.status),
      title: text(entity.data.title),
      propertyKey: keyText(entity.data.property_key),
    })),
    subjects: shapedSubjects(entities),
  };
}

/**
 * claim-subject-undefined for one fact: what its subject key is missing, and
 * the existing subjects its words suggest. Null when the key is defined.
 */
function undefinedSubjectNote(
  fact: Readonly<{ id: string; subjectKey: string; title: string }>,
  stored: ReturnType<typeof storedFacts>,
): string | null {
  if (stored.subjects.some((entry) => entry.subjectKey === fact.subjectKey))
    return null;
  const retired = stored.facts.find(
    (entry) =>
      entry.kind === "subject" &&
      entry.subjectKey === fact.subjectKey &&
      INACTIVE_FACT_STATUSES.has(entry.status),
  );
  const nearest = rankSubjectCandidates(
    `${fact.subjectKey.replaceAll(/[._]/g, " ")} ${fact.title}`,
    stored.subjects.map((entry) => ({
      factId: entry.id,
      subjectKey: entry.subjectKey,
      title: entry.title,
    })),
    { limit: SUGGESTED_SUBJECTS },
  ).map((candidate) => candidate.subjectKey);
  return `claim-subject-undefined: fact ${fact.id} is on subject ${fact.subjectKey}, which no active subject fact defines${retired === undefined ? "" : ` (subject fact ${retired.id} is ${retired.status})`}. ${retired === undefined ? "Define it (fact_kind subject, a body that says what it is and is not)" : `Reactivate ${retired.id}`} or move the fact to an existing subject${nearest.length > 0 ? `; the nearest are ${nearest.join(", ")}` : ""}. kb_check reports a current requirement grounded on it (KB schema 24).`;
}

/** Notes on a fact that states a claim about a subject. */
export async function claimFactWarnings(
  id: string,
  entity: Readonly<Record<string, unknown>>,
  prolog: Pick<PrologPort, "query">,
  workspaceRoot: string,
): Promise<string[]> {
  const subjectKey = text(entity.subject_key);
  const inactive = INACTIVE_FACT_STATUSES.has(text(entity.status));
  // An observation or meta fact states no claim, as kb_check reads it.
  const claims = CLAIM_KINDS.has(text(entity.fact_kind));
  if (subjectKey === "" || inactive || !claims) return [];
  const note = undefinedSubjectNote(
    { id, subjectKey, title: text(entity.title) },
    storedFacts(workspaceRoot),
  );
  return [
    ...(note === null ? [] : [note]),
    ...(await restatingKeyNotes(
      [{ id, subjectKey, propertyKey: text(entity.property_key) }],
      prolog,
    )),
  ];
}

/**
 * property-key-restates-claim for the facts among these that a current
 * requirement grounds on, which is what kb_check reports.
 */
async function restatingKeyNotes(
  facts: readonly Readonly<{
    id: string;
    subjectKey: string;
    propertyKey: string;
  }>[],
  prolog: Pick<PrologPort, "query">,
): Promise<string[]> {
  const long = facts.flatMap((fact) => {
    const words = fact.propertyKey.split("_").filter(Boolean).length;
    return words >= RESTATING_PROPERTY_WORDS && fact.subjectKey !== ""
      ? [{ ...fact, words }]
      : [];
  });
  if (long.length === 0) return [];
  const grounded = await readIdList(
    prolog,
    `(use_module(library(http/json)), findall(F, (member(F, [${long.map((fact) => toPrologAtom(fact.id)).join(",")}]), once((kb:current_req(R), member(T, [requires_property, requires_predicate]), kb:kb_relationship(T, R, F)))), Found), with_output_to(string(Json), json:json_write(current_output, Found, [width(0)])))`,
  );
  return long
    .filter((fact) => grounded.includes(fact.id))
    .map(
      (fact) =>
        `property-key-restates-claim: property key ${fact.propertyKey} of ${fact.id} has ${fact.words} words and restates one claim, so no other requirement can share it. Put the member of the collection in the subject_key and keep the property short (for example subject proof.gold_question, property asked_outside_built_cli_count eq 0), reusing a property_key the subject already has when one fits (kb_query {"factKind":"subject","subjectKey":"${fact.subjectKey}"}).`,
    );
}

/** The claim notes for the facts a requirement write links. */
async function linkedFactWarnings(
  input: Readonly<{
    id: string;
    relationships?: LinkedRelationships | undefined;
  }>,
  entity: Readonly<Record<string, unknown>>,
  prolog: Pick<PrologPort, "query">,
  workspaceRoot: string,
): Promise<string[]> {
  const links = (input.relationships ?? [])
    .filter((r) => r.from === input.id)
    .map((r) => ({ type: text(r.type), to: text(r.to) }))
    .filter((link) => GROUNDING_KINDS.has(link.type));
  if (links.length === 0) return [];
  // An anchored subject that is undefined already has its own note.
  const anchored = new Set(anchoredSubjects(entity));
  const stored = storedFacts(workspaceRoot);
  const linkedBy = (fact: StoredFact) =>
    links.filter((link) => link.to === fact.id).map((link) => link.type);
  const undefinedNotes = stored.facts
    .filter(
      (fact) =>
        linkedBy(fact).some(
          (type) => GROUNDING_KINDS.get(type) === fact.kind,
        ) &&
        fact.subjectKey !== "" &&
        !anchored.has(fact.subjectKey),
    )
    .flatMap((fact) => undefinedSubjectNote(fact, stored) ?? []);
  return [
    ...undefinedNotes,
    ...(await restatingKeyNotes(
      stored.facts.filter((fact) =>
        linkedBy(fact).some((type) => PROPERTY_GROUNDING_TYPES.has(type)),
      ),
      prolog,
    )),
  ];
}

/** The claims a retired subject fact leaves on an undefined key. */
function orphanedClaimWarnings(
  id: string,
  subjectKey: string,
  workspaceRoot: string,
): string[] {
  const stored = storedFacts(workspaceRoot);
  if (
    stored.subjects.some(
      (entry) => entry.id !== id && entry.subjectKey === subjectKey,
    )
  )
    return [];
  const left = stored.facts
    .filter(
      (fact) =>
        fact.id !== id &&
        CLAIM_KINDS.has(fact.kind) &&
        fact.subjectKey === subjectKey &&
        !INACTIVE_FACT_STATUSES.has(fact.status),
    )
    .map((fact) => fact.id)
    .sort();
  if (left.length === 0) return [];
  const more =
    left.length > MAX_FACTS_NAMED
      ? ` and ${left.length - MAX_FACTS_NAMED} more`
      : "";
  return [
    `claim-subject-undefined: retiring ${id} leaves ${left.slice(0, MAX_FACTS_NAMED).join(", ")}${more} on subject ${subjectKey}, which no active subject fact then defines. Move those facts to another subject, retire them with the requirements that no longer hold, or keep ${id} active.`,
  ];
}

/** The keys that start with `parent`, or are it. */
function under(keys: readonly string[], parent: string): string[] {
  return keys.filter((key) => key === parent || key.startsWith(`${parent}.`));
}

/**
 * subject-namespace-split for the subject just written, as kb_check reads it:
 * its area is used both with and without the first segment that most
 * subject keys share.
 */
export function namespaceSplitWarnings(
  id: string,
  subjectKey: string,
  workspaceRoot: string,
): string[] {
  const keys = [
    ...new Set([
      ...storedFacts(workspaceRoot)
        .subjects.filter((entry) => entry.id !== id)
        .map((entry) => entry.subjectKey),
      subjectKey,
    ]),
  ].sort();
  const segments = subjectKey.split(".");
  const first = segments[0] as string;
  const counts = new Map<string, number>();
  for (const key of keys) {
    const segment = key.split(".")[0] as string;
    counts.set(segment, (counts.get(segment) ?? 0) + 1);
  }
  const common = [...counts].find(([, count]) => count * 2 > keys.length)?.[0];
  // A first segment that is a subject of its own is a broader subject.
  if (common === undefined || keys.includes(common)) return [];
  const area = first === common ? segments[1] : first;
  if (area === undefined) return [];
  const bare = under(keys, area);
  const prefixed = under(keys, `${common}.${area}`);
  if (area === common || bare.length === 0 || prefixed.length === 0) return [];
  return [
    `subject-namespace-split: subject area ${area} is written two ways: ${bare.join(", ")} beside ${prefixed.length} subject(s) under ${common}.${area}. Most subjects here are under ${common}, so requirements on the two forms never share a subject. Keep one form: put ${area} subjects under ${common}.${area}, or move the others.`,
  ];
}

/**
 * subject-hierarchy-invalid for the subject just written: it names itself
 * under part_of, kind_of or distinct_from, or it sits in a cycle with the
 * other active subjects authored in the workspace, as kb_check reads them.
 */
function hierarchyWarnings(
  id: string,
  written: Readonly<{
    subjectKey: string;
    distinctFrom: readonly string[];
    partOf: readonly string[];
    kindOf: readonly string[];
  }>,
  workspaceRoot: string,
): string[] {
  const warnings: string[] = [];
  const self = (
    [
      ["part_of", written.partOf],
      ["kind_of", written.kindOf],
      ["distinct_from", written.distinctFrom],
    ] as const
  )
    .filter(([, keys]) => keys.includes(written.subjectKey))
    .map(([field]) => field);
  if (self.length > 0) {
    warnings.push(
      `subject-hierarchy-invalid: subject ${written.subjectKey} (${id}) names itself under ${self.join(", ")}; kb_check blocks it. part_of and kind_of name broader subjects and distinct_from other subjects, never the subject itself: remove ${written.subjectKey} from ${self.join(", ")}.`,
    );
  }
  const stored = shapedSubjects(
    listLaneMarkdownSources(workspaceRoot, ["facts"]).flatMap((file) => {
      const entity = readAuthoredEntity(file.content, file.relativePath);
      return entity === null ? [] : [entity];
    }),
  ).filter((subject) => subject.id !== id);
  const subject: SubjectEntry = {
    id,
    subjectKey: written.subjectKey,
    title: "",
    definition: "",
    distinctFrom: written.distinctFrom,
    broader: [...written.partOf, ...written.kindOf],
    partOf: written.partOf,
    kindOf: written.kindOf,
    path: "",
  };
  for (const cycle of subjectHierarchyCycles([...stored, subject])) {
    if (!cycle.includes(written.subjectKey)) continue;
    warnings.push(
      `subject-hierarchy-invalid: subjects ${cycle.join(", ")} sit under each other through part_of, kind_of or dotted keys, so none of them is broader and kb_check blocks them. Remove the link that points the wrong way: keep the one that says which subject contains or generalizes the other.`,
    );
  }
  return warnings;
}
