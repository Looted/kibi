import { isDeepStrictEqual } from "node:util";
import type { ErrorObject } from "ajv";

import { normalizedOf, readingOf } from "./input-forms.js";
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

/**
 * One review written flat, its fields beside `dryRun` and `staged`, read as
 * `reviews: [that]`. The entry is validated as any other. Flat fields beside
 * a `reviews` that holds that one review are dropped; beside any other
 * `reviews` they are refused, naming both.
 */
export function normalizeReviewInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  const { input } = reading;
  const flat = REVIEW_FIELDS.filter((field) => Object.hasOwn(input, field));
  if (!flat.some((field) => NAMES_A_REVIEW.includes(field)))
    return normalizedOf(reading);
  const review = Object.fromEntries(flat.map((field) => [field, input[field]]));
  for (const field of flat) delete input[field];
  if (!Object.hasOwn(input, "reviews")) {
    input.reviews = [review];
    reading.applied.push(`${flat.join(", ")} read as reviews: [{...}]`);
  } else if (isDeepStrictEqual(input.reviews, [review])) {
    reading.applied.push(`${flat.join(", ")} dropped: reviews says it`);
  } else {
    reading.conflicts.push({
      path: ["reviews"],
      message: `reviews and a flat review (${flat.join(", ")}) name the same field with different values: send reviews once. Given: reviews = ${JSON.stringify(input.reviews)}; ${flat.map((field) => `${field} = ${JSON.stringify(review[field])}`).join("; ")}.`,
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
