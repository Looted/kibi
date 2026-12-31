import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";
import { pullRequestRefusal } from "@getkibi/agent-core/assumptions";

import {
  type ShellRead,
  shellToolCommand,
  shellToolEditPaths,
  shellToolReadViews,
} from "@getkibi/agent-core/bash-command";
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
import { hostKbEffect } from "@getkibi/agent-core/kb-mcp-tools";
import { loadKnowledgeIndex } from "@getkibi/agent-core/knowledge-index";
import {
  type GuardedChange,
  guardedChangeNotice,
  guardedChangeOf,
  guardedChangeOfShellCommand,
} from "@getkibi/agent-core/level-guard";
import {
  canonicalizeWorkspacePath,
  classifyPath,
  extractEditedPaths,
  isSourceImpactRelevantPath,
} from "@getkibi/agent-core/path-policy";
import {
  globFilter,
  hookReadRows,
  searchToolRead,
} from "@getkibi/agent-core/read-context";
import {
  createEntitySummarizer,
  downstreamEditText,
  editFocus,
} from "@getkibi/agent-core/snippets";

import { stateKeyPath } from "@getkibi/agent-core/session-state-store";
import { kibiToolName } from "./smart-enforcement-events.js";

/**
 * The decision hooks every other host runs, for OpenCode: a prompt that
 * states a rule is noted and its capture template follows the first source
 * edit, an edit of code that implements a firm requirement is stopped once so
 * the agent asks the person first, and a session that changed source and
 * recorded nothing is asked, when it goes idle, to record the decision.
 */

/** OpenCode's file-writing tools; the shell is read for in-place edits. */
const EDIT_TOOLS = new Set([
  "edit",
  "write",
  "patch",
  "apply_patch",
  "multiedit",
]);

/** A session's key in markers and rows; calls with no session id share one. */
// rationale: the key only has to be one stable string for a missing session id; which string is not observable.
// Stryker disable next-line StringLiteral
const sessionKeyOf = (sessionId: string | undefined): string => sessionId ?? "";

export type DecisionHookOptions = {
  /** The Kibi workspace root (the plugin's worktree). */
  readonly workspaceRoot: string;
  /** Where session markers live; defaults to a per-user temp directory. */
  readonly stateRoot?: string;
  readonly env?: NodeJS.ProcessEnv;
  /** Sends a follow-up message into the session (continues the turn). */
  readonly prompt?: (sessionId: string, text: string) => Promise<void>;
};

export type DecisionHooks = {
  chatMessage(sessionId: string | undefined, parts: unknown): void;
  /** Throws the firm-edit notice to stop an edit once; otherwise returns. A guarded change only queues its notice for the call's output. */
  beforeTool(
    tool: string | undefined,
    sessionId: string | undefined,
    args: unknown,
  ): void;
  /** Context to append to the tool's output, if any. */
  afterTool(
    tool: string | undefined,
    sessionId: string | undefined,
    args: unknown,
  ): string | undefined;
  sessionIdle(sessionId: string | undefined): Promise<void>;
};

/** Per-workspace marker directory, keyed by the resolved workspace root. */
export function decisionStateDir(
  workspaceRoot: string,
  stateRoot?: string,
): string {
  const root =
    stateRoot ??
    path.join(os.tmpdir(), `kibi-opencode-${process.getuid?.() ?? "user"}`);
  const key = createHash("sha256")
    .update(stateKeyPath(path.resolve(workspaceRoot)))
    .digest("hex");
  return path.join(root, "decisions", key);
}

/**
 * The notice for a tool call that changes the Kibi level or lowers a
 * requirement's required_evidence, the first time the session makes that
 * change; undefined for any other call and for the same change made again.
 * The call is not stopped: the commit gate holds the change until the person
 * approves it at signoff. `warned` holds the changes already noticed, per
 * session.
 */
export function guardedChangeWarning(
  workspaceRoot: string,
  warned: Set<string>,
  tool: string,
  sessionId: string | undefined,
  args: unknown,
): string | undefined {
  const kbTool = kibiToolName(tool);
  const shellCommand = shellToolCommand(tool, args);
  let change: GuardedChange | undefined;
  if (kbTool !== undefined)
    change = guardedChangeOf({
      workspaceRoot,
      toolName: kbTool,
      toolInput: args,
    });
  else if (shellCommand !== undefined)
    change = guardedChangeOfShellCommand(
      workspaceRoot,
      shellCommand,
      workspaceRoot,
    );
  else
    for (const relativePath of editedRelativePaths(workspaceRoot, tool, args)) {
      change = guardedChangeOf({
        workspaceRoot,
        toolName: tool,
        toolInput: args,
        relativePath,
      });
      if (change) break;
    }
  if (change === undefined) return undefined;
  const key = JSON.stringify([sessionKeyOf(sessionId), change]);
  if (warned.has(key)) return undefined;
  warned.add(key);
  return guardedChangeNotice(change);
}

/** The text of a user message's text parts, joined. */
export function messageText(parts: unknown): string {
  if (!Array.isArray(parts)) return "";
  return parts
    .filter(
      (part): part is { type: string; text: string; synthetic?: boolean } =>
        (part as { type?: unknown } | null | undefined)?.type === "text" &&
        typeof (part as { text?: unknown }).text === "string" &&
        (part as { synthetic?: unknown }).synthetic !== true,
    )
    .map((part) => part.text)
    .join("\n");
}

function editedRelativePaths(
  workspaceRoot: string,
  tool: string,
  args: unknown,
): string[] {
  const raw = EDIT_TOOLS.has(tool)
    ? extractEditedPaths(args)
    : shellToolEditPaths(tool, args, workspaceRoot);
  return [
    ...new Set(
      raw
        .map(
          (rawPath) =>
            canonicalizeWorkspacePath(workspaceRoot, {
              eventCwd: workspaceRoot,
              rawPath,
            })?.workspaceRelative,
        )
        .filter((relative): relative is string => relative !== undefined),
    ),
  ];
}

/** OpenCode's read tool reads 2000 lines from its offset unless limited. */
const READ_TOOL_LINES = 2000;

/**
 * What a read, grep or bash call puts in view: the read tool's file and
 * window, a grep's pattern over its path (limited by its include glob), a
 * command's files and searches. Glob lists names only and shows nothing.
 */
export function toolReads(
  workspaceRoot: string,
  tool: string,
  args: unknown,
): { reads: ShellRead[]; admits?: (relativePath: string) => boolean } {
  const fields = (
    args !== null && typeof args === "object" ? args : {}
  ) as Record<string, unknown>;
  if (tool === "read") {
    const filePath =
      typeof fields.filePath === "string"
        ? fields.filePath
        : typeof fields.path === "string"
          ? fields.path
          : undefined;
    if (filePath === undefined) return { reads: [] };
    const offset =
      typeof fields.offset === "number" ? fields.offset : undefined;
    const limit = typeof fields.limit === "number" ? fields.limit : undefined;
    const start = Math.max(1, offset ?? 1);
    const focus =
      offset === undefined && limit === undefined
        ? undefined
        : [{ start, end: start + (limit ?? READ_TOOL_LINES) - 1 }];
    return {
      reads: [
        {
          absolute: path.resolve(workspaceRoot, filePath),
          directory: false,
          ...(focus ? { focus } : {}),
        },
      ],
    };
  }
  if (tool === "grep") {
    const read = searchToolRead({
      pattern: fields.pattern,
      path: fields.path,
      cwd: workspaceRoot,
    });
    const include =
      typeof fields.include === "string" ? fields.include : undefined;
    return {
      reads: read ? [read] : [],
      ...(include ? { admits: globFilter(include) } : {}),
    };
  }
  if (tool === "bash" || tool === "shell") {
    return { reads: shellToolReadViews("Bash", args, workspaceRoot) };
  }
  return { reads: [] };
}

export function createDecisionHooks(
  options: DecisionHookOptions,
): DecisionHooks {
  const { workspaceRoot } = options;
  const env = options.env ?? process.env;
  const stateDir = decisionStateDir(workspaceRoot, options.stateRoot);
  const started = new Set<string | undefined>();
  const sessionFor = (sessionId: string | undefined): DecisionSession => {
    const session: DecisionSession = { stateDir, sessionId };
    // OpenCode has no session-start hook the plugin sees for every session:
    // start the markers the first time a session is seen in this process.
    if (!started.has(sessionId)) {
      started.add(sessionId);
      startDecisionSession(session, "startup");
    }
    return session;
  };

  // The guarded changes this process already warned about, per session, and
  // the notices waiting for the output of the call that made them.
  const warned = new Set<string>();
  const pendingWarnings = new Map<string, string[]>();
  /**
   * Requirement rows for the code a read, grep or bash call puts in view
   * (see kibi-agent-core/read-context), each requirement once per session.
   */
  const readRows = (
    tool: string,
    sessionId: string | undefined,
    args: unknown,
  ): string | undefined => {
    try {
      const { reads, admits } = toolReads(workspaceRoot, tool, args);
      // A call that reads nothing skips loading (and caching) the knowledge
      // index, about 10 ms a call.
      if (reads.length === 0) return undefined;
      // rationale: a call that shows nothing makes `.text` throw, and the catch below leaves the output as it is: the same result.
      // Stryker disable OptionalChaining
      return hookReadRows(reads, {
        workspaceRoot,
        files: loadKnowledgeIndex(workspaceRoot, stateDir).files,
        isSource: (relativePath) => classifyPath(relativePath) === "source",
        admits,
        summarize: createEntitySummarizer(workspaceRoot),
        stateDir,
        sessionKey: sessionKeyOf(sessionId),
      })?.text;
      // Stryker restore OptionalChaining
    } catch {
      // Requirement context is advisory; an unreadable manifest or file
      // leaves the tool's output as it is (undefined).
    }
    return undefined;
  };

  return {
    chatMessage(sessionId, parts) {
      const text = messageText(parts);
      if (text.trim() === "") return;
      const session = sessionFor(sessionId);
      const rule = recordRequest(session, text, { workspaceRoot });
      // The message hook cannot add context: the note waits for the next
      // tool result the agent reads.
      if (rule !== undefined)
        holdRuleNote(session, rule, statedReason(text, workspaceRoot));
    },

    beforeTool(tool, sessionId, args) {
      // rationale: every helper below ignores an undefined tool; the guard narrows the type.
      // Stryker disable next-line ConditionalExpression
      if (tool === undefined) return;
      const refusal = pullRequestRefusal(workspaceRoot, tool, args);
      if (refusal !== undefined) throw new Error(refusal);
      // A change of the Kibi level or a lowered required_evidence is the
      // person's choice, but nobody is asked now: the agent is told with the
      // call's output, and the commit gate blocks until the person approves
      // it at signoff.
      const warning = guardedChangeWarning(
        workspaceRoot,
        warned,
        tool,
        sessionId,
        args,
      );
      // rationale: an undefined warning queued here is dropped by the filter that
      // builds the tool result, so the guard only keeps the map from holding it.
      // Stryker disable next-line ConditionalExpression
      if (warning !== undefined)
        pendingWarnings.set(sessionId ?? "", [
          ...(pendingWarnings.get(sessionId ?? "") ?? []),
          warning,
        ]);
      // An edit tool, or a shell call that writes files in place.
      if (!confirmFirmEdits(env)) return;
      const relatives = editedRelativePaths(workspaceRoot, tool, args).filter(
        isSourceImpactRelevantPath,
      );
      if (relatives.length === 0) return;
      const session = sessionFor(sessionId);
      const index = loadKnowledgeIndex(workspaceRoot, stateDir);
      const summarize = createEntitySummarizer(workspaceRoot);
      const settled = settledFirmRequirements(session);
      for (const relative of relatives) {
        const absolute = path.join(workspaceRoot, relative);
        const focus = editFocus(absolute, args, workspaceRoot);
        const { ids, symbol, targets } = firmRequirementsTouched({
          symbols: index.files[relative] ?? [],
          focus,
          wholeFile: focus === undefined,
          absolutePath: absolute,
          summarize,
          confirmed: settled,
          commentOnly: removesOnlyDeadImplementsComments(
            absolute,
            args,
            workspaceRoot,
          ),
        });
        if (ids.length === 0) continue;
        settleFirmRequirements(session, ids);
        // Thrown, the notice stops this edit and reaches the agent as the
        // tool's result; the same edit tried again goes through.
        const downstream = downstreamEditText({
          relativePath: relative,
          summarize,
          workspaceRoot,
          files: index.files,
          focus,
          stateDir,
          sessionKey: sessionKeyOf(sessionId),
        });
        throw new Error(
          [
            firmEditNotice(
              symbol ? `${symbol.title} in ${relative}` : relative,
              ids.map(summarize),
              firmReviewInput(relative, targets, workspaceRoot),
            ),
            ...(downstream === undefined ? [] : [downstream]),
          ].join("\n"),
        );
      }
    },

    afterTool(tool, sessionId, args) {
      if (tool === undefined) return undefined;
      const session = sessionFor(sessionId);
      // OpenCode names an MCP tool `<server key>_<tool>`, whatever the
      // server key is; a write through the CLI runs in the bash tool.
      // A write through the CLI runs in a shell tool.
      const kbEffect = hostKbEffect(kibiToolName(tool) ?? tool, args);
      if (kbEffect === "writes-requirement") {
        markDecisionFlag(session, "kb-recorded");
        if (isRequirementUpsert(args)) {
          markDecisionFlag(session, "requirement-recorded");
        }
      }
      const editedSource = editedRelativePaths(workspaceRoot, tool, args).some(
        isSourceImpactRelevantPath,
      );
      if (editedSource) markDecisionFlag(session, "source-edited");
      const warnings = pendingWarnings.get(sessionId ?? "") ?? [];
      pendingWarnings.delete(sessionId ?? "");
      const parts = [
        ...warnings,
        takeRuleNote(session),
        editedSource ? claimRuleCaptureTemplate(session) : undefined,
        readRows(tool, sessionId, args),
      ].filter((part): part is string => part !== undefined);
      return parts.length > 0 ? parts.join("\n\n") : undefined;
    },

    async sessionIdle(sessionId) {
      if (sessionId === undefined || options.prompt === undefined) return;
      const session = sessionFor(sessionId);
      const reminder = claimCaptureReminder(session)
        ? captureReminder(sessionRulePhrase(session))
        : claimStopDecisionNote(session, workspaceRoot);
      // What only the person can decide is said first.
      const waiting = claimWaitingNote(
        session,
        workspaceRoot,
        reminder !== undefined,
      );
      const text = [waiting, reminder]
        .filter((part) => part !== undefined)
        .join("\n\n");
      if (text === "") return;
      await options.prompt(sessionId, text);
    },
  };
}
