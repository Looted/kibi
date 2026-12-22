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
import type {
  FormConflict,
  NormalizedInput,
  RetryAction,
} from "./input-recovery.js";
import { RETRY_MAX_CHARS } from "./input-recovery.js";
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
export function setAt(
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

/** Whether `path`'s objects can hold a value: each one present is an object. */
function writable(
  root: Record<string, unknown>,
  path: readonly string[],
): boolean {
  let node: unknown = root;
  for (const segment of path.slice(0, -1)) {
    node = (node as Record<string, unknown>)[segment];
    if (node === undefined) return true;
    if (!isRecord(node) && !Array.isArray(node)) return false;
  }
  return true;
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
  const given = others.filter((form) => has(input, form.path));
  if (given.length === 0 || !writable(input, canonical)) return;
  const held = has(input, canonical);
  const forms: Form[] = [...(held ? [{ path: canonical }] : []), ...given];
  const values = forms.map((form) => {
    const raw = valueAt(input, form.path);
    return form.as === undefined ? raw : form.as(raw);
  });
  const [value] = values;
  const names = forms.map((form) => pathName(form.path));
  if (values.some((other) => !isDeepStrictEqual(other, value))) {
    reading.conflicts.push({
      path: canonical,
      message: `${names.join(" and ")} name the same field with different values: send ${pathName(canonical)} once. Given: ${forms.map((form) => `${pathName(form.path)} = ${JSON.stringify(valueAt(input, form.path))}`).join("; ")}.`,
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

/** `result` listing what was read in another form, in its text too. */
export function withReadings<T>(
  result: OperationResult<T>,
  applied: readonly string[],
): OperationResult<T> {
  if (applied.length === 0) return result;
  return {
    ...result,
    content: [
      ...result.content,
      {
        type: "text" as const,
        // Spelled out in the text: text-only hosts never show structuredContent.
        text: `Read as the canonical input: ${applied.join("; ")}.`,
      },
    ],
    structuredContent: {
      ...(result.structuredContent as Record<string, unknown>),
      aliasesApplied: applied,
    } as unknown as T,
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

/** Where a value the retry cannot carry belongs, when that is known. */
const BELONGS: Readonly<Record<string, string>> = {
  approval_ref: "the person's words belong in origin.ref",
  approvalRef: "the person's words belong in origin.ref",
  approved_by: "a person's approval belongs in origin.approved_by",
  approvedBy: "a person's approval belongs in origin.approved_by",
  origin: "origin belongs in properties",
  rests_on: "only a requirement takes rests_on, in properties",
  restsOn: "only a requirement takes rests_on, in properties",
  semantic_inventory: "only a requirement takes it, in properties",
  pair_reviews: "only a requirement takes it, in properties",
};

/**
 * Whether a longer text of the retry holds the sent text in full, as a reason
 * carried after the one it replaces does.
 */
function carried(retry: unknown, json: string): boolean {
  if (!json.startsWith('"')) return false;
  const text = JSON.parse(json) as string;
  return (
    text.length >= 4 &&
    leavesOf(retry, [], []).some(
      (leaf) =>
        leaf.value.startsWith('"') &&
        (JSON.parse(leaf.value) as string).includes(text),
    )
  );
}

/**
 * Whether `message` already shows the value `json` writes, as a word of its
 * own. A blank string has nothing to show.
 */
function shows(message: string, json: string): boolean {
  if (!json.startsWith('"')) return false;
  const text = JSON.parse(json) as string;
  if (text.trim() === "") return true;
  const escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w-])${escaped}(?![\\w-])`).test(message);
}

/**
 * The line a refusal adds when its retry does not carry every value the
 * caller sent: each one left out or replaced that `message` does not already
 * show, with where it belongs when that is known. A value the retry carries
 * elsewhere counts as kept.
 */
export function leftOutLine(
  sent: Readonly<Record<string, unknown>>,
  retry: Readonly<Record<string, unknown>>,
  message: string,
): string | undefined {
  const kept = leavesOf(retry, [], []);
  const take = (match: (leaf: Leaf) => boolean): boolean => {
    const index = kept.findIndex(match);
    if (index < 0) return false;
    kept.splice(index, 1);
    return true;
  };
  const moved = leavesOf(sent, [], []).filter(
    (leaf) =>
      !take(
        (held) =>
          held.value === leaf.value &&
          pathName(held.path) === pathName(leaf.path),
      ),
  );
  const lost = moved.filter(
    (leaf) =>
      !take((held) => held.value === leaf.value) &&
      !carried(retry, leaf.value) &&
      !shows(message, leaf.value),
  );
  if (lost.length === 0) return undefined;
  return `The retry does not keep every value you sent. Left out or replaced: ${lost
    .map((leaf) => {
      const field = [...leaf.path].reverse().find((part) => part in BELONGS);
      return `${pathName(leaf.path)} = ${leaf.value}${field === undefined ? "" : ` (${BELONGS[field]})`}`;
    })
    .join("; ")}.`;
}

/**
 * The line for a refusal that carries `retry`, or undefined when it carries
 * none or one too large to be offered.
 */
export function leftOutOfRetry(
  sent: Readonly<Record<string, unknown>>,
  retry: RetryAction | Readonly<Record<string, unknown>> | undefined,
  message: string,
): string | undefined {
  if (retry === undefined) return undefined;
  const input =
    "operation" in retry && "input" in retry
      ? (retry.input as Readonly<Record<string, unknown>>)
      : (retry as Readonly<Record<string, unknown>>);
  return JSON.stringify(input).length > RETRY_MAX_CHARS
    ? undefined
    : leftOutLine(sent, input, message);
}
