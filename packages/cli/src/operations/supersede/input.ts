import {
  normalizedOf,
  readForms,
  readingOf,
} from "../../public/operations/input-forms.js";
import type {
  InputRecovery,
  NormalizedInput,
} from "../../public/operations/input-recovery.js";
import { readPlannedFacts } from "../mutation/upsert-input.js";

/**
 * restsOn, kb_record's name for it, is kb_supersede's rests_on; plannedFacts
 * are read as kb_upsert reads them.
 */
export function normalizeSupersedeInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  readForms(reading, ["rests_on"], [{ path: ["restsOn"] }]);
  readPlannedFacts(reading);
  const rows = reading.input.keep;
  if (Array.isArray(rows))
    // A row that names its source: target is the manifests' name for to.
    for (const [index, row] of rows.entries())
      if (typeof (row as { from?: unknown } | null)?.from === "string") {
        const at = ["keep", String(index)];
        readForms(reading, [...at, "to"], [{ path: [...at, "target"] }]);
      }
  return normalizedOf(reading);
}

export const supersedeInputRecovery: InputRecovery = {
  normalize: normalizeSupersedeInput,
  noRetry: true,
};
