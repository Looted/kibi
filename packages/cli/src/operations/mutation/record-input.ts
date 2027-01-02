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

/** Whether origin.kind says who `saidBy` does: human is either person. */
function sameSpeaker(kind: unknown, saidBy: string): boolean {
  return kind === "human" ? isHuman(saidBy) : saidBy === "agent";
}

/**
 * origin as another way to give quote (origin.ref) and saidBy (origin.kind:
 * human is a user or maintainer, which store the same requirement; agent is
 * the agent). One that disagrees with its canonical field is a conflict; what
 * is left of origin is dropped only when nothing in it is.
 */
function normalizeOrigin(draft: Draft): void {
  const sent = draft.input.origin;
  if (!isRecord(sent)) return;
  const { quote, saidBy } = draft.input;
  if (quote !== undefined && nonEmpty(sent.ref) && sent.ref !== quote)
    readForms(draft, ["quote"], [{ path: ["origin", "ref"] }]);
  if (
    typeof saidBy === "string" &&
    (sent.kind === "human" || sent.kind === "agent") &&
    !sameSpeaker(sent.kind, saidBy)
  )
    readForms(
      draft,
      ["saidBy"],
      [
        {
          path: ["origin", "kind"],
          as: (kind) => (kind === "agent" ? "agent" : "user"),
        },
      ],
    );
  const { kind, ref, ...rest } = draft.input.origin as Record<string, unknown>;
  if (Object.keys(rest).length > 0) return;
  if (ref !== undefined && !nonEmpty(ref)) return;
  if (kind !== undefined && kind !== "human" && kind !== "agent") return;
  if (kind !== undefined && saidBy !== undefined && typeof saidBy !== "string")
    return;
  const mapped =
    kind === undefined || saidBy !== undefined
      ? undefined
      : kind === "human"
        ? "user"
        : "agent";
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

/**
 * why and dropsReason are fields of the call, not of an entity: one sent
 * inside `properties` is the caller's own reason in the wrong place. rationale
 * is another name for why.
 */
function readReasons(draft: Draft): void {
  const { properties } = draft.input;
  const held = isRecord(properties) && Object.keys(properties).length > 0;
  readForms(
    draft,
    ["why"],
    [["rationale"], ["properties", "why"], ["properties", "rationale"]].map(
      (path) => ({ path }),
    ),
  );
  readForms(
    draft,
    ["dropsReason"],
    [
      ["drops_reason"],
      ["properties", "dropsReason"],
      ["properties", "drops_reason"],
    ].map((path) => ({ path })),
  );
  // Nothing but reasons was in it.
  if (held && Object.keys(draft.input.properties as object).length === 0)
    revise(draft, ["properties"]);
}

/** Fields Kibi derives from the statement and the quote. */
const DERIVED_FIELDS = ["tags"] as const;

/**
 * The canonical kb_record input for `raw`, and one line per rewrite. Input
 * that is already canonical comes back unchanged with nothing applied.
 */
export function normalizeRecordInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const draft: Draft = {
    input: structuredClone(raw) as Record<string, unknown>,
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
  // A blank title names nothing, so the title is derived.
  const { title } = draft.input;
  if (typeof title === "string" && title.trim() === "") {
    revise(draft, ["title"]);
    draft.applied.push("title ignored: it is blank");
  }
  readReasons(draft);
  // The names the other writes give these fields.
  readForms(draft, ["statement"], [{ path: ["semantic_text"] }]);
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
