import {
  OPERATION_CATALOG,
  type OperationInputOf,
  type OperationName,
  getSpec,
  statusSpec,
} from "@getkibi/runtime";
import {
  MODEL_ROUTES,
  SKILL_ROUTES,
  dispatchComposite,
  executeApplyPlan,
  executeCompileIntent,
  executeDelete,
  executeIngestProof,
  executeUpsertRequest,
  preflightApplyPlan,
} from "@getkibi/runtime";
import type {
  InputRecovery,
  OperationContext,
  RuntimeOperationSpec,
} from "@getkibi/runtime";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";

import { OPTIONAL_TOOL_NAMES, enabledOptionalTools } from "../tools-config.js";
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
import { startJob } from "./jobs.js";
import type { ToolHandler, ToolsRuntime } from "./tool-types.js";

type ToolRegistrar<TProlog> = (
  server: McpServer,
  name: string,
  description: string,
  inputSchema: object,
  handler: ToolHandler,
  runtime: ToolsRuntime<TProlog>,
  spec?: RuntimeOperationSpec<Record<string, unknown>, unknown>,
  annotations?: ToolAnnotations,
  outputSchema?: object,
  businessInputSchema?: object,
  inputRecovery?: InputRecovery,
) => void;

type ToolRegistration = {
  readonly name: OperationName;
  readonly execute: (
    context: OperationContext,
    args: Record<string, unknown>,
  ) => Promise<unknown>;
};

const CLI_ROUTE_BY_OPERATION: ReadonlyMap<unknown, string> = new Map(
  OPERATION_CATALOG.map((spec) => [spec.name, spec.cliName]),
);

/**
 * A result whose nextActions name an operation this session does not list
 * (under the core profile) gets a text line with that operation's CLI route,
 * so the step can still be followed. Other results are returned as they are.
 */
export function withUnlistedRoutes(
  result: unknown,
  listed: ReadonlySet<string> | undefined,
): unknown {
  if (listed === undefined || result === null || typeof result !== "object")
    return result;
  const { content, structuredContent } = result as {
    content?: unknown;
    structuredContent?: {
      nextActions?: unknown;
      data?: { nextActions?: unknown };
      // kb_status names its bootstrap step on its own.
      bootstrap?: { nextAction?: unknown };
    };
  };
  if (!Array.isArray(content)) return result;
  const routes = new Map<string, string>();
  const add = (action: unknown): void => {
    const operation = (action as { operation?: unknown } | null)?.operation;
    const cli = CLI_ROUTE_BY_OPERATION.get(operation);
    if (cli !== undefined && !listed.has(operation as string)) {
      routes.set(operation as string, cli);
    }
  };
  for (const list of [
    structuredContent?.nextActions,
    structuredContent?.data?.nextActions,
  ]) {
    if (Array.isArray(list)) for (const action of list) add(action);
  }
  add(structuredContent?.bootstrap?.nextAction);
  if (routes.size === 0) return result;
  return {
    ...result,
    content: [
      ...content,
      {
        type: "text",
        text: `Not listed in this session, so run with the same input through the project CLI: ${[
          ...routes,
        ]
          .map(
            ([operation, cli]) =>
              `${operation} as npx --no-install kibi ${cli} --input -`,
          )
          .join("; ")}.`,
      },
    ],
  };
}

export function registerConfiguredTools<TProlog>(
  server: McpServer,
  runtime: ToolsRuntime<TProlog>,
  registerTool: ToolRegistrar<TProlog>,
  // The tool profile's names; every configured tool when absent.
  listed?: ReadonlySet<string>,
): void {
  const toolDef = (name: string) => {
    const t = runtime.tools.find((tool) => tool.name === name);
    if (!t) throw new Error(`Unknown tool: ${name}`);
    return t as typeof t & {
      annotations?: ToolAnnotations;
      outputSchema?: Readonly<Record<string, unknown>>;
    };
  };
  const prologFor = (context: OperationContext): TProlog => {
    const prolog = runtime.operationRuntime.sessionProlog(context);
    if (!prolog) {
      throw new Error("Operation requires a session Prolog process");
    }
    return prolog;
  };
  const withSessionProlog = (context: OperationContext): OperationContext => ({
    ...context,
    prolog: prologFor(context) as unknown as NonNullable<
      OperationContext["prolog"]
    >,
  });
  const register = ({ name, execute }: ToolRegistration): void => {
    const optional = (OPTIONAL_TOOL_NAMES as readonly string[]).includes(name);
    // A tool profile lists only its names; an optional tool someone enabled
    // by name is listed in every profile.
    if (listed !== undefined && !listed.has(name) && !optional) return;
    // Optional tools (kb_sparql_remote) are registered only when enabled;
    // every other configured tool must have a definition.
    if (optional && !runtime.tools.some((tool) => tool.name === name)) {
      return;
    }
    const definition = toolDef(name);
    const publicSpec = getSpec(name);
    const spec: RuntimeOperationSpec<Record<string, unknown>, unknown> = {
      name,
      effects: publicSpec.effects,
      requiresProlog: publicSpec.requiresProlog,
      ...(publicSpec.agentVisibleStructuredData === true
        ? { agentVisibleStructuredData: true }
        : {}),
      execute: async (args, context) =>
        withUnlistedRoutes(await execute(context, args), listed),
    };
    registerTool(
      server,
      name,
      definition.description,
      definition.inputSchema,
      async () => undefined,
      runtime,
      spec,
      definition.annotations,
      definition.outputSchema,
      publicSpec.businessInputSchema,
      publicSpec.inputRecovery,
    );
  };

  // INTENTIONAL ARGUMENT CASTS: The `args as (unknown as)? XyzArgs` casts below
  // bridge the generic ToolHandler (which receives Record<string, unknown>) to the
  // specific handler argument types. Argument shapes are validated by Zod schemas
  // (via jsonSchemaToZod) before the handler is invoked, so the casts are safe at runtime.
  register({
    name: "kb_query",
    execute: async (context, args) =>
      runtime.handleKbQuery(prologFor(context), args as QueryArgs, context),
  });
  register({
    name: "kb_search",
    execute: async (context, args) =>
      runtime.handleKbSearch(
        prologFor(context),
        args as unknown as SearchArgs,
        context,
      ),
  });
  register({
    name: "kb_status",
    execute: async (context, args) =>
      // Status owns its non-mutating fallback. Do not require the session engine
      // here: an absent or unreadable branch store is exactly the condition it
      // must be able to describe.
      statusSpec.execute(args as StatusArgs, context),
  });
  register({
    name: "kb_skills",
    execute: async (context, args) =>
      dispatchComposite(
        "action",
        {
          list: {
            ...SKILL_ROUTES.list,
            execute: async (input) =>
              runtime.handleKbSkillsList(input as SkillsListArgs),
          },
          load: {
            ...SKILL_ROUTES.load,
            execute: async (input) =>
              runtime.handleKbSkillsLoad(input as unknown as SkillsLoadArgs),
          },
          read: {
            ...SKILL_ROUTES.read,
            execute: async (input) =>
              runtime.handleKbSkillsRead(input as unknown as SkillsReadArgs),
          },
        },
        args,
        context,
      ),
  });
  register({
    name: "kb_find_gaps",
    execute: async (context, args) =>
      runtime.handleKbFindGaps(prologFor(context), args as FindGapsArgs),
  });
  register({
    name: "kb_coverage",
    execute: async (context, args) =>
      runtime.handleKbCoverage(
        prologFor(context),
        args as CoverageArgs,
        context,
      ),
  });
  register({
    name: "kb_graph",
    execute: async (context, args) =>
      runtime.handleKbGraph(prologFor(context), args as unknown as GraphArgs),
  });
  register({
    name: "kb_sparql_remote",
    execute: async (context, args) =>
      runtime.handleSparql(args as SparqlArgs, context),
  });
  register({
    name: "kb_model",
    execute: async (context, args) =>
      dispatchComposite(
        "mode",
        {
          analyze: {
            ...MODEL_ROUTES.analyze,
            execute: async (input) =>
              runtime.handleKbSemanticAdvisor(
                input as unknown as SemanticAdvisorArgs,
                context,
              ),
          },
          requirement: {
            ...MODEL_ROUTES.requirement,
            execute: async (input) =>
              runtime.handleKbModelRequirement(
                prologFor(context),
                input as unknown as ModelRequirementArgs,
                withSessionProlog(context),
              ),
          },
          "test-plan": {
            ...MODEL_ROUTES["test-plan"],
            execute: async (input) =>
              runtime.handleKbDeriveTestPlan(
                prologFor(context),
                input as unknown as DeriveTestPlanArgs,
              ),
          },
          predicates: {
            ...MODEL_ROUTES.predicates,
            execute: async (input) =>
              runtime.handleKbSuggestPredicates(
                prologFor(context),
                input as unknown as SuggestPredicatesArgs,
                withSessionProlog(context),
              ),
          },
        },
        args,
        context,
      ),
  });
  register({
    name: "kb_upsert",
    execute: async (context, args) =>
      // The CLI's entry point, so implementedBy links (or is refused) alike.
      executeUpsertRequest(
        args as unknown as UpsertArgs,
        withSessionProlog(context),
      ),
  });
  register({
    name: "kb_record",
    // One kb_upsert payload, run through kb_upsert, then kb_check changed.
    execute: async (context, args) =>
      getSpec("kb_record").execute(
        args as OperationInputOf<"kb_record">,
        withSessionProlog(context),
      ),
  });
  register({
    name: "kb_delete",
    execute: async (context, args) =>
      executeDelete(args as unknown as DeleteArgs, withSessionProlog(context)),
  });
  register({
    name: "kb_check",
    execute: async (context, args) => {
      const { async: asyncMode, ...checkArgs } = args as Record<
        string,
        unknown
      > & { async?: boolean };
      // Without a registered kb_job_status nothing could poll the receipt,
      // so async falls back to a synchronous check.
      if (asyncMode !== true || !enabledOptionalTools().has("kb_job_status")) {
        return runtime.handleKbCheck(
          prologFor(context),
          args as unknown as CheckArgs,
          context,
        );
      }
      // Long-KB full checks can exceed the tool timeout. Detach into a job
      // and return the kibi.job.v1 receipt immediately; the agent polls
      // kb_job_status for the terminal state and full result. The job
      // outlives the request, so it gets its own signal.
      return startJob("kb_check", () =>
        runtime.handleKbCheck(
          prologFor(context),
          checkArgs as unknown as CheckArgs,
          { ...context, signal: new AbortController().signal },
        ),
      );
    },
  });
  register({
    name: "kb_review_firm_edit",
    execute: async (context, args) =>
      getSpec("kb_review_firm_edit").execute(
        args as OperationInputOf<"kb_review_firm_edit">,
        context,
      ),
  });
  register({
    name: "kb_prepare_impact_review",
    execute: async (context, args) =>
      getSpec("kb_prepare_impact_review").execute(
        args as OperationInputOf<"kb_prepare_impact_review">,
        context,
      ),
  });
  register({
    name: "kb_author_impact_review",
    execute: async (context, args) =>
      getSpec("kb_author_impact_review").execute(
        args as OperationInputOf<"kb_author_impact_review">,
        context,
      ),
  });
  register({
    name: "kb_plan_bootstrap",
    execute: async (context, args) =>
      runtime.handleKbPlanBootstrap(
        args as unknown as PlanBootstrapArgs,
        context,
      ),
  });
  register({
    name: "kb_compile_intent",
    execute: async (context, args) =>
      runtime.handleKbCompileIntent
        ? runtime.handleKbCompileIntent(args, context)
        : executeCompileIntent(args as never, context as never),
  });
  register({
    name: "kb_apply_plan",
    execute: async (context, args) => {
      const { async: asyncMode, ...applyArgs } = args as Record<
        string,
        unknown
      > & { async?: boolean };
      const apply = (applyContext: OperationContext) =>
        runtime.handleKbApplyPlan
          ? runtime.handleKbApplyPlan(applyArgs, applyContext)
          : executeApplyPlan(applyArgs as never, applyContext as never);
      // Without a registered kb_job_status nothing could poll the receipt,
      // so async falls back to a synchronous apply (which still reports
      // progress when the request carries a progressToken).
      if (asyncMode !== true || !enabledOptionalTools().has("kb_job_status")) {
        return apply(context);
      }
      // A large bootstrap plan can outlast any client request timeout.
      // Detach it into a job and return the kibi.job.v1 receipt; the agent
      // polls kb_job_status. The request is over once the receipt returns,
      // so the job reports no progress and refreshes the branch stamp itself.
      // Input and stale-plan errors (missing or wrong approvedPlanHash, a
      // changed snapshot) fail this call rather than the job; the apply
      // repeats every check under the workspace lock.
      await (runtime.preflightApplyPlan ?? preflightApplyPlan)(
        applyArgs as never,
        context as never,
      );
      const { onProgress: _requestProgress, ...jobContext } = context;
      return startJob("kb_apply_plan", async () => {
        const result = await apply(jobContext);
        await runtime.operationRuntime.afterSuccess(
          {
            name: "kb_apply_plan",
            effects: getSpec("kb_apply_plan").effects,
            requiresProlog: true,
            execute: async () => undefined,
          },
          jobContext,
        );
        return result;
      });
    },
  });
  register({
    name: "kb_supersede",
    execute: async (context, args) =>
      getSpec("kb_supersede").execute(
        args as OperationInputOf<"kb_supersede">,
        context,
      ),
  });
  register({
    name: "kb_ingest_proof",
    execute: async (context, args) =>
      runtime.handleKbIngestProof
        ? runtime.handleKbIngestProof(args, context)
        : executeIngestProof(args as never, context as never),
  });
}
