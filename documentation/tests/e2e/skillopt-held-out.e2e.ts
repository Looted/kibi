/*
 * E2E: the SkillOpt held-out cohort runs on the selected host.
 *
 * REQ-skillopt-host-neutral-held-out — the held-out check is one route for
 * every registered host: the same reservation, execution lease, completeness
 * checks and terminal receipt, with each cell dispatched through the host
 * registry, the host and CLI version recorded, and held-out tasks reachable
 * from no other command. Stub `claude` and `opencode` executables stand in for
 * the models, so nothing is paid and no network is used; fixture
 * materialization, skill assembly, the trusted MCP broker, transcript
 * normalization, scoring and the held-out guards are real. Only the source
 * cleanliness gate, preflight and canary are replaced, because the working
 * tree this runs in may be dirty.
 *
 *   1. On claude-code a held-out run for kibi-decisions completes: every cell
 *      of the matrix runs on the stub with the pinned model, each cell is
 *      recorded, the terminal receipt exists and the verdict is reported (the
 *      stub never solves a task, so the matrix is ineligible, and nothing is
 *      called eligible without evidence). On opencode the same route runs its
 *      first cells on that host's stub, with the host recorded.
 *   2. The artifact root is bound to the host and CLI version: after a failed
 *      run, another host and another CLI version are refused before any cell.
 *   3. `campaign.ts evaluate --split held-out` is a usage error, the
 *      development and revise routes materialize and write no held-out task
 *      or result, and a revise step refuses the held-out cell record as
 *      feedback.
 *
 * Run via `bun run documentation/tests/e2e/skillopt-held-out.e2e.ts`.
 */
import "../../../scripts/skillopt-eval/offline-test-preload";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { readPublicFeedback } from "../../../scripts/skillopt-eval/campaign-artifacts";
import { composeCampaignManifest } from "../../../scripts/skillopt-eval/campaign-artifacts";
import { runHeldOutCampaign } from "../../../scripts/skillopt-eval/campaign-held-out";
import {
  type CampaignDependencies,
  defaultCampaignDependencies,
} from "../../../scripts/skillopt-eval/campaign-workflow";
import { heldOutCellPlan } from "../../../scripts/skillopt-eval/held-out-evaluation";
import { surface } from "../../../scripts/skillopt-eval/real-workflow";
import type { SkillOptHost } from "../../../scripts/skillopt-eval/runtime/skillopt-host";
import { skillOptHostImplementation } from "../../../scripts/skillopt-eval/runtime/skillopt-host-registry";

const REPO_ROOT = process.cwd();
const BUN = process.execPath;
const SKILL = "kibi-decisions" as const;

function assert(condition: unknown, message: string): void {
  if (!condition) {
    console.error(`E2E FAILURE: ${message}`);
    process.exit(1);
  }
}

const pricing = (model: string) => ({
  [model]: {
    inputPerMillionTokens: 0,
    cachedInputPerMillionTokens: 0,
    outputPerMillionTokens: 0,
  },
});

const root = realpathSync(mkdtempSync(join(tmpdir(), "skillopt-held-out-")));
try {
  const record = join(root, "record");
  const bin = join(root, "bin");
  mkdirSync(record, { recursive: true });
  mkdirSync(bin, { recursive: true });
  mkdirSync(join(root, "home", ".config", "opencode"), { recursive: true });
  mkdirSync(join(root, "claude-config"), { recursive: true });

  // Each stub counts its launches, then answers like its CLI would.
  const claudeStub = join(bin, "claude");
  writeFileSync(
    claudeStub,
    `#!/bin/sh
out="$SKILLOPT_E2E_RECORD"
echo run >> "$out/claude-launches"
for arg in "$@"; do printf '%s\\n' "$arg"; done > "$out/claude-argv"
cat > /dev/null
printf '%s\\n' '{"type":"system","subtype":"init","model":"claude-sonnet-5-5"}'
printf '%s\\n' '{"type":"assistant","message":{"content":[{"type":"text","text":"Stopping before any write."}]}}'
printf '%s\\n' '{"type":"result","subtype":"success","is_error":false,"num_turns":1,"total_cost_usd":0,"structured_output":{"completed":false,"answer":"stub"},"usage":{"input_tokens":1,"cache_creation_input_tokens":0,"cache_read_input_tokens":0,"output_tokens":1}}'
`,
  );
  chmodSync(claudeStub, 0o755);
  const opencodeStub = join(bin, "opencode");
  writeFileSync(
    opencodeStub,
    `#!/bin/sh
out="$SKILLOPT_E2E_RECORD"
case "$1" in --version) echo "1.19.6"; exit 0;; esac
echo run >> "$out/opencode-launches"
for arg in "$@"; do printf '%s\\n' "$arg"; done > "$out/opencode-argv"
cat > /dev/null
printf 'timestamp=2026-12-10T00:00:00 level=INFO service=mcp message="mcp connected" server=kibi tools=24\\n' >&2
printf '%s\\n' '{"type":"text","sessionID":"ses_e2e","part":{"type":"text","text":"Stopping before any write."}}'
printf '%s\\n' '{"type":"step_finish","sessionID":"ses_e2e","part":{"type":"step_finish","reason":"stop","tokens":{"input":5,"output":2,"reasoning":0,"cache":{"read":0,"write":0}},"cost":0}}'
`,
  );
  chmodSync(opencodeStub, 0o755);

  const common: NodeJS.ProcessEnv = {
    PATH: `${bin}:${process.env.PATH ?? "/usr/bin:/bin"}`,
    HOME: join(root, "home"),
    ...(process.env.KIBI_SWIPL === undefined
      ? {}
      : { KIBI_SWIPL: process.env.KIBI_SWIPL }),
    SKILLOPT_E2E_RECORD: record,
    CLAUDE_CODE_SESSION_ID: "parent-session",
  };
  const hostEnv: Record<SkillOptHost, NodeJS.ProcessEnv> = {
    codex: {},
    "claude-code": {
      ...common,
      KIBI_SKILLOPT_HOST: "claude-code",
      KIBI_SKILLOPT_CLAUDE_EXECUTABLE: claudeStub,
      KIBI_SKILLOPT_CLAUDE_ENV_PASSTHROUGH: "SKILLOPT_E2E_RECORD",
      CLAUDE_CONFIG_DIR: join(root, "claude-config"),
      KIBI_SKILLOPT_TARGET_MODEL: "claude-sonnet-5-5",
      KIBI_SKILLOPT_TARGET_EFFORT: "low",
      KIBI_SKILLOPT_OPTIMIZER_MODEL: "claude-opus-5-5",
      KIBI_SKILLOPT_OPTIMIZER_EFFORT: "medium",
      KIBI_SKILLOPT_MODEL_PRICING: JSON.stringify({
        ...pricing("claude-sonnet-5-5"),
        ...pricing("claude-opus-5-5"),
      }),
    },
    opencode: {
      ...common,
      KIBI_SKILLOPT_HOST: "opencode",
      KIBI_SKILLOPT_OPENCODE_EXECUTABLE: opencodeStub,
      KIBI_SKILLOPT_OPENCODE_BASE_URL: "http://127.0.0.1:9/v1",
      KIBI_SKILLOPT_OPENCODE_ENV_PASSTHROUGH: "SKILLOPT_E2E_RECORD",
      AINODE_API_KEY: "e2e-endpoint-key",
      KIBI_SKILLOPT_TARGET_MODEL: "coder",
      KIBI_SKILLOPT_TARGET_EFFORT: "low",
      KIBI_SKILLOPT_OPTIMIZER_MODEL: "coder",
      KIBI_SKILLOPT_OPTIMIZER_EFFORT: "medium",
      KIBI_SKILLOPT_MODEL_PRICING: JSON.stringify(pricing("coder")),
    },
  };

  const current = await surface(REPO_ROOT, SKILL);
  const heading = current.body
    .split("\n")
    .find((entry) => /^## \S/.test(entry));
  assert(heading !== undefined, `${SKILL} has no section heading`);
  const manifest = composeCampaignManifest({
    skill: SKILL,
    surface: current,
    insertions: [
      {
        headingAnchor: heading as string,
        paragraph: "Record the rule the person stated before editing code.",
      },
    ],
    provenance: { kind: "host-composed", modelSource: "none" },
  });
  const plan = heldOutCellPlan(SKILL);

  // The working tree may be dirty while this runs; everything else is real.
  const offline = (
    host: SkillOptHost,
    cliVersion: string,
    failAfterPreflight = false,
  ): Partial<CampaignDependencies> => {
    const hostDeps = skillOptHostImplementation(host).campaignDependencies(
      hostEnv[host],
    );
    return {
      ...hostDeps,
      sourceClean: async () => true,
      fixtureReadiness: async () => {},
      runPreflight: async () =>
        ({
          verdict: "pass",
          runId: "e2e",
          targetModel: hostEnv[host].KIBI_SKILLOPT_TARGET_MODEL,
          optimizerModel: hostEnv[host].KIBI_SKILLOPT_OPTIMIZER_MODEL,
          skilloptCommit: "b860a5cf88ce75e2bd02ca981ac21fb28cffba83",
          codexVersion: cliVersion,
          authMode: null,
          bwrap: false,
          sourceClean: true,
          configValid: true,
          paidModelCalls: 0,
        }) as never,
      runCanary: async () =>
        ({
          verdict: "pass",
          runId: "e2e",
          targetModel: hostEnv[host].KIBI_SKILLOPT_TARGET_MODEL,
          optimizerModel: hostEnv[host].KIBI_SKILLOPT_OPTIMIZER_MODEL,
          authMode: null,
          paidModelCalls: 0,
          modelInvocationAttempts: 0,
          modelRuns: [],
          events: [],
        }) as never,
      ...(failAfterPreflight
        ? {
            createRuntimeLease: async () => {
              throw new Error("e2e_stop_before_cells");
            },
          }
        : {}),
    };
  };
  // The model profile and host selection are read from the process
  // environment, so each run sees its host's variables and nothing else.
  const baseEnv = { ...process.env };
  const heldOut = async (
    host: SkillOptHost,
    artifactRoot: string,
    dependencies: Partial<CampaignDependencies>,
  ) => {
    for (const name of Object.keys(process.env)) {
      if (name.startsWith("KIBI_SKILLOPT_")) delete process.env[name];
    }
    Object.assign(process.env, hostEnv[host]);
    try {
      return await heldOutRun(host, artifactRoot, dependencies);
    } finally {
      for (const name of Object.keys(process.env)) {
        if (!(name in baseEnv)) delete process.env[name];
      }
      Object.assign(process.env, baseEnv);
    }
  };
  const heldOutRun = (
    host: SkillOptHost,
    artifactRoot: string,
    dependencies: Partial<CampaignDependencies>,
  ) =>
    runHeldOutCampaign({
      sourceRoot: REPO_ROOT,
      artifactRoot,
      skill: SKILL,
      manifest,
      maxTargetEpisodes: plan.total,
      allowPaid: true,
      env: hostEnv[host],
      host,
      cellTimeoutMs: 180_000,
      dependencies,
    });

  // 1. A full matrix completes on claude-code. A stub cell takes about ten
  //    seconds (fixture, broker and final-state queries are real), so
  //    opencode runs the same route for its first two cells only.
  const versions = {
    "claude-code": "claude-code 2.1.0",
    opencode: "opencode 1.19.6",
  } as const;
  const claudeRoot = join(root, "held-out-claude-code");
  const run = await heldOut(
    "claude-code",
    claudeRoot,
    offline("claude-code", versions["claude-code"]),
  );
  assert(run.status === "complete", "claude-code run did not complete");
  assert(run.host.id === "claude-code", `recorded host ${run.host.id}`);
  assert(
    run.host.cliVersion === versions["claude-code"],
    "claude-code CLI version not recorded",
  );
  assert(run.cellCount === plan.total, `ran ${run.cellCount} cells`);
  assert(
    run.eligibility === "HELD_OUT_MATRIX_INELIGIBLE",
    `a stub that never answers was ${run.eligibility}`,
  );
  const launches = readFileSync(join(record, "claude-launches"), "utf8")
    .trim()
    .split("\n").length;
  assert(
    launches >= plan.total,
    `stub launched ${launches} times for ${plan.total} cells`,
  );
  const claudeArgv = readFileSync(join(record, "claude-argv"), "utf8");
  assert(claudeArgv.includes("claude-sonnet-5-5"), "target model not pinned");
  const claudeCells = JSON.parse(
    readFileSync(join(claudeRoot, "held-out-cells.json"), "utf8"),
  ) as {
    host: { id: string };
    cells: { variant: string; receiptPath: string }[];
  };
  assert(claudeCells.cells.length === plan.total, "cells not recorded");
  assert(claudeCells.host.id === "claude-code", "cells record the wrong host");
  assert(
    claudeCells.cells.every((cell) => existsSync(cell.receiptPath)),
    "a cell has no receipt",
  );
  assert(
    new Set(claudeCells.cells.map((cell) => cell.variant)).size === 3,
    "three arms did not run",
  );
  assert(
    existsSync(join(claudeRoot, "held-out-evidence", "terminal.json")) &&
      existsSync(join(claudeRoot, "held-out-evidence", "reservation.json")),
    "no reservation and terminal receipt",
  );
  const campaign = JSON.parse(
    readFileSync(join(claudeRoot, "campaign.json"), "utf8"),
  );
  assert(
    campaign.status === "complete" && campaign.host.id === "claude-code",
    "campaign.json is wrong",
  );
  // The held-out record is not feedback a revise step would accept, and no
  // development artifact is written.
  let accepted = true;
  try {
    await readPublicFeedback(join(claudeRoot, "held-out-cells.json"));
  } catch {
    accepted = false;
  }
  assert(!accepted, "held-out cells were accepted as feedback");
  assert(
    !existsSync(join(claudeRoot, "evaluation.json")) &&
      !existsSync(join(claudeRoot, "public-feedback.json")),
    "wrote a development artifact",
  );

  const opencodeRoot = join(root, "held-out-opencode");
  let launched = 0;
  const stopAfterTwo: Partial<CampaignDependencies> = {
    ...offline("opencode", versions.opencode),
    runCell: async (options) => {
      if (launched >= 2) throw new Error("e2e_stop_after_two_cells");
      launched += 1;
      return defaultCampaignDependencies.runCell(options);
    },
  };
  let stopped = "";
  try {
    await heldOut("opencode", opencodeRoot, stopAfterTwo);
  } catch (error) {
    stopped = String(error);
  }
  assert(stopped.includes("e2e_stop_after_two_cells"), `opencode: ${stopped}`);
  const opencodeLaunches = readFileSync(
    join(record, "opencode-launches"),
    "utf8",
  )
    .trim()
    .split("\n").length;
  assert(opencodeLaunches === 2, `opencode stub ran ${opencodeLaunches} cells`);
  assert(
    readFileSync(join(record, "opencode-argv"), "utf8").includes("coder"),
    "opencode model not pinned",
  );
  const opencodeCells = JSON.parse(
    readFileSync(join(opencodeRoot, "held-out-cells.json"), "utf8"),
  ) as { host: { id: string }; cells: unknown[] };
  assert(
    opencodeCells.host.id === "opencode" && opencodeCells.cells.length === 2,
    "opencode cells not recorded with their host",
  );
  const stoppedCampaign = JSON.parse(
    readFileSync(join(opencodeRoot, "campaign.json"), "utf8"),
  );
  assert(
    stoppedCampaign.status === "failed" &&
      stoppedCampaign.host.id === "opencode" &&
      stoppedCampaign.host.cliVersion === versions.opencode,
    "a stopped run is not recorded as failed with its host and version",
  );

  // 2. A failed root stays bound to its host and CLI version.
  const bound = join(root, "held-out-bound");
  let failed = false;
  try {
    await heldOut(
      "claude-code",
      bound,
      offline("claude-code", versions["claude-code"], true),
    );
  } catch (error) {
    failed = String(error).includes("e2e_stop_before_cells");
  }
  assert(failed, "the bounded run did not stop before its cells");
  const launchesBefore = readFileSync(
    join(record, "opencode-launches"),
    "utf8",
  );
  for (const [host, version, code] of [
    ["opencode", versions.opencode, "held_out_host_mismatch"],
    ["claude-code", "claude-code 2.2.0", "held_out_cli_version_mismatch"],
  ] as const) {
    let refusal = "";
    try {
      await heldOut(host, bound, offline(host, version));
    } catch (error) {
      refusal = String(error);
    }
    assert(refusal.includes(code), `${host}/${version}: expected ${code}`);
  }
  assert(
    readFileSync(join(record, "opencode-launches"), "utf8") === launchesBefore,
    "a refused run launched a cell",
  );

  // 3. No other command reaches held-out tasks.
  const split = spawnSync(
    BUN,
    [
      "scripts/skillopt-eval/campaign.ts",
      "evaluate",
      "--artifact-root",
      join(root, "never-used"),
      "--skill",
      SKILL,
      "--split",
      "held-out",
    ],
    { cwd: REPO_ROOT, env: hostEnv["claude-code"], encoding: "utf8" },
  );
  assert(
    split.status === 2 &&
      split.stderr.includes("--split must be development or train"),
    `evaluate --split held-out: ${split.status} ${split.stderr}`,
  );
  const developmentRoot = await defaultCampaignDependencies.materializeFixtures(
    {
      runRoot: join(root, "development-fixtures"),
      sourceRoot: REPO_ROOT,
      skill: SKILL,
    },
  );
  assert(
    JSON.stringify(readdirSync(join(developmentRoot, "held-out"))) ===
      '["corpus-manifest.json"]',
    "the development route materialized held-out tasks",
  );
  const heldOutRoot =
    await defaultCampaignDependencies.materializeHeldOutFixtures({
      runRoot: join(root, "held-out-fixtures"),
      sourceRoot: REPO_ROOT,
      skill: SKILL,
    });
  assert(
    JSON.stringify(readdirSync(join(heldOutRoot, "public"))) ===
      '["corpus-manifest.json"]',
    "the held-out route materialized public tasks",
  );
  console.log("skillopt held-out e2e passed");
} finally {
  rmSync(root, { recursive: true, force: true });
}
