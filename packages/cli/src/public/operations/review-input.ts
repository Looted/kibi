import { isDeepStrictEqual } from "node:util";
import type { ErrorObject } from "ajv";

import {
  normalizedOf,
  readCodeFile,
  readingOf,
  shownValue,
} from "./input-forms.js";
import type { InputRecovery, NormalizedInput } from "./input-recovery.js";

/** The fields of one entry of `reviews`. */
const REVIEW_FIELDS = [
  "requirementId",
  "sourceFile",
  "symbol",
  "verdict",
  "note",
  "requestQuote",
  "conflictQuestion",
  "statementVersion",
  "testId",
] as const;

/** A call that holds one of these beside no `reviews` is one flat review. */
const NAMES_A_REVIEW = ["requirementId", "sourceFile", "symbol", "verdict"];

/** `reviews` is one review that holds each of these fields with this value. */
function saidByTheOneReview(
  reviews: unknown,
  flat: Readonly<Record<string, unknown>>,
): boolean {
  if (!Array.isArray(reviews) || reviews.length !== 1) return false;
  // Anything that is no object holds none of the fields, null included.
  const only = Object(reviews[0]) as Record<string, unknown>;
  return Object.entries(flat).every(
    ([field, value]) =>
      Object.hasOwn(only, field) && isDeepStrictEqual(only[field], value),
  );
}

/**
 * One review written flat, its fields beside `dryRun` and `staged`, read as
 * `reviews: [that]`. The entry is validated as any other. Beside a `reviews`
 * of one review, flat fields that repeat some of its fields with equal values
 * are dropped; beside any other `reviews` they are refused, naming both.
 */
export function normalizeReviewInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  const { input } = reading;
  // A code location's file goes by the same names here as in the writes.
  readCodeFile(reading, [], "sourceFile");
  if (Array.isArray(input.reviews))
    for (const index of input.reviews.keys())
      readCodeFile(reading, ["reviews", String(index)], "sourceFile");
  const flat = REVIEW_FIELDS.filter((field) => Object.hasOwn(input, field));
  const beside = Object.hasOwn(input, "reviews");
  const read = beside
    ? flat.length > 0
    : flat.some((field) => NAMES_A_REVIEW.includes(field));
  if (!read) return normalizedOf(reading);
  const review = Object.fromEntries(flat.map((field) => [field, input[field]]));
  for (const field of flat) delete input[field];
  if (!beside) {
    input.reviews = [review];
    reading.applied.push(`${flat.join(", ")} read as reviews: [{...}]`);
  } else if (saidByTheOneReview(input.reviews, review)) {
    reading.applied.push(`${flat.join(", ")} dropped: reviews says it`);
  } else {
    // The retry keeps the reviews sent; with none to keep it asks for one.
    const kept = Array.isArray(input.reviews) && input.reviews.length > 0;
    reading.conflicts.push({
      path: ["reviews"],
      ...(kept ? { keep: true } : { shape: [review] }),
      message: `reviews and a flat review (${flat.join(", ")}) do not say the same: send reviews once. Given: reviews = ${shownValue(JSON.stringify(input.reviews))}; ${flat.map((field) => `${field} = ${shownValue(JSON.stringify(review[field]))}`).join("; ")}.${kept ? ` The retry keeps reviews and leaves out the flat ${flat.join(", ")}.` : ""}`,
    });
  }
  return normalizedOf(reading);
}

/** Where the person's words go when a review is given an approval field. */
const APPROVAL_FIELDS = [
  "approval_ref",
  "approved_by",
  "approvalRef",
  "approvedBy",
];

function approvalFieldOf(error: ErrorObject): string | undefined {
  if (error.keyword !== "additionalProperties") return undefined;
  const name = (error.params as { additionalProperty: string })
    .additionalProperty;
  return APPROVAL_FIELDS.includes(name) ? name : undefined;
}

export const reviewInputRecovery: InputRecovery = {
  normalize: normalizeReviewInput,
  explain: (_input, errors) => {
    const named = [
      ...new Set(
        errors.map(approvalFieldOf).filter((name) => name !== undefined),
      ),
    ];
    return {
      lines:
        named.length === 0
          ? []
          : [
              `A review takes no ${named.join(" or ")}: a receipt is your judgment and records no approval. The person's own words that the requirement holds go in requestQuote, which a holds verdict needs.`,
            ],
    };
  },
};
