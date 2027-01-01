#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { pullRequestRefusal } from "@getkibi/agent-core/assumptions";
import { ensureGitForKibiProject } from "@getkibi/agent-core/hook-engine";
import { recordRoute } from "@getkibi/agent-core/route-trace";

import {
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
  isRequirementUpsert,
  markDecisionFlag,
  recordRequest,
  removesOnlyDeadImplementsComments,
  requestWords,
  rulePromptNote,
  sessionRulePhrase,
  settleFirmRequirements,
  settledFirmRequirements,
  startDecisionSession,
  statedReason,
} from "@getkibi/agent-core/decision-guard";
import {
  parseHookInput,
  parseStdinJson,
  readStdin,
} from "@getkibi/agent-core/hook-input";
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
  extractKbMcpToolCall,
  hostKbEffect,
  isKibiMcpToolName,
  stampKibiWorkspace,
} from "@getkibi/agent-core/kb-mcp-tools";
import { kbSchemaHookGate } from "@getkibi/agent-core/kb-schema";
import {
  type IndexedSymbol,
  loadKnowledgeIndex,
} from "@getkibi/agent-core/knowledge-index";
import {
  guardedChangeNotice,
  guardedChangeOf,
  guardedChangeOfShellCommand,
} from "@getkibi/agent-core/level-guard";
import {
  canonicalizeWorkspacePath,
  classifyPath,
  extractEditedPaths,
} from "@getkibi/agent-core/path-policy";
import { pluginOfferSessionNote } from "@getkibi/agent-core/plugin-offers";
import { hookReadRows } from "@getkibi/agent-core/read-context";
import { requirementCandidatesForPath } from "@getkibi/agent-core/requirement-candidates";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";
import {
  type Summarize,
  claimSnippetSlot,
  createEntitySummarizer,
  editFocus,
  editKnowledgeContext,
  implementedRequirementIds,
  unownedSourceNote,
  unreadableManifestNote,
} from "@getkibi/agent-core/snippets";
import { resolveKibiWorkspace } from "@getkibi/agent-core/workspace-optin";
import {
  addDirtyPaths,
  clearDirtyPaths,
  loadHookState,
  recordKbMcpTool,
  resolvePluginDataDir,
  resolveWorkspaceStateDir,
} from "./hook-state.js";
import {
  CODEX_SESSION_NOTE,
  DIRECT_KB_EDIT_WARNING,
  MAX_REMINDED_SOURCE_PATHS,
  freshnessReminder,
  impactCheckReminder,
  postEditImpactNote,
} from "./messages.js";
import {
  isDirectKbPath,
  isMeaningfulTrackedPath,
  isSourceImpactRelevantPath,
} from "./path-policy.js";

export type HookResult = {
  continue: true;
  stopReason?: string;
  systemMessage?: string;
  suppressOutput?: boolean;
  /**
   * Stop only: Codex continues the turn with `reason` as the next prompt.
   * Used once per session, never while `stop_hook_active` is set.
   */
  decision?: "block";
  reason?: string;
  /**
   * PreToolUse only: route a Kibi MCP call to the session's workspace.
   * Codex applies `updatedInput` only with `permissionDecision: "allow"`,
   * and that decision does not override the server's tool approval mode.
   */
  hookSpecificOutput?:
    | {
        hookEventName: "PreToolUse";
        permissionDecision: "allow";
        updatedInput: Record<string, unknown>;
      }
    | {
        /**
         * PreToolUse only: Codex stops the tool call and shows `reason` to
         * the model instead. Used once per firm requirement per session
         * (REQ-codex-hook-limits-v2); Codex rejects an empty reason.
         */
        hookEventName: "PreToolUse";
        permissionDecision: "deny";
        permissionDecisionReason: string;
      }
    | {
        /**
         * PreToolUse only: model-visible context that does not block or
         * rewrite the edit (Codex caps it at roughly 2,500 tokens).
         */
        hookEventName: "PreToolUse";
        additionalContext: string;
      }
    | {
        /** SessionStart only: developer context added when the session opens. */
        hookEventName: "SessionStart";
        additionalContext: string;
      }
    | {
        /** UserPromptSubmit only: developer context added to the prompt. */
        hookEventName: "UserPromptSubmit";
        additionalContext: string;
      }
    | {
        /** PostToolUse only: developer context added after the tool result. */
        hookEventName: "PostToolUse";
        additionalContext: string;
      };
};

export type HookEnvironment = {
  pluginData?: string;
  /** Process environment for the telemetry opt-in; defaults to process.env. */
  env?: NodeJS.ProcessEnv;
};

const editableTools = new Set(["Edit", "MultiEdit", "Write", "apply_patch"]);

function defaultResult(): HookResult {
  return { continue: true };
}

function isEditLikeTool(toolName: string | undefined): boolean {
  return toolName === undefined || editableTools.has(toolName);
}

function isKnownEditTool(toolName: string | undefined): boolean {
  // rationale: the undefined check only narrows the type for Set.has; at
  // runtime Set.has(undefined) is false, so dropping it changes nothing.
  // Stryker disable next-line ConditionalExpression
  return toolName !== undefined && editableTools.has(toolName);
}

/**
 * Requirement rows for what a shell call reads or searches (see
 * kibi-agent-core/read-context), each requirement once per session.
 */
export function shellReadRows(
  workspaceRoot: string,
  stateDir: string | undefined,
  input: ReturnType<typeof parseHookInput>,
  trace: HookTrace,
): string | undefined {
  const reads = shellToolReadViews(
    input.toolName,
    input.toolInput,
    input.cwd ?? workspaceRoot,
  );
  // rationale: only the never-true variant is equivalent (hookReadRows answers
  // undefined for no reads); tests kill the always-true one, which would
  // return before any read is described.
  // Stryker disable next-line ConditionalExpression
  if (reads.length === 0) return undefined;
  const rows = hookReadRows(reads, {
    workspaceRoot,
    files: loadKnowledgeIndex(workspaceRoot, stateDir).files,
    isSource: (relativePath) => classifyPath(relativePath) === "source",
    summarize: createEntitySummarizer(workspaceRoot),
    stateDir,
    sessionKey: input.sessionId,
  });
  if (!rows) return undefined;
  trace.action = "read_snippet";
  trace.requirementIds = rows.ids;
  return rows.text;
}

/**
 * Clear the tracked edits after a reminder, keeping the source files it had no
 * room to name so the next Stop names them.
 */
function clearRemindedPaths(
  stateDir: string | undefined,
  uncheckedSourcePaths: readonly string[],
): void {
  clearDirtyPaths(stateDir);
  addDirtyPaths(
    stateDir,
    uncheckedSourcePaths.slice(MAX_REMINDED_SOURCE_PATHS),
  );
}

/**
 * Workspace-relative files a shell call writes in place (`sed -i`, `perl -i`,
 * `>` and `>>` targets, `tee`), so a shell edit counts as a source edit just
 * as an Edit or apply_patch call does.
 */
function shellEditedPaths(
  workspaceRoot: string,
  input: ReturnType<typeof parseHookInput>,
): string[] {
  return shellToolEditPaths(
    input.toolName,
    input.toolInput,
    input.cwd ?? workspaceRoot,
  )
    .map(
      (absolute) =>
        canonicalizeWorkspacePath(workspaceRoot, {
          eventCwd: input.cwd,
          rawPath: absolute,
        })?.workspaceRelative,
    )
    .filter((relative) => relative !== undefined);
}

/** `base` is the directory the call's relative paths resolve against. */
type EditTarget = { relative: string; absolute: string; base: string };

/** Workspace files an edit call targets, including `apply_patch` headers. */
function editTargets(
  workspaceRoot: string,
  input: ReturnType<typeof parseHookInput>,
): EditTarget[] {
  return extractEditedPaths(input.toolInput)
    .map((rawPath) =>
      canonicalizeWorkspacePath(workspaceRoot, {
        eventCwd: input.cwd,
        rawPath,
      }),
    )
    .filter((target) => target !== undefined)
    .map((target) => ({
      relative: target.workspaceRelative,
      absolute: target.absolute,
      base: input.cwd ?? workspaceRoot,
    }));
}

/**
 * An edit that changes the Kibi level or lowers a requirement's
 * required_evidence, or a Kibi call that lowers one, gets a notice that the
 * choice is the person's: nobody is asked now, the commit gate blocks until
 * the person approves it at signoff. Codex delivers its context after the
 * call has run and never denies it, so the notice is given every time.
 */
export function guardedNotice(
  workspaceRoot: string,
  input: ReturnType<typeof parseHookInput>,
  trace: HookTrace,
): string | undefined {
  const shellCommand = shellToolCommand(input.toolName, input.toolInput);
  const changes = isKibiMcpToolName(input.toolName)
    ? [
        guardedChangeOf({
          workspaceRoot,
          toolName: input.toolName,
          toolInput: input.toolInput,
        }),
      ]
    : shellCommand !== undefined
      ? [
          guardedChangeOfShellCommand(
            workspaceRoot,
            shellCommand,
            input.cwd ?? workspaceRoot,
          ),
        ]
      : isEditLikeTool(input.toolName)
        ? editTargets(workspaceRoot, input).map((target) =>
            guardedChangeOf({
              workspaceRoot,
              toolName: input.toolName,
              toolInput: input.toolInput,
              relativePath: target.relative,
            }),
          )
        : [];
  const change = changes.find((candidate) => candidate !== undefined);
  if (change === undefined) return undefined;
  trace.action =
    change.kind === "level"
      ? "level_change_notice"
      : "evidence_lowering_notice";
  return guardedChangeNotice(change);
}

/**
 * The shared kibi-agent-core edit snippet for each requirement-linked file
 * the edit targets, shown once per file per Codex session. A source file
 * without a linked symbol gets the discovery note instead (once per file),
 * unless the manifest itself could not be read, which is said once per
 * session rather than calling the file unlinked. `held` is set when the
 * context opens with a firm-edit notice: the edit is then denied once.
 */
function preEditContext(
  workspaceRoot: string,
  stateDir: string | undefined,
  input: ReturnType<typeof parseHookInput>,
  env: NodeJS.ProcessEnv,
  trace: HookTrace = {},
): PreEditContext | undefined {
  const targets = editTargets(workspaceRoot, input);
  const first = targets[0];
  // rationale: with no targets the read of first.relative below throws, and
  // the caller treats a throw as no context, so this return only skips
  // loading the index.
  // Stryker disable next-line ConditionalExpression
  if (first === undefined) return undefined;
  const index = loadKnowledgeIndex(workspaceRoot, stateDir);
  trace.pathKind = classifyPath(first.relative);
  trace.requirementIds = implementedRequirementIds(
    index.files[first.relative] ?? [],
  );
  const summarize = createEntitySummarizer(workspaceRoot);
  const session: DecisionSession = { stateDir, sessionId: input.sessionId };
  const words = requestWords(session);
  const notice = firmNotice(
    workspaceRoot,
    targets,
    index.files,
    summarize,
    session,
    input,
    env,
  );
  const knowledge = editKnowledgeContext({
    relativePaths: targets.map((target) => target.relative),
    symbolsFor: (relativePath) => index.files[relativePath] ?? [],
    summarize,
    stateDir,
    sessionId: input.sessionId,
    workspaceRoot,
    files: index.files,
    focusFor: (relativePath) => {
      const target = targets.find(
        // rationale: only Edit-style input carries old_string, and it names a
        // single file, so a focused edit always has exactly one target.
        // Stryker disable next-line ConditionalExpression
        (candidate) => candidate.relative === relativePath,
      );
      return target && editFocus(target.absolute, input.toolInput, target.base);
    },
    noteFor: (relativePath) => {
      if (!isSourceImpactRelevantPath(relativePath)) return undefined;
      // A manifest the scanner could not read, in whole or for this file (a
      // coordinate binds a symbol here but no record was indexed), is not
      // evidence that nothing is linked.
      const unread =
        index.manifest === "unreadable" ||
        (index.coordinateFiles.includes(relativePath) &&
          !index.unlinkedFiles.includes(relativePath));
      if (!unread)
        return unownedSourceNote(
          relativePath,
          requirementCandidatesForPath(
            workspaceRoot,
            relativePath,
            undefined,
            words,
          ),
        );
      // rationale: any constant fallback keys a session without an id the
      // same way; only the per-session part is observable.
      // Stryker disable next-line StringLiteral
      const noticeKey = `${input.sessionId ?? ""}\u0000notice\u0000manifest-unreadable`;
      return claimSnippetSlot(stateDir, noticeKey)
        ? unreadableManifestNote(relativePath)
        : undefined;
    },
  });
  const parts = [notice, knowledge].filter(
    (part): part is string => part !== undefined,
  );
  const text = parts.join("\n\n");
  return { text, held: notice !== undefined };
}

/** What a pre-tool hook tells the agent, and whether the call is held. */
type PreEditContext = { text: string | undefined; held: boolean };

/**
 * A shell call that writes files in place (`sed -i`, `perl -i`, `>`, `tee`)
 * gets the same firm notice as an edit of those files, read as a whole-file
 * write since the hook cannot tell which lines it changes.
 */
function shellFirmNotice(
  workspaceRoot: string,
  stateDir: string | undefined,
  input: ReturnType<typeof parseHookInput>,
  env: NodeJS.ProcessEnv,
): string | undefined {
  const base = input.cwd ?? workspaceRoot;
  const targets = shellToolEditPaths(input.toolName, input.toolInput, base)
    .map((rawPath) =>
      canonicalizeWorkspacePath(workspaceRoot, {
        eventCwd: input.cwd,
        rawPath,
      }),
    )
    .filter((target) => target !== undefined)
    .map((target) => ({
      relative: target.workspaceRelative,
      absolute: target.absolute,
      base,
    }));
  // rationale: only the never-true variant is equivalent (firmNotice answers
  // undefined for no targets); tests kill the always-true one, which would
  // return before any edit is described.
  // Stryker disable next-line ConditionalExpression
  if (targets.length === 0) return undefined;
  return firmNotice(
    workspaceRoot,
    targets,
    loadKnowledgeIndex(workspaceRoot, stateDir).files,
    createEntitySummarizer(workspaceRoot),
    { stateDir, sessionId: input.sessionId },
    input,
    env,
  );
}

/**
 * Codex applies a tool call before it sends the pre-tool hook's context to the
 * model, so context alone cannot stop an edit. An edit of code that implements
 * a firm requirement is therefore denied once per requirement per session
 * (REQ-codex-hook-limits-v2), with this notice as the reason: ask the person
 * before an edit that breaks the rule, or make the same edit again when it
 * keeps it. The requirement is marked settled first, so the retry goes
 * through; when the mark cannot be written the edit is not held, since it
 * would then be held every time. An edit whose location the hook cannot
 * resolve counts as touching the whole file.
 */
function firmNotice(
  workspaceRoot: string,
  targets: readonly EditTarget[],
  files: Record<string, readonly IndexedSymbol[]>,
  summarize: Summarize,
  session: DecisionSession,
  input: ReturnType<typeof parseHookInput>,
  env: NodeJS.ProcessEnv,
): string | undefined {
  if (!confirmFirmEdits(env)) return undefined;
  const settled = settledFirmRequirements(session);
  for (const target of targets) {
    const focus = editFocus(target.absolute, input.toolInput, target.base);
    const {
      ids,
      symbol,
      targets: reviewTargets,
    } = firmRequirementsTouched({
      symbols: files[target.relative] ?? [],
      focus,
      wholeFile: focus === undefined,
      absolutePath: target.absolute,
      summarize,
      confirmed: settled,
      commentOnly: removesOnlyDeadImplementsComments(
        target.absolute,
        input.toolInput,
        target.base,
      ),
    });
    if (ids.length === 0) continue;
    if (!settleFirmRequirements(session, ids)) return undefined;
    return firmEditNotice(
      symbol ? `${symbol.title} in ${target.relative}` : target.relative,
      ids.map(summarize),
      firmReviewInput(target.relative, reviewTargets, workspaceRoot),
      true,
    );
  }
  return undefined;
}

function packageVersion(): string | null {
  // bin/hook-runner.mjs and dist/hook-runner.js sit one level below the
  // plugin root that holds package.json. Each hook event is its own process,
  // so the version is read at most once per event anyway.
  return readPackageVersion(
    path.join(
      path.dirname(fileURLToPath(import.meta.url)),
      "..",
      "package.json",
    ),
  );
}

/** One `edited` trace per edited file, with the requirements it implements. */
function editTelemetryTraces(
  workspaceRoot: string,
  stateDir: string | undefined,
  input: ReturnType<typeof parseHookInput>,
): ReturnType<typeof editTraces> {
  const files = loadKnowledgeIndex(workspaceRoot, stateDir).files;
  return editTraces(
    editTargets(workspaceRoot, input).map((target) => target.relative),
    (relativePath) => implementedRequirementIds(files[relativePath] ?? []),
  );
}

/**
 * Opt-in (`KIBI_DIAGNOSTIC_MODE`) hook rows for the lookup-before-first-edit
 * telemetry metric: Kibi lookups through MCP or the CLI, and edits with the
 * requirements the edited files implement.
 */
function recordToolTelemetry(
  workspaceRoot: string,
  stateDir: string | undefined,
  input: ReturnType<typeof parseHookInput>,
  startedAt: Date,
  env: NodeJS.ProcessEnv | undefined,
): void {
  // rationale: appendHookUsageRows applies the same opt-in; this guard only
  // skips loading the index when telemetry is off.
  // Stryker disable next-line ConditionalExpression
  if (!hookTracesWanted(env)) return;
  const kbUsage = kbUsageTrace(input.toolName, input.toolInput);
  if (!kbUsage && !isKnownEditTool(input.toolName)) return;
  const traces = kbUsage
    ? [kbUsage]
    : editTelemetryTraces(workspaceRoot, stateDir, input);
  appendHookUsageRows(
    {
      host: "codex",
      packageVersion: packageVersion(),
      workspaceRoot,
      event: "PostToolUse",
      sessionId: input.sessionId,
      hostTool: input.toolName,
      startedAt,
    },
    traces,
    env,
  );
}

/**
 * Codex shows `systemMessage` only to the person. A Stop reminder for the
 * agent continues the turn once with it as `reason`; while a Stop hook already
 * continued the turn it goes to the person instead.
 */
function stopReminder(
  reason: string,
  stopHookActive: boolean | undefined,
): HookResult {
  return stopHookActive
    ? { continue: true, systemMessage: reason }
    : { continue: true, decision: "block", reason };
}

/**
 * The impact check to run after an edit of source files, once per file per
 * session, as context next to the tool result.
 */
function postEditContext(
  stateDir: string | undefined,
  sessionId: string | undefined,
  sourcePaths: readonly string[],
  captureTemplate?: string,
): HookResult | undefined {
  const fresh = sourcePaths.filter((sourcePath) =>
    claimSnippetSlot(
      stateDir,
      // rationale: any constant fallback keys a session without an id the
      // same way; only the per-session part is observable.
      // Stryker disable next-line StringLiteral
      `${sessionId ?? ""}\u0000post-edit\u0000${sourcePath}`,
    ),
  );
  const notes = [
    ...(fresh.length > 0 ? [postEditImpactNote(fresh)] : []),
    ...(captureTemplate === undefined ? [] : [captureTemplate]),
  ];
  if (notes.length === 0) return undefined;
  return {
    continue: true,
    hookSpecificOutput: {
      hookEventName: "PostToolUse",
      additionalContext: notes.join("\n\n"),
    },
  };
}

export async function runHook(
  rawInput: unknown,
  environment: HookEnvironment = {},
): Promise<HookResult> {
  const startedAt = new Date();
  const input = parseHookInput(rawInput);
  const env = environment.env ?? process.env;

  // Workspaces that never adopted Kibi must stay silent: no reminders, no
  // tracking, and no state writes. The resolution is shared by every event so
  // a subdirectory session maps to the same workspace root as its repository.
  const workspace = resolveKibiWorkspace(input.cwd ?? process.cwd());
  if (!workspace.optedIn) {
    return defaultResult();
  }
  // A KB a newer Kibi wrote may hold records this build would misread: say to
  // upgrade when the session opens, and build nothing from it. The state is
  // per workspace, not per session, so only the start event speaks.
  const gate = kbSchemaHookGate(
    workspace.root,
    input.event === "SessionStart"
      ? "session-start"
      : // rationale: the gate answers every event but the session start and
        // the first prompt alike, so any other label is the same as "other".
        // Stryker disable next-line StringLiteral
        "other",
  );
  if (gate.refused) {
    if (gate.notice === null) return defaultResult();
    return {
      continue: true,
      hookSpecificOutput: {
        hookEventName: "SessionStart",
        additionalContext: gate.notice,
      },
    };
  }
  const stateDir = resolveWorkspaceStateDir(
    resolvePluginDataDir(environment.pluginData, env),
    workspace.root,
  );
  const trace: HookTrace = {};

  try {
    switch (input.event) {
      case "SessionStart": {
        trace.action = "session_start";
        startDecisionSession(
          { stateDir, sessionId: input.sessionId },
          "startup",
        );
        return {
          continue: true,
          hookSpecificOutput: {
            hookEventName: "SessionStart",
            additionalContext: sessionBriefWith([
              CODEX_SESSION_NOTE,
              checkoutSessionNote(workspace.root) ?? "",
              pluginOfferSessionNote(workspace.root) ?? "",
            ]),
          },
        };
      }

      case "UserPromptSubmit": {
        const rule = recordRequest(
          { stateDir, sessionId: input.sessionId },
          // rationale: a missing prompt states no rule whatever text stands in.
          // Stryker disable next-line StringLiteral
          input.prompt ?? "",
          { workspaceRoot: workspace.root },
        );
        trace.action =
          rule === undefined ? "prompt_silent" : "prompt_rule_note";
        if (rule === undefined) return defaultResult();
        return {
          continue: true,
          hookSpecificOutput: {
            hookEventName: "UserPromptSubmit",
            additionalContext: rulePromptNote(
              rule,
              statedReason(input.prompt, workspace.root),
            ),
          },
        };
      }

      case "PreToolUse": {
        // Repeated for every attempt: the gate holds until the person answers.
        const refusal = pullRequestRefusal(
          workspace.root,
          input.toolName,
          input.toolInput,
        );
        if (refusal !== undefined) {
          trace.action = "pull_request_refused";
          return {
            continue: true,
            hookSpecificOutput: {
              hookEventName: "PreToolUse",
              permissionDecision: "deny",
              permissionDecisionReason: refusal,
            },
          };
        }
        // Name the session's workspace on a Kibi MCP call that carries none,
        // so the launcher answers from it, even after the thread moves into a
        // git worktree. A call that names its own workspace passes through.
        // The notice is advisory like the requirement context: input that
        // cannot be read leaves the call without it.
        const guardedNow = (): string | undefined => {
          let notice: string | undefined;
          try {
            notice = guardedNotice(workspace.root, input, trace);
          } catch {
            // The notice is advisory: without it the call goes ahead as is.
          }
          return notice;
        };
        const mcpGuarded = isKibiMcpToolName(input.toolName)
          ? guardedNow()
          : undefined;
        if (mcpGuarded) {
          // No permission decision: Codex's own approval still applies.
          // Codex takes updatedInput only with an "allow" decision, so this
          // call is deliberately not stamped with the worktree's
          // workspaceRoot: allowing it would skip the person's approval.
          return {
            continue: true,
            hookSpecificOutput: {
              hookEventName: "PreToolUse",
              additionalContext: mcpGuarded,
            },
          };
        }
        if (isKibiMcpToolName(input.toolName)) {
          const stamped = stampKibiWorkspace(
            input.toolName,
            input.toolInput,
            workspace.root,
          );
          return stamped === undefined
            ? defaultResult()
            : {
                continue: true,
                hookSpecificOutput: {
                  hookEventName: "PreToolUse",
                  permissionDecision: "allow",
                  updatedInput: stamped,
                },
              };
        }
        // Paths come from explicit fields and from `apply_patch` headers, so a
        // patch to .kb/ is warned about like an explicit-path edit.
        const explicitPaths = extractEditedPaths(input.toolInput);
        const guarded = guardedNow();
        const hasDirectKbEdit =
          isEditLikeTool(input.toolName) && explicitPaths.some(isDirectKbPath);

        if (hasDirectKbEdit) {
          trace.pathKind = "kb";
          if (guarded)
            return {
              continue: true,
              systemMessage: DIRECT_KB_EDIT_WARNING,
              hookSpecificOutput: {
                hookEventName: "PreToolUse",
                additionalContext: guarded,
              },
            };
          trace.action = "kb_direct_note";
          return { continue: true, systemMessage: DIRECT_KB_EDIT_WARNING };
        }

        let edit: PreEditContext | undefined;
        try {
          if (isKnownEditTool(input.toolName)) {
            edit = preEditContext(workspace.root, stateDir, input, env, trace);
          } else {
            const notice = shellFirmNotice(
              workspace.root,
              stateDir,
              input,
              env,
            );
            edit = {
              text:
                notice ??
                // Codex reads and searches through its shell tool: the files
                // a command names get the rows of the code in view.
                shellReadRows(workspace.root, stateDir, input, trace),
              held: notice !== undefined,
            };
          }
        } catch {
          // Requirement context is advisory; an unreadable manifest or file
          // leaves the edit without it rather than reporting a hook error.
        }
        let context = edit?.text;
        const held = edit?.held === true;
        if (
          !guarded &&
          isKnownEditTool(input.toolName) &&
          trace.pathKind !== undefined
        ) {
          trace.action = context ? "edit_snippet" : "edit_silent";
        }
        if (guarded) context = context ? `${guarded}\n\n${context}` : guarded;
        if (context && held) {
          // The edit of firm code is stopped once; the same edit made again
          // goes through because the requirement is now settled.
          return {
            continue: true,
            hookSpecificOutput: {
              hookEventName: "PreToolUse",
              permissionDecision: "deny",
              permissionDecisionReason: context,
            },
          };
        }
        if (context) {
          return {
            continue: true,
            hookSpecificOutput: {
              hookEventName: "PreToolUse",
              additionalContext: context,
            },
          };
        }

        return defaultResult();
      }

      case "PostToolUse": {
        try {
          recordToolTelemetry(
            workspace.root,
            stateDir,
            input,
            startedAt,
            environment.env,
          );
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
            sourceFiles: kbToolCall.sourceFiles,
          });
        }

        // `apply_patch` names its files only in the patch text, so the explicit
        // path fields alone would leave those edits untracked and the Stop
        // reminder silent. Paths are kept workspace-relative, the form the
        // kb_check the hooks suggest names them in, whatever form the edit used.
        const shellEdits = shellEditedPaths(workspace.root, input);
        const dirtyPaths = [
          ...editTargets(workspace.root, input).map(
            (target) => target.relative,
          ),
          ...shellEdits,
        ].filter(isMeaningfulTrackedPath);

        if (dirtyPaths.length > 0) {
          addDirtyPaths(stateDir, dirtyPaths);
        }
        const session = { stateDir, sessionId: input.sessionId };
        if (
          (isKnownEditTool(input.toolName) || shellEdits.length > 0) &&
          dirtyPaths.some(isSourceImpactRelevantPath)
        ) {
          markDecisionFlag(session, "source-edited");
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

        if (isKnownEditTool(input.toolName)) {
          const note = postEditContext(
            stateDir,
            input.sessionId,
            dirtyPaths.filter(isSourceImpactRelevantPath),
            dirtyPaths.some(isSourceImpactRelevantPath)
              ? claimRuleCaptureTemplate(session)
              : undefined,
          );
          if (note) return note;
        }
        return defaultResult();
      }

      case "Stop": {
        const state = loadHookState(stateDir);
        const uncheckedSourcePaths = state.dirtyPaths
          .filter(isSourceImpactRelevantPath)
          .filter(
            (sourcePath) => !state.impactCheckedPaths.includes(sourcePath),
          );
        // Source changed and nothing was recorded: continue the turn once with
        // the capture request, before the context that holds the decision ends.
        const session = { stateDir, sessionId: input.sessionId };
        const captured = !input.stopHookActive && claimCaptureReminder(session);
        // Requirements were written and the person has not seen them as a
        // signoff view: continue once with the request to show `kibi signoff`.
        const signoff =
          input.stopHookActive || captured
            ? undefined
            : claimStopDecisionNote(session, workspace.root);
        const freshnessPaths = state.dirtyPaths.filter(
          (dirtyPath) => !isSourceImpactRelevantPath(dirtyPath),
        );
        const unchecked =
          uncheckedSourcePaths.length > 0
            ? impactCheckReminder(uncheckedSourcePaths)
            : undefined;
        const reminders: string[] = [];
        let action = "stop_signoff_reminder";
        // Dirty paths stay for the next stop while it only asks for a signoff.
        let consumed = false;
        if (captured) {
          reminders.push(captureReminder(sessionRulePhrase(session)));
          if (unchecked !== undefined) reminders.push(unchecked);
          action = "stop_capture_reminder";
          consumed = true;
        } else if (signoff !== undefined) {
          reminders.push(signoff);
        } else if (unchecked !== undefined) {
          reminders.push(unchecked);
          action = "stop_reminder";
          consumed = true;
        } else if (freshnessPaths.length > 0) {
          reminders.push(freshnessReminder(freshnessPaths));
          action = "stop_freshness_reminder";
          consumed = true;
        }
        // What only the person can decide is said first, ahead of every
        // reminder. A continued stop with nothing else to say keeps a change
        // for the next one.
        const waiting =
          input.stopHookActive && reminders.length === 0
            ? undefined
            : claimWaitingNote(session, workspace.root, reminders.length > 0);
        if (waiting !== undefined) {
          reminders.unshift(waiting);
          if (action !== "stop_capture_reminder")
            action = "stop_signoff_reminder";
        }
        if (reminders.length > 0) {
          if (consumed) clearRemindedPaths(stateDir, uncheckedSourcePaths);
          trace.action = action;
          return stopReminder(reminders.join("\n"), input.stopHookActive);
        }

        // rationale: reaching this line with dirty paths implies every path is
        // source-impact relevant and impact checked, and recording a check also
        // sets kbCheckRun, so the length term cannot change the outcome.
        // Stryker disable next-line ConditionalExpression
        if (state.dirtyPaths.length > 0 || state.kbCheckRun) {
          clearDirtyPaths(stateDir);
        }

        return defaultResult();
      }

      default:
        return defaultResult();
    }
  } finally {
    appendHookUsage(
      {
        host: "codex",
        packageVersion: packageVersion(),
        workspaceRoot: workspace.root,
        event: input.event,
        sessionId: input.sessionId,
        hostTool: input.toolName,
        trace,
        startedAt,
      },
      env,
    );
    await finishHookTelemetry(
      {
        event: input.event,
        workspaceRoot: workspace.root,
        sessionId: input.sessionId,
      },
      env,
    );
  }
}

export async function main(): Promise<void> {
  recordRoute("hook", "codex");
  const payload = parseStdinJson(await readStdin());
  ensureGitForKibiProject(payload);
  const result = await runHook(payload);
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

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
      `${JSON.stringify({ continue: true, systemMessage: `Kibi hook runner error: ${message}` })}\n`,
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
