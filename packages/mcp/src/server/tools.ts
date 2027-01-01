/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
import process from "node:process";
import {
  KB_SCHEMA_NEWER_CODE,
  newerKbSchemaRefusal,
} from "@getkibi/agent-core/kb-schema";
import { recordRoute } from "@getkibi/agent-core/route-trace";
import {
  type DetachedReadOnlyDiagnostic,
  type InputRecovery,
  LOSSY_RETRY_REASON,
  NOT_READY_PREFIX,
  type NoGitRepositoryDiagnostic,
  type NoGitStoreAdoptedDiagnostic,
  type OperationRuntime,
  type ProgressReporter,
  QUERY_LIMIT_EXCEEDED_CODE,
  RETRY_REASON,
  type RetryAction,
  type RuntimeOperationSpec,
  alwaysAdvisesNoGit,
  codedErrorOf,
  detachedReadOnlyDiagnostic,
  executeOperation,
  isKbRejection,
  noGitDiagnosticOfResult,
  noGitRepositoryDiagnostic,
  noGitStoreAdoptedDiagnostic,
  publicRejectionCode,
  queryLimitExceededOf,
  redactCredentialValues,
  refusalWithoutCopies,
  retryAction,
  retryOf,
  withCallSecrets,
  withoutCopies,
} from "@getkibi/runtime";
import {
  KB_DEPENDENCY_ARGUMENT,
  fitOperationResult,
  kbDependencyArgument,
  operationData,
  prepareOperationInput,
  toKibiResult,
  withInputAliases,
} from "@getkibi/runtime";
import type { OperationResult } from "@getkibi/runtime";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ToolAnnotations } from "@modelcontextprotocol/sdk/types.js";
import type { z } from "zod";
import { routedBusinessArgs, routedOperationName } from "../diagnostics.js";
import { isMcpDebugEnabled } from "../env.js";
import { enabledOptionalTools } from "../tools-config.js";
import { recordMcpToolTelemetry } from "../usage-telemetry.js";
import { resolveWorkspaceRoot } from "../workspace.js";
import {
  appendDiagnosticErrorUsage,
  appendDiagnosticSuccessUsage,
} from "./diagnostic-usage.js";
import { getJob, jobSnapshot } from "./jobs.js";
import { jsonSchemaToZod } from "./json-schema-to-zod.js";
import { registerConfiguredTools } from "./tool-registration.js";
import type {
  ToolHandler,
  ToolHandlerArgs,
  ToolsRuntime,
} from "./tool-types.js";
import {
  DEFAULT_TOOLS_RUNTIME,
  _resetSessionModulePromise,
  _setToolsServerDepsForTests,
} from "./tools-runtime.js";
import {
  type RoutingDecision,
  WORKSPACE_ROOT_ARGUMENT,
  type WorkspaceMismatchDiagnostic,
  getWorkspaceRouter,
} from "./workspace-router.js";

export type { ToolConfig, ToolHandler, ToolsRuntime } from "./tool-types.js";
export { jsonSchemaToZod } from "./json-schema-to-zod.js";
export { _resetSessionModulePromise, _setToolsServerDepsForTests };

const DEFAULT_TOOL_TIMEOUT_MS = 90_000;
const TOOL_TIMEOUT_ENV = "KIBI_MCP_TOOL_TIMEOUT_MS";
// Give cancellation a short bounded grace period, but do not hold the MCP
// request open for the full five-second shutdown budget when a handler never
// observes AbortSignal.
const TOOL_TIMEOUT_GRACE_MS = 100;
// Mutations that ignore AbortSignal may leave the journal indeterminate. Only
// then tear down the shared session engine — never on ordinary read timeouts,
// which would reject sibling tools with "Kibi engine connection closed".
const TOOL_TIMEOUT_WEDGE_MS = 1_000;

/**
 * A tool result fitted to the result budget by the same function as the CLI
 * JSON route, so both carry the same data for the same call. A handler that
 * returns bare data gets bare (fitted) data back.
 */
export function budgetedToolResult(
  spec: Parameters<typeof fitOperationResult>[0],
  args: unknown,
  rawResult: unknown,
): { fitted: ReturnType<typeof fitOperationResult>; result: unknown } {
  const hasContent =
    rawResult !== null &&
    typeof rawResult === "object" &&
    "content" in rawResult;
  const fitted = fitOperationResult(
    spec,
    args,
    hasContent
      ? (rawResult as OperationResult)
      : { content: [], structuredContent: operationData(rawResult) },
  );
  return {
    fitted,
    result: hasContent ? fitted.result : fitted.result.structuredContent,
  };
}

function isMutationEffect(effects: readonly string[]): boolean {
  return effects.some(
    (effect) => effect === "kb-write" || effect === "workspace-write",
  );
}

/** Embed envelope data in content text for opted-in tools (hosts that hide structuredContent).
 * Preserves non-text content parts; only augments/replaces text parts. */
function withAgentVisibleText(
  content: readonly { type: string; text?: string; [key: string]: unknown }[],
  data: unknown,
  omitSummary: boolean,
): { type: string; text?: string; [key: string]: unknown }[] {
  const nonTextParts = content.filter((part) => part.type !== "text");
  const payload = JSON.stringify(data);
  if (omitSummary) return [{ type: "text", text: payload }, ...nonTextParts];
  const textParts = content.filter(
    (part) => part.type === "text" && typeof part.text === "string",
  );
  const summary = textParts
    .map((part) => part.text as string)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
  // Prefer JSON-first so first-line-only host summaries still include machine data.
  const text = summary.length > 0 ? `${payload}\n${summary}` : payload;
  return [{ type: "text", text }, ...nonTextParts];
}

const STRUCTURED_TEXT_ENV = "KIBI_MCP_STRUCTURED_TEXT";
/**
 * Hosts known to show `structuredContent` to the agent. Embedding the data
 * JSON in the text part would hand them every discovery result twice.
 * Claude Code shows `structuredContent`; Codex gives the model the
 * serialized `structuredContent` in place of the text whenever it is
 * present (its client sends the name `codex-mcp-client`, its launcher
 * `KIBI_MCP_HOST=codex`). Gemini CLI and Cursor give the model the text
 * content only, so they keep the copy, as does any host not named here.
 */
const HOSTS_READING_STRUCTURED_CONTENT: ReadonlySet<string> = new Set([
  "claude-code",
  "codex",
  "codex-mcp-client",
]);

/** `Claude Code`, `claude_code` and `claude-code` name the same host. */
function hostKey(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

/** The client name the host sent on initialize, when the server has one. */
function clientName(server: McpServer | undefined): string | undefined {
  let name: string | undefined;
  try {
    // A missing server, client version or text name throws and leaves none.
    name = hostKey(
      ((server as McpServer).server.getClientVersion() as { name: string })
        .name,
    );
  } catch {
    // No client name yet.
  }
  return name;
}

/**
 * Whether an opted-in tool embeds its data JSON in the text part. The copy
 * exists for hosts that hide `structuredContent`; a host that reads it gets
 * the summary alone. `KIBI_MCP_STRUCTURED_TEXT=embed|omit` decides outright;
 * otherwise the host named by `KIBI_MCP_HOST` (set by the host launchers) or
 * by the client's initialize name decides, and an unknown host keeps the copy.
 */
export function embedsStructuredText(
  server: McpServer | undefined,
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  const explicit = env[STRUCTURED_TEXT_ENV]?.trim().toLowerCase();
  if (explicit === "embed") return true;
  if (explicit === "omit") return false;
  if (HOSTS_READING_STRUCTURED_CONTENT.has(hostKey(String(env.KIBI_MCP_HOST))))
    return false;
  return !HOSTS_READING_STRUCTURED_CONTENT.has(clientName(server) as string);
}

function debugLog(...args: Parameters<typeof console.error>): void {
  if (isMcpDebugEnabled()) {
    console.error(...args);
  }
}

function getToolTimeoutMs(): number {
  // Number() trims the text and reads an unset or blank value as NaN or 0.
  const parsed = Number(process.env[TOOL_TIMEOUT_ENV]);
  return Number.isSafeInteger(parsed) && parsed > 0
    ? parsed
    : DEFAULT_TOOL_TIMEOUT_MS;
}

function createToolTimeoutError(toolName: string, timeoutMs: number): Error {
  const error = new Error(`Tool ${toolName} timed out after ${timeoutMs}ms`);
  Object.assign(error, { code: "KIBI_TOOL_TIMEOUT", toolName, timeoutMs });
  return error;
}

function isToolTimeoutError(value: unknown): value is Error & {
  readonly code: "KIBI_TOOL_TIMEOUT";
  readonly toolName: string;
  readonly timeoutMs: number;
} {
  return (
    value instanceof Error &&
    (value as Error & { code?: unknown }).code === "KIBI_TOOL_TIMEOUT"
  );
}

/**
 * Lets an operation that reports progress push its tool timeout back: the
 * timeout then bounds inactivity rather than total duration, matching MCP
 * clients that reset their own request timeout on progress notifications.
 */
type ToolTimeoutActivity = { touch: () => void };

async function withToolTimeout<T>(
  toolName: string,
  operation: Promise<T>,
  onTimeout: (error: Error, timeoutMs: number) => Promise<void>,
  activity: ToolTimeoutActivity,
): Promise<T> {
  const timeoutMs = getToolTimeoutMs();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  let fired = false;

  try {
    const timeoutPromise = new Promise<never>((_, reject) => {
      const fire = () => {
        fired = true;
        const error = createToolTimeoutError(toolName, timeoutMs);
        // Do not report the timeout until cancellation/reset has completed
        // and the original request has reached a terminal state. This is
        // especially important for source-first mutations: a caller must
        // never retry while the authoritative journal is still deciding its
        // outcome.
        void onTimeout(error, timeoutMs)
          .then(async () => {
            await Promise.race([
              operation.then(
                () => undefined,
                () => undefined,
              ),
              new Promise<void>((resolve) =>
                setTimeout(resolve, TOOL_TIMEOUT_GRACE_MS),
              ),
            ]);
          })
          .finally(() => reject(error));
      };
      timeout = setTimeout(fire, timeoutMs);
      activity.touch = () => {
        if (fired) return;
        clearTimeout(timeout);
        timeout = setTimeout(fire, timeoutMs);
      };
    });
    // The race handles a late timeout reject after abort settles `operation`.
    return await Promise.race([operation, timeoutPromise]);
  } finally {
    clearTimeout(timeout);
  }
}

/** The parts of the MCP SDK request context a tool handler uses. */
type ToolRequestExtra = {
  readonly _meta?: { readonly progressToken?: string | number };
  readonly sendNotification?: (notification: {
    method: "notifications/progress";
    params: {
      progressToken: string | number;
      progress: number;
      total?: number;
      message?: string;
    };
  }) => Promise<void>;
};

/**
 * Forward operation progress as MCP notifications/progress when the request
 * carries a progressToken, and push the server-side tool timeout back on each
 * report. Progress values must increase, so repeats are nudged forward.
 */
export function progressReporter(
  extra: ToolRequestExtra | undefined,
  activity: ToolTimeoutActivity,
): ProgressReporter | undefined {
  const token = extra?._meta?.progressToken;
  const send = extra?.sendNotification;
  if (token === undefined || typeof send !== "function") return undefined;
  let last = -1;
  return ({ progress, total, message }) => {
    activity.touch();
    const value = progress > last ? progress : last + 0.001;
    last = value;
    void send({
      method: "notifications/progress",
      params: {
        progressToken: token,
        progress: value,
        ...(total === undefined ? {} : { total }),
        ...(message === undefined ? {} : { message }),
      },
    }).catch((error: unknown) => {
      debugLog(
        "[KIBI-MCP] progress notification failed:",
        error instanceof Error ? error.message : String(error),
      );
    });
  };
}

/**
 * A module that vanished after startup means the package was upgraded or
 * reinstalled under a running server; only a restart loads the new install.
 */
function staleInstallHint(error: Error): string {
  const code = (error as Error & { code?: unknown }).code;
  const missingModule =
    code === "ERR_MODULE_NOT_FOUND" ||
    code === "MODULE_NOT_FOUND" ||
    /Cannot find (module|package)/.test(error.message);
  return missingModule
    ? " — this Kibi MCP server is running from files that are no longer installed (Kibi was likely upgraded or reinstalled after it started). Restart the Kibi MCP server; the project-local kibi CLI works in the meantime."
    : "";
}

/**
 * The decision when no workspace router is installed (unit tests, embedded
 * use): every call is local, and `workspaceRoot` is dropped so handlers never
 * see a routing-only argument. kb_check keeps it: there it also names the
 * tree to inspect for impact diagnostics.
 */
function localDecision(
  name: string,
  args: Record<string, unknown>,
): RoutingDecision {
  if (!(WORKSPACE_ROOT_ARGUMENT in args) || name === "kb_check") {
    return { kind: "local", args };
  }
  const { [WORKSPACE_ROOT_ARGUMENT]: _ignored, ...rest } = args;
  return { kind: "local", args: rest };
}

/** Whether a tool's input schema takes the `kb` dependency scope. */
function acceptsKbDependency(inputSchema: object): boolean {
  const properties = (inputSchema as { properties?: unknown }).properties;
  return (
    typeof properties === "object" &&
    properties !== null &&
    KB_DEPENDENCY_ARGUMENT in properties
  );
}

/** A result's diagnostics carry a routing or detached-HEAD notice when one applies. */
function withWorkspaceNotice<T extends { diagnostics: readonly unknown[] }>(
  envelope: T,
  notice:
    | WorkspaceMismatchDiagnostic
    | DetachedReadOnlyDiagnostic
    | NoGitRepositoryDiagnostic
    | NoGitStoreAdoptedDiagnostic
    | undefined,
): T {
  if (!notice) return envelope;
  return { ...envelope, diagnostics: [...envelope.diagnostics, notice] };
}

/**
 * Observe the context an operation opens so its envelope can say when a
 * detached HEAD answered from the read-only snapshot, and which store.
 */
function observeDetachedReads(base: OperationRuntime): {
  readonly runtime: OperationRuntime;
  readonly notice: () => DetachedReadOnlyDiagnostic | undefined;
  readonly noGit: () => NoGitRepositoryDiagnostic | undefined;
} {
  let notice: DetachedReadOnlyDiagnostic | undefined;
  let noGit: NoGitRepositoryDiagnostic | undefined;
  return {
    runtime: {
      // Read the attachment at close (success or error) so opening the
      // context costs no extra event-loop turn.
      open: (spec, options) => base.open(spec, options),
      afterSuccess: (spec, context) => base.afterSuccess(spec, context),
      close: (context, outcome) => {
        notice = detachedReadOnlyDiagnostic(context.branchAttachment);
        noGit = noGitRepositoryDiagnostic(context.branchAttachment);
        return base.close(context, outcome);
      },
    },
    notice: () => notice,
    noGit: () => noGit,
  };
}

/** The no-Git store this server session last advised about. */
let noGitAdvisedStore: string | undefined;

/**
 * The no-Git advisory for a result, at most once per server session for a
 * store (again after the attachment changes), and on every result the
 * missing repository changes (status, check).
 */
export function sessionNoGitNotice(
  operation: string,
  diagnostic: NoGitRepositoryDiagnostic | undefined,
): NoGitRepositoryDiagnostic | undefined {
  if (diagnostic === undefined) return undefined;
  const store = diagnostic.detail.storePath;
  if (!alwaysAdvisesNoGit(operation) && noGitAdvisedStore === store)
    return undefined;
  noGitAdvisedStore = store;
  return diagnostic;
}

export function _resetNoGitAdvisoryForTests(): void {
  noGitAdvisedStore = undefined;
}

/** Tools that only print bundled skill text and never read the KB. */
export function isKbSchemaExemptTool(name: string): boolean {
  return name === "kb_skills";
}

/** The error result a tool returns for a KB a newer Kibi wrote. */
export function kbSchemaRefusalResult(
  name: string,
  spec: RuntimeOperationSpec<Record<string, unknown>, unknown> | undefined,
  message: string,
  workspaceNotice: WorkspaceMismatchDiagnostic | undefined,
): {
  content: { type: "text"; text: string }[];
  structuredContent: unknown;
  isError: true;
} {
  const envelope = withWorkspaceNotice(
    toKibiResult(spec ?? { name, effects: ["local-read"] }, null, {
      status: "error",
      attempted: false,
      error: { code: KB_SCHEMA_NEWER_CODE, message, retryable: false },
    }),
    workspaceNotice,
  );
  return {
    content: [
      {
        type: "text",
        text: `Tool ${name} failed: [${KB_SCHEMA_NEWER_CODE}] ${message}`,
      },
    ],
    structuredContent: envelope,
    isError: true,
  };
}

export function addTool<TProlog>(
  server: McpServer,
  name: string,
  description: string,
  inputSchema: object,
  handler: ToolHandler,
  // INTENTIONAL: DEFAULT_TOOLS_RUNTIME is typed as ToolsRuntime<PrologProcess>; the
  // generic TProlog parameter exists so tests can inject a mock type. The cast is safe
  // because the runtime object satisfies the full ToolsRuntime contract at runtime.
  runtime: ToolsRuntime<TProlog> = DEFAULT_TOOLS_RUNTIME as unknown as ToolsRuntime<TProlog>,
  spec?: RuntimeOperationSpec<Record<string, unknown>, unknown>,
  annotations?: ToolAnnotations,
  outputSchema?: object,
  // The operation's canonical input contract, which the CLI JSON route
  // validates too. MCP checks the same contract so both peers accept and
  // refuse the same input with the same error.
  businessInputSchema?: object,
  // How the operation reads input its schema does not advertise, and the
  // placeholders of the retry a refused call carries.
  inputRecovery?: InputRecovery,
): void {
  if (businessInputSchema !== undefined) {
    deferInputValidationToKibi(server, name);
  }
  const answerCall = async (
    rawArgs: Record<string, unknown>,
    extra?: ToolRequestExtra,
  ): Promise<unknown> => {
    recordRoute("mcp", name);
    const startedAt = new Date();
    const diagnosticModeEnabled = runtime.diagnosticModeEnabled();
    let args = rawArgs;
    let workspaceNotice: WorkspaceMismatchDiagnostic | undefined;
    let businessArgs: Record<string, unknown> = rawArgs;
    let telemetry: Record<string, unknown> | null = null;

    try {
      // Validate that args is a valid object
      if (typeof args !== "object" || args === null) {
        throw new Error(
          `Invalid arguments for tool ${name}: expected object, got ${typeof args}`,
        );
      }

      // Answer from the workspace the caller is working in. A call routed to
      // another workspace's kibi-mcp returns that server's result as is; the
      // child logs its own usage and the parent records nothing for it.
      // Without a router the decision is synchronous, so a plain call reaches
      // its handler without an extra microtask.
      const router = getWorkspaceRouter();
      // A `kb` scope is answered by that dependency's own kibi-mcp, never
      // by this workspace's engine.
      const readsDependencies = acceptsKbDependency(inputSchema);
      const dependency = kbDependencyArgument(args);
      if (dependency !== undefined && !readsDependencies) {
        // A tool without the `kb` input (every write among them) would drop
        // the scope and act on this workspace's KB instead.
        throw new Error(
          `${name} does not take a kb scope: KB dependency '${dependency}' is read-only. Drop kb to act on this project's KB.`,
        );
      }
      if (dependency !== undefined) {
        if (!router) {
          throw new Error(
            `KB dependency '${dependency}' can only be read through the Kibi MCP server's workspace router.`,
          );
        }
        return await router.routeKbDependency(name, dependency, args);
      }
      const routing = router
        ? await router.route(name, args)
        : localDecision(name, args);
      if (routing.kind !== "local") return routing.result;
      args = routing.args;
      workspaceNotice = routing.notice;
      // A KB a newer Kibi wrote is refused before any store or session Prolog
      // work: reading it would drop what this build cannot parse. Checked on
      // every call, since the KB can change under a running server.
      const refusal = isKbSchemaExemptTool(name)
        ? null
        : newerKbSchemaRefusal(resolveWorkspaceRoot());
      if (refusal !== null) {
        return kbSchemaRefusalResult(
          name,
          spec,
          refusal.message,
          workspaceNotice,
        );
      }
      // A write meant for another workspace is refused rather than applied
      // to this one: a receipt or record in the wrong KB clears nothing.
      if (
        workspaceNotice !== undefined &&
        (spec?.effects ?? []).some((effect) => !effect.endsWith("-read"))
      ) {
        throw new Error(
          `${name} writes, so it was not run in ${workspaceNotice.detail.answeredFrom} for the requested workspace ${workspaceNotice.detail.requested} (${workspaceNotice.detail.reason}). Drop workspaceRoot to write to ${workspaceNotice.detail.answeredFrom}, or run the Kibi CLI from the requested workspace.`,
        );
      }
      ({ businessArgs, telemetry } = diagnosticModeEnabled
        ? runtime.extractToolCallPayload(args)
        : { businessArgs: args, telemetry: null });
      // Check if shutting down before processing
      if (await runtime.isShuttingDown()) {
        throw new Error(`Tool ${name} rejected: server is shutting down`);
      }

      // Extract or generate requestId from args
      const requestIdArg = (businessArgs as ToolHandlerArgs)._requestId;
      const requestId =
        typeof requestIdArg === "string"
          ? requestIdArg
          : `${name}-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;

      // Log tool call for debugging (to stderr to avoid breaking stdio protocol)
      if (isMcpDebugEnabled()) {
        console.error(
          `[KIBI-MCP] Tool called: ${name} (requestId: ${requestId}) with args:`,
          JSON.stringify(businessArgs),
        );
      }

      // Track the handler promise in inFlightRequests Map
      const trackedRequests = await runtime.inFlightRequests();
      const controller = new AbortController();
      const operationSpec: RuntimeOperationSpec<
        Record<string, unknown>,
        unknown
      > = spec ?? {
        name,
        effects: ["local-read"],
        requiresProlog: false,
        execute: async (input, _context) => handler(input),
      };
      const observed = observeDetachedReads(runtime.operationRuntime);
      // withToolTimeout installs touch before the operation can report.
      const activity = {} as ToolTimeoutActivity;
      const onProgress = progressReporter(extra, activity);
      // A field given under another name its contract declares runs under
      // its own name, as on the CLI JSON route.
      if (businessInputSchema !== undefined) {
        businessArgs = withInputAliases(businessArgs, businessInputSchema);
      }
      let inputError =
        businessInputSchema === undefined
          ? undefined
          : canonicalInputError(
              businessArgs,
              businessInputSchema,
              name,
              inputRecovery,
            );
      // A refusal is worded again with what the workspace says about it.
      // rationale: a valid call worded again is still valid, so asking the
      // workspace for it would only cost the reads.
      // Stryker disable next-line ConditionalExpression
      if (inputError !== undefined && inputRecovery?.informed !== undefined)
        inputError = canonicalInputError(
          businessArgs,
          businessInputSchema as object,
          name,
          await inputRecovery.informed(businessArgs, resolveWorkspaceRoot()),
        );
      const handlerPromise =
        inputError === undefined
          ? executeOperation(observed.runtime, operationSpec, businessArgs, {
              signal: controller.signal,
              ...(onProgress ? { onProgress } : {}),
            })
          : Promise.reject(inputError);
      trackedRequests.set(requestId, handlerPromise);
      let resetAttempted = false;
      let resetSucceeded = false;
      let resetError: string | null = null;

      try {
        // Execute handler
        const rawResult = await withToolTimeout(
          name,
          handlerPromise,
          async (error) => {
            controller.abort(error);
            // Read/discovery timeouts must cancel in-flight RPCs without
            // terminating the shared session engine. A global resetProlog here
            // rejects sibling tools with "Kibi engine connection closed".
            if (!isMutationEffect(operationSpec.effects)) {
              return;
            }
            const settled = await Promise.race([
              handlerPromise.then(
                () => true,
                () => true,
              ),
              new Promise<boolean>((resolve) =>
                setTimeout(() => resolve(false), TOOL_TIMEOUT_WEDGE_MS),
              ),
            ]);
            if (settled) {
              return;
            }
            resetAttempted = true;
            try {
              await runtime.resetProlog(`tool timeout: ${name}`);
              resetSucceeded = true;
            } catch (resetFailure) {
              resetError =
                resetFailure instanceof Error
                  ? resetFailure.message
                  : String(resetFailure);
            }
          },
          activity,
        );

        const { fitted, result } = budgetedToolResult(
          operationSpec,
          businessArgs,
          rawResult,
        );
        const data = operationData(result);
        const answered = withWorkspaceNotice(
          withWorkspaceNotice(
            withWorkspaceNotice(
              withWorkspaceNotice(
                toKibiResult(operationSpec, data, {
                  appendDiagnostics: fitted.diagnostics,
                  appendNextActions: fitted.nextActions,
                  workspaceRoot: resolveWorkspaceRoot(),
                }),
                workspaceNotice,
              ),
              observed.notice(),
            ),
            sessionNoGitNotice(
              operationSpec.name,
              observed.noGit() ?? noGitDiagnosticOfResult(data),
            ),
          ),
          noGitStoreAdoptedDiagnostic(),
        );

        const envelope = refusalWithoutCopies(answered);

        recordMcpToolTelemetry({
          operation: routedOperationName(name, businessArgs),
          startedAt,
          status: envelope.status === "error" ? "error" : "success",
          result: envelope,
          clientName: clientName(server),
          args: businessArgs,
        });

        // Log usage in diagnostic mode
        if (diagnosticModeEnabled) {
          await appendDiagnosticSuccessUsage({
            runtime,
            // Usage evidence records the routed operation (kb_model mode
            // predicates logs as kb_suggest_predicates) so telemetry
            // acceptance keeps reading one operation per entry.
            toolName: routedOperationName(name, businessArgs),
            requestId,
            args,
            businessArgs: routedBusinessArgs(name, businessArgs),
            telemetry,
            startedAt,
            result: envelope,
          });
        }

        if (
          result !== null &&
          typeof result === "object" &&
          "content" in result
        ) {
          const withContent = result as {
            content: readonly {
              type: string;
              text?: string;
              [key: string]: unknown;
            }[];
          };
          const content =
            operationSpec.agentVisibleStructuredData === true &&
            embedsStructuredText(server)
              ? withAgentVisibleText(
                  withContent.content,
                  data,
                  operationSpec.name === "kb_search",
                )
              : withContent.content;
          return {
            ...(result as Record<string, unknown>),
            content,
            structuredContent: envelope,
            ...(envelope.status === "error" ? { isError: true } : {}),
          };
        }
        return {
          content: [{ type: "text", text: JSON.stringify(envelope) }],
          structuredContent: envelope,
          ...(envelope.status === "error" ? { isError: true } : {}),
        };
      } catch (error) {
        recordMcpToolTelemetry({
          operation: routedOperationName(name, businessArgs),
          startedAt,
          status: "error",
          error,
          clientName: clientName(server),
          args: businessArgs,
        });

        // Log error in diagnostic mode
        if (diagnosticModeEnabled) {
          await appendDiagnosticErrorUsage({
            runtime,
            // Usage evidence records the routed operation (kb_model mode
            // predicates logs as kb_suggest_predicates) so telemetry
            // acceptance keeps reading one operation per entry.
            toolName: routedOperationName(name, businessArgs),
            requestId,
            args,
            businessArgs: routedBusinessArgs(name, businessArgs),
            telemetry,
            startedAt,
            error,
            resetState: { resetAttempted, resetSucceeded, resetError },
          });
        }
        if (
          isToolTimeoutError(error) &&
          isMutationEffect(operationSpec.effects) &&
          // A kb_upsert dry run writes nothing, so its outcome is known.
          !(name === "kb_upsert" && businessArgs.dryRun === true)
        ) {
          const recoveryActions = [
            {
              operation: "kb_status" as const,
              reason:
                "Determine whether the mutation crossed the authoritative source/journal commit boundary before taking any further action.",
              required: true,
            },
            {
              operation: "kb_apply_plan" as const,
              reason:
                "If status exposes a recovery journal, replay that typed journal action; never retry the timed-out mutation request.",
              required: true,
            },
          ];
          const timeoutData = {
            effectFailures: [
              {
                kind: "mutation",
                errorCode: "MUTATION_OUTCOME_UNKNOWN",
                detail: {
                  requestId,
                  timeoutMs: error.timeoutMs,
                },
              },
            ],
            nextActions: recoveryActions,
          };
          const envelope = toKibiResult(operationSpec, timeoutData, {
            status: "error",
            nextActions: recoveryActions,
            error: {
              code: "MUTATION_OUTCOME_UNKNOWN",
              message:
                "The mutation timed out after cancellation; its commit state is indeterminate. Inspect status and replay the typed recovery action if required.",
              retryable: false,
              details: { requestId, tool: name },
            },
          });
          return {
            content: [{ type: "text", text: JSON.stringify(envelope) }],
            structuredContent: envelope,
          };
        }
        const limitExceeded = queryLimitExceededOf(error);
        if (error instanceof Error && limitExceeded !== null) {
          // A read stopped at its engine limit has no answer: say which
          // limit stopped it rather than failing like a broken tool.
          const envelope = withWorkspaceNotice(
            withWorkspaceNotice(
              toKibiResult(operationSpec, null, {
                status: "error",
                error: {
                  code: QUERY_LIMIT_EXCEEDED_CODE,
                  message: error.message,
                  retryable: false,
                  details: { limitExceeded },
                },
              }),
              workspaceNotice,
            ),
            observed.notice(),
          );
          return {
            content: [{ type: "text", text: JSON.stringify(envelope) }],
            structuredContent: envelope,
            isError: true,
          };
        }
        // A refusal of the input answers like the CLI JSON route does: an
        // OPERATION_FAILED envelope that says a retry fails the same way.
        const coded =
          codedErrorOf(error) ??
          (isKbRejection(error)
            ? {
                code: publicRejectionCode(error) ?? "OPERATION_FAILED",
                message: (error as Error).message,
                retryable: false,
              }
            : null);
        if (coded !== null) {
          // An error that carries a Kibi code (VALIDATION_FAILED and the
          // like), or a refusal, answers with the same error envelope the CLI
          // JSON route prints, so a client can branch on error.code and
          // retryable instead of parsing the message.
          const refused = withWorkspaceNotice(
            withWorkspaceNotice(
              toKibiResult(operationSpec, null, {
                status: "error",
                ...retryNextActions(retryOf(error)),
                workspaceRoot: resolveWorkspaceRoot(),
                error: {
                  code: coded.code,
                  message: coded.message,
                  retryable: coded.retryable,
                },
              }),
              workspaceNotice,
            ),
            observed.notice(),
          );
          const envelope = refusalWithoutCopies(refused);
          const baseText = `Tool ${name} failed: [${coded.code}] ${withoutCopies(withoutKeys(coded.message))}`;
          const retryLine = refusalRetryText(server, envelope, baseText);
          return {
            content: [
              {
                type: "text",
                text:
                  retryLine === undefined
                    ? baseText
                    : `${baseText}\n${retryLine}`,
              },
            ],
            structuredContent: envelope,
            isError: true,
          };
        }
        throw error;
      } finally {
        // Always clean up from Map when done (success or failure)
        trackedRequests.delete(requestId);
      }
    } catch (error) {
      const err = error instanceof Error ? error : new Error(String(error));
      // The SDK answers with this message, which may quote what was sent.
      err.message = withoutCopies(withoutKeys(err.message));
      console.error(`[KIBI-MCP] Error in tool ${name}:`, err.message);
      if (err.stack) {
        debugLog(`[KIBI-MCP] Tool ${name} stack:`, withoutKeys(err.stack));
      }
      throw new Error(
        `Tool ${name} failed: ${err.message}${staleInstallHint(err)}`,
        { cause: err },
      );
    }
  };

  // A write's refusal quotes no copy of a secret the call sent.
  const writes = spec?.effects.some((effect) => effect.endsWith("-write"));
  const wrappedHandler = (
    args: Record<string, unknown>,
    extra?: ToolRequestExtra,
  ): Promise<unknown> =>
    withCallSecrets(writes ? args : undefined, () => answerCall(args, extra));

  (
    server as McpServer & {
      registerTool: (
        n: string,
        c: {
          description: string;
          inputSchema: z.ZodTypeAny;
          outputSchema?: z.ZodTypeAny;
          annotations?: ToolAnnotations;
        },
        h: (
          args: Record<string, unknown>,
          extra?: ToolRequestExtra,
        ) => Promise<unknown>,
      ) => void;
    }
  ).registerTool(
    name,
    {
      description,
      inputSchema: jsonSchemaToZod(inputSchema),
      ...(outputSchema ? { outputSchema: jsonSchemaToZod(outputSchema) } : {}),
      ...(annotations ? { annotations } : {}),
    },
    wrappedHandler,
  );
}

/** Text to print, with any issued key it quotes replaced. */
function withoutKeys(text: string): string {
  return redactCredentialValues(text, "<redacted>", "text");
}

/** Placeholder token in a retry input, excluding secret redaction markers. */
const RETRY_PLACEHOLDER_TOKEN = /<(?!redacted>)[^>\n]+>/;

/**
 * Compact refusal retry line for text-only MCP hosts (and code-mode harnesses
 * that surface only the error text). Lossy retries stay out of text (their
 * reason explains what was left out), and placeholder retries are explicitly
 * marked as requiring placeholders to be filled before sending.
 */
export function refusalRetryText(
  server: McpServer | undefined,
  envelope: { readonly nextActions?: readonly unknown[] },
  baseText: string,
): string | undefined {
  if (!embedsStructuredText(server)) return undefined;
  const first = envelope.nextActions?.[0] as
    | { operation?: unknown; input?: unknown; reason?: unknown }
    | undefined;
  if (
    typeof first?.operation !== "string" ||
    first.input === undefined ||
    typeof first.reason !== "string" ||
    first.reason.startsWith(LOSSY_RETRY_REASON)
  )
    return undefined;
  const serialized = JSON.stringify(first.input);
  if (baseText.includes(serialized)) return undefined;
  const needsFill = RETRY_PLACEHOLDER_TOKEN.test(serialized);
  // A retry that keeps a value the caller has to correct says which.
  const label = first.reason.startsWith(NOT_READY_PREFIX)
    ? `Corrected input (${first.reason})`
    : needsFill
      ? "Corrected input (fill each <placeholder> before sending)"
      : "Corrected input";
  return `${label}: ${first.operation} ${serialized}`;
}

/** The corrected call a refusal carries, as the envelope's next action. */
function retryNextActions(retry: RetryAction | undefined): {
  nextActions?: {
    operation: string;
    input: unknown;
    reason: string;
    required: boolean;
  }[];
} {
  return retry === undefined
    ? {}
    : {
        nextActions: [
          {
            operation: retry.operation,
            input: retry.input,
            reason: retry.reason,
            required: true,
          },
        ],
      };
}

/** MCP-only arguments the canonical operation contract does not define. */
const MCP_ONLY_ARGUMENTS = new Set(["_requestId"]);

/**
 * The VALIDATION_FAILED error for input the operation's canonical contract
 * refuses, with the messages the CLI JSON route gives, or undefined.
 */
export function canonicalInputError(
  args: Record<string, unknown>,
  schema: object,
  operation: string,
  recovery: InputRecovery | undefined,
): Error | undefined {
  const input = Object.fromEntries(
    Object.entries(args).filter(([key]) => !MCP_ONLY_ARGUMENTS.has(key)),
  );
  const prepared = prepareOperationInput(input, schema, recovery);
  if (prepared.valid) return undefined;
  const detail = prepared.errors.join("; ");
  return Object.assign(new Error(detail), {
    name: "InputError",
    code: "VALIDATION_FAILED",
    detail,
    retryable: false,
    ...(prepared.retryInput === undefined
      ? {}
      : {
          retry: retryAction(
            operation,
            prepared.retryInput,
            prepared.retryReason ??
              (prepared.retryLossy ? LOSSY_RETRY_REASON : RETRY_REASON),
          ),
        }),
  });
}

type ToolInputValidator = (
  tool: unknown,
  args: unknown,
  toolName: string,
) => Promise<unknown>;

const kibiValidatedTools = new WeakMap<McpServer, Set<string>>();
const NO_TOOLS: ReadonlySet<string> = new Set();

/**
 * Let a Kibi operation's own handler validate its input. The SDK would refuse
 * a wrong type with a plain protocol message before the handler runs, so a
 * client would get no coded error envelope; the handler checks the canonical
 * contract instead and answers like the CLI.
 */
function deferInputValidationToKibi(server: McpServer, name: string): void {
  let names = kibiValidatedTools.get(server);
  if (names === undefined) {
    names = new Set<string>();
    kibiValidatedTools.set(server, names);
    const host = server as unknown as {
      validateToolInput?: ToolInputValidator;
    };
    const sdkValidate = host.validateToolInput?.bind(server);
    // rationale: the pinned SDK always has the validateToolInput hook; the
    // guard only keeps an SDK without it from getting a wrapper that calls
    // nothing, which no installable SDK version can show.
    // Stryker disable next-line ConditionalExpression
    if (sdkValidate !== undefined) {
      // The wrapper reads the server's names at call time, so the hook is
      // installed once and every later tool joins the same set.
      host.validateToolInput = async (tool, args, toolName) =>
        (kibiValidatedTools.get(server) ?? NO_TOOLS).has(toolName)
          ? (args ?? {})
          : sdkValidate(tool, args, toolName);
    }
  }
  names.add(name);
}

export function registerAllTools<TProlog>(
  server: McpServer,
  // INTENTIONAL: same generic bridge cast as addTool — see comment there.
  runtime: ToolsRuntime<TProlog> = DEFAULT_TOOLS_RUNTIME as unknown as ToolsRuntime<TProlog>,
  // The tool profile's names (profileToolNames); every tool when absent.
  listed?: ReadonlySet<string>,
): void {
  registerConfiguredTools(server, runtime, addTool, listed);
  if (enabledOptionalTools().has("kb_job_status")) {
    registerJobStatusTool(server);
  }
}

/**
 * kb_job_status polls background jobs started by long-running operations
 * (`kb_check` and `kb_apply_plan` with `async: true`). This is an MCP-server-native
 * companion to the job receipts, not part of the canonical CLI operation
 * catalog: jobs live in the server process and have no CLI counterpart.
 */
function registerJobStatusTool(server: McpServer): void {
  addTool(
    server,
    "kb_job_status",
    "Poll a background job started with async:true (kb_check or kb_apply_plan async jobs). Returns the kibi.job.v1 state: running, succeeded (with the full result), or failed (with the error).",
    {
      type: "object",
      properties: {
        jobId: {
          type: "string",
          description: "The jobId from the kibi.job.v1 receipt.",
        },
      },
      required: ["jobId"],
    },
    async (args) => {
      const jobId = typeof args.jobId === "string" ? args.jobId : "";
      const job = getJob(jobId);
      if (job === undefined) {
        return {
          content: [
            {
              type: "text",
              text: JSON.stringify({
                kibiProtocol: 1,
                jobVersion: "kibi.job.v1",
                jobId,
                status: "unknown",
                error:
                  "No such job. Jobs are process-local and dropped on server restart; check the jobId or re-run the operation with async:true.",
              }),
            },
          ],
          structuredContent: {
            kibiProtocol: 1,
            jobVersion: "kibi.job.v1",
            jobId,
            status: "unknown",
            error:
              "No such job. Jobs are process-local and dropped on server restart; check the jobId or re-run the operation with async:true.",
          },
        };
      }
      const snapshot = jobSnapshot(job);
      return {
        content: [{ type: "text", text: JSON.stringify(snapshot) }],
        structuredContent: snapshot,
      };
    },
    undefined,
    undefined,
    {
      title: "Poll a Kibi background job",
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
  );
}
