import type { RejectionIssue } from "@getkibi/agent-core/usage-telemetry";
import type { ErrorObject } from "ajv";
import Ajv from "ajv";

import { advertisedFieldSchemaHints } from "./public/operations/advertised-schema.js";
import { withInputAliases } from "./public/operations/input-aliases.js";
import {
  type InputRecovery,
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
  const canonical = recovery?.normalize?.(businessInput).input ?? businessInput;
  if (!validator(canonical)) {
    // A failed Ajv validation always sets `errors`.
    const failures = validator.errors as ErrorObject[];
    // Only an operation with a recovery contract offers a retry.
    let retryInput: Record<string, unknown> | undefined;
    if (recovery !== undefined) {
      const schemaRetry = retryFromSchemaErrors(
        canonical,
        failures,
        recovery.placeholders,
      );
      retryInput =
        schemaRetry === undefined
          ? undefined
          : (recovery.refineRetry?.(schemaRetry) ?? schemaRetry);
    }
    return {
      valid: false,
      errors: [
        ...formatValidationErrors(failures),
        ...advertisedFieldSchemaHints(
          schema,
          failures.map((error) => error.instancePath),
        ),
      ],
      issues: schemaIssues(validator.errors),
      ...(retryInput !== undefined ? { retryInput } : {}),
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
