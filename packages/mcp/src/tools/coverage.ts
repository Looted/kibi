import {
  type CoverageInput,
  type LegacyMigrationPlan,
  type MigrationPlan,
  type RepairPlan,
  executeCoverage,
} from "@getkibi/runtime";
import type { OperationContext } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import { createDiscoveryContext } from "./discovery-adapter.js";

type ReportingProlog = Pick<PrologProcess, "query">;

export type CoverageArgs = CoverageInput;

export interface CoverageResult {
  readonly content: readonly {
    readonly type: string;
    readonly text?: string;
  }[];
  structuredContent?: {
    readonly summary: Readonly<Record<string, number>>;
    readonly rows: readonly Readonly<Record<string, unknown>>[];
    readonly repairPlan?: RepairPlan;
    readonly legacyMigrationPlan?: LegacyMigrationPlan;
    readonly symbolRepairPlan?: Readonly<Record<string, unknown>>;
    readonly migrationPlan?: MigrationPlan;
    readonly meta?: Readonly<Record<string, unknown>>;
  };
}

export async function handleKbCoverage(
  prolog: ReportingProlog,
  args: CoverageArgs,
  context?: OperationContext,
): Promise<CoverageResult> {
  return executeCoverage(
    { ...args },
    createDiscoveryContext(prolog as PrologProcess, context),
  );
}
