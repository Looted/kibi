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
 * Keeps a secret a caller sent out of what Kibi says back and records. Every
 * value is judged as it was sent, never as JSON text, where an escaped quote
 * would hide it, and together with the names of the fields it sits under,
 * since some values are secret only by the name they are given.
 */

import {
  credentialValuesIn,
  holdsCredentialValue,
} from "../../credential-values.js";

/**
 * Reading a long string for secrets takes seconds, and a message prints only
 * the start of one, so a name is judged against its head.
 */
const JUDGED_CHARS = 16_000;

const REDACTED = "<redacted>";

/** Whether `text` is a secret under one of the `names` it sits under. */
function secretByName(text: string, names: readonly string[]): boolean {
  const head = text.slice(0, JUDGED_CHARS);
  return names.some((name) => holdsCredentialValue(`${name}=${head}`));
}

/**
 * Whether the head of any string or property name in `value`, sent under
 * `names`, holds a secret.
 */
export function holdsSecret(
  value: unknown,
  names: readonly string[] = [],
): boolean {
  if (typeof value === "string")
    return (
      holdsCredentialValue(value.slice(0, JUDGED_CHARS)) ||
      secretByName(value, names)
    );
  return Object.entries(value ?? {}).some(
    ([key, item]) => holdsSecret(key) || holdsSecret(item, [...names, key]),
  );
}

/** Add each secret of `value` to `found`; `inline` takes those in its text. */
function collect(
  value: unknown,
  names: readonly string[],
  inline: boolean,
  found: Set<string>,
): void {
  if (typeof value === "string") {
    if (inline)
      for (const secret of credentialValuesIn(value)) found.add(secret);
    if (secretByName(value, names)) found.add(value);
    return;
  }
  for (const [key, item] of Object.entries(value ?? {})) {
    collect(key, [], inline, found);
    collect(item, [...names, key], inline, found);
  }
}

/** As written and as JSON writes it, the longest first. */
function written(found: ReadonlySet<string>): string[] {
  return [
    ...new Set(
      [...found].flatMap((secret) => [
        secret,
        JSON.stringify(secret).slice(1, -1),
      ]),
    ),
  ].sort((one, other) => other.length - one.length);
}

function replaced(output: unknown, secrets: readonly string[]): unknown {
  if (typeof output === "string")
    return secrets.reduce(
      (text, secret) => text.replaceAll(secret, REDACTED),
      output,
    );
  if (output === null || typeof output !== "object") return output;
  if (Array.isArray(output))
    return output.map((item) => replaced(item, secrets));
  return Object.fromEntries(
    Object.entries(output).map(([key, item]) => [
      replaced(key, secrets) as string,
      replaced(item, secrets),
    ]),
  );
}

/**
 * `output` with every copy of a secret that `sent` holds replaced. The last
 * gate before something is said or recorded: a message may quote a value in
 * any way, but the value itself stays the same characters.
 */
export function withoutSentSecrets<T>(output: T, sent: unknown): T {
  const found = new Set<string>();
  collect(sent, [], true, found);
  return found.size === 0 ? output : (replaced(output, written(found)) as T);
}

/**
 * `output` with every copy of a value that only its field's name in `sent`
 * marks as secret replaced.
 */
export function withoutNamedSecrets<T>(output: T, sent: unknown): T {
  const found = new Set<string>();
  collect(sent, [], false, found);
  return found.size === 0 ? output : (replaced(output, written(found)) as T);
}
