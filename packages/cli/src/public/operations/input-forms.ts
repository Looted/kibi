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
 * A value given under another of Kibi's own names for its field, or beside
 * the object it belongs in, is read as the canonical field. A field given in
 * more than one form with one value is read once, the other copies listed as
 * dropped. Forms that differ are never merged or picked from: they are a
 * conflict the caller settles.
 */

import { isDeepStrictEqual } from "node:util";

import { InputError } from "../../cli-errors.js";
import { holdsCredentialValue } from "../../credential-values.js";
import type {
  FormConflict,
  NormalizedInput,
  RetryAction,
} from "./input-recovery.js";
import {
  LOSSY_RETRY_REASON,
  RETRY_MAX_CHARS,
  RETRY_REASON,
  placeholder,
} from "./input-recovery.js";
import { RESULT_BUDGET_CHARS } from "./result-budget.js";
import type { OperationResult } from "./types.js";

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** One place a value can be given. */
export type Form = Readonly<{
  path: readonly string[];
  /** The value as the canonical field takes it. */
  as?: (value: unknown) => unknown;
}>;

/** The input being rewritten and what was rewritten so far. */
export type Reading = {
  readonly input: Record<string, unknown>;
  readonly applied: string[];
  readonly conflicts: FormConflict[];
};

/** A rewrite of a copy of `raw`, which is never changed. */
export function readingOf(raw: Readonly<Record<string, unknown>>): Reading {
  return { input: structuredClone(raw), applied: [], conflicts: [] };
}

export function normalizedOf(reading: Reading): NormalizedInput {
  return {
    input: reading.input,
    applied: reading.applied,
    ...(reading.conflicts.length > 0 ? { conflicts: reading.conflicts } : {}),
  };
}

/** What Kibi records on a relationship row and returns with it. */
const DERIVED_ROW_FIELDS = ["created_at", "created_by", "source", "id"];

/**
 * Leave out of each row of the list at `at` that names both ends what Kibi
 * records itself and returns with the row, sent back. In a row that does not,
 * `source` may be meant as one of them. With `returnedOnly`, for a write that
 * records a sent `created_at`, `created_by` or `source`, only a row carrying
 * the `id` Kibi returned it with is read so.
 */
export function leaveOutDerivedRowFields(
  reading: Reading,
  at: readonly string[],
  returnedOnly = false,
): void {
  const rows = heldAt(reading.input, at);
  if (!Array.isArray(rows)) return;
  for (const [index, row] of rows.entries()) {
    if (typeof row?.from !== "string" || typeof row.to !== "string") continue;
    if (returnedOnly && row.id === undefined) continue;
    for (const field of DERIVED_ROW_FIELDS) {
      if (!Object.hasOwn(row, field)) continue;
      delete row[field];
      const name = pathName([...at, String(index), field]);
      reading.applied.push(`${name} ignored: Kibi derives it`);
    }
  }
}

/** The names a code location's file goes by: kb_record's, kb_upsert's, path. */
const CODE_FILE_NAMES = ["file", "sourceFile", "path"] as const;

/** Read the file of the code location at `at` from any of its names. */
export function readCodeFile(
  reading: Reading,
  at: readonly string[],
  canonical: (typeof CODE_FILE_NAMES)[number],
): void {
  readForms(
    reading,
    [...at, canonical],
    CODE_FILE_NAMES.filter((name) => name !== canonical).map((name) => ({
      path: [...at, name],
    })),
  );
}

/**
 * What a retry holds where `value` was given in forms that differ: its shape,
 * with a placeholder for each value only the caller can choose.
 */
function placeholderLike(value: unknown, name: string): unknown {
  if (Array.isArray(value))
    return value
      .slice(0, 1)
      .map((entry) => placeholderLike(entry, `${name}[0]`));
  if (isRecord(value))
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [
        key,
        placeholderLike(entry, `${name}.${key}`),
      ]),
    );
  return placeholder(`the one ${name} you mean`);
}

/**
 * Leave each field given twice for the caller to settle, in `retry`. Inner
 * fields first, so a placeholder for a whole list or object covers them. A
 * placeholder is only put where the retry still holds the field: one the
 * schema does not take stays out.
 */
export function setConflictPlaceholders(
  retry: Record<string, unknown>,
  conflicts: readonly FormConflict[],
): void {
  for (const { path, keep, shape } of [...conflicts].sort(
    (one, other) => other.path.length - one.path.length,
  ))
    if (keep !== true && has(retry, path))
      setAt(
        retry,
        path,
        placeholderLike(shape ?? heldAt(retry, path), pathName(path)),
      );
}

/** A path as a caller writes it: properties.pair_reviews[0].with. */
export function pathName(path: readonly string[]): string {
  return path.reduce(
    (name, segment) =>
      /^\d+$/.test(segment)
        ? `${name}[${segment}]`
        : name === ""
          ? segment
          : `${name}.${segment}`,
    "",
  );
}

function containerAt(
  root: Record<string, unknown>,
  path: readonly string[],
): Record<string, unknown> | undefined {
  let node: unknown = root;
  for (const segment of path.slice(0, -1))
    node = (node as Record<string, unknown> | undefined)?.[segment];
  return isRecord(node) || Array.isArray(node)
    ? (node as Record<string, unknown>)
    : undefined;
}

function has(root: Record<string, unknown>, path: readonly string[]): boolean {
  const container = containerAt(root, path);
  return (
    container !== undefined && Object.hasOwn(container, path.at(-1) as string)
  );
}

function valueAt(
  root: Record<string, unknown>,
  path: readonly string[],
): unknown {
  return containerAt(root, path)?.[path.at(-1) as string];
}

/** Put `value` at `path`, creating the objects on the way. */
function setAt(
  root: Record<string, unknown>,
  path: readonly string[],
  value: unknown,
): void {
  let node = root;
  for (const segment of path.slice(0, -1)) {
    if (node[segment] === undefined) node[segment] = {};
    node = node[segment] as Record<string, unknown>;
  }
  node[path.at(-1) as string] = value;
}

function removeAt(
  root: Record<string, unknown>,
  path: readonly string[],
): void {
  delete containerAt(root, path)?.[path.at(-1) as string];
}

/**
 * Whether `path`'s containers can hold a value: each one present is an object,
 * or a list where the path names an entry. A named key set on a list is lost
 * when the input is sent as JSON.
 */
function writable(
  root: Record<string, unknown>,
  path: readonly string[],
): boolean {
  let node: unknown = root;
  for (const [index, segment] of path.slice(0, -1).entries()) {
    node = (node as Record<string, unknown>)[segment];
    if (node === undefined) return true;
    const entry = /^\d+$/.test(path[index + 1] as string);
    if (!isRecord(node) && !(entry && Array.isArray(node))) return false;
  }
  return true;
}

/** A value's JSON past this is named by its start and its length. */
const SHOWN_CHARS = 300;
const SHOWN_START = 200;
const JUDGED_CHARS = 16_000;

/**
 * A value's JSON as a message names it, however long it is. A secret value is
 * never repeated: the field's name says which one is meant. It is judged with
 * the names on `path`, where it sits, since some values are secret only by
 * the name they are given. Only the start of a long value is printed, and
 * reading a whole one for secrets takes seconds, so its head is read: enough
 * that a secret the printed part cuts through is read whole.
 */
export function shownValue(json: string, path: readonly string[] = []): string {
  const head = json.slice(0, JUDGED_CHARS);
  if (
    holdsCredentialValue(head) ||
    path.some((name) => holdsCredentialValue(`${name}=${head}`))
  )
    return "<redacted>";
  return json.length <= SHOWN_CHARS
    ? json
    : `${json.slice(0, SHOWN_START)}... (${json.length} characters of JSON)`;
}

/** Numbers as runs: 0-2, 5. */
function runs(numbers: readonly number[]): string {
  const spans: [number, number][] = [];
  for (const number of numbers) {
    const last = spans.at(-1);
    if (last !== undefined && number === last[1] + 1) last[1] = number;
    else spans.push([number, number]);
  }
  return spans
    .map(([from, to]) => (from === to ? `${from}` : `${from}-${to}`))
    .join(", ");
}

const ROW = /\[(\d+)\]/;

/**
 * `lines` that differ only in their first list index said once each, with
 * every index, so a list as long as the input stays small and names them all.
 */
function byRow(
  lines: readonly string[],
  said: (kind: string, count: number, rows: string) => string,
): string[] {
  const kinds = new Map<string, number[]>();
  const whole: string[] = [];
  for (const line of lines) {
    const row = ROW.exec(line)?.[1];
    if (row === undefined) {
      whole.push(line);
      continue;
    }
    const kind = line.replace(ROW, "[*]");
    const rows = kinds.get(kind) ?? [];
    rows.push(Number(row));
    kinds.set(kind, rows);
  }
  return [
    ...whole,
    ...[...kinds].map(([kind, rows]) => said(kind, rows.length, runs(rows))),
  ];
}

/**
 * The refusal of one field given as `forms` with values that differ, at
 * `canonical`, naming each form and its value.
 */
export function differingForms(
  canonical: readonly string[],
  forms: readonly (readonly [readonly string[], unknown])[],
): FormConflict {
  return {
    path: canonical,
    given: forms,
    message: `${forms.map(([path]) => pathName(path)).join(" and ")} name the same field with different values: send ${pathName(canonical)} once. Given: ${forms.map(([path, value]) => `${pathName(path)} = ${shownValue(JSON.stringify(value), path)}`).join("; ")}.`,
  };
}

/**
 * The conflicts found under `roots` before their values were read into
 * `canonical`: each moves there with its value, or, where the forms differ
 * there too, is covered by that conflict's placeholder.
 */
function follow(
  conflicts: FormConflict[],
  roots: readonly (readonly string[])[],
  canonical: readonly string[],
  differs: boolean,
): void {
  for (const [index, conflict] of conflicts.entries()) {
    const root = roots.find((path) =>
      path.every((segment, at) => conflict.path[at] === segment),
    );
    if (root === undefined) continue;
    const path = [...canonical, ...conflict.path.slice(root.length)];
    conflicts[index] = {
      ...conflict,
      ...(conflict.given === undefined
        ? {}
        : differingForms(path, conflict.given)),
      path,
      ...(differs ? { keep: true } : {}),
    };
  }
}

/**
 * The shape that holds every part either value holds, so a retry asks for a
 * part only one form gave.
 */
function shapeOfBoth(first: unknown, other: unknown): unknown {
  if (Array.isArray(first) && Array.isArray(other)) {
    const entries = [...first, ...other];
    return entries.length === 0 ? [] : [entries.reduce(shapeOfBoth)];
  }
  if (!isRecord(first) || !isRecord(other)) return first;
  const shape: Record<string, unknown> = { ...first };
  for (const [key, value] of Object.entries(other))
    shape[key] = Object.hasOwn(shape, key)
      ? shapeOfBoth(shape[key], value)
      : value;
  return shape;
}

/**
 * Read the field at `canonical`, given there or in one of `others`. Forms
 * that all give one value, as the canonical field takes it and whatever the
 * order of its keys, are read once: the canonical field, or else the first of
 * `others`, says it and each further copy is listed as dropped. Forms that
 * differ are a conflict: the canonical field then holds the first of them
 * only so the rest of the input can still be checked, and the refusal names
 * each.
 */
export function readForms(
  reading: Reading,
  canonical: readonly string[],
  others: readonly Form[],
): void {
  const { input } = reading;
  // A key holding undefined is not sent.
  const sent = (path: readonly string[]) => valueAt(input, path) !== undefined;
  const given = others.filter((form) => sent(form.path));
  if (given.length === 0 || !writable(input, canonical)) return;
  const held = sent(canonical);
  const forms: Form[] = [...(held ? [{ path: canonical }] : []), ...given];
  const values = forms.map((form) => {
    const raw = valueAt(input, form.path);
    return form.as === undefined ? raw : form.as(raw);
  });
  const [value] = values;
  const names = forms.map((form) => pathName(form.path));
  const differs = values.some((other) => !isDeepStrictEqual(other, value));
  follow(
    reading.conflicts,
    forms.map((form) => form.path),
    canonical,
    differs,
  );
  if (differs) {
    reading.conflicts.push({
      ...differingForms(
        canonical,
        forms.map((form) => [form.path, valueAt(input, form.path)]),
      ),
      shape: values.reduce(shapeOfBoth),
    });
  } else {
    const [kept, ...copies] = names as [string, ...string[]];
    if (!held) reading.applied.push(`${kept} read as ${pathName(canonical)}`);
    for (const copy of copies)
      reading.applied.push(`${copy} dropped: ${kept} says it`);
  }
  for (const form of given) removeAt(input, form.path);
  setAt(input, canonical, value);
}

/**
 * The canonical input of `normalized`, for an operation that runs it. A field
 * given in more than one form is refused here too, so a caller that skips
 * the input validation never has one of them picked.
 */
export function settledInput<T>(normalized: NormalizedInput): T {
  if (normalized.conflicts !== undefined)
    throw new InputError(
      "VALIDATION_FAILED",
      normalized.conflicts.map((conflict) => conflict.message).join("; "),
    );
  return normalized.input as T;
}

/**
 * The readings `data` lists: each one, unless that takes the data past the
 * result budget. Then the readings of rows are listed once per kind, with
 * the rows, a {type, target} value written as its field names alone.
 */
function listedReadings(
  data: Readonly<Record<string, unknown>>,
  applied: readonly string[],
): readonly string[] {
  if (
    JSON.stringify({ ...data, aliasesApplied: applied }).length <=
    RESULT_BUDGET_CHARS
  )
    return applied;
  return byRow(
    applied.map((line) =>
      line
        .replace(/".*"/s, (quoted) => shownValue(quoted))
        .replace(/\{[^}]*\}/g, (value) => value.replace(/: [^,}]*/g, "")),
    ),
    (kind, count, rows) =>
      `${kind} (${count} ${count === 1 ? "row" : "rows"}: ${rows})`,
  );
}

/**
 * The line for a dropsReason the write made no use of: nothing the result's
 * `data` reports says those words, so it dropped no earlier reason with them.
 */
function unusedDropsReason(
  input: object,
  data: Readonly<Record<string, unknown>>,
): string[] {
  const { dropsReason: words, dryRun } = input as {
    dropsReason?: unknown;
    dryRun?: boolean;
  };
  // A dry run records nothing, and does not report what a write would note.
  if (typeof words !== "string" || dryRun === true) return [];
  // Only the note for a dropped reason uses it (see droppedReasonNote); the
  // input a result echoes back does not.
  return textsOf(data).includes(`words it cites: "${words.trim()}"`)
    ? []
    : ["dropsReason ignored: the write drops no earlier reason"];
}

/** The properties no authored file of an entity type keeps. */
function unauthoredNames(type: unknown): string[] {
  // A symbol's manifest entry keeps its links.
  return type === "symbol"
    ? ["source", "updated_at"]
    : ["source", "links", "updated_at"];
}

/**
 * One line for each property of an entity payload that its write accepts and
 * the authored file does not keep. A source naming a file the write wrote is
 * what the record says anyway.
 */
function unauthoredLines(
  payload: unknown,
  written: readonly string[] | undefined,
  prefix = "",
): string[] {
  if (!isRecord(payload) || !isRecord(payload.properties)) return [];
  const { properties } = payload;
  return unauthoredNames(payload.type)
    .filter((name) => {
      const value = properties[name];
      return Array.isArray(value)
        ? value.length > 0
        : value !== undefined && !written?.includes(value as string);
    })
    .map(
      (name) =>
        `${prefix}properties.${name} ignored: the authored file does not keep it`,
    );
}

/**
 * The lines for the properties sent to an entity write that no authored file
 * keeps: the entity's own, and a replacement plan's planned facts once it is
 * applied.
 */
function unkeptProperties(
  sent: object,
  data: Readonly<Record<string, unknown>>,
): string[] {
  const { dryRun, approvedPlanHash, plannedFacts } = sent as {
    dryRun?: boolean;
    approvedPlanHash?: unknown;
    plannedFacts?: unknown;
  };
  // A dry run records nothing.
  if (dryRun === true) return [];
  const writes = data?.sourceWrites as readonly { path: string }[] | undefined;
  const written = writes?.map((write) => write.path);
  const facts = Array.isArray(plannedFacts) ? plannedFacts : [];
  // kb_supersede writes its planned facts only with the plan's hash.
  const replaces = (sent as { from?: unknown }).from !== undefined;
  const planned =
    replaces && approvedPlanHash === undefined
      ? []
      : facts.flatMap((fact, index) =>
          unauthoredLines(fact, written, `plannedFacts[${index}].`),
        );
  return [...unauthoredLines(sent, written), ...planned];
}

/**
 * `result` listing what was read in another form, in its text too, after any
 * readings it already lists. With the input as `sent`, a value of it that the
 * write made no use of is listed as ignored.
 */
export function withReadings<T>(
  result: OperationResult<T>,
  applied: readonly string[],
  sent?: object,
): OperationResult<T> {
  const data = result.structuredContent as Record<string, unknown>;
  const added = [
    ...applied,
    ...(sent === undefined
      ? []
      : [...unkeptProperties(sent, data), ...unusedDropsReason(sent, data)]),
  ];
  if (added.length === 0) return result;
  const read = (data.aliasesApplied ?? []) as readonly string[];
  const listed = listedReadings(data, [...read, ...added]);
  return {
    ...result,
    content: [
      ...result.content,
      {
        type: "text" as const,
        // Spelled out in the text: text-only hosts never show structuredContent.
        text: `Read as the canonical input: ${(read.length === 0 ? listed : added).join("; ")}.`,
      },
    ],
    structuredContent: { ...data, aliasesApplied: listed } as unknown as T,
  };
}

type Leaf = Readonly<{ path: readonly string[]; value: string }>;

function leavesOf(
  value: unknown,
  path: readonly string[],
  into: Leaf[],
): Leaf[] {
  const entries =
    isRecord(value) || Array.isArray(value) ? Object.entries(value) : [];
  if (entries.length === 0) {
    // JSON has no undefined: a key that holds it was never sent.
    if (value !== undefined) into.push({ path, value: JSON.stringify(value) });
  } else
    for (const [key, entry] of entries) leavesOf(entry, [...path, key], into);
  return into;
}

const APPROVAL_REF =
  "not read there: it is for the person's own words approving that change";

/** Where a value the retry cannot carry belongs, when that is known. */
const BELONGS: Readonly<Record<string, string>> = {
  approval_ref: APPROVAL_REF,
  approvalRef: APPROVAL_REF,
  approved_by: "a person's approval belongs in origin.approved_by",
  approvedBy: "a person's approval belongs in origin.approved_by",
};

/** The value `root` holds at `path`, or undefined where it holds none. */
function heldAt(root: unknown, path: readonly string[]): unknown {
  let node = root;
  for (const segment of path) {
    if (!isRecord(node) && !Array.isArray(node)) return undefined;
    node = (node as Record<string, unknown>)[segment];
  }
  return node;
}

/** The call fields a caller may send inside properties, by where they go. */
const MOVED_TO_CALL: Readonly<Record<string, string>> = {
  why: "why",
  dropsReason: "dropsReason",
  drops_reason: "dropsReason",
};

/** Whether `retry` holds the value `leaf` wrote, at the path it was sent in. */
function keptInPlace(retry: unknown, { path, value }: Leaf): boolean {
  const held = heldAt(retry, path);
  if (value === "[]") return Array.isArray(held);
  if (value === "{}") return isRecord(held);
  return JSON.stringify(held) === value;
}

/** Whether `retry` holds `value` at `path` with a field in the other case. */
function heldInOtherCase(
  retry: unknown,
  path: readonly string[],
  value: string,
): boolean {
  let node = retry;
  for (const segment of path) {
    if (!isRecord(node) && !Array.isArray(node)) return false;
    const held = node as Record<string, unknown>;
    const key = Object.hasOwn(held, segment)
      ? segment
      : Object.keys(held).find(
          (name) =>
            name.replaceAll("_", "").toLowerCase() ===
            segment.replaceAll("_", "").toLowerCase(),
        );
    node = key === undefined ? undefined : held[key];
  }
  return JSON.stringify(node) === value;
}

/**
 * Whether `retry` holds `leaf` in one of the two other places a retry is
 * known to put a value: a reason at its own path, followed by the earlier
 * reason it replaces, and a {type, target} row's target as that row's from or
 * to.
 */
function carried(retry: unknown, { path, value }: Leaf): boolean {
  const field = path.at(-1) as string;
  if (heldInOtherCase(retry, path, value)) return true;
  // why and dropsReason sent inside properties are moved to the call.
  const moved = MOVED_TO_CALL[field];
  if (
    moved !== undefined &&
    path.length === 2 &&
    path[0] === "properties" &&
    keptInPlace(retry, { path: [moved], value })
  )
    return true;
  // The rows of the input and of each planned fact.
  if (path.at(-3) === "relationships" && field === "target")
    return ["from", "to"].some((end) =>
      keptInPlace(retry, { path: [...path.slice(0, -1), end], value }),
    );
  // A string document is read as that document's body.
  if (
    field === "document" &&
    keptInPlace(retry, { path: [...path, "body"], value })
  )
    return true;
  if (field !== "why" && field !== "rationale") return false;
  const sent: unknown = JSON.parse(value);
  const held = heldAt(retry, path);
  if (typeof sent !== "string" || typeof held !== "string") return false;
  const reason = sent.trim();
  return reason !== "" && (held === reason || held.startsWith(`${reason} `));
}

/**
 * Whether `message` already names `leaf` as this line would, as
 * `<field> = <value>`. A value that only turns up in the message's words, or
 * beside another field, is not named.
 */
function shows(message: string, { path, value }: Leaf): boolean {
  // A string search: a pattern made of a very long value does not compile.
  const named = `${pathName(path)} = ${shownValue(value, path)}`;
  for (
    let at = message.indexOf(named);
    at !== -1;
    at = message.indexOf(named, at + 1)
  ) {
    const next = message.slice(at + named.length, at + named.length + 2);
    if (
      !/[\w.\]-]/.test(message.charAt(at - 1)) &&
      /^($|;|\n| \(|\.(?!\w))/.test(next)
    )
      return true;
  }
  return false;
}

/** Every text `value` holds, one to a line, as {@link leftOutLine} reads it. */
export function textsOf(value: unknown): string {
  if (typeof value === "string") return value;
  return Object.values(value ?? {})
    .map(textsOf)
    .filter(Boolean)
    .join("\n");
}

/**
 * The line a refusal adds when its retry does not carry every value the
 * caller sent: each one left out or replaced that `message` does not already
 * name, with where it belongs when that is known. A value counts as kept
 * where it was sent or where {@link carried} knows it was put; anything less
 * certain is listed, since saying a value twice costs less than losing it.
 */
export function leftOutLine(
  sent: Readonly<Record<string, unknown>>,
  retry: Readonly<Record<string, unknown>>,
  message: string,
): string | undefined {
  const lost = leavesOf(sent, [], []).filter(
    (leaf) =>
      !keptInPlace(retry, leaf) &&
      !carried(retry, leaf) &&
      !shows(message, leaf),
  );
  if (lost.length === 0) return undefined;
  const belongs = (leaf: Leaf) => {
    const field = [...leaf.path]
      .reverse()
      .find((part) => Object.hasOwn(BELONGS, part));
    return field === undefined ? "" : ` (${BELONGS[field]})`;
  };
  let listed = lost
    .map(
      (leaf) =>
        `${pathName(leaf.path)} = ${shownValue(leaf.value, leaf.path)}${belongs(leaf)}`,
    )
    .join("; ");
  // Past a quarter of the result budget the places are named without values.
  if (listed.length > RESULT_BUDGET_CHARS / 4)
    listed = byRow(
      lost.map((leaf) => `${pathName(leaf.path)}${belongs(leaf)}`),
      (kind, count, rows) =>
        `${kind} (${count} ${count === 1 ? "value" : "values"}, at ${rows})`,
    ).join("; ");
  return `Kibi does not take these as sent (give each a field and value the call takes, or leave it out): ${listed}.`;
}

/**
 * A refusal's retry judged against all that was sent, however it was built.
 * `line` is what the refusal adds: each value the retry does not carry and
 * `message` does not name, unless there is no retry or one too large to be
 * offered. `lossy` says the retry does not carry every value sent; an action
 * that is lossy says so in its reason.
 */
export function leftOutOfRetry<
  Retry extends RetryAction | Readonly<Record<string, unknown>> | undefined,
>(
  sent: Readonly<Record<string, unknown>>,
  retry: Retry,
  message: string,
): { retry: Retry; line: string | undefined; lossy: boolean } {
  if (retry === undefined) return { retry, line: undefined, lossy: false };
  const action =
    "operation" in retry && "input" in retry
      ? (retry as unknown as RetryAction)
      : undefined;
  const input = (action?.input ?? retry) as Readonly<Record<string, unknown>>;
  const lossy = leftOutLine(sent, input, "") !== undefined;
  return {
    retry:
      lossy &&
      action !== undefined &&
      !action.reason.startsWith(LOSSY_RETRY_REASON)
        ? ({
            ...action,
            reason:
              action.reason === RETRY_REASON
                ? LOSSY_RETRY_REASON
                : `${LOSSY_RETRY_REASON} ${action.reason}`,
          } as Retry)
        : retry,
    line:
      JSON.stringify(input).length > RETRY_MAX_CHARS
        ? undefined
        : leftOutLine(sent, input, message),
    lossy,
  };
}
