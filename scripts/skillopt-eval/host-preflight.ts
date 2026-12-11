import { randomUUID } from "node:crypto";
import { resolve } from "node:path";
import { parseArgs } from "node:util";
import type { CampaignDependencies } from "./campaign-workflow";
import {
  SkillOptHostSelectionError,
  envWithSkillOptHost,
  resolveSkillOptHost,
} from "./runtime/skillopt-host";
import { skillOptHostImplementation } from "./runtime/skillopt-host-registry";

/**
 * Preflight and capability canary of a non-Codex host, outside a campaign:
 * the same two checks `campaign.ts evaluate` runs before it dispatches cells.
 * Preflight needs no model call; the canary makes one tool-less call per
 * role (target and optimizer) and so needs `--allow-paid`.
 *
 * bun scripts/skillopt-eval/host-preflight.ts --host opencode \
 *   --artifact-root DIR [--run-id ID] [--skip-canary | --allow-paid]
 *
 * Codex keeps its own `cli.ts preflight` and `cli.ts smoke`.
 */
export async function hostPreflightMain(
  argv: readonly string[],
  explicitDependencies?: Partial<CampaignDependencies>,
): Promise<number> {
  const { values } = parseArgs({
    args: [...argv],
    options: {
      host: { type: "string" },
      "artifact-root": { type: "string" },
      "run-id": { type: "string" },
      "skip-canary": { type: "boolean", default: false },
      "allow-paid": { type: "boolean", default: false },
    },
    strict: true,
  });
  let host: ReturnType<typeof resolveSkillOptHost>;
  try {
    host = resolveSkillOptHost({ requested: values.host });
  } catch (error) {
    if (!(error instanceof SkillOptHostSelectionError)) throw error;
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
  const env = envWithSkillOptHost(process.env, host);
  const dependencies =
    explicitDependencies ??
    skillOptHostImplementation(host).campaignDependencies(env);
  if (dependencies.runPreflight === undefined) {
    process.stderr.write(
      `host ${host} has no standalone preflight; use cli.ts preflight\n`,
    );
    return 2;
  }
  if (values["artifact-root"] === undefined) {
    process.stderr.write("--artifact-root is required\n");
    return 2;
  }
  if (values["skip-canary"] !== true && values["allow-paid"] !== true) {
    process.stderr.write(
      "the canary calls the paid models: pass --allow-paid, or --skip-canary\n",
    );
    return 2;
  }
  const config = {
    runId: values["run-id"] ?? `host-preflight-${randomUUID().slice(0, 8)}`,
    sourceWorktree: process.cwd(),
    artifactRoot: resolve(values["artifact-root"]),
    env,
  };
  const preflight = await dependencies.runPreflight(config);
  process.stdout.write(
    `${JSON.stringify({ step: "preflight", ...preflight })}\n`,
  );
  if (preflight.verdict !== "pass") return 1;
  if (values["skip-canary"] === true || dependencies.runCanary === undefined) {
    return 0;
  }
  const canary = await dependencies.runCanary(config);
  process.stdout.write(`${JSON.stringify({ step: "canary", ...canary })}\n`);
  return canary.verdict === "pass" ? 0 : 1;
}

if (import.meta.main)
  process.exitCode = await hostPreflightMain(process.argv.slice(2));
