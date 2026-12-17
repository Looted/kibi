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
 * Mechanical discharges of claim exits (report-only spike). An exit is shown
 * but not flagged when one of three things holds:
 *
 *   vacuous           the predicate is emptiness of the collection the claim
 *                     quantifies over
 *   owned_elsewhere   the guard calls a symbol that implements another
 *                     requirement, which accounts for its own exits
 *   claim_condition   every read of the predicate maps to the claim's own
 *                     terms: claim text, grounding fact subject and property
 *                     keys, and the requirement entity's schema field names
 *
 * Whatever is left is unaccounted: a counter-example candidate with a
 * predicted outcome taken from the claim.
 */

import { createHash } from "node:crypto";
import * as fs from "node:fs";
import * as path from "node:path";
import {
  isStopToken,
  signalTokens,
  words,
} from "@getkibi/agent-core/retrieval-tokens";
import matter from "gray-matter";
import { readAllShards } from "../relationships/shards.js";
import type {
  ClaimExit,
  ExitCarrier,
  ExitKind,
  ExitRead,
  TieRelation,
} from "./claim-exits.js";

export type DischargeRule = "vacuous" | "owned_elsewhere" | "claim_condition";

export interface Discharge {
  readonly rule: DischargeRule;
  readonly detail: string;
}

export interface RequirementClaims {
  readonly id: string;
  readonly status: string;
  readonly statement: string;
  readonly claims: ReadonlyArray<{ key: string; text: string; role: string }>;
  readonly factIds: readonly string[];
  /** Stemmed signal tokens of every claim term. */
  readonly terms: ReadonlySet<string>;
  /** Stemmed tokens of the nouns the claims quantify over ("every X"). */
  readonly quantified: ReadonlySet<string>;
  /**
   * Stemmed tokens of the noun phrases the normative claims quantify over:
   * "every/each/all/any/no X" and "must ... X" over a plural, cut at the
   * first relative or prepositional word.
   */
  readonly domain: ReadonlySet<string>;
}

// --------------------------------------------------------------- claim terms

const QUANTIFIER = /\b(?:every|each|all|any)\b((?:\s+[A-Za-z_-]+){1,4})/gi;

/** Entity fields a requirement carries, from the shipped entity schema. */
export function requirementSchemaFields(): string[] {
  const candidates = [
    new URL("../schemas/entity.schema.json", import.meta.url),
    new URL("../../src/schemas/entity.schema.json", import.meta.url),
  ];
  for (const candidate of candidates)
    try {
      const schema = JSON.parse(fs.readFileSync(candidate, "utf8")) as {
        properties?: Record<string, unknown>;
      };
      return Object.keys(schema.properties ?? {});
    } catch {
      // try the next location
    }
  return [];
}

const PHRASE_CUT = new Set([
  "whose",
  "that",
  "which",
  "who",
  "whom",
  "with",
  "without",
  "in",
  "of",
  "on",
  "at",
  "for",
  "from",
  "to",
  "by",
  "when",
  "where",
  "while",
  "if",
  "unless",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "has",
  "have",
  "had",
  "must",
  "shall",
  "should",
  "can",
  "may",
  "might",
  "will",
  "would",
  "not",
  "and",
  "or",
  "but",
  "than",
  "as",
  "it",
  "its",
  "then",
  "so",
  "after",
  "before",
  "during",
  "until",
  "into",
  "under",
  "over",
  "per",
  "via",
]);
const PHRASE_LEAD = new Set([
  "the",
  "a",
  "an",
  "its",
  "their",
  "his",
  "her",
  "these",
  "those",
  "this",
  "that",
  "of",
  "such",
  "other",
  "own",
  "one",
]);
const MODAL_LEAD =
  /\b(?:must|shall|should)(?:\s+not)?\s+(?:also\s+)?[A-Za-z-]+\s+((?:[A-Za-z][\w-]*\s*){1,6})/gi;
const QUANTIFIED_LEAD =
  /\b(?:every|each|all|any|no)\s+((?:[A-Za-z][\w-]*\s*){1,6})/gi;

/** The words of a phrase up to the first relative or prepositional word. */
function phraseHead(raw: string): string[] {
  const out: string[] = [];
  for (const word of raw
    .toLowerCase()
    .split(/[^a-z0-9_-]+/)
    .filter(Boolean)) {
    if (out.length === 0 && PHRASE_LEAD.has(word)) continue;
    if (PHRASE_CUT.has(word)) break;
    out.push(word);
  }
  return out;
}

/** A word that reads as a plural noun ("requirements", "ids", "files"). */
function looksPlural(word: string): boolean {
  return (
    word === "ids" ||
    (word.length > 3 &&
      word.endsWith("s") &&
      !/(?:ss|us|is)$/.test(word) &&
      !PHRASE_CUT.has(word))
  );
}

/**
 * The tokens of the noun phrases a claim quantifies over. "every/each/all/
 * any/no" take the phrase that follows; "must/shall/should <verb>" take the
 * phrase that follows when it contains a plural.
 */
export function quantifiedDomain(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(QUANTIFIED_LEAD))
    out.push(...signalTokens(phraseHead(match[1] ?? "").join(" ")));
  for (const match of text.matchAll(MODAL_LEAD)) {
    const head = phraseHead(match[1] ?? "");
    if (head.some(looksPlural)) out.push(...signalTokens(head.join(" ")));
  }
  return out;
}

function quantifiedTokens(text: string): string[] {
  const out: string[] = [];
  for (const match of text.matchAll(QUANTIFIER))
    out.push(...signalTokens(match[1] ?? ""));
  return out;
}

interface FactRow {
  id: string;
  textRef?: string;
  claimKey?: string;
  keys: string;
}

function readFrontMatter(file: string): Record<string, unknown> | undefined {
  try {
    return matter(fs.readFileSync(file, "utf8")).data as Record<
      string,
      unknown
    >;
  } catch {
    return undefined;
  }
}

/** Requirements with their claims, grounding facts and term sets. */
export function loadRequirementClaims(
  workspaceRoot: string,
  only?: ReadonlySet<string>,
): Map<string, RequirementClaims> {
  const kb = path.join(workspaceRoot, ".kb");
  const fields = requirementSchemaFields();
  const schemaTokens = fields.flatMap((field) => signalTokens(field));
  const facts: FactRow[] = [];
  const factDir = path.join(kb, "facts");
  if (fs.existsSync(factDir))
    for (const name of fs.readdirSync(factDir)) {
      if (!name.endsWith(".md")) continue;
      const data = readFrontMatter(path.join(factDir, name));
      if (!data) continue;
      facts.push({
        id: String(data.id ?? name.replace(/\.md$/, "")),
        ...(typeof data.text_ref === "string"
          ? { textRef: data.text_ref }
          : {}),
        ...(typeof data.claim_key === "string"
          ? { claimKey: data.claim_key }
          : {}),
        keys: [data.subject_key, data.property_key]
          .filter((v): v is string => typeof v === "string")
          .join(" "),
      });
    }
  const linkedFacts = new Map<string, Set<string>>();
  for (const rel of readAllShards(kb))
    if (
      ["constrains", "requires_property", "requires_predicate"].includes(
        rel.type,
      )
    ) {
      const set = linkedFacts.get(rel.from) ?? new Set<string>();
      set.add(rel.to);
      linkedFacts.set(rel.from, set);
    }
  const factById = new Map(facts.map((fact) => [fact.id, fact]));
  const result = new Map<string, RequirementClaims>();
  const reqDir = path.join(kb, "requirements");
  for (const name of fs.readdirSync(reqDir)) {
    if (!name.endsWith(".md")) continue;
    const data = readFrontMatter(path.join(reqDir, name));
    if (!data) continue;
    const id = String(data.id ?? name.replace(/\.md$/, ""));
    if (only && !only.has(id)) continue;
    const inventory = Array.isArray(data.semantic_inventory)
      ? (data.semantic_inventory as Array<Record<string, unknown>>)
      : [];
    const claims = inventory
      .filter((c) => typeof c.claim_text === "string")
      .map((c) => ({
        key: String(c.claim_key ?? ""),
        text: String(c.claim_text),
        role: String(c.role ?? "normative"),
      }));
    const statement = String(data.semantic_text ?? data.title ?? "");
    const claimKeys = new Set(claims.map((c) => c.key));
    const factIds = new Set<string>(linkedFacts.get(id) ?? []);
    for (const fact of facts)
      if (
        fact.textRef === id ||
        (fact.claimKey && claimKeys.has(fact.claimKey))
      )
        factIds.add(fact.id);
    const terms = new Set<string>([
      ...signalTokens(statement),
      ...signalTokens(String(data.title ?? "")),
      ...claims.flatMap((c) => signalTokens(c.text)),
      ...[...factIds].flatMap((fid) =>
        signalTokens(factById.get(fid)?.keys ?? ""),
      ),
      ...schemaTokens,
    ]);
    const quantified = new Set<string>([
      ...quantifiedTokens(statement),
      ...claims.flatMap((c) => quantifiedTokens(c.text)),
    ]);
    const domain = new Set<string>([
      ...quantifiedDomain(statement),
      ...claims
        .filter((c) => c.role !== "exception")
        .flatMap((c) => quantifiedDomain(c.text)),
    ]);
    result.set(id, {
      id,
      status: String(data.status ?? "open"),
      statement,
      claims,
      factIds: [...factIds].sort(),
      terms,
      quantified,
      domain,
    });
  }
  return result;
}

// ------------------------------------------------------------- read mapping

const GLOBAL_VOCABULARY: ReadonlySet<string> = (() => {
  const names = new Set<string>();
  const protos: unknown[] = [
    Object,
    Object.prototype,
    Array,
    Array.prototype,
    String,
    String.prototype,
    Number,
    Number.prototype,
    Boolean.prototype,
    Set.prototype,
    Map.prototype,
    RegExp.prototype,
    Promise,
    Promise.prototype,
    JSON,
    Math,
    Date.prototype,
    Symbol,
    Error.prototype,
  ];
  for (const proto of protos)
    for (const name of Object.getOwnPropertyNames(proto)) names.add(name);
  for (const name of [
    "undefined",
    "null",
    "true",
    "false",
    "console",
    "process",
    "Error",
    "Set",
    "Map",
    "RegExp",
    "Array",
    "Object",
    "String",
    "Number",
    "Boolean",
    "JSON",
    "Math",
    "Promise",
    "Symbol",
    "args",
    "options",
    "opts",
    "item",
    "items",
    "value",
    "values",
    "key",
    "keys",
    "entry",
    "entries",
    "index",
    "result",
    "results",
    "text",
    "name",
    "path",
    "file",
    "line",
    "lines",
  ])
    names.add(name);
  return names;
})();

export type ReadStatus = "matched" | "unmatched" | "neutral";

/**
 * A read maps to the claim when one of its signal tokens is a claim term.
 * Built-in vocabulary (`length`, `has`, `filter`), numbers and one-letter
 * names carry no domain meaning and are neutral.
 */
export function classifyRead(
  read: ExitRead,
  terms: ReadonlySet<string>,
): ReadStatus {
  // `names.has` is read as `names`: a dotted callee or property is judged by
  // the segments that are not built-in vocabulary.
  const named =
    read.kind === "literal"
      ? read.text
      : read.text
          .replace(/^\./, "")
          .split(".")
          .filter((segment) => !GLOBAL_VOCABULARY.has(segment))
          .join(".");
  if (named === "") return "neutral";
  if (/^[\d.\s-]*$/.test(read.text)) return "neutral";
  const tokens = words(named).filter(
    (token) => token.length > 1 && !isStopToken(token) && !/^\d+$/.test(token),
  );
  if (tokens.length === 0) return "neutral";
  return tokens.some((token) => terms.has(token)) ? "matched" : "unmatched";
}

export interface ReadSummary {
  readonly matched: number;
  readonly unmatched: number;
  readonly neutral: number;
  readonly unmatchedReads: readonly string[];
}

export function summarizeReads(
  reads: readonly ExitRead[],
  terms: ReadonlySet<string>,
): ReadSummary {
  let matched = 0;
  let neutral = 0;
  const unmatchedReads: string[] = [];
  for (const read of reads) {
    const status = classifyRead(read, terms);
    if (status === "matched") matched++;
    else if (status === "neutral") neutral++;
    else unmatchedReads.push(read.text);
  }
  return { matched, unmatched: unmatchedReads.length, neutral, unmatchedReads };
}

// ---------------------------------------------------------------- discharge

/**
 * The mechanical discharge of one exit against one requirement, or
 * undefined when it stays unaccounted. `ownerOf` maps a symbol id to the
 * requirements it implements.
 */
export function dischargeExit(
  exit: ClaimExit,
  claims: RequirementClaims,
  ownerOf: (symbolId: string) => readonly string[],
): Discharge | undefined {
  if (exit.emptiness !== undefined) {
    const tokens = signalTokens(exit.emptiness);
    const universe =
      claims.quantified.size > 0 ? claims.quantified : claims.terms;
    if (tokens.some((token) => universe.has(token)))
      return {
        rule: "vacuous",
        detail: `empty \`${exit.emptiness}\` leaves nothing for the claim to quantify over`,
      };
  }
  for (const call of exit.guardCalls) {
    const other = call.symbolIds
      .flatMap((id) => ownerOf(id))
      .filter((req) => req !== claims.id);
    if (other.length > 0)
      return {
        rule: "owned_elsewhere",
        detail: `\`${call.name}\` implements ${[...new Set(other)].sort().join(", ")}`,
      };
  }
  const summary = summarizeReads(exit.reads, claims.terms);
  if (summary.unmatched === 0 && summary.matched > 0)
    return {
      rule: "claim_condition",
      detail: `every read maps to the claim's terms (${summary.matched} matched)`,
    };
  return undefined;
}

// ------------------------------------------------------------------ ranking

const KIND_WEIGHT: Record<ExitKind, number> = { abort: 3, miss: 2, skip: 1 };

/**
 * Generic rank of an unaccounted exit, higher first: the kind (an abort or a
 * miss ends a subject's judgement more surely than a skip), the share of
 * reads that match no claim term, and nearness to the implementing symbol.
 */
export function exitScore(exit: ClaimExit, summary: ReadSummary): number {
  const judged = summary.matched + summary.unmatched;
  const share = judged === 0 ? 0 : summary.unmatched / judged;
  return KIND_WEIGHT[exit.kind] + 2 * share - 0.5 * exit.depth;
}

// ---------------------------------------------------------------- the tie

export interface Tie {
  /** `named`: a carrier's name or element type overlaps the claim's noun
   *  phrase. `fallback`: nothing on the path does, so the collections the
   *  implementing symbol takes as parameters stand in. */
  readonly basis: "named" | "fallback";
  readonly carriers: readonly string[];
  readonly relations: readonly TieRelation[];
}

function overlaps(carrier: ExitCarrier, domain: ReadonlySet<string>): boolean {
  return carrier.tokens.some((token) => domain.has(token));
}

/** The carriers of an exit that are the claim's quantified collection. */
function liveCarriers(exit: ClaimExit): readonly ExitCarrier[] {
  // An emptiness guard on the collection leaves no member to bypass.
  return exit.carriers.filter(
    (carrier) => exit.emptiness === undefined || carrier.key !== exit.emptiness,
  );
}

/** True when some exit carries a collection named by the claim's phrase. */
export function hasNamedCarrier(
  exits: readonly ClaimExit[],
  domain: ReadonlySet<string>,
): boolean {
  return exits.some((exit) =>
    liveCarriers(exit).some((carrier) => overlaps(carrier, domain)),
  );
}

/**
 * The tie of an exit to the claim's quantified collection, or undefined when
 * the exit drops or bypasses no member of it.
 */
export function tieExit(
  exit: ClaimExit,
  domain: ReadonlySet<string>,
  fallback: boolean,
): Tie | undefined {
  if (domain.size === 0) return undefined;
  const live = liveCarriers(exit);
  const named = live.filter((carrier) => overlaps(carrier, domain));
  const chosen =
    named.length > 0
      ? named
      : fallback
        ? live.filter((carrier) => carrier.rootParam)
        : [];
  if (chosen.length === 0) return undefined;
  return {
    basis: named.length > 0 ? "named" : "fallback",
    carriers: [...new Set(chosen.map((carrier) => carrier.key))],
    relations: [...new Set(chosen.map((carrier) => carrier.relation))],
  };
}

/**
 * Round-2 rank of a tied exit, higher first, as three keys compared in order
 * (the formula was fixed before scoring): the share of the predicate's
 * judged reads that match no claim term; the kind weight; nearness to the
 * implementing symbol.
 */
export function tiedOrder(
  a: { share: number; kind: ExitKind; depth: number },
  b: { share: number; kind: ExitKind; depth: number },
): number {
  return (
    b.share - a.share ||
    KIND_WEIGHT[b.kind] - KIND_WEIGHT[a.kind] ||
    a.depth - b.depth
  );
}

/** Unmatched share of the judged reads. */
export function unmatchedShare(summary: ReadSummary): number {
  const judged = summary.matched + summary.unmatched;
  return judged === 0 ? 0 : summary.unmatched / judged;
}

/** The unmatched reads, as a test writer should read them. */
export function varyList(
  exit: ClaimExit,
  terms: ReadonlySet<string>,
): string[] {
  const out: string[] = [];
  for (const read of exit.reads) {
    if (classifyRead(read, terms) !== "unmatched") continue;
    const text =
      read.kind === "callee"
        ? `${read.text.replace(/^\./, "")}(…)`
        : read.kind === "literal"
          ? JSON.stringify(read.text)
          : read.text;
    if (!out.includes(text)) out.push(text);
    if (out.length >= 6) break;
  }
  return out;
}

// -------------------------------------------------------------- draft cases

export interface DraftCase {
  readonly caseId: string;
  readonly claimKey: string;
  readonly factId: string;
  readonly generator: "exit_pair";
  readonly constraint: string;
  readonly predicted: "rejection" | "success" | "unspecified";
  readonly coverage: "uncovered";
  readonly assumption: Record<string, unknown>;
  readonly text: string;
}

const REFUSES =
  /\b(?:fail|fails|block|blocks|refuse|refuses|reject|rejects|deny|denies|prevent|prevents)\b|\b(?:must|shall|should)\s+not\b|\bnever\b/i;

/** The claim an exit most plausibly bears on: the best token overlap. */
function bestClaim(
  exit: ClaimExit,
  claims: RequirementClaims,
): RequirementClaims["claims"][number] | undefined {
  const normative = claims.claims.filter((c) => c.role !== "exception");
  const pool = normative.length > 0 ? normative : claims.claims;
  const exitTokens = new Set(
    [exit.container, exit.predicate, ...exit.via].flatMap((t) =>
      signalTokens(t),
    ),
  );
  let best: (typeof pool)[number] | undefined;
  let bestScore = -1;
  for (const claim of pool) {
    const score = signalTokens(claim.text).filter((t) =>
      exitTokens.has(t),
    ).length;
    if (score > bestScore) {
      best = claim;
      bestScore = score;
    }
  }
  return best;
}

/**
 * The test case an unaccounted exit asks for, in the `cases.pl` case shape:
 * generator `exit_pair`, the constraint "claim condition holds and the exit
 * predicate is true", the outcome the claim predicts for it.
 */
export function draftCase(
  exit: ClaimExit,
  claims: RequirementClaims,
  symbolTitle: string,
): DraftCase {
  const claim = bestClaim(exit, claims);
  const predicted: DraftCase["predicted"] = !claim
    ? "unspecified"
    : REFUSES.test(claim.text)
      ? "rejection"
      : "success";
  const constraint = `claim condition holds and (${exit.predicate}) is true`;
  const vary = varyList(exit, claims.terms);
  const claimKey = claim?.key ?? "";
  const caseId = `CASE-${createHash("sha256")
    .update([claimKey, "exit_pair", exit.exitId].join("\u0000"))
    .digest("hex")
    .slice(0, 16)}`;
  const outcome =
    predicted === "rejection"
      ? "the claim's refusal"
      : predicted === "success"
        ? "the claim's success outcome"
        : "an outcome the claim does not state";
  return {
    caseId,
    claimKey,
    factId: claims.factIds[0] ?? "",
    generator: "exit_pair",
    constraint,
    predicted,
    coverage: "uncovered",
    assumption: {
      exit_id: exit.exitId,
      exit_kind: exit.kind,
      where: `${exit.file}:${exit.line}`,
      reads: exit.reads.slice(0, 12).map((read) => read.text),
      vary,
    },
    text: `Given a valid subject that meets the claim${claim ? ` "${claim.text}"` : ""} and for which ${exit.predicate} (${exit.file}:${exit.line}); when ${symbolTitle} runs; then ${outcome} is expected (${predicted}).${
      vary.length > 0
        ? ` Vary these, which the claim does not name: ${vary.join(", ")} (a subject for which ${vary[0]} differs from what the exit tests, so the exit is taken, and one for which it does not).`
        : ""
    }`,
  };
}
