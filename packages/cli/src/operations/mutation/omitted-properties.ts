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

import type { StoredEntityLookup } from "./stored-entity.js";
import type { StagedUpsertState, UpsertInput } from "./types.js";
import { isUpsertEntityProperty } from "./validation.js";

/**
 * Stored fields an update never inherits by omission: identity and write
 * times, fields derived from other fields, and fields other upsert steps
 * resolve with their own rules (origin, firmness, receipt history, the
 * requirement proposition ledger).
 */
const NOT_INHERITED = new Set([
  "id",
  "type",
  "created_at",
  "updated_at",
  "source",
  "origin",
  "firmness",
  "approval_ref",
  "proof_receipts",
  "claim_key",
  "text_ref",
]);

/**
 * The proposition ledger. Kibi derives a requirement's on every write, so it
 * is not inherited there; an ADR's is authored, so an update keeps it.
 */
const REQUIREMENT_LEDGER = new Set([
  "semantic_text",
  "semantic_clauses",
  "semantic_inventory",
  "semantic_inventory_version",
  "semantic_source_field",
  "semantic_source_hash",
  "logic_claims",
]);

/**
 * The fields that hold a fact's value, by the value_type each goes with. A
 * write that sends one replaces the stored one of another type.
 */
export const TYPED_VALUE_FIELDS: Readonly<Record<string, string>> = {
  value_string: "string",
  value_int: "int",
  value_number: "number",
  value_bool: "bool",
  value_set: "set",
};

/**
 * A fact update that sends one typed value of another type than the stored
 * one, and no value_type, gets the value_type of the value it sends.
 */
export async function withReplacedValueType(
  input: UpsertInput,
  lookup: StoredEntityLookup,
  staged?: StagedUpsertState,
): Promise<Readonly<{ input: UpsertInput; filled: readonly string[] }>> {
  const unchanged = { input, filled: [] };
  const properties = (input.properties ?? {}) as Record<string, unknown>;
  const [sent, second] = Object.keys(TYPED_VALUE_FIELDS).filter(
    (field) => properties[field] !== undefined,
  );
  if (
    input.type !== "fact" ||
    sent === undefined ||
    second !== undefined ||
    properties.value_type !== undefined
  )
    return unchanged;
  const stored = staged?.entities.get(input.id) ?? (await lookup.entity());
  const replaces = Object.keys(TYPED_VALUE_FIELDS).some(
    (field) => field !== sent && (stored?.[field] ?? null) !== null,
  );
  return replaces
    ? {
        input: {
          ...input,
          properties: { ...properties, value_type: TYPED_VALUE_FIELDS[sent] },
        } as UpsertInput,
        filled: ["value_type"],
      }
    : unchanged;
}

/**
 * An update keeps every property it leaves out. The authored file already
 * does (the writer patches its front matter), so the compiled entity must
 * too: otherwise a relationship-only upsert stores the requirement without,
 * say, its `required_evidence`, and the store disagrees with the file until a
 * rebuild.
 */
export async function withStoredOmittedProperties(
  input: UpsertInput,
  lookup: StoredEntityLookup,
  staged?: StagedUpsertState,
): Promise<UpsertInput> {
  const stored = staged?.entities.get(input.id) ?? (await lookup.entity());
  if (stored === undefined || stored === null) return input;
  if (stored.type !== undefined && stored.type !== input.type) return input;
  const properties = (input.properties ?? {}) as Record<string, unknown>;
  const inherited: Record<string, unknown> = {};
  const sendsValue = Object.keys(TYPED_VALUE_FIELDS).some(
    (field) => properties[field] !== undefined,
  );
  for (const [key, value] of Object.entries(stored)) {
    if (value === undefined || value === null) continue;
    if (NOT_INHERITED.has(key) || !isUpsertEntityProperty(key)) continue;
    if (input.type !== "adr" && REQUIREMENT_LEDGER.has(key)) continue;
    if (properties[key] !== undefined) continue;
    if (sendsValue && Object.hasOwn(TYPED_VALUE_FIELDS, key)) continue;
    inherited[key] = value;
  }
  if (Object.keys(inherited).length === 0) return input;
  return {
    ...input,
    properties: { ...inherited, ...properties },
  } as UpsertInput;
}
