import type { ErrorObject } from "ajv";

import {
  type Reading,
  normalizedOf,
  readCodeFile,
  readForms,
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

/** `reviews` holds one review, so a flat field has one place to be read. */
function isOneReview(reviews: unknown): boolean {
  if (!Array.isArray(reviews) || reviews.length !== 1) return false;
  const only: unknown = reviews[0];
  return only !== null && typeof only === "object" && !Array.isArray(only);
}

/**
 * `staged` is the call's: written inside every review it is read as the
 * call's own. Reviews that disagree, or a call that says otherwise, are
 * refused. One that only some reviews carry says nothing about the others.
 */
function readReviewStaged(reading: Reading): void {
  const { reviews } = reading.input;
  if (
    !Array.isArray(reviews) ||
    !reviews.every(
      (review: unknown) =>
        typeof (review as { staged?: unknown } | null)?.staged === "boolean",
    )
  )
    return;
  readForms(
    reading,
    ["staged"],
    reviews.map((_review, index) => ({
      path: ["reviews", String(index), "staged"],
    })),
  );
}

/**
 * One review written flat, its fields beside `dryRun` and `staged`, read as
 * `reviews: [that]`. The entry is validated as any other. Beside a `reviews`
 * of one review, each flat field is that review's field: a value the review
 * lacks is read into it, an equal one is dropped and a differing one is
 * refused. Beside any other `reviews` flat fields are refused, naming both.
 */
export function normalizeReviewInput(
  raw: Readonly<Record<string, unknown>>,
): NormalizedInput {
  const reading = readingOf(raw);
  const { input } = reading;
  readReviewStaged(reading);
  // A code location's file goes by the same names here as in the writes.
  readCodeFile(reading, [], "sourceFile");
  // A flat file given under two names that differ, to be placed in its review.
  const flatConflicts = reading.conflicts.length;
  // kb_record's test is a review's testId.
  readForms(reading, ["testId"], [{ path: ["test"] }]);
  if (Array.isArray(input.reviews))
    for (const index of input.reviews.keys()) {
      const at = ["reviews", String(index)];
      readCodeFile(reading, at, "sourceFile");
      readForms(reading, [...at, "testId"], [{ path: [...at, "test"] }]);
    }
  const flat = REVIEW_FIELDS.filter((field) => Object.hasOwn(input, field));
  const beside = Object.hasOwn(input, "reviews");
  const read = beside
    ? flat.length > 0
    : flat.some((field) => NAMES_A_REVIEW.includes(field));
  if (!read) return normalizedOf(reading);
  // The retry asks for it where the review is written: in the one review, or
  // nowhere beside several, which leaves the flat fields out.
  const oneReview = isOneReview(input.reviews) || !beside;
  for (const [index, conflict] of reading.conflicts
    .slice(0, flatConflicts)
    .entries())
    reading.conflicts[index] = oneReview
      ? { ...conflict, path: ["reviews", "0", ...conflict.path] }
      : { ...conflict, keep: true };
  if (isOneReview(input.reviews)) {
    for (const field of flat)
      readForms(reading, ["reviews", "0", field], [{ path: [field] }]);
    return normalizedOf(reading);
  }
  const review = Object.fromEntries(flat.map((field) => [field, input[field]]));
  for (const field of flat) delete input[field];
  if (!beside) {
    input.reviews = [review];
    reading.applied.push(`${flat.join(", ")} read as reviews: [{...}]`);
  } else {
    // The retry keeps the reviews sent; with none to keep it asks for one.
    const kept = Array.isArray(input.reviews) && input.reviews.length > 0;
    reading.conflicts.push({
      path: ["reviews"],
      ...(kept ? { keep: true } : { shape: [review] }),
      message: `reviews and a flat review (${flat.join(", ")}) do not say the same: send reviews once. Given: reviews = ${shownValue(JSON.stringify(input.reviews))}; ${flat.map((field) => `${field} = ${shownValue(JSON.stringify(review[field]))}`).join("; ")}.${kept ? ` Move into reviews what you meant: sending reviews alone leaves out the flat ${flat.join(", ")}.` : ""}`,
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
