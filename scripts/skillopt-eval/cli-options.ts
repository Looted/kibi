export const CLI_OPTIONS_MODULE = true;
import { join } from "node:path";
import { CANONICAL_SKILLS, type CanonicalSkill } from "./catalog";
import {
  CELL_TIMEOUT_MS_REQUIREMENT,
  parseCellTimeoutMs,
} from "./runtime/cell-timeout";
import type { CodexCellRuntime } from "./real-workflow";

// covered_by TEST-skillopt-codex-optimization
export class CliUsageError extends Error {
  // covered_by TEST-skillopt-codex-optimization
  readonly name = "CliUsageError";
}

// covered_by TEST-skillopt-codex-optimization
export type WorkflowOptions = Readonly<{
  runId: string;
  artifactRoot: string;
  artifactRootExplicit?: boolean;
  fake: boolean;
  skill: CanonicalSkill | "all" | undefined;
  allowPaid: boolean;
  maxSteps: number;
  developmentOnly?: boolean;
  sourceRoot?: string;
  seedCandidate?: string;
  cellRuntime?: CodexCellRuntime;
}>;

function parseSkill(value: string): CanonicalSkill | "all" {
  if (value === "all") return value;
  for (const skill of CANONICAL_SKILLS) if (skill === value) return skill;
  throw new CliUsageError(`Unknown skill: ${value}`);
}

// covered_by TEST-skillopt-codex-optimization
export function parseRunId(args: readonly string[], usage: string): string {
  if (args.length !== 2 || args[0] !== "--run-id")
    throw new CliUsageError(usage);
  const runId = args[1];
  if (runId === undefined || runId.trim() === "") {
    throw new CliUsageError("RUN_ID must be non-empty");
  }
  return runId;
}

// covered_by TEST-skillopt-codex-optimization
export function parseWorkflowOptions(
  args: readonly string[],
  command?: string,
): WorkflowOptions {
  let runId: string | undefined;
  let artifactRoot: string | undefined;
  let fake = false;
  let skill: CanonicalSkill | "all" | undefined;
  let allowPaid = false;
  let maxSteps = 1;
  let developmentOnly = false;
  let fixtureRunRoot: string | undefined;
  let sourceRoot: string | undefined;
  let seedCandidate: string | undefined;
  let cellTimeoutMs: number | undefined;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--fake") {
      fake = true;
      continue;
    }
    if (arg === "--allow-paid") {
      allowPaid = true;
      continue;
    }
    if (arg === "--development-only") {
      if (command !== undefined && command !== "optimize") {
        throw new CliUsageError(
          "--development-only is only valid for optimize",
        );
      }
      developmentOnly = true;
      continue;
    }
    if (arg === "--skill" || arg === "--max-steps") {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("--"))
        throw new CliUsageError(`${arg} requires a value`);
      if (arg === "--skill") skill = parseSkill(value);
      else {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed < 1 || parsed > 4) {
          throw new CliUsageError("--max-steps must be an integer from 1 to 4");
        }
        maxSteps = parsed;
      }
      index += 1;
      continue;
    }
    if (arg === "--cell-timeout-ms") {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("--"))
        throw new CliUsageError(`${arg} requires a value`);
      cellTimeoutMs = parseCellTimeoutMs(value);
      if (cellTimeoutMs === undefined)
        throw new CliUsageError(CELL_TIMEOUT_MS_REQUIREMENT);
      index += 1;
      continue;
    }
    if (
      [
        "--run-id",
        "--artifact-root",
        "--fixture-run-root",
        "--source-root",
        "--seed-candidate",
      ].includes(arg ?? "")
    ) {
      const value = args[index + 1];
      if (value === undefined || value.startsWith("--"))
        throw new CliUsageError(`${arg} requires a value`);
      if (arg === "--run-id") runId = value;
      else if (arg === "--artifact-root") artifactRoot = value;
      else if (arg === "--source-root") sourceRoot = value;
      else if (arg === "--seed-candidate") seedCandidate = value;
      else fixtureRunRoot = value;
      index += 1;
      continue;
    }
    throw new CliUsageError(`Unknown workflow option: ${arg}`);
  }
  if (runId === undefined || runId.trim() === "")
    throw new CliUsageError("--run-id RUN_ID is required");
  if (cellTimeoutMs !== undefined && fixtureRunRoot === undefined)
    throw new CliUsageError("--cell-timeout-ms requires --fixture-run-root");
  return {
    runId,
    artifactRoot:
      artifactRoot ?? join(process.cwd(), "artifacts", "skillopt", runId),
    artifactRootExplicit: artifactRoot !== undefined,
    fake,
    skill,
    allowPaid,
    maxSteps,
    developmentOnly,
    ...(fixtureRunRoot === undefined
      ? {}
      : {
          cellRuntime: {
            fixtureRunRoot,
            ...(cellTimeoutMs === undefined
              ? {}
              : { timeoutMs: cellTimeoutMs }),
          },
        }),
    ...(sourceRoot === undefined ? {} : { sourceRoot }),
    ...(seedCandidate === undefined ? {} : { seedCandidate }),
  };
}

// covered_by TEST-skillopt-codex-optimization
export function printHelp(): void {
  process.stdout.write(
    `${[
      "Usage: cli.ts <command> [options]",
      "Commands: preflight, smoke, dry-run, prepare, optimize, evaluate, run, resume, status, report, approve, adopt, prototype",
      "Workflow options: --run-id RUN_ID --artifact-root PATH [--fake] [--skill SKILL|all] [--max-steps 1..4] [--development-only] [--fixture-run-root PATH [--cell-timeout-ms 1..3600000]] [--seed-candidate PATH]",
      "Host: --host codex|claude-code|opencode (default: KIBI_SKILLOPT_HOST, else codex). This workflow runs on codex only; other hosts use campaign.ts.",
      "Real optimize requires --allow-paid after preflight and smoke; eligible candidates remain review-only until an external verdict authorizes adoption.",
    ].join("\n")}\n`,
  );
}
