import { isDeepStrictEqual } from "node:util";

import {
  differingForms,
  readCodeFile,
  readForms,
} from "../../public/operations/input-forms.js";
import type {
  FormConflict,
  InputRecovery,
  NormalizedInput,
} from "../../public/operations/input-recovery.js";

/**
 * The shapes kb_record reads as the canonical input it advertises, so a call
 * that said the right thing in another shape is recorded, not refused. Every
 * rewrite keeps what the stored requirement says: a value only the caller
 * knows (the person's words, the reason, who said it) is never made up, and
 * a field that disagrees with its canonical counterpart is refused, by the
 * schema or as a conflict that names both.
 */

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function nonEmpty(value: unknown): value is string {
  return typeof value === "string" && value.trim() !== "";
}

/** A declaration name: an identifier, or Class.method. */
const SYMBOL_NAME = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;
/** #L42, the line reference of a repository link, which is no declaration. */
const LINE_REFERENCE = /^L\d+$/;
/** A line (range) after a path: a.ts:42, a.ts:42:7, a.ts:10-20, a.ts#L42. */
const LINE_SUFFIX = /[:#]L?\d+(?:[-:]L?\d+)?$/;
/** What makes a string a path rather than a bare word. */
const LOOKS_LIKE_PATH = /[./\\]/;

type CodeEntry = Readonly<{ file: string; symbol?: string }>;

/**
 * A code entry written as one string: `file#symbol` or `file:symbol` (the
 * part after the separator is a declaration name, not a line number), or the
 * path alone, which may end in a line number that is dropped.
 */
export function codeEntryOfString(text: string): CodeEntry {
  const entry = text.trim();
  for (const separator of ["#", ":"]) {
    const at = entry.lastIndexOf(separator);
    if (at <= 0) continue;
    const file = entry.slice(0, at);
    const symbol = entry.slice(at + 1);
    if (
      LOOKS_LIKE_PATH.test(file) &&
      SYMBOL_NAME.test(symbol) &&
      !LINE_REFERENCE.test(symbol)
    )
      return { file, symbol };
  }
  return { file: entry.replace(LINE_SUFFIX, "") };
}

/** What a rewrite reports: each reading, and each field given two ways. */
type Rewrites = Readonly<{ applied: string[]; conflicts: FormConflict[] }>;

/**
 * The file of a code entry, under its own name or as sourceFile (kb_upsert's
 * name for it) or path. Copies of one path are read once; names that give
 * different values are refused.
 */
function codeEntryOfObject(
  entry: Record<string, unknown>,
  index: number,
  { applied, conflicts }: Rewrites,
): Record<string, unknown> {
  const { file, sourceFile, path, ...rest } = entry;
  const given = (
    [
      ["file", file],
      ["sourceFile", sourceFile],
      ["path", path],
    ] as const
  ).filter(([, value]) => value !== undefined);
  const [first, ...copies] = given;
  if (first === undefined) return entry;
  const [name, value] = first;
  const at = (field: string) => `code[${index}].${field}`;
  const where = (field: string) => ["code", String(index), field];
  if (copies.some(([, copy]) => !isDeepStrictEqual(copy, value)))
    conflicts.push(
      differingForms(
        where("file"),
        given.map(([field, sent]) => [where(field), sent]),
      ),
    );
  else {
    // Nothing to read, or a value the schema refuses as it was written.
    if (!nonEmpty(value)) return entry;
    if (name !== "file") applied.push(`code[${index}]: ${name} read as file`);
    for (const [copy] of copies)
      applied.push(`${at(copy)} dropped: ${at(name)} says it`);
  }
  return { file: value, ...rest };
}

function normalizeCode(code: unknown, rewrites: Rewrites): unknown {
  const { applied } = rewrites;
  const wrapped = typeof code === "string" || isRecord(code);
  if (wrapped) applied.push("code: one entry read as a list of one");
  const list = wrapped ? [code] : code;
  if (!Array.isArray(list)) return code;
  return list.map((entry, index) => {
    if (typeof entry === "string") {
      const parsed = codeEntryOfString(entry);
      applied.push(
        `code[${index}]: "${entry}" read as ${parsed.symbol === undefined ? "{file}" : "{file, symbol}"}`,
      );
      return parsed;
    }
    return isRecord(entry) ? codeEntryOfObject(entry, index, rewrites) : entry;
  });
}

/** Whether saidBy is a person (the rule is firm) or the agent (a default). */
function isHuman(saidBy: string): boolean {
  return saidBy === "user" || saidBy === "maintainer";
}

/** The input being rewritten, and what was rewritten so far. */
type Draft = {
  input: Record<string, unknown>;
  readonly applied: string[];
  readonly conflicts: FormConflict[];
  /** Values left out that no line of `applied` shows. */
  readonly discarded: Record<string, unknown>;
};

/** The draft's input without `keys`, and with `changes`. */
function revise(
  draft: Draft,
  keys: readonly string[],
  changes: Readonly<Record<string, unknown>> = {},
): void {
  draft.input = {
    ...Object.fromEntries(
      Object.entries(draft.input).filter(([key]) => !keys.includes(key)),
    ),
    ...changes,
  };
}

/**
 * origin as another way to give quote (origin.ref) and saidBy (origin.kind:
 * human is a user or maintainer, which store the same requirement; agent is
 * the agent). It is dropped only when nothing in it is left over or in
 * conflict with the canonical fields.
 */
function normalizeOrigin(draft: Draft): void {
  const { origin, saidBy, quote } = draft.input;
  if (!isRecord(origin)) return;
  const { kind, ref, ...rest } = origin;
  if (Object.keys(rest).length > 0) return;
  if (ref !== undefined && !nonEmpty(ref)) return;
  if (ref !== undefined && quote !== undefined && quote !== ref) return;
  let mapped: string | undefined;
  if (kind !== undefined) {
    if (kind !== "human" && kind !== "agent") return;
    if (saidBy === undefined) mapped = kind === "human" ? "user" : "agent";
    else if (typeof saidBy !== "string") return;
    else if (kind === "human" ? !isHuman(saidBy) : saidBy !== "agent") return;
  }
  revise(draft, ["origin"], {
    ...(mapped === undefined ? {} : { saidBy: mapped }),
    ...(ref !== undefined && quote === undefined ? { quote: ref } : {}),
  });
  if (mapped !== undefined)
    draft.applied.push(
      `origin.kind ${kind as string} read as saidBy ${mapped}${mapped === "user" ? " (a maintainer records the same requirement)" : ""}`,
    );
  else if (kind !== undefined)
    draft.applied.push("origin.kind dropped: saidBy says it");
  if (ref !== undefined)
    draft.applied.push(
      quote === undefined
        ? "origin.ref read as quote"
        : "origin.ref dropped: quote says it",
    );
}

/** firmness follows from saidBy, so it is dropped only when it agrees. */
function normalizeFirmness(draft: Draft): void {
  const { firmness, saidBy } = draft.input;
  if (typeof saidBy !== "string") return;
  if (firmness !== (isHuman(saidBy) ? "firm" : "default")) return;
  revise(draft, ["firmness"]);
  draft.discarded.firmness = firmness;
  draft.applied.push(
    `firmness ${firmness} dropped: saidBy ${saidBy} records it`,
  );
}

/** The call fields a caller may send inside `properties`, and where they belong. */
const MISPLACED_FIELDS = [
  ["why", "why"],
  ["dropsReason", "dropsReason"],
  ["drops_reason", "dropsReason"],
  ["rationale", "why"],
] as const;

/**
 * why and dropsReason are fields of the call, not of an entity: one sent
 * inside `properties` is the caller's own reason in the wrong place, so it is
 * read from the top level, where it belongs. One that disagrees with the
 * top-level field is left for the refusal that names the placement.
 */
function normalizeMisplacedReason(draft: Draft): void {
  const { properties } = draft.input;
  if (!isRecord(properties)) return;
  const remaining = { ...properties };
  const moved: Record<string, unknown> = {};
  for (const [key, field] of MISPLACED_FIELDS) {
    if (!Object.hasOwn(remaining, key)) continue;
    const sent = remaining[key];
    const placed = Object.hasOwn(moved, field)
      ? moved[field]
      : draft.input[field];
    if (placed !== undefined && placed !== sent) continue;
    if (placed === undefined) moved[field] = sent;
    delete remaining[key];
    draft.applied.push(
      placed === undefined
        ? `properties.${key} read as ${field}`
        : `properties.${key} dropped: ${field} says it`,
    );
  }
  if (
    Object.keys(moved).length === 0 &&
    Object.keys(remaining).length === Object.keys(properties).length
  )
    return;
  revise(draft, ["properties"], {
    ...(Object.keys(remaining).length > 0 ? { properties: remaining } : {}),
    ...moved,
  });
}

/** rationale is another name for why; both, differing, are the caller's to settle. */
function normalizeWhy(draft: Draft): void {
  const { rationale, why } = draft.input;
  if (nonEmpty(rationale) && why === undefined) {
    revise(draft, ["rationale"], { why: rationale });
    draft.applied.push("rationale read as why");
  } else if (rationale !== undefined && rationale === why) {
    revise(draft, ["rationale"]);
    draft.applied.push("rationale dropped: why says it");
  }
}

/** Fields Kibi derives from the statement and the quote. */
const DERIVED_FIELDS = ["title", "tags"] as const;

/**
 * The canonical kb_record input for `raw`, and one line per rewrite. Input
 * that is already canonical comes back unchanged with nothing applied.
 */
export function normalizeRecordInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const draft: Draft = {
    input: { ...raw },
    applied: [],
    conflicts: [],
    discarded: {},
  };
  const ignored: string[] = [
    ...(draft.input.type === "req" || draft.input.type === "requirement"
      ? ["type"]
      : []),
    ...DERIVED_FIELDS.filter((field) => field in draft.input),
  ];
  if (ignored.length > 0) {
    for (const field of ignored) draft.discarded[field] = draft.input[field];
    revise(draft, ignored);
    draft.applied.push(`${ignored.join(", ")} ignored: Kibi derives it`);
  }
  normalizeMisplacedReason(draft);
  normalizeWhy(draft);
  // The names the other writes give these fields.
  readForms(draft, ["statement"], [{ path: ["semantic_text"] }]);
  readForms(draft, ["dropsReason"], [{ path: ["drops_reason"] }]);
  readForms(draft, ["test"], [{ path: ["testId"] }]);
  // Given both lists, each one's files are read first, on a copy, so one
  // location compares equal.
  const { code: listed, implementedBy } = draft.input;
  if (Array.isArray(listed) && Array.isArray(implementedBy))
    for (const [key, list] of [
      ["code", structuredClone(listed)],
      ["implementedBy", structuredClone(implementedBy)],
    ] as const) {
      draft.input[key] = list;
      for (const index of list.keys())
        readCodeFile(draft, [key, String(index)], "file");
    }
  readForms(draft, ["code"], [{ path: ["implementedBy"] }]);
  if ("code" in draft.input) {
    const code = normalizeCode(draft.input.code, draft);
    revise(draft, [], { code });
  }
  // rests_on is kb_supersede's name for restsOn.
  readForms(draft, ["restsOn"], [{ path: ["rests_on"] }]);
  normalizeOrigin(draft);
  normalizeFirmness(draft);
  const { input, applied, conflicts, discarded } = draft;
  return {
    input,
    applied,
    ...(conflicts.length > 0 ? { conflicts } : {}),
    ...(Object.keys(discarded).length > 0 ? { discarded } : {}),
  };
}

/** What a refused kb_record call asks the caller for, by field. */
export const RECORD_PLACEHOLDERS = {
  statement: "the rule as one testable must sentence",
  why: "why it exists, in their words",
  saidBy:
    "user, maintainer or agent: who stated the rule; a person's rule also needs quote, their words",
  code: "the file and declaration that implement it",
  file: "the file that implements it",
  symbol: "the declaration in that file that implements it",
  quote: "the person's words",
} as const;

export const recordInputRecovery: InputRecovery = {
  normalize: normalizeRecordInput,
  placeholders: RECORD_PLACEHOLDERS,
};
