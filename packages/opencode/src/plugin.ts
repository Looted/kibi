import * as path from "node:path";
import { checkoutSessionNote } from "@getkibi/agent-core/checkout-hooks";
import { ensureGitForKibiProject } from "@getkibi/agent-core/hook-engine";
import {
  PLUGIN_OFFER_HOOK_ENV,
  currentPluginOfferNote,
  pluginOfferSessionNote,
} from "@getkibi/agent-core/plugin-offers";
import { recordRoute } from "@getkibi/agent-core/route-trace";
import { SESSION_BRIEF } from "@getkibi/agent-core/session-brief";
import {
  type AutoUpdateInput,
  type AutoUpdateResult,
  createAutoUpdateRunner,
  getLatestPluginVersion,
  invalidateKibiOpencodePackage,
  runBunInstallForOpenCodePlugin,
} from "./auto-update.js";
import { createDecisionHooks } from "./decision-hooks.js";
import { getE2eCoverageSignal } from "./e2e-coverage-signals.js";
import {
  buildDirtyRelevantFingerprint,
  buildEnforcementScopeKey,
} from "./enforcement-scope.js";
import { getFileLinkedEntityIds } from "./file-entity-links.js";
import * as fileFilter from "./file-filter.js";
import { deriveFileOperationReminder } from "./file-operation-reminders.js";
import {
  type FileLifecycle,
  type FileOperationState,
  createFileOperationState,
} from "./file-operation-state.js";
import type { ReminderKind } from "./file-operation-state.js";
import type { CacheKey } from "./guidance-cache.js";
import { recordOpencodeToolTelemetry } from "./hook-telemetry.js";
import {
  type KbFreshnessScope,
  createKbFreshnessEvidenceStore,
  evaluateKbFreshness,
} from "./kb-freshness-state.js";
import { guardHooksForNewerKbSchema } from "./kb-schema-guard.js";
import {
  type OpenCodeConfigHookInput,
  getKibiBootstrapCommandCapability,
  registerKibiBootstrapCommand,
} from "./kibi-bootstrap-capability.js";
import {
  type KibiCheckpointContext,
  KibiCheckpointRunner,
} from "./kibi-checkpoint-runner.js";
import { registerKibiSkills } from "./kibi-skills.js";
import { markV1Loaded } from "./load-state.js";
import * as logger from "./logger.js";
import { classifyMeaningfulChange } from "./meaningful-change-classifier.js";
import { type PathKind, analyzePath } from "./path-kind.js";
import {
  latchSchedulerRunFailures,
  runPluginStartup,
} from "./plugin-startup.js";
import { SENTINEL, buildPrompt } from "./prompt.js";
import type { RepoPosture } from "./repo-posture.js";
import type { RiskClass } from "./risk-classifier.js";
import { type SyncScheduler, createSyncScheduler } from "./scheduler.js";
import {
  type SessionEditState,
  createSessionEditState,
} from "./session-edit-state.js";
import { type WarningCategory, getSessionTracker } from "./session-tracker.js";
import type { SmartEnforcementState } from "./smart-enforcement-events.js";
import {
  type KibiEventEnv,
  classifyEditedFile,
  handleFileLifecycleEvent,
  handleKbToolEvent,
  isKbToolEventType,
} from "./smart-enforcement-events.js";
import {
  type StartupNotifierClient,
  knownVersions,
  notifyStartup,
} from "./startup-notifier.js";
import {
  type ToastCapableClient as SendToastClient,
  sendToast,
} from "./toast.js";
import { readKibiPackageVersions } from "./version-metadata.js";
import {
  type WorkContext,
  resolveWorkContext,
} from "./work-context-resolver.js";

type ToastCapableClient = SendToastClient;

export function resetCommentSuggestion(): null {
  return null;
}

export function nextRecentCommentSuggestion<T>(
  inspectingCodeComments: boolean,
  suggestion: T | null | undefined,
): T | null {
  if (inspectingCodeComments && suggestion) return suggestion;
  return resetCommentSuggestion();
}

/** Logs a checkpoint run that rejected instead of reporting a result. */
export function logCheckpointFailure(
  fingerprint: string,
): (error: unknown) => void {
  return (error) => {
    logger.errorStructuredOnly("smart-enforcement.checkpoint-failed", {
      event: "smart_enforcement_checkpoint_failed",
      fingerprint,
      error: error instanceof Error ? error.message : String(error),
    });
  };
}

export function adoptPrecomputedSuggestion<T>(
  recent: T | null,
  precomputed: T | null | undefined,
): T | null {
  return recent ?? precomputed ?? null;
}

import * as fs from "node:fs";

/**
 * A fresh clone carries no git hooks; the system prompt says so. The check
 * runs git, so its answer is kept for a short while per worktree, and a
 * checkout whose hooks get installed mid-session stops showing it.
 */
const CHECKOUT_HOOKS_TTL_MS = 30_000;
const checkoutHooksCache = new Map<
  string,
  { note: string | null; at: number }
>();
/** Whether the workspace uses Kibi, so its sessions open with the brief. */
function sessionBriefApplies(posture: RepoPosture): boolean {
  return posture === "root_active" || posture === "hybrid_root_plus_vendored";
}

function checkoutHooksNote(worktreeRoot: string): string | null {
  const cached = checkoutHooksCache.get(worktreeRoot);
  const now = Date.now();
  if (cached && now - cached.at < CHECKOUT_HOOKS_TTL_MS) return cached.note;
  const note = checkoutSessionNote(worktreeRoot);
  checkoutHooksCache.set(worktreeRoot, { note, at: now });
  return note;
}

/**
 * The system prompt is rebuilt for every request, so the offer this process
 * showed stays in it, read again only when package.json changes: an answer
 * recorded there removes it.
 */
const pluginOfferCache = new Map<
  string,
  { note: string | null; manifest: number }
>();

function sessionPluginOfferNote(worktreeRoot: string): string | null {
  const manifest =
    fs.statSync(path.join(worktreeRoot, "package.json"), {
      throwIfNoEntry: false,
    })?.mtimeMs ?? 0;
  const cached = pluginOfferCache.get(worktreeRoot);
  if (cached && cached.manifest === manifest) return cached.note;
  const note =
    cached === undefined
      ? pluginOfferSessionNote(worktreeRoot)
      : cached.note === null
        ? null
        : currentPluginOfferNote(worktreeRoot);
  pluginOfferCache.set(worktreeRoot, { note, manifest });
  return note;
}

/**
 * Tells each local Kibi MCP server OpenCode starts that this plugin shows the
 * plugin offer, so the server neither carries it nor records it as shown.
 */
function leaveOfferToSystemPrompt(config: OpenCodeConfigHookInput): void {
  const servers = (config.mcp ?? {}) as Record<
    string,
    { command?: unknown; environment?: Record<string, string> } | null
  >;
  for (const server of Object.values(servers)) {
    const command = server?.command;
    if (
      server &&
      Array.isArray(command) &&
      command.some((part) => /kibi-mcp|@getkibi\/mcp/.test(String(part)))
    )
      server.environment = {
        ...server.environment,
        [PLUGIN_OFFER_HOOK_ENV]: "1",
      };
  }
}

export interface PluginInput {
  worktree: string;
  directory: string;
  sessionId?: string;
  agentIdentity?: string;
  serverUrl?: unknown;

  workspace?: string;
  project?: unknown;
  $?: unknown;
  /**
   * Sends text to a session as a follow-up message. A host without the v1
   * `client` (OpenCode 2.x) supplies this instead.
   */
  sendPrompt?: (sessionId: string, text: string) => Promise<void>;
  client?: {
    tui?: {
      toast?: (payload: {
        variant?: "info" | "success" | "warning" | "error";
        title?: string;
        message: string;
        duration?: number;
      }) => void | Promise<void>;
      showToast?: (payload: {
        body: {
          variant?: "info" | "success" | "warning" | "error";
          title?: string;
          message: string;
          duration?: number;
        };
      }) => void | Promise<void>;
      clearPrompt?: () => void | Promise<void>;
      submitPrompt?: () => void | Promise<void>;
    };
    app: { log: (payload: Record<string, unknown>) => Promise<void> };
    session?: {
      prompt?: (payload: {
        path: { id: string };
        body: { parts: { type: "text"; text: string }[] };
      }) => Promise<unknown>;
    };
  };
}

interface OpencodeEventPayload {
  type: string;
  properties?: Record<string, unknown>;
}

interface EventHookInput {
  event: OpencodeEventPayload;
}

interface SystemTransformOutput {
  system: string[];
}

interface SystemTransformInput {
  focusFilePath?: string;
  filePath?: string;
  path?: string;
  file?: string;
  focusEdit?: {
    path?: string;
    filePath?: string;
  } | null;
}

export interface Hooks {
  event?: (input: EventHookInput) => void | Promise<void>;
  config?: (input: OpenCodeConfigHookInput) => void | Promise<void>;
  "experimental.chat.system.transform"?: (
    input: unknown,
    output: SystemTransformOutput,
  ) => void | Promise<void>;
  "chat.params"?: (input: unknown, output: unknown) => void | Promise<void>;
  "chat.message"?: (
    input: { sessionID?: string } | undefined,
    output: { parts?: unknown } | undefined,
  ) => void | Promise<void>;
  "tool.execute.before"?: (
    input: { tool?: string; sessionID?: string } | undefined,
    output: { args?: unknown } | undefined,
  ) => void | Promise<void>;
  "tool.execute.after"?: (
    input: { tool?: string; sessionID?: string; args?: unknown } | undefined,
    output?: { output?: unknown } | undefined,
  ) => void | Promise<void>;
}

export type Plugin = (input: PluginInput) => Hooks | Promise<Hooks>;

type StartupNotifyScheduler = (callback: () => void, delayMs: number) => void;

const startupNotifyGlobals = globalThis as typeof globalThis & {
  __kibi_test_schedule_startup_notify?: StartupNotifyScheduler;
  __kibi_test_auto_update_runner?: (
    input: AutoUpdateInput,
  ) => Promise<AutoUpdateResult>;
};

/**
 * Lint requirement documents for embedded scenarios/tests and oversized content.
 */
export function lintRequirementDoc(
  filePath: string,
  worktree: string,
): Array<{ category: WarningCategory; message: string }> {
  const warnings: Array<{ category: WarningCategory; message: string }> = [];

  try {
    const content = String(fs.readFileSync(path.resolve(worktree, filePath)));

    // The lazy gaps absorb any further whitespace after each keyword.
    if (/given\s[\s\S]*?when\s[\s\S]*?then/i.test(content)) {
      warnings.push({
        category: "embedded-scenario-in-req",
        message: `Requirement file ${filePath} appears to contain embedded scenario (Given/When/Then). Consider extracting to a separate SCEN entity.`,
      });
    }

    if (/\b(assert|verify|expected\s+to|should\s+return)\b/i.test(content)) {
      warnings.push({
        category: "embedded-test-in-req",
        message: `Requirement file ${filePath} appears to contain embedded test assertions. Consider extracting to a separate TEST entity.`,
      });
    }

    const lines = content.split("\n");
    const contentLines = lines.filter(
      (l) => l.trim() && !l.startsWith("---") && !l.startsWith("#"),
    );
    if (contentLines.length > 50) {
      warnings.push({
        category: "missing-traceability",
        message: `Requirement file ${filePath} is very long (${contentLines.length} content lines). Consider splitting into multiple requirements or extracting scenarios/tests.`,
      });
    }
  } catch {
    // Ignore read errors
  }

  return warnings;
}

// rationale: an unreadable file must classify like text without exports; an
// emptied catch or another fallback text classifies the same, so neither
// mutant can be observed.
// Stryker disable BlockStatement,StringLiteral
function readTextOrEmpty(fullPath: string): string {
  try {
    return String(fs.readFileSync(fullPath));
  } catch {
    return "";
  }
}
// rationale: ends the exemption for the read fallback above.
// Stryker restore BlockStatement,StringLiteral

const kibiOpencodePlugin: Plugin = async (
  input: PluginInput,
): Promise<Hooks> => {
  markV1Loaded();
  ensureGitForKibiProject({ cwd: input.directory });
  // sendToast and notifyStartup only call the host's own functions on it.
  const makeToastClient = (
    client: NonNullable<typeof input.client>,
  ): ToastCapableClient => client as ToastCapableClient;

  const makeStartupClient = (
    client: NonNullable<typeof input.client>,
  ): StartupNotifierClient => client as StartupNotifierClient;

  const startup = await runPluginStartup(input);
  if (!startup) {
    return {};
  }

  const {
    cfg,
    workspaceHealth,
    posture,
    cache,
    runtimeOverlay,
    scheduler: startupScheduler,
    maintenanceDegraded,
    getMaintenanceDegraded,
    getEffectiveMode,
    latchRuntimeDegraded,
  } = startup;

  const hooks: Hooks = {};
  // The system prompt transform is where this plugin shows the plugin offer.
  const offerInSystemPrompt =
    cfg.prompt.enabled &&
    (cfg.prompt.hookMode === "system-transform" ||
      cfg.prompt.hookMode === "auto");
  const kibiBootstrapCommandCapability = getKibiBootstrapCommandCapability();

  // The config hook adds Kibi's bundled skills as native OpenCode skills
  // and, where the host takes plugin commands, the /kibi-bootstrap command.
  hooks.config = async (configInput) => {
    registerKibiSkills(configInput);
    // Adds nothing where the host takes no plugin commands.
    registerKibiBootstrapCommand(configInput, kibiBootstrapCommandCapability);
    if (offerInSystemPrompt) leaveOfferToSystemPrompt(configInput);
  };

  // Plugin instance state (not module globals)
  const MAX_RECENT_EDITS = 5;
  const enforcementState: SmartEnforcementState = {
    recentEditCount: 0,
    hasRecentKbEdit: false,
    recentCommentSuggestion: null,
    seenFingerprints: new Set(), // For deduplication
    lastRiskClass: null,
    lastRiskFilePath: null,
    lastRiskScopeKey: null,
  };
  // A startup scheduler that could not be created is retried on first use.
  const schedulerRegistry = new Map<string, SyncScheduler | null>([
    [path.resolve(input.worktree), startupScheduler],
  ]);
  const schedulerFactoryGlobals = globalThis as typeof globalThis & {
    __kibi_test_scheduler_factory_by_worktree?: Map<
      string,
      typeof createSyncScheduler
    >;
    __kibi_test_scheduler_factory?: typeof createSyncScheduler;
  };
  /** Per worktree and branch state, created together on first use. */
  interface ScopedState {
    sessionEdits: SessionEditState;
    fileOperations: FileOperationState;
    pathKinds: Map<string, PathKind>;
    checkpointRunner?: KibiCheckpointRunner;
  }
  const scopedStates = new Map<string, ScopedState>();
  const freshnessStore = createKbFreshnessEvidenceStore();

  function resolveScopedWorkContext(filePath?: string): WorkContext {
    return resolveWorkContext({
      inputDirectory: input.directory,
      inputWorktree: input.worktree,
      filePath,
      sessionId: input.sessionId,
      agentIdentity: input.agentIdentity,
    });
  }

  // The session and agent are fixed for the plugin instance.
  function scopedState(context: WorkContext): ScopedState {
    const key = JSON.stringify([context.worktreeRoot, context.branch]);
    let state = scopedStates.get(key);
    if (!state) {
      state = {
        sessionEdits: createSessionEditState({
          worktree: context.worktreeRoot,
        }),
        fileOperations: createFileOperationState({
          worktree: context.worktreeRoot,
        }),
        pathKinds: new Map<string, PathKind>(),
      };
      scopedStates.set(key, state);
    }
    return state;
  }

  const getSessionEditState = (context: WorkContext): SessionEditState =>
    scopedState(context).sessionEdits;
  const getFileOperationState = (context: WorkContext): FileOperationState =>
    scopedState(context).fileOperations;
  const getPathKindCache = (context: WorkContext): Map<string, PathKind> =>
    scopedState(context).pathKinds;

  function getCheckpointRunnerForContext(
    context: WorkContext,
  ): KibiCheckpointRunner {
    const state = scopedState(context);
    // Checkpoint runs are smart-enforcement syncs without check rules, so
    // their results never latch the degraded state.
    state.checkpointRunner ??= new KibiCheckpointRunner({ config: cfg });
    return state.checkpointRunner;
  }

  function getSchedulerForContext(context: WorkContext): SyncScheduler | null {
    if (!cfg.sync.enabled) {
      return null;
    }
    const worktreeRoot = path.resolve(context.worktreeRoot);
    const existing = schedulerRegistry.get(worktreeRoot);
    if (existing) {
      return existing;
    }

    const schedulerFactory: typeof createSyncScheduler =
      schedulerFactoryGlobals.__kibi_test_scheduler_factory_by_worktree?.get(
        worktreeRoot,
      ) ??
      schedulerFactoryGlobals.__kibi_test_scheduler_factory ??
      createSyncScheduler;

    try {
      const scopedScheduler = schedulerFactory({
        worktree: worktreeRoot,
        config: cfg,
        onRunComplete: (meta) =>
          latchSchedulerRunFailures(meta, latchRuntimeDegraded),
      });
      schedulerRegistry.set(worktreeRoot, scopedScheduler);
      return scopedScheduler;
    } catch {
      latchRuntimeDegraded("scheduler_unavailable");
      return null;
    }
  }

  function buildScopedCacheKey(
    context: WorkContext,
    riskClass: RiskClass,
    fileBucket: string,
    dirtyRelevantInputs: Iterable<string | null | undefined>,
  ): CacheKey {
    const cacheKey: CacheKey = {
      workspaceRoot: context.worktreeRoot,
      branch: context.branch,
      posture: context.posture,
      riskClass,
      fileBucket,
    };
    if (getEffectiveMode() === "hard") {
      cacheKey.scopeKey = buildEnforcementScopeKey({
        sessionId: context.sessionId,
        agentIdentity: context.agentIdentity,
        worktreeRoot: context.worktreeRoot,
        branch: context.branch,
        dirtyRelevantFingerprint:
          buildDirtyRelevantFingerprint(dirtyRelevantInputs),
      });
    }
    return cacheKey;
  }

  const rootWorkContext = resolveScopedWorkContext();
  let degradedWarnedOnce = false;

  function normalizeSessionPath(
    filePath: string,
    worktree = input.worktree,
  ): string {
    if (path.isAbsolute(filePath)) {
      const relativePath = path.relative(worktree, filePath);
      return relativePath.startsWith("..") ? filePath : relativePath;
    }
    // Spelled like the file-operation state spells it, so "./src/a.ts"
    // finds the kind recorded for "src/a.ts".
    return path.normalize(filePath);
  }

  function resolveWorktreePath(
    filePath: string,
    worktree = input.worktree,
  ): string {
    return path.resolve(worktree, filePath);
  }

  function buildRiskPathScopeKey(
    context: WorkContext,
    filePath: string,
  ): string {
    return JSON.stringify([
      context.worktreeRoot,
      context.branch,
      normalizeSessionPath(filePath, context.worktreeRoot),
    ]);
  }

  function getTransformFocusFilePath(
    transformInput: unknown,
  ): string | undefined {
    // Primitives carry none of the path fields.
    const inputRecord = transformInput as SystemTransformInput | null;
    const directPath =
      inputRecord?.focusFilePath ??
      inputRecord?.filePath ??
      inputRecord?.path ??
      inputRecord?.file ??
      inputRecord?.focusEdit?.path ??
      inputRecord?.focusEdit?.filePath;
    return typeof directPath === "string" && directPath !== ""
      ? normalizeSessionPath(directPath)
      : undefined;
  }

  function readFileContent(
    filePath: string,
    worktree = input.worktree,
  ): string {
    return readTextOrEmpty(resolveWorktreePath(filePath, worktree));
  }

  function updateRecentEditsFromSession(sessionEdits: readonly unknown[]) {
    enforcementState.recentEditCount = Math.min(
      sessionEdits.length,
      MAX_RECENT_EDITS,
    );
  }

  function deriveRiskContext(
    context: WorkContext,
    filePath: string,
    scopedPathKindCache: Map<string, PathKind>,
  ): RiskClass {
    const normalizedFilePath = normalizeSessionPath(
      filePath,
      context.worktreeRoot,
    );
    const pathAnalysis = analyzePath(normalizedFilePath, context.worktreeRoot);
    scopedPathKindCache.set(normalizedFilePath, pathAnalysis.kind);
    const { precomputedSuggestion, riskClass } = classifyEditedFile(
      eventEnv,
      context.worktreeRoot,
      normalizedFilePath,
      pathAnalysis,
    );
    enforcementState.recentCommentSuggestion = precomputedSuggestion;
    enforcementState.lastRiskClass = riskClass;
    enforcementState.lastRiskFilePath = normalizedFilePath;
    enforcementState.lastRiskScopeKey = buildRiskPathScopeKey(
      context,
      normalizedFilePath,
    );
    return riskClass;
  }

  const eventEnv: KibiEventEnv = {
    input,
    cfg,
    cache,
    freshnessStore,
    fileFilter,
    log: logger,
    rootWorkContext,
    state: enforcementState,
    resolveScopedWorkContext,
    getSessionEditState,
    getFileOperationState,
    getPathKindCache,
    getSchedulerForContext,
    normalizeSessionPath,
    resolveWorktreePath,
    buildRiskPathScopeKey,
    buildScopedCacheKey,
    readFileContent,
    updateRecentEditsFromSession,
    recordWarning: (category, filePath, message) =>
      getSessionTracker().recordWarning(
        category as WarningCategory,
        filePath,
        message,
      ),
    getMaintenanceDegraded,
    getEffectiveMode,
    runtimeOverlay,
    posture,
    lintRequirementDoc,
  };

  // The decision hooks the other hosts run (rule capture, firm-edit ask,
  // idle capture request), only in a workspace with a root Kibi manifest.
  const decisions = [
    "root_active",
    "root_partial",
    "hybrid_root_plus_vendored",
  ].includes(rootWorkContext.posture)
    ? createDecisionHooks({
        workspaceRoot: rootWorkContext.worktreeRoot,
        prompt: async (sessionId, text) => {
          if (input.sendPrompt) {
            await input.sendPrompt(sessionId, text);
            return;
          }
          await input.client?.session?.prompt?.({
            path: { id: sessionId },
            body: { parts: [{ type: "text", text }] },
          });
        },
      })
    : undefined;
  if (decisions) {
    hooks["chat.message"] = async (message, output) => {
      decisions.chatMessage(message?.sessionID, output?.parts);
    };
    hooks["tool.execute.before"] = async (toolCall, output) => {
      decisions.beforeTool(toolCall?.tool, toolCall?.sessionID, output?.args);
    };
  }

  // Opt-in usage rows for the lookup-before-first-edit telemetry metric.
  hooks["tool.execute.after"] = async (toolCall, output) => {
    recordOpencodeToolTelemetry({
      worktree: rootWorkContext.worktreeRoot,
      tool: toolCall?.tool,
      args: toolCall?.args,
      sessionId: toolCall?.sessionID,
      startedAt: new Date(),
    });
    const note = decisions?.afterTool(
      toolCall?.tool,
      toolCall?.sessionID,
      toolCall?.args,
    );
    if (note !== undefined && output) {
      output.output =
        typeof output.output === "string" && output.output !== ""
          ? `${output.output}\n\n${note}`
          : note;
    }
  };

  hooks.event = async ({ event }) => {
    if (event.type === "session.idle" && decisions) {
      const sessionId = event.properties?.sessionID;
      await decisions.sessionIdle(
        typeof sessionId === "string" ? sessionId : undefined,
      );
      return;
    }
    if (isKbToolEventType(event.type)) {
      handleKbToolEvent(eventEnv, event, input.sessionId);
      return;
    }
    if (
      event.type === "file.created" ||
      event.type === "file.edited" ||
      event.type === "file.deleted"
    ) {
      handleFileLifecycleEvent(eventEnv, event);
    }
  };

  if (cfg.prompt.enabled) {
    const hookMode = cfg.prompt.hookMode;

    if (hookMode === "system-transform" || hookMode === "auto") {
      hooks["experimental.chat.system.transform"] = async (
        transformInput,
        output,
      ) => {
        // Skip if sentinel already present in any existing entry
        if (output.system.some((entry: string) => entry.includes(SENTINEL))) {
          return;
        }

        const maintenanceDegraded = getMaintenanceDegraded();
        // The prompt shows the advisory only in warn-once mode, which a
        // structured-only instance never switches to.
        const showDegradedAdvisory = maintenanceDegraded && !degradedWarnedOnce;
        const transformFocusFilePath =
          getTransformFocusFilePath(transformInput);
        const promptWorkContext = resolveScopedWorkContext(
          transformFocusFilePath,
        );
        const promptSessionEditState = getSessionEditState(promptWorkContext);
        const promptFileOperationState =
          getFileOperationState(promptWorkContext);
        const promptPathKindCache = getPathKindCache(promptWorkContext);
        promptSessionEditState.reconcileKnownPaths();
        if (transformFocusFilePath) {
          promptSessionEditState.forceEdit(
            normalizeSessionPath(
              transformFocusFilePath,
              promptWorkContext.worktreeRoot,
            ),
          );
        }

        const transformSessionEdits = promptSessionEditState.getSessionEdits();
        const transformFocusEdit = promptSessionEditState.getFocusEdit();
        const promptFocusFilePath: string | undefined =
          transformFocusEdit?.filePath ?? transformFocusFilePath;
        // The last classified file's class stands unless the focus file is
        // another one. Nothing classified yet leaves no scope key, which no
        // file matches.
        let effectiveRiskClass: RiskClass | null =
          enforcementState.lastRiskClass;
        if (
          promptFocusFilePath &&
          enforcementState.lastRiskScopeKey !==
            buildRiskPathScopeKey(promptWorkContext, promptFocusFilePath)
        ) {
          effectiveRiskClass = deriveRiskContext(
            promptWorkContext,
            promptFocusFilePath,
            promptPathKindCache,
          );
        }
        // Read after classifying, which records an eventless focus file's
        // kind; a missing kind reaches the prompt's cache bucket as "unknown".
        const transformPromptFocusEdit = transformFocusEdit
          ? {
              path: transformFocusEdit.filePath,
              kind: promptPathKindCache.get(
                transformFocusEdit.filePath,
              ) as PathKind,
            }
          : null;

        // Steps 3-4: File-operation reminder selection with suppression
        let fileOperationReminder:
          | {
              path: string;
              lifecycleReminder: string | null;
              e2eReminder: string | null;
            }
          | undefined;
        let reminderLifecycle: FileLifecycle | undefined;
        let hardGate:
          | {
              block: {
                shownPaths: string[];
                remainingCount: number;
                reason: string;
              };
              path: string;
              fingerprint: string;
              reminderKindsToMark: ReminderKind[];
            }
          | undefined;
        const focusPathForReminder =
          transformFocusFilePath ?? promptFocusFilePath;
        if (focusPathForReminder) {
          const normalizedFocusPath =
            promptFileOperationState.normalizePath(focusPathForReminder);
          const pendingLifecycle =
            promptFileOperationState.peekPending(normalizedFocusPath);
          if (pendingLifecycle) {
            // Check if any reminder kind for this lifecycle has not yet been shown
            const reminderKindsForLifecycle: ReminderKind[] =
              pendingLifecycle.lifecycle === "deleted"
                ? ["kibi_delete", "e2e_delete"]
                : ["kibi_write", "e2e_write"];
            const hasUnshownReminder = reminderKindsForLifecycle.some(
              (kind) =>
                !promptFileOperationState.hasShown(normalizedFocusPath, kind),
            );
            if (hasUnshownReminder) {
              // Resolve linked entities and e2e signal
              const linkedEntityResult = getFileLinkedEntityIds(
                promptWorkContext.worktreeRoot,
                focusPathForReminder,
              );
              const e2eSignal = getE2eCoverageSignal(
                promptWorkContext.worktreeRoot,
                focusPathForReminder,
              );
              // The event that left the pending lifecycle recorded the kind.
              const focusPathKind = promptPathKindCache.get(
                normalizedFocusPath,
              ) as PathKind;
              const effectiveMode = getEffectiveMode();
              const checkpointFingerprint = buildDirtyRelevantFingerprint([
                normalizedFocusPath,
                pendingLifecycle.lifecycle,
                focusPathKind,
                // A focus file always has a class by now.
                effectiveRiskClass as RiskClass,
              ]);
              // Hard mode needs available maintenance, so a checkpoint only
              // needs where to run and what guidance it answers.
              const checkpointRunner =
                // rationale: only hard mode reads checkpoint evidence, so a
                // runner looked up in other modes changes nothing.
                // Stryker disable next-line ConditionalExpression
                effectiveMode === "hard"
                  ? getCheckpointRunnerForContext(promptWorkContext)
                  : undefined;
              const checkpointEvidence =
                checkpointRunner?.isCheckpointPassed(checkpointFingerprint, {
                  workContext: promptWorkContext,
                }) === true;
              const reminderResult = deriveFileOperationReminder({
                normalizedPath: normalizedFocusPath,
                lifecycle: pendingLifecycle.lifecycle,
                pathKind: focusPathKind,
                linkedEntityResult,
                e2eSignal,
                currentSemanticRisk: effectiveRiskClass as RiskClass,
                posture: promptWorkContext.posture,
                effectiveMode,
                resolvedContext: promptWorkContext,
                checkpointEvidence,
              });
              const policyResult = reminderResult.policyResult;
              if (policyResult.kind === "hard_block") {
                hardGate = {
                  block: {
                    shownPaths: policyResult.shownPaths,
                    remainingCount: policyResult.remainingCount,
                    reason: "checkpoint_required",
                  },
                  path: normalizedFocusPath,
                  fingerprint: checkpointFingerprint,
                  reminderKindsToMark: reminderResult.reminderKindsToMark,
                };
                // Only an authoritative hard-mode context blocks.
                const runner = checkpointRunner as KibiCheckpointRunner;
                const checkpointContext: KibiCheckpointContext = {
                  workContext: promptWorkContext,
                  filePath: normalizedFocusPath,
                  hardGuidanceText: reminderResult.lifecycleReminder,
                };
                // A hard block always carries its guidance text, so an
                // authoritative request is always accepted.
                runner.requestCheckpoint(
                  checkpointContext,
                  checkpointFingerprint,
                );
                void runner
                  .runCheckpoint(checkpointContext, checkpointFingerprint)
                  .then((result) => {
                    logger.info("smart-enforcement.checkpoint", {
                      event: "smart_enforcement_checkpoint",
                      fingerprint: checkpointFingerprint,
                      result: result.kind,
                      reason: result.metadata.reason,
                    });
                  })
                  .catch(logCheckpointFailure(checkpointFingerprint));
              } else {
                reminderLifecycle = pendingLifecycle.lifecycle;
                fileOperationReminder = {
                  path: normalizedFocusPath,
                  lifecycleReminder: reminderResult.lifecycleReminder,
                  e2eReminder: reminderResult.e2eReminder,
                };
              }
            }
          }
        }

        // Build freshness evidence for the current dirty fingerprint
        let freshnessEval: ReturnType<typeof evaluateKbFreshness> | undefined;
        if (transformFocusFilePath) {
          const normalizedFocusPathForFreshness =
            promptFileOperationState.normalizePath(transformFocusFilePath);
          const meaningfulChange = classifyMeaningfulChange({
            normalizedPath: normalizedFocusPathForFreshness,
            // Classifying the focus file or its edit event recorded the kind.
            pathKind: promptPathKindCache.get(
              normalizedFocusPathForFreshness,
            ) as PathKind,
            // A focus file always has a class by now.
            riskClass: effectiveRiskClass as RiskClass,
          });
          if (meaningfulChange === "requires-kb-evidence") {
            // A missing session id joins the scope key as an empty part.
            const freshnessScope: KbFreshnessScope = {
              sessionId: promptWorkContext.sessionId as string,
              agentIdentity: promptWorkContext.agentIdentity,
              worktree: promptWorkContext.worktreeRoot,
              branch: promptWorkContext.branch,
              fingerprint: `${promptWorkContext.sessionId ?? ""}-${promptWorkContext.branch}`,
            };
            freshnessEval = evaluateKbFreshness(
              freshnessStore.getEvidence(freshnessScope, [
                normalizedFocusPathForFreshness,
              ]),
            );
          }
        }
        const guidance = buildPrompt({
          // Session edits always leave a focus edit, which the prompt
          // reads first, and a risk class, so the legacy edit list that only
          // serves classless prompts stays empty.
          // rationale: with no focus edit and no risk class the prompt finds
          // no code, requirement or KB entry in any list contents.
          // Stryker disable next-line ArrayDeclaration
          recentEdits: [],
          focusEdit: transformPromptFocusEdit,
          workspaceHealth,
          hasRecentKbEdit: enforcementState.hasRecentKbEdit,
          recentCommentSuggestion: enforcementState.recentCommentSuggestion,
          posture: promptWorkContext.posture,
          cache,
          workspaceRoot: promptWorkContext.worktreeRoot,
          branch: promptWorkContext.branch,
          completionReminder: cfg.guidance.smartEnforcement.completionReminder,
          maintenanceDegraded,
          degradedMode: cfg.guidance.smartEnforcement.degradedMode,
          showDegradedAdvisory,
          riskClass: effectiveRiskClass,
          fileOperationReminder,
          hardGateBlock: hardGate?.block,
          kbFreshness: freshnessEval,
          // Session edits hold one entry per path; the prompt lists five.
          freshnessChangedPaths: transformSessionEdits.map((e) => e.filePath),
        });
        logger.info("smart-enforcement.guidance", {
          event: "smart_enforcement_guidance",
          emitted: guidance !== SENTINEL,
          posture: promptWorkContext.posture,
          posture_state: promptWorkContext.posture,
          guidance_action: guidance !== SENTINEL ? "emit" : "skip",
          risk_class: enforcementState.lastRiskClass,
          recent_edits: enforcementState.recentEditCount,
          static_degraded: posture.maintenanceDegraded,
          runtime_degraded: runtimeOverlay.degraded,
          merged_degraded: maintenanceDegraded,
          overlay_cause: runtimeOverlay.primaryCause ?? null,
        });

        // Emit completion-reminder log only when prompt-visible reminder text
        // is present; the prompt adds it only when the reminder is enabled and
        // maintenance is available.
        const REMINDER_TEXT =
          "Kibi impact evidence is required before completion/commit: run `kb_check` before completing this task.";
        if (guidance.includes(REMINDER_TEXT)) {
          logger.info("smart-enforcement.completion-reminder", {
            event: "smart_enforcement_completion_reminder",
            risk_class: enforcementState.lastRiskClass,
            posture: promptWorkContext.posture,
            posture_state: promptWorkContext.posture,
            guidance_action: "completion_reminder",
            reminder: "kb_check",
            static_degraded: posture.maintenanceDegraded,
            runtime_degraded: runtimeOverlay.degraded,
            merged_degraded: maintenanceDegraded,
            overlay_cause: runtimeOverlay.primaryCause ?? null,
          });
        }

        // Step 6: After prompt generation, mark reminders as shown if guidance contains the text
        if (fileOperationReminder) {
          const lifecycleReminderText = fileOperationReminder.lifecycleReminder;
          const e2eReminderText = fileOperationReminder.e2eReminder;
          const focusPathForConsume = fileOperationReminder.path;
          const [lifecycleKind, e2eKind]: [ReminderKind, ReminderKind] =
            reminderLifecycle === "deleted"
              ? ["kibi_delete", "e2e_delete"]
              : ["kibi_write", "e2e_write"];

          // The word budget can keep only a reminder's first line, which
          // still shows it.
          const emitted = (text: string | null): boolean =>
            text !== null && guidance.includes(text.split("\n")[0] as string);
          const lifecycleEmitted = emitted(lifecycleReminderText);
          const e2eEmitted = emitted(e2eReminderText);

          // Once guidance for the path was shown, a reminder kind that had no
          // text this time has nothing left to show for it; otherwise a later
          // event for the same path would look unshown and repeat the guidance.
          // A lifecycle reminder the prompt folded into its source links stays
          // unshown. The e2e reminder is never cut: the prompt puts it above
          // the lifecycle one in a semantic block and a compact block stays
          // within budget.
          if (lifecycleEmitted || e2eEmitted) {
            if (lifecycleEmitted || lifecycleReminderText === null) {
              promptFileOperationState.markShown(
                focusPathForConsume,
                lifecycleKind,
              );
            }
            promptFileOperationState.markShown(focusPathForConsume, e2eKind);
            if (lifecycleEmitted) {
              logger.info("smart-enforcement.file-operation-reminder", {
                event: "smart_enforcement_file_operation_reminder",
                file: focusPathForConsume,
                lifecycle: reminderLifecycle,
                posture_state: promptWorkContext.posture,
                risk_class: effectiveRiskClass,
              });
            }
            if (e2eEmitted) {
              logger.info("smart-enforcement.e2e-reminder", {
                event: "smart_enforcement_e2e_reminder",
                file: focusPathForConsume,
                lifecycle: reminderLifecycle,
                signal_level: getE2eCoverageSignal(
                  promptWorkContext.worktreeRoot,
                  focusPathForConsume,
                ).level,
                posture_state: promptWorkContext.posture,
                risk_class: effectiveRiskClass,
              });
            }
            promptFileOperationState.consumePending(focusPathForConsume);
          }
        }

        // A hard gate block always renders as the whole guidance.
        if (hardGate) {
          for (const kind of hardGate.reminderKindsToMark) {
            promptFileOperationState.markShown(hardGate.path, kind);
          }
          promptFileOperationState.consumePending(hardGate.path);
          logger.info("smart-enforcement.hard-gate-consumed", {
            event: "smart_enforcement_hard_gate_consumed",
            file: hardGate.path,
            fingerprint: hardGate.fingerprint,
            posture_state: promptWorkContext.posture,
            risk_class: effectiveRiskClass,
          });
        }

        // Latch degraded advisory warning-once state; the prompt always
        // shows the advisory it was asked for.
        if (showDegradedAdvisory) {
          degradedWarnedOnce = true;
        }

        // No entry carries the sentinel, so the guidance is never a repeat.
        output.system.push(guidance);
        // The system prompt is rebuilt for every request, so a workspace that
        // uses Kibi gets the shared session brief, the same text every other
        // host starts with, on each one.
        if (sessionBriefApplies(promptWorkContext.posture)) {
          output.system.push(SESSION_BRIEF);
        }
        const hooksNote = checkoutHooksNote(promptWorkContext.worktreeRoot);
        if (hooksNote !== null) output.system.push(hooksNote);
        const offerNote = sessionPluginOfferNote(
          promptWorkContext.worktreeRoot,
        );
        if (offerNote !== null) output.system.push(offerNote);
      };
    }

    if (hookMode === "chat-params" || hookMode === "auto") {
      hooks["chat.params"] = async (_input, _output) => {
        // chat.params only exposes model options, not prompt text.
        // In auto mode the system.transform hook handles injection;
        // this hook is a no-op but kept registered so OpenCode knows
        // the plugin is active.
        if (hookMode === "auto") {
          logger.info(
            "kibi-opencode: chat.params hook active (prompt injection via system.transform)",
          );
        }
      };
    }
  }

  logger.info("kibi-opencode: setup complete");
  if (input.client) {
    const client = input.client;
    const scheduleStartupNotify: StartupNotifyScheduler =
      startupNotifyGlobals.__kibi_test_schedule_startup_notify ??
      ((callback, delayMs) => {
        setTimeout(callback, delayMs);
      });

    scheduleStartupNotify(() => {
      const meta = readKibiPackageVersions();
      if (!maintenanceDegraded) {
        notifyStartup(makeStartupClient(client), {
          suppressToast: cfg.ux.toastStartup === false,
          directory: input.directory,
          ...knownVersions(meta),
          versionMetadataSource: meta.source,
        });
      }

      const autoUpdateRunner = createAutoUpdateRunner({
        getCurrentVersion: () =>
          meta.opencode === "unknown" ? null : meta.opencode,
        getLatestVersion: getLatestPluginVersion,
        invalidatePackage: invalidateKibiOpencodePackage,
        runInstall: runBunInstallForOpenCodePlugin,
        notify: async (message) => {
          if (cfg.ux.toastStartup !== false) {
            await sendToast(makeToastClient(client), {
              variant: "info",
              title: "Kibi OpenCode",
              message,
              duration: 8000,
            });
          }
          logger.info(message);
        },
        log: (message, metadata) => logger.info(message, metadata),
      });
      const runAutoUpdate =
        startupNotifyGlobals.__kibi_test_auto_update_runner ?? autoUpdateRunner;

      void runAutoUpdate({
        directory: input.directory,
        enabled: cfg.autoUpdate,
      }).catch((err: unknown) => {
        logger.info("auto-update: background update check failed", {
          error: err instanceof Error ? err.message : String(err),
        });
      });
    }, 2000);
  }
  return traceHooks(
    guardHooksForNewerKbSchema(
      hooks,
      input.worktree,
      input.client ? makeToastClient(input.client) : undefined,
    ),
  );
};

/**
 * Records every entry into the plugin's hooks in the route trace
 * (`KIBI_ROUTE_TRACE`). It is private to the plugin entry: only a plugin
 * made by the real entry point records, never a hook object a caller wraps.
 */
function traceHooks(hooks: Hooks): Hooks {
  const traced: Record<string, unknown> = {};
  for (const [key, hook] of Object.entries(hooks)) {
    if (typeof hook === "function") {
      const name = `opencode:${key}`;
      traced[key] = (...args: unknown[]) => {
        recordRoute("hook", name);
        return (hook as (...rest: unknown[]) => unknown)(...args);
      };
    }
  }
  return { ...hooks, ...traced } as Hooks;
}

export default kibiOpencodePlugin;
