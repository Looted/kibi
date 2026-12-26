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
 * the retry it offers and the usage log. A value is judged where it is quoted,
 * as it was sent and with the names of the fields it sits under, never as the
 * JSON text around it, where an escape would hide it. Only that value changes:
 * no other copy of its words, no property name, no answer of a read or of an
 * accepted write.
 */

import {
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

/** The head of `text` with each secret in it, and no other word, redacted. */
function quoted(text: string, names: readonly string[]): string {
  return secretAsRead(text, names)
    ? REDACTED
    : redactCredentialValues(text.slice(0, JUDGED_CHARS), REDACTED, "text");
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
