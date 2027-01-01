import type { ErrorObject } from "ajv";
import {
  credentialValueFields,
  credentialValueRefusal,
  redactCredentialValues,
} from "../../credential-values.js";
import {
  withoutCopies,
  withoutFieldSecrets,
  withoutMalformedKeys,
} from "./secret-echo.js";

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
  /** Every form given, with its value: what `message` names. */
  given?: readonly (readonly [readonly string[], unknown])[];
  /** The retry gets no placeholder here: it keeps what stands at `path`. */
  keep?: boolean;
  /** The value whose shape the retry's placeholder takes, when not the held one. */
  shape?: unknown;
}>;

/** What a refusal for a field given in more than one form is counted as. */
export const INPUT_GIVEN_TWICE = "input_given_twice";

export type InputRecovery = Readonly<{
  normalize?: (input: Record<string, unknown>) => NormalizedInput;
  /**
   * A recovery that knows what only the workspace says about the refused
   * input; both routes ask for it before they answer a refusal.
   */
  informed?: (
    input: Readonly<Record<string, unknown>>,
    workspaceRoot: string,
  ) => Promise<InputRecovery>;
  /**
   * Corrects the retry input {@link retryFromSchemaErrors} built where the
   * operation knows a better fix than its plain placeholder.
   */
  refineRetry?: (retry: Record<string, unknown>) => Record<string, unknown>;
  /**
   * What the caller still has to correct in values the retry keeps as sent,
   * so that its reason marks it not ready.
   */
  correction?: (input: Readonly<Record<string, unknown>>) => string | undefined;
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

/**
 * An input to send again, as Kibi prints it: <redacted> stands for each value
 * it reads as a secret, also one secret only by the name of its field, and a
 * placeholder for a fact key that is not shaped like one.
 */
export function redactedInput(input: unknown): unknown {
  const mark = placeholder("redacted");
  const read = redactCredentialValues(
    withoutFieldSecrets(input, mark),
    mark,
    "values",
  );
  return withoutMalformedKeys(withoutCopies(read, input));
}

/** The retry for `operation`, or undefined when it would be too large. */
export function retryAction(
  operation: string,
  input: Readonly<Record<string, unknown>>,
  reason: string,
): RetryAction | undefined {
  // A retry repeats its input, so a secret value in it becomes a placeholder.
  const sent = redactedInput(input) as Record<string, unknown>;
  return JSON.stringify(sent).length > RETRY_MAX_CHARS
    ? undefined
    : { operation, input: sent, reason };
}

/**
 * Refuse a call whose prose holds a secret value, with the same call to send
 * again once the value is out of it. `scanned` narrows what is judged.
 */
export function assertCallHoldsNoSecret(
  operation: string,
  input: Readonly<Record<string, unknown>>,
  scanned: unknown = input,
): void {
  const fields = credentialValueFields(scanned);
  if (fields.length > 0)
    throw credentialValueRefusal(
      fields,
      retryAction(operation, input, RETRY_REASON),
    );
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

/** `name` in snake_case, so both cases of one field read alike. */
function snakeName(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1_$2").toLowerCase();
}

/** How many single-letter edits turn `from` into `to`. */
function editDistance(from: string, to: string): number {
  let row = Array.from({ length: to.length + 1 }, (_, index) => index);
  for (const [i, letter] of [...from].entries()) {
    const next = [i + 1];
    for (const [j, other] of [...to].entries())
      next.push(
        Math.min(
          (next[j] as number) + 1,
          (row[j + 1] as number) + 1,
          (row[j] as number) + (letter === other ? 0 : 1),
        ),
      );
    row = next;
  }
  return row[to.length] as number;
}

/** An unknown field of the input, and the declared field it was meant as. */
export type Misspelling = Readonly<{
  path: readonly string[];
  name: string;
  declared: string;
  /** Only the case differs (snake_case or camelCase), so the value moves. */
  sameField: boolean;
}>;

/** The fields the schema declares where `error` refused an unknown one. */
function declaredAt(schema: unknown, error: ErrorObject): string[] {
  let node: unknown = schema;
  for (const segment of segmentsOf(error.schemaPath).slice(0, -1))
    node = (node as Record<string, unknown> | undefined)?.[segment];
  const properties = (node as { properties?: unknown } | undefined)?.properties;
  return isRecord(properties) ? Object.keys(properties) : [];
}

/** The unknown fields among `errors` that are a declared field misspelled. */
export function misspelledFields(
  schema: unknown,
  errors: readonly ErrorObject[],
): Misspelling[] {
  const bare = (name: string) => name.replace(/[_-]/g, "").toLowerCase();
  return errors.flatMap((error): Misspelling[] => {
    if (error.keyword !== "additionalProperties") return [];
    const name = (error.params as { additionalProperty: string })
      .additionalProperty;
    const path = segmentsOf(error.instancePath);
    const declared = declaredAt(schema, error);
    const same = declared.find((field) => snakeName(field) === snakeName(name));
    if (same !== undefined)
      return [{ path, name, declared: same, sameField: true }];
    // A short name is one edit from too many others to say which was meant.
    const near = declared.filter(
      (field) =>
        bare(name).length > 3 &&
        editDistance(bare(name), bare(field)) <=
          (bare(name).length > 7 ? 2 : 1),
    );
    const [only, other] = near;
    return only === undefined || other !== undefined
      ? []
      : [{ path, name, declared: only, sameField: false }];
  });
}

/**
 * The retry input for input the schema refused: unknown fields removed (one
 * that is a declared field in the other case is carried under that name),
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
  schema?: unknown,
): Record<string, unknown> | undefined {
  const retry = clone(input);
  let changed = false;
  // First, so a field carried under its declared name is not then missing.
  for (const moved of misspelledFields(schema, errors)) {
    const node = containerOf(retry, moved.path);
    if (!moved.sameField || node === undefined || moved.declared in node)
      continue;
    node[moved.declared] = node[moved.name];
    delete node[moved.name];
    changed = true;
  }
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

/** How the reason of a retry that would be refused as it stands begins. */
export const NOT_READY_PREFIX = "Not ready to send:";

/** The reason of a retry that does not carry every value the caller sent. */
export const LOSSY_RETRY_REASON = `${NOT_READY_PREFIX} this input leaves out or replaces values you sent. Put each where it belongs and replace each <placeholder> first.`;

/** What the reason of a retry says about its placeholders. */
export const RETRY_REASON =
  "The same input with Kibi's fixes applied; replace each <placeholder> with the real value (never invent one only the person can give) and send it again. <redacted> is not one: it stands where a secret value was, so leave it there.";
