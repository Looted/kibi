import type { ErrorObject } from "ajv";

import {
  REVIEW_PLACEHOLDERS,
  acceptedReviews,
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
  // Every review the workspace judged, refused by the schema or not.
  const judged = [...accepted.reviews].sort(([left], [right]) => left - right);
  const taken = judged.map(([index, offered]) =>
    offered.sibling
      ? `reviews[${index}]: ${offered.refusal}`
      : offered.verdicts.length === 0
        ? `reviews[${index}]: there is nothing to send now, so the retry leaves it out. ${offered.refusal}`
        : offered.asked
          ? `reviews[${index}].verdict: Kibi takes ${offered.verdicts.join(", ")} for this review.`
          : `reviews[${index}]: the retry sends ${offered.verdicts.join(" or ")} for this review. ${offered.refusal ?? ""}`.trimEnd(),
  );
  const tooLarge =
    built !== undefined &&
    JSON.stringify(redactedInput(withAccepted(built, accepted))).length >
      RETRY_MAX_CHARS;
  const instead = tooLarge
    ? refused.flatMap((index) => {
        const next = narrowed(
          (built.reviews as unknown[])[index],
          accepted.reviews.get(index),
        );
        return next === undefined
          ? []
          : [`Review ${index + 1}, send instead: ${sendInstead(next, built)}`];
      })
    : [];
  return {
    lines: [
      ...(said?.lines ?? []),
      ...unfilled,
      ...taken,
      ...(accepted.shown === undefined ? [] : [accepted.shown]),
      ...instead,
    ],
  };
}

/** What the workspace says of the reviews of a refused call. */
type Accepted = Awaited<ReturnType<typeof acceptedReviews>>;

type AcceptedReview = NonNullable<ReturnType<Accepted["reviews"]["get"]>>;

/** Nothing judged: the refusal stands as the schema gives it. */
const UNJUDGED: Accepted = { reviews: new Map(), shown: undefined };

/** A verdict Kibi asks for: missing, or not one of the schema's. */
const ASKS_VERDICT = /^<(?:one of [^<>]*|verdict)>$/u;

/**
 * A retried review as the workspace judged it: an asked verdict narrowed to
 * those taken for it, and undefined where none is.
 */
function narrowed(
  review: unknown,
  offered: AcceptedReview | undefined,
): unknown {
  if (offered === undefined) return review;
  const { verdicts, asked } = offered;
  if (verdicts.length === 0) return undefined;
  const { verdict, statementVersion } = offered.review as Record<
    string,
    unknown
  >;
  return {
    ...(review as object),
    ...(asked ? {} : (offered.review as object)),
    ...(statementVersion === undefined ? {} : { statementVersion }),
    verdict: asked
      ? `<one of ${verdicts.join(", ")}>`
      : verdicts.length === 1
        ? verdicts[0]
        : verdict,
  };
}

/** The retry with each of its reviews narrowed, or left out. */
function withAccepted(
  retry: Record<string, unknown>,
  accepted: Accepted,
): Record<string, unknown> {
  if (accepted.reviews.size === 0) return retry;
  return {
    ...retry,
    reviews: (retry.reviews as unknown[]).flatMap(
      (review, index) => narrowed(review, accepted.reviews.get(index)) ?? [],
    ),
  };
}

/** The recovery of a refused call, given the verdicts its workspace takes. */
function reviewRecovery(accepted: Accepted, sent = 0): InputRecovery {
  const dropped = [...accepted.reviews.values()].filter(
    ({ verdicts }) => verdicts.length === 0,
  ).length;
  const left = dropped === 0 ? undefined : sent - dropped;
  return {
    ...reviewInputRecovery,
    placeholders: REVIEW_PLACEHOLDERS,
    explain: (input, errors) =>
      explainReviews(input, errors, businessInputSchema, accepted),
    refineRetry: (retry) => withAccepted(retry, accepted),
    // With every review left out there is nothing to send.
    ...(left === 0 ? { noRetry: true } : {}),
  };
}

/** Reads the verdicts taken for each review that asks for one. */
async function informedRecovery(
  input: Readonly<Record<string, unknown>>,
  workspaceRoot: string,
): Promise<InputRecovery> {
  const sent = normalizeReviewInput({ ...input }).input;
  const reviews = Array.isArray(sent.reviews) ? sent.reviews : [];
  // Where the workspace cannot be read, the refusal stands as it was.
  const accepted = await acceptedReviews(
    workspaceRoot,
    reviews.map(Object),
    sent.staged === true,
  ).catch(() => UNJUDGED);
  return reviewRecovery(accepted, reviews.length);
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
    ...reviewRecovery(UNJUDGED),
    informed: informedRecovery,
  },
  businessInputSchema,
  requiresProlog: false,
  effects: ["workspace-read", "workspace-write"],
  kbEffect: "writes-kb",
  execute: executeReviewFirmEdit,
} as const satisfies AnyOperationSpec;
