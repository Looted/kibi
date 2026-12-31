import type { ErrorObject } from "ajv";

import {
  REVIEW_PLACEHOLDERS,
  executeReviewFirmEdit,
  sendInstead,
  unfilledFields,
} from "../firm-edit-review.js";
import {
  RETRY_MAX_CHARS,
  redactedInput,
  retryFromSchemaErrors,
} from "../input-recovery.js";
import { reviewInputRecovery } from "../review-input.js";
import type { AnyOperationSpec } from "../types.js";

export const REVIEW_FIRM_EDIT_DESCRIPTION =
  "keeps, changes (conflictQuestion: assumption), contradicted, assumption (side; conflictQuestion), holds (confirms those; requestQuote); keeps/contradicted need statementVersion. sibling_holds (testId), sibling_not_applicable.";

const REVIEW_PATH = /^\/reviews\/(\d+)(?:\/|$)/u;

/**
 * What the schema refusal of a call adds: each field of a refused review that
 * still holds a placeholder, and, where the retry of the whole call is too
 * large to be offered, each refused review's own review to send.
 */
function explainReviews(
  input: Readonly<Record<string, unknown>>,
  errors: readonly ErrorObject[],
  schema: object,
): { lines: string[] } {
  const said = reviewInputRecovery.explain?.(input, errors);
  const refused = [
    ...new Set(
      errors.flatMap((error) => {
        const at = REVIEW_PATH.exec(error.instancePath)?.[1];
        return at === undefined ? [] : [Number(at)];
      }),
    ),
  ].sort((left, right) => left - right);
  // An error under reviews/<n> means reviews is a list holding it.
  const reviews = input.reviews as readonly unknown[];
  const unfilled = refused.flatMap((index) =>
    unfilledFields(Object(reviews[index])).map(
      (line) => `reviews[${index}].${line}`,
    ),
  );
  const retry = retryFromSchemaErrors(
    input,
    errors,
    REVIEW_PLACEHOLDERS,
    schema,
  );
  const tooLarge =
    retry !== undefined &&
    JSON.stringify(redactedInput(retry)).length > RETRY_MAX_CHARS;
  const instead = tooLarge
    ? refused.map(
        (index) =>
          `Review ${index + 1}, send instead: ${sendInstead((retry.reviews as unknown[])[index], retry)}`,
      )
    : [];
  return { lines: [...(said?.lines ?? []), ...unfilled, ...instead] };
}

const businessInputSchema = {
  type: "object",
  additionalProperties: false,
  required: ["reviews"],
  properties: {
    reviews: {
      type: "array",
      minItems: 1,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["requirementId", "sourceFile", "symbol", "verdict", "note"],
        properties: {
          requirementId: { type: "string", pattern: "^REQ-[A-Za-z0-9._-]+$" },
          sourceFile: {
            type: "string",
            minLength: 1,
          },
          symbol: {
            type: "string",
            minLength: 1,
          },
          verdict: {
            enum: [
              "keeps",
              "changes",
              "contradicted",
              "holds",
              "assumption",
              "sibling_holds",
              "sibling_not_applicable",
            ],
          },
          note: {
            type: "string",
            minLength: 1,
          },
          requestQuote: {
            type: "string",
          },
          conflictQuestion: {
            type: "string",
          },
          statementVersion: {
            type: "string",
          },
          testId: {
            type: "string",
          },
          side: {
            enum: ["keep_code", "make_change"],
          },
          rollback: {
            type: "array",
            items: { type: "string" },
          },
        },
      },
    },
    dryRun: {
      type: "boolean",
    },
    staged: {
      type: "boolean",
    },
  },
} as const;

export const reviewFirmEditSpec = {
  name: "kb_review_firm_edit",
  cliName: "review-firm-edit",
  description: REVIEW_FIRM_EDIT_DESCRIPTION,
  inputRecovery: {
    ...reviewInputRecovery,
    explain: (input, errors) =>
      explainReviews(input, errors, businessInputSchema),
    placeholders: REVIEW_PLACEHOLDERS,
  },
  businessInputSchema,
  requiresProlog: false,
  effects: ["workspace-read", "workspace-write"],
  kbEffect: "writes-kb",
  execute: executeReviewFirmEdit,
} as const satisfies AnyOperationSpec;
