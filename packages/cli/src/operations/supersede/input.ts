import {
  normalizedOf,
  readForms,
  readingOf,
} from "../../public/operations/input-forms.js";
import type {
  InputRecovery,
  NormalizedInput,
} from "../../public/operations/input-recovery.js";

/** restsOn, kb_record's name for it, is kb_supersede's rests_on. */
export function normalizeSupersedeInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  readForms(reading, ["rests_on"], [{ path: ["restsOn"] }]);
  return normalizedOf(reading);
}

export const supersedeInputRecovery: InputRecovery = {
  normalize: normalizeSupersedeInput,
  noRetry: true,
};
