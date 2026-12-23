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

/** Who kb_record lets a caller name as saidBy. */
const SAID_BY = ["user", "maintainer", "agent"];

/** The origin kind kb_record stores for `saidBy`. */
function kindOf(saidBy: unknown): string {
  return saidBy === "agent" ? "agent" : "human";
}

/**
 * restsOn, kb_record's name for it, is kb_supersede's rests_on, and its saidBy
 * and quote are origin.kind and origin.ref, as kb_record stores them;
 * plannedFacts are read as kb_upsert reads them. Nothing about the origin is
 * read from anything the caller did not say.
 */
export function normalizeSupersedeInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  readForms(reading, ["rests_on"], [{ path: ["restsOn"] }]);
  const { saidBy, quote } = raw;
  if (SAID_BY.includes(saidBy as string))
    readForms(reading, ["origin", "kind"], [{ path: ["saidBy"], as: kindOf }]);
  if (typeof quote === "string" && quote !== "")
    readForms(reading, ["origin", "ref"], [{ path: ["quote"] }]);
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
