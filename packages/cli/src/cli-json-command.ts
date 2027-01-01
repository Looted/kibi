import { once } from "node:events";
import { KB_SCHEMA_NEWER_CODE } from "@getkibi/agent-core/kb-schema";
import type { Command } from "commander";
import { InputError, OperationError } from "./cli-errors.js";
import { loadInput } from "./cli-input.js";
import { loadOperationSpec } from "./cli-operation-loader.js";
import {
  executeOperation as executeProtocolOperation,
  openFailureResult,
} from "./cli-protocol.js";
import { prepareOperationInput } from "./cli-validate.js";
import { scopeJsonInputToKbDependency } from "./dependencies/kb-dependency-cli.js";
import { resolveKibiWorkspaceRoot } from "./env/bootstrap.js";
import {
  isKbSchemaExemptOperation,
  kbSchemaRefusalFor,
} from "./kb-schema-guard.js";
import {
  appendCliDiagnosticUsage,
  diagnosticEnvOptIn,
} from "./public/diagnostic-usage.js";
import type { OperationName } from "./public/operations/types.js";
import type { SearchTrace } from "./public/search-usage.js";
import { createCliRuntime } from "./runtime/cli-runtime.js";
import {
  noteCliErrorCategory,
  noteCliOperationCall,
  noteCliResultError,
} from "./usage-telemetry.js";

export function writeOptionalStderr(stderr: string | undefined): void {
  if (stderr !== undefined) {
    process.stderr.write(stderr);
  }
}

/**
 * Runs `fn` with console.log and console.info sent to stderr. Commands that a
 * JSON route reuses (sync, branch ensure, migrate) print progress; on stdout
 * it would land ahead of the JSON document and make it unparseable.
 */
export async function withConsoleOnStderr<T>(fn: () => Promise<T>): Promise<T> {
  const { log, info } = console;
  const toStderr = (...args: unknown[]) => console.error(...args);
  console.log = toStderr;
  console.info = toStderr;
  try {
    return await fn();
  } finally {
    console.log = log;
    console.info = info;
  }
}

export type JsonInvocation = {
  readonly operationName: OperationName;
  readonly inputPath: string;
  readonly command: Command;
  readonly positionals?: readonly {
    readonly name: string;
    readonly value: string | undefined;
  }[];
};

function writeInputError(error: InputError): void {
  noteCliErrorCategory(error.code);
  process.stderr.write(`Error [${error.code}]: ${error.detail}\n`);
  process.exitCode = error.exitCode;
}

function findInputConflicts(invocation: JsonInvocation): string[] {
  const optionConflicts = invocation.command.options.flatMap((option) => {
    const name = option.attributeName();
    if (
      name === "input" ||
      invocation.command.getOptionValueSource(name) !== "cli"
    ) {
      return [];
    }
    return option.long === undefined ? [] : [option.long];
  });
  const positionalConflicts =
    invocation.positionals
      ?.filter(({ value }) => value !== undefined)
      .map(({ name }) => name) ?? [];
  return [...positionalConflicts, ...optionConflicts];
}

function diagnosticModeEnabled(command: Command): boolean {
  return (
    diagnosticEnvOptIn() ||
    process.argv.includes("--diagnostic-mode") ||
    command.optsWithGlobals().diagnosticMode === true
  );
}

function structuredResult(stdout: string | undefined): unknown {
  try {
    return JSON.parse(stdout as string);
  } catch {
    // No output, or output that is not one JSON document.
  }
  return undefined;
}

/**
 * The failure a usage record keeps: the JSON result's error code and message
 * (stderr only points to it), else the stderr line.
 */
export function resultErrorText(
  stdout: string | undefined,
  stderr: string,
): string {
  const envelope = structuredResult(stdout) as
    | { error?: { code?: unknown; message?: unknown } }
    | undefined;
  const error = envelope?.error;
  if (typeof error?.code === "string" && typeof error.message === "string")
    return `Error [${error.code}]: ${error.message}`;
  return stderr.trim();
}

async function writeAndWaitForDrain(
  stream: NodeJS.WriteStream,
  value: string,
): Promise<void> {
  if (stream.write(value)) return;
  await once(stream, "drain");
}

export async function runJsonInvocation(
  invocation: JsonInvocation,
): Promise<void> {
  const startedAt = new Date();
  const diagnostic = diagnosticModeEnabled(invocation.command);
  let workspaceRoot = process.cwd();
  const spec = await loadOperationSpec(invocation.operationName);
  const conflicts = findInputConflicts(invocation);
  if (conflicts.length > 0) {
    const error = new InputError(
      "CONFLICTING_INPUT",
      `--input cannot be combined with: ${conflicts.join(", ")}`,
    );
    if (diagnostic) {
      appendCliDiagnosticUsage({
        workspaceRoot,
        tool: invocation.operationName,
        businessArgs: {},
        telemetry: null,
        startedAt,
        status: "error",
        error: error.detail,
      });
    }
    writeInputError(error);
    return;
  }

  let input: unknown;
  try {
    input = await loadInput({
      input: invocation.inputPath,
      cwd: process.cwd(),
    });
  } catch (error) {
    if (error instanceof InputError) {
      if (diagnostic) {
        appendCliDiagnosticUsage({
          workspaceRoot,
          tool: invocation.operationName,
          businessArgs: {},
          telemetry: null,
          startedAt,
          status: "error",
          error: error.detail,
        });
      }
      writeInputError(error);
      return;
    }
    throw error;
  }

  // A `kb` scope moves the whole invocation to that dependency's checkout.
  try {
    input = scopeJsonInputToKbDependency(input, spec.businessInputSchema);
  } catch (error) {
    if (error instanceof InputError) {
      writeInputError(error);
      return;
    }
    throw error;
  }
  workspaceRoot = process.cwd();
  const prepared = prepareOperationInput(
    input,
    spec.businessInputSchema,
    spec.inputRecovery,
  );
  const businessArgs = prepared.valid ? prepared.businessInput : {};
  const inputIssues = prepared.valid ? undefined : prepared.issues;
  const telemetry = prepared.valid ? (prepared.telemetry ?? null) : null;
  const runtime = createCliRuntime({ workspaceRoot });
  const searchTrace: SearchTrace | undefined =
    diagnostic && invocation.operationName === "kb_search" ? {} : undefined;
  let result: Awaited<ReturnType<typeof executeProtocolOperation>>;
  try {
    result = await withConsoleOnStderr(async () => {
      // A KB a newer Kibi wrote is refused before anything compiles or opens.
      const refusal = isKbSchemaExemptOperation(invocation.operationName)
        ? null
        : kbSchemaRefusalFor(resolveKibiWorkspaceRoot(workspaceRoot));
      if (refusal !== null) {
        return openFailureResult(
          invocation.operationName,
          spec,
          new OperationError(KB_SCHEMA_NEWER_CODE, refusal.message),
        );
      }
      let context: Awaited<ReturnType<typeof runtime.open>>;
      try {
        context = await runtime.open(spec, { workspaceRoot });
      } catch (error) {
        return openFailureResult(invocation.operationName, spec, error);
      }
      if (searchTrace) Object.assign(context, { searchTrace });
      const executed = await executeProtocolOperation(
        invocation.operationName,
        input,
        context,
      );
      if (executed.exitCode === 0 && spec.effects.includes("kb-write")) {
        await runtime.afterSuccess(spec, context);
      }
      await runtime.close(context, {
        status: "success",
        result: executed,
      });
      return executed;
    });
  } catch (error) {
    if (diagnostic) {
      appendCliDiagnosticUsage({
        workspaceRoot,
        tool: invocation.operationName,
        businessArgs,
        telemetry,
        startedAt,
        status: "error",
        error: error instanceof Error ? error.message : String(error),
      });
    }
    throw error;
  }
  if (diagnostic) {
    appendCliDiagnosticUsage({
      workspaceRoot,
      tool: invocation.operationName,
      businessArgs,
      telemetry,
      startedAt,
      status: result.exitCode === 0 ? "success" : "error",
      result: structuredResult(result.stdout),
      ...(searchTrace ? { searchTrace } : {}),
      ...(result.exitCode === 0 || result.stderr === undefined
        ? {}
        : { error: resultErrorText(result.stdout, result.stderr) }),
    });
  }
  if (result.stdout !== undefined) {
    await writeAndWaitForDrain(process.stdout, result.stdout);
  }
  writeOptionalStderr(result.stderr);
  if (result.exitCode !== 0) noteCliResultError(result.stdout);
  noteCliOperationCall({
    operation: invocation.operationName,
    args: input,
    result: structuredResult(result.stdout),
    ...(inputIssues !== undefined ? { inputIssues } : {}),
  });
  process.exitCode = result.exitCode;
}
