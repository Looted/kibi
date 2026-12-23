import type { OperationContext } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import type { McpOperationRuntime } from "../runtime/mcp-runtime.js";

import type {
  appendUsageLogLine,
  classifyDiagnosticError,
  deriveDiagnosticFields,
  extractToolCallPayload,
} from "../diagnostics.js";
import type { CheckArgs } from "../tools/check.js";
import type { CoverageArgs } from "../tools/coverage.js";
import type { DeleteArgs } from "../tools/delete.js";
import type { DeriveTestPlanArgs } from "../tools/derive-test-plan.js";
import type { FindGapsArgs } from "../tools/find-gaps.js";
import type { GraphArgs } from "../tools/graph.js";
import type { ModelRequirementArgs } from "../tools/model-requirement.js";
import type { PlanBootstrapArgs } from "../tools/plan-bootstrap.js";
import type { QueryArgs } from "../tools/query.js";
import type { SearchArgs } from "../tools/search.js";
import type { SemanticAdvisorArgs } from "../tools/semantic-advisor.js";
import type {
  SkillsListArgs,
  SkillsLoadArgs,
  SkillsReadArgs,
} from "../tools/skills.js";
import type { SparqlArgs } from "../tools/sparql.js";
import type { StatusArgs } from "../tools/status.js";
import type { SuggestPredicatesArgs } from "../tools/suggest-predicates.js";
import type { UpsertArgs } from "../tools/upsert.js";

export interface ToolConfig {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export type ToolHandler = (args: Record<string, unknown>) => Promise<unknown>;

export type ToolHandlerArgs = Record<string, unknown> & {
  _requestId?: string;
};

export type Awaitable<T> = T | Promise<T>;
export type DefaultRuntimeProlog = PrologProcess;

export interface ToolsRuntime<TProlog = DefaultRuntimeProlog> {
  diagnosticModeEnabled: () => boolean;
  appendUsageLogLine: typeof appendUsageLogLine;
  classifyDiagnosticError: typeof classifyDiagnosticError;
  deriveDiagnosticFields: typeof deriveDiagnosticFields;
  extractToolCallPayload: typeof extractToolCallPayload;
  tools: ToolConfig[];
  activeBranchName: () => Awaitable<string>;
  ensureProlog: () => Promise<TProlog>;
  resetProlog: (reason: string) => Promise<void>;
  inFlightRequests: () => Awaitable<Map<string, Promise<unknown>>>;
  isShuttingDown: () => Awaitable<boolean>;
  prologProcess: () => Awaitable<{ getPid: () => number } | null>;
  operationRuntime: McpOperationRuntime<TProlog>;
  handleKbCheck: (
    prolog: TProlog,
    args: CheckArgs,
    context?: OperationContext,
  ) => Promise<unknown>;
  handleKbCoverage: (
    prolog: TProlog,
    args: CoverageArgs,
    context?: OperationContext,
  ) => Promise<unknown>;
  handleKbDelete: (prolog: TProlog, args: DeleteArgs) => Promise<unknown>;
  handleKbFindGaps: (prolog: TProlog, args: FindGapsArgs) => Promise<unknown>;
  handleKbGraph: (prolog: TProlog, args: GraphArgs) => Promise<unknown>;
  handleKbDeriveTestPlan: (
    prolog: TProlog,
    args: DeriveTestPlanArgs,
  ) => Promise<unknown>;
  handleSparql: (
    args: SparqlArgs,
    context: OperationContext,
  ) => Promise<unknown>;
  handleKbQuery: (
    prolog: TProlog,
    args: QueryArgs,
    context?: OperationContext,
  ) => Promise<unknown>;
  handleKbSearch: (
    prolog: TProlog,
    args: SearchArgs,
    context?: OperationContext,
  ) => Promise<unknown>;
  handleKbStatus: (
    prolog: TProlog,
    args: StatusArgs,
    context?: OperationContext,
  ) => Promise<unknown>;
  handleKbSemanticAdvisor: (
    args: SemanticAdvisorArgs,
    context: OperationContext,
  ) => Promise<unknown>;
  handleKbSkillsList: (args: SkillsListArgs) => Promise<unknown>;
  handleKbSkillsLoad: (args: SkillsLoadArgs) => Promise<unknown>;
  handleKbSkillsRead: (args: SkillsReadArgs) => Promise<unknown>;
  handleKbUpsert: (prolog: TProlog, args: UpsertArgs) => Promise<unknown>;
  handleKbValidateUpsert: (
    prolog: TProlog,
    args: UpsertArgs,
  ) => Promise<unknown>;
  handleKbModelRequirement: (
    prolog: TProlog,
    args: ModelRequirementArgs,
    context: OperationContext,
  ) => Promise<unknown>;
  handleKbSuggestPredicates: (
    prolog: TProlog,
    args: SuggestPredicatesArgs,
    context: OperationContext,
  ) => Promise<unknown>;
  handleKbPlanBootstrap: (
    args: PlanBootstrapArgs,
    context: OperationContext,
  ) => Promise<unknown>;
  /** Optional test/host override; production falls back to the shared executor. */
  handleKbCompileIntent?: (
    args: Record<string, unknown>,
    context: OperationContext,
  ) => Promise<unknown>;
  handleKbApplyPlan?: (
    args: Record<string, unknown>,
    context: OperationContext,
  ) => Promise<unknown>;
  preflightApplyPlan?: (
    args: Record<string, unknown>,
    context: OperationContext,
  ) => Promise<void>;
  handleKbIngestProof?: (
    args: Record<string, unknown>,
    context: OperationContext,
  ) => Promise<unknown>;
}
