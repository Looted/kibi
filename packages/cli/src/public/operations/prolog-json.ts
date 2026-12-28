import path from "node:path";

import { resolveKbPlPath } from "../../prolog.js";
import { escapeAtom, useCoreModuleGoal } from "../../prolog/codec.js";
import type { PrologPort, PrologQueryResult } from "./runtime-types.js";

export type JsonBindingDecodeStage = "outer" | "inner";

/**
 * A JSON operation result is transported through Prolog's answer printer and
 * then through the engine frame. Keep decode failures typed and bounded: the
 * raw binding may contain project-authored data and must never be copied into
 * diagnostics wholesale.
 */
export class OperationJsonDecodeError extends Error {
  readonly code = "engine_result_invalid_json";
  readonly stage: JsonBindingDecodeStage;
  readonly rawLength: number;
  readonly prefixCodePoints: readonly number[];

  constructor(
    errorLabel: string,
    stage: JsonBindingDecodeStage,
    rawJson: unknown,
    cause: unknown,
  ) {
    const rawText = typeof rawJson === "string" ? rawJson : "";
    const bindingType = typeof rawJson;
    const message = cause instanceof Error ? cause.message : String(cause);
    // Spreading a string yields whole code points, so codePointAt(0) is set.
    const prefixCodePoints = [...rawText]
      .slice(0, 8)
      .map((character) => character.codePointAt(0) as number);
    super(
      `${errorLabel} returned invalid JSON binding (stage=${stage}, bindingType=${bindingType}, length=${rawText.length}, prefixCodePoints=${JSON.stringify(prefixCodePoints)}): ${message}`,
    );
    this.name = "OperationJsonDecodeError";
    this.stage = stage;
    this.rawLength = rawText.length;
    this.prefixCodePoints = Object.freeze(prefixCodePoints);
  }
}

function resolveCoreModulePath(fileName: string): string {
  // resolveKbPlPath honours KIBI_KB_PL_PATH (an empty value means unset).
  return path.join(path.dirname(resolveKbPlPath()), fileName);
}

export async function runOperationJsonQuery<T>(
  prolog: PrologPort,
  fileName: string,
  goal: string,
  errorLabel: string,
  signal?: AbortSignal,
): Promise<T> {
  const loadGoal = useCoreModuleGoal(resolveCoreModulePath(fileName));
  // Loading a module and invoking its predicate in one interactive goal makes
  // SWI reject `use_module/1` under the engine's guarded `once/1` wrapper, so
  // an interactive port gets two serialized requests. That split is only
  // sound when both requests reach the same live session: the engine daemon
  // guarantees it by recycling a lost session with every loaded module
  // restored, and a started PrologProcess fails loudly once its session is
  // lost. Any port whose queries run in isolated processes (an unstarted or
  // one-shot PrologProcess reports `oneShotMode`) must receive the combined
  // goal, or the module load and the predicate call land in different SWI
  // processes and the call fails with an existence error.
  const longLivedEngine =
    typeof (prolog as { storageStatus?: unknown }).storageStatus === "function";
  const oneShotMode =
    prolog.oneShotMode ??
    (!longLivedEngine &&
      process.env.NODE_ENV === "test" &&
      // rationale: tests run only under Bun, whose global cannot be removed
      // Stryker disable next-line ConditionalExpression,StringLiteral
      typeof (globalThis as { Bun?: unknown }).Bun !== "undefined");
  const typedStatusQuery = prolog.queryStatusJson;
  const result =
    fileName === "status.pl" && typeof typedStatusQuery === "function"
      ? await typedStatusQuery.call(prolog, signal)
      : oneShotMode
        ? await prolog.query(`(${loadGoal}, ${goal})`, signal)
        : await runInteractiveModuleQuery(
            prolog,
            loadGoal,
            goal,
            errorLabel,
            longLivedEngine,
            signal,
          );
  return decodeJsonBinding<T>(result, errorLabel);
}

/** The JSON value a successful query bound to `JsonString`. */
export function decodeJsonBinding<T>(
  result: PrologQueryResult,
  errorLabel: string,
): T {
  if (!result.success) {
    throw new Error(
      `${errorLabel} query failed: ${result.error ?? "Unknown error"}`,
    );
  }
  const rawJson = result.bindings.JsonString;
  if (rawJson === undefined) {
    throw new Error(`${errorLabel} query returned no JsonString binding`);
  }
  if (typeof rawJson !== "string") {
    throw new OperationJsonDecodeError(
      errorLabel,
      "outer",
      rawJson,
      new TypeError("JsonString binding is not a string"),
    );
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch (error) {
    throw new OperationJsonDecodeError(errorLabel, "outer", rawJson, error);
  }
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch (error) {
      throw new OperationJsonDecodeError(errorLabel, "inner", parsed, error);
    }
  }
  return parsed as T;
}

const loadedModulesByPort = new WeakMap<PrologPort, Set<string>>();

async function runInteractiveModuleQuery(
  prolog: PrologPort,
  loadGoal: string,
  goal: string,
  errorLabel: string,
  longLivedEngine: boolean,
  signal?: AbortSignal,
) {
  let loaded = longLivedEngine ? loadedModulesByPort.get(prolog) : undefined;
  if (longLivedEngine && loaded === undefined) {
    loaded = new Set<string>();
    loadedModulesByPort.set(prolog, loaded);
  }
  const skippedLoad = Boolean(loaded?.has(loadGoal));
  if (!skippedLoad) {
    const loadResult = await prolog.query(loadGoal, signal);
    if (!loadResult.success) {
      throw new Error(
        `${errorLabel} module load failed: ${loadResult.error ?? "Unknown error"}`,
      );
    }
    loaded?.add(loadGoal);
  }
  const result = await prolog.query(goal, signal);
  if (
    skippedLoad &&
    !result.success &&
    typeof result.error === "string" &&
    result.error.includes("existence_error")
  ) {
    loaded?.delete(loadGoal);
    const loadResult = await prolog.query(loadGoal, signal);
    if (!loadResult.success) {
      throw new Error(
        `${errorLabel} module load failed: ${loadResult.error ?? "Unknown error"}`,
      );
    }
    loaded?.add(loadGoal);
    return prolog.query(goal, signal);
  }
  return result;
}

export function toPrologAtom(value?: string): string {
  return value === undefined || value === ""
    ? "none"
    : `'${escapeAtom(value)}'`;
}

export function toPrologList(values: readonly string[] = []): string {
  return `[${values.map((value) => `'${escapeAtom(value)}'`).join(",")}]`;
}
