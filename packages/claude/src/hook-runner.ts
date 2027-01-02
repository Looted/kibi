#!/usr/bin/env node
import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { pullRequestRefusal } from "@getkibi/agent-core/assumptions";
import { ensureGitForKibiProject } from "@getkibi/agent-core/hook-engine";
import { recordRoute } from "@getkibi/agent-core/route-trace";

import {
  type ShellRead,
  commandEditPaths,
  commandReadViews,
  filesChangedSince,
  isSearchCommand,
} from "@getkibi/agent-core/bash-command";
import { parseStdinJson, readStdin } from "@getkibi/agent-core/hook-input";
import { type HookInput, parseHookInput } from "./hook-input.js";

import {
  checkoutSessionNote,
  hasKibiPreCommitGate,
} from "@getkibi/agent-core/checkout-hooks";
import {
  CONFIRM_FIRM_EDITS_ENV,
  confirmFirmEdits,
  firmRequirementsTouched,
  firmReviewInput,
  removesOnlyDeadImplementsComments,
} from "@getkibi/agent-core/decision-guard";
import { firmEditReviewed } from "@getkibi/agent-core/firm-edit-review";
import {
  isKibiMcpToolName,
  stampKibiWorkspace,
} from "@getkibi/agent-core/kb-mcp-tools";
import {
  type GuardedChange,
  guardedChangeNotice,
  guardedChangeOf,
  guardedChangeOfShellCommand,
} from "@getkibi/agent-core/level-guard";
import { extractEditedPaths } from "@getkibi/agent-core/path-policy";
import { pluginOfferSessionNote } from "@getkibi/agent-core/plugin-offers";
import {
  globFilter,
  hookReadRows,
  searchToolRead,
} from "@getkibi/agent-core/read-context";
import {
  requestTopicWords,
  requirementCandidatesForPath,
} from "@getkibi/agent-core/requirement-candidates";
import {
  createEntitySummarizer,
  implementedRequirementIds,
} from "@getkibi/agent-core/snippets";

export { CONFIRM_FIRM_EDITS_ENV };
import { skillLoadTrace } from "@getkibi/agent-core/hook-usage-log";
import { kbSchemaHookGate } from "@getkibi/agent-core/kb-schema";
import { resolveKibiWorkspace } from "@getkibi/agent-core/workspace-optin";
import {
  type KbUsage,
  extractCliKbUsage,
  extractMcpKbUsage,
  isVerifiedGitCommit,
} from "./kb-tools.js";
import {
  type EntitySummary,
  type IndexedSymbol,
  type KnowledgeIndex,
  loadKnowledgeIndex,
} from "./knowledge-index.js";
import { classifyPath, toWorkspacePath } from "./path-policy.js";
import {
  type SessionEvent,
  type SessionState,
  appendSessionEvents,
  loadSessionState,
  sessionDir,
  sessionJournal,
  workspaceDataDir,
} from "./session-state.js";
import {
  DIRECT_KB_ACCESS_NOTE,
  type LineRange,
  MAX_REMINDER_PATHS,
  captureReminder,
  claimDownstreamNote,
  claimStopDecisionNote,
  claimWaitingNote,
  downstreamEditNote,
  editFocus,
  editKnowledgeUpdate,
  fileKnowledgeSnippet,
  firmEditNotice,
  focusUpdate,
  focusedSymbols,
  isRequirementUpsert,
  markDecisionFlag,
  ruleCaptureTemplate,
  rulePromptNote,
  searchTip,
  sessionStartContext,
  snippetBudgetWith,
  startDecisionSession,
  statedReason,
  statedRule,
  stopReminder,
  unownedSourceNote,
  unreadableManifestNote,
  withDownstreamNote,
} from "./snippets.js";
import {
  type HookTrace,
  appendHookUsage,
  flushHookTelemetry,
  hookTelemetryEnabled,
} from "./usage-log.js";

export type ContextEvent =
  | "SessionStart"
  | "UserPromptSubmit"
  | "PreToolUse"
  | "PostToolUse"
  | "Stop";

/** Claude Code hook stdout. An empty object means "no opinion". */
export type HookOutput = {
  /** Stop only, for a host that shows a Stop hook's block reason alone. */
  decision?: "block";
  reason?: string;
  hookSpecificOutput?: {
    hookEventName: ContextEvent;
    additionalContext?: string;
    /**
     * PreToolUse only: replacement tool input. Sent without a permission
     * decision, so Claude Code's normal permission flow still applies.
     */
    updatedInput?: Record<string, unknown>;
    /**
     * PreToolUse only: `ask` puts the call to the person with
     * `permissionDecisionReason`. The one `deny` is a call that opens a pull
     * request while an assumption is open; the hooks never allow a call.
     */
    permissionDecision?: "ask" | "deny";
    permissionDecisionReason?: string;
  };
};

export type HookEnvironment = {
  pluginData?: string | undefined;
  projectDir?: string | undefined;
  /**
   * Process environment for the telemetry opt-in and the firm-edit
   * confirmation opt-out; defaults to process.env.
   */
  env?: NodeJS.ProcessEnv | undefined;
};

// Typed to take the input's optional tool name as it is.
type ToolNames = ReadonlySet<string | undefined>;
const readTools: ToolNames = new Set(["Read"]);
const editTools: ToolNames = new Set([
  "Edit",
  "MultiEdit",
  "Write",
  "NotebookEdit",
  "ApplyPatch",
]);
const searchTools: ToolNames = new Set(["Grep", "Glob"]);

function context(event: ContextEvent, text: string): HookOutput {
  return {
    hookSpecificOutput: { hookEventName: event, additionalContext: text },
  };
}

/**
 * The fields of a tool input. Reading a field of a primitive or an array
 * yields undefined, so only null and undefined need replacing.
 */
function fieldsOf(toolInput: unknown): Record<string, unknown> {
  return (toolInput ?? {}) as Record<string, unknown>;
}

function toolPath(toolInput: unknown): string | undefined {
  const fields = fieldsOf(toolInput);
  const candidate = fields.file_path ?? fields.notebook_path;
  return typeof candidate === "string" ? candidate : undefined;
}

/**
 * The files an edit call targets: its path field, or every file an
 * `ApplyPatch` envelope names.
 */
export function editPaths(input: HookInput): string[] {
  if (input.toolName === "ApplyPatch")
    return extractEditedPaths(input.toolInput);
  const single = toolPath(input.toolInput);
  return single ? [single] : [];
}

function editTargets(input: HookInput, workspace: Workspace) {
  return editPaths(input).flatMap((rawPath) => {
    const target = toWorkspacePath(workspace.root, rawPath, input.cwd);
    return target ? [target] : [];
  });
}

/**
 * What tells one edited file of a call from another: a patch edits several
 * under one tool input, so the fingerprint names the file.
 */
function editOf(input: HookInput, relativePath: string): string {
  return editFingerprint(input.toolName, [relativePath, input.toolInput]);
}

/**
 * The Bash command. Claude Code always sends a string; anything else reads
 * as its string form, which names no file, search or Kibi call.
 */
function bashCommand(toolInput: unknown): string {
  return String(fieldsOf(toolInput).command);
}

/** Symbols with relationships in a workspace-relative file. */
function symbolsFor(
  workspace: Workspace,
  relativePath: string,
): readonly IndexedSymbol[] {
  return workspace.index().files[relativePath] ?? [];
}

function linkedFileCount(index: KnowledgeIndex): number {
  return Object.values(index.files).filter((symbols) =>
    symbols.some((symbol) => symbol.implements.length > 0),
  ).length;
}

/** Read window of a Read call; no focus when the whole file is read. */
export function readFocus(toolInput: unknown): LineRange[] | undefined {
  const fields = fieldsOf(toolInput);
  const offset = typeof fields.offset === "number" ? fields.offset : undefined;
  const limit = typeof fields.limit === "number" ? fields.limit : undefined;
  if (offset === undefined && limit === undefined) return undefined;
  const start = Math.max(1, offset ?? 1);
  return [{ start, end: limit !== undefined ? start + limit - 1 : start }];
}

function isExplored(state: SessionState, relativePath: string): boolean {
  return state.exploredPaths.has(relativePath);
}

function requirementIds(symbols: readonly IndexedSymbol[]): string[] {
  return implementedRequirementIds(symbols);
}

type Workspace = {
  root: string;
  stateDir: string | undefined;
  index: () => KnowledgeIndex;
  summarize: (entityId: string) => EntitySummary;
  /** Usage telemetry opt-in; gates work done only to describe the call. */
  telemetry: boolean;
  /** Ask the person before an edit changes a firm requirement's code. */
  confirmFirm: boolean;
};

/** `edit` fingerprints the asked edit (see `editFingerprint`). */
type FirmEdit = {
  path: string;
  where: string;
  ids: string[];
  edit: string;
  /** The kb_review_firm_edit input for the touched symbols. */
  reviewInput: string | undefined;
};

/**
 * A fingerprint of one proposed edit: the tool and its whole input. A retry
 * of the same edit has the same fingerprint; any other edit has another.
 */
function editFingerprint(
  toolName: string | undefined,
  toolInput: unknown,
): string {
  return createHash("sha256")
    .update(JSON.stringify([toolName ?? null, toolInput ?? null]))
    .digest("hex");
}

/**
 * The current firm requirements an edit changes that the person has not yet
 * let an edit change this session.
 */
function firmEdit(
  relativePath: string,
  symbols: readonly IndexedSymbol[],
  focus: LineRange[] | undefined,
  wholeFile: boolean,
  state: SessionState,
  workspace: Workspace,
  edit: string,
): FirmEdit | undefined {
  if (!workspace.confirmFirm) return undefined;
  const touched = {
    symbols,
    focus,
    wholeFile,
    absolutePath: path.join(workspace.root, relativePath),
    summarize: workspace.summarize,
    confirmed: state.firmConfirmed,
  };
  const { ids, symbol, targets } = firmRequirementsTouched({
    ...touched,
    // A receipt counts only for the retry of the edit this session asked
    // about: the receipt judged the code before that edit, so another edit
    // of the same symbol, or a later session's edit, is asked again.
    reviewed: firmEditReviewed(workspace.root, relativePath, (id) =>
      state.firmAskedEdit.get(id) === edit
        ? state.firmAskedAt.get(id)
        : undefined,
    ),
  });
  // The requirements a receipt let through: landing this edit must not read
  // as the person's approval of later edits.
  const reviewedIds = firmRequirementsTouched(touched).ids.filter(
    (id) => !ids.includes(id),
  );
  // rationale: only the always-true variant is equivalent (an event naming no
  // requirement changes nothing when applied); tests kill the never-true one
  // by checking a receipt-reviewed requirement is asked about later.
  // Stryker disable next-line ConditionalExpression,EqualityOperator
  if (reviewedIds.length > 0)
    appendSessionEvents(workspace.stateDir, [
      { kind: "firm_reviewed", path: relativePath, ids: reviewedIds },
    ]);
  if (ids.length === 0) return undefined;
  return {
    path: relativePath,
    where: symbol ? `${symbol.title} in ${relativePath}` : relativePath,
    ids,
    edit,
    reviewInput: firmReviewInput(relativePath, targets, workspace.root),
  };
}

/**
 * Warn the agent about the edit: the call goes through with the firm-edit
 * notice as context, and the commit gate (kibi check --staged) is what blocks
 * until each edited symbol has a current keeps receipt. No permission is
 * asked, so a session nobody watches is never stopped here. The PostToolUse
 * of the edit marks the requirements confirmed.
 */
function withFirmConfirmation(
  output: HookOutput,
  firm: FirmEdit,
  workspace: Workspace,
  trace: HookTrace,
): HookOutput {
  appendSessionEvents(workspace.stateDir, [
    {
      kind: "firm_asked",
      path: firm.path,
      ids: firm.ids,
      at: Date.now(),
      edit: firm.edit,
    },
  ]);
  trace.action = "edit_firm_notice";
  trace.requirementIds = firm.ids;
  const describe = (id: string) => workspace.summarize(id);
  const agentContext = [
    output.hookSpecificOutput?.additionalContext,
    firmEditNotice(firm.where, firm.ids.map(describe), firm.reviewInput),
  ]
    .filter((part): part is string => part !== undefined)
    .join("\n\n");
  return {
    hookSpecificOutput: {
      hookEventName: "PreToolUse",
      additionalContext: agentContext,
    },
  };
}

/**
 * Warn the agent about a change of the Kibi level, or a lowered
 * required_evidence: the call goes through with the notice as context, and the
 * commit gate (kibi check --staged) blocks until the person has approved the
 * change at signoff. No permission is asked, so a session nobody watches is
 * never stopped here.
 */
export function guardedChangeWarn(
  output: HookOutput,
  change: GuardedChange,
  trace: HookTrace,
): HookOutput {
  trace.action =
    change.kind === "level"
      ? "level_change_notice"
      : "evidence_lowering_notice";
  if (change.kind === "evidence") trace.requirementIds = [change.requirementId];
  const hookSpecificOutput = output.hookSpecificOutput;
  const agentContext = [
    hookSpecificOutput?.additionalContext,
    guardedChangeNotice(change),
  ]
    .filter((part): part is string => part !== undefined)
    .join("\n\n");
  return {
    ...output,
    hookSpecificOutput: {
      ...hookSpecificOutput,
      hookEventName: "PreToolUse",
      additionalContext: agentContext,
    },
  };
}

/** The guarded change a PreToolUse call makes, if it makes one. */
function guardedChangeOfCall(
  input: HookInput,
  workspace: Workspace,
): GuardedChange | undefined {
  const toolName = input.toolName;
  if (isKibiMcpToolName(toolName))
    return guardedChangeOf({
      workspaceRoot: workspace.root,
      toolName,
      toolInput: input.toolInput,
    });
  if (toolName === "Bash")
    return guardedChangeOfShellCommand(
      workspace.root,
      bashCommand(input.toolInput),
      input.cwd ?? workspace.root,
    );
  if (!editTools.has(toolName)) return undefined;
  for (const target of editTargets(input, workspace)) {
    const change = guardedChangeOf({
      workspaceRoot: workspace.root,
      toolName,
      toolInput: input.toolInput,
      relativePath: target.relative,
    });
    if (change) return change;
  }
  return undefined;
}

function preToolUse(
  input: HookInput,
  workspace: Workspace,
  trace: HookTrace = {},
): HookOutput {
  const refusal = pullRequestRefusal(
    workspace.root,
    input.toolName,
    input.toolInput,
  );
  if (refusal !== undefined) {
    trace.action = "pull_request_refused";
    return {
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: refusal,
      },
    };
  }
  const output = preToolUseFlow(input, workspace, trace);
  const change = guardedChangeOfCall(input, workspace);
  return change ? guardedChangeWarn(output, change, trace) : output;
}

function preToolUseFlow(
  input: HookInput,
  workspace: Workspace,
  trace: HookTrace,
): HookOutput {
  const toolName = input.toolName;
  // Name the session's workspace on a Kibi MCP call that carries none, so
  // the MCP launcher answers from it, even after the session moves into a
  // git worktree. A call that names its own workspace passes through.
  if (isKibiMcpToolName(toolName)) {
    const stamped = stampKibiWorkspace(
      toolName,
      input.toolInput,
      workspace.root,
    );
    return stamped === undefined
      ? {}
      : {
          hookSpecificOutput: {
            hookEventName: "PreToolUse",
            updatedInput: stamped,
          },
        };
  }
  const state = loadSessionState(workspace.stateDir);
  trace.kbUsedBefore = state.kbUsed;
  const events: SessionEvent[] = [];
  const emit = (text: string, action: string): HookOutput => {
    trace.action = action;
    appendSessionEvents(workspace.stateDir, events);
    return context("PreToolUse", text);
  };

  if (toolName === "Bash") {
    return bashPreToolUse(input, workspace, state, trace);
  }

  if (searchTools.has(toolName)) {
    trace.action = "search_silent";
    const rows =
      toolName === "Grep"
        ? grepToolRows(input, state, workspace, trace, events)
        : undefined;
    if (rows) {
      spendSearchTip(events);
      return emit(rows, "read_snippet");
    }
    if (state.kbUsed || state.notices.has("search-tip")) return {};
    const linked = linkedFileCount(workspace.index());
    if (linked === 0) return {};
    events.push({ kind: "notice", name: "search-tip" });
    return emit(searchTip(linked), "search_tip");
  }

  if (!readTools.has(toolName) && !editTools.has(toolName)) return {};

  // A patch names several files; each gets what an edit of it alone would.
  const texts = editTargets(input, workspace).flatMap((target) => {
    const output = fileCall(
      input,
      workspace,
      state,
      trace,
      events,
      emit,
      target,
    );
    // Each file's events are journalled by its own call, or dropped with it.
    events.length = 0;
    return output.hookSpecificOutput?.additionalContext ?? [];
  });
  return texts.length > 0 ? context("PreToolUse", texts.join("\n\n")) : {};
}

/** Context before a read or an edit of one file. */
function fileCall(
  input: HookInput,
  workspace: Workspace,
  state: SessionState,
  trace: HookTrace,
  events: SessionEvent[],
  emit: (text: string, action: string) => HookOutput,
  target: NonNullable<ReturnType<typeof toWorkspacePath>>,
): HookOutput {
  const toolName = input.toolName;
  const isRead = readTools.has(toolName);
  const kind = classifyPath(target.relative);
  trace.path = target.relative;
  trace.pathKind = kind;

  if (kind === "kb") {
    trace.action = "kb_direct_silent";
    if (state.notices.has("kb-direct")) return {};
    events.push({ kind: "notice", name: "kb-direct" });
    return emit(DIRECT_KB_ACCESS_NOTE, "kb_direct_note");
  }
  if (kind === "other") return {};

  const relativePath = target.relative;
  const symbols = symbolsFor(workspace, relativePath);
  trace.requirementIds = requirementIds(symbols);

  if (isRead) {
    trace.action = "read_silent";
    const focus = readFocus(input.toolInput);
    const rows = requirementRows(
      [
        {
          absolute: target.absolute,
          directory: false,
          ...(focus ? { focus } : {}),
        },
      ],
      state,
      workspace,
      trace,
      events,
    );
    if (!rows) return {};
    return emit(rows, "read_snippet");
  }

  trace.action = "edit_silent";

  // Edit-like tools.
  // A Write replaces the whole file and a notebook edit names no text, so
  // only replacements and patches focus on the lines they change.
  const focus =
    toolName === "Edit" || toolName === "MultiEdit" || toolName === "ApplyPatch"
      ? editFocus(
          target.absolute,
          input.toolInput,
          // The base resolves the paths of a patch envelope.
          input.cwd ?? workspace.root,
        )
      : undefined;
  // Deleting `implements` comments Kibi no longer reads keeps every
  // requirement, so it is never put to the person.
  const firm = removesOnlyDeadImplementsComments(
    target.absolute,
    input.toolInput,
    // The base resolves the paths of a patch envelope.
    input.cwd ?? workspace.root,
  )
    ? undefined
    : firmEdit(
        relativePath,
        symbols,
        focus,
        toolName === "Write",
        state,
        workspace,
        editOf(input, relativePath),
      );
  const output = editPreToolUse(
    relativePath,
    kind,
    symbols,
    focus,
    state,
    workspace,
    events,
    emit,
  );
  return firm ? withFirmConfirmation(output, firm, workspace, trace) : output;
}

/** Context before an Edit, MultiEdit, Write or NotebookEdit of a source or test file. */
function editPreToolUse(
  relativePath: string,
  kind: string,
  symbols: readonly IndexedSymbol[],
  focus: LineRange[] | undefined,
  state: SessionState,
  workspace: Workspace,
  events: SessionEvent[],
  emit: (text: string, action: string) => HookOutput,
): HookOutput {
  if (state.shownEdit.has(relativePath)) {
    // Only a symbol not yet announced for this file is new information.
    const symbol = focusedSymbols(symbols, focus)[0];
    if (!symbol || symbol.implements.length === 0) return {};
    const key = `${relativePath}#${symbol.id}`;
    if (state.shownEdit.has(key)) return {};
    // The focused symbol exists, so the update always has text.
    const update = focusUpdate(relativePath, symbols, focus) as string;
    events.push({ kind: "shown", surface: "edit", path: key });
    return emit(update, "edit_focus_update");
  }

  // Code that imports this file may hold firm requirements the file itself
  // never names; they are said once, with the file's first edit context.
  const slots = {
    stateDir: workspace.stateDir,
    sessionKey: `context-${state.contextResets}`,
  };
  const note = downstreamEditNote({
    relativePath,
    summarize: workspace.summarize,
    workspaceRoot: workspace.root,
    files: workspace.index().files,
    focus,
    ...slots,
  });
  const say = (text: string, action: string) =>
    emit(withDownstreamNote(text, note, slots), action);

  const alreadyKnown =
    state.shownRead.has(relativePath) || isExplored(state, relativePath);
  const focusSymbol = focusedSymbols(symbols, focus)[0];
  if (focusSymbol) {
    events.push({
      kind: "shown",
      surface: "edit",
      path: `${relativePath}#${focusSymbol.id}`,
    });
  }
  events.push({ kind: "shown", surface: "edit", path: relativePath });

  const snippetInput = {
    relativePath,
    symbols,
    surface: "edit",
    focus,
    summarize: workspace.summarize,
    maxChars: snippetBudgetWith(note),
  } as const;
  if (alreadyKnown) {
    // The read snippet already described the file (requirements, symbols,
    // tests, next layer); the first edit still has to say what must stay
    // true and name the impact check, which the read never showed.
    const update = editKnowledgeUpdate(snippetInput);
    if (update) return say(update, "edit_update_snippet");
    const alone =
      note && claimDownstreamNote(note, slots) ? note.text : undefined;
    if (alone) return emit(alone, "edit_downstream_note");
    appendSessionEvents(workspace.stateDir, events);
    return {};
  }

  const snippet = fileKnowledgeSnippet(snippetInput);
  if (snippet) return say(snippet, "edit_snippet");

  if (kind === "source") {
    const index = workspace.index();
    // A manifest the scanner could not read, in whole or for this file (the
    // coordinate artifact binds a symbol here but no record was indexed), is
    // not evidence that nothing is linked; say so once per session instead.
    const unread =
      index.manifest === "unreadable" ||
      (index.coordinateFiles.includes(relativePath) &&
        !index.unlinkedFiles.includes(relativePath));
    if (!unread) {
      return say(
        unownedSourceNote(
          relativePath,
          requirementCandidatesForPath(
            workspace.root,
            relativePath,
            undefined,
            state.requestWords,
          ),
        ),
        "edit_unowned_note",
      );
    }
    if (!state.notices.has("manifest-unreadable")) {
      events.push({ kind: "notice", name: "manifest-unreadable" });
      return say(unreadableManifestNote(relativePath), "edit_manifest_note");
    }
  }
  const alone =
    note && claimDownstreamNote(note, slots) ? note.text : undefined;
  if (alone) return emit(alone, "edit_downstream_note");
  appendSessionEvents(workspace.stateDir, events);
  return {};
}

/**
 * Marks the one-time search tip as spent once a search has shown rows,
 * since the rows already say the code is governed.
 */
export function spendSearchTip(events: SessionEvent[]): void {
  events.push({ kind: "notice", name: "search-tip" });
}

/**
 * Requirement rows for the code a read or search puts in view (see
 * kibi-agent-core/read-context), each requirement once per session, counting
 * those a Kibi tool result already showed; the files they describe are
 * marked as read.
 */
export function requirementRows(
  reads: readonly ShellRead[],
  state: SessionState,
  workspace: Workspace,
  trace: HookTrace,
  events: SessionEvent[],
  admits?: (relativePath: string) => boolean,
): string | undefined {
  const rows = hookReadRows(reads, {
    workspaceRoot: workspace.root,
    files: workspace.index().files,
    isSource: (relativePath) => classifyPath(relativePath) === "source",
    admits,
    summarize: workspace.summarize,
    stateDir: workspace.stateDir,
    sessionKey: `context-${state.contextResets}`,
    shownIds: state.exploredIds,
    // An edit snippet already named the requirements of its file.
    shownPaths: new Set([...state.exploredPaths, ...state.shownEdit]),
  });
  if (!rows) return undefined;
  for (const shown of rows.paths)
    events.push({ kind: "shown", surface: "read", path: shown });
  trace.path = rows.paths[0] as string;
  trace.pathKind = "source";
  trace.requirementIds = rows.ids;
  return rows.text;
}

/** The Grep tool's search (ripgrep syntax), limited by its glob. */
function grepToolRows(
  input: HookInput,
  state: SessionState,
  workspace: Workspace,
  trace: HookTrace,
  events: SessionEvent[],
): string | undefined {
  const fields = fieldsOf(input.toolInput);
  const read = searchToolRead({
    pattern: fields.pattern,
    path: fields.path,
    cwd: input.cwd ?? workspace.root,
    ignoreCase: fields["-i"] === true,
  });
  if (!read) return undefined;
  const glob = typeof fields.glob === "string" ? fields.glob : undefined;
  return requirementRows(
    [read],
    state,
    workspace,
    trace,
    events,
    glob ? globFilter(glob) : undefined,
  );
}

/**
 * A shell command reads and writes files without the Read and Edit tools.
 * Before it runs, the first linked file it names gets the read snippet, or,
 * when the command writes that file in place (`sed -i`, `perl -i`, `>`,
 * `>>`, `tee`), the edit snippet with what must stay true, as an Edit call
 * would; a command that reads `.kb/` directly or searches the tree gets the
 * notes the Read, Grep and Glob tools would. The start time is recorded so
 * the PostToolUse hook can attribute the files the command changed.
 */
function bashPreToolUse(
  input: HookInput,
  workspace: Workspace,
  state: SessionState,
  trace: HookTrace,
): HookOutput {
  const events: SessionEvent[] = [{ kind: "command_started", at: Date.now() }];
  const command = bashCommand(input.toolInput);
  const emit = (text: string, action: string): HookOutput => {
    trace.action = action;
    appendSessionEvents(workspace.stateDir, events);
    return context("PreToolUse", text);
  };
  const cwd = input.cwd ?? workspace.root;
  const edited = new Set(commandEditPaths(command, cwd));
  const firm = [...edited]
    .map((absolute) => {
      const target = toWorkspacePath(workspace.root, absolute, input.cwd);
      if (!target || classifyPath(target.relative) !== "source") return;
      const symbols = symbolsFor(workspace, target.relative);
      return firmEdit(
        target.relative,
        symbols,
        undefined,
        true,
        state,
        workspace,
        editFingerprint("Bash", command),
      );
    })
    .find((candidate) => candidate !== undefined);
  const output = bashContext(
    input,
    workspace,
    state,
    trace,
    command,
    edited,
    events,
    emit,
  );
  return firm ? withFirmConfirmation(output, firm, workspace, trace) : output;
}

function bashContext(
  input: HookInput,
  workspace: Workspace,
  state: SessionState,
  trace: HookTrace,
  command: string,
  edited: ReadonlySet<string>,
  events: SessionEvent[],
  emit: (text: string, action: string) => HookOutput,
): HookOutput {
  let namesKb = false;
  const cwd = input.cwd ?? workspace.root;
  const reads = commandReadViews(command, cwd);
  const inspected = new Set<string>([
    ...edited,
    ...reads.filter((r) => !r.directory).map((r) => r.absolute),
  ]);
  for (const absolute of inspected) {
    const target = toWorkspacePath(workspace.root, absolute, input.cwd);
    if (!target) continue;
    const kind = classifyPath(target.relative);
    if (kind === "kb") namesKb = true;
    if (kind === "kb" || kind === "other") continue;
    const symbols = symbolsFor(workspace, target.relative);
    if (edited.has(absolute)) {
      // An in-place write is an edit: say what must stay true before it
      // runs. A file with no linked symbol is left to PostToolUse, which
      // sees whether the command changed it.
      if (state.shownEdit.has(target.relative)) continue;
      const alreadyKnown =
        state.shownRead.has(target.relative) ||
        isExplored(state, target.relative);
      const snippetInput = {
        relativePath: target.relative,
        symbols,
        surface: "edit",
        summarize: workspace.summarize,
      } as const;
      const note = alreadyKnown
        ? editKnowledgeUpdate(snippetInput)
        : fileKnowledgeSnippet(snippetInput);
      if (!note) continue;
      trace.path = target.relative;
      trace.pathKind = kind;
      trace.requirementIds = requirementIds(symbols);
      events.push({ kind: "shown", surface: "edit", path: target.relative });
      return emit(note, alreadyKnown ? "edit_update_snippet" : "edit_snippet");
    }
  }
  // Every linked file the command reads or searches, in one block.
  const rows = requirementRows(
    reads.filter(({ absolute }) => !edited.has(absolute)),
    state,
    workspace,
    trace,
    events,
  );
  if (rows) {
    if (isSearchCommand(command)) spendSearchTip(events);
    return emit(rows, "read_snippet");
  }
  if (namesKb && !state.notices.has("kb-direct")) {
    events.push({ kind: "notice", name: "kb-direct" });
    return emit(DIRECT_KB_ACCESS_NOTE, "kb_direct_note");
  }
  if (
    isSearchCommand(command) &&
    !state.kbUsed &&
    !state.notices.has("search-tip")
  ) {
    const linked = linkedFileCount(workspace.index());
    if (linked > 0) {
      events.push({ kind: "notice", name: "search-tip" });
      return emit(searchTip(linked), "search_tip");
    }
  }
  appendSessionEvents(workspace.stateDir, events);
  return {};
}

/**
 * Files the finished shell command changed are tracked like Edit-tool edits
 * (pending impact check, telemetry), and the first one this session has not
 * yet seen an edit note for gets it: the edit snippet for a linked file, the
 * discovery note for a source file no requirement owns.
 */
function bashChanges(
  workspace: Workspace,
  events: SessionEvent[],
  trace: HookTrace,
  edit: string,
): string | undefined {
  const state = loadSessionState(workspace.stateDir);
  // rationale: without a recorded start the mtime check compares with NaN
  // and matches no file; the early return only skips running git.
  // Stryker disable next-line ConditionalExpression
  if (state.commandStartedAt === undefined) return undefined;
  let note: string | undefined;
  for (const relative of filesChangedSince(
    workspace.root,
    state.commandStartedAt,
  )) {
    const pathKind = classifyPath(relative);
    if (pathKind === "kb" || pathKind === "other") continue;
    events.push({ kind: "edited", path: relative, pathKind, edit });
    const symbols = symbolsFor(workspace, relative);
    const owners = requirementIds(symbols);
    if (trace.action === undefined && owners.length > 0) {
      trace.action = "edited";
      trace.kbUsedBefore = state.kbUsed;
      trace.path = relative;
      trace.pathKind = pathKind;
      trace.requirementIds = owners;
    }
    if (note !== undefined || state.shownEdit.has(relative)) continue;
    const alreadyKnown =
      state.shownRead.has(relative) || isExplored(state, relative);
    const snippetInput = {
      relativePath: relative,
      symbols,
      surface: "edit",
      summarize: workspace.summarize,
    } as const;
    const snippet = alreadyKnown
      ? editKnowledgeUpdate(snippetInput)
      : fileKnowledgeSnippet(snippetInput);
    if (snippet) {
      note = snippet;
    } else if (
      // Both snippets have text for any file a requirement owns, so the
      // file is unowned here.
      pathKind === "source" &&
      workspace.index().manifest !== "unreadable"
    ) {
      note = unownedSourceNote(
        relative,
        requirementCandidatesForPath(
          workspace.root,
          relative,
          undefined,
          state.requestWords,
        ),
      );
    }
    if (note !== undefined) {
      events.push({ kind: "shown", surface: "edit", path: relative });
    }
  }
  return note;
}

/**
 * The rule capture template, once per session, when these events change
 * source in a session whose prompt read as a rule and nothing is recorded yet.
 */
function captureTemplateNote(
  workspace: Workspace,
  events: SessionEvent[],
): string | undefined {
  // Only edited events carry a pathKind and only kb events an operation.
  const field = (event: SessionEvent, name: "pathKind" | "effect") =>
    (event as Partial<Record<typeof name, string>>)[name];
  if (
    !events.some((event) => field(event, "pathKind") === "source") ||
    events.some((event) => field(event, "effect") === "writes-requirement")
  )
    return undefined;
  const state = loadSessionState(workspace.stateDir);
  if (
    state.rulePhrase === undefined ||
    state.kbRecorded ||
    state.notices.has("capture-template")
  )
    return undefined;
  events.push({ kind: "notice", name: "capture-template" });
  return ruleCaptureTemplate(state.rulePhrase, state.ruleReason);
}

function recordKbUsage(
  usage: KbUsage,
  workspace: Workspace,
  events: SessionEvent[],
): void {
  const paths = usage.paths
    .map(
      (candidate) =>
        // kb_* source paths are repo-relative by contract.
        toWorkspacePath(workspace.root, candidate, workspace.root)?.relative,
    )
    .filter((candidate): candidate is string => candidate !== undefined);
  events.push({
    kind: "kb",
    operation: usage.operation,
    effect: usage.effect,
    paths,
    ids: usage.ids,
  });
  if (usage.check) {
    events.push({ kind: "checked", paths, all: usage.checkAll });
  }
}

function postToolUse(
  input: HookInput,
  workspace: Workspace,
  trace: HookTrace = {},
): HookOutput {
  const toolName = input.toolName;
  const events: SessionEvent[] = [];
  // Replaying the journal is only needed to describe the call for telemetry.
  const kbUsedBefore = (): boolean | undefined =>
    workspace.telemetry
      ? loadSessionState(workspace.stateDir).kbUsed
      : undefined;
  const recordUsage = (usage: KbUsage): void => {
    trace.kbUsedBefore = kbUsedBefore();
    trace.action = "kb_usage";
    trace.kbOperation = usage.operation;
    recordKbUsage(usage, workspace, events);
  };

  if (editTools.has(toolName)) {
    for (const target of editTargets(input, workspace)) {
      const pathKind = classifyPath(target.relative);
      events.push({
        kind: "edited",
        path: target.relative,
        pathKind,
        edit: editOf(input, target.relative),
      });
      if (pathKind !== "other") {
        trace.kbUsedBefore = kbUsedBefore();
        trace.action = "edited";
        trace.path = target.relative;
        trace.pathKind = pathKind;
        // Which requirements the edited file implements is what tells the
        // acceptance report whether this edit needed a lookup first.
        if (workspace.telemetry && pathKind !== "kb") {
          trace.requirementIds = requirementIds(
            symbolsFor(workspace, target.relative),
          );
        }
      }
    }
  } else if (toolName === "Bash") {
    const command = bashCommand(input.toolInput);
    const usage = extractCliKbUsage(command);
    if (usage) recordUsage(usage);
    // A requirement written through the CLI asks for a signoff view too.
    if (isRequirementUpsert({ command })) {
      markDecisionFlag(
        { stateDir: workspace.stateDir, sessionId: input.sessionId },
        "requirement-recorded",
      );
    }
    const changed = bashChanges(
      workspace,
      events,
      trace,
      editFingerprint("Bash", command),
    );
    // A shell edit that already has a note keeps the context within budget:
    // the template waits for the next source edit.
    const note = changed ?? captureTemplateNote(workspace, events);
    if (isVerifiedGitCommit(command) && hasKibiPreCommitGate(workspace.root)) {
      events.push({ kind: "checked", paths: [], all: true });
    }
    appendSessionEvents(workspace.stateDir, events);
    return note ? context("PostToolUse", note) : {};
  } else {
    const usage = extractMcpKbUsage(toolName, input.toolInput);
    if (usage) recordUsage(usage);
    if (
      usage?.effect === "writes-requirement" &&
      isRequirementUpsert(input.toolInput)
    ) {
      markDecisionFlag(
        { stateDir: workspace.stateDir, sessionId: input.sessionId },
        "requirement-recorded",
      );
    }
  }

  const template = captureTemplateNote(workspace, events);
  appendSessionEvents(workspace.stateDir, events);
  return template ? context("PostToolUse", template) : {};
}

function stop(
  input: HookInput,
  workspace: Workspace,
  trace: HookTrace = {},
): HookOutput {
  // One continuation per stop: never re-prompt while a Stop hook already did.
  if (input.stopHookActive) return {};
  const state = loadSessionState(workspace.stateDir);
  const unreminded = state.pendingSource.filter(
    (pending) => !state.reminded.has(pending),
  );
  // What only the person can decide is said first, ahead of every reminder.
  const session = { stateDir: workspace.stateDir, sessionId: input.sessionId };
  // Source changed and nothing was recorded: ask once whether the session
  // held a decision worth keeping, before the context that holds it is gone.
  const capture =
    state.sourceEdited &&
    !state.kbRecorded &&
    !state.notices.has("capture-stop");
  // Requirements were written and the person has not seen a signoff view:
  // ask once for `kibi signoff` before the work is reported done.
  const signoff = capture
    ? undefined
    : claimStopDecisionNote(session, workspace.root);

  const events: SessionEvent[] = [];
  const parts: string[] = [];
  if (capture) {
    events.push({ kind: "notice", name: "capture-stop" });
    parts.push(captureReminder(state.rulePhrase));
  }
  if (signoff) parts.push(signoff);
  if (unreminded.length > 0) {
    // Only the files the reminder names; the rest are reminded next time.
    events.push({
      kind: "reminded",
      paths: unreminded.slice(0, MAX_REMINDER_PATHS),
    });
    parts.push(stopReminder(unreminded));
  }
  // What only the person can decide is said first.
  const waiting = claimWaitingNote(session, workspace.root, parts.length > 0);
  if (waiting !== undefined) parts.unshift(waiting);
  if (parts.length === 0) return {};
  appendSessionEvents(workspace.stateDir, events);
  trace.action = capture
    ? "stop_capture_reminder"
    : signoff || waiting
      ? "stop_signoff_reminder"
      : "stop_reminder";
  trace.kbUsedBefore = state.kbUsed;
  const reminder = parts.join("\n");
  // A host that names no tool calls is given the reminder the one way it is
  // sure to show: as the reason to continue. The stop_hook_active guard above
  // keeps that to once.
  return state.unnamedCalls
    ? { decision: "block", reason: reminder }
    : context("Stop", reminder);
}

/**
 * For a host that names no tool calls (see HookInput.callId), what a
 * PreToolUse says may never reach the model, so it is kept and said again by
 * the next PostToolUse. Snippets stay once per session: the pre-tool flow has
 * already counted them as shown.
 */
export function relayPreToolContext(
  input: HookInput,
  workspace: Workspace,
  output: HookOutput,
): HookOutput {
  const event = input.event;
  if (
    input.callId !== undefined ||
    (event !== "PreToolUse" && event !== "PostToolUse")
  )
    return output;
  const state = loadSessionState(workspace.stateDir);
  const events: SessionEvent[] = state.unnamedCalls
    ? []
    : [{ kind: "unnamed_call" }];
  const own = output.hookSpecificOutput?.additionalContext;
  let relayed = output;
  if (event === "PreToolUse") {
    if (own !== undefined) events.push({ kind: "held", text: own });
  } else if (state.held.length > 0) {
    events.push({ kind: "held_said" });
    relayed = context(
      "PostToolUse",
      [...state.held, ...(own === undefined ? [] : [own])].join("\n\n"),
    );
  }
  appendSessionEvents(workspace.stateDir, events);
  return relayed;
}

/**
 * Remember the request's topic words (for unlinked-file candidates) and,
 * when it reads as a rule or decision, say while the work is still ahead that
 * recording it is part of the change.
 */
function userPromptSubmit(
  input: HookInput,
  workspace: Workspace,
  trace: HookTrace,
): HookOutput {
  const prompt = input.prompt ?? "";
  const rule = statedRule(prompt, workspace.root);
  const reason = statedReason(prompt, workspace.root);
  // A session without an id idle for long has ended; this prompt starts anew.
  startDecisionSession(
    { stateDir: workspace.stateDir, sessionId: input.sessionId },
    "prompt",
    { hostFiles: sessionJournal(workspace.stateDir) },
  );
  appendSessionEvents(workspace.stateDir, [
    {
      kind: "prompt",
      words: requestTopicWords(prompt),
      rule: rule !== undefined,
      phrase: rule ?? "",
      reason,
    },
  ]);
  if (rule === undefined) {
    trace.action = "prompt_silent";
    return {};
  }
  trace.action = "prompt_rule_note";
  return context("UserPromptSubmit", rulePromptNote(rule, reason));
}

export async function runHook(
  rawInput: unknown,
  environment: HookEnvironment = {},
): Promise<HookOutput> {
  const startedAt = new Date();
  const input = parseHookInput(rawInput);
  // Reads and searches have a PostToolUse only to relay held context, which a
  // host that names its calls never needs.
  if (
    input.event === "PostToolUse" &&
    input.callId !== undefined &&
    (readTools.has(input.toolName) || searchTools.has(input.toolName))
  )
    return {};
  // Without session memory every read would repeat its snippet, so hosts that
  // predate CLAUDE_PLUGIN_DATA fall back to a per-user temp directory.
  const pluginData =
    environment.pluginData ??
    process.env.CLAUDE_PLUGIN_DATA ??
    path.join(os.tmpdir(), `kibi-claude-${process.getuid?.() ?? "user"}`);
  const projectDir = environment.projectDir ?? process.env.CLAUDE_PROJECT_DIR;

  // Workspaces that never adopted Kibi stay silent: no output, no state.
  const resolved = resolveKibiWorkspace(
    input.cwd ?? projectDir ?? process.cwd(),
  );
  if (!resolved.optedIn) return {};

  const dataDir = workspaceDataDir(pluginData, resolved.root);
  // A KB a newer Kibi wrote may hold records this build would misread: say to
  // upgrade at the start of the session, and build nothing from it.
  const gate = kbSchemaHookGate(
    resolved.root,
    input.event === "SessionStart"
      ? "session-start"
      : input.event === "UserPromptSubmit"
        ? "prompt"
        : // rationale: the gate answers every event but the session start and
          // the first prompt alike, so any other label is the same as "other".
          // Stryker disable next-line StringLiteral
          "other",
    sessionDir(dataDir, input.sessionId),
  );
  if (gate.refused) {
    return gate.notice === null
      ? {}
      : context(input.event as ContextEvent, gate.notice);
  }
  let index: KnowledgeIndex | undefined;
  const workspace: Workspace = {
    root: resolved.root,
    stateDir: sessionDir(dataDir, input.sessionId),
    index: () => {
      index ??= loadKnowledgeIndex(resolved.root, dataDir);
      return index;
    },
    telemetry: hookTelemetryEnabled(environment.env),
    confirmFirm: confirmFirmEdits(environment.env ?? process.env),
    summarize: createEntitySummarizer(resolved.root),
  };

  const trace: HookTrace = {};
  const output = relayPreToolContext(
    input,
    workspace,
    dispatchHook(input, workspace, trace),
  );
  appendHookUsage(
    {
      workspaceRoot: resolved.root,
      event: input.event,
      sessionId: input.sessionId,
      hostTool: input.toolName,
      trace,
      startedAt,
    },
    environment.env,
  );
  await flushHookTelemetry(
    {
      event: input.event,
      workspaceRoot: resolved.root,
      sessionId: input.sessionId,
    },
    environment.env,
  );
  return output;
}

function dispatchHook(
  input: HookInput,
  workspace: Workspace,
  trace: HookTrace,
): HookOutput {
  switch (input.event) {
    case "SessionStart": {
      trace.action = "session_start";
      // Sessions without an id share one directory: a new one (not a resume
      // or compact of the last) starts without the earlier one's state.
      startDecisionSession(
        { stateDir: workspace.stateDir, sessionId: input.sessionId },
        input.source === "resume" || input.source === "compact"
          ? "resume"
          : "startup",
        { hostFiles: sessionJournal(workspace.stateDir) },
      );
      // A compact or clear drops the conversation context, so the snippets
      // this session already showed are gone from the model's view and may be
      // shown again; a resume restores the transcript and keeps them.
      if (input.source === "compact" || input.source === "clear") {
        appendSessionEvents(workspace.stateDir, [{ kind: "context_reset" }]);
      }
      return context(
        "SessionStart",
        [
          sessionStartContext(linkedFileCount(workspace.index())),
          checkoutSessionNote(workspace.root),
          pluginOfferSessionNote(workspace.root),
        ]
          .filter((line): line is string => line !== null)
          .join("\n"),
      );
    }
    case "UserPromptSubmit":
      return userPromptSubmit(input, workspace, trace);
    case "PreToolUse": {
      const output = preToolUse(input, workspace, trace);
      // A Kibi skill loaded through the Skill tool or a read of its SKILL.md.
      if (trace.action === undefined) {
        Object.assign(trace, skillLoadTrace(input.toolName, input.toolInput));
      }
      return output;
    }
    case "PostToolUse":
      return postToolUse(input, workspace, trace);
    case "Stop":
      return stop(input, workspace, trace);
    default:
      return {};
  }
}

export async function main(): Promise<void> {
  recordRoute("hook", "claude");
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

/**
 * Hooks are advisory: any failure is reported on stderr (visible in Claude
 * Code's debug output) and the tool call proceeds without added context.
 */
export async function runHookCli(): Promise<void> {
  try {
    await main();
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`kibi-claude hook error: ${message}\n`);
    process.stdout.write("{}\n");
  }
}

/** Run the hook when this module is the process entry point. */
export async function runHookCliIfMain(
  isMain = isInvokedAsCli(process.argv[1], import.meta.url),
  start: () => Promise<void> = runHookCli,
): Promise<void> {
  if (isMain) await start();
}

void runHookCliIfMain();
