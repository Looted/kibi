import { isAbsolute } from "node:path";
import { z } from "zod";
import { CANONICAL_SKILLS, type CanonicalSkill } from "./catalog";
import { JsonValueSchema, contractHash } from "./contracts/common";
import type { runCodexCell } from "./runtime/codex-cell-runner";
import type { SkillOptHost } from "./runtime/skillopt-host";
import type { TargetEpisodeBudgetReport } from "./target-episode-budget";
import type { FrozenVariant } from "./variants";

// covered_by TEST-skillopt-codex-optimization
export const RootsSchema = z
  .object({
    corpus: z.string().regex(/^[a-f0-9]{64}$/),
    evaluator: z.string().regex(/^[a-f0-9]{64}$/),
    querySet: z.string().regex(/^[a-f0-9]{64}$/),
    baseline: z.string().regex(/^[a-f0-9]{64}$/),
    catalog: z.string().regex(/^[a-f0-9]{64}$/),
    verifier: z.string().regex(/^[a-f0-9]{64}$/),
    publicRoot: z.string().regex(/^[a-f0-9]{64}$/),
    privateRoot: z.string().regex(/^[a-f0-9]{64}$/),
    artifactSchema: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .strict();
// covered_by TEST-skillopt-codex-optimization
export type CorpusRoots = z.infer<typeof RootsSchema>;
export const ProductionAdoptionSchema = z.literal("external-verdict-required");
export type ProductionAdoption = z.infer<typeof ProductionAdoptionSchema>;
// covered_by TEST-skillopt-codex-optimization
export type DevelopmentGate = Readonly<{
  mean: number;
  hardPasses: number;
  worstFamilyMean: number;
}>;
export const DevelopmentEvaluationSchema = z
  .object({
    mean: z.number().min(0).max(1),
    hardPasses: z.number().int().min(0),
    worstFamilyMean: z.number().min(0).max(1),
    // Python's compact DevelopmentGate intentionally has no security field.
    // Authoritative TypeScript reviews add the normalized value below.
    securityFailures: z.number().int().nonnegative().optional(),
  })
  .strict();
const DevelopmentReviewEvaluationSchema = z
  .object({
    mean: z.number().min(0).max(1),
    hardPasses: z.number().int().min(0),
    worstFamilyMean: z.number().min(0).max(1),
    securityFailures: z.number().int().nonnegative(),
  })
  .strict();
// The optional field keeps compact trainer and injected test implementations
// source-compatible; persisted authoritative reviews always normalize it.
export type DevelopmentEvaluation = DevelopmentGate &
  Readonly<{ securityFailures?: number }>;
// covered_by TEST-skillopt-codex-optimization
export const TrainResultSchema = z.looseObject({
  codex_candidate_body: z.string().min(1),
  codex_candidate_body_hash: z.string().regex(/^[a-f0-9]{64}$/),
  trainer_checkpoint_hash: z.string().regex(/^[a-f0-9]{64}$/),
  trajectory_hashes: z.array(z.string().regex(/^[a-f0-9]{64}$/)),
  corpus_roots: RootsSchema,
  candidate_development: z
    .object({
      mean: z.number().min(0).max(1),
      hardPasses: z.number().int().min(0),
      worstFamilyMean: z.number().min(0).max(1),
    })
    .strict(),
});
// covered_by TEST-skillopt-codex-optimization
export const ReviewSchema = z
  .object({
    schemaVersion: z.literal("1.0.0"),
    artifactType: z.literal("skillopt-optimization-review"),
    runId: z.string().min(1),
    status: z.enum(["evaluated", "blocked"]),
    artifactRoot: z.string().min(1),
    skills: z.array(z.enum(CANONICAL_SKILLS)).min(1),
    candidates: z
      .array(
        z
          .object({
            skill: z.enum(CANONICAL_SKILLS),
            baselineBodyHash: z.string().regex(/^[a-f0-9]{64}$/),
            candidateBodyHash: z.string().regex(/^[a-f0-9]{64}$/),
            trainerCheckpointHash: z.string().regex(/^[a-f0-9]{64}$/),
            development: DevelopmentReviewEvaluationSchema,
            developmentComparators: z
              .object({
                baseline: DevelopmentReviewEvaluationSchema,
                oneShot: DevelopmentReviewEvaluationSchema,
              })
              .strict(),
            developmentEligible: z.boolean(),
            heldOutEligibility: z.enum([
              "eligible",
              "HELD_OUT_MATRIX_INELIGIBLE",
              "not-run",
            ]),
            heldOutCellCount: z.number().int().nonnegative(),
            productionAdoption: ProductionAdoptionSchema,
          })
          .strict(),
      )
      .min(1),
    sourceModified: z.literal(false),
    stage: z.enum(["development", "held-out"]),
    heldOutSkipReason: z
      .enum(["development-only", "development-gate-ineligible"])
      .optional(),
    generatedAt: z.iso.datetime(),
  })
  .strict();
// covered_by TEST-skillopt-codex-optimization
export type PublicTaskDescriptor = Readonly<{
  id: string;
  family: string;
  split: "train" | "development";
  publicClaim: unknown;
}>;
// covered_by TEST-skillopt-codex-optimization
// covered_by TEST-skillopt-codex-optimization
export type TrainingInput = Readonly<{
  runId: string;
  skill: CanonicalSkill;
  sourceWorktree: string;
  artifactRoot: string;
  maxSteps: number;
  baseline: FrozenVariant;
  initialVariant?: FrozenVariant;
  trainDescriptors: readonly PublicTaskDescriptor[];
  developmentDescriptors: readonly PublicTaskDescriptor[];
  corpusRoots: CorpusRoots;
  env: NodeJS.ProcessEnv;
  cellRuntime?: CodexCellRuntime;
}>;
// covered_by TEST-skillopt-codex-optimization
export type TrainingOutput = Readonly<{
  status: "frozen";
  candidateBody: string;
  trainerCheckpointHash: string;
  trajectoryHashes: readonly string[];
  development?: DevelopmentGate;
}>;
// covered_by TEST-skillopt-codex-optimization
const CodexCellRuntimeSchema = z
  .object({
    fixtureRunRoot: z.string().min(1),
    codexExecutable: z.string().min(1).optional(),
    bwrapExecutable: z.string().min(1).optional(),
    pricingHash: z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .optional(),
    priceAmount: z.number().min(0).optional(),
    timeoutMs: z.number().int().positive().optional(),
    hiddenMarkers: z.array(z.string().min(1)).optional(),
  })
  .strict();
// covered_by TEST-skillopt-codex-optimization
export type CodexCellRuntime = Readonly<z.infer<typeof CodexCellRuntimeSchema>>;
export type ResolvedCodexCellRuntime = CodexCellRuntime &
  Readonly<{
    codexExecutable: string;
    bwrapExecutable: string;
  }>;
export type HeldOutCellRunner = typeof runCodexCell;

/** One finished held-out cell, handed to the run's evidence recorder. */
export type HeldOutCellRecord = Readonly<{
  kind: "predicate" | "skill";
  taskId: string;
  family: string;
  variant: string;
  replicate?: 1 | 2 | 3;
  episodeId: string;
  receiptStatus: string;
  hardPass: boolean;
  score: number;
  receiptPath: string;
  artifactDirectory: string;
}>;

export class CodexRuntimeError extends Error {
  readonly name = "CodexRuntimeError";

  constructor(
    readonly code:
      | "codex_cell_runtime_required"
      | "codex_cell_runtime_invalid"
      | "codex_cell_runtime_unstaged",
  ) {
    super(code);
  }
}
// covered_by TEST-skillopt-codex-optimization
import type { ArtifactPath } from "./artifact-path";

export type RealOptimizationOptions = Readonly<{
  runId: string;
  artifactRoot: string;
  sourceWorktree: string;
  skills: readonly CanonicalSkill[];
  maxSteps: number;
  developmentOnly?: boolean;
  seedCandidatePath?: string;
  env?: NodeJS.ProcessEnv;
  cellRuntime?: CodexCellRuntime;
  artifactPath?: ArtifactPath;
}>;
// covered_by TEST-skillopt-codex-optimization
export type RealOptimizationResult = Readonly<{
  status: "evaluated" | "blocked";
  runId: string;
  skills: readonly CanonicalSkill[];
  candidates: readonly Readonly<{
    skill: CanonicalSkill;
    candidateBodyHash: string;
  }>[];
  heldOutEligibility: "eligible" | "HELD_OUT_MATRIX_INELIGIBLE" | "not-run";
  stage?: "development" | "held-out";
  // Target and optimizer receipts do not expose one authenticated aggregate
  // model-call count. Do not turn an unknown count into a false zero.
  paidModelCalls: number | "unknown";
  targetEpisodeBudget?: TargetEpisodeBudgetReport;
  reason?: "development_gate_ineligible" | "development_only";
}>;
// covered_by TEST-skillopt-codex-optimization
export type HeldOutEvaluation =
  | Readonly<{
      eligibility: "eligible";
      cellCount: number;
      productionAdoption: ProductionAdoption;
    }>
  | Readonly<{
      eligibility: "HELD_OUT_MATRIX_INELIGIBLE";
      cellCount: number;
    }>;
// covered_by TEST-skillopt-codex-optimization
export type RealOptimizationDependencies = Readonly<{
  sourceClean: (
    sourceWorktree: string,
    env: NodeJS.ProcessEnv,
  ) => Promise<boolean>;
  train: (input: TrainingInput) => Promise<TrainingOutput>;
  evaluateDevelopment: (
    input: Readonly<{
      skill: CanonicalSkill;
      candidate: FrozenVariant;
      descriptors: readonly PublicTaskDescriptor[];
      runtime?: CodexCellRuntime;
      sourceWorktree: string;
      artifactRoot: string;
      runId: string;
      env: NodeJS.ProcessEnv;
      cellRunner?: HeldOutCellRunner;
    }>,
  ) => Promise<DevelopmentEvaluation>;
  evaluateHeldOut: (
    input: Readonly<{
      skill: CanonicalSkill;
      variants: readonly [FrozenVariant, FrozenVariant, FrozenVariant];
      runtime?: CodexCellRuntime;
      sourceWorktree: string;
      artifactRoot: string;
      runId: string;
      roots: CorpusRoots;
      env: NodeJS.ProcessEnv;
      cellRunner?: HeldOutCellRunner;
      /** The harness the cells run on; the environment's selection when absent. */
      host?: SkillOptHost;
      /** Called once per finished cell, before the next cell starts. */
      recordCell?: (cell: HeldOutCellRecord) => Promise<void>;
    }>,
  ) => Promise<HeldOutEvaluation>;
  oneShot: (input: TrainingInput) => Promise<FrozenVariant>;
}>;
// covered_by TEST-skillopt-codex-optimization
export function canonicalHash(value: unknown): string {
  return contractHash(JsonValueSchema.parse(value));
}
// covered_by TEST-skillopt-codex-optimization
export function requireRuntime(
  runtime: unknown,
  sandbox: "bwrap" | "permission-rules" = "bwrap",
): ResolvedCodexCellRuntime {
  if (runtime === undefined)
    throw new CodexRuntimeError("codex_cell_runtime_required");
  const parsed = CodexCellRuntimeSchema.safeParse(runtime);
  if (!parsed.success)
    throw new CodexRuntimeError("codex_cell_runtime_invalid");
  if (
    parsed.data.codexExecutable === undefined ||
    parsed.data.bwrapExecutable === undefined
  ) {
    throw new CodexRuntimeError("codex_cell_runtime_unstaged");
  }
  // A host that confines cells with permission rules stages no `bwrap`; its
  // lease names that with an `unavailable:` marker instead of a path.
  const sandboxStaged =
    sandbox === "bwrap"
      ? isAbsolute(parsed.data.bwrapExecutable) &&
        parsed.data.bwrapExecutable !== "/usr/bin/bwrap"
      : parsed.data.bwrapExecutable.startsWith("unavailable:");
  if (
    !isAbsolute(parsed.data.codexExecutable) ||
    !sandboxStaged ||
    parsed.data.codexExecutable === "codex"
  ) {
    throw new CodexRuntimeError("codex_cell_runtime_invalid");
  }
  return parsed.data as ResolvedCodexCellRuntime;
}
