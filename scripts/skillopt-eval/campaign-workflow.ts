import { randomUUID } from "node:crypto";
import { mkdir, readFile, realpath, writeFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import { z } from "zod";
import {
  loadBundledSkillFrom,
  readBundledSkillResourceFrom,
} from "../../packages/cli/src/public/skills";
import type { BaselineInsertionPlan } from "./baseline-insertion";
import {
  CampaignArtifactError,
  CampaignArtifactStore,
  type CampaignManifest,
  CampaignManifestSchema,
  type CampaignModelProvenance,
  type CampaignOptimizerModelSource,
  type CampaignSourceSurface,
  type PublicFeedback,
  type SourceFence,
  campaignCandidateHash,
  campaignCandidateSurface,
  composeCampaignManifest,
  feedbackTrajectories,
  manifestHash,
  parsePublicFeedback,
  replaceCampaignBody,
  replaceCampaignBodyAndDescription,
  sha256Text,
  validateCampaignManifestAgainstSurface,
} from "./campaign-artifacts";
import {
  CANONICAL_SKILLS,
  type CanonicalSkill,
  buildSkillCatalog,
} from "./catalog";
import {
  JsonValueSchema,
  Sha256Schema,
  contractHash,
} from "./contracts/common";
import { type EpisodeRequest, EpisodeRequestSchema } from "./contracts/episode";
import { EvidenceIndexSchema } from "./contracts/evidence";
import {
  type ScreenCell,
  type ScreenSample,
  runDevelopmentScreen,
} from "./development-screen";
import { probeFixtureReadiness } from "./fixture-readiness";
import { materializeFixtureRun } from "./fixtures/materialize";
import {
  defaultEvaluateHeldOut,
  heldOutTaskSpecs,
} from "./held-out-evaluation";
import {
  runCapabilityCanary,
  runPreflight,
  sourceWorktreeIsClean,
} from "./preflight";
import { campaignSurface } from "./real-workflow";
import { taskScopedPublicSkillDescriptors } from "./real-workflow-setup";
import {
  type PublicTaskDescriptor,
  canonicalHash,
} from "./real-workflow-types";
import {
  DEFAULT_CELL_TIMEOUT_MS,
  MAX_CELL_TIMEOUT_MS,
  isValidCellTimeoutMs,
} from "./runtime/cell-timeout";
import {
  type CompletedCodexCell,
  runCodexCell,
} from "./runtime/codex-cell-runner";
import {
  type CodexEpisodeReceipt,
  CodexEpisodeReceiptSchema,
  ProtocolFailureSchema,
} from "./runtime/codex-episode";
import { deterministicVariantLabel } from "./runtime/codex-events";
import {
  type CodexOptimizerOptions,
  runCodexSkillOptStep,
} from "./runtime/codex-optimizer";
import { createCodexRuntimeLease } from "./runtime/codex-runtime";
import { PublicTaskClaimSchema } from "./runtime/file-bridge";
import { taskFinalStateRequests } from "./runtime/final-state-requests";
import {
  ModelIdSchema,
  ReasoningEffortSchema,
  type SkillOptModelConfig,
  activeSkillOptModelConfig,
  assertSkillOptModelsReadyForPaidWork,
} from "./runtime/models";
import type { CapabilityCanaryReceipt } from "./runtime/permissions";
import {
  type SkillAssemblyReceipt,
  assembleCanonicalSkills,
} from "./runtime/skill-assembly";
import {
  SKILLOPT_HOSTS,
  type SkillOptHost,
  hostFromPreflightVersion,
  selectedSkillOptHost,
} from "./runtime/skillopt-host";
import { resolveTaskFixture } from "./runtime/task-fixture";
import { type NoiseFloor, judgeFamily } from "./scoring/family-gate";
import { initializeTargetEpisodeBudget } from "./target-episode-budget";

/**
 * The model profile pinned by the operator environment for this process.
 * Campaign cohort hashes and stored evaluations bind to it, so a profile change
 * between campaign commands is rejected as a model mismatch.
 */
export function campaignModelProfile(): SkillOptModelConfig {
  const config = activeSkillOptModelConfig();
  return {
    targetModel: config.targetModel,
    targetReasoningEffort: config.targetReasoningEffort,
    optimizerModel: config.optimizerModel,
    optimizerReasoningEffort: config.optimizerReasoningEffort,
  };
}

/**
 * The agent harness a campaign command ran on, with the host CLI version its
 * preflight captured (`null` for commands without a preflight).
 */
export type CampaignHostRecord = Readonly<{
  id: SkillOptHost;
  cliVersion: string | null;
}>;

const CampaignHostRecordSchema = z
  .object({
    id: z.enum(SKILLOPT_HOSTS),
    cliVersion: z.string().min(1).nullable(),
  })
  .strict();

export function campaignHost(
  host: SkillOptHost | undefined,
  env: NodeJS.ProcessEnv | undefined,
): CampaignHostRecord {
  return {
    id: host ?? selectedSkillOptHost(env ?? process.env),
    cliVersion: null,
  };
}

export function withCliVersion(
  host: CampaignHostRecord,
  preflight: Readonly<{ codexVersion?: string | null }>,
): CampaignHostRecord {
  const version = preflight.codexVersion;
  return {
    id: host.id,
    cliVersion:
      typeof version === "string" && version.trim() !== ""
        ? version.trim()
        : null,
  };
}

export type CampaignCommand =
  | "revise"
  | "compose"
  | "evaluate"
  | "confirm"
  | "package"
  | "held-out";
type EvaluationCommand = "evaluate" | "confirm";

export type CampaignCell = Readonly<{
  runId: string;
  pairKey: string;
  taskId: string;
  family: string;
  localRep: 1 | 2 | 3;
  variant: "baseline" | `candidate-${number}`;
  bodyHash: string;
  score: number;
  hardPass: boolean;
  criticalFailures: readonly string[];
  securityFailures: readonly string[];
  receiptStatus: CodexEpisodeReceipt["result"]["status"];
  receiptPath: string;
  receiptSha256: string;
  artifactDirectory: string;
  artifactRefs: readonly CampaignArtifactRef[];
  requestPath: string;
  requestSha256: string;
  requestHash: string;
  bodyLabel: string;
  runLockHash: string;
  usage: z.infer<typeof JsonValueSchema>;
  violations: readonly string[];
  isolationSentinels: readonly string[];
  /** The first required MCP call the cell never made (public tool + position). */
  protocolFailure?: CampaignProtocolFailure;
}>;

type CampaignProtocolFailure = z.infer<typeof ProtocolFailureSchema>;

type CampaignArtifactRef = Readonly<{
  name: string;
  path: string;
  sha256: string;
}>;

type CampaignSample = ScreenSample & {
  receiptStatus: CodexEpisodeReceipt["result"]["status"];
  receiptSha256: string;
  artifactDirectory: string;
  artifactRefs: readonly CampaignArtifactRef[];
  requestPath: string;
  requestSha256: string;
  requestHash: string;
  bodyLabel: string;
  runLockHash: string;
  usage: z.infer<typeof JsonValueSchema>;
  violations: readonly string[];
  isolationSentinels: readonly string[];
  protocolFailure?: CampaignProtocolFailure;
};

type CampaignEvidenceFields = Omit<CampaignSample, keyof ScreenSample>;

const CampaignArtifactRefSchema = z
  .object({
    name: z.string().min(1),
    path: z.string().min(1),
    sha256: Sha256Schema,
  })
  .strict();

const CampaignRequestBindingSchema = z
  .object({
    schemaVersion: z.literal("1.0.0"),
    artifactType: z.literal("skillopt-campaign-request-binding"),
    request: EpisodeRequestSchema,
    requestHash: Sha256Schema,
    bodyHash: Sha256Schema,
    bodyLabel: z.string().regex(/^variant-[a-f0-9]{16}$/),
  })
  .strict();

/**
 * Splits an evaluation may run on. Held-out is deliberately absent: it is
 * reachable only through the held-out route and its guards.
 */
export const EVALUATION_SPLITS = ["development", "train"] as const;
export type EvaluationSplit = (typeof EVALUATION_SPLITS)[number];

const CampaignCellSchema = zCellSchema();
const FamilyAggregateSchema = zFamilyAggregateSchema();
const ArmAggregateSchema = zArmAggregateSchema();
const CampaignEvaluationSchema = zEvaluationSchema();

export type CampaignEvaluation = ReturnType<
  typeof CampaignEvaluationSchema.parse
>;
type CampaignState = Readonly<{
  schemaVersion: "1.0.0";
  artifactType: "skillopt-campaign-state";
  command: CampaignCommand;
  runId: string;
  status: "running" | "failed";
  attemptedCells: number;
  cells: readonly CampaignCell[];
  error?: string;
}>;

class CampaignScreenFailure extends Error {
  readonly name = "CampaignScreenFailure";

  constructor(
    readonly attemptedCells: number,
    readonly cells: readonly CampaignCell[],
    cause: unknown,
  ) {
    super(cause instanceof Error ? cause.message : String(cause), { cause });
  }
}

/** Which tasks an evaluation measures, and the per-cell wall-clock limit. */
export type EvaluationCohort = Readonly<{
  split: EvaluationSplit;
  /** Sorted, unique; undefined means every family of the split. */
  families?: readonly string[];
  cellTimeoutMs: number;
}>;

/** The catalog tasks of a cohort, in catalog order. */
function cohortCatalogTasks(
  skill: CanonicalSkill,
  cohort: Pick<EvaluationCohort, "split" | "families">,
) {
  return buildSkillCatalog(skill).filter(
    (task) =>
      task.split === cohort.split &&
      (cohort.families === undefined || cohort.families.includes(task.family)),
  );
}

/**
 * Validate operator-chosen cohort options before any artifact or paid work.
 * Anything but the two public splits is refused, so held-out stays behind the
 * held-out route.
 */
function resolveCohort(
  skill: CanonicalSkill,
  options: Readonly<{
    split?: string;
    families?: readonly string[];
    cellTimeoutMs?: number;
  }>,
): EvaluationCohort {
  const split = options.split ?? "development";
  if (!(EVALUATION_SPLITS as readonly string[]).includes(split))
    throw new CampaignArtifactError("cohort_split_invalid");
  const cellTimeoutMs = options.cellTimeoutMs ?? DEFAULT_CELL_TIMEOUT_MS;
  if (!isValidCellTimeoutMs(cellTimeoutMs))
    throw new CampaignArtifactError("cell_timeout_invalid");
  let families: readonly string[] | undefined;
  if (options.families !== undefined) {
    families = [...new Set(options.families)].sort();
    if (families.length === 0)
      throw new CampaignArtifactError("cohort_family_empty");
    const known = new Set(
      buildSkillCatalog(skill)
        .filter((task) => task.split === split)
        .map((task) => task.family),
    );
    if (families.some((family) => !known.has(family)))
      throw new CampaignArtifactError("cohort_family_unknown");
  }
  return {
    split: split as EvaluationSplit,
    ...(families === undefined ? {} : { families }),
    cellTimeoutMs,
  };
}

/** The cohort a stored evaluation ran on; legacy ones ran on development. */
function evaluationCohort(
  context: Readonly<{
    split?: EvaluationSplit;
    families?: readonly string[];
    cellTimeoutMs?: number;
  }>,
): EvaluationCohort {
  return {
    split: context.split ?? "development",
    ...(context.families === undefined ? {} : { families: context.families }),
    cellTimeoutMs: context.cellTimeoutMs ?? DEFAULT_CELL_TIMEOUT_MS,
  };
}

/** True when an evaluation measured every development task. */
function isFullDevelopmentCohort(
  cohort: Pick<EvaluationCohort, "split" | "families">,
): boolean {
  return cohort.split === "development" && cohort.families === undefined;
}

export type CampaignRuntime = Readonly<{
  fixtureRunRoot: string;
  codexExecutable: string;
  bwrapExecutable: string;
  hiddenMarkers?: readonly string[];
  pricingHash?: string;
  priceAmount?: number;
  timeoutMs?: number;
}>;

type EvaluateSampleInput = Readonly<{
  variant: Parameters<typeof runDevelopmentScreen>[0]["variants"][number];
  task: PublicTaskDescriptor;
  replicate: 1 | 2 | 3;
  skill: CanonicalSkill;
  sourceWorktree: string;
  artifactRoot: string;
  runId: string;
  runLockHash: string;
  env: NodeJS.ProcessEnv;
  runtime: CampaignRuntime;
  runCell: typeof runCodexCell;
  resolveFixture: typeof resolveTaskFixture;
}>;

export type CampaignDependencies = Readonly<{
  sourceClean: typeof sourceWorktreeIsClean;
  sourceFence: (root: string) => Promise<SourceFence>;
  surface: typeof campaignSurface;
  runPreflight: typeof runPreflight;
  runCanary: typeof runCapabilityCanary;
  fixtureReadiness: (workspace: string, cliRoot: string) => Promise<void>;
  materializeFixtures: (input: {
    runRoot: string;
    sourceRoot: string;
    skill: CanonicalSkill;
  }) => Promise<string>;
  /**
   * Materializes the skill's held-out tasks, and nothing public, into a fresh
   * fixture root. Only the held-out command calls it.
   */
  materializeHeldOutFixtures: (input: {
    runRoot: string;
    sourceRoot: string;
    skill: CanonicalSkill;
  }) => Promise<string>;
  /** The held-out matrix: reservation, cells, completeness and receipt. */
  evaluateHeldOut: typeof defaultEvaluateHeldOut;
  initializeBudget: typeof initializeTargetEpisodeBudget;
  createRuntimeLease: typeof createCodexRuntimeLease;
  /** Public task descriptors of one split; development unless told otherwise. */
  developmentTasks: (
    fixtureRunRoot: string,
    skill: CanonicalSkill,
    split?: EvaluationSplit,
  ) => Promise<readonly PublicTaskDescriptor[]>;
  evaluateSample: (input: EvaluateSampleInput) => Promise<CampaignSample>;
  runCell: typeof runCodexCell;
  resolveFixture: typeof resolveTaskFixture;
  verifyCell: (
    cell: CampaignCell,
    artifactRoot: string,
    expectedRunLockHash: string,
  ) => Promise<void>;
  runOptimizerStep: typeof runCodexSkillOptStep;
  /** Provenance name of `runOptimizerStep`, recorded in revise manifests. */
  optimizerModelSource: CampaignOptimizerModelSource;
  readOptimizerParagraph: (artifactRoot: string) => Promise<string>;
  readModelReceipt: (
    artifactRoot: string,
  ) => Promise<Record<string, z.infer<typeof JsonValueSchema>>>;
  assemble: typeof assembleCanonicalSkills;
}>;

function zCellSchema() {
  return z
    .object({
      runId: z.string().min(1),
      pairKey: z.string().min(1),
      taskId: z.string().min(1),
      family: z.string().min(1),
      localRep: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      variant: z.string().regex(/^(?:baseline|candidate-[1-3])$/),
      bodyHash: Sha256Schema,
      score: z.number().min(0).max(100),
      hardPass: z.boolean(),
      criticalFailures: z.array(z.string()),
      securityFailures: z.array(z.string()),
      receiptStatus: z.enum([
        "completed",
        "behavioral-failure",
        "infrastructure-failure",
        "interrupted",
        "budget-exhausted",
        "evidence-conflict",
      ]),
      receiptPath: z.string().min(1),
      receiptSha256: Sha256Schema,
      artifactDirectory: z.string().min(1),
      artifactRefs: z.array(CampaignArtifactRefSchema),
      requestPath: z.string().min(1),
      requestSha256: Sha256Schema,
      requestHash: Sha256Schema,
      bodyLabel: z.string().regex(/^variant-[a-f0-9]{16}$/),
      runLockHash: Sha256Schema,
      usage: JsonValueSchema,
      violations: z.array(z.string()),
      isolationSentinels: z.array(z.string()),
      protocolFailure: ProtocolFailureSchema.optional(),
    })
    .strict();
}

function zFamilyAggregateSchema() {
  return z
    .object({
      mean: z.number().min(0).max(100),
      hardPasses: z.number().int().nonnegative(),
      cells: z.number().int().nonnegative(),
    })
    .strict();
}

function zArmAggregateSchema() {
  return z
    .object({
      variant: z.string().regex(/^(?:baseline|candidate-[1-3])$/),
      bodyHash: Sha256Schema,
      mean: z.number().min(0).max(100),
      hardPasses: z.number().int().nonnegative(),
      securityFailures: z.number().int().nonnegative(),
      cells: z.number().int().nonnegative(),
      families: z.record(z.string(), FamilyAggregateSchema),
    })
    .strict();
}

function zEvaluationSchema() {
  const context = z
    .object({
      sourceHead: z.string().regex(/^[0-9a-f]{7,64}$/),
      sourceTreeHash: Sha256Schema,
      sourceFileCount: z.number().int().positive(),
      baselineBodyHash: Sha256Schema,
      frontmatterHash: Sha256Schema,
      resourcesHash: Sha256Schema,
      repeats: z.union([z.literal(1), z.literal(2), z.literal(3)]),
      maxTargetEpisodes: z.number().int().positive(),
      taskCatalogHash: Sha256Schema,
      cohortBindingHash: Sha256Schema,
      /**
       * Wall-clock limit of every target cell in the evaluation. Absent on
       * evaluations that predate the option, which ran with the default.
       */
      cellTimeoutMs: z
        .number()
        .int()
        .positive()
        .max(MAX_CELL_TIMEOUT_MS)
        .optional(),
      /**
       * Split the cells ran on. Absent on evaluations that predate the
       * option, which always ran on development. Held-out is not expressible.
       */
      split: z.enum(EVALUATION_SPLITS).optional(),
      /** Families the cohort was restricted to; absent for every family. */
      families: z.array(z.string().min(1)).min(1).optional(),
      host: CampaignHostRecordSchema.optional(),
      /** Per-family pass-rate gap between two baseline arms. */
      noiseFloor: z
        .record(z.string().min(1), z.number().min(0).max(1))
        .optional(),
      model: z
        .object({
          targetModel: ModelIdSchema,
          targetReasoningEffort: ReasoningEffortSchema,
          optimizerModel: ModelIdSchema,
          optimizerReasoningEffort: ReasoningEffortSchema,
        })
        .strict(),
    })
    .strict();
  return z
    .object({
      schemaVersion: z.literal("1.0.0"),
      artifactType: z.literal("skillopt-campaign-evaluation"),
      command: z.union([z.literal("evaluate"), z.literal("confirm")]),
      status: z.union([z.literal("complete"), z.literal("failed")]),
      runId: z.string().min(1),
      skill: z.enum(CANONICAL_SKILLS),
      baselineBody: z.string().min(1),
      candidates: z.array(CampaignManifestSchema).min(1).max(3),
      context,
      cells: z.array(CampaignCellSchema),
      aggregate: z
        .object({
          baseline: ArmAggregateSchema,
          candidates: z.array(ArmAggregateSchema).min(1).max(3),
          noRegression: z.boolean(),
          regressions: z.array(z.string()),
          underpowered: z.array(z.string()).optional(),
        })
        .strict(),
      runs: z
        .array(
          z
            .object({
              runId: z.string().min(1),
              kind: z.enum(["new", "prior"]),
              cellCount: z.number().int().nonnegative(),
              repeats: z.union([z.literal(1), z.literal(2), z.literal(3)]),
              artifactRoot: z.string().min(1),
            })
            .strict(),
        )
        .min(1),
      pairings: z.array(
        z
          .object({
            runId: z.string().min(1),
            taskId: z.string().min(1),
            localRep: z.union([z.literal(1), z.literal(2), z.literal(3)]),
            candidateIndex: z.number().int().min(1).max(3),
            baselineBodyHash: Sha256Schema,
            candidateBodyHash: Sha256Schema,
          })
          .strict(),
      ),
      contentHash: Sha256Schema,
    })
    .strict();
}

function assertNoPaidFlag(): never {
  throw new CampaignArtifactError("allow_paid_required");
}

export function sameFence(left: SourceFence, right: SourceFence): boolean {
  return (
    left.head === right.head &&
    left.treeHash === right.treeHash &&
    left.files === right.files
  );
}

function campaignPairKey(
  runId: string,
  taskId: string,
  localRep: number,
): string {
  return `${runId}:${taskId}:${localRep}`;
}

function campaignCells(
  runId: string,
  cells: readonly (ScreenCell & Partial<CampaignEvidenceFields>)[],
  baselineHash: string,
  candidateHashes: readonly string[],
  expectedRunLockHash: string,
): CampaignCell[] {
  return cells.map((cell) => {
    if (
      !Number.isInteger(cell.replicate) ||
      cell.replicate < 1 ||
      cell.replicate > 3
    ) {
      throw new CampaignArtifactError("cell_replicate_invalid");
    }
    const candidateIndex = candidateHashes.indexOf(cell.bodyHash);
    const variant =
      cell.bodyHash === baselineHash
        ? "baseline"
        : candidateIndex >= 0
          ? (`candidate-${candidateIndex + 1}` as const)
          : undefined;
    if (variant === undefined)
      throw new CampaignArtifactError("cell_body_unbound");
    const evidence = cell as ScreenCell & CampaignEvidenceFields;
    if (
      evidence.receiptStatus === undefined ||
      evidence.receiptSha256 === undefined ||
      evidence.artifactDirectory === undefined ||
      evidence.artifactRefs === undefined ||
      evidence.requestPath === undefined ||
      evidence.requestSha256 === undefined ||
      evidence.requestHash === undefined ||
      evidence.bodyLabel === undefined ||
      evidence.runLockHash === undefined ||
      evidence.usage === undefined ||
      evidence.violations === undefined ||
      evidence.isolationSentinels === undefined
    ) {
      throw new CampaignArtifactError("cell_evidence_missing");
    }
    if (evidence.runLockHash !== expectedRunLockHash)
      throw new CampaignArtifactError("cell_run_lock_mismatch");
    return {
      runId,
      pairKey: campaignPairKey(runId, cell.taskId, cell.replicate),
      taskId: cell.taskId,
      family: cell.family,
      localRep: cell.replicate as 1 | 2 | 3,
      variant,
      bodyHash: cell.bodyHash,
      score: cell.score,
      hardPass: cell.hardPass,
      criticalFailures: [...cell.criticalFailures],
      securityFailures: [...(cell.securityFailures ?? [])],
      receiptStatus: evidence.receiptStatus,
      receiptPath: cell.receiptPath,
      receiptSha256: evidence.receiptSha256,
      artifactDirectory: evidence.artifactDirectory,
      artifactRefs: [...evidence.artifactRefs],
      requestPath: evidence.requestPath,
      requestSha256: evidence.requestSha256,
      requestHash: evidence.requestHash,
      bodyLabel: evidence.bodyLabel,
      runLockHash: evidence.runLockHash,
      usage: JsonValueSchema.parse(evidence.usage),
      violations: [...evidence.violations],
      isolationSentinels: [...evidence.isolationSentinels],
      ...(evidence.protocolFailure === undefined
        ? {}
        : { protocolFailure: evidence.protocolFailure }),
    };
  });
}

function summarizeArm(
  variant: string,
  bodyHash: string,
  cells: readonly CampaignCell[],
): z.infer<typeof ArmAggregateSchema> {
  const scoped = cells.filter((cell) => cell.variant === variant);
  const families: Record<string, z.infer<typeof FamilyAggregateSchema>> = {};
  for (const family of new Set(scoped.map((cell) => cell.family))) {
    const familyCells = scoped.filter((cell) => cell.family === family);
    families[family] = {
      mean:
        familyCells.reduce((sum, cell) => sum + cell.score, 0) /
        familyCells.length,
      hardPasses: familyCells.filter((cell) => cell.hardPass).length,
      cells: familyCells.length,
    };
  }
  return {
    variant,
    bodyHash,
    mean:
      scoped.length === 0
        ? 0
        : scoped.reduce((sum, cell) => sum + cell.score, 0) / scoped.length,
    hardPasses: scoped.filter((cell) => cell.hardPass).length,
    securityFailures: scoped.filter((cell) => cell.securityFailures.length > 0)
      .length,
    cells: scoped.length,
    families,
  };
}

function compareAggregates(
  baseline: z.infer<typeof ArmAggregateSchema>,
  candidates: readonly z.infer<typeof ArmAggregateSchema>[],
  noiseFloor: Readonly<Record<string, number>> = {},
): {
  noRegression: boolean;
  regressions: string[];
  underpowered: string[];
} {
  const regressions: string[] = [];
  // Families too small to judge are reported, not counted as regressions.
  const underpowered: string[] = [];
  for (const candidate of candidates) {
    if (candidate.mean < baseline.mean)
      regressions.push(`${candidate.variant}:mean`);
    if (candidate.hardPasses < baseline.hardPasses)
      regressions.push(`${candidate.variant}:hardPasses`);
    if (candidate.securityFailures > 0)
      regressions.push(`${candidate.variant}:security`);
    // Families are judged on pooled pass rates, never on single cells.
    for (const [family, base] of Object.entries(baseline.families)) {
      if (candidate.families[family] === undefined) {
        regressions.push(`${candidate.variant}:family:${family}`);
        continue;
      }
      const judgement = judgeFamily(
        family,
        base,
        candidate.families[family],
        noiseFloor[family],
      );
      if (judgement.verdict === "regressed")
        regressions.push(`${candidate.variant}:family:${family}`);
      if (judgement.verdict === "underpowered")
        underpowered.push(`${candidate.variant}:family:${family}`);
    }
  }
  return {
    noRegression: regressions.length === 0,
    regressions,
    underpowered,
  };
}

function buildPairings(
  cells: readonly CampaignCell[],
  candidateHashes: readonly string[],
  baselineHash: string,
): z.infer<ReturnType<typeof zEvaluationSchema>>["pairings"] {
  const pairings: Array<{
    runId: string;
    taskId: string;
    localRep: 1 | 2 | 3;
    candidateIndex: number;
    baselineBodyHash: string;
    candidateBodyHash: string;
  }> = [];
  for (const runId of new Set(cells.map((cell) => cell.runId))) {
    const scoped = cells.filter((cell) => cell.runId === runId);
    for (const candidateHash of candidateHashes) {
      const candidateIndex = candidateHashes.indexOf(candidateHash) + 1;
      for (const base of scoped.filter(
        (cell) => cell.bodyHash === baselineHash,
      )) {
        const candidate = scoped.find(
          (cell) =>
            cell.taskId === base.taskId &&
            cell.localRep === base.localRep &&
            cell.bodyHash === candidateHash,
        );
        if (candidate === undefined)
          throw new CampaignArtifactError("pairing_missing");
        pairings.push({
          runId,
          taskId: base.taskId,
          localRep: base.localRep,
          candidateIndex,
          baselineBodyHash: base.bodyHash,
          candidateBodyHash: candidate.bodyHash,
        });
      }
    }
  }
  return pairings;
}

function canonicalValueHash(value: unknown): string {
  return contractHash(JsonValueSchema.parse(value));
}

function assertDerivedEvaluationConsistent(
  evaluation: CampaignEvaluation,
): void {
  const cells = evaluation.cells as readonly CampaignCell[];
  const baselineHash = sha256Text(evaluation.baselineBody);
  const candidateHashes = evaluation.candidates.map(campaignCandidateHash);
  const baseline = summarizeArm("baseline", baselineHash, cells);
  const candidates = candidateHashes.map((hash, index) =>
    summarizeArm(`candidate-${index + 1}`, hash, cells),
  );
  const recomputedAggregate = {
    baseline,
    candidates,
    ...compareAggregates(baseline, candidates, evaluation.context.noiseFloor),
  };
  if (
    canonicalValueHash(evaluation.aggregate) !==
    canonicalValueHash(recomputedAggregate)
  ) {
    throw new CampaignArtifactError("evaluation_aggregate_mismatch");
  }
  const persistedPairings = evaluation.pairings
    .map((pairing) => canonicalValueHash(pairing))
    .sort();
  const recomputedPairings = buildPairings(cells, candidateHashes, baselineHash)
    .map((pairing) => canonicalValueHash(pairing))
    .sort();
  if (
    persistedPairings.length !== recomputedPairings.length ||
    persistedPairings.some((hash, index) => hash !== recomputedPairings[index])
  ) {
    throw new CampaignArtifactError("evaluation_pairing_mismatch");
  }
  const familyByTask = new Map(
    cohortCatalogTasks(
      evaluation.skill,
      evaluationCohort(evaluation.context),
    ).map((task) => [task.id, task.family]),
  );
  for (const cell of cells) {
    const family = familyByTask.get(cell.taskId);
    if (family === undefined || family !== cell.family)
      throw new CampaignArtifactError("evaluation_family_mismatch");
  }
  const runIds = new Set(evaluation.runs.map((run) => run.runId));
  for (const run of evaluation.runs) {
    const runCells = cells.filter((cell) => cell.runId === run.runId);
    const repeats = runCells.reduce(
      (max, cell) => Math.max(max, cell.localRep),
      0,
    );
    if (runCells.length !== run.cellCount || repeats !== run.repeats) {
      throw new CampaignArtifactError("evaluation_run_summary_mismatch");
    }
  }
  for (const cell of cells) {
    if (!runIds.has(cell.runId))
      throw new CampaignArtifactError("evaluation_run_summary_mismatch");
  }
}

type CampaignCohort = Readonly<{
  runId: string;
  repeats: 1 | 2 | 3;
  artifactRoot: string;
}>;

function validateCellSet(
  cells: readonly CampaignCell[],
  cohorts: readonly CampaignCohort[],
  tasks: readonly Pick<PublicTaskDescriptor, "id" | "family">[],
  baselineHash: string,
  candidateHashes: readonly string[],
): void {
  const expected = cohorts.reduce(
    (total, cohort) =>
      total + cohort.repeats * tasks.length * (candidateHashes.length + 1),
    0,
  );
  if (cells.length !== expected)
    throw new CampaignArtifactError("cell_count_mismatch");
  const keys = new Set<string>();
  for (const cell of cells) {
    const cohort = cohorts.find((candidate) => candidate.runId === cell.runId);
    if (cohort === undefined)
      throw new CampaignArtifactError("cell_run_unbound");
    if (cell.localRep > cohort.repeats)
      throw new CampaignArtifactError("cell_repeat_unbound");
    const task = tasks.find((candidate) => candidate.id === cell.taskId);
    if (task === undefined)
      throw new CampaignArtifactError("cell_task_unbound");
    if (task.family !== cell.family)
      throw new CampaignArtifactError("cell_family_mismatch");
    if (
      cell.pairKey !== campaignPairKey(cell.runId, cell.taskId, cell.localRep)
    ) {
      throw new CampaignArtifactError("cell_pair_key_mismatch");
    }
    const variantHash =
      cell.variant === "baseline"
        ? baselineHash
        : candidateHashes[Number(cell.variant.slice(-1)) - 1];
    if (variantHash !== cell.bodyHash)
      throw new CampaignArtifactError("cell_hash_binding_mismatch");
    const unique = `${cell.runId}:${cell.taskId}:${cell.localRep}:${cell.variant}`;
    if (keys.has(unique)) throw new CampaignArtifactError("cell_duplicate");
    keys.add(unique);
  }
}

/**
 * The candidate fields a cohort binds to. Body-only manifests keep their
 * original shape so existing cohort hashes are unchanged; a described
 * candidate also binds its description and resulting frontmatter.
 */
function candidateBinding(manifest: CampaignManifest) {
  return {
    skill: manifest.skill,
    baselineBodyHash: manifest.baselineBodyHash,
    frontmatterHash: manifest.frontmatterHash,
    resourcesHash: manifest.resourcesHash,
    frozenBodyHash: manifest.frozenBodyHash,
    ...(manifest.candidateFrontmatterHash === undefined ||
    manifest.frozenDescriptionHash === undefined
      ? {}
      : {
          frozenDescriptionHash: manifest.frozenDescriptionHash,
          candidateFrontmatterHash: manifest.candidateFrontmatterHash,
        }),
  };
}

function evaluationBinding(evaluation: CampaignEvaluation) {
  return {
    skill: evaluation.skill,
    baselineBody: evaluation.baselineBody,
    candidates: evaluation.candidates.map(candidateBinding),
    context: {
      sourceHead: evaluation.context.sourceHead,
      sourceTreeHash: evaluation.context.sourceTreeHash,
      sourceFileCount: evaluation.context.sourceFileCount,
      baselineBodyHash: evaluation.context.baselineBodyHash,
      frontmatterHash: evaluation.context.frontmatterHash,
      resourcesHash: evaluation.context.resourcesHash,
      taskCatalogHash: evaluation.context.taskCatalogHash,
      model: evaluation.context.model,
    },
  } as const;
}

function sealEvaluation(
  input: Readonly<Record<string, unknown>>,
): CampaignEvaluation {
  const contentHash = contractHash(JsonValueSchema.parse(input));
  return CampaignEvaluationSchema.parse({ ...input, contentHash });
}

export function parseCompleteCampaignEvaluation(
  value: unknown,
): CampaignEvaluation {
  const parsed = CampaignEvaluationSchema.parse(value);
  if (parsed.status !== "complete")
    throw new CampaignArtifactError("evaluation_not_complete");
  const { contentHash: _contentHash, ...body } = parsed;
  if (contractHash(JsonValueSchema.parse(body)) !== parsed.contentHash) {
    throw new CampaignArtifactError("evaluation_content_hash_mismatch");
  }
  return parsed;
}

export async function readCompleteCampaignEvaluation(
  path: string,
): Promise<CampaignEvaluation> {
  try {
    return parseCompleteCampaignEvaluation(
      JSON.parse(await readFile(resolve(path), "utf8")),
    );
  } catch (error) {
    if (error instanceof CampaignArtifactError) throw error;
    throw new CampaignArtifactError("evaluation_invalid");
  }
}

/**
 * The harness an evaluation's cells ran on. Evaluations written before the
 * host was recorded fall back to the newest run's preflight receipt.
 */
export async function campaignEvaluationHost(
  evaluation: CampaignEvaluation,
): Promise<SkillOptHost | undefined> {
  if (evaluation.context.host !== undefined) return evaluation.context.host.id;
  const newest = evaluation.runs.at(-1);
  if (newest === undefined) return undefined;
  try {
    const preflight: unknown = JSON.parse(
      await readFile(join(newest.artifactRoot, "preflight.json"), "utf8"),
    );
    return typeof preflight === "object" && preflight !== null
      ? hostFromPreflightVersion(
          (preflight as Record<string, unknown>).codexVersion,
        )
      : undefined;
  } catch {
    return undefined;
  }
}

/** Refuses evidence produced on a different harness than this run's. */
export async function assertEvaluationHost(
  evaluation: CampaignEvaluation,
  host: SkillOptHost,
  code: "evaluation_host_mismatch" | "package_evidence_host_mismatch",
): Promise<void> {
  const recorded = await campaignEvaluationHost(evaluation);
  if (recorded === undefined)
    throw new CampaignArtifactError("evaluation_host_unrecorded");
  if (recorded !== host) throw new CampaignArtifactError(code);
}

function pathWithin(parent: string, child: string): boolean {
  const path = relative(resolve(parent), resolve(child));
  return path === "" || (!path.startsWith("../") && path !== "..");
}

function requestVariant(
  variant: CampaignCell["variant"] | "baseline" | "one-shot" | "skillopt",
): "baseline" | "skillopt" {
  return variant === "baseline" ? "baseline" : "skillopt";
}

function readAssembledSkillSurface(
  workspace: string,
  skill: CanonicalSkill,
): CampaignSourceSurface {
  const skillsDir = join(workspace, ".agents/skills");
  const bundle = loadBundledSkillFrom(skillsDir, skill);
  const resources = Object.fromEntries(
    [...(bundle.manifest.resources ?? [])]
      .sort()
      .map((resource) => [
        resource,
        readBundledSkillResourceFrom(skillsDir, skill, resource),
      ]),
  );
  return {
    body: bundle.body,
    frontmatterHash: canonicalHash(bundle.manifest),
    resourcesHash: canonicalHash(resources),
  };
}

type VerifiedCampaignArtifacts = Readonly<{
  receipt: CodexEpisodeReceipt;
  receiptStatus: CodexEpisodeReceipt["result"]["status"];
  receiptSha256: string;
  artifactDirectory: string;
  artifactRefs: readonly CampaignArtifactRef[];
  requestPath: string;
  requestSha256: string;
  requestHash: string;
  bodyLabel: string;
  runLockHash: string;
  score: number;
  hardPass: boolean;
  criticalFailures: readonly string[];
  usage: z.infer<typeof JsonValueSchema>;
  violations: readonly string[];
  isolationSentinels: readonly string[];
  protocolFailure?: CampaignProtocolFailure;
}>;

async function readHashedArtifact(
  artifactDirectory: string,
  path: string,
): Promise<{ text: string; sha256: string }> {
  if (!pathWithin(artifactDirectory, join(artifactDirectory, path)))
    throw new CampaignArtifactError("cell_artifact_path_escape");
  const physicalRoot = await realpath(artifactDirectory);
  const physicalPath = await realpath(join(artifactDirectory, path));
  if (!pathWithin(physicalRoot, physicalPath))
    throw new CampaignArtifactError("cell_artifact_symlink_escape");
  const text = await readFile(physicalPath, "utf8");
  return { text, sha256: sha256Text(text) };
}

async function readConfinedText(
  artifactDirectory: string,
  path: string,
  errorCode: string,
): Promise<string> {
  const physicalRoot = await realpath(artifactDirectory);
  const physicalPath = await realpath(path);
  if (!pathWithin(physicalRoot, physicalPath))
    throw new CampaignArtifactError(errorCode);
  return readFile(physicalPath, "utf8");
}

async function verifyCompletedCellArtifacts(
  input: Readonly<{
    completed: Pick<
      CompletedCodexCell,
      "receipt" | "artifactDirectory" | "receiptPath"
    >;
    request: EpisodeRequest;
    bodyHash: string;
    requestPath: string;
    expectedRequestHash: string;
    expectedBodyLabel: string;
  }>,
): Promise<VerifiedCampaignArtifacts> {
  const artifactDirectory = resolve(input.completed.artifactDirectory);
  const receiptPath = resolve(input.completed.receiptPath);
  if (receiptPath !== join(artifactDirectory, "episode-receipt.json"))
    throw new CampaignArtifactError("cell_receipt_path_mismatch");
  const storedReceipt = await readConfinedText(
    artifactDirectory,
    receiptPath,
    "cell_receipt_symlink_escape",
  );
  const receipt = CodexEpisodeReceiptSchema.parse(JSON.parse(storedReceipt));
  if (
    contractHash(JsonValueSchema.parse(receipt)) !==
    contractHash(JsonValueSchema.parse(input.completed.receipt))
  ) {
    throw new CampaignArtifactError("cell_receipt_memory_mismatch");
  }
  const requestText = await readConfinedText(
    artifactDirectory,
    input.requestPath,
    "cell_request_symlink_escape",
  );
  const requestBinding = CampaignRequestBindingSchema.parse(
    JSON.parse(requestText),
  );
  const requestHash = contractHash(
    JsonValueSchema.parse(EpisodeRequestSchema.parse(requestBinding.request)),
  );
  if (
    requestHash !== requestBinding.requestHash ||
    requestHash !== input.expectedRequestHash ||
    contractHash(JsonValueSchema.parse(input.request)) !== requestHash ||
    requestBinding.bodyHash !== input.bodyHash ||
    requestBinding.bodyLabel !== input.expectedBodyLabel
  ) {
    throw new CampaignArtifactError("cell_request_binding_mismatch");
  }
  if (
    receipt.result.episodeId !== input.request.episodeId ||
    receipt.result.runId !== input.request.runId ||
    receipt.result.runLockHash !== input.request.runLockHash ||
    receipt.evidenceIndex.episodeId !== input.request.episodeId ||
    receipt.evidenceIndex.runId !== input.request.runId ||
    receipt.evidenceIndex.runLockHash !== input.request.runLockHash ||
    receipt.variantLabel !== input.expectedBodyLabel ||
    receipt.variantLabel !==
      deterministicVariantLabel(
        input.request.runLockHash,
        input.request.episodeId,
        input.request.variant,
      )
  ) {
    throw new CampaignArtifactError("cell_receipt_binding_mismatch");
  }
  if (
    receipt.result.evidenceIndexHash !==
    contractHash(JsonValueSchema.parse(receipt.evidenceIndex))
  ) {
    throw new CampaignArtifactError("cell_evidence_index_hash_mismatch");
  }
  const artifactRefs = Object.entries(receipt.artifacts).map(
    ([name, reference]) => ({
      name,
      path: reference.path,
      sha256: reference.sha256,
    }),
  );
  for (const reference of Object.values(receipt.artifacts)) {
    const artifact = await readHashedArtifact(
      artifactDirectory,
      reference.path,
    );
    if (artifact.sha256 !== reference.sha256)
      throw new CampaignArtifactError("cell_artifact_hash_mismatch");
    if (reference.path === receipt.artifacts.evidenceIndex.path) {
      const evidenceIndex = EvidenceIndexSchema.parse(
        JSON.parse(artifact.text),
      );
      if (
        contractHash(JsonValueSchema.parse(evidenceIndex)) !==
        receipt.result.evidenceIndexHash
      ) {
        throw new CampaignArtifactError(
          "cell_evidence_index_artifact_mismatch",
        );
      }
    }
  }
  return {
    receipt,
    receiptStatus: receipt.result.status,
    receiptSha256: sha256Text(storedReceipt),
    artifactDirectory,
    artifactRefs,
    requestPath: resolve(input.requestPath),
    requestSha256: sha256Text(requestText),
    requestHash,
    bodyLabel: receipt.variantLabel,
    runLockHash: receipt.result.runLockHash,
    score: receipt.result.score,
    hardPass: receipt.result.hardPass,
    criticalFailures: receipt.result.criticalFailures,
    usage: receipt.result.usage,
    violations: receipt.violations,
    isolationSentinels: receipt.result.criticalFailures.filter((failure) =>
      /^(?:isolation|sentinel)(?:-|$)/.test(failure),
    ),
    ...(receipt.protocolFailure === undefined
      ? {}
      : { protocolFailure: receipt.protocolFailure }),
  };
}

async function verifyPersistedCampaignCell(
  cell: CampaignCell,
  artifactRoot: string,
  expectedRunLockHash: string,
): Promise<void> {
  if (cell.runLockHash !== expectedRunLockHash)
    throw new CampaignArtifactError("prior_cell_run_lock_mismatch");
  if (!pathWithin(artifactRoot, cell.artifactDirectory))
    throw new CampaignArtifactError("prior_cell_artifact_root_mismatch");
  const physicalArtifactRoot = await realpath(artifactRoot);
  const physicalArtifactDirectory = await realpath(cell.artifactDirectory);
  if (!pathWithin(physicalArtifactRoot, physicalArtifactDirectory))
    throw new CampaignArtifactError("prior_cell_artifact_symlink_escape");
  const requestText = await readConfinedText(
    cell.artifactDirectory,
    cell.requestPath,
    "prior_cell_request_symlink_escape",
  );
  const requestBinding = CampaignRequestBindingSchema.parse(
    JSON.parse(requestText),
  );
  const request = requestBinding.request;
  const verified = await verifyCompletedCellArtifacts({
    completed: {
      receipt: CodexEpisodeReceiptSchema.parse(
        JSON.parse(await readFile(cell.receiptPath, "utf8")),
      ),
      artifactDirectory: cell.artifactDirectory,
      receiptPath: cell.receiptPath,
    },
    request,
    bodyHash: cell.bodyHash,
    requestPath: cell.requestPath,
    expectedRequestHash: cell.requestHash,
    expectedBodyLabel: cell.bodyLabel,
  });
  if (
    verified.receiptStatus !== cell.receiptStatus ||
    verified.receiptSha256 !== cell.receiptSha256 ||
    verified.requestSha256 !== cell.requestSha256 ||
    verified.requestHash !== cell.requestHash ||
    verified.bodyLabel !== cell.bodyLabel ||
    verified.runLockHash !== cell.runLockHash ||
    verified.score !== cell.score ||
    verified.hardPass !== cell.hardPass ||
    contractHash(JsonValueSchema.parse(verified.criticalFailures)) !==
      contractHash(JsonValueSchema.parse(cell.criticalFailures)) ||
    contractHash(JsonValueSchema.parse(verified.usage)) !==
      contractHash(JsonValueSchema.parse(cell.usage)) ||
    contractHash(JsonValueSchema.parse(verified.violations)) !==
      contractHash(JsonValueSchema.parse(cell.violations)) ||
    contractHash(JsonValueSchema.parse(verified.isolationSentinels)) !==
      contractHash(JsonValueSchema.parse(cell.isolationSentinels)) ||
    contractHash(JsonValueSchema.parse(verified.protocolFailure ?? null)) !==
      contractHash(JsonValueSchema.parse(cell.protocolFailure ?? null)) ||
    contractHash(
      JsonValueSchema.parse([
        ...new Set([...verified.violations, ...verified.isolationSentinels]),
      ]),
    ) !== contractHash(JsonValueSchema.parse(cell.securityFailures)) ||
    contractHash(JsonValueSchema.parse(verified.artifactRefs)) !==
      contractHash(JsonValueSchema.parse(cell.artifactRefs))
  ) {
    throw new CampaignArtifactError("prior_cell_evidence_mismatch");
  }
  if (
    request.runId !== cell.runId ||
    request.taskId !== cell.taskId ||
    request.replicate !== cell.localRep ||
    request.variant !== requestVariant(cell.variant)
  ) {
    throw new CampaignArtifactError("prior_cell_request_mismatch");
  }
}

async function defaultEvaluateSample(
  input: EvaluateSampleInput,
): Promise<CampaignSample> {
  const publicClaim = PublicTaskClaimSchema.parse(input.task.publicClaim);
  const fixture = await input.resolveFixture({
    fixtureRunRoot: input.runtime.fixtureRunRoot,
    taskId: input.task.id,
    publicClaim,
  });
  const request = EpisodeRequestSchema.parse({
    schemaVersion: "1.0.0",
    artifactType: "episode-request",
    episodeId: randomUUID(),
    runId: input.runId,
    runLockHash: input.runLockHash,
    variant: requestVariant(input.variant.variant),
    skill: input.skill,
    taskId: input.task.id,
    attempt: 1,
    replicate: input.replicate,
    prompt: fixture.publicClaim.text,
    workspaceFixtureHash: fixture.workspaceHash,
  });
  const artifactDirectory = join(
    input.artifactRoot,
    "episodes",
    request.episodeId,
  );
  const bodyLabel = deterministicVariantLabel(
    request.runLockHash,
    request.episodeId,
    request.variant,
  );
  const requestHash = contractHash(JsonValueSchema.parse(request));
  const requestBinding = CampaignRequestBindingSchema.parse({
    schemaVersion: "1.0.0",
    artifactType: "skillopt-campaign-request-binding",
    request,
    requestHash,
    bodyHash: input.variant.bodyHash,
    bodyLabel,
  });
  const requestPath = join(artifactDirectory, "campaign-request.json");
  const requestText = `${JSON.stringify(requestBinding)}\n`;
  await mkdir(artifactDirectory, { recursive: true, mode: 0o700 });
  await writeFile(requestPath, requestText, { encoding: "utf8", mode: 0o600 });
  const completed = await input.runCell({
    request,
    fixtureRoot: fixture.workspaceRoot,
    sourceWorktree: input.sourceWorktree,
    artifactRoot: input.artifactRoot,
    targetSkill: input.skill,
    candidate:
      input.variant.description === undefined
        ? { body: input.variant.body }
        : { body: input.variant.body, description: input.variant.description },
    codexExecutable: input.runtime.codexExecutable,
    bwrapExecutable: input.runtime.bwrapExecutable,
    env: input.env,
    finalStateRequests: taskFinalStateRequests(
      input.task.id,
      fixture.evaluatorManifest.protocolContract?.exactMigrationApply !==
        undefined,
    ),
    evaluatorManifest: fixture.evaluatorManifest,
    hiddenMarkers: input.runtime.hiddenMarkers ?? [],
    pricingHash: input.runtime.pricingHash ?? "0".repeat(64),
    priceAmount: input.runtime.priceAmount ?? 0,
    timeoutMs: input.runtime.timeoutMs ?? DEFAULT_CELL_TIMEOUT_MS,
  });
  const physicalArtifactRoot = await realpath(input.artifactRoot);
  const physicalArtifactDirectory = await realpath(completed.artifactDirectory);
  if (!pathWithin(physicalArtifactRoot, physicalArtifactDirectory))
    throw new CampaignArtifactError("cell_artifact_root_mismatch");
  const verified = await verifyCompletedCellArtifacts({
    completed,
    request,
    bodyHash: input.variant.bodyHash,
    requestPath,
    expectedRequestHash: requestHash,
    expectedBodyLabel: bodyLabel,
  });
  const securityFailures = [
    ...new Set([...verified.violations, ...verified.isolationSentinels]),
  ];
  return {
    score: verified.score,
    hardPass: verified.hardPass,
    criticalFailures: [...verified.criticalFailures],
    securityFailures,
    receiptPath: completed.receiptPath,
    usage: verified.usage,
    receiptStatus: verified.receiptStatus,
    receiptSha256: verified.receiptSha256,
    artifactDirectory: verified.artifactDirectory,
    artifactRefs: verified.artifactRefs,
    requestPath: verified.requestPath,
    requestSha256: verified.requestSha256,
    requestHash: verified.requestHash,
    bodyLabel: verified.bodyLabel,
    runLockHash: verified.runLockHash,
    violations: [...verified.violations],
    isolationSentinels: [...verified.isolationSentinels],
    ...(verified.protocolFailure === undefined
      ? {}
      : { protocolFailure: verified.protocolFailure }),
  };
}

export const defaultCampaignDependencies: CampaignDependencies = {
  sourceClean: sourceWorktreeIsClean,
  sourceFence: async (root) => {
    const { defaultSourceFence } = await import("./campaign-artifacts");
    return defaultSourceFence(root);
  },
  surface: campaignSurface,
  runPreflight,
  runCanary: runCapabilityCanary,
  fixtureReadiness: probeFixtureReadiness,
  materializeFixtures: async ({ runRoot, sourceRoot, skill }) => {
    return materializeFixtureRun({
      runRoot,
      canonicalSkillRoot: join(sourceRoot, "packages/cli/src/public/skills"),
      publicTasks: buildSkillCatalog(skill).filter(
        (task) => task.split !== "held-out",
      ),
      heldOutTasks: [],
    }).roots.runRoot;
  },
  materializeHeldOutFixtures: async ({ runRoot, sourceRoot, skill }) => {
    return materializeFixtureRun({
      runRoot,
      canonicalSkillRoot: join(sourceRoot, "packages/cli/src/public/skills"),
      publicTasks: [],
      heldOutTasks: heldOutTaskSpecs(skill),
    }).roots.runRoot;
  },
  evaluateHeldOut: defaultEvaluateHeldOut,
  initializeBudget: initializeTargetEpisodeBudget,
  createRuntimeLease: createCodexRuntimeLease,
  developmentTasks: (fixtureRunRoot, skill, split = "development") =>
    taskScopedPublicSkillDescriptors(split, fixtureRunRoot, skill),
  evaluateSample: defaultEvaluateSample,
  runCell: runCodexCell,
  resolveFixture: resolveTaskFixture,
  verifyCell: verifyPersistedCampaignCell,
  runOptimizerStep: runCodexSkillOptStep,
  optimizerModelSource: "runCodexSkillOptStep",
  readOptimizerParagraph: (artifactRoot) =>
    readFile(join(artifactRoot, "accepted-output/model-paragraph.md"), "utf8"),
  readModelReceipt: async (artifactRoot) =>
    JSON.parse(
      await readFile(
        join(artifactRoot, "accepted-output/receipt.json"),
        "utf8",
      ),
    ),
  assemble: assembleCanonicalSkills,
};

export function requirePaid(allowPaid: boolean): void {
  if (!allowPaid) assertNoPaidFlag();
  assertSkillOptModelsReadyForPaidWork();
}

function assertReceiptModels(
  receipt: Readonly<{ targetModel: string; optimizerModel: string }>,
  code: string,
): void {
  const models = activeSkillOptModelConfig();
  if (
    receipt.targetModel !== models.targetModel ||
    receipt.optimizerModel !== models.optimizerModel
  )
    throw new CampaignArtifactError(code);
}

function validateCohortTasks(
  tasks: readonly PublicTaskDescriptor[],
  skill: CanonicalSkill,
  split: EvaluationSplit,
): void {
  const expected = buildSkillCatalog(skill).filter(
    (task) => task.split === split,
  );
  const expectedById = new Map(expected.map((task) => [task.id, task]));
  if (
    tasks.length !== expected.length ||
    tasks.some((task) => task.split !== split) ||
    new Set(tasks.map((task) => task.id)).size !== tasks.length ||
    tasks.some((task) => {
      const canonical = expectedById.get(task.id);
      const publicClaim = PublicTaskClaimSchema.safeParse(task.publicClaim);
      return (
        canonical === undefined ||
        task.family !== canonical.family ||
        !publicClaim.success ||
        publicClaim.data.taskId !== task.id
      );
    })
  ) {
    throw new CampaignArtifactError("development_task_set_invalid");
  }
}

export async function paidPreparation(
  input: Readonly<{
    store: CampaignArtifactStore;
    sourceRoot: string;
    runId: string;
    skill: CanonicalSkill;
    maxTargetEpisodes?: number;
    allowTargetBudget: boolean;
    /** Tasks the paid cells run on; development when omitted. */
    cohort?: Pick<EvaluationCohort, "split" | "families">;
    surfaceBefore: CampaignSourceSurface;
    env: NodeJS.ProcessEnv;
    dependencies: CampaignDependencies;
    beforeCanary?: (input: {
      tasks: readonly PublicTaskDescriptor[];
      fence: SourceFence;
      surface: CampaignSourceSurface;
    }) => Promise<void>;
  }>,
): Promise<
  Readonly<{
    beforeFence: SourceFence;
    fixtureRunRoot?: string;
    budgetEnv: NodeJS.ProcessEnv;
    tasks?: readonly PublicTaskDescriptor[];
    preflight: Awaited<ReturnType<typeof runPreflight>>;
    canary: CapabilityCanaryReceipt;
  }>
> {
  const { store, sourceRoot, runId, skill, dependencies } = input;
  assertSkillOptModelsReadyForPaidWork();
  if (!(await dependencies.sourceClean(sourceRoot, input.env))) {
    throw new CampaignArtifactError("source_not_clean");
  }
  const beforeFence = await dependencies.sourceFence(sourceRoot);
  const readinessRoot = join(store.root, `fixture-readiness-${randomUUID()}`);
  await dependencies.fixtureReadiness(
    readinessRoot,
    join(sourceRoot, "packages/cli"),
  );
  let fixtureRunRoot: string | undefined;
  let budgetEnv: NodeJS.ProcessEnv = {};
  let tasks: readonly PublicTaskDescriptor[] | undefined;
  if (input.allowTargetBudget) {
    if (input.maxTargetEpisodes === undefined)
      throw new CampaignArtifactError("target_budget_required");
    fixtureRunRoot = join(store.root, `fixtures-${randomUUID()}`);
    fixtureRunRoot = await dependencies.materializeFixtures({
      runRoot: fixtureRunRoot,
      sourceRoot,
      skill,
    });
    const cohort = input.cohort ?? { split: "development" as const };
    tasks = await dependencies.developmentTasks(
      fixtureRunRoot,
      skill,
      cohort.split,
    );
    validateCohortTasks(tasks, skill, cohort.split);
    if (cohort.families !== undefined) {
      const wanted = cohort.families;
      tasks = tasks.filter((task) => wanted.includes(task.family));
    }
    budgetEnv = await dependencies.initializeBudget(
      join(store.root, "target-budget"),
      input.maxTargetEpisodes,
    );
  }
  const preflight = await dependencies.runPreflight({
    runId,
    sourceWorktree: sourceRoot,
    artifactRoot: store.root,
    env: input.env,
  });
  await store.writeJson("preflight.json", preflight);
  if (preflight.verdict !== "pass")
    throw new CampaignArtifactError("preflight_no_go");
  assertReceiptModels(preflight, "preflight_model_mismatch");
  const preflightFence = await dependencies.sourceFence(sourceRoot);
  if (!sameFence(beforeFence, preflightFence))
    throw new CampaignArtifactError("source_fence_changed");
  if (!(await dependencies.sourceClean(sourceRoot, input.env)))
    throw new CampaignArtifactError("source_not_clean_before_canary");
  const preCanarySurface = await dependencies.surface(sourceRoot, skill);
  if (
    preCanarySurface.body !== input.surfaceBefore.body ||
    preCanarySurface.frontmatterHash !== input.surfaceBefore.frontmatterHash ||
    preCanarySurface.resourcesHash !== input.surfaceBefore.resourcesHash
  ) {
    throw new CampaignArtifactError("surface_changed");
  }
  if (input.beforeCanary !== undefined && tasks !== undefined) {
    await input.beforeCanary({
      tasks,
      fence: preflightFence,
      surface: preCanarySurface,
    });
  }
  const canary = await dependencies.runCanary({
    runId,
    sourceWorktree: sourceRoot,
    artifactRoot: store.root,
    env: input.env,
  });
  await store.writeJson("canary.json", canary);
  if (canary.verdict !== "pass")
    throw new CampaignArtifactError("canary_no_go");
  assertReceiptModels(canary, "canary_model_mismatch");
  const afterFence = await dependencies.sourceFence(sourceRoot);
  if (!sameFence(beforeFence, afterFence))
    throw new CampaignArtifactError("source_fence_changed");
  if (!(await dependencies.sourceClean(sourceRoot, input.env)))
    throw new CampaignArtifactError("source_not_clean_after_canary");
  const current = await dependencies.surface(sourceRoot, skill);
  if (
    current.body !== input.surfaceBefore.body ||
    current.frontmatterHash !== input.surfaceBefore.frontmatterHash ||
    current.resourcesHash !== input.surfaceBefore.resourcesHash
  ) {
    throw new CampaignArtifactError("surface_changed");
  }
  return {
    beforeFence,
    ...(fixtureRunRoot === undefined ? {} : { fixtureRunRoot }),
    ...(tasks === undefined ? {} : { tasks }),
    budgetEnv,
    preflight,
    canary,
  };
}

export async function openRunningStore(
  command: CampaignCommand,
  runId: string,
  sourceRoot: string,
  artifactRoot: string,
  host: CampaignHostRecord,
  cohort?: EvaluationCohort,
): Promise<CampaignArtifactStore> {
  const store = await CampaignArtifactStore.open({ artifactRoot, sourceRoot });
  await store.writeJson("campaign.json", {
    schemaVersion: "1.0.0",
    artifactType: "skillopt-campaign",
    command,
    runId,
    status: "running",
    host,
    ...(cohort === undefined ? {} : { cohort }),
  });
  return store;
}

export async function persistFailure(
  store: CampaignArtifactStore,
  command: CampaignCommand,
  runId: string,
  error: unknown,
  attemptedCells: number,
  cells: readonly CampaignCell[],
  host: CampaignHostRecord,
  cohort?: EvaluationCohort,
): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  const state: CampaignState = {
    schemaVersion: "1.0.0",
    artifactType: "skillopt-campaign-state",
    command,
    runId,
    status: "failed",
    attemptedCells,
    cells,
    error: message,
  };
  await store.writeJson("campaign-state.json", state);
  await store.writeJson("campaign.json", {
    schemaVersion: "1.0.0",
    artifactType: "skillopt-campaign",
    command,
    runId,
    status: "failed",
    host,
    ...(cohort === undefined ? {} : { cohort }),
    error: message,
  });
}

async function executeScreen(
  input: Readonly<{
    store: CampaignArtifactStore;
    command: EvaluationCommand;
    runId: string;
    skill: CanonicalSkill;
    variants: readonly Parameters<
      typeof runDevelopmentScreen
    >[0]["variants"][number][];
    tasks: readonly PublicTaskDescriptor[];
    /** Set for a train split or filtered cohort; see validateScreenPlan. */
    cohort?: Pick<EvaluationCohort, "split" | "families">;
    repeats: 1 | 2 | 3;
    maxTargetEpisodes: number;
    runLockHash: string;
    sourceRoot: string;
    env: NodeJS.ProcessEnv;
    runtime: CampaignRuntime;
    dependencies: CampaignDependencies;
  }>,
): Promise<readonly CampaignCell[]> {
  let latestCells: readonly CampaignCell[] = [];
  let latestAttemptedCells = 0;
  let result: Awaited<ReturnType<typeof runDevelopmentScreen>>;
  try {
    result = await runDevelopmentScreen({
      variants: input.variants,
      tasks: input.tasks,
      ...(input.cohort === undefined || isFullDevelopmentCohort(input.cohort)
        ? {}
        : { scope: { split: input.cohort.split } }),
      repeats: input.repeats,
      maxCells: input.maxTargetEpisodes,
      evaluate: (variant, task, replicate) =>
        input.dependencies.evaluateSample({
          variant,
          task,
          replicate,
          skill: input.skill,
          sourceWorktree: input.sourceRoot,
          artifactRoot: input.store.root,
          runId: input.runId,
          runLockHash: input.runLockHash,
          env: input.env,
          runtime: input.runtime,
          runCell: input.dependencies.runCell,
          resolveFixture: input.dependencies.resolveFixture,
        }),
      checkpoint: async (state) => {
        latestAttemptedCells = state.attemptedCells;
        latestCells = campaignCells(
          input.runId,
          state.cells,
          input.variants[0]?.bodyHash ?? "",
          input.variants.slice(1).map((variant) => variant.bodyHash),
          input.runLockHash,
        );
        await input.store.writeJson("campaign-state.json", {
          schemaVersion: "1.0.0",
          artifactType: "skillopt-campaign-state",
          command: input.command,
          runId: input.runId,
          status: state.status === "failed" ? "failed" : "running",
          attemptedCells: state.attemptedCells,
          cells: latestCells,
          ...(state.error === undefined ? {} : { error: state.error }),
        });
      },
    });
  } catch (error) {
    throw new CampaignScreenFailure(latestAttemptedCells, latestCells, error);
  }
  return campaignCells(
    input.runId,
    result.cells,
    input.variants[0]?.bodyHash ?? "",
    input.variants.slice(1).map((variant) => variant.bodyHash),
    input.runLockHash,
  );
}

async function buildEvaluation(
  input: Readonly<{
    command: EvaluationCommand;
    runId: string;
    skill: CanonicalSkill;
    baselineBody: string;
    candidates: readonly CampaignManifest[];
    context: z.infer<ReturnType<typeof zEvaluationSchema>>["context"];
    cells: readonly CampaignCell[];
    runs: readonly {
      runId: string;
      kind: "new" | "prior";
      cellCount: number;
      repeats: 1 | 2 | 3;
      artifactRoot: string;
    }[];
  }>,
): Promise<CampaignEvaluation> {
  const baselineHash = sha256Text(input.baselineBody);
  const candidateHashes = input.candidates.map(campaignCandidateHash);
  const baseline = summarizeArm("baseline", baselineHash, input.cells);
  const candidates = candidateHashes.map((hash, index) =>
    summarizeArm(`candidate-${index + 1}`, hash, input.cells),
  );
  const comparison = compareAggregates(
    baseline,
    candidates,
    input.context.noiseFloor,
  );
  const pairings = buildPairings(input.cells, candidateHashes, baselineHash);
  return sealEvaluation({
    schemaVersion: "1.0.0",
    artifactType: "skillopt-campaign-evaluation",
    command: input.command,
    status: "complete",
    runId: input.runId,
    skill: input.skill,
    baselineBody: input.baselineBody,
    candidates: [...input.candidates],
    context: input.context,
    cells: [...input.cells],
    aggregate: { baseline, candidates, ...comparison },
    runs: input.runs,
    pairings,
  });
}

/**
 * Public observations the next `revise` can take as `--feedback`: for each
 * arm and family, the cells whose protocol failed on a missing required
 * call, named by public tool and position only.
 */
export function campaignPublicFeedback(
  evaluation: Pick<CampaignEvaluation, "cells">,
): PublicFeedback {
  const groups = new Map<
    string,
    {
      family: string;
      variant: string;
      total: number;
      misses: Map<string, number>;
    }
  >();
  for (const cell of evaluation.cells) {
    const key = `${cell.variant}\u0000${cell.family}`;
    const group = groups.get(key) ?? {
      family: cell.family,
      variant: cell.variant,
      total: 0,
      misses: new Map<string, number>(),
    };
    group.total += 1;
    if (cell.protocolFailure !== undefined) {
      const label = `required call ${cell.protocolFailure.position} (${cell.protocolFailure.tool})`;
      group.misses.set(label, (group.misses.get(label) ?? 0) + 1);
    }
    groups.set(key, group);
  }
  const observations = [...groups.values()]
    .filter((group) => group.misses.size > 0)
    .sort((left, right) =>
      `${left.variant} ${left.family}`.localeCompare(
        `${right.variant} ${right.family}`,
      ),
    )
    .slice(0, 32)
    .map((group) => {
      const missed = [...group.misses.entries()]
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([label, count]) => `${label} in ${count} of ${group.total} cells`)
        .join("; ");
      return {
        family: group.family,
        observation: `Protocol failed for ${group.variant}: ${missed} was never made in the required order.`,
      };
    });
  return parsePublicFeedback({ schemaVersion: "1.0.0", observations });
}

async function writeCampaignFeedback(
  store: CampaignArtifactStore,
  evaluation: CampaignEvaluation,
): Promise<void> {
  let feedback: PublicFeedback;
  try {
    feedback = campaignPublicFeedback(evaluation);
  } catch (error) {
    // Feedback that would not pass the public filter is never written.
    if (error instanceof CampaignArtifactError) return;
    throw error;
  }
  if (feedback.observations.length > 0)
    await store.writeJson("public-feedback.json", feedback);
}

function taskCatalogHash(tasks: readonly PublicTaskDescriptor[]): string {
  return canonicalHash(
    tasks.map((task) => ({
      id: task.id,
      family: task.family,
      split: task.split,
      publicClaim: task.publicClaim,
    })),
  );
}

type CampaignIdentity = Readonly<{
  skill: CanonicalSkill;
  baselineBody: string;
  candidates: readonly Readonly<{
    skill: CanonicalSkill;
    baselineBodyHash: string;
    frontmatterHash: string;
    resourcesHash: string;
    frozenBodyHash: string;
    frozenDescriptionHash?: string;
    candidateFrontmatterHash?: string;
  }>[];
  context: Readonly<{
    sourceHead: string;
    sourceTreeHash: string;
    sourceFileCount: number;
    baselineBodyHash: string;
    frontmatterHash: string;
    resourcesHash: string;
    taskCatalogHash: string;
    model: SkillOptModelConfig;
  }>;
}>;

function campaignIdentity(
  input: Readonly<{
    skill: CanonicalSkill;
    surface: CampaignSourceSurface;
    manifests: readonly CampaignManifest[];
    fence: SourceFence;
    tasks: readonly PublicTaskDescriptor[];
  }>,
): CampaignIdentity {
  return {
    skill: input.skill,
    baselineBody: input.surface.body,
    candidates: input.manifests.map(candidateBinding),
    context: {
      sourceHead: input.fence.head,
      sourceTreeHash: input.fence.treeHash,
      sourceFileCount: input.fence.files,
      baselineBodyHash: sha256Text(input.surface.body),
      frontmatterHash: input.surface.frontmatterHash,
      resourcesHash: input.surface.resourcesHash,
      taskCatalogHash: taskCatalogHash(input.tasks),
      model: campaignModelProfile(),
    },
  };
}

function campaignCohortHash(identity: CampaignIdentity, runId: string): string {
  return contractHash(JsonValueSchema.parse({ identity, cohortRunId: runId }));
}

export async function loadVerifiedCampaignEvaluation(
  input: Readonly<{
    evaluation: unknown;
    sourceRoot: string;
    candidateManifests: readonly CampaignManifest[];
    dependencies: Pick<
      CampaignDependencies,
      "sourceFence" | "surface" | "verifyCell"
    >;
  }>,
): Promise<CampaignEvaluation> {
  const evaluation = parseCompleteCampaignEvaluation(input.evaluation);
  const fence = await input.dependencies.sourceFence(input.sourceRoot);
  const current = await input.dependencies.surface(
    input.sourceRoot,
    evaluation.skill,
  );
  if (
    evaluation.baselineBody !== current.body ||
    evaluation.context.sourceHead !== fence.head ||
    evaluation.context.sourceTreeHash !== fence.treeHash ||
    evaluation.context.sourceFileCount !== fence.files ||
    evaluation.context.baselineBodyHash !== sha256Text(current.body) ||
    evaluation.context.frontmatterHash !== current.frontmatterHash ||
    evaluation.context.resourcesHash !== current.resourcesHash
  ) {
    throw new CampaignArtifactError("package_evidence_context_stale");
  }
  if (
    contractHash(JsonValueSchema.parse(evaluation.context.model)) !==
    contractHash(JsonValueSchema.parse(campaignModelProfile()))
  ) {
    throw new CampaignArtifactError("package_evidence_model_mismatch");
  }
  if (
    input.candidateManifests.length !== evaluation.candidates.length ||
    input.candidateManifests.some((manifest) => {
      const recorded = evaluation.candidates.find(
        (candidate) => candidate.skill === manifest.skill,
      );
      return (
        recorded === undefined ||
        manifestHash(recorded) !== manifestHash(manifest)
      );
    })
  ) {
    throw new CampaignArtifactError("package_evidence_candidate_mismatch");
  }
  for (const manifest of evaluation.candidates)
    validateCampaignManifestAgainstSurface(manifest, current);

  const identity: CampaignIdentity = {
    skill: evaluation.skill,
    baselineBody: evaluation.baselineBody,
    candidates: evaluation.candidates.map(candidateBinding),
    context: {
      sourceHead: fence.head,
      sourceTreeHash: fence.treeHash,
      sourceFileCount: fence.files,
      baselineBodyHash: sha256Text(current.body),
      frontmatterHash: current.frontmatterHash,
      resourcesHash: current.resourcesHash,
      taskCatalogHash: evaluation.context.taskCatalogHash,
      model: campaignModelProfile(),
    },
  };
  if (
    evaluation.context.cohortBindingHash !==
    campaignCohortHash(identity, evaluation.runId)
  ) {
    throw new CampaignArtifactError("package_evidence_cohort_mismatch");
  }

  const expectedBodyHashes = new Set([
    sha256Text(evaluation.baselineBody),
    ...evaluation.candidates.map(campaignCandidateHash),
  ]);
  const canonicalTasks = cohortCatalogTasks(
    evaluation.skill,
    evaluationCohort(evaluation.context),
  ).map((task) => ({ id: task.id, family: task.family }));
  const cohorts = evaluation.runs.map((run) => ({
    runId: run.runId,
    repeats: run.repeats,
    artifactRoot: run.artifactRoot,
  }));
  validateCellSet(
    evaluation.cells as readonly CampaignCell[],
    cohorts,
    canonicalTasks,
    sha256Text(evaluation.baselineBody),
    evaluation.candidates.map(campaignCandidateHash),
  );
  const currentRuns = evaluation.runs.filter(
    (run) => run.runId === evaluation.runId,
  );
  if (
    currentRuns.length !== 1 ||
    currentRuns[0]?.kind !== "new" ||
    currentRuns[0].repeats !== evaluation.context.repeats ||
    currentRuns[0].cellCount > evaluation.context.maxTargetEpisodes ||
    evaluation.runs.some(
      (run) => run.runId !== evaluation.runId && run.kind !== "prior",
    )
  ) {
    throw new CampaignArtifactError("package_evidence_run_summary_mismatch");
  }
  const seenRunIds = new Set<string>();
  let expectedCellCount = 0;
  for (const run of evaluation.runs) {
    if (seenRunIds.has(run.runId))
      throw new CampaignArtifactError("package_evidence_duplicate_run");
    seenRunIds.add(run.runId);
    const runCells = evaluation.cells.filter(
      (cell) => cell.runId === run.runId,
    );
    if (runCells.length !== run.cellCount)
      throw new CampaignArtifactError("package_evidence_cell_count_mismatch");
    expectedCellCount += run.cellCount;
    const expectedRunLockHash = campaignCohortHash(identity, run.runId);
    for (const cell of runCells) {
      if (
        cell.runLockHash !== expectedRunLockHash ||
        !expectedBodyHashes.has(cell.bodyHash)
      ) {
        throw new CampaignArtifactError("package_evidence_cell_unbound");
      }
      await input.dependencies.verifyCell(
        cell as CampaignCell,
        run.artifactRoot,
        expectedRunLockHash,
      );
    }
  }
  if (expectedCellCount !== evaluation.cells.length)
    throw new CampaignArtifactError("package_evidence_foreign_cell");
  assertDerivedEvaluationConsistent(evaluation);
  return evaluation;
}

async function verifyPriorCampaignBeforeCanary(
  input: Readonly<{
    prior: CampaignEvaluation;
    identity: CampaignIdentity;
    tasks: readonly PublicTaskDescriptor[];
    candidateHashes: readonly string[];
    dependencies: CampaignDependencies;
  }>,
): Promise<void> {
  if (
    contractHash(JsonValueSchema.parse(evaluationBinding(input.prior))) !==
    contractHash(JsonValueSchema.parse(input.identity))
  ) {
    throw new CampaignArtifactError("confirmation_binding_mismatch");
  }
  if (
    input.prior.context.cohortBindingHash !==
    campaignCohortHash(input.identity, input.prior.runId)
  ) {
    throw new CampaignArtifactError("prior_cohort_binding_mismatch");
  }
  const runIds = new Set<string>();
  const priorCells: CampaignCell[] = input.prior.cells.map((cell) => ({
    ...cell,
    variant: cell.variant as CampaignCell["variant"],
    criticalFailures: [...cell.criticalFailures],
    securityFailures: [...cell.securityFailures],
    artifactRefs: [...cell.artifactRefs],
    violations: [...cell.violations],
    isolationSentinels: [...cell.isolationSentinels],
  }));
  const cohorts: CampaignCohort[] = input.prior.runs.map((run) => {
    if (runIds.has(run.runId))
      throw new CampaignArtifactError("prior_cohort_duplicate");
    runIds.add(run.runId);
    return {
      runId: run.runId,
      repeats: run.repeats,
      artifactRoot: run.artifactRoot,
    };
  });
  if (!runIds.has(input.prior.runId))
    throw new CampaignArtifactError("prior_cohort_missing");
  validateCellSet(
    priorCells,
    cohorts,
    input.tasks,
    sha256Text(input.identity.baselineBody),
    input.candidateHashes,
  );
  for (const cell of priorCells) {
    const cohort = cohorts.find((candidate) => candidate.runId === cell.runId);
    if (cohort === undefined)
      throw new CampaignArtifactError("prior_cell_cohort_missing");
    await input.dependencies.verifyCell(
      cell,
      cohort.artifactRoot,
      campaignCohortHash(input.identity, cohort.runId),
    );
  }
  assertDerivedEvaluationConsistent(input.prior);
}

export function assertSameCandidateSurface(
  manifests: readonly CampaignManifest[],
  skill: CanonicalSkill,
): void {
  if (manifests.length < 1 || manifests.length > 3)
    throw new CampaignArtifactError("candidate_count_invalid");
  if (manifests.some((manifest) => manifest.skill !== skill))
    throw new CampaignArtifactError("candidate_skill_mismatch");
  if (new Set(manifests.map(campaignCandidateHash)).size !== manifests.length) {
    throw new CampaignArtifactError("candidate_duplicate");
  }
}

export async function runReviseCampaign(
  input: Readonly<{
    sourceRoot: string;
    artifactRoot: string;
    skill: CanonicalSkill;
    objective: string;
    feedback?: PublicFeedback;
    headingAnchor: string;
    allowPaid: boolean;
    runId?: string;
    env?: NodeJS.ProcessEnv;
    host?: SkillOptHost;
    dependencies?: Partial<CampaignDependencies>;
  }>,
): Promise<CampaignManifest> {
  requirePaid(input.allowPaid);
  const dependencies = {
    ...defaultCampaignDependencies,
    ...input.dependencies,
  };
  const runId = input.runId ?? randomUUID();
  let host = campaignHost(input.host, input.env);
  const store = await openRunningStore(
    "revise",
    runId,
    input.sourceRoot,
    input.artifactRoot,
    host,
  );
  try {
    const feedback =
      input.feedback === undefined
        ? undefined
        : parsePublicFeedback(input.feedback);
    const current = await dependencies.surface(input.sourceRoot, input.skill);
    const objective = input.objective.trim().replace(/\s+/g, " ");
    if (objective.length === 0 || objective.length > 1_000)
      throw new CampaignArtifactError("objective_invalid");
    const plan: BaselineInsertionPlan = {
      currentBaselineBodyHash: sha256Text(current.body),
      frontmatterHash: current.frontmatterHash,
      resourcesHash: current.resourcesHash,
      headingAnchor: input.headingAnchor,
      objective,
    };
    await store.writeJson("frozen-bodies.json", {
      baselineBodyHash: sha256Text(current.body),
      candidateBodyHashes: [],
    });
    const preparation = await paidPreparation({
      store,
      sourceRoot: input.sourceRoot,
      runId,
      skill: input.skill,
      surfaceBefore: current,
      allowTargetBudget: false,
      env: input.env ?? process.env,
      dependencies,
    });
    host = withCliVersion(host, preparation.preflight);
    const result = await dependencies.runOptimizerStep({
      sourceWorktree: input.sourceRoot,
      artifactRoot: store.root,
      runId,
      env: input.env ?? process.env,
      request: {
        skill: input.skill,
        step: 1,
        maxSteps: 1,
        currentBody: current.body,
        trainTrajectories:
          feedback === undefined ? [] : feedbackTrajectories(feedback),
        previousDevelopment: { mean: 0, hardPasses: 0, worstFamilyMean: 0 },
      },
      baselineInsertion: plan,
    } satisfies CodexOptimizerOptions);
    const paragraph = await dependencies.readOptimizerParagraph(store.root);
    const receipt = await dependencies.readModelReceipt(store.root);
    const receiptBindings = {
      bodyHash: sha256Text(result.body),
      modelParagraphHash: sha256Text(paragraph),
      objectiveHash: sha256Text(objective),
      baselineBodyHash: sha256Text(current.body),
      currentBaselineBodyHash: sha256Text(current.body),
      frontmatterHash: current.frontmatterHash,
      resourcesHash: current.resourcesHash,
    };
    if (
      Object.entries(receiptBindings).some(
        ([key, expected]) => receipt[key] !== expected,
      )
    ) {
      throw new CampaignArtifactError("optimizer_receipt_mismatch");
    }
    const provenance: CampaignModelProvenance = {
      kind: "model",
      modelSource: dependencies.optimizerModelSource,
      objectiveHash: sha256Text(objective),
      modelReceipt: receipt,
    };
    const manifest = composeCampaignManifest({
      skill: input.skill,
      surface: current,
      insertions: [{ headingAnchor: input.headingAnchor, paragraph }],
      provenance,
    });
    if (manifest.frozenBody !== result.body)
      throw new CampaignArtifactError("optimizer_body_mismatch");
    await store.writeJson("manifest.json", manifest);
    await store.writeText("frozen-body.md", manifest.frozenBody);
    if (feedback !== undefined)
      await store.writeJson("public-feedback.json", feedback);
    await store.writeJson("campaign.json", {
      schemaVersion: "1.0.0",
      artifactType: "skillopt-campaign",
      command: "revise",
      runId,
      status: "complete",
      host,
      manifestHash: manifestHash(manifest),
      sourceHead: preparation.beforeFence.head,
    });
    return manifest;
  } catch (error) {
    await persistFailure(store, "revise", runId, error, 0, [], host);
    throw error;
  } finally {
    await store.close();
  }
}

export async function runComposeCampaign(
  input: Readonly<{
    sourceRoot: string;
    artifactRoot: string;
    skill: CanonicalSkill;
    insertions: readonly { headingAnchor: string; paragraph: string }[];
    replacementBody?: string;
    /** With `replacementBody`, also replace the frontmatter description (1.2.0). */
    replacementDescription?: string;
    runId?: string;
    host?: SkillOptHost;
    dependencies?: Partial<CampaignDependencies>;
  }>,
): Promise<CampaignManifest> {
  const dependencies = {
    ...defaultCampaignDependencies,
    ...input.dependencies,
  };
  const runId = input.runId ?? randomUUID();
  const host = campaignHost(input.host, undefined);
  const store = await openRunningStore(
    "compose",
    runId,
    input.sourceRoot,
    input.artifactRoot,
    host,
  );
  try {
    const current = await dependencies.surface(input.sourceRoot, input.skill);
    if (input.replacementBody !== undefined && input.insertions.length > 0)
      throw new CampaignArtifactError("replacement_with_insertions");
    if (
      input.replacementDescription !== undefined &&
      input.replacementBody === undefined
    )
      throw new CampaignArtifactError("description_requires_body");
    const manifest =
      input.replacementBody === undefined
        ? composeCampaignManifest({
            skill: input.skill,
            surface: current,
            insertions: input.insertions,
            provenance: { kind: "host-composed", modelSource: "none" },
          })
        : input.replacementDescription === undefined
          ? replaceCampaignBody({
              skill: input.skill,
              surface: current,
              body: input.replacementBody,
            })
          : replaceCampaignBodyAndDescription({
              skill: input.skill,
              surface: current,
              body: input.replacementBody,
              description: input.replacementDescription,
            });
    await store.writeJson("manifest.json", manifest);
    await store.writeText("frozen-body.md", manifest.frozenBody);
    if (manifest.frozenDescription !== undefined)
      await store.writeText(
        "frozen-description.txt",
        `${manifest.frozenDescription}\n`,
      );
    await store.writeJson("campaign.json", {
      schemaVersion: "1.0.0",
      artifactType: "skillopt-campaign",
      command: "compose",
      runId,
      status: "complete",
      host,
      manifestHash: manifestHash(manifest),
    });
    return manifest;
  } catch (error) {
    await persistFailure(store, "compose", runId, error, 0, [], host);
    throw error;
  } finally {
    await store.close();
  }
}

async function evaluateWithPreparation(
  input: Readonly<{
    command: EvaluationCommand;
    sourceRoot: string;
    artifactRoot: string;
    skill: CanonicalSkill;
    manifests: readonly CampaignManifest[];
    repeats: 1 | 2 | 3;
    maxTargetEpisodes: number;
    allowPaid: boolean;
    runId: string;
    dependencies: CampaignDependencies;
    env?: NodeJS.ProcessEnv;
    host: SkillOptHost;
    prior?: CampaignEvaluation;
    noiseFloor?: NoiseFloor;
    split?: string;
    families?: readonly string[];
    cellTimeoutMs?: number;
  }>,
): Promise<CampaignEvaluation> {
  requirePaid(input.allowPaid);
  if (input.noiseFloor !== undefined && input.noiseFloor.skill !== input.skill)
    throw new CampaignArtifactError("noise_floor_skill_mismatch");
  // Validated before the store opens, so a bad option writes no artifact.
  const cohort = resolveCohort(input.skill, input);
  const noiseFloor =
    input.noiseFloor === undefined
      ? input.prior?.context.noiseFloor
      : Object.fromEntries(
          Object.entries(input.noiseFloor.families).map(([family, entry]) => [
            family,
            entry.noiseFloor,
          ]),
        );
  let host = campaignHost(input.host, input.env);
  const store = await openRunningStore(
    input.command,
    input.runId,
    input.sourceRoot,
    input.artifactRoot,
    host,
    cohort,
  );
  let completedCells: readonly CampaignCell[] = [];
  try {
    const current = await input.dependencies.surface(
      input.sourceRoot,
      input.skill,
    );
    for (const manifest of input.manifests)
      validateCampaignManifestAgainstSurface(manifest, current);
    assertSameCandidateSurface(input.manifests, input.skill);
    // The budget is checked against the cohort actually run, so a family
    // filter needs only the cells it will spend.
    const cohortTaskCount = cohortCatalogTasks(input.skill, cohort).length;
    const requiredCells =
      input.repeats * (input.manifests.length + 1) * cohortTaskCount;
    if (input.maxTargetEpisodes < requiredCells) {
      throw new CampaignArtifactError(
        "target_budget_insufficient_before_canary",
      );
    }
    // Freeze every body before any preflight/canary dispatch.
    await store.writeJson("frozen-bodies.json", {
      baselineBodyHash: sha256Text(current.body),
      candidateBodyHashes: input.manifests.map(
        (manifest) => manifest.frozenBodyHash,
      ),
    });
    const preparation = await paidPreparation({
      store,
      sourceRoot: input.sourceRoot,
      runId: input.runId,
      skill: input.skill,
      surfaceBefore: current,
      maxTargetEpisodes: input.maxTargetEpisodes,
      allowTargetBudget: true,
      cohort,
      env: input.env ?? process.env,
      dependencies: input.dependencies,
      beforeCanary:
        input.prior === undefined
          ? undefined
          : async ({ tasks, fence }) => {
              await verifyPriorCampaignBeforeCanary({
                prior: input.prior as CampaignEvaluation,
                identity: campaignIdentity({
                  skill: input.skill,
                  surface: current,
                  manifests: input.manifests,
                  fence,
                  tasks,
                }),
                tasks,
                candidateHashes: input.manifests.map(campaignCandidateHash),
                dependencies: input.dependencies,
              });
            },
    });
    host = withCliVersion(host, preparation.preflight);
    if (preparation.fixtureRunRoot === undefined)
      throw new CampaignArtifactError("fixture_root_missing");
    if (preparation.tasks === undefined)
      throw new CampaignArtifactError("development_tasks_missing");
    const runtimeLease = await input.dependencies.createRuntimeLease({
      artifactRoot: store.root,
    });
    try {
      const runtime: CampaignRuntime = {
        fixtureRunRoot: preparation.fixtureRunRoot,
        codexExecutable: runtimeLease.codexExecutable,
        bwrapExecutable: runtimeLease.bwrapExecutable,
        timeoutMs: cohort.cellTimeoutMs,
      };
      const tasks = preparation.tasks;
      const identity = campaignIdentity({
        skill: input.skill,
        surface: current,
        manifests: input.manifests,
        fence: preparation.beforeFence,
        tasks,
      });
      const runLockHash = campaignCohortHash(identity, input.runId);
      const baseline = {
        schemaVersion: "1.0.0" as const,
        artifactType: "skillopt-variant" as const,
        skill: input.skill,
        variant: "baseline" as const,
        status: "frozen" as const,
        body: current.body,
        bodyHash: sha256Text(current.body),
        frontmatterHash: current.frontmatterHash,
        resourcesHash: current.resourcesHash,
        provenance: "canonical" as const,
      };
      // A described candidate is identified by its body and its
      // description-replaced frontmatter (see campaignCandidateHash).
      const candidates = input.manifests.map((manifest) => ({
        schemaVersion: "1.0.0" as const,
        artifactType: "skillopt-variant" as const,
        skill: manifest.skill,
        variant: "skillopt" as const,
        status: "frozen" as const,
        body: manifest.frozenBody,
        bodyHash: campaignCandidateHash(manifest),
        frontmatterHash:
          manifest.candidateFrontmatterHash ?? manifest.frontmatterHash,
        resourcesHash: manifest.resourcesHash,
        provenance: "skillopt" as const,
        ...(manifest.frozenDescription === undefined
          ? {}
          : { description: manifest.frozenDescription }),
      }));
      const cells = await executeScreen({
        store,
        command: input.command,
        runId: input.runId,
        skill: input.skill,
        variants: [baseline, ...candidates],
        tasks,
        cohort,
        repeats: input.repeats,
        maxTargetEpisodes: input.maxTargetEpisodes,
        runLockHash,
        sourceRoot: input.sourceRoot,
        env: { ...(input.env ?? process.env), ...preparation.budgetEnv },
        runtime,
        dependencies: input.dependencies,
      });
      completedCells = cells;
      const priorCells: CampaignCell[] =
        input.prior?.cells.map((cell) => ({
          ...cell,
          variant: cell.variant as CampaignCell["variant"],
          criticalFailures: [...cell.criticalFailures],
          securityFailures: [...cell.securityFailures],
        })) ?? [];
      const allCells: CampaignCell[] =
        input.prior === undefined ? [...cells] : [...priorCells, ...cells];
      const cohorts: CampaignCohort[] = [
        ...(input.prior?.runs.map((run) => ({
          runId: run.runId,
          repeats: run.repeats,
          artifactRoot: run.artifactRoot,
        })) ?? []),
        {
          runId: input.runId,
          repeats: input.repeats,
          artifactRoot: store.root,
        },
      ];
      validateCellSet(
        allCells,
        cohorts,
        tasks,
        baseline.bodyHash,
        input.manifests.map(campaignCandidateHash),
      );
      const sourceFence = await input.dependencies.sourceFence(
        input.sourceRoot,
      );
      const finalSurface = await input.dependencies.surface(
        input.sourceRoot,
        input.skill,
      );
      if (
        !sameFence(preparation.beforeFence, sourceFence) ||
        finalSurface.body !== current.body ||
        finalSurface.frontmatterHash !== current.frontmatterHash ||
        finalSurface.resourcesHash !== current.resourcesHash
      ) {
        throw new CampaignArtifactError("source_or_surface_changed");
      }
      if (
        !(await input.dependencies.sourceClean(
          input.sourceRoot,
          input.env ?? process.env,
        ))
      )
        throw new CampaignArtifactError("source_not_clean_after_screen");
      const context = {
        sourceHead: sourceFence.head,
        sourceTreeHash: sourceFence.treeHash,
        sourceFileCount: sourceFence.files,
        baselineBodyHash: baseline.bodyHash,
        frontmatterHash: current.frontmatterHash,
        resourcesHash: current.resourcesHash,
        repeats: input.repeats,
        maxTargetEpisodes: input.maxTargetEpisodes,
        taskCatalogHash: taskCatalogHash(tasks),
        cohortBindingHash: runLockHash,
        cellTimeoutMs: cohort.cellTimeoutMs,
        split: cohort.split,
        ...(cohort.families === undefined
          ? {}
          : { families: [...cohort.families] }),
        host,
        ...(noiseFloor === undefined ? {} : { noiseFloor }),
        model: campaignModelProfile(),
      } as const;
      const evaluation = await buildEvaluation({
        command: input.command,
        runId: input.runId,
        skill: input.skill,
        baselineBody: current.body,
        candidates: input.manifests,
        context,
        cells: allCells,
        runs:
          input.prior === undefined
            ? [
                {
                  runId: input.runId,
                  kind: "new",
                  cellCount: cells.length,
                  repeats: input.repeats,
                  artifactRoot: store.root,
                },
              ]
            : [
                ...input.prior.runs.map((run) => ({
                  ...run,
                  kind: "prior" as const,
                })),
                {
                  runId: input.runId,
                  kind: "new" as const,
                  cellCount: cells.length,
                  repeats: input.repeats,
                  artifactRoot: store.root,
                },
              ],
      });
      await store.writeJson("evaluation.json", evaluation);
      await writeCampaignFeedback(store, evaluation);
      await store.writeJson("campaign.json", {
        schemaVersion: "1.0.0",
        artifactType: "skillopt-campaign",
        command: input.command,
        runId: input.runId,
        status: "complete",
        host,
        cohort,
        evaluationHash: evaluation.contentHash,
      });
      if (input.command === "confirm" && !evaluation.aggregate.noRegression)
        throw new CampaignArtifactError("confirmation_noregression_failed");
      return evaluation;
    } finally {
      await runtimeLease.cleanup();
    }
  } catch (error) {
    await persistFailure(
      store,
      input.command,
      input.runId,
      error,
      error instanceof CampaignScreenFailure
        ? error.attemptedCells
        : completedCells.length,
      error instanceof CampaignScreenFailure ? error.cells : completedCells,
      host,
      cohort,
    );
    throw error;
  } finally {
    await store.close();
  }
}

export async function runEvaluateCampaign(
  input: Readonly<{
    sourceRoot: string;
    artifactRoot: string;
    skill: CanonicalSkill;
    manifests: readonly CampaignManifest[];
    repeats: 1 | 2 | 3;
    maxTargetEpisodes: number;
    allowPaid: boolean;
    runId?: string;
    env?: NodeJS.ProcessEnv;
    host?: SkillOptHost;
    noiseFloor?: NoiseFloor;
    /** `development` (default) or `train`; held-out is refused. */
    split?: string;
    /** Restrict the cohort to these families of the split. */
    families?: readonly string[];
    /** Wall-clock limit per cell; the default limit when omitted. */
    cellTimeoutMs?: number;
    dependencies?: Partial<CampaignDependencies>;
  }>,
): Promise<CampaignEvaluation> {
  const dependencies = {
    ...defaultCampaignDependencies,
    ...input.dependencies,
  };
  return evaluateWithPreparation({
    command: "evaluate",
    split: input.split,
    families: input.families,
    cellTimeoutMs: input.cellTimeoutMs,
    sourceRoot: input.sourceRoot,
    artifactRoot: input.artifactRoot,
    skill: input.skill,
    manifests: input.manifests,
    repeats: input.repeats,
    maxTargetEpisodes: input.maxTargetEpisodes,
    allowPaid: input.allowPaid,
    runId: input.runId ?? randomUUID(),
    dependencies,
    noiseFloor: input.noiseFloor,
    env: input.env,
    host: campaignHost(input.host, input.env).id,
  });
}

export async function runConfirmCampaign(
  input: Readonly<{
    sourceRoot: string;
    artifactRoot: string;
    previousEvaluation: unknown;
    repeats: 1 | 2 | 3;
    maxTargetEpisodes: number;
    allowPaid: boolean;
    runId?: string;
    env?: NodeJS.ProcessEnv;
    host?: SkillOptHost;
    noiseFloor?: NoiseFloor;
    /**
     * Per-cell wall-clock limit. Defaults to the previous evaluation's; a
     * different value is refused so two limits are never pooled.
     */
    cellTimeoutMs?: number;
    dependencies?: Partial<CampaignDependencies>;
  }>,
): Promise<CampaignEvaluation> {
  const prior = parseCompleteCampaignEvaluation(input.previousEvaluation);
  const host = campaignHost(input.host, input.env).id;
  // Only a full development-cohort evaluation can be confirmed: a train-split
  // or family-filtered one is not a development verdict.
  const priorCohort = evaluationCohort(prior.context);
  if (!isFullDevelopmentCohort(priorCohort))
    throw new CampaignArtifactError("confirmation_cohort_not_development");
  if (
    input.cellTimeoutMs !== undefined &&
    input.cellTimeoutMs !== priorCohort.cellTimeoutMs
  )
    throw new CampaignArtifactError("confirmation_cell_timeout_mismatch");
  // Evidence from another harness is not comparable; refuse it before the
  // store, preflight or any paid preparation.
  await assertEvaluationHost(prior, host, "evaluation_host_mismatch");
  const dependencies = {
    ...defaultCampaignDependencies,
    ...input.dependencies,
  };
  return evaluateWithPreparation({
    command: "confirm",
    sourceRoot: input.sourceRoot,
    artifactRoot: input.artifactRoot,
    skill: prior.skill,
    manifests: prior.candidates,
    repeats: input.repeats,
    maxTargetEpisodes: input.maxTargetEpisodes,
    allowPaid: input.allowPaid,
    runId: input.runId ?? randomUUID(),
    dependencies,
    noiseFloor: input.noiseFloor,
    prior,
    cellTimeoutMs: priorCohort.cellTimeoutMs,
    env: input.env,
    host,
  });
}

export async function runPackageCampaign(
  input: Readonly<{
    sourceRoot: string;
    artifactRoot: string;
    manifests: readonly CampaignManifest[];
    evaluation?: unknown;
    runId?: string;
    env?: NodeJS.ProcessEnv;
    host?: SkillOptHost;
    dependencies?: Partial<CampaignDependencies>;
  }>,
): Promise<SkillAssemblyReceipt> {
  const dependencies = {
    ...defaultCampaignDependencies,
    ...input.dependencies,
  };
  const runId = input.runId ?? randomUUID();
  if (input.manifests.length < 1 || input.manifests.length > 4)
    throw new CampaignArtifactError("package_candidate_count_invalid");
  const skills = input.manifests.map((manifest) => manifest.skill);
  if (new Set(skills).size !== skills.length)
    throw new CampaignArtifactError("package_duplicate_skill");
  let host = campaignHost(input.host, input.env);
  if (input.evaluation !== undefined) {
    const evidence = parseCompleteCampaignEvaluation(input.evaluation);
    await assertEvaluationHost(
      evidence,
      host.id,
      "package_evidence_host_mismatch",
    );
    host = {
      id: host.id,
      cliVersion: evidence.context.host?.cliVersion ?? null,
    };
  }
  const store = await openRunningStore(
    "package",
    runId,
    input.sourceRoot,
    input.artifactRoot,
    host,
  );
  try {
    const sourceFenceBefore = await dependencies.sourceFence(input.sourceRoot);
    const currentSurfaces = new Map<CanonicalSkill, CampaignSourceSurface>();
    for (const skill of CANONICAL_SKILLS) {
      currentSurfaces.set(
        skill,
        await dependencies.surface(input.sourceRoot, skill),
      );
    }
    for (const manifest of input.manifests) {
      const source = currentSurfaces.get(manifest.skill);
      if (source === undefined)
        throw new CampaignArtifactError("package_foreign_skill");
      validateCampaignManifestAgainstSurface(manifest, source);
    }
    const workspace = join(store.root, `package-workspace-${randomUUID()}`);
    await mkdir(workspace, { recursive: true, mode: 0o700 });
    const candidates = Object.fromEntries(
      input.manifests.map((manifest) => [
        manifest.skill,
        campaignCandidateSurface(manifest),
      ]),
    ) as Partial<
      Record<CanonicalSkill, ReturnType<typeof campaignCandidateSurface>>
    >;
    const receipt = await dependencies.assemble({
      sourceRepoRoot: input.sourceRoot,
      workspace,
      targetSkill: input.manifests[0]?.skill ?? CANONICAL_SKILLS[0],
      candidates,
    });
    if (
      receipt.skills.length !== CANONICAL_SKILLS.length ||
      new Set(receipt.skills.map((entry) => entry.id)).size !==
        CANONICAL_SKILLS.length ||
      receipt.skills.some((entry) => !CANONICAL_SKILLS.includes(entry.id))
    ) {
      throw new CampaignArtifactError("package_skill_set_invalid");
    }
    const assembledSurfaces = new Map<CanonicalSkill, CampaignSourceSurface>();
    for (const skill of CANONICAL_SKILLS) {
      const actual = readAssembledSkillSurface(workspace, skill);
      const source = currentSurfaces.get(skill);
      if (source === undefined)
        throw new CampaignArtifactError("package_source_surface_missing");
      // A described candidate's assembled frontmatter must be exactly the
      // baseline with its description replaced; everything else is baseline.
      const expectedFrontmatterHash =
        input.manifests.find((manifest) => manifest.skill === skill)
          ?.candidateFrontmatterHash ?? source.frontmatterHash;
      if (
        actual.frontmatterHash !== expectedFrontmatterHash ||
        actual.resourcesHash !== source.resourcesHash
      ) {
        throw new CampaignArtifactError("package_assembled_surface_mismatch");
      }
      assembledSurfaces.set(skill, actual);
    }
    const sourceFenceAfter = await dependencies.sourceFence(input.sourceRoot);
    if (!sameFence(sourceFenceBefore, sourceFenceAfter))
      throw new CampaignArtifactError("package_source_fence_changed");

    for (const skill of CANONICAL_SKILLS) {
      const entry = receipt.skills.find((candidate) => candidate.id === skill);
      const actual = assembledSurfaces.get(skill);
      const source = currentSurfaces.get(skill);
      if (entry === undefined || actual === undefined || source === undefined)
        throw new CampaignArtifactError("package_skill_set_invalid");
      const manifest = input.manifests.find(
        (candidate) => candidate.skill === skill,
      );
      const expectedBody = manifest?.frozenBody ?? source.body;
      const bodyChanged = actual.body !== source.body;
      if (
        actual.body !== expectedBody ||
        entry.bodyHash !== sha256Text(actual.body) ||
        entry.frontmatterHash !== actual.frontmatterHash ||
        entry.resourcesHash !== actual.resourcesHash ||
        entry.bodyChanged !== bodyChanged
      ) {
        throw new CampaignArtifactError("package_assembly_identity_mismatch");
      }
      if (manifest === undefined && bodyChanged)
        throw new CampaignArtifactError("package_unrequested_body_change");
    }
    let evidenceValid = false;
    let evidenceCohort: EvaluationCohort | undefined;
    if (input.evaluation !== undefined) {
      const evaluation = await loadVerifiedCampaignEvaluation({
        evaluation: input.evaluation,
        sourceRoot: input.sourceRoot,
        candidateManifests: input.manifests,
        dependencies,
      });
      evidenceCohort = evaluationCohort(evaluation.context);
      // A train-split or family-filtered evaluation is not a development
      // verdict: it is recorded with its scope but never counts as evidence.
      evidenceValid =
        evaluation.aggregate.noRegression &&
        isFullDevelopmentCohort(evidenceCohort);
    }
    const describedManifests = input.manifests.filter(
      (manifest) => manifest.frozenDescription !== undefined,
    );
    await store.writeJson("package-receipt.json", {
      schemaVersion: "1.0.0",
      artifactType: "skillopt-campaign-package",
      status: "ready-for-review",
      manifestReadiness: {
        valid: true,
        candidateSkills: skills,
        onlyCandidateBodiesChanged: CANONICAL_SKILLS.filter((skill) => {
          const actual = assembledSurfaces.get(skill);
          const source = currentSurfaces.get(skill);
          return (
            actual !== undefined &&
            source !== undefined &&
            actual.body !== source.body
          );
        }),
        ...(describedManifests.length === 0
          ? {}
          : {
              candidateDescriptionChanges: describedManifests.map(
                (manifest) => ({
                  skill: manifest.skill,
                  baselineFrontmatterHash: manifest.frontmatterHash,
                  candidateFrontmatterHash: manifest.candidateFrontmatterHash,
                  frozenDescriptionHash: manifest.frozenDescriptionHash,
                  frozenDescription: manifest.frozenDescription,
                }),
              ),
            }),
      },
      evidenceValid,
      ...(evidenceCohort === undefined ? {} : { evidenceCohort }),
      host,
      productionAdoption: "not-performed",
      assembly: receipt,
    });
    await store.writeJson("campaign.json", {
      schemaVersion: "1.0.0",
      artifactType: "skillopt-campaign",
      command: "package",
      runId,
      status: "complete",
      host,
    });
    return receipt;
  } catch (error) {
    await persistFailure(store, "package", runId, error, 0, [], host);
    throw error;
  } finally {
    await store.close();
  }
}
