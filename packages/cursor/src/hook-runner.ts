#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pullRequestRefusal } from "@getkibi/agent-core/assumptions";
import { ensureGitForKibiProject } from "@getkibi/agent-core/hook-engine";
import { recordRoute } from "@getkibi/agent-core/route-trace";

import {
  type ShellRead,
  shellToolCommand,
  shellToolEditPaths,
  shellToolReadViews,
} from "@getkibi/agent-core/bash-command";
import { checkoutSessionNote } from "@getkibi/agent-core/checkout-hooks";
import {
  type DecisionSession,
  captureReminder,
  claimCaptureReminder,
  claimRuleCaptureTemplate,
  claimStopDecisionNote,
  claimWaitingNote,
  confirmFirmEdits,
  firmEditNotice,
  firmRequirementsTouched,
  firmReviewInput,
  holdRuleNote,
  isRequirementUpsert,
  markDecisionFlag,
  recordRequest,
  removesOnlyDeadImplementsComments,
  sessionRulePhrase,
  settleFirmRequirements,
  settledFirmRequirements,
  startDecisionSession,
  statedReason,
  takeRuleNote,
} from "@getkibi/agent-core/decision-guard";
import { parseStdinJson, readStdin } from "@getkibi/agent-core/hook-input";
import {
  type HookTrace,
  appendHookUsage,
  appendHookUsageRows,
  editTraces,
  finishHookTelemetry,
  hookTracesWanted,
  kbUsageTrace,
  readPackageVersion,
} from "@getkibi/agent-core/hook-usage-log";
import {
  hostKbEffect,
  isKibiMcpToolName,
  stampKibiWorkspace,
} from "@getkibi/agent-core/kb-mcp-tools";
import { newerKbSchemaRefusal } from "@getkibi/agent-core/kb-schema";
import {
  type GuardedChange,
  guardedChangeNotice,
  guardedChangeOf,
  guardedChangeOfShellCommand,
} from "@getkibi/agent-core/level-guard";
import {
  classifyPath,
  extractEditedPaths,
} from "@getkibi/agent-core/path-policy";
import { pluginOfferSessionNote } from "@getkibi/agent-core/plugin-offers";
import {
  globFilter,
  hookReadRows,
  searchToolRead,
} from "@getkibi/agent-core/read-context";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";
import {
  type LineRange,
  createEntitySummarizer,
  downstreamEditText,
  editFocus,
  fileKnowledgeSnippet,
  implementedRequirementIds,
} from "@getkibi/agent-core/snippets";
import {
  isOwnedByWorkspace,
  realPathOf,
  resolveKibiWorkspace,
} from "@getkibi/agent-core/workspace-optin";
import { preEditGuidance, readGuidance, writeGuidance } from "./guidance.js";
import { parseHookInput } from "./hook-input.js";
import {
  addDirtyPaths,
  clearSessionHookState,
  hasGuidedPath,
  loadHookState,
  recordKbMcpTool,
  recordPlanDelivered,
  rememberGuidedPath,
  resolveStateDir,
} from "./hook-state.js";
import { extractKbMcpToolCall } from "./kb-mcp-tools.js";
import {
  DIRECT_KB_EDIT_WARNING,
  interfaceAdvisory,
  stopFollowupMessage,
  unnamedSourcePaths,
} from "./messages.js";
import {
  extractExplicitPathFields,
  isDirectKbPath,
  isKbFreshnessRelevantPath,
  isMeaningfulTrackedPath,
  isSourceImpactRelevantPath,
  toRepoRelativePath,
} from "./path-policy.js";
import {
  type SourceLinkedSymbols,
  getSourceLinkedSymbols,
  linkedFiles,
} from "./source-linked-requirements.js";

export type CursorHookResult = {
  /** beforeSubmitPrompt only: whether the prompt goes through. */
  continue?: boolean;
  additional_context?: string;
  permission?: "allow" | "deny";
  user_message?: string;
  agent_message?: string;
  followup_message?: string;
  /**
   * preToolUse only: replacement tool input. Used without `permission`, so
   * Cursor's own approval flow is unchanged.
   */
  updated_input?: Record<string, unknown>;
};

export type HookEnvironment = {
  pluginData?: string;
  workspaceTrusted?: boolean;
  /** Process environment for the telemetry opt-in; defaults to process.env. */
  env?: NodeJS.ProcessEnv;
};

/**
 * The shared kibi-agent-core snippet for a file that implements requirements,
 * or undefined so the generic Cursor guidance applies. Test-only links
 * (`covered_by`, `executable_for`) are not requirement ownership here.
 */
function knowledgeFor(
  workspaceRoot: string,
  linked: SourceLinkedSymbols,
  focus?: LineRange[],
): string | undefined {
  if (implementedRequirementIds(linked.symbols).length === 0) return undefined;
  return fileKnowledgeSnippet({
    relativePath: linked.relativePath,
    symbols: linked.symbols,
    surface: "edit",
    focus,
    summarize: createEntitySummarizer(workspaceRoot),
  });
}

/**
 * An edit that changes the Kibi level or lowers a requirement's
 * required_evidence, or a Kibi call that lowers one: the agent is told it is
 * the person's decision and that the commit gate blocks until they approve it
 * at signoff, every time. Nobody is asked now.
 */
export function guardedNotice(change: GuardedChange, trace: HookTrace): string {
  trace.action =
    change.kind === "level"
      ? "level_change_notice"
      : "evidence_lowering_notice";
  return guardedChangeNotice(change);
}

/**
 * Requirement rows for the code a read, search or shell call puts in view
 * (see kibi-agent-core/read-context), each requirement once per
 * conversation.
 */
export function readRows(
  workspaceRoot: string,
  reads: readonly ShellRead[],
  stateDir: string | undefined,
  conversationId: string | undefined,
  admits?: (relativePath: string) => boolean,
): { text: string; ids: string[] } | undefined {
  return hookReadRows(reads, {
    workspaceRoot,
    files: linkedFiles(workspaceRoot, stateDir),
    isSource: (relativePath) => classifyPath(relativePath) === "source",
    admits,
    summarize: createEntitySummarizer(workspaceRoot),
    stateDir,
    sessionKey: conversationId,
  });
}

/** Read window of a Read call; undefined when the whole file is read. */
function readWindow(toolInput: unknown): LineRange[] | undefined {
  const fields = (toolInput ?? {}) as Record<string, unknown>;
  const offset = typeof fields.offset === "number" ? fields.offset : undefined;
  const limit = typeof fields.limit === "number" ? fields.limit : undefined;
  if (offset === undefined && limit === undefined) return undefined;
  const start = Math.max(1, offset ?? 1);
  return [{ start, end: limit !== undefined ? start + limit - 1 : start }];
}

/**
 * What a non-edit tool call reads: a shell command's files and searches, a
 * Grep call's pattern over its path (limited by its glob), or a ranged Read.
 */
function toolReads(
  toolName: string | undefined,
  toolInput: unknown,
  cwd: string,
  primaryPath: string | undefined,
): { reads: ShellRead[]; admits?: (relativePath: string) => boolean } {
  const fields = (toolInput ?? {}) as Record<string, unknown>;
  if (toolName === "Grep") {
    const read = searchToolRead({
      pattern: fields.pattern,
      path: fields.path,
      cwd,
      ignoreCase: fields["-i"] === true,
    });
    const glob = typeof fields.glob === "string" ? fields.glob : undefined;
    return {
      reads: read ? [read] : [],
      ...(glob ? { admits: globFilter(glob) } : {}),
    };
  }
  const focus = isReadLikeTool(toolName) ? readWindow(toolInput) : undefined;
  if (focus && primaryPath)
    return {
      reads: [
        { absolute: path.resolve(cwd, primaryPath), directory: false, focus },
      ],
    };
  return { reads: shellToolReadViews(toolName, toolInput, cwd) };
}

/**
 * Cursor does not enforce a hook's "ask", so an edit of code that implements
 * a firm requirement gets a notice telling the agent to ask the person first,
 * once per requirement per conversation.
 */
function firmNotice(
  workspaceRoot: string,
  linked: SourceLinkedSymbols,
  focus: LineRange[] | undefined,
  session: DecisionSession,
  env: NodeJS.ProcessEnv,
  commentOnly: boolean,
): string | undefined {
  if (!confirmFirmEdits(env)) return undefined;
  const summarize = createEntitySummarizer(workspaceRoot);
  const { ids, symbol, targets } = firmRequirementsTouched({
    symbols: linked.symbols,
    focus,
    wholeFile: focus === undefined,
    absolutePath: path.join(workspaceRoot, linked.relativePath),
    summarize,
    confirmed: settledFirmRequirements(session),
    commentOnly,
  });
  if (ids.length === 0) return undefined;
  settleFirmRequirements(session, ids);
  return firmEditNotice(
    symbol ? `${symbol.title} in ${linked.relativePath}` : linked.relativePath,
    ids.map(summarize),
    firmReviewInput(linked.relativePath, targets, workspaceRoot),
  );
}

function packageVersion(): string | null {
  // bin/hook-runner.mjs and dist/hook-runner.js sit one level below the
  // package root. Each hook
  // event is its own process, so the version is read at most once per event.
  return readPackageVersion(
    path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
      "package.json",
    ),
  );
}

/**
 * Opt-in (`KIBI_DIAGNOSTIC_MODE`) hook rows for the lookup-before-first-edit
 * telemetry metric: Kibi lookups through MCP or the CLI, and edits with the
 * requirements the edited files implement.
 */
function recordToolTelemetry(
  input: ReturnType<typeof parseHookInput>,
  workspaceRoot: string,
  stateDir: string | undefined,
  startedAt: Date,
  env: NodeJS.ProcessEnv | undefined,
): void {
  // rationale: appendHookUsageRows applies the same opt-in; this guard only
  // skips reading the index when telemetry is off.
  // Stryker disable next-line ConditionalExpression
  if (!hookTracesWanted(env)) return;
  const kbUsage = kbUsageTrace(input.toolName, input.toolInput);
  if (!kbUsage && !isKnownEditableTool(input.toolName)) return;
  const traces = kbUsage
    ? [kbUsage]
    : editTraces(
        extractExplicitPathFields(input.toolInput).map((candidate) =>
          toRepoRelativePath(candidate, workspaceRoot),
        ),
        (relativePath) =>
          implementedRequirementIds(
            getSourceLinkedSymbols(workspaceRoot, relativePath, stateDir)
              .symbols,
          ),
      );
  appendHookUsageRows(
    {
      host: "cursor",
      packageVersion: packageVersion(),
      workspaceRoot,
      event: "postToolUse",
      sessionId: input.conversationId,
      hostTool: input.toolName,
      startedAt,
    },
    traces,
    env,
  );
}

const editableTools = new Set([
  "Edit",
  "MultiEdit",
  "Write",
  "StrReplace",
  "apply_patch",
  "EditNotebook",
]);

const readTools = new Set(["Read", "TabRead"]);
const planDeliveryTools = new Set(["CreatePlan", "create_plan", "createPlan"]);

function emptyResult(): CursorHookResult {
  return {};
}

/**
 * The Cursor window's Kibi workspace and whether it adopted Kibi: the nearest
 * ancestor holding `.kb/manifest.json` (the initialized-project signal, not
 * a leftover `.kb/config.json`), so a window opened on a subdirectory of a
 * Kibi project belongs to it.
 */
export function cursorKibiWorkspace(
  directory: string,
  env: NodeJS.ProcessEnv,
): { root: string; optedIn: boolean } {
  return resolveKibiWorkspace(directory, env);
}

/**
 * The Kibi workspace that owns `directory`: the nearest ancestor with
 * `.kb/manifest.json`, without crossing a `.git` boundary.
 */
export function kibiWorkspaceFor(
  directory: string | undefined,
): string | undefined {
  if (!directory) return undefined;
  let current = path.resolve(directory);
  for (;;) {
    if (fs.existsSync(path.join(current, ".kb", "manifest.json"))) {
      return current;
    }
    if (fs.existsSync(path.join(current, ".git"))) return undefined;
    const parent = path.dirname(current);
    if (parent === current) return undefined;
    current = parent;
  }
}

function isEditLikeTool(toolName: string | undefined): boolean {
  return toolName === undefined || editableTools.has(toolName);
}

function isKnownEditableTool(toolName: string | undefined): boolean {
  // rationale: the undefined check narrows the type for Set<string>.has;
  // at runtime Set.has(undefined) is false, so the result is the same.
  // Stryker disable next-line ConditionalExpression
  return toolName !== undefined && editableTools.has(toolName);
}

function isPlanDeliveryTool(toolName: string | undefined): boolean {
  // rationale: same type-narrowing as isKnownEditableTool above.
  // Stryker disable next-line ConditionalExpression
  return toolName !== undefined && planDeliveryTools.has(toolName);
}

function isReadLikeTool(toolName: string | undefined): boolean {
  return toolName === undefined || readTools.has(toolName);
}

function resolveWorkspaceRoot(
  input: ReturnType<typeof parseHookInput>,
): string {
  return input.workspaceRoots?.[0] ?? input.cwd ?? process.cwd();
}

/**
 * True for a file of a checkout nested in the workspace, such as a Git
 * worktree under `.worktrees/<branch>/`: this workspace says nothing about it.
 */
function inNestedCheckout(
  workspaceRoot: string,
  base: string,
  candidate: string,
): boolean {
  const absolute = path.resolve(base, candidate);
  // Below the root as written, or once symlinks are resolved: the root and the
  // file may be spelled through different aliases.
  const below = (
    [
      [path.resolve(workspaceRoot), absolute],
      [realPathOf(workspaceRoot), realPathOf(absolute)],
    ] as const
  ).some(([root, file]) => !path.relative(root, file).startsWith(".."));
  return below && !isOwnedByWorkspace(workspaceRoot, absolute);
}

/**
 * The workspace-relative paths among `paths` whose edits are tracked. A nested
 * checkout is recognised from `base`, the folder the tool ran in.
 */
function trackedPaths(
  paths: readonly string[],
  cwd: string,
  base: string,
): string[] {
  return paths
    .filter((candidate) => !inNestedCheckout(cwd, base, candidate))
    .map((candidate) => toRepoRelativePath(candidate, cwd))
    .filter(
      (candidate) =>
        isMeaningfulTrackedPath(candidate) ||
        isKbFreshnessRelevantPath(candidate),
    );
}

function resolvePrimaryPath(
  input: ReturnType<typeof parseHookInput>,
  workspaceRoot: string,
): string | undefined {
  const primary =
    input.filePath || extractExplicitPathFields(input.toolInput)[0];
  return primary &&
    !inNestedCheckout(workspaceRoot, input.cwd ?? workspaceRoot, primary)
    ? primary
    : undefined;
}

export async function runHook(
  rawInput: unknown,
  environment: HookEnvironment = {},
): Promise<CursorHookResult> {
  const startedAt = new Date();
  const input = parseHookInput(rawInput);
  const pluginData = environment.pluginData ?? process.env.PLUGIN_DATA;
  const stateDir = resolveStateDir(pluginData, input.conversationId);
  const workspace = cursorKibiWorkspace(
    resolveWorkspaceRoot(input),
    environment.env ?? process.env,
  );
  const cwd = workspace.root;
  // A KB a newer Kibi wrote may hold records this build would misread: the
  // workspace is treated as not ready (nothing is built from the KB), and
  // the session start tells the agent to upgrade. Cursor's prompt hook cannot
  // add context, so no later event repeats the notice.
  const schemaRefusal = workspace.optedIn
    ? newerKbSchemaRefusal(workspace.root)
    : null;
  const kibiReady = workspace.optedIn && schemaRefusal === null;
  const workspaceTrusted = environment.workspaceTrusted === true;
  const initialState = loadHookState(stateDir);
  const session: DecisionSession = {
    stateDir,
    sessionId: input.conversationId,
  };
  const trace: HookTrace = {};

  try {
    switch (input.event) {
      case "sessionStart":
        trace.action = "session_start";
        if (schemaRefusal !== null) {
          return { additional_context: schemaRefusal.message };
        }
        // A workspace that never adopted Kibi stays quiet, as on every host.
        if (!kibiReady) return emptyResult();
        startDecisionSession(session, "startup");
        {
          const advisory = interfaceAdvisory(
            initialState.mcpState,
            workspaceTrusted,
          );
          return {
            additional_context: sessionBriefWith([
              advisory ?? "",
              checkoutSessionNote(cwd) ?? "",
              pluginOfferSessionNote(cwd) ?? "",
            ]),
          };
        }

      case "preToolUse": {
        const refusal = kibiReady
          ? pullRequestRefusal(cwd, input.toolName, input.toolInput)
          : undefined;
        if (refusal !== undefined) {
          trace.action = "pull_request_refused";
          return {
            permission: "deny",
            user_message: refusal,
            agent_message: refusal,
          };
        }
        // Name the agent's workspace on a Kibi MCP call that carries none, so
        // the launcher answers from it, also for agents working in a git
        // worktree. A call that names its own workspace passes through. The
        // per-call cwd wins over workspace_roots, which can be the window's
        // folders rather than the agent's checkout.
        if (isKibiMcpToolName(input.toolName)) {
          const stamped = stampKibiWorkspace(
            input.toolName,
            input.toolInput,
            kibiWorkspaceFor(input.cwd ?? input.workspaceRoots?.[0]),
          );
          const lowering = kibiReady
            ? guardedChangeOf({
                workspaceRoot: cwd,
                toolName: input.toolName,
                toolInput: input.toolInput,
              })
            : undefined;
          // Cursor does not enforce "ask": the agent is told to ask first,
          // and no permission is sent, so Cursor's own approval still applies.
          if (lowering)
            return {
              agent_message: guardedNotice(lowering, trace),
              ...(stamped ? { updated_input: stamped } : {}),
            };
          return stamped === undefined
            ? emptyResult()
            : { updated_input: stamped };
        }
        const guarded =
          kibiReady && isEditLikeTool(input.toolName)
            ? extractEditedPaths(input.toolInput)
                .filter(
                  (target) => !inNestedCheckout(cwd, input.cwd ?? cwd, target),
                )
                .map((target) =>
                  guardedChangeOf({
                    workspaceRoot: cwd,
                    toolName: input.toolName,
                    toolInput: input.toolInput,
                    relativePath: toRepoRelativePath(target, cwd),
                  }),
                )
                .find((change) => change !== undefined)
            : undefined;
        if (guarded) return { agent_message: guardedNotice(guarded, trace) };
        const explicitPaths = extractExplicitPathFields(input.toolInput).filter(
          (target) => !inNestedCheckout(cwd, input.cwd ?? cwd, target),
        );
        const hasDirectKbEdit =
          kibiReady &&
          isEditLikeTool(input.toolName) &&
          explicitPaths.some(isDirectKbPath);

        if (hasDirectKbEdit) {
          trace.action = "kb_direct_note";
          trace.pathKind = "kb";
          return {
            permission: "allow",
            agent_message: DIRECT_KB_EDIT_WARNING,
          };
        }

        const shellCmd = kibiReady
          ? shellToolCommand(input.toolName, input.toolInput)
          : undefined;
        const shellGuarded =
          shellCmd !== undefined
            ? guardedChangeOfShellCommand(cwd, shellCmd, input.cwd ?? cwd)
            : undefined;
        if (shellGuarded)
          return { agent_message: guardedNotice(shellGuarded, trace) };

        // A shell call that writes files in place gets the firm notice an
        // edit of those files would, read as a whole-file write.
        if (kibiReady && !isKnownEditableTool(input.toolName)) {
          const env = environment.env ?? process.env;
          for (const absolute of shellToolEditPaths(
            input.toolName,
            input.toolInput,
            input.cwd ?? cwd,
          )) {
            const notice = firmNotice(
              cwd,
              getSourceLinkedSymbols(cwd, absolute, stateDir),
              undefined,
              session,
              env,
              false,
            );
            if (notice === undefined) continue;
            const held = takeRuleNote(session);
            trace.action = "edit_snippet";
            return {
              permission: "allow",
              agent_message: held ? `${held}\n\n${notice}` : notice,
            };
          }
        }

        const primaryPath = resolvePrimaryPath(input, cwd);
        if (kibiReady && !isKnownEditableTool(input.toolName)) {
          const { reads, admits } = toolReads(
            input.toolName,
            input.toolInput,
            input.cwd ?? cwd,
            primaryPath,
          );
          const rows = readRows(
            cwd,
            reads,
            stateDir,
            input.conversationId,
            admits,
          );
          const held = takeRuleNote(session);
          if (rows || held) {
            trace.action = rows ? "read_snippet" : "prompt_rule_note";
            if (rows) trace.requirementIds = rows.ids;
            const parts = [held, rows?.text].filter(
              (part): part is string => part !== undefined,
            );
            return { permission: "allow", agent_message: parts.join("\n\n") };
          }
        }
        if (
          !primaryPath ||
          !kibiReady ||
          !isKnownEditableTool(input.toolName)
        ) {
          return emptyResult();
        }

        const relativePath = toRepoRelativePath(primaryPath, cwd);
        const state = loadHookState(stateDir);
        const linked = getSourceLinkedSymbols(cwd, primaryPath, stateDir);
        trace.pathKind = classifyPath(relativePath);
        trace.requirementIds = implementedRequirementIds(linked.symbols);
        const focus = editFocus(
          path.resolve(cwd, primaryPath),
          input.toolInput,
        );
        const ruleNote = takeRuleNote(session);
        // The capture template rides on the first source pre-edit of a rule
        // session, so a session with one edit gets it too.
        const captureTemplate = claimRuleCaptureTemplate(
          session,
          isSourceImpactRelevantPath(relativePath),
        );
        const notice = firmNotice(
          cwd,
          linked,
          focus,
          session,
          environment.env ?? process.env,
          removesOnlyDeadImplementsComments(
            path.resolve(cwd, primaryPath),
            input.toolInput,
            cwd,
          ),
        );
        const guidance = hasGuidedPath(state, "pre-edit", relativePath)
          ? undefined
          : preEditGuidance(primaryPath, {
              cwd,
              hasKibi: kibiReady,
              mcpState: state.mcpState,
              workspaceTrusted,
              // A file that implements requirements always gets the shared
              // snippet, so the bare linked-requirement wording is never needed.
              knowledge: knowledgeFor(cwd, linked, focus),
            });
        if (guidance) {
          rememberGuidedPath(stateDir, "pre-edit", relativePath);
        }
        // Code that imports this file may hold firm requirements the file
        // itself never names.
        const downstream = downstreamEditText({
          relativePath,
          summarize: createEntitySummarizer(cwd),
          workspaceRoot: cwd,
          files: linkedFiles(cwd, stateDir),
          focus,
          stateDir,
          sessionKey: input.conversationId,
        });
        const parts = [
          ruleNote,
          captureTemplate,
          notice,
          downstream,
          guidance,
        ].filter((part): part is string => part !== undefined);
        trace.action = parts.length > 0 ? "edit_snippet" : "edit_silent";
        return parts.length > 0
          ? { permission: "allow", agent_message: parts.join("\n\n") }
          : emptyResult();
      }

      case "beforeSubmitPrompt": {
        // Cursor's prompt hook cannot add context: the request's rule note
        // waits for the next pre-edit message.
        if (kibiReady && input.prompt) {
          const rule = recordRequest(session, input.prompt, {
            workspaceRoot: cwd,
          });
          if (rule !== undefined)
            holdRuleNote(session, rule, statedReason(input.prompt, cwd));
          trace.action =
            rule === undefined ? "prompt_silent" : "prompt_rule_note";
        }
        return { continue: true };
      }

      case "beforeReadFile": {
        const primaryPath = resolvePrimaryPath(input, cwd);
        if (!primaryPath || !kibiReady) {
          return { permission: "allow" };
        }

        const relativePath = toRepoRelativePath(primaryPath, cwd);
        trace.pathKind = classifyPath(relativePath);
        trace.action = "read_silent";
        const state = loadHookState(stateDir);
        if (hasGuidedPath(state, "read", relativePath)) {
          return { permission: "allow" };
        }

        // A file that implements requirements gets their rows, or nothing
        // once they were all shown; only other files get the generic note.
        const linked = getSourceLinkedSymbols(cwd, primaryPath, stateDir);
        const owned = implementedRequirementIds(linked.symbols).length > 0;
        const rows = owned
          ? readRows(
              cwd,
              [{ absolute: path.resolve(cwd, primaryPath), directory: false }],
              stateDir,
              input.conversationId,
            )
          : undefined;
        if (owned && !rows) return { permission: "allow" };
        if (rows) trace.requirementIds = rows.ids;
        const guidance = readGuidance(primaryPath, {
          cwd,
          hasKibi: kibiReady,
          mcpState: state.mcpState,
          workspaceTrusted,
          knowledge: rows?.text,
        });
        if (!guidance) {
          return { permission: "allow" };
        }

        rememberGuidedPath(stateDir, "read", relativePath);
        trace.action = "read_snippet";
        return {
          permission: "allow",
          agent_message: guidance,
        };
      }

      case "postToolUse": {
        // Nothing is tracked in a workspace that never adopted Kibi.
        if (!kibiReady) return emptyResult();
        try {
          recordToolTelemetry(input, cwd, stateDir, startedAt, environment.env);
        } catch {
          // Telemetry is best effort and must never change the hook's output.
        }
        const kbToolCall = extractKbMcpToolCall(
          input.toolName,
          input.toolInput,
        );
        if (kbToolCall) {
          recordKbMcpTool(stateDir, kbToolCall.toolName, {
            impactCheckRun: kbToolCall.impactCheckRun,
            effect: kbToolCall.effect,
            sourceFiles: kbToolCall.sourceFiles,
          });
        }

        if (isPlanDeliveryTool(input.toolName)) {
          recordPlanDelivered(stateDir);
        }

        const explicitPaths = extractExplicitPathFields(input.toolInput);
        if (isKnownEditableTool(input.toolName)) {
          const dirtyPaths = trackedPaths(explicitPaths, cwd, input.cwd ?? cwd);

          if (dirtyPaths.length > 0) {
            addDirtyPaths(stateDir, dirtyPaths);
          }
          if (dirtyPaths.some(isSourceImpactRelevantPath)) {
            markDecisionFlag(session, "source-edited");
          }
        }
        // A `sed -i`, `>` or `tee` through the shell edits files too; its
        // rule note and capture template ride on this tool's result, since
        // no pre-edit hook saw the edit.
        const shellEdits = trackedPaths(
          shellToolEditPaths(input.toolName, input.toolInput, input.cwd ?? cwd),
          cwd,
          cwd,
        );
        let shellNote: string | undefined;
        if (shellEdits.length > 0) {
          addDirtyPaths(stateDir, shellEdits);
          if (shellEdits.some(isSourceImpactRelevantPath)) {
            markDecisionFlag(session, "source-edited");
            const parts = [
              takeRuleNote(session),
              claimRuleCaptureTemplate(session),
            ].filter((part): part is string => part !== undefined);
            if (parts.length > 0) shellNote = parts.join("\n\n");
          }
        }
        // A call is judged by what the catalog says its operation writes: a
        // dry run writes nothing, and a shell command is judged by the CLI
        // route it ran.
        if (
          hostKbEffect(input.toolName, input.toolInput) === "writes-requirement"
        ) {
          markDecisionFlag(session, "kb-recorded");
          if (isRequirementUpsert(input.toolInput)) {
            markDecisionFlag(session, "requirement-recorded");
          }
        }

        if (shellNote !== undefined) {
          trace.action = "shell_edit_note";
          return { additional_context: shellNote };
        }

        const primaryPath = resolvePrimaryPath(input, cwd);
        if (!primaryPath) {
          return emptyResult();
        }

        const relativePath = toRepoRelativePath(primaryPath, cwd);
        const state = loadHookState(stateDir);

        if (isReadLikeTool(input.toolName)) {
          if (hasGuidedPath(state, "read", relativePath)) {
            return emptyResult();
          }

          // As before a read: a file that implements requirements gets
          // their rows (none once shown), only other files the generic note.
          const linked = getSourceLinkedSymbols(cwd, primaryPath, stateDir);
          const owned = implementedRequirementIds(linked.symbols).length > 0;
          const rows = owned
            ? readRows(
                cwd,
                [
                  {
                    absolute: path.resolve(cwd, primaryPath),
                    directory: false,
                  },
                ],
                stateDir,
                input.conversationId,
              )
            : undefined;
          if (owned && !rows) return emptyResult();
          const guidance = readGuidance(primaryPath, {
            cwd,
            hasKibi: kibiReady,
            mcpState: state.mcpState,
            workspaceTrusted,
            knowledge: rows?.text,
          });
          if (!guidance) {
            return emptyResult();
          }

          rememberGuidedPath(stateDir, "read", relativePath);
          return { additional_context: guidance };
        }

        if (isEditLikeTool(input.toolName)) {
          // rationale: the runner only ever passes "read" or "write"; an empty
          // kind selects the same write bucket.
          // Stryker disable StringLiteral
          if (hasGuidedPath(state, "write", relativePath)) {
            return emptyResult();
          }
          // Stryker restore

          const guidance = writeGuidance(primaryPath, {
            cwd,
            hasKibi: kibiReady,
            mcpState: state.mcpState,
            workspaceTrusted,
          });
          if (!guidance) {
            return emptyResult();
          }

          // rationale: same bucket equivalence as the lookup above.
          // Stryker disable StringLiteral
          rememberGuidedPath(stateDir, "write", relativePath);
          // Stryker restore
          return { additional_context: guidance };
        }

        return emptyResult();
      }

      case "stop": {
        const state = loadHookState(stateDir);
        const shouldClearSession =
          state.dirtyPaths.length > 0 ||
          state.kbCheckRun ||
          state.planDelivered;

        // A workspace that never adopted Kibi gets no follow-up: nothing in it
        // can be recorded or checked.
        if (
          !kibiReady ||
          input.status === "aborted" ||
          input.status === "error"
        ) {
          if (shouldClearSession) {
            clearSessionHookState(stateDir);
          }
          return emptyResult();
        }

        // Source changed and nothing was recorded: the follow-up asks for the
        // decision to be recorded, once per conversation.
        const capture = claimCaptureReminder(session)
          ? captureReminder(sessionRulePhrase(session))
          : undefined;
        // Requirements were written without a signoff view since: ask once.
        // A recorded requirement also counts as recorded knowledge, so this
        // never coincides with the capture request above.
        const signoff = claimStopDecisionNote(session, cwd);
        const reminder = stopFollowupMessage(state);
        const parts = [capture, signoff, reminder].filter(
          (part): part is string => part !== undefined,
        );
        // What only the person can decide is said first.
        const waiting = claimWaitingNote(session, cwd, parts.length > 0);
        if (waiting !== undefined) parts.unshift(waiting);
        const followupMessage = parts.join("\n");
        if (followupMessage) {
          trace.action = capture
            ? "stop_capture_reminder"
            : signoff || waiting
              ? "stop_signoff_reminder"
              : "stop_reminder";
          const unnamed = unnamedSourcePaths(state);
          clearSessionHookState(stateDir);
          addDirtyPaths(stateDir, unnamed);
          return { followup_message: followupMessage };
        }

        if (shouldClearSession) {
          clearSessionHookState(stateDir);
        }

        return emptyResult();
      }

      default:
        return emptyResult();
    }
  } finally {
    if (kibiReady) {
      appendHookUsage(
        {
          host: "cursor",
          packageVersion: packageVersion(),
          workspaceRoot: cwd,
          event: input.event,
          sessionId: input.conversationId,
          hostTool: input.toolName,
          trace,
          startedAt,
        },
        environment.env ?? process.env,
      );
    }
    await finishHookTelemetry(
      {
        event: input.event,
        workspaceRoot: kibiReady ? cwd : undefined,
        sessionId: input.conversationId,
      },
      environment.env ?? process.env,
    );
  }
}

export async function main(): Promise<void> {
  recordRoute("hook", "cursor");
  const payload = parseStdinJson(await readStdin());
  ensureGitForKibiProject(payload);
  const result = await runHook(payload, {
    workspaceTrusted: process.argv.includes("--trusted-workspace"),
  });
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

// covered_by TEST-cursor-kibi-plugin-v1
export function isInvokedAsCli(
  argv1: string | undefined,
  moduleUrl: string,
): boolean {
  const invokedPath = argv1 ? pathToFileURL(path.resolve(argv1)).href : "";
  return moduleUrl === invokedPath;
}

export async function runHookCli(): Promise<void> {
  try {
    await main();
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : "Unknown hook error";
    process.stdout.write(
      `${JSON.stringify({
        additional_context: `Kibi hook runner error: ${message}`,
      })}\n`,
    );
  }
}

export async function runHookCliIfMain(
  isMain = isInvokedAsCli(process.argv[1], import.meta.url),
  start = runHookCli,
): Promise<void> {
  if (!isMain) return;
  await start();
}

void runHookCliIfMain();

export const hookRunnerPath = fileURLToPath(import.meta.url);
