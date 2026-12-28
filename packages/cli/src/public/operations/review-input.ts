import type { ErrorObject } from "ajv";

import {
  type Reading,
  normalizedOf,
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
  "side",
  "rollback",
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
 * refused. One that only some reviews carry says nothing about the others,
 * but still has to agree with the call's.
 */
function readReviewStaged(reading: Reading): void {
  const { reviews, staged } = reading.input;
  if (!Array.isArray(reviews)) return;
  const carried = reviews.flatMap((review: unknown, index) =>
    typeof (review as { staged?: unknown } | null)?.staged === "boolean"
      ? [{ path: ["reviews", String(index), "staged"] }]
      : [],
  );
  if (typeof staged !== "boolean" && carried.length < reviews.length) return;
  readForms(reading, ["staged"], carried);
}

/** The other names of a review's field: kb_record's, and a file's path. */
const OTHER_NAMES: Readonly<Record<string, readonly string[]>> = {
  sourceFile: ["file", "path"],
  testId: ["test"],
};

/** Read each field of the review at `at` from every place `beside` it names. */
function readReviewFields(
  reading: Reading,
  at: readonly string[],
  fields: readonly string[],
  beside: readonly (readonly string[])[],
): void {
  for (const field of fields) {
    const names = [field, ...(OTHER_NAMES[field] ?? [])];
    readForms(
      reading,
      [...at, field],
      [
        ...beside.flatMap((from) =>
          names.map((name) => ({ path: [...from, name] })),
        ),
        ...names.slice(1).map((name) => ({ path: [...at, name] })),
      ],
    );
  }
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
  const beside = Object.hasOwn(input, "reviews");
  const namesReview = NAMES_A_REVIEW.some((field) =>
    [field, ...(OTHER_NAMES[field] ?? [])].some((name) =>
      Object.hasOwn(input, name),
    ),
  );
  if (!beside && namesReview) input.reviews = [{}];
  // Read straight into the one review, so a difference is settled there.
  if (isOneReview(input.reviews)) {
    readReviewFields(reading, ["reviews", "0"], REVIEW_FIELDS, [[]]);
    if (!beside) sayFlatReview(reading);
    return normalizedOf(reading);
  }
  if (Array.isArray(input.reviews))
    for (const index of input.reviews.keys())
      readReviewFields(
        reading,
        ["reviews", String(index)],
        Object.keys(OTHER_NAMES),
        [],
      );
  // Beside several reviews the flat fields have nowhere to go, so the retry
  // leaves them out, whatever their names say among themselves.
  const before = reading.conflicts.length;
  readReviewFields(reading, [], Object.keys(OTHER_NAMES), []);
  const flat = REVIEW_FIELDS.filter((field) => Object.hasOwn(input, field));
  if (!beside || flat.length === 0) return normalizedOf(reading);
  for (const [index, conflict] of reading.conflicts.entries())
    if (index >= before) reading.conflicts[index] = { ...conflict, keep: true };
  const review = Object.fromEntries(flat.map((field) => [field, input[field]]));
  for (const field of flat) delete input[field];
  // The retry keeps the reviews sent; with none to keep it asks for one.
  const kept = Array.isArray(input.reviews) && input.reviews.length > 0;
  reading.conflicts.push({
    path: ["reviews"],
    ...(kept ? { keep: true } : { shape: [review] }),
    message: `reviews and a flat review (${flat.join(", ")}) do not say the same: send reviews once. Given: reviews = ${shownValue(input.reviews, ["reviews"])}; ${flat.map((field) => `${field} = ${shownValue(review[field], [field])}`).join("; ")}.${kept ? ` Move into reviews what you meant: sending reviews alone leaves out the flat ${flat.join(", ")}.` : ""}`,
  });
  return normalizedOf(reading);
}

/** Say the fields of a flat review were read, once rather than one by one. */
function sayFlatReview({ input, applied }: Reading): void {
  const fields = Object.keys((input.reviews as object[])[0] as object);
  const each = new Set(
    fields.map((field) => `${field} read as reviews[0].${field}`),
  );
  const rest = applied.filter((line) => !each.has(line));
  const read = REVIEW_FIELDS.filter((field) => fields.includes(field));
  applied.splice(
    0,
    applied.length,
    ...rest,
    `${read.join(", ")} read as reviews: [{...}]`,
  );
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
