import type {
  MigrationPlan,
  MigrationPlanDigest,
} from "../../public/operations/migration-plan.js";
import type { BootstrapPlanV1 } from "../bootstrap/types.js";
import type { CompilePlanV1, SourceWritePlan } from "./compile-intent.js";

export type ApplyPlanArgs =
  | Readonly<{
      plan: BootstrapPlanV1;
      approvedPlanHash: string;
    }>
  | Readonly<{
      plan: CompilePlanV1;
      approvedPlanHash: string;
    }>
  | Readonly<{
      plan: MigrationPlan;
      approvedPlanHash: string;
      approvedActionIds: readonly string[];
    }>
  | Readonly<{
      plan: EntityDeletionPlan;
      approvedPlanHash: string;
    }>
  | Readonly<{
      recoveryJournalId: string;
    }>;

/**
 * What a caller sends: the plan with its hash, or only the planHash of a
 * compiled plan Kibi kept, which is loaded into the plan form first.
 */
export type ApplyPlanInput =
  | ApplyPlanArgs
  | Readonly<{
      approvedPlanHash: string;
    }>;

export type EntityDeletionPlan = Readonly<{
  version: "kibi.entity-deletion-plan.v1";
  planHash: string;
  entityIds: readonly string[];
  sourceHashes: Readonly<Record<string, string | null>>;
  sourceWrites?: readonly SourceWritePlan[];
  supersessionRequired: boolean;
}>;

export type PlanApplyRecoveredJournal = Readonly<{
  journalId: string;
  planHash: string;
  action: "completed" | "rolled_back";
  restoredPaths: readonly string[];
}>;

export type BootstrapActionResult = Readonly<{
  actionId: string;
  outcome: "applied" | "failed" | "skipped";
  detail: string;
}>;

export type ApplyPlanResult =
  | Readonly<{
      version: "kibi.plan-apply-result.v1";
      outcome: "applied" | "replayed" | "partially_applied" | "rejected";
      planHash: string;
      actionResults: readonly BootstrapActionResult[];
      changedEntities: number;
      changedRelationships: number;
      finalSnapshots: {
        branch: string;
        kbSnapshotId: string;
        workspaceSnapshot: string;
      };
      recoveryJournalId: string | null;
      changedPaths?: readonly string[];
      validationSummary?: Readonly<Record<string, unknown>>;
      status?: "committed_with_repairs" | "rejected";
      effectFailures?: readonly Readonly<Record<string, unknown>>[];
      nextActions?: readonly Readonly<Record<string, unknown>>[];
    }>
  | Readonly<{
      version: "kibi.plan-apply-result.v1";
      /**
       * applied: this call committed the plan. replayed / rolled_back: a
       * plan journal recovery completed or rolled back an interrupted
       * application.
       */
      outcome: "applied" | "replayed" | "rolled_back";
      planHash: string;
      changedEntities: number;
      changedRelationships: number;
      changedPaths: readonly string[];
      finalSnapshots: {
        branch: string;
        kbSnapshotId: string;
        workspaceSnapshot: string;
      };
      validationSummary: {
        stepsValidated: number;
        stepsApplied: number;
        sourceHashesChecked: number;
        notes: readonly string[];
        /** Interrupted plan journals this call finished before its own work. */
        recoveredJournals?: readonly PlanApplyRecoveredJournal[];
      };
      recoveryJournalId: string | null;
      status?: "committed_with_repairs";
      effectFailures?: readonly Readonly<Record<string, unknown>>[];
      nextActions?: readonly Readonly<Record<string, unknown>>[];
    }>
  | Readonly<{
      version: "kibi.entity-deletion-apply-result.v1";
      outcome: "applied";
      planHash: string;
      deleted: number;
      sourcePaths: readonly string[];
      recoveryJournalId?: string | null;
      status?: "committed_with_repairs";
      nextActions?: readonly Readonly<Record<string, unknown>>[];
    }>
  | Readonly<{
      version: "kibi.migration-apply-result.v1";
      /**
       * applied: every approved action applied. partially_applied: some
       * actions applied before one failed. refused: nothing was applied and
       * every failure was a refusal (a precondition failed before the action
       * changed anything; the detail says why), so there is nothing to
       * reconcile; the envelope is an error (MIGRATION_PLAN_REFUSED).
       * reconciliation_required: nothing was applied but an action failed
       * without being refused, so its effect must be inspected.
       */
      outcome:
        | "applied"
        | "partially_applied"
        | "replayed"
        | "refused"
        | "reconciliation_required";
      planHash: string;
      actionResults: readonly Readonly<{
        actionId: string;
        outcome: "applied" | "failed" | "skipped";
        detail: string;
      }>[];
      finalSnapshots: {
        branch: string;
        kbSnapshotId: string;
        workspaceSnapshot: string;
      };
      notes: readonly string[];
      remainingPlan?: MigrationPlanDigest;
      closeout?: {
        taskOutcome: "complete" | "interim" | "blocked";
        kbState:
          | "clean_fresh"
          | "stale"
          | "dirty"
          | "legacy_compat"
          | "not_evaluated";
        snapshotState: "fresh" | "dirty" | "unavailable" | "not_evaluated";
        proofState: "tested" | "mixed" | "unresolved" | "not_evaluated";
        limitationDisposition:
          | "none"
          | "accepted"
          | "unaccepted"
          | "not_applicable";
      };
    }>;
