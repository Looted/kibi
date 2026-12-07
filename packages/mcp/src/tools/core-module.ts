import path from "node:path";
import { type PrologProcess, resolveKbPlPath } from "@getkibi/runtime";
import { escapeAtomContent, useCoreModuleGoal } from "@getkibi/runtime";
import { getCoreModulePathOverride } from "../env.js";

type PrologQueryResult = Awaited<ReturnType<PrologProcess["query"]>>;

type PrologQueryLike = {
  query: (goal: string) => Promise<PrologQueryResult>;
};

export function parseMaybeDoubleEncodedJson(rawJson: string): unknown {
  let parsed: unknown = JSON.parse(rawJson);
  if (typeof parsed === "string") {
    parsed = JSON.parse(parsed);
  }
  return parsed;
}

// A session engine (a PrologProcess or a stand-in with its cache control);
// both kinds of engine answer `query`, so only the cache control tells them
// apart.
function isPrologProcess(
  value: PrologProcess | PrologQueryLike,
): value is PrologProcess {
  return (
    typeof (value as { invalidateCache?: unknown }).invalidateCache ===
    "function"
  );
}

export function resolveCorePlPath(fileName: string): string {
  const override = getCoreModulePathOverride(fileName);
  if (override) {
    return override;
  }

  // resolveKbPlPath honours KIBI_KB_PL_PATH, so test fixtures that set only
  // that override still resolve sibling modules next to it.
  const kbPlPath = resolveKbPlPath();
  return path.join(path.dirname(kbPlPath), fileName);
}

export async function runJsonModuleQuery<T>(
  prolog: PrologProcess | PrologQueryLike,
  fileName: string,
  goal: string,
  errorLabel: string,
): Promise<T> {
  // An explicit per-module override names the exact file to load; otherwise
  // the module comes from the core the engine already runs.
  const override = getCoreModulePathOverride(fileName);
  const loadGoal =
    override === undefined
      ? useCoreModuleGoal(resolveCorePlPath(fileName))
      : `use_module('${escapeAtomContent(override.replace(/\\/g, "/"))}')`;
  if (!isPrologProcess(prolog)) {
    const mockedResult = await prolog.query(`(${loadGoal}, ${goal})`);
    if (!mockedResult.success) {
      throw new Error(
        `${errorLabel} query failed: ${mockedResult.error || "Unknown error"}`,
      );
    }

    const mockedJson = mockedResult.bindings.JsonString;
    if (!mockedJson) {
      throw new Error(`${errorLabel} query returned no JsonString binding`);
    }

    let mockedParsed: unknown = JSON.parse(mockedJson);
    if (typeof mockedParsed === "string") {
      mockedParsed = JSON.parse(mockedParsed);
    }

    return mockedParsed as T;
  }
  // NOTE: useOneShotMode is an internal optimization flag on PrologProcess that
  // forces single-query mode (start → query → terminate per call) instead of the
  // default interactive session. It is not exposed in the public PrologProcess type
  // because callers should not set it directly — only internal discovery helpers
  // use it for lightweight one-shot queries that don't need session state.
  const oneShotCapable = prolog as unknown as { useOneShotMode?: boolean };
  prolog.invalidateCache();
  const result = oneShotCapable.useOneShotMode
    ? await prolog.query(`(${loadGoal}, ${goal})`)
    : await runInteractiveModuleQuery(prolog, loadGoal, goal, errorLabel);

  if (!result.success) {
    throw new Error(
      `${errorLabel} query failed: ${result.error || "Unknown error"}`,
    );
  }

  const rawJson = result.bindings.JsonString;
  if (!rawJson) {
    throw new Error(`${errorLabel} query returned no JsonString binding`);
  }

  return parseMaybeDoubleEncodedJson(rawJson) as T;
}

async function runInteractiveModuleQuery(
  prolog: PrologProcess,
  loadGoal: string,
  goal: string,
  errorLabel: string,
) {
  const loadResult = await prolog.query(loadGoal);
  if (!loadResult.success) {
    throw new Error(
      `${errorLabel} module load failed: ${loadResult.error || "Unknown error"}`,
    );
  }

  return prolog.query(goal);
}

export function toPrologAtom(value?: string): string {
  if (!value) {
    return "none";
  }
  return `'${escapeAtomContent(value)}'`;
}

export function toPrologList(values?: string[]): string {
  return `[${(values ?? []).map((value) => `'${escapeAtomContent(value)}'`).join(",")}]`;
}
