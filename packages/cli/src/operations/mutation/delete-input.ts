import type { ErrorObject } from "ajv";

import {
  leaveOutDerivedRowFields,
  normalizedOf,
  readForms,
  readingOf,
} from "../../public/operations/input-forms.js";
import type {
  InputRecovery,
  NormalizedInput,
} from "../../public/operations/input-recovery.js";

/** kb_delete's two lists, of which a call takes exactly one. */
const LISTS = ["ids", "relationships"] as const;

function filled(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0;
}

/**
 * An empty `ids` or `relationships` list beside a filled other one names
 * nothing to delete, so it counts as absent. Nothing else is read in another
 * form: what to delete is never inferred.
 */
export function normalizeDeleteInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  for (const [empty, other] of [LISTS, [LISTS[1], LISTS[0]]] as const) {
    const value = reading.input[empty];
    if (
      Array.isArray(value) &&
      value.length === 0 &&
      filled(reading.input[other])
    ) {
      delete reading.input[empty];
      reading.applied.push(`empty ${empty} read as absent`);
    }
  }
  leaveOutDerivedRowFields(reading, ["relationships"]);
  const rows = reading.input.relationships;
  if (Array.isArray(rows))
    // A row that names its source: target is the manifests' name for to.
    for (const [index, row] of rows.entries())
      if (typeof (row as { from?: unknown } | null)?.from === "string") {
        const at = ["relationships", String(index)];
        readForms(reading, [...at, "to"], [{ path: [...at, "target"] }]);
      }
  return normalizedOf(reading);
}

/** The schema rules that together say "exactly one of the two lists". */
function isChoiceError(error: ErrorObject): boolean {
  return (
    error.keyword === "oneOf" ||
    error.keyword === "not" ||
    (error.keyword === "required" &&
      (LISTS as readonly string[]).includes(
        (error.params as { missingProperty: string }).missingProperty,
      ) &&
      error.instancePath === "")
  );
}

export const deleteInputRecovery: InputRecovery = {
  normalize: normalizeDeleteInput,
  // A retry would name something to delete that the caller did not.
  noRetry: true,
  explain: (input, errors) => {
    if (!errors.some((error) => error.keyword === "oneOf"))
      return { lines: [] };
    const unread = Object.keys(input).filter((key) => key === "id");
    return {
      lines: [
        `kb_delete takes exactly one of ids: ["..."] (the ids of the entities to delete) or relationships: [{type, from, to}], not both and not neither.${unread.length === 0 ? "" : " id is not read, and Kibi does not guess what to delete from it: send the ids of the entities as ids."}`,
      ],
      hidden: errors.filter(isChoiceError),
    };
  },
};
