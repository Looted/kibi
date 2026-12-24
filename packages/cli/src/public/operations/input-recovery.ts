import type { ErrorObject } from "ajv";

/**
 * What an operation does to input its schema would refuse, so a refused call
 * costs the agent one round trip instead of several:
 *
 * - `normalize` rewrites input that says the right thing in another shape
 *   (a path string for a `{file}` entry) into the canonical input, before it
 *   is validated and again before the operation runs. The advertised schema
 *   stays the canonical one.
 * - A refusal carries a {@link RetryAction}: the caller's input with every
 *   fix Kibi can make itself applied and a named placeholder for each value
 *   only the caller can supply (the person's words, a reason).
 */

/** A ready call the caller sends again once it has filled the placeholders. */
export type RetryAction = Readonly<{
  operation: string;
  input: Readonly<Record<string, unknown>>;
  reason: string;
  /**
   * Sending it unchanged is not all the caller has to do: it leaves something
   * to fix or to judge first.
   */
  partial?: boolean;
}>;

/** Canonical input, and what was rewritten to get there. */
export type NormalizedInput = Readonly<{
  input: Record<string, unknown>;
  /** One line per rewrite, empty when the input was canonical. */
  applied: readonly string[];
  /**
   * Fields given in more than one form. The input is refused: Kibi never
   * picks or merges one.
   */
  conflicts?: readonly FormConflict[];
  /** Values the rewrite left out of `input` that no line of `applied` shows. */
  discarded?: Readonly<Record<string, unknown>>;
}>;

/** One field given in more than one form. */
export type FormConflict = Readonly<{
  /** Where the canonical field sits in `input`. */
  path: readonly string[];
  /** Names every form given, with its value. */
  message: string;
  /** The retry keeps the canonical value as it is. */
  keep?: boolean;
  /** The value whose shape the retry's placeholder takes, when not the held one. */
  shape?: unknown;
}>;

/** What a refusal for a field given in more than one form is counted as. */
export const INPUT_GIVEN_TWICE = "input_given_twice";

export type InputRecovery = Readonly<{
  normalize?: (input: Record<string, unknown>) => NormalizedInput;
  /**
   * Corrects the retry input {@link retryFromSchemaErrors} built where the
   * operation knows a better fix than its plain placeholder.
   */
  refineRetry?: (retry: Record<string, unknown>) => Record<string, unknown>;
  /** Placeholder text by field name, for a required field the caller left out. */
  placeholders?: Readonly<Record<string, string>>;
  /**
   * Says in the operation's own words what the schema errors mean. `hidden`
   * lists the errors its lines replace.
   */
  explain?: (
    input: Readonly<Record<string, unknown>>,
    errors: readonly ErrorObject[],
  ) => Readonly<{ lines: readonly string[]; hidden?: readonly ErrorObject[] }>;
  /** A refusal offers no retry: a guessed one could change the wrong thing. */
  noRetry?: boolean;
}>;

/** A retry larger than this is left out: the message already says what to fix. */
export const RETRY_MAX_CHARS = 2000;

/** The placeholder for a value only the caller can supply. */
export function placeholder(what: string): string {
  return `<${what}>`;
}

/** The retry for `operation`, or undefined when it would be too large. */
export function retryAction(
  operation: string,
  input: Readonly<Record<string, unknown>>,
  reason: string,
  partial = false,
): RetryAction | undefined {
  if (JSON.stringify(input).length > RETRY_MAX_CHARS) return undefined;
  return { operation, input, reason, ...(partial ? { partial } : {}) };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function segmentsOf(pointer: string): string[] {
  return pointer
    .split("/")
    .slice(1)
    .map((segment) => segment.replaceAll("~1", "/").replaceAll("~0", "~"));
}

/** The container holding the value at `segments`, or undefined. */
function containerOf(
  root: unknown,
  segments: readonly string[],
): Record<string, unknown> | undefined {
  let node: unknown = root;
  for (const segment of segments) {
    node = (node as Record<string, unknown> | undefined)?.[segment];
  }
  return isRecord(node) ? node : undefined;
}

/**
 * The retry input for input the schema refused: unknown fields removed,
 * each missing required field present as a placeholder, and a value outside
 * an allowed list replaced by a placeholder naming the allowed values, and a
 * string that is empty or of the wrong form replaced by a placeholder. A
 * failure of another kind (a wrong type) is left for the caller. Undefined
 * when nothing could be fixed or filled.
 */
export function retryFromSchemaErrors(
  input: Readonly<Record<string, unknown>>,
  errors: readonly ErrorObject[],
  placeholders: Readonly<Record<string, string>> = {},
): Record<string, unknown> | undefined {
  const retry = clone(input);
  let changed = false;
  for (const error of errors) {
    const params = error.params as Record<string, unknown>;
    const where = segmentsOf(error.instancePath);
    if (error.keyword === "additionalProperties") {
      const node = containerOf(retry, where);
      const name = params.additionalProperty as string;
      if (node !== undefined && name in node) {
        delete node[name];
        changed = true;
      }
    } else if (error.keyword === "required") {
      const node = containerOf(retry, where);
      const name = params.missingProperty as string;
      if (node !== undefined && !(name in node)) {
        node[name] = placeholder(placeholders[name] ?? name);
        changed = true;
      }
    } else if (error.keyword === "minLength" || error.keyword === "pattern") {
      // A value too short or of the wrong form is the caller's to give.
      const field = where.at(-1);
      const node = containerOf(retry, where.slice(0, -1));
      if (field !== undefined && node !== undefined) {
        node[field] = placeholder(placeholders[field] ?? field);
        changed = true;
      }
    } else if (error.keyword === "enum") {
      const field = where.at(-1);
      const node = containerOf(retry, where.slice(0, -1));
      const allowed = (params.allowedValues as readonly unknown[]).join(", ");
      if (field !== undefined && node !== undefined) {
        node[field] = placeholder(`one of ${allowed}`);
        changed = true;
      }
    }
  }
  return changed ? retry : undefined;
}

/** What the reason of a retry says about its placeholders. */
export const RETRY_REASON =
  "The same input with Kibi's fixes applied; replace each <placeholder> with the real value (never invent one only the person can give) and send it again.";
