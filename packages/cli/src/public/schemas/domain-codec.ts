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
 * Entity field serialization for Prolog. It reads the field table generated
 * from `domain-zod.ts`, so no command loads Zod to write an entity.
 */

import {
  escapeAtom,
  toPrologAtom,
  toPrologNumber,
  toPrologString,
} from "../../prolog/codec.js";
import type { DomainEntityType, EntityFieldName } from "./domain-zod.js";
import { ENTITY_FIELD_CODEC } from "./domain.generated.js";

export type PrologPropertyType =
  | "atom"
  | "string"
  | "datetime"
  | "uri"
  | "list"
  | "workspace_relpath"
  | "list_or_json"
  | "boolean"
  | "integer"
  | "number"
  | "atom_or_string";

export type FieldCodecKind =
  | "id"
  | "atom"
  | "string"
  | "integer"
  | "number"
  | "boolean"
  | "string_list"
  | "json";

export interface DomainFieldMeta {
  readonly prologType: PrologPropertyType;
  readonly codec: FieldCodecKind;
  readonly scope: "all" | readonly DomainEntityType[];
  readonly required?: boolean;
  readonly prologOptional?: boolean;
  readonly factField?: boolean;
}

const CODEC_GROUP_ORDER: Readonly<Record<FieldCodecKind, number>> = {
  id: 0,
  string: 1,
  json: 2,
  atom: 3,
  integer: 4,
  number: 4,
  boolean: 5,
  string_list: 6,
};

function factFieldOrder(name: EntityFieldName, meta: DomainFieldMeta): number {
  if (name === "rule_ir") return 20;
  if (meta.codec === "json") return 21;
  if (name === "value_set") return 61;
  if (name === "part_of" || name === "kind_of" || name === "distinct_from") {
    return 62;
  }
  return CODEC_GROUP_ORDER[meta.codec] * 10;
}

const FACT_FIELD_ENTRIES: ReadonlyArray<
  readonly [EntityFieldName, DomainFieldMeta]
> = (
  Object.entries(ENTITY_FIELD_CODEC) as Array<
    [EntityFieldName, DomainFieldMeta]
  >
)
  .filter(([, meta]) => meta.factField === true)
  .sort(
    ([nameA, metaA], [nameB, metaB]) =>
      factFieldOrder(nameA, metaA) - factFieldOrder(nameB, metaB),
  );

/**
 * Serializes a single entity property value to a Prolog term using the
 * schema-derived `ENTITY_FIELD_CODEC`.
 */
export function serializeEntityFieldValue(key: string, value: unknown): string {
  const meta = (
    ENTITY_FIELD_CODEC as Record<string, DomainFieldMeta | undefined>
  )[key];
  if (meta?.codec === "id" && typeof value === "string") {
    return `'${escapeAtom(value)}'`;
  }
  if (meta?.codec === "json") {
    return toPrologString(JSON.stringify(value));
  }
  if (Array.isArray(value)) {
    return `[${value.map((item) => toPrologString(String(item))).join(",")}]`;
  }
  if (typeof value === "string") {
    return meta?.codec === "atom" ? toPrologAtom(value) : toPrologString(value);
  }
  if (typeof value === "number") {
    return toPrologNumber(value);
  }
  if (typeof value === "boolean") {
    return value ? "true" : "false";
  }
  return toPrologString(String(value));
}

/**
 * Serializes all typed fact fields present on an extracted entity into
 * `key=PrologTerm` entries for sync persistence and scratch KB projection.
 */
export function serializeTypedFactFields(
  entity: Readonly<Record<string, unknown>>,
): string[] {
  const pairs: string[] = [];
  for (const [fieldName, meta] of FACT_FIELD_ENTRIES) {
    const value = entity[fieldName];
    if (value === undefined || value === null) {
      continue;
    }
    switch (meta.codec) {
      case "string":
        pairs.push(`${fieldName}=${toPrologString(String(value))}`);
        break;
      case "json":
        pairs.push(`${fieldName}=${toPrologString(JSON.stringify(value))}`);
        break;
      case "atom":
        pairs.push(`${fieldName}=${toPrologAtom(String(value))}`);
        break;
      case "integer":
        if (typeof value === "number" && Number.isInteger(value)) {
          pairs.push(`${fieldName}=${toPrologNumber(value)}`);
        }
        break;
      case "number":
        if (typeof value === "number") {
          pairs.push(`${fieldName}=${toPrologNumber(value)}`);
        }
        break;
      case "boolean":
        if (typeof value === "boolean") {
          pairs.push(`${fieldName}=${value ? "true" : "false"}`);
        }
        break;
      case "string_list":
        if (Array.isArray(value)) {
          pairs.push(
            `${fieldName}=[${value.map((item) => toPrologString(String(item))).join(",")}]`,
          );
        }
        break;
      default:
        break;
    }
  }
  return pairs;
}
