import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import {
  CampaignArtifactError,
  type CampaignManifest,
  campaignCandidateHash,
  sha256Text,
  validateCampaignManifestAgainstSurface,
} from "./campaign-artifacts";
import type { CampaignArtifactStore } from "./campaign-artifacts";
import {
  type CampaignDependencies,
  type CampaignHostRecord,
  assertSameCandidateSurface,
  campaignHost,
  defaultCampaignDependencies,
  openRunningStore,
  paidPreparation,
  persistFailure,
  requirePaid,
  sameFence,
  withCliVersion,
} from "./campaign-workflow";
import type { CanonicalSkill } from "./catalog";
import { JsonValueSchema, contractHash } from "./contracts/common";
import { heldOutCellPlan } from "./held-out-evaluation";
import { predicateRoots } from "./real-workflow-setup";
import type { HeldOutCellRecord } from "./real-workflow-types";
import {
  DEFAULT_CELL_TIMEOUT_MS,
  isValidCellTimeoutMs,
} from "./runtime/cell-timeout";
import type { SkillOptHost } from "./runtime/skillopt-host";
import type { FrozenVariant } from "./variants";

type HeldOutVariant = FrozenVariant;

export type HeldOutRun = Readonly<{
  status: "complete";
  runId: string;
  skill: CanonicalSkill;
  host: CampaignHostRecord;
  eligibility: "eligible" | "HELD_OUT_MATRIX_INELIGIBLE";
  cellCount: number;
  cellTimeoutMs: number;
  baselineBodyHash: string;
  candidateBodyHash: string;
  comparatorBodyHash: string;
}>;

/** A UUID the same comparison always gets, so a retry rejoins its reservation. */
function heldOutRunId(parts: Readonly<Record<string, string>>): string {
  const hex = createHash("sha256")
    .update(
      contractHash(
        JsonValueSchema.parse({ artifactType: "skillopt-held-out-run", parts }),
      ),
    )
    .digest("hex");
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `4${hex.slice(13, 16)}`,
    `8${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join("-");
}

async function recordedHost(
  store: CampaignArtifactStore,
): Promise<CampaignHostRecord | undefined> {
  try {
    const stored = JSON.parse(
      await store.artifactPath.readText("held-out-host.json"),
    ) as { host: CampaignHostRecord };
    return stored.host;
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT")
      return undefined;
    throw error;
  }
}

/**
 * One artifact root holds the evidence of one harness and CLI version. A root
 * that already recorded another harness, or another version of the same one,
 * is refused before any cell runs, so held-out cells of two harnesses are
 * never pooled under one reservation.
 */
async function bindHeldOutHost(
  store: CampaignArtifactStore,
  host: CampaignHostRecord,
  stage: "harness" | "version",
): Promise<void> {
  const recorded = await recordedHost(store);
  if (recorded === undefined) {
    if (stage === "version")
      await store.writeJson("held-out-host.json", {
        schemaVersion: "1.0.0",
        artifactType: "skillopt-held-out-host",
        host,
      });
    return;
  }
  if (recorded.id !== host.id)
    throw new CampaignArtifactError("held_out_host_mismatch");
  if (stage === "version" && recorded.cliVersion !== host.cliVersion)
    throw new CampaignArtifactError("held_out_cli_version_mismatch");
}

function frozenVariant(
  input: Readonly<{
    skill: CanonicalSkill;
    variant: "baseline" | "one-shot" | "skillopt";
    body: string;
    bodyHash: string;
    frontmatterHash: string;
    resourcesHash: string;
    provenance: FrozenVariant["provenance"];
    description?: string;
  }>,
): HeldOutVariant {
  return {
    schemaVersion: "1.0.0",
    artifactType: "skillopt-variant",
    status: "frozen",
    skill: input.skill,
    variant: input.variant,
    body: input.body,
    bodyHash: input.bodyHash,
    frontmatterHash: input.frontmatterHash,
    resourcesHash: input.resourcesHash,
    provenance: input.provenance,
    ...(input.description === undefined
      ? {}
      : { description: input.description }),
  };
}

function manifestVariant(
  manifest: CampaignManifest,
  variant: "one-shot" | "skillopt",
): HeldOutVariant {
  return frozenVariant({
    skill: manifest.skill,
    variant,
    body: manifest.frozenBody,
    bodyHash: campaignCandidateHash(manifest),
    frontmatterHash:
      manifest.candidateFrontmatterHash ?? manifest.frontmatterHash,
    resourcesHash: manifest.resourcesHash,
    provenance: "skillopt",
    ...(manifest.frozenDescription === undefined
      ? {}
      : { description: manifest.frozenDescription }),
  });
}

/**
 * Runs the held-out cohort of one skill on the selected harness and compares
 * the candidate body with the baseline body (and a comparator body, the
 * baseline again when none is given). Held-out tasks are materialized here and
 * nowhere else: the evaluate, confirm and revise commands never see them. The
 * reservation, execution lease, completeness checks and terminal receipt are
 * the ones the legacy route uses, and every cell is recorded as it finishes.
 */
export async function runHeldOutCampaign(
  input: Readonly<{
    sourceRoot: string;
    artifactRoot: string;
    skill: CanonicalSkill;
    manifest: CampaignManifest;
    /** The one-shot comparator; the baseline body when absent. */
    comparator?: CampaignManifest;
    maxTargetEpisodes: number;
    allowPaid: boolean;
    env?: NodeJS.ProcessEnv;
    host?: SkillOptHost;
    /** Wall-clock limit per cell; the default limit when omitted. */
    cellTimeoutMs?: number;
    dependencies?: Partial<CampaignDependencies>;
  }>,
): Promise<HeldOutRun> {
  const dependencies = {
    ...defaultCampaignDependencies,
    ...input.dependencies,
  };
  requirePaid(input.allowPaid);
  const cellTimeoutMs = input.cellTimeoutMs ?? DEFAULT_CELL_TIMEOUT_MS;
  if (!isValidCellTimeoutMs(cellTimeoutMs))
    throw new CampaignArtifactError("cell_timeout_invalid");
  const plan = heldOutCellPlan(input.skill);
  if (input.maxTargetEpisodes < plan.total)
    throw new CampaignArtifactError("target_budget_insufficient_before_canary");
  const candidates = [
    input.manifest,
    ...(input.comparator === undefined ? [] : [input.comparator]),
  ];
  // Validated before the store opens, so a bad option writes no artifact.
  const current = await dependencies.surface(input.sourceRoot, input.skill);
  for (const manifest of candidates)
    validateCampaignManifestAgainstSurface(manifest, current);
  for (const manifest of candidates)
    assertSameCandidateSurface([manifest], input.skill);
  const baseline = frozenVariant({
    skill: input.skill,
    variant: "baseline",
    body: current.body,
    bodyHash: sha256Text(current.body),
    frontmatterHash: current.frontmatterHash,
    resourcesHash: current.resourcesHash,
    provenance: "canonical",
  });
  const candidate = manifestVariant(input.manifest, "skillopt");
  const comparator =
    input.comparator === undefined
      ? frozenVariant({ ...baseline, variant: "one-shot" })
      : manifestVariant(input.comparator, "one-shot");
  if (candidate.bodyHash === comparator.bodyHash)
    throw new CampaignArtifactError("candidate_equals_comparator");
  const env = input.env ?? process.env;
  let host = campaignHost(input.host, input.env);
  const runId = heldOutRunId({
    skill: input.skill,
    baseline: baseline.bodyHash,
    comparator: comparator.bodyHash,
    candidate: candidate.bodyHash,
  });
  const store = await openRunningStore(
    "held-out",
    runId,
    input.sourceRoot,
    input.artifactRoot,
    host,
  );
  const recorded: HeldOutCellRecord[] = [];
  try {
    await bindHeldOutHost(store, host, "harness");
    await store.writeJson("frozen-bodies.json", {
      baselineBodyHash: baseline.bodyHash,
      comparatorBodyHash: comparator.bodyHash,
      candidateBodyHashes: [candidate.bodyHash],
    });
    const preparation = await paidPreparation({
      store,
      sourceRoot: input.sourceRoot,
      runId,
      skill: input.skill,
      surfaceBefore: current,
      allowTargetBudget: false,
      env,
      dependencies,
    });
    host = withCliVersion(host, preparation.preflight);
    await bindHeldOutHost(store, host, "version");
    const fixtureRunRoot = await dependencies.materializeHeldOutFixtures({
      runRoot: join(store.root, `held-out-fixtures-${randomUUID()}`),
      sourceRoot: input.sourceRoot,
      skill: input.skill,
    });
    const budgetEnv = await dependencies.initializeBudget(
      join(store.root, "target-budget"),
      input.maxTargetEpisodes,
    );
    const roots = await predicateRoots(store.root);
    const runtimeLease = await dependencies.createRuntimeLease({
      artifactRoot: store.root,
    });
    let evaluation: Awaited<ReturnType<typeof dependencies.evaluateHeldOut>>;
    try {
      evaluation = await dependencies.evaluateHeldOut({
        skill: input.skill,
        variants: [baseline, comparator, candidate],
        runtime: {
          fixtureRunRoot,
          codexExecutable: runtimeLease.codexExecutable,
          bwrapExecutable: runtimeLease.bwrapExecutable,
          timeoutMs: cellTimeoutMs,
        },
        sourceWorktree: input.sourceRoot,
        artifactRoot: store.root,
        runId,
        roots,
        env: { ...env, ...budgetEnv },
        host: host.id,
        cellRunner: dependencies.runCell,
        recordCell: async (cell) => {
          recorded.push(cell);
          await store.writeJson("held-out-cells.json", {
            schemaVersion: "1.0.0",
            artifactType: "skillopt-held-out-cells",
            runId,
            host,
            cells: recorded,
          });
        },
      });
    } finally {
      await runtimeLease.cleanup();
    }
    const sourceFence = await dependencies.sourceFence(input.sourceRoot);
    const finalSurface = await dependencies.surface(
      input.sourceRoot,
      input.skill,
    );
    if (
      !sameFence(preparation.beforeFence, sourceFence) ||
      finalSurface.body !== current.body ||
      finalSurface.frontmatterHash !== current.frontmatterHash ||
      finalSurface.resourcesHash !== current.resourcesHash
    )
      throw new CampaignArtifactError("source_or_surface_changed");
    if (!(await dependencies.sourceClean(input.sourceRoot, env)))
      throw new CampaignArtifactError("source_not_clean_after_held_out");
    const run: HeldOutRun = {
      status: "complete",
      runId,
      skill: input.skill,
      host,
      eligibility: evaluation.eligibility,
      cellCount: evaluation.cellCount,
      cellTimeoutMs,
      baselineBodyHash: baseline.bodyHash,
      candidateBodyHash: candidate.bodyHash,
      comparatorBodyHash: comparator.bodyHash,
    };
    await store.writeJson("held-out-run.json", {
      schemaVersion: "1.0.0",
      artifactType: "skillopt-held-out-run",
      ...run,
      comparator: input.comparator === undefined ? "baseline" : "manifest",
      evidence: "held-out-evidence/terminal.json",
      cells: "held-out-cells.json",
    });
    await store.writeJson("campaign.json", {
      schemaVersion: "1.0.0",
      artifactType: "skillopt-campaign",
      command: "held-out",
      runId,
      status: "complete",
      host,
      eligibility: evaluation.eligibility,
    });
    return run;
  } catch (error) {
    await persistFailure(
      store,
      "held-out",
      runId,
      error,
      recorded.length,
      [],
      host,
    );
    throw error;
  } finally {
    await store.close();
  }
}
