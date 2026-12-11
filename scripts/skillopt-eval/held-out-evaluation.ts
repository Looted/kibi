import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import {
  CANONICAL_SKILLS,
  type CanonicalSkill,
  buildCoreSkillCatalog,
  buildSkillCatalog,
} from "./catalog";
import { assertCellInfrastructureHealthy } from "./evaluation-infrastructure";
import { parseHeldOutTaskManifest } from "./fixtures/contracts";
import {
  PREDICATE_HELD_OUT_CASE_IDS,
  PREDICATE_SEMANTIC_CLASSES,
} from "./fixtures/predicate-cases";
import type { HeldOutPhysicalCell } from "./held-out-eligibility";
import { HeldOutReceiptStore } from "./held-out-receipt-store";
import {
  evaluateHeldOutMatrix,
  heldOutEvaluationFromReceipt,
} from "./held-out-review";
import {
  type HeldOutEvaluation,
  type RealOptimizationDependencies,
  requireRuntime,
} from "./real-workflow-types";
import { DEFAULT_CELL_TIMEOUT_MS } from "./runtime/cell-timeout";
import { runCodexCell } from "./runtime/codex-cell-runner";
import { taskFinalStateRequests } from "./runtime/final-state-requests";
import { selectedSkillOptHost } from "./runtime/skillopt-host";
import { skillOptHostImplementation } from "./runtime/skillopt-host-registry";
import { resolveTaskFixture } from "./runtime/task-fixture";

export type { HeldOutPhysicalCell } from "./held-out-eligibility";
export {
  type HeldOutEligibilityReceipt,
  evaluateHeldOutMatrix,
} from "./held-out-review";

type TerminalTask = Readonly<{
  kind: HeldOutPhysicalCell["kind"];
  taskId: string;
  family: string;
  replicates: readonly (1 | 2 | 3 | undefined)[];
}>;

function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function terminalTasks(skill: CanonicalSkill): readonly TerminalTask[] {
  const predicates =
    skill === "kibi-usage"
      ? PREDICATE_HELD_OUT_CASE_IDS.map((taskId) => ({
          kind: "predicate" as const,
          taskId,
          family: PREDICATE_SEMANTIC_CLASSES.get(taskId) ?? "predicate",
          replicates: [1, 2, 3] as const,
        }))
      : [];
  // The held-out gate matrix is contracted to the core families.
  const skills = buildCoreSkillCatalog(skill)
    .filter(
      (task) =>
        task.split === "held-out" && task.family !== "fact-predicate-modeling",
    )
    .map((task) => ({
      kind: "skill" as const,
      taskId: task.id,
      family: task.family,
      replicates: [undefined] as const,
    }));
  return [...predicates, ...skills];
}

/**
 * The held-out cells one evaluation runs: three arms of every terminal task,
 * with the predicate cases replicated three times.
 */
export function heldOutCellPlan(skill: CanonicalSkill): Readonly<{
  predicate: number;
  skill: number;
  total: number;
  taskIds: readonly string[];
}> {
  const plan = terminalTasks(skill);
  const count = (kind: TerminalTask["kind"]) =>
    plan
      .filter((task) => task.kind === kind)
      .reduce((total, task) => total + task.replicates.length * 3, 0);
  const predicate = count("predicate");
  const skills = count("skill");
  return {
    predicate,
    skill: skills,
    total: predicate + skills,
    taskIds: [...new Set(plan.map((task) => task.taskId))],
  };
}

/** The catalog tasks the held-out matrix of one skill runs, nothing else. */
export function heldOutTaskSpecs(skill: CanonicalSkill) {
  const wanted = new Set(heldOutCellPlan(skill).taskIds);
  return buildSkillCatalog(skill).filter((task) => wanted.has(task.id));
}

async function resolveTerminalTask(fixtureRunRoot: string, task: TerminalTask) {
  const taskPath = join(
    fixtureRunRoot,
    "held-out",
    "tasks",
    task.taskId,
    "task.json",
  );
  const text = await readFile(taskPath, "utf8");
  const manifest = parseHeldOutTaskManifest(text);
  const fixture = await resolveTaskFixture({
    fixtureRunRoot,
    taskId: task.taskId,
    publicClaim: {
      taskId: task.taskId,
      text: manifest.task.prompt,
      publicManifestHash: sha256(text),
      workspaceHash: manifest.workspaceHash,
    },
  });
  return { ...task, fixture };
}

function frozenCandidateHashes(
  variants: readonly [
    { readonly variant: string; readonly bodyHash: string },
    { readonly variant: string; readonly bodyHash: string },
    { readonly variant: string; readonly bodyHash: string },
  ],
) {
  const [baseline, oneShot, candidate] = variants;
  if (
    baseline.variant !== "baseline" ||
    oneShot.variant !== "one-shot" ||
    candidate.variant !== "skillopt"
  ) {
    throw new Error("terminal_variant_set_invalid");
  }
  return {
    baseline: baseline.bodyHash,
    oneShot: oneShot.bodyHash,
    skillopt: candidate.bodyHash,
  };
}

// covered_by TEST-skillopt-codex-optimization
export const defaultEvaluateHeldOut: RealOptimizationDependencies["evaluateHeldOut"] =
  async (input): Promise<HeldOutEvaluation> => {
    const host = input.host ?? selectedSkillOptHost(input.env);
    // A host that confines cells with permission rules stages no `bwrap`;
    // everything else about the staged runtime is checked the same way.
    const runtime = requireRuntime(
      input.runtime,
      skillOptHostImplementation(host).osSandbox ? "bwrap" : "permission-rules",
    );
    const cellRunner = input.cellRunner ?? runCodexCell;
    const candidateHashes = frozenCandidateHashes(input.variants);
    const taskPlan = terminalTasks(input.skill);
    const uniqueTaskIds = (kind: TerminalTask["kind"]): readonly string[] =>
      taskPlan
        .filter((task) => task.kind === kind)
        .map((task) => task.taskId)
        .filter((taskId, index, all) => all.indexOf(taskId) === index);
    const expected = {
      predicate: taskPlan
        .filter((task) => task.kind === "predicate")
        .reduce((total, task) => total + task.replicates.length * 3, 0),
      skill: taskPlan
        .filter((task) => task.kind === "skill")
        .reduce((total, task) => total + task.replicates.length * 3, 0),
    };
    const expectedTotal = expected.predicate + expected.skill;
    const receiptStore = new HeldOutReceiptStore({
      artifactRoot: input.artifactRoot,
      roots: input.roots,
      candidateHashes,
      // Bind the selected skill's predicate and skill task IDs.
      heldOutCaseIds: [
        ...uniqueTaskIds("predicate"),
        ...uniqueTaskIds("skill"),
      ],
      runId: input.runId,
      fixtureClaimRoot: input.roots.corpus,
      expectedPhysicalCellCount: expectedTotal,
    });
    return receiptStore.withLease(async () => {
      const terminal = await receiptStore.loadTerminal();
      if (terminal !== undefined) {
        return heldOutEvaluationFromReceipt(terminal.receipt);
      }
      const reservation = await receiptStore.reserve();
      const tasks = await Promise.all(
        taskPlan.map((task) =>
          resolveTerminalTask(runtime.fixtureRunRoot, task),
        ),
      );
      const cells: HeldOutPhysicalCell[] = [];
      for (const task of tasks) {
        for (const variant of input.variants) {
          for (const replicate of task.replicates) {
            const request = {
              schemaVersion: "1.0.0" as const,
              artifactType: "episode-request" as const,
              episodeId: randomUUID(),
              runId: input.runId,
              runLockHash: variant.bodyHash,
              variant: variant.variant,
              skill: input.skill,
              taskId: task.taskId,
              attempt: 1 as const,
              ...(replicate === undefined ? {} : { replicate }),
              prompt: task.fixture.publicClaim.text,
              workspaceFixtureHash: task.fixture.workspaceHash,
            };
            const completed = await cellRunner({
              request,
              fixtureRoot: task.fixture.workspaceRoot,
              sourceWorktree: input.sourceWorktree,
              artifactRoot: input.artifactRoot,
              targetSkill: input.skill,
              candidate:
                variant.description === undefined
                  ? { body: variant.body }
                  : { body: variant.body, description: variant.description },
              codexExecutable: runtime.codexExecutable,
              bwrapExecutable: runtime.bwrapExecutable,
              env: input.env,
              finalStateRequests: taskFinalStateRequests(
                task.taskId,
                task.fixture.evaluatorManifest.protocolContract
                  ?.exactMigrationApply !== undefined,
              ),
              evaluatorManifest: task.fixture.evaluatorManifest,
              hiddenMarkers: runtime.hiddenMarkers ?? [],
              pricingHash: runtime.pricingHash ?? "0".repeat(64),
              priceAmount: runtime.priceAmount ?? 0,
              timeoutMs: runtime.timeoutMs ?? DEFAULT_CELL_TIMEOUT_MS,
            });
            assertCellInfrastructureHealthy(completed, {
              stage: "held-out",
              taskId: task.taskId,
              variant: variant.variant,
            });
            await input.recordCell?.({
              kind: task.kind,
              taskId: task.taskId,
              family: task.family,
              variant: variant.variant,
              ...(replicate === undefined ? {} : { replicate }),
              episodeId: request.episodeId,
              receiptStatus: completed.receipt.result.status,
              hardPass: completed.receipt.result.hardPass,
              score: completed.receipt.result.score,
              receiptPath: completed.receiptPath,
              artifactDirectory: completed.artifactDirectory,
            });
            cells.push({
              kind: task.kind,
              taskId: task.taskId,
              family: task.family,
              request,
              receipt: completed.receipt,
              ...(task.kind === "predicate"
                ? {
                    predicateEvidence: completed.receipt.result.hardPass
                      ? { outcome: "pass" as const, caseId: task.taskId }
                      : {
                          outcome: "fail" as const,
                          caseId: task.taskId,
                          failure: "malformed-snapshot" as const,
                        },
                  }
                : {}),
            });
          }
        }
      }
      const review = evaluateHeldOutMatrix({
        reservation,
        physicalCells: cells,
        expected: {
          ...expected,
          total: expectedTotal,
        },
      });
      const persisted = await receiptStore.persistTerminal(
        review.terminalReceipt,
      );
      return heldOutEvaluationFromReceipt(persisted.receipt);
    });
  };
