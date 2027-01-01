import { KbRejection } from "../../cli-errors.js";
import { MAX_TITLE, deriveTitle } from "../../utils/derive-title.js";
import { assertReasonFieldsPlaced } from "./reason-placement.js";
import type { UpsertInput } from "./types.js";

/**
 * kb_record: the first write of a rule in the agent's words, translated into
 * one kb_upsert payload. The translation is the whole of kb_record's own
 * logic; the payload is validated, written and judged by the same kb_upsert
 * and kb_check paths a hand-written payload goes through.
 */

/** Who stated the rule. */
export const SAID_BY = ["user", "maintainer", "agent"] as const;
export type SaidBy = (typeof SAID_BY)[number];

/**
 * One declaration that implements the rule. A symbol left out is refused
 * with the file's declarations listed: kb_record never picks one.
 */
export type RecordCode = Readonly<{
  file: string;
  symbol?: string;
  planned?: boolean;
}>;

/** A code entry once its symbol is known. */
export type ResolvedRecordCode = Readonly<{
  file: string;
  symbol: string;
  planned?: boolean;
}>;

export type RecordInput = Readonly<{
  statement: string;
  /** A short name of the rule; left out, derived from the statement. */
  title?: string;
  why: string;
  restsOn?: readonly string[];
  /** Requirements this one replaces; each that records a reason has it carried in why. */
  supersedes?: readonly string[];
  /** The person's words (also quote) that drop a superseded requirement's reason. */
  dropsReason?: string;
  saidBy: SaidBy;
  quote?: string;
  code: readonly RecordCode[];
  test?: string;
  dryRun?: boolean;
}>;

/** A kb_record input whose code entries all name their symbol. */
export type ResolvedRecordInput = Omit<RecordInput, "code"> &
  Readonly<{ code: readonly ResolvedRecordCode[] }>;

/** kb_record's own input fields; any other is modeling for kb_upsert. */
export const RECORD_FIELDS = [
  "statement",
  "title",
  "why",
  "restsOn",
  "supersedes",
  "dropsReason",
  "saidBy",
  "quote",
  "code",
  "test",
  "dryRun",
] as const;

const CODE_FIELDS = ["file", "symbol", "planned"] as const;

export { MAX_TITLE };

/** How many words of the statement name a recorded requirement. */
export const ID_WORDS = 6;
/** The most characters of statement words a derived id keeps. */
export const ID_CHARS = 80;

/** Words that say nothing about what the rule is about. */
const FILLER = new Set([
  "a",
  "an",
  "and",
  "are",
  "as",
  "at",
  "be",
  "by",
  "for",
  "from",
  "in",
  "is",
  "it",
  "its",
  "must",
  "of",
  "on",
  "or",
  "shall",
  "should",
  "that",
  "the",
  "this",
  "to",
  "with",
]);

function refuseFields(fields: readonly string[], where: string): never {
  throw new KbRejection(
    "VALIDATION_FAILED",
    `kb_record does not take ${fields.join(", ")}${where}: it records a rule from its statement, title, why, restsOn, supersedes, dropsReason, saidBy, quote, code and test. Facts, relationships, proof contracts and other modeling go through kb_upsert.`,
    fields.map((field) => ({ rule: "record_field_unsupported", field })),
  );
}

function foreign(
  value: Readonly<Record<string, unknown>>,
  own: readonly string[],
): string[] {
  return Object.keys(value).filter((key) => !own.includes(key));
}

/**
 * Refuses every field kb_record does not take, at the top level and in each
 * code entry, naming kb_upsert as the call that records it.
 */
export function assertRecordFields(input: Readonly<Record<string, unknown>>) {
  assertReasonFieldsPlaced(input, "kb_record");
  const top = foreign(input, RECORD_FIELDS);
  if (top.length > 0) refuseFields(top, "");
  const code = Array.isArray(input.code) ? input.code : [];
  code.forEach((entry, index) => {
    const extra = foreign(Object(entry), CODE_FIELDS);
    if (extra.length > 0) refuseFields(extra, ` in code[${index}]`);
  });
}

/**
 * A statement as two writings of the same rule compare: case, runs of
 * whitespace and closing periods do not tell them apart.
 */
export function statementKey(statement: string): string {
  return statement
    .toLowerCase()
    .replace(/\s+/g, " ")
    .replace(/[.\s]+$/, "")
    .trim();
}

/** The title a requirement gets from its statement (see deriveTitle). */
export function recordTitle(statement: string): string {
  return deriveTitle(statement).title;
}

/**
 * REQ- and the first ID_WORDS words that are not filler of the rule's name:
 * its title when one is given, else its statement.
 */
export function recordIdBase(name: string): string {
  const words = (name.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter(
    (word) => !FILLER.has(word),
  );
  // Capped so the id, with a -N suffix, stays a valid file name. Words are
  // never empty, so the cut leaves at most one dash at the end.
  const joined = words
    .slice(0, ID_WORDS)
    .join("-")
    .slice(0, ID_CHARS)
    .replace(/-$/, "");
  return `REQ-${joined || "rule"}`;
}

/**
 * The first id from the rule's name no entity has: the base, then the base
 * with -2, -3 and so on. kb_record always records a new requirement.
 */
export async function freeRecordId(
  name: string,
  exists: (id: string) => Promise<boolean>,
): Promise<string> {
  const base = recordIdBase(name);
  let id = base;
  for (let suffix = 2; await exists(id); suffix += 1) id = `${base}-${suffix}`;
  return id;
}

/**
 * The one kb_upsert payload a kb_record input stands for: a new open
 * requirement whose title is the one sent, else derived from the statement,
 * whose body is the statement and whose reason is why; firm
 * with a human origin when a user or maintainer stated it, default with an
 * agent origin when the agent chose it; what it rests on as rests_on; the
 * quote as origin.ref; the code
 * as implementedBy; a test as the verified_by link and each symbol's
 * covered_by link; and each requirement it replaces as a supersedes link.
 * It never sets origin.approved_by.
 */
export function recordUpsertPayload(
  input: ResolvedRecordInput,
  id: string,
): UpsertInput {
  const human = input.saidBy !== "agent";
  const test = input.test;
  return {
    type: "req",
    id,
    properties: {
      title: input.title?.trim() ?? recordTitle(input.statement),
      status: "open",
      firmness: human ? "firm" : "default",
      ...(input.restsOn !== undefined ? { rests_on: [...input.restsOn] } : {}),
      origin: {
        kind: human ? "human" : "agent",
        ...(input.quote !== undefined ? { ref: input.quote } : {}),
      },
    },
    document: { body: `${input.statement.trim()}\n` },
    why: input.why,
    implementedBy: input.code.map((entry) => ({
      sourceFile: entry.file,
      symbol: entry.symbol,
      ...(entry.planned === true ? { planned: true } : {}),
      ...(test !== undefined ? { coveredBy: [test] } : {}),
    })),
    ...(input.dropsReason !== undefined
      ? { dropsReason: input.dropsReason }
      : {}),
    ...(test !== undefined || (input.supersedes ?? []).length > 0
      ? {
          relationships: [
            ...(test !== undefined
              ? [{ type: "verified_by", from: id, to: test }]
              : []),
            ...(input.supersedes ?? []).map((old) => ({
              type: "supersedes",
              from: id,
              to: old,
            })),
          ],
        }
      : {}),
  };
}
