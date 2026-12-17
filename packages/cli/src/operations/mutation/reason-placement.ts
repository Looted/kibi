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
 * `why` and `dropsReason` are fields of the call, not of the entity: the
 * reason is recorded from the top level of the input. A call that puts one in
 * `properties` is refused for that, before any rule reads the reason, so the
 * refusal says where the field belongs instead of reporting the reason it
 * sent as missing or as an unknown property.
 */

import { KbRejection } from "../../cli-errors.js";

/** The refusal's fixed rule, as telemetry reads it. */
export const REASON_PLACEMENT_ISSUE = {
  rule: "reason_field_misplaced",
  field: "properties",
} as const;

/** The call fields that sent inside `properties` are misplaced, by the top-level field they belong to. */
const MISPLACED = new Map<string, "why" | "dropsReason">([
  ["why", "why"],
  ["dropsReason", "dropsReason"],
  ["drops_reason", "dropsReason"],
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/** The keys of `properties` that are call fields, with the field each belongs to. */
function misplacedKeys(
  input: Readonly<Record<string, unknown>>,
): Array<[string, "why" | "dropsReason"]> {
  const { properties } = input;
  if (!isRecord(properties)) return [];
  return [...MISPLACED].filter(([key]) => Object.hasOwn(properties, key));
}

/**
 * The same input with each misplaced field moved to the top level. A field
 * the input already sends at the top level keeps that value.
 */
export function withReasonFieldsMoved(
  input: Readonly<Record<string, unknown>>,
): Record<string, unknown> {
  const properties = { ...(input.properties as Record<string, unknown>) };
  const moved: Record<string, unknown> = {};
  for (const [key, field] of misplacedKeys(input)) {
    if (!Object.hasOwn(input, field) && !Object.hasOwn(moved, field))
      moved[field] = properties[key];
    delete properties[key];
  }
  return { ...input, properties, ...moved };
}

/**
 * The refusal for an input that holds `why` or `dropsReason` in `properties`,
 * naming the top level as where it belongs and showing the input corrected;
 * undefined when nothing is misplaced. It does not say the reason is missing:
 * it was sent.
 */
export function reasonFieldsMisplacedRefusal(
  input: Readonly<Record<string, unknown>>,
  tool: "kb_upsert" | "kb_record" = "kb_upsert",
): KbRejection | undefined {
  const found = misplacedKeys(input);
  if (found.length === 0) return undefined;
  const names = found.map(([key]) => `'${key}'`).join(", ");
  const corrected = JSON.stringify(withReasonFieldsMoved(input));
  return new KbRejection(
    "VALIDATION_FAILED",
    `${tool} rejected: ${names} sent inside properties. why and dropsReason are fields of the call, not of the entity: put ${found.length === 1 ? "it" : "them"} at the top level of the input, not inside properties. The reason is not missing from what you sent; it is in the wrong place. Corrected input: ${corrected}`,
    found.map(([key]) => ({
      rule: REASON_PLACEMENT_ISSUE.rule,
      field: `properties.${key}`,
    })),
  );
}

/** Refuses an input that holds `why` or `dropsReason` in `properties`. */
export function assertReasonFieldsPlaced(
  input: Readonly<Record<string, unknown>>,
  tool: "kb_upsert" | "kb_record" = "kb_upsert",
): void {
  const refusal = reasonFieldsMisplacedRefusal(input, tool);
  if (refusal !== undefined) throw refusal;
}
