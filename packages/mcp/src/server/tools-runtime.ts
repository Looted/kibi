import {
  type OperationInputOf,
  getSpec,
  nodeFilesystem,
  nodeGit,
} from "@getkibi/runtime";
import type { PrologPort, PrologQueryResult } from "@getkibi/runtime";
import type { PrologProcess } from "@getkibi/runtime";
import {
  DIAGNOSTIC_MODE_ENABLED,
  appendUsageLogLine,
  classifyDiagnosticError,
  deriveDiagnosticFields,
  extractToolCallPayload,
} from "../diagnostics.js";
import { isMcpDebugEnabled } from "../env.js";
import { createMcpRuntime } from "../runtime/mcp-runtime.js";
import { TOOLS } from "../tools-config.js";
import { handleKbCheck } from "../tools/check.js";
import { handleKbCoverage } from "../tools/coverage.js";
import { handleKbDelete } from "../tools/delete.js";
import { handleKbDeriveTestPlan } from "../tools/derive-test-plan.js";
import { handleKbFindGaps } from "../tools/find-gaps.js";
import { handleKbGraph } from "../tools/graph.js";
import { handleKbModelRequirement } from "../tools/model-requirement.js";
import { handleKbPlanBootstrap } from "../tools/plan-bootstrap.js";
import { handleKbQuery } from "../tools/query.js";
import { handleKbSearch } from "../tools/search.js";
import { handleKbSemanticAdvisor } from "../tools/semantic-advisor.js";
import {
  handleKbSkillsList,
  handleKbSkillsLoad,
  handleKbSkillsRead,
} from "../tools/skills.js";
import { handleKbStatus } from "../tools/status.js";
import { handleKbSuggestPredicates } from "../tools/suggest-predicates.js";
import { handleKbUpsert } from "../tools/upsert.js";
import { handleKbValidateUpsert } from "../tools/validate-upsert.js";
import { resolveWorkspaceRoot } from "../workspace.js";
import { readBranchKbStamp } from "./kb-freshness.js";
import type {
  DefaultRuntimeProlog,
  ToolConfig,
  ToolsRuntime,
} from "./tool-types.js";

type SessionModule = typeof import("./session.js");

interface ToolsServerDeps {
  getSessionModule: () => Promise<SessionModule>;
}

const defaultToolsServerDeps: ToolsServerDeps = {
  getSessionModule: () => import("./session.js"),
};

let sessionModulePromise: Promise<SessionModule> | null = null;
const prologPorts = new WeakMap<PrologProcess, PrologPort>();

export function _setToolsServerDepsForTests(
  deps: Partial<ToolsServerDeps>,
  resetPromise = false,
): void {
  defaultToolsServerDeps.getSessionModule =
    deps.getSessionModule ?? defaultToolsServerDeps.getSessionModule;
  if (resetPromise) {
    sessionModulePromise = null;
  }
}

export function _resetSessionModulePromise(): void {
  sessionModulePromise = null;
}

/* v8 ignore next (3 lines) — lazy async module loader; body only executes once per process
 * when DEFAULT_TOOLS_RUNTIME.activeBranchName/ensureProlog/etc. are first called.
 * Cannot be re-triggered without process restart (sessionModulePromise is module-level). */
async function getSessionModule(): Promise<SessionModule> {
  sessionModulePromise ??= defaultToolsServerDeps.getSessionModule();
  return sessionModulePromise;
}

function adaptProlog(prolog: PrologProcess): PrologPort {
  const existing = prologPorts.get(prolog);
  if (existing) {
    return existing;
  }
  const engine = prolog as PrologProcess & {
    query: (goal: string, signal?: AbortSignal) => Promise<PrologQueryResult>;
    queryEntities?: NonNullable<PrologPort["queryEntities"]>;
    searchEntities?: NonNullable<PrologPort["searchEntities"]>;
    storageStatus?: () => Promise<PrologQueryResult>;
    queryStatusJson?: (signal?: AbortSignal) => Promise<PrologQueryResult>;
  };
  const queryEntities = engine.queryEntities;
  const searchEntities = engine.searchEntities;
  const storageStatus = engine.storageStatus;
  const queryStatusJson = engine.queryStatusJson;
  let lastResult: PrologQueryResult | null = null;
  const port: PrologPort = {
    query: async (goal, signal) => {
      lastResult = await engine.query(goal, signal);
      return lastResult;
    },
    nextSolution: async () => {
      const result = lastResult;
      lastResult = null;
      return result;
    },
    save: (signal) => engine.query("kb_save", signal),
    ...(typeof queryEntities === "function"
      ? {
          // The captured method uses .call(engine, ...) below to preserve the
          // EngineClient receiver (unbound queryStatusJson breaks this.command).
          queryEntities: (
            input: Parameters<NonNullable<PrologPort["queryEntities"]>>[0],
            signal?: AbortSignal,
          ) => queryEntities.call(engine, input, signal),
        }
      : {}),
    ...(typeof searchEntities === "function"
      ? {
          searchEntities: (
            input: Parameters<NonNullable<PrologPort["searchEntities"]>>[0],
            signal?: AbortSignal,
          ) => searchEntities.call(engine, input, signal),
        }
      : {}),
    ...(typeof storageStatus === "function"
      ? {
          storageStatus: () => storageStatus.call(engine),
        }
      : {}),
    ...(typeof queryStatusJson === "function"
      ? {
          queryStatusJson: (signal?: AbortSignal) =>
            queryStatusJson.call(engine, signal),
        }
      : {}),
  };
  prologPorts.set(prolog, port);
  return port;
}

/** Test seam: adapt a session engine so AbortSignal reaches EngineClient/PrologPort methods. */
export function _adaptPrologForTests(prolog: PrologProcess): PrologPort {
  return adaptProlog(prolog);
}

const operationRuntime = createMcpRuntime<PrologProcess>({
  workspaceRoot: resolveWorkspaceRoot(),
  attachedBranchKbPath: async () =>
    (await getSessionModule()).getAttachedBranchKbPath(),
  ensureProlog: async () => (await getSessionModule()).ensureProlog(),
  adaptProlog,
  fs: nodeFilesystem,
  git: nodeGit,
  net: { fetch: (input, init) => globalThis.fetch(input, init) },
  refreshAttachedBranchStamp: async () => {
    const session = await getSessionModule();
    const kbPath = session.getAttachedBranchKbPath();
    if (kbPath) {
      try {
        session.updateAttachedBranchStamp(await readBranchKbStamp(kbPath));
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (isMcpDebugEnabled()) {
          console.warn(
            "[KIBI-MCP] Attached branch stamp refresh failed:",
            message,
          );
        }
      }
    }
  },
});

export const DEFAULT_TOOLS_RUNTIME: ToolsRuntime<DefaultRuntimeProlog> = {
  diagnosticModeEnabled: () => DIAGNOSTIC_MODE_ENABLED,
  appendUsageLogLine,
  classifyDiagnosticError,
  deriveDiagnosticFields,
  extractToolCallPayload,
  // INTENTIONAL: TOOLS is imported as a Zod-inferred schema type; ToolConfig is the
  // runtime interface with looser Record<string, unknown> inputSchema. The cast is safe
  // because the tool definitions are statically authored and validated at startup.
  tools: TOOLS as unknown as ToolConfig[],
  activeBranchName: async () =>
    (await getSessionModule()).getActiveBranchName(),
  ensureProlog: async () => (await getSessionModule()).ensureProlog(),
  resetProlog: async (reason) => (await getSessionModule()).resetProlog(reason),
  inFlightRequests: async () => (await getSessionModule()).inFlightRequests,
  isShuttingDown: async () => (await getSessionModule()).getIsShuttingDown(),
  prologProcess: async () => (await getSessionModule()).getPrologProcess(),
  operationRuntime,
  handleKbCheck,
  handleKbCoverage,
  handleKbDelete,
  handleKbFindGaps,
  handleKbGraph,
  handleKbDeriveTestPlan,
  handleSparql: (args, context) =>
    getSpec("kb_sparql_remote").execute(
      args as OperationInputOf<"kb_sparql_remote">,
      context,
    ),
  handleKbQuery,
  handleKbSearch,
  handleKbStatus,
  handleKbSemanticAdvisor,
  handleKbSkillsList,
  handleKbSkillsLoad,
  handleKbSkillsRead,
  handleKbUpsert,
  handleKbValidateUpsert,
  handleKbModelRequirement,
  handleKbSuggestPredicates,
  handleKbPlanBootstrap,
};
