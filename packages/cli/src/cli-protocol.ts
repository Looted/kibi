import Ajv2020 from "ajv/dist/2020.js";
import {
  InputError,
  OperationError,
  isKbRejection,
  publicRejectionCode,
  retryOf,
} from "./cli-errors.js";
import { loadOperationSpec } from "./cli-operation-loader.js";
import { isOperationName } from "./cli-operation-metadata.js";
import {
  type DiagnosticTelemetry,
  prepareOperationInput,
} from "./cli-validate.js";
import {
  QUERY_LIMIT_EXCEEDED_CODE,
  queryLimitExceededOf,
} from "./engine-limits.js";
import {
  LOSSY_RETRY_REASON,
  RETRY_REASON,
  type RetryAction,
  retryAction,
} from "./public/operations/input-recovery.js";
import { fitOperationResult } from "./public/operations/result-budget.js";
import {
  operationData,
  refusalWithoutCopies,
  toKibiResult,
  withCallSecrets,
  withoutCopies,
} from "./public/operations/result-envelope.js";
import type { OperationContext } from "./public/operations/runtime-types.js";
import type { KibiResult, OperationSpec } from "./public/operations/types.js";
import type { OperationEffect } from "./public/operations/types.js";
import { detachedReadOnlyDiagnostic } from "./runtime/detached-snapshot.js";
import { noteCliThrownError } from "./usage-telemetry.js";
import {
  alwaysAdvisesNoGit,
  noGitDiagnosticOfResult,
  noGitRepositoryDiagnostic,
  noGitStoreAdoptedDiagnostic,
} from "./vcs/advisory.js";

// Only whether an envelope is valid matters here, never the list of errors.
const outputValidator = new Ajv2020({ strict: false });

/**
 * An operation's data fitted to the result budget by the same function as
 * the MCP tool result, so the CLI JSON route carries the same data for the
 * same call.
 */
export function budgetedOperationResult(
  spec: Parameters<typeof fitOperationResult>[0],
  input: unknown,
  raw: unknown,
): ReturnType<typeof fitOperationResult> {
  return fitOperationResult(spec, input, {
    content: [],
    structuredContent: operationData(raw),
  });
}

export type CliContext = OperationContext & {
  readonly diagnosticTelemetry?: DiagnosticTelemetry;
};

export type CliProtocolResult = {
  readonly exitCode: number;
  readonly stdout?: string;
  readonly stderr?: string;
};

/**
 * The stderr line of a failed route that also prints its JSON result: the
 * code, and where the message is, so the message is printed once.
 */
export function envelopeErrorLine(code: string): string {
  return `Error [${code}]: see error.message in the JSON result on stdout\n`;
}

/** A retry as the envelope's next action. */
function retryStep(retry: RetryAction): KibiResult["nextActions"][number] {
  return {
    operation: retry.operation,
    input: retry.input,
    reason: retry.reason,
    required: true,
  };
}

function errorResult(
  operation: string,
  error: InputError | OperationError,
  spec?: {
    name: string;
    effects: readonly OperationEffect[];
    resultVersion?: string;
  },
  attempted = true,
  details?: unknown,
  retry: RetryAction | undefined = error instanceof InputError
    ? error.retry
    : undefined,
  /** The message as printed, where it is not the error's own. */
  message: string = error.detail,
  /** The workspace the call ran in, for the files a retry names. */
  workspaceRoot?: string,
): CliProtocolResult {
  const envelope = toKibiResult(
    spec ?? {
      name: operation,
      effects: [],
      resultVersion: `kibi.${operation}.v1`,
    },
    null,
    {
      status: "error",
      attempted,
      workspaceRoot,
      // The corrected call, when the refusal carries one.
      ...(retry !== undefined ? { nextActions: [retryStep(retry)] } : {}),
      error: {
        code: error.code,
        message,
        retryable: error.retryable,
        // Serialized right below, where an undefined `details` disappears.
        details,
      },
    },
  );
  return {
    exitCode: error.exitCode,
    stdout: `${JSON.stringify(envelope)}\n`,
    stderr: envelopeErrorLine(error.code),
  };
}

/**
 * An answer from a detached HEAD's read-only snapshot says so in the
 * envelope: which store was read and that writes are refused.
 */
/**
 * The attachment's notices on a result: a detached HEAD answered from its
 * read-only snapshot, and (on the results it changes) a workspace without
 * Git. Each CLI call is its own process, so other results stay quiet.
 */
function withAttachmentNotices<
  T extends { readonly diagnostics: readonly unknown[] },
>(envelope: T, context: OperationContext, operation: string, data: unknown): T {
  const notices = [
    detachedReadOnlyDiagnostic(context.branchAttachment),
    alwaysAdvisesNoGit(operation)
      ? (noGitRepositoryDiagnostic(context.branchAttachment) ??
        noGitDiagnosticOfResult(data))
      : undefined,
    noGitStoreAdoptedDiagnostic(),
  ].filter((notice) => notice !== undefined);
  return { ...envelope, diagnostics: [...envelope.diagnostics, ...notices] };
}

function protocolValid(
  spec: Pick<OperationSpec, "outputSchema">,
  envelope: unknown,
): boolean {
  if (!spec.outputSchema) return true;
  try {
    return outputValidator.compile(spec.outputSchema)(envelope) === true;
  } catch {
    // An output schema that does not compile accepts no envelope.
  }
  return false;
}

/**
 * The error envelope for a route that never ran because its runtime could
 * not open (no branch to attach, a detached HEAD refusing a write), so
 * stdout still carries one JSON document.
 */
export function openFailureResult(
  catalogName: string,
  spec: Parameters<typeof errorResult>[2],
  error: unknown,
): CliProtocolResult {
  return errorResult(
    catalogName,
    // A coded refusal (no Git repository to attach to) keeps its code.
    error instanceof OperationError
      ? error
      : new OperationError(
          "OPERATION_FAILED",
          error instanceof Error ? error.message : String(error),
          false,
        ),
    spec,
    false,
  );
}

export async function executeOperation(
  catalogName: string,
  input: unknown,
  context: CliContext,
): Promise<CliProtocolResult> {
  if (!isOperationName(catalogName)) {
    return errorResult(
      catalogName,
      new InputError(
        "UNKNOWN_OPERATION",
        `Unknown operation '${catalogName}'.`,
      ),
    );
  }
  const spec = await loadOperationSpec(catalogName);
  // A check of a write is refused as the write is.
  const sent =
    spec.name === "kb_validate_upsert" ||
    spec.effects.some((effect) => effect.endsWith("-write"))
      ? input
      : undefined;
  return withCallSecrets(sent, async () => {
    let prepared = prepareOperationInput(
      input,
      spec.businessInputSchema,
      spec.inputRecovery,
    );
    const informed = spec.inputRecovery?.informed;
    // A refusal is worded again with what the workspace says about it.
    if (!prepared.valid && informed !== undefined)
      prepared = prepareOperationInput(
        input,
        spec.businessInputSchema,
        await informed(input as Record<string, unknown>, context.workspaceRoot),
      );
    if (!prepared.valid) {
      const message = `${prepared.errors.join("; ")}. Run 'kibi ${spec.cliName.replaceAll(" ", "-")} --schema' to print the input fields and allowed values.`;
      return errorResult(
        catalogName,
        new InputError(
          "VALIDATION_FAILED",
          message,
          prepared.retryInput === undefined
            ? undefined
            : retryAction(
                spec.name,
                prepared.retryInput,
                prepared.retryReason ??
                  (prepared.retryLossy ? LOSSY_RETRY_REASON : RETRY_REASON),
              ),
        ),
        spec,
        false,
        undefined,
        undefined,
        // A field the schema does not take is named as it was sent.
        withoutCopies(message),
        context.workspaceRoot,
      );
    }

    try {
      const executionContext: CliContext = prepared.telemetry
        ? { ...context, diagnosticTelemetry: prepared.telemetry }
        : context;
      // The operation is chosen at run time, so there is no single input type to
      // name here; the input was just validated against spec.businessInputSchema.
      const raw = await spec.execute(
        prepared.businessInput as never,
        executionContext,
      );
      // The same size budget as the MCP tool result, so both carry the same
      // data for the same call.
      const fitted = budgetedOperationResult(spec, prepared.businessInput, raw);
      const output = fitted.result.structuredContent;
      const envelope = withAttachmentNotices(
        toKibiResult(spec, output, {
          appendDiagnostics: fitted.diagnostics,
          appendNextActions: fitted.nextActions,
          workspaceRoot: context.workspaceRoot,
        }),
        context,
        spec.name,
        output,
      );
      if (!protocolValid(spec, envelope)) {
        return errorResult(
          catalogName,
          new OperationError(
            "PROTOCOL_VALIDATION_FAILED",
            "Operation produced a result that does not satisfy its generated output contract.",
          ),
          spec,
        );
      }
      // A result the operation itself reports as an error (a rejected
      // bootstrap, a refused migration plan) exits non-zero like any other.
      // toKibiResult sets an error status only with the terminal error.
      if (envelope.status === "error") {
        const error = envelope.error as NonNullable<typeof envelope.error>;
        return {
          exitCode: 1,
          stdout: `${JSON.stringify(refusalWithoutCopies(envelope))}\n`,
          stderr: envelopeErrorLine(error.code),
        };
      }
      return { exitCode: 0, stdout: `${JSON.stringify(envelope)}\n` };
    } catch (error) {
      if (error instanceof InputError || error instanceof OperationError) {
        if (error instanceof InputError && error.issues.length > 0) {
          noteCliThrownError(error);
        }
        return errorResult(
          catalogName,
          error,
          spec,
          true,
          undefined,
          undefined,
          // Kibi did not build all of a running operation's text from the call.
          withoutCopies(error.detail),
          context.workspaceRoot,
        );
      }
      // A read stopped at its engine limit reports the limit, not a failure
      // that could pass for a missing answer.
      const limitExceeded = queryLimitExceededOf(error);
      // Only an Error carries a limit (see queryLimitExceededOf).
      if (limitExceeded !== null) {
        return errorResult(
          catalogName,
          new OperationError(
            QUERY_LIMIT_EXCEEDED_CODE,
            (error as Error).message,
            false,
          ),
          spec,
          true,
          { limitExceeded },
        );
      }
      if (error instanceof Error) {
        noteCliThrownError(error);
        // A rejection refuses the input or the workspace state: the same call
        // fails the same way until the agent fixes it. Any other failure is
        // unexplained and may pass when repeated.
        const code = publicRejectionCode(error);
        return errorResult(
          catalogName,
          // Refused input exits 2, as the input checks made before the
          // operation runs do.
          code === "VALIDATION_FAILED"
            ? new InputError(code, error.message)
            : new OperationError(
                code ?? "OPERATION_FAILED",
                error.message,
                !isKbRejection(error),
              ),
          spec,
          true,
          undefined,
          retryOf(error),
          withoutCopies(error.message),
          context.workspaceRoot,
        );
      }
      return errorResult(
        catalogName,
        new OperationError(
          "OPERATION_FAILED",
          "Operation failed unexpectedly.",
          true,
        ),
        spec,
      );
    }
  });
}
