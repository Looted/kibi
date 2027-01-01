/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { createHash } from "node:crypto";
import os from "node:os";
import path from "node:path";

import { pullRequestRefusal } from "@getkibi/agent-core/assumptions";
import {
  shellToolCommand,
  shellToolEditPaths,
} from "@getkibi/agent-core/bash-command";
import { checkoutSessionNote } from "@getkibi/agent-core/checkout-hooks";
import {
  type DecisionSession,
  captureReminder,
  claimCaptureReminder,
  claimGuardedChangeNotice,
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
import {
  type HookEngine,
  createHookEngine,
} from "@getkibi/agent-core/hook-engine";
import {
  type HookTrace,
  appendHookUsageRows,
  editTraces,
  kbUsageTrace,
} from "@getkibi/agent-core/hook-usage-log";
import {
  canonicalKbToolName,
  hostKbEffect,
  isKibiMcpToolName,
} from "@getkibi/agent-core/kb-mcp-tools";
import { kbSchemaHookGate } from "@getkibi/agent-core/kb-schema";
import { readKibiLevel } from "@getkibi/agent-core/kibi-level";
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
  isSourceImpactRelevantPath,
} from "@getkibi/agent-core/path-policy";
import { pluginOfferSessionNote } from "@getkibi/agent-core/plugin-offers";
import { hookReadRows } from "@getkibi/agent-core/read-context";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";
import {
  claimSnippetSlot,
  createEntitySummarizer,
  downstreamEditText,
  editFocus,
  editKnowledgeContext,
  implementedRequirementIds,
  snippetSlotTaken,
} from "@getkibi/agent-core/snippets";
import { readBuildCommit } from "@getkibi/agent-core/usage-telemetry";
import { resolveKibiWorkspace } from "@getkibi/agent-core/workspace-optin";

import { stateKeyPath } from "@getkibi/agent-core/session-state-store";
import {
  FILE_TOOLS,
  type ToolFields,
  sharedInput,
  shellName,
  toolReads,
} from "./tool-input.js";

/** How the session reaches the Kibi operations. */
export type KibiAccess = "mcp" | "cli";

const HOST_LINES: Readonly<Record<KibiAccess, string>> = {
  mcp: "In Pi the Kibi MCP tools are named mcp__kibi__kb_* (kb_search is mcp__kibi__kb_search). Load the kibi-usage skill for workflow guidance.",
  cli: "The Kibi MCP server is not registered in this session: use the project-local CLI (`printf '%s\\n' '{...}' | npx --no-install kibi <route> --input -`). Load the kibi-usage skill for workflow guidance.",
};

export type ToolCall = {
  readonly toolCallId: string;
  readonly toolName: string;
  readonly input: unknown;
};

export type ToolOutcome = ToolCall & {
  readonly isError: boolean;
};

export type KibiSessionOptions = {
  readonly cwd: string;
  readonly sessionId: string;
  /** Where session markers live; defaults to a per-user temp directory. */
  readonly stateRoot?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly packageVersion: string | null;
};

export function defaultStateRoot(): string {
  return path.join(os.tmpdir(), `kibi-pi-${process.getuid?.() ?? "user"}`);
}

/**
 * The shared hook behaviour for one Pi session in one Kibi workspace. Every
 * method returns the text the agent should read, if any. Only
 * pullRequestRefusal gives a reason to block a call.
 */
export class KibiSession {
  readonly workspaceRoot: string;
  private readonly cwd: string;
  private readonly env: NodeJS.ProcessEnv;
  private readonly stateDir: string;
  private readonly session: DecisionSession;
  private readonly engine: HookEngine;
  private readonly packageVersion: string | null;
  /** Notes waiting for the result of the call (or its parent) they are about. */
  private readonly pending = new Map<string, string[]>();
  /** True while the turn the end-of-turn reminder asked for is running. */
  private continued = false;

  private constructor(options: KibiSessionOptions, workspaceRoot: string) {
    this.workspaceRoot = workspaceRoot;
    this.cwd = options.cwd;
    this.env = options.env ?? process.env;
    this.packageVersion = options.packageVersion;
    const stateRoot = options.stateRoot ?? defaultStateRoot();
    this.stateDir = path.join(
      stateRoot,
      "decisions",
      createHash("sha256")
        .update(stateKeyPath(path.resolve(workspaceRoot)))
        .digest("hex"),
    );
    this.session = {
      stateDir: this.stateDir,
      sessionId: options.sessionId,
    };
    this.engine = createHookEngine({
      cwd: options.cwd,
      sessionId: options.sessionId,
      stateBaseDir: path.join(stateRoot, "engine"),
      env: this.env,
    });
  }

  /** The session, or undefined when the directory is in no Kibi workspace. */
  static open(options: KibiSessionOptions): KibiSession | undefined {
    const workspace = resolveKibiWorkspace(options.cwd, options.env);
    return workspace.optedIn
      ? new KibiSession(options, workspace.root)
      : undefined;
  }

  start(resumed: boolean): void {
    startDecisionSession(this.session, resumed ? "resume" : "startup");
  }

  /** A KB a newer Kibi wrote is not read at all. */
  private refusal(): string | null | undefined {
    const gate = kbSchemaHookGate(this.workspaceRoot, "session-start");
    return gate.refused ? gate.notice : undefined;
  }

  /** A prompt the person typed: note a stated rule. */
  prompt(text: string): void {
    if (this.refusal() !== undefined) return;
    const rule = recordRequest(this.session, text, {
      workspaceRoot: this.workspaceRoot,
    });
    if (rule !== undefined)
      holdRuleNote(this.session, rule, statedReason(text, this.workspaceRoot));
  }

  /**
   * What goes into the conversation before a run: the session brief when it is
   * not in the context yet, and the note for a rule the prompt stated.
   */
  runContext(briefed: boolean, access: KibiAccess): string | undefined {
    const refusal = this.refusal();
    if (refusal !== undefined)
      return briefed || refusal === null ? undefined : refusal;
    const parts = [
      briefed
        ? undefined
        : [
            sessionBriefWith(
              [HOST_LINES[access]],
              readKibiLevel(this.workspaceRoot).level,
            ),
            checkoutSessionNote(this.workspaceRoot),
            pluginOfferSessionNote(this.workspaceRoot),
          ]
            .filter((line): line is string => line !== null)
            .join("\n"),
      takeRuleNote(this.session),
    ].filter((part): part is string => part !== undefined);
    if (!briefed) this.trace("before_agent_start", { action: "session_start" });
    return parts.length > 0 ? parts.join("\n\n") : undefined;
  }

  /**
   * Why a call that opens a pull request or marks one ready may not run while
   * an assumption is open; undefined for every other call.
   */
  pullRequestRefusal(call: ToolCall): string | undefined {
    if (this.refusal() !== undefined) return undefined;
    const reason = pullRequestRefusal(
      this.workspaceRoot,
      call.toolName,
      call.input,
    );
    if (reason !== undefined)
      this.trace("tool_call", { action: "pull_request_refused" });
    return reason;
  }

  /**
   * Before a call runs, while the files still hold their old content: warn
   * about a direct `.kb/` write, a level or evidence change, and an edit of
   * code a firm requirement covers, and collect the requirements an edited
   * file implements. The notes reach the agent with the call's result.
   */
  beforeTool(call: ToolCall, parentId?: string): void {
    if (this.refusal() !== undefined) return;
    const input = sharedInput(call.toolName, call.input);
    const notes = [
      this.engine.onPreToolUse({
        toolName: shellName(call.toolName),
        ...(FILE_TOOLS.has(call.toolName) && typeof input.path === "string"
          ? { filePath: input.path }
          : {}),
        toolInput: input,
        cwd: this.cwd,
      }).advisory,
      this.guardedWarning(call.toolName, input),
      ...this.editNotes(call.toolName, input),
    ].filter((note): note is string => note !== undefined);
    if (notes.length > 0) this.hold(parentId ?? call.toolCallId, notes);
  }

  /**
   * After a call: the text to append to its result. A call another tool made
   * (a codemode script) keeps its text for the parent's result, the only one
   * the model reads.
   */
  afterTool(call: ToolOutcome, parentId?: string): string | undefined {
    if (this.refusal() !== undefined) return undefined;
    const input = sharedInput(call.toolName, call.input);
    const toolName = shellName(call.toolName);
    this.traceTool(call.toolName, input);
    // A failed edit or write changed nothing.
    const wrote = !(call.isError && FILE_TOOLS.has(call.toolName));
    if (wrote) {
      this.engine.onPostToolUse({
        toolName,
        ...(FILE_TOOLS.has(call.toolName) && typeof input.path === "string"
          ? { filePath: input.path }
          : {}),
        toolInput: input,
        cwd: this.cwd,
        exitCode: call.isError ? 1 : 0,
      });
    }
    if (
      !call.isError &&
      hostKbEffect(toolName, input) === "writes-requirement"
    ) {
      markDecisionFlag(this.session, "kb-recorded");
      if (isRequirementUpsert(input))
        markDecisionFlag(this.session, "requirement-recorded");
    }
    const editedSource =
      wrote &&
      this.editedPaths(call.toolName, input).some(isSourceImpactRelevantPath);
    if (editedSource) markDecisionFlag(this.session, "source-edited");
    const id = parentId ?? call.toolCallId;
    const parts = [
      ...this.take(call.toolCallId),
      takeRuleNote(this.session),
      editedSource ? claimRuleCaptureTemplate(this.session) : undefined,
      this.readRows(call.toolName, input),
    ].filter((part): part is string => part !== undefined);
    if (parentId !== undefined) {
      if (parts.length > 0) this.hold(id, parts);
      return undefined;
    }
    return parts.length > 0 ? parts.join("\n\n") : undefined;
  }

  /**
   * The reminder the agent reads before the run ends: source changed and
   * nothing recorded or checked (once per session), and requirements recorded
   * without a signoff view (once per session). The run it asks for ends
   * without another.
   */
  beforeSettle(): string | undefined {
    this.pending.clear();
    if (this.continued) {
      this.continued = false;
      return undefined;
    }
    if (this.refusal() !== undefined) return undefined;
    const slot = `${this.session.sessionId}\u0000stop-reminder`;
    const unrecorded = snippetSlotTaken(this.stateDir, slot)
      ? []
      : [
          claimCaptureReminder(this.session)
            ? captureReminder(sessionRulePhrase(this.session))
            : undefined,
          this.engine.onStop().advisory,
        ].filter((part): part is string => part !== undefined);
    if (unrecorded.length > 0) claimSnippetSlot(this.stateDir, slot);
    const decisions = claimStopDecisionNote(this.session, this.workspaceRoot);
    // What only the person can decide is said first.
    const waiting = claimWaitingNote(
      this.session,
      this.workspaceRoot,
      unrecorded.length > 0,
    );
    const parts = [
      ...(waiting === undefined ? [] : [waiting]),
      ...unrecorded,
      ...(decisions === undefined ? [] : [decisions]),
    ];
    if (parts.length === 0) return undefined;
    this.continued = true;
    this.trace("agent_before_settle", { action: "stop_reminder" });
    return parts.join("\n\n");
  }

  private hold(id: string, notes: readonly string[]): void {
    this.pending.set(id, [...(this.pending.get(id) ?? []), ...notes]);
  }

  private take(id: string): string[] {
    const notes = this.pending.get(id) ?? [];
    this.pending.delete(id);
    return notes;
  }

  /** Workspace files an edit, write or in-place shell command changes. */
  private editedPaths(toolName: string, input: ToolFields): string[] {
    const raw = FILE_TOOLS.has(toolName)
      ? typeof input.path === "string"
        ? [input.path]
        : []
      : shellToolEditPaths(shellName(toolName), input, this.cwd);
    return [
      ...new Set(
        raw
          .map(
            (rawPath) =>
              canonicalizeWorkspacePath(this.workspaceRoot, {
                eventCwd: this.cwd,
                rawPath,
              })?.workspaceRelative,
          )
          .filter((relative): relative is string => relative !== undefined),
      ),
    ];
  }

  private guardedWarning(
    toolName: string,
    input: ToolFields,
  ): string | undefined {
    const command = shellToolCommand(shellName(toolName), input);
    let change: GuardedChange | undefined;
    if (isKibiMcpToolName(toolName)) {
      change = guardedChangeOf({
        workspaceRoot: this.workspaceRoot,
        toolName: canonicalKbToolName(toolName) as string,
        toolInput: input,
      });
    } else if (command !== undefined) {
      change = guardedChangeOfShellCommand(
        this.workspaceRoot,
        command,
        this.cwd,
      );
    } else if (FILE_TOOLS.has(toolName)) {
      for (const relativePath of this.editedPaths(toolName, input)) {
        change = guardedChangeOf({
          workspaceRoot: this.workspaceRoot,
          toolName,
          toolInput: input,
          relativePath,
        });
        if (change) break;
      }
    }
    return change && claimGuardedChangeNotice(this.session, change)
      ? guardedChangeNotice(change)
      : undefined;
  }

  /**
   * For the source files a call is about to change: the ask-first notice for
   * a firm requirement (once per requirement), and for an edit or write the
   * requirements the file implements (once per file).
   */
  private editNotes(
    toolName: string,
    input: ToolFields,
  ): (string | undefined)[] {
    const relatives = this.editedPaths(toolName, input).filter(
      isSourceImpactRelevantPath,
    );
    if (relatives.length === 0) return [];
    const index = loadKnowledgeIndex(this.workspaceRoot, this.stateDir);
    const summarize = createEntitySummarizer(this.workspaceRoot);
    const focusOf = (relative: string) =>
      editFocus(path.join(this.workspaceRoot, relative), input, this.cwd);
    const notes: (string | undefined)[] = [];
    if (confirmFirmEdits(this.env)) {
      for (const relative of relatives) {
        const absolute = path.join(this.workspaceRoot, relative);
        const focus = focusOf(relative);
        const { ids, symbol, targets } = firmRequirementsTouched({
          symbols: index.files[relative] ?? [],
          focus,
          wholeFile: focus === undefined,
          absolutePath: absolute,
          summarize,
          confirmed: settledFirmRequirements(this.session),
          commentOnly: removesOnlyDeadImplementsComments(
            absolute,
            input,
            this.cwd,
          ),
        });
        if (ids.length === 0) continue;
        settleFirmRequirements(this.session, ids);
        notes.push(
          firmEditNotice(
            symbol ? `${symbol.title} in ${relative}` : relative,
            ids.map(summarize),
            firmReviewInput(relative, targets, this.workspaceRoot),
          ),
          downstreamEditText({
            relativePath: relative,
            summarize,
            workspaceRoot: this.workspaceRoot,
            files: index.files,
            focus,
            stateDir: this.stateDir,
            sessionKey: this.session.sessionId ?? "",
          }),
        );
      }
    }
    if (FILE_TOOLS.has(toolName)) {
      notes.push(
        editKnowledgeContext({
          relativePaths: relatives,
          symbolsFor: (relative) => index.files[relative] ?? [],
          summarize,
          stateDir: this.stateDir,
          sessionId: this.session.sessionId,
          workspaceRoot: this.workspaceRoot,
          files: index.files,
          focusFor: focusOf,
        }),
      );
    }
    return notes;
  }

  /** Requirement rows for the code a read, grep or shell call put in view. */
  private readRows(toolName: string, input: ToolFields): string | undefined {
    if (FILE_TOOLS.has(toolName)) return undefined;
    const { reads, admits } = toolReads(toolName, input, this.cwd);
    if (reads.length === 0) return undefined;
    const rows = hookReadRows(reads, {
      workspaceRoot: this.workspaceRoot,
      files: loadKnowledgeIndex(this.workspaceRoot, this.stateDir).files,
      isSource: (relativePath) => classifyPath(relativePath) === "source",
      admits,
      summarize: createEntitySummarizer(this.workspaceRoot),
      stateDir: this.stateDir,
      sessionKey: this.session.sessionId,
    });
    if (rows === undefined) return undefined;
    this.trace("tool_result", {
      action: "read_snippet",
      requirementIds: rows.ids,
    });
    return rows.text;
  }

  private row(event: string, hostTool?: string) {
    return {
      host: "pi",
      packageVersion: this.packageVersion,
      buildCommit: readBuildCommit(import.meta.url),
      workspaceRoot: this.workspaceRoot,
      event,
      sessionId: this.session.sessionId,
      hostTool,
      startedAt: new Date(),
    };
  }

  private trace(event: string, trace: HookTrace): void {
    appendHookUsageRows(this.row(event), [trace], this.env);
  }

  /** Telemetry rows for a Kibi lookup or an edit, when the operator opted in. */
  private traceTool(toolName: string, input: ToolFields): void {
    const kbUsage = kbUsageTrace(shellName(toolName), input);
    const traces = kbUsage
      ? [kbUsage]
      : editTraces(this.editedPaths(toolName, input), (relative) =>
          implementedRequirementIds(
            loadKnowledgeIndex(this.workspaceRoot, this.stateDir).files[
              relative
            ] ?? [],
          ),
        );
    appendHookUsageRows(this.row("tool_result", toolName), traces, this.env);
  }
}
