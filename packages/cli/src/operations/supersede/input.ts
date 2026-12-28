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
import { readPlannedFacts } from "../mutation/upsert-input.js";

/**
 * The other names Kibi's writes give a field of this call: restsOn is
 * rests_on, rationale is why, drops_reason is dropsReason, semantic_text is
 * statement, and saidBy and quote are origin.kind and origin.ref, as kb_record
 * stores them; plannedFacts are read as kb_upsert reads them.
 */
export function normalizeSupersedeInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  readForms(reading, ["rests_on"], [{ path: ["restsOn"] }]);
  readForms(reading, ["why"], [{ path: ["rationale"] }]);
  readForms(reading, ["dropsReason"], [{ path: ["drops_reason"] }]);
  readForms(reading, ["statement"], [{ path: ["semantic_text"] }]);
  // As in kb_record: who said it and their words, and never an approval.
  const { saidBy, quote } = reading.input;
  if (["user", "maintainer", "agent"].includes(saidBy as string))
    readForms(
      reading,
      ["origin", "kind"],
      [{ path: ["saidBy"], as: (by) => (by === "agent" ? "agent" : "human") }],
    );
  if (typeof quote === "string" && quote !== "")
    readForms(reading, ["origin", "ref"], [{ path: ["quote"] }]);
  readPlannedFacts(reading);
  leaveOutDerivedRowFields(reading, ["keep"]);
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
