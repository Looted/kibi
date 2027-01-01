import type { ErrorObject } from "ajv";

import {
  REVIEW_PLACEHOLDERS,
  acceptedVerdicts,
  executeReviewFirmEdit,
  sendInstead,
  unfilledFields,
} from "../firm-edit-review.js";
import {
  RETRY_MAX_CHARS,
  redactedInput,
  retryFromSchemaErrors,
} from "../input-recovery.js";
import type { InputRecovery } from "../input-recovery.js";
import { normalizeReviewInput, reviewInputRecovery } from "../review-input.js";
import type { AnyOperationSpec } from "../types.js";

export const REVIEW_FIRM_EDIT_DESCRIPTION =
  "keeps, changes/contradicted (conflictQuestion; changes: assumption), assumption (side; conflictQuestion), holds (confirms those; requestQuote); keeps/contradicted: statementVersion. sibling_holds (testId), sibling_not_applicable.";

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
  accepted: Accepted,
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
  const built = retryFromSchemaErrors(
    input,
    errors,
    REVIEW_PLACEHOLDERS,
    schema,
  );
  const taken = refused.flatMap((index) => {
    const offered = accepted.get(index);
    return offered === undefined
      ? []
      : [
          offered.verdicts.length === 0
            ? `reviews[${index}]: there is nothing to send now, so the retry leaves it out. ${offered.refusal}`
            : `reviews[${index}].verdict: Kibi takes ${offered.verdicts.join(", ")} for this review.`,
        ];
  });
  const tooLarge =
    built !== undefined &&
    JSON.stringify(redactedInput(withAccepted(built, accepted))).length >
      RETRY_MAX_CHARS;
  const instead = tooLarge
    ? refused.flatMap((index) => {
        const next = narrowed(
          (built.reviews as unknown[])[index],
          accepted.get(index),
        );
        return next === undefined
          ? []
          : [`Review ${index + 1}, send instead: ${sendInstead(next, built)}`];
      })
    : [];
  return {
    lines: [...(said?.lines ?? []), ...unfilled, ...taken, ...instead],
  };
}

/** The verdicts Kibi would take for one review. */
type OfferedVerdicts = NonNullable<
  Awaited<ReturnType<typeof acceptedVerdicts>>
>;

/** The verdicts taken for each review whose verdict the schema refused. */
type Accepted = ReadonlyMap<number, OfferedVerdicts>;

/** A verdict Kibi asks for: missing, or not one of the schema's. */
const ASKS_VERDICT = /^<(?:one of [^<>]*|verdict)>$/u;

/**
 * A retried review with an asked verdict narrowed to those taken for it, and
 * undefined where none is.
 */
function narrowed(
  review: unknown,
  offered: OfferedVerdicts | undefined,
): unknown {
  if (offered === undefined) return review;
  const { verdicts } = offered;
  return verdicts.length === 0
    ? undefined
    : { ...(review as object), verdict: `<one of ${verdicts.join(", ")}>` };
}

/** The retry with each of its reviews narrowed, or left out. */
function withAccepted(
  retry: Record<string, unknown>,
  accepted: Accepted,
): Record<string, unknown> {
  if (accepted.size === 0) return retry;
  return {
    ...retry,
    reviews: (retry.reviews as unknown[]).flatMap(
      (review, index) => narrowed(review, accepted.get(index)) ?? [],
    ),
  };
}

/** The recovery of a refused call, given the verdicts its workspace takes. */
function reviewRecovery(accepted: Accepted): InputRecovery {
  return {
    ...reviewInputRecovery,
    placeholders: REVIEW_PLACEHOLDERS,
    explain: (input, errors) =>
      explainReviews(input, errors, businessInputSchema, accepted),
    refineRetry: (retry) => withAccepted(retry, accepted),
    // With every review left out there is nothing to send.
    ...(accepted.size > 0 &&
    [...accepted.values()].every(({ verdicts }) => verdicts.length === 0)
      ? { noRetry: true }
      : {}),
  };
}

/** Reads the verdicts taken for each review that asks for one. */
async function informedRecovery(
  input: Readonly<Record<string, unknown>>,
  workspaceRoot: string,
): Promise<InputRecovery> {
  const sent = normalizeReviewInput({ ...input }).input;
  const reviews = Array.isArray(sent.reviews) ? sent.reviews : [];
  const accepted = new Map<number, OfferedVerdicts>();
  for (const [index, review] of reviews.entries()) {
    const entry = Object(review) as Record<string, unknown>;
    // Where the workspace cannot be read, the refusal stands as it was.
    const offered = await acceptedVerdicts(
      workspaceRoot,
      entry,
      sent.staged === true,
      reviews.map(Object),
    ).catch(() => undefined);
    if (offered !== undefined) accepted.set(index, offered);
  }
  return reviewRecovery(accepted);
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
    ...reviewRecovery(new Map()),
    informed: informedRecovery,
  },
  businessInputSchema,
  requiresProlog: false,
  effects: ["workspace-read", "workspace-write"],
  kbEffect: "writes-kb",
  execute: executeReviewFirmEdit,
} as const satisfies AnyOperationSpec;
