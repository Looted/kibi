import {
  KbRejection,
  type OperationContext,
  skillsListSpec,
  skillsLoadSpec,
  skillsReadSpec,
} from "@getkibi/runtime";
import { loadBundledSkill } from "@getkibi/runtime";

export type SkillsListArgs = Record<string, never>;
export type SkillsListResult = Awaited<
  ReturnType<typeof skillsListSpec.execute>
>;

export type SkillsLoadArgs = Readonly<Record<string, unknown>> & {
  readonly id: string;
};

export type SkillsLoadResult = Awaited<
  ReturnType<typeof skillsLoadSpec.execute>
>;

export type SkillsReadArgs = Readonly<Record<string, unknown>> & {
  readonly id: string;
  readonly resource: string;
};

export type SkillsReadResult = Awaited<
  ReturnType<typeof skillsReadSpec.execute>
>;

function runtimeContext(): OperationContext {
  return {
    workspaceRoot: process.cwd(),
    signal: new AbortController().signal,
    clock: (): Date => new Date(),
  };
}

/** The refusal code for a skill lookup error, matched by name because the
 * runtime bundles its own copy of the error classes. */
type RejectionCode = ConstructorParameters<typeof KbRejection>[0];

const SKILL_REFUSALS: Readonly<Record<string, RejectionCode>> = {
  SkillNotFoundError: "SKILL_NOT_FOUND",
  SkillResourceNotFoundError: "SKILL_RESOURCE_NOT_FOUND",
  SkillResourceOutOfBoundsError: "VALIDATION_FAILED",
};

/**
 * Wrap a skill failure in `prefix`. An unknown skill or resource is a typed
 * rejection (the caller named something that does not exist); any other
 * failure stays a plain error that keeps the original as its `cause`.
 */
function skillFailure(prefix: string, error: unknown, hint: string): Error {
  const message = `${prefix}${error instanceof Error ? error.message : String(error)}${hint}`;
  const code = error instanceof Error ? SKILL_REFUSALS[error.name] : undefined;
  return code === undefined
    ? new Error(message, { cause: error })
    : new KbRejection(code, message);
}

export async function handleKbSkillsList(
  _args: SkillsListArgs,
): Promise<SkillsListResult> {
  try {
    return await skillsListSpec.execute({}, runtimeContext());
  } catch (error) {
    throw skillFailure("Skills list failed: ", error, "");
  }
}

export async function handleKbSkillsLoad(
  args: SkillsLoadArgs,
): Promise<SkillsLoadResult> {
  try {
    return await skillsLoadSpec.execute(args, runtimeContext());
  } catch (error) {
    throw skillFailure("Skills load failed: ", error, "");
  }
}

export async function handleKbSkillsRead(
  args: SkillsReadArgs,
): Promise<SkillsReadResult> {
  try {
    return await skillsReadSpec.execute(args, runtimeContext());
  } catch (error) {
    throw skillFailure(
      "Skills read failed: ",
      error,
      resourceListHint(args.id),
    );
  }
}

function resourceListHint(id: string): string {
  // An empty or non-text id names no bundled skill, so the lookup below
  // throws and the hint is empty.
  try {
    const bundle = loadBundledSkill(id);
    const resources = bundle.manifest.resources ?? [];
    const resourceList = resources.length === 0 ? "none" : resources.join(", ");
    return `. Declared resources: ${resourceList}`;
  } catch {
    return "";
  }
}
