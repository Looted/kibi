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

import { readFileSync } from "node:fs";
import path from "node:path";
import { KbRejection } from "../../cli-errors.js";
import { carriesFirmness } from "../../decision-firmness.js";
import { requirementSemanticText } from "../../extractors/markdown.js";
import {
  type DecisionDocument,
  firmEditGuidance,
  unapprovedFirmEdit,
} from "../../firm-decision-edit.js";
import {
  isCurrentAuthoredEntity,
  readAuthoredEntity,
} from "../../public/operations/entity-context.js";
import {
  placeholder,
  retryAction,
} from "../../public/operations/input-recovery.js";
import type { RetryAction } from "../../public/operations/input-recovery.js";
import type { StoredEntityLookup } from "./stored-entity.js";
import type { UpsertInput } from "./types.js";

function readStoredDocument(
  workspaceRoot: string,
  stored: Readonly<Record<string, unknown>>,
): DecisionDocument | undefined {
  const source = stored.source;
  if (typeof source !== "string" || !source.endsWith(".md")) return undefined;
  let content: string;
  try {
    content = readFileSync(path.resolve(workspaceRoot, source), "utf8");
  } catch {
    return undefined;
  }
  const authored = readAuthoredEntity(content, source);
  if (authored === null) return undefined;
  return {
    type: authored.type,
    data: authored.data,
    body: authored.body,
  };
}

/**
 * Refuse an upsert that changes a current firm requirement's or ADR's claim
 * in place unless it cites new human words for the change. The decision is
 * judged as authored before the write, so dropping its firmness or origin in
 * the same write does not make it editable.
 */
export async function assertFirmDecisionUnchanged(
  input: UpsertInput,
  workspaceRoot: string,
  lookup: StoredEntityLookup,
): Promise<void> {
  if (!carriesFirmness(input.type)) return;
  const stored = await lookup.entity();
  if (stored === undefined || stored === null) return;
  const authored = readStoredDocument(workspaceRoot, stored);
  const before: DecisionDocument = authored ?? {
    type: input.type,
    data: stored,
    // rationale: without an authored document the edit keeps this same body
    // on both sides of the comparison, so its default value is never compared.
    // Stryker disable next-line StringLiteral
    body: input.document?.body ?? "",
  };
  const after: DecisionDocument = {
    type: input.type,
    data: { ...before.data, ...input.properties },
    body: input.document?.body ?? before.body,
  };
  // A decision retired before and after the write is not guarded; retiring
  // a firm one, or bringing it back, is a change of its claim.
  const current = (document: DecisionDocument) =>
    isCurrentAuthoredEntity(
      // rationale: with an empty superseded set only data.status decides
      // currency, so the path placeholder is never read.
      // Stryker disable next-line StringLiteral
      { id: input.id, path: "", ...document, data: { ...document.data } },
      new Set(),
    );
  if (!current(before) && !current(after)) return;
  const changed = unapprovedFirmEdit(before, after);
  if (changed.length === 0) return;
  const retry = changed.includes("statement")
    ? (() => {
        const semanticText = input.properties?.semantic_text;
        const proposed =
          typeof semanticText === "string" && semanticText.trim() !== ""
            ? semanticText.trim()
            : typeof input.document?.body === "string"
              ? requirementSemanticText(input.document.body)
              : "";
        return retryAction(
          "kb_supersede",
          {
            from: input.id,
            to: placeholder("REQ-new-id"),
            statement:
              proposed !== ""
                ? proposed
                : placeholder("new requirement statement"),
            why: placeholder("why the prior rule no longer holds"),
            origin: {
              kind: "human",
              ref: placeholder("quote from the user's request"),
            },
          },
          "Not ready to send: only call kb_supersede when the person already gave words for the new rule (replace each <placeholder> with real values; never invent their words). Without their words, do not stop: leave this requirement unchanged and record your proposed change with 'kibi signoff --assume -' (kind \"supersede\").",
        );
      })()
    : undefined;
  const message = `Entity validation failed: ${input.id} is a firm decision, so kb_upsert does not change its ${changed.join(", ")} in place. ${firmEditGuidance(input.type)}.`;
  const leftOut = retry === undefined ? [] : leftOutOfSupersede(input, retry);
  throw new KbRejection(
    "FIRM_DECISION_LOCKED",
    leftOut.length === 0
      ? message
      : `${message} The kb_supersede retry carries only the new statement; it leaves out ${leftOut.join(", ")}, which you sent: write them to the new requirement after superseding.`,
    [],
    // Nothing is left out when there is no retry.
    leftOut.length === 0
      ? retry
      : {
          ...(retry as RetryAction),
          reason: `${(retry as RetryAction).reason} It leaves out ${leftOut.join(", ")}.`,
        },
  );
}

/** Upsert fields the supersede retry carries or that only steer the call. */
const CARRIED_OR_CONTROL_FIELDS = new Set([
  "type",
  "id",
  "properties",
  "document",
  "dryRun",
]);

/**
 * The fields of a refused upsert that its kb_supersede retry does not carry:
 * the retry keeps the id (as `from`) and the new statement, so every other
 * property, a body holding more than the statement, and each relationship
 * are named rather than silently dropped.
 */
function leftOutOfSupersede(input: UpsertInput, retry: RetryAction): string[] {
  // The retry's statement is trimmed or is a placeholder.
  const statement = (retry.input as { statement?: unknown }).statement;
  const body = input.document?.body;
  return [
    ...Object.keys(input.properties ?? {})
      .filter((key) => key !== "semantic_text")
      .map((key) => `properties.${key}`),
    ...(typeof body === "string" &&
    body.trim() !== "" &&
    body.trim() !== statement
      ? ["document.body"]
      : []),
    // relationships, implementedBy, plannedFacts and any other field sent
    ...Object.entries(input)
      .filter(
        ([key, value]) =>
          !CARRIED_OR_CONTROL_FIELDS.has(key) &&
          value !== undefined &&
          !(Array.isArray(value) && value.length === 0),
      )
      .map(([key]) => key),
  ];
}
