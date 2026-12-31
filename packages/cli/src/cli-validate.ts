import { isDeepStrictEqual } from "node:util";
import type { RejectionIssue } from "@getkibi/agent-core/usage-telemetry";
import type { ErrorObject } from "ajv";
import Ajv from "ajv";

import { advertisedFieldSchemaHints } from "./public/operations/advertised-schema.js";
import { withInputAliases } from "./public/operations/input-aliases.js";
import {
  leftOutOfRetry,
  pathName,
  setConflictPlaceholders,
} from "./public/operations/input-forms.js";
import {
  INPUT_GIVEN_TWICE,
  type InputRecovery,
  LOSSY_RETRY_REASON,
  NOT_READY_PREFIX,
  type NormalizedInput,
  misspelledFields,
  retryFromSchemaErrors,
} from "./public/operations/input-recovery.js";
import { schemaIssues } from "./telemetry-details.js";

export type DiagnosticTelemetry = Readonly<Record<string, unknown>>;

export type ValidationResult =
  | { readonly valid: true }
  | { readonly valid: false; readonly errors: readonly string[] };

export type PreparedInputResult =
  | {
      readonly valid: true;
      readonly businessInput: Readonly<Record<string, unknown>>;
      readonly telemetry?: DiagnosticTelemetry;
    }
  | {
      readonly valid: false;
      readonly errors: readonly string[];
      /** The schema rules the input broke, for anonymous telemetry. */
      readonly issues?: readonly RejectionIssue[];
      /**
       * The input with what Kibi can fix applied and a placeholder for each
       * missing value; absent when nothing could be fixed.
       */
      readonly retryInput?: Readonly<Record<string, unknown>>;
      /** `retryInput` does not carry every value the caller sent. */
      readonly retryLossy?: boolean;
      /** The reason to give `retryInput`, where values it keeps need correcting. */
      readonly retryReason?: string;
    };

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

// One validator per operation schema. Building an Ajv instance compiles the
// JSON Schema meta-schema, and a CLI call validates its input more than once.
const newInputAjv = (): Ajv => new Ajv({ allErrors: true, strict: false });
const inputValidator = newInputAjv();
const compiledInputSchemas = new WeakMap<object, ReturnType<Ajv["compile"]>>();

function compileInputSchema(schema: object): ReturnType<Ajv["compile"]> {
  let validator = compiledInputSchemas.get(schema);
  if (validator === undefined) {
    const exact = { ...schema, additionalProperties: false };
    try {
      validator = inputValidator.compile(exact);
    } catch {
      // A schema whose $id the shared instance already holds for another
      // schema object compiles on an instance of its own.
      validator = newInputAjv().compile(exact);
    }
    compiledInputSchemas.set(schema, validator);
  }
  return validator;
}

// Ajv runs with its default `messages: true`, so every error has a message.
function formatValidationErrors(errors: readonly ErrorObject[]): string[] {
  return errors.map((error) => {
    const location = error.instancePath.length > 0 ? error.instancePath : "/";
    const parameters = Object.values(error.params).join(", ");
    return `${location} ${error.message}${parameters.length > 0 ? `: ${parameters}` : ""}`;
  });
}

/**
 * The retry for refused input, only for an operation that offers one: its
 * fixes applied, and each field given twice left for the caller to settle.
 */
function retryFor(
  normalized: NormalizedInput,
  failures: readonly ErrorObject[],
  recovery: InputRecovery | undefined,
  schema: object,
): Record<string, unknown> | undefined {
  if (recovery === undefined || recovery.noRetry === true) return undefined;
  const conflicts = normalized.conflicts ?? [];
  const schemaRetry = retryFromSchemaErrors(
    normalized.input,
    failures,
    recovery.placeholders,
    schema,
  );
  if (schemaRetry === undefined && conflicts.length === 0) {
    if (recovery.refineRetry === undefined) return undefined;
    const refined = recovery.refineRetry(structuredClone(normalized.input));
    return isDeepStrictEqual(refined, normalized.input) ? undefined : refined;
  }
  const retry = structuredClone(schemaRetry ?? normalized.input);
  setConflictPlaceholders(retry, conflicts);
  return recovery.refineRetry?.(retry) ?? retry;
}

export function prepareOperationInput(
  input: unknown,
  schema: object,
  recovery?: InputRecovery,
): PreparedInputResult {
  if (!isObject(input)) {
    return { valid: false, errors: ["input must be an object"] };
  }

  const telemetryValue = input._diagnostic_telemetry;
  if (telemetryValue !== undefined && !isObject(telemetryValue)) {
    return {
      valid: false,
      errors: ["_diagnostic_telemetry must be an object when provided"],
    };
  }

  // A field given under a name its schema declares as another name for it
  // is validated and executed under its own name.
  const businessInput = withInputAliases(
    Object.fromEntries(
      Object.entries(input).filter(([key]) => key !== "_diagnostic_telemetry"),
    ),
    schema,
  );
  const validator = compileInputSchema(schema);
  // The operation's own input is the businessInput; what is validated is the
  // canonical form of it, which the operation derives again when it runs.
  const canonical = (value: Record<string, unknown>) =>
    recovery?.normalize?.(value) ?? { input: value, applied: [] };
  const normalized = canonical(businessInput);
  const conflicts = normalized.conflicts ?? [];
  if (!validator(normalized.input) || conflicts.length > 0) {
    // A failed Ajv validation sets `errors`; a passed one leaves them null.
    const failures = (validator.errors ?? []) as ErrorObject[];
    const retryInput = retryFor(normalized, failures, recovery, schema);
    const explained = recovery?.explain?.(normalized.input, failures);
    const hidden = new Set(explained?.hidden);
    const shown = failures.filter((error) => !hidden.has(error));
    const said = [
      ...conflicts.map((conflict) => conflict.message),
      ...(explained?.lines ?? []),
      ...formatValidationErrors(shown),
      ...misspelledFields(schema, shown).map(
        ({ path, name, declared }) =>
          `${pathName([...path, name])} is not a field; the declared field is ${declared}`,
      ),
      ...advertisedFieldSchemaHints(
        schema,
        shown.map((error) => error.instancePath),
      ),
      // What the rewrite already says is not listed as left out.
      ...(retryInput === undefined || normalized.applied.length === 0
        ? []
        : [`Read as the canonical input: ${normalized.applied.join("; ")}.`]),
    ];
    const held = { ...normalized.input, ...normalized.discarded };
    const judged = leftOutOfRetry(held, retryInput, said.join("\n"));
    // A field given twice is the caller's to settle, and a value the message
    // already names is still one the retry does not send.
    const lossy = conflicts.length > 0 || judged.lossy;
    const correction = recovery?.correction?.(normalized.input);
    return {
      valid: false,
      errors: judged.line === undefined ? said : [...said, judged.line],
      issues: [
        ...conflicts.map((conflict) => ({
          rule: INPUT_GIVEN_TWICE,
          field: pathName(conflict.path.filter((part) => !/^\d+$/.test(part))),
        })),
        ...schemaIssues(validator.errors),
      ],
      ...(retryInput === undefined
        ? {}
        : {
            retryInput,
            ...(lossy ? { retryLossy: true } : {}),
            ...(correction === undefined
              ? {}
              : {
                  retryReason: `${lossy ? LOSSY_RETRY_REASON : NOT_READY_PREFIX} ${correction}`,
                }),
          }),
    };
  }

  return telemetryValue === undefined
    ? { valid: true, businessInput }
    : { valid: true, businessInput, telemetry: telemetryValue };
}

export function validateAgainstSchema(
  input: unknown,
  schema: object,
): ValidationResult {
  const result = prepareOperationInput(input, schema);
  return result.valid
    ? { valid: true }
    : { valid: false, errors: result.errors };
}
