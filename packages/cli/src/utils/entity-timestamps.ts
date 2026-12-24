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

import { isDeepStrictEqual } from "node:util";
import { type Scalar, isMap, isScalar } from "yaml";
import { ISO_TIMESTAMP_PATTERN } from "../public/entity-origin.js";
import { ENTITY_FIELD_CODEC } from "../public/schemas/domain.generated.js";
import entitySchema from "../public/schemas/entity.js";

type Mapping = Readonly<Record<string, unknown>>;

/**
 * The entity properties the schema declares as date-times, nested ones by
 * dotted path: the `datetime` fields of the field table and the properties
 * the JSON schema holds to the ISO timestamp pattern.
 */
const DATE_TIME_PATHS: ReadonlySet<string> = new Set([
  ...Object.entries(ENTITY_FIELD_CODEC)
    .filter(([, field]) => field.prologType === "datetime")
    .map(([name]) => name),
  ...Object.entries(entitySchema.properties as Record<string, Mapping>).flatMap(
    ([name, property]) =>
      Object.entries((property.properties ?? {}) as Record<string, Mapping>)
        .filter(([, nested]) => nested.pattern === ISO_TIMESTAMP_PATTERN)
        .map(([nested]) => `${name}.${nested}`),
  ),
]);

const DATE_TIME =
  /^(\d{4}-\d{2}-\d{2})(?:(?:[Tt]|[ \t]+)(\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)[ \t]*(Z|[+-]\d{2}(?::?\d{2})?)?)?$/;

/**
 * The instant a timestamp names, or undefined when `value` is none. A time
 * without a zone is UTC, and a date without a time is its UTC midnight, as
 * the YAML reader reads both. A day the calendar lacks names no instant.
 */
function instantOf(value: unknown): number | undefined {
  if (value instanceof Date) return value.getTime();
  const match = typeof value === "string" ? DATE_TIME.exec(value) : null;
  if (match === null) return undefined;
  // The date group takes part in every match.
  const [, date, time = "00:00", zone = "Z"] = match as unknown as [
    string,
    string,
    string?,
    string?,
  ];
  const offset =
    zone === "Z"
      ? zone
      : `${zone.slice(0, 3)}:${zone.slice(3).replace(":", "") || "00"}`;
  const day = Date.parse(date);
  if (Number.isNaN(day) || !new Date(day).toISOString().startsWith(date)) {
    return undefined;
  }
  const instant = Date.parse(`${date}T${time}${offset}`);
  return Number.isNaN(instant) ? undefined : instant;
}

/** `value` in UTC with a Z; a date, a UTC time and other text stay as sent. */
function utcTimestamp(value: unknown): unknown {
  if (typeof value !== "string" || value.endsWith("Z")) return value;
  const instant = instantOf(value);
  const hasTime = DATE_TIME.exec(value)?.[2] !== undefined;
  return hasTime && instant !== undefined
    ? new Date(instant).toISOString()
    : value;
}

function isMapping(value: unknown): value is Mapping {
  return (
    typeof value === "object" &&
    value !== null &&
    !Array.isArray(value) &&
    !(value instanceof Date)
  );
}

/**
 * Writes the timestamps of an entity in UTC with a Z. The properties named in
 * `carried` were not sent by the caller and stay as stored.
 */
export function writeTimestampsInUtc(
  entity: Record<string, unknown>,
  carried: ReadonlySet<string>,
): void {
  for (const path of DATE_TIME_PATHS) {
    const [name, nested] = path.split(".") as [string, string?];
    const value = entity[name];
    if (value === undefined || carried.has(name)) continue;
    if (nested === undefined) {
      entity[name] = utcTimestamp(value);
    } else if (isMapping(value) && value[nested] !== undefined) {
      // A copy: the mapping is the caller's own input.
      entity[name] = { ...value, [nested]: utcTimestamp(value[nested]) };
    }
  }
}

/** `value` with every timestamp of a date-time property as its instant. */
function byInstant(value: unknown, path: string): unknown {
  if (DATE_TIME_PATHS.has(path)) return instantOf(value) ?? value;
  if (!isMapping(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      byInstant(item, `${path}.${key}`),
    ]),
  );
}

/**
 * Whether writing `incoming` over the authored value of the property `key`
 * would only respell its timestamps.
 */
export function sameAuthoredValue(
  authored: unknown,
  incoming: unknown,
  key: string,
): boolean {
  return isDeepStrictEqual(byInstant(authored, key), byInstant(incoming, key));
}

/** An authored timestamp that the value about to be written still names. */
export interface AuthoredTimestamp {
  /** Keys from the given mapping down to the timestamp. */
  path: string[];
  scalar: Scalar;
}

/**
 * The date-time scalars under the authored mapping `authored` whose instant
 * `incoming` keeps, so that a rewrite of the mapping can leave their text.
 * `prefix` is the property path of the mapping itself, `""` for an entity.
 */
export function keptTimestamps(
  authored: unknown,
  incoming: unknown,
  prefix: string,
): AuthoredTimestamp[] {
  if (!isMap(authored) || !isMapping(incoming)) return [];
  return Object.entries(incoming).flatMap(([key, value]) => {
    const path = `${prefix}${key}`;
    const node: unknown = authored.get(key, true);
    if (DATE_TIME_PATHS.has(path)) {
      const instant = instantOf(value);
      return instant !== undefined &&
        isScalar(node) &&
        instantOf(node.value) === instant
        ? [{ path: [key], scalar: node }]
        : [];
    }
    return keptTimestamps(node, value, `${path}.`).map((kept) => ({
      path: [key, ...kept.path],
      scalar: kept.scalar,
    }));
  });
}
