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
 * Keeps a secret a caller sent out of the text Kibi quotes it in: a refusal,
 * the retry it offers and the usage log. Everything a refusal quotes is taken
 * from the caller's values as they were sent: judged with the names of the
 * fields they sit under, and without the copies of what the call's other fields
 * hold as secrets, before any of it is written as JSON or cut short. No
 * property name changes, nor the answer of a read or of an accepted write.
 */

import { AsyncLocalStorage } from "node:async_hooks";

import {
  ORDINARY_WORD_RE,
  credentialValuesIn,
  holdsCredentialValue,
  redactCredentialValues,
} from "../../credential-values.js";

/**
 * Reading a long string for secrets takes seconds, and a message prints only
 * the start of one, so what is quoted is judged by its head.
 */
const JUDGED_CHARS = 16_000;

const REDACTED = "<redacted>";

/** A value that is a secret under any name that marks one. */
const PROBE = "Zq7Kd1f9b2c4e8a6xP";

/** The fields of a payload that hold an entity's id. */
const ID_FIELDS: ReadonlySet<string> = new Set(["id", "from", "to", "target"]);

/** Whether a value can be secret by the name `name` alone. */
function marksSecret(name: string): boolean {
  return holdsCredentialValue(`${name}=${PROBE}`);
}

/** `text` without the escapes of JSON written inside it, however often. */
function unescaped(text: string): string {
  const read = text.replace(/\\(["\\/])/g, "$1");
  return read === text ? text : unescaped(read);
}

/**
 * Whether all of `text`, sent under `names`, is to be left out: nothing in it
 * reads as a secret where it stands, and it does under the name of its field
 * or once the escapes are taken out of it.
 */
function secretAsRead(text: string, names: readonly string[]): boolean {
  const head = text.slice(0, JUDGED_CHARS);
  const read = unescaped(head);
  const marked = names.filter(marksSecret);
  if (read === head && marked.length === 0) return false;
  return (
    !holdsCredentialValue(head) &&
    (holdsCredentialValue(read) ||
      marked.some((name) => holdsCredentialValue(`${name}=${read}`)))
  );
}

/** A copy of `value` with each string rewritten under the names it sits under. */
function rewritten(
  value: unknown,
  names: readonly string[],
  text: (item: string, names: readonly string[]) => string,
  name: (key: string) => string,
): unknown {
  if (typeof value === "string") return text(value, names);
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value))
    return value.map((item) => rewritten(item, names, text, name));
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      name(key),
      rewritten(item, [...names, key], text, name),
    ]),
  );
}

/** The fact fields that hold a key, not text. */
export const KEY_FIELDS = ["subject_key", "property_key"] as const;

// A key is one word, however it is dotted or cased: a blank, a control or
// format character or a "=value" part makes it text or an assignment.
const NOT_A_KEY_RE = /^$|[\s\p{Cc}\p{Cf}=]/u;

/** Whether `value` is text that is not shaped like a key. */
export function isMalformedKey(value: unknown): boolean {
  return typeof value === "string" && NOT_A_KEY_RE.test(value);
}

/**
 * `value` with a placeholder naming the field for each key field whose text is
 * not shaped like a key, so no input printed back repeats one. The placeholder
 * holds spaces, so a retry sent without filling it in is refused too; the bare
 * `<subject_key>` of a schema retry is replaced by it for the same reason.
 */
export function withoutMalformedKeys(value: unknown): unknown {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map(withoutMalformedKeys);
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      (KEY_FIELDS as readonly string[]).includes(key) &&
      (isMalformedKey(item) || item === `<${key}>`)
        ? `<fill in ${key}>`
        : withoutMalformedKeys(item),
    ]),
  );
}

/**
 * `value` with `mark` for each string that is secret only by the name of its
 * field or under JSON's escapes, and for each string that is the same value
 * again. What a secret reader finds in a string as it stands is left for that
 * reader, except where an id stands, which a retry's reader takes for a name:
 * an id that holds a secret is read as any other text is.
 */
export function withoutFieldSecrets(value: unknown, mark: string): unknown {
  const secrets = new Set<string>();
  rewritten(
    value,
    [],
    (item, names) => {
      if (secretAsRead(item, names)) secrets.add(item);
      return item;
    },
    (key) => key,
  );
  return rewritten(
    value,
    [],
    (item, names) => {
      if (secrets.has(item)) return mark;
      return ID_FIELDS.has(names.at(-1) ?? "")
        ? redactCredentialValues(item, mark, "text")
        : item;
    },
    (key) => key,
  );
}

/** The call being answered, and its copies' remover once one is needed. */
type Call = { readonly input: unknown; remove?: (text: string) => string };

const calls = new AsyncLocalStorage<Call>();

/**
 * Run `run` for the write `input`: what it quotes holds no copy of a secret
 * of `input`. Without an input, nothing is remembered.
 */
export function withCallSecrets<T>(input: unknown, run: () => T): T {
  return calls.run({ input }, run);
}

/** `text` without the copies of the answered call's secrets. */
function withoutCallCopies(text: string): string {
  const call = calls.getStore();
  if (call === undefined) return text;
  call.remove ??= copyRemover(call.input);
  return call.remove(text);
}

/** The head of `text` with each secret in it, and no other word, redacted. */
function quoted(text: string, names: readonly string[]): string {
  if (secretAsRead(text, names)) return REDACTED;
  const read = (part: string) => redactCredentialValues(part, REDACTED, "text");
  // A long text loses the copies before it is cut, or a cut one would stay.
  return text.length > JUDGED_CHARS
    ? read(withoutCallCopies(text).slice(0, JUDGED_CHARS))
    : withoutCallCopies(read(text));
}

/**
 * A caller's value, sent under `names`, as a message may quote it: each secret
 * in it redacted where it stands.
 */
export function quotable(
  value: unknown,
  names: readonly string[] = [],
): unknown {
  return rewritten(value, names, quoted, (key) => quoted(key, []));
}

/** The encoded lines of a private key block, the key without its armor. */
function keyLines(value: string): readonly string[] {
  return value.startsWith("-----BEGIN")
    ? value
        .split(/\r?\n|\\[rn]/)
        .filter((line) => /^[A-Za-z0-9+/]{24,}={0,2}$/.test(line))
    : [];
}

/** Every value of `input` that Kibi reads as a secret, the longest first. */
function sentSecrets(input: unknown): readonly string[] {
  const found = new Set(credentialValuesIn(input));
  rewritten(
    input,
    [],
    (item, names) => {
      if (!secretAsRead(item, names)) return item;
      const read = unescaped(item.slice(0, JUDGED_CHARS));
      const named = names.filter(marksSecret).map((name) => `${name}=${read}`);
      for (const value of [item, ...credentialValuesIn([read, ...named])])
        found.add(value);
      return item;
    },
    (key) => key,
  );
  // A short value or one ordinary word is a part of what Kibi says itself.
  return [...found, ...[...found].flatMap(keyLines)]
    .filter((value) => value.length >= 6 && !ORDINARY_WORD_RE.test(value))
    .sort((one, other) => other.length - one.length);
}

/**
 * Replaces each copy of a secret of `input` in a text. A copy is a whole word:
 * no ASCII letter, digit, "_" or "-" stands beside it.
 */
function copyRemover(input: unknown): (text: string) => string {
  const words = sentSecrets(input).map((secret) =>
    secret.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
  );
  if (words.length === 0) return (text) => text;
  const copy = new RegExp(
    `(?<![A-Za-z0-9_-])(?:${words.join("|")})(?![A-Za-z0-9_-])`,
    "g",
  );
  return (text) => text.replace(copy, REDACTED);
}

/**
 * `value` without the copies of what `input`, and the call being answered,
 * sent as a secret: for an input Kibi prints to be sent, and for text it did
 * not quote from the call, as an engine's error or a usage record.
 */
export function withoutCopies(value: string, input?: unknown): string;
export function withoutCopies(value: unknown, input?: unknown): unknown;
export function withoutCopies(value: unknown, input?: unknown): unknown {
  const remove = copyRemover(input);
  return rewritten(
    value,
    [],
    (item) => withoutCallCopies(remove(item)),
    (key) => key,
  );
}

/** `envelope` of a refusal, its message without the answered call's copies. */
export function refusalWithoutCopies<
  E extends { readonly error?: { readonly message: string } | undefined },
>(envelope: E): E {
  const { error } = envelope;
  return error === undefined
    ? envelope
    : {
        ...envelope,
        error: { ...error, message: withoutCopies(error.message) },
      };
}
