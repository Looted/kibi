/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * What Kibi says to one dsh agent session: the brief for the system prompt,
 * the note for a prompt that states a rule, the context around tool calls and
 * the one reminder before a turn ends. Everything here only advises, except
 * that a pull request is refused while an assumption is open. The logic is the shared kibi-agent-core code the
 * other host adapters use.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { pullRequestRefusal } from "@getkibi/agent-core/assumptions";
import {
  commandEditPaths,
  shellToolReadViews,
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
import { createHookEngine } from "@getkibi/agent-core/hook-engine";
import {
  canonicalKbToolName,
  isKibiMcpToolName,
  kbCallEffect,
  kibiCliEffect,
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
  classifyPath,
  extractPatchFilePaths,
  toWorkspacePath,
} from "@getkibi/agent-core/path-policy";
import { pluginOfferSessionNote } from "@getkibi/agent-core/plugin-offers";
import {
  globFilter,
  hookReadRows,
  searchToolRead,
} from "@getkibi/agent-core/read-context";
import { requirementCandidatesForPath } from "@getkibi/agent-core/requirement-candidates";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";
import {
  claimSnippetSlot,
  createEntitySummarizer,
  editFocus,
  editKnowledgeContext,
  snippetSlotTaken,
  unownedSourceNote,
} from "@getkibi/agent-core/snippets";
import { type NormalizedCall, normalizeToolCall } from "./tool-calls.js";

export const MCP_SERVER_NAME = "kibi";

const HOST_LINE = `Kibi context is added around your file reads, edits and shell commands. MCP tools: mcp__${MCP_SERVER_NAME}__kb_*; CLI peer: \`npx --no-install kibi <route> --input -\`. Guidance: the kibi-usage skill.`;

/** Where the per-session markers live, one private directory per user. */
export function defaultStateDir(): string {
  return path.join(os.tmpdir(), `kibi-dsh-${process.getuid?.() ?? "user"}`);
}

export type KibiSessionOptions = {
  readonly workspaceRoot: string;
  /** A subagent passes its parent's id, so their edits are judged together. */
  readonly sessionId: string;
  readonly stateDir?: string;
  readonly env?: NodeJS.ProcessEnv;
};

export type ToolOutcome = {
  readonly failed: boolean;
  /** A shell command's exit status, when the tool reported one. */
  readonly exitCode?: number | undefined;
};

export class KibiSession {
  private readonly workspaceRoot: string;
  private readonly sessionId: string;
  private readonly stateDir: string;
  private readonly env: NodeJS.ProcessEnv;
  /** Context compaction drops what was shown; each epoch may show it again. */
  private epoch = 0;

  constructor(options: KibiSessionOptions) {
    this.workspaceRoot = options.workspaceRoot;
    this.sessionId = options.sessionId;
    this.stateDir = options.stateDir ?? defaultStateDir();
    this.env = options.env ?? process.env;
    startDecisionSession(this.decision(), "resume");
  }

  contextCompacted(): void {
    this.epoch += 1;
  }

  private get shownKey(): string {
    return `${this.sessionId}#${this.epoch}`;
  }

  private decision(): DecisionSession {
    return { stateDir: this.stateDir, sessionId: this.sessionId };
  }

  private engine(cwd: string) {
    return createHookEngine({
      cwd,
      sessionId: this.sessionId,
      stateBaseDir: path.join(this.stateDir, "edits"),
      env: this.env,
    });
  }

  /**
   * The upgrade notice for a knowledge base a newer Kibi wrote; while there
   * is one, nothing else is built from it.
   */
  schemaRefusal(): string | undefined {
    const gate = kbSchemaHookGate(
      this.workspaceRoot,
      "session-start",
      this.stateDir,
    );
    return gate.refused ? (gate.notice ?? undefined) : undefined;
  }

  /** The system prompt section of the session. */
  brief(): string {
    const refusal = this.schemaRefusal();
    if (refusal !== undefined) return refusal;
    return [
      sessionBriefWith([HOST_LINE], readKibiLevel(this.workspaceRoot).level),
      checkoutSessionNote(this.workspaceRoot),
      pluginOfferSessionNote(this.workspaceRoot),
    ]
      .filter((part): part is string => part !== null)
      .join("\n");
  }

  /** The note for a prompt that reads as a rule or decision. */
  promptNote(prompt: string): string | undefined {
    if (this.schemaRefusal() !== undefined) return undefined;
    const rule = recordRequest(this.decision(), prompt, {
      workspaceRoot: this.workspaceRoot,
    });
    return rule === undefined
      ? undefined
      : rulePromptNote(rule, statedReason(prompt, this.workspaceRoot));
  }

  private owned(filePath: string, cwd: string): string | undefined {
    return toWorkspacePath(this.workspaceRoot, filePath, cwd)?.relative;
  }

  private index() {
    return loadKnowledgeIndex(this.workspaceRoot, this.stateDir);
  }

  /** Files a call is about to write, workspace-relative. */
  private targets(call: NormalizedCall, cwd: string): string[] {
    const raw =
      call.kind === "edit"
        ? [call.filePath]
        : call.kind === "patch"
          ? extractPatchFilePaths(call.patch)
          : call.kind === "shell"
            ? commandEditPaths(call.command, cwd)
            : [];
    const owned = raw
      .map((filePath) => this.owned(filePath, cwd))
      .filter((relative): relative is string => relative !== undefined);
    return [...new Set(owned)];
  }

  /**
   * Why a call that opens a pull request or marks one ready may not run while
   * an assumption is open; undefined for every other call.
   */
  pullRequestRefusal(toolName: string, args: unknown): string | undefined {
    if (this.schemaRefusal() !== undefined) return undefined;
    return pullRequestRefusal(this.workspaceRoot, toolName, args);
  }

  /**
   * Context for a call that has not run yet, delivered with its result: what
   * must stay true where it writes, the firm requirement it edits, a level or
   * evidence change that is the person's decision, a direct `.kb/` write.
   */
  beforeTool(
    toolName: string,
    args: unknown,
    sessionCwd: string,
  ): string | undefined {
    if (this.schemaRefusal() !== undefined) return undefined;
    const call = normalizeToolCall(toolName, args);
    const cwd = this.callCwd(call, sessionCwd);
    const notes: (string | undefined)[] = [
      this.guardedNote(toolName, args, call, cwd),
    ];
    const targets = this.targets(call, cwd);
    // The engine reads the command itself, also when it names no file yet.
    if (call.kind === "shell")
      notes.push(
        this.engine(sessionCwd).onPreToolUse({
          toolName: "shell",
          commandText: call.command,
          cwd,
        }).advisory,
      );
    if (targets.length > 0) {
      notes.push(
        call.kind === "shell"
          ? undefined
          : this.engine(sessionCwd).onPreToolUse({
              toolName: "apply_patch",
              patchText: targets
                .map((target) => `*** Update File: ${target}`)
                .join("\n"),
              cwd: this.workspaceRoot,
            }).advisory,
        this.editNote(call, targets),
        this.firmNote(call, targets),
      );
    }
    return joined(notes);
  }

  private callCwd(call: NormalizedCall, sessionCwd: string): string {
    return call.kind === "shell" && call.cwd !== undefined
      ? path.resolve(sessionCwd, call.cwd)
      : sessionCwd;
  }

  private guardedNote(
    toolName: string,
    args: unknown,
    call: NormalizedCall,
    cwd: string,
  ): string | undefined {
    let change: GuardedChange | undefined;
    if (isKibiMcpToolName(toolName)) {
      change = guardedChangeOf({
        workspaceRoot: this.workspaceRoot,
        toolName,
        toolInput: args,
      });
    } else if (call.kind === "shell") {
      change = guardedChangeOfShellCommand(
        this.workspaceRoot,
        call.command,
        cwd,
      );
    } else if (call.kind === "edit") {
      const relative = this.owned(call.filePath, cwd);
      change =
        relative === undefined
          ? undefined
          : guardedChangeOf({
              workspaceRoot: this.workspaceRoot,
              toolName: call.toolName,
              toolInput: call.toolInput,
              relativePath: relative,
            });
    }
    return change && claimGuardedChangeNotice(this.decision(), change)
      ? guardedChangeNotice(change)
      : undefined;
  }

  private focusOf(call: NormalizedCall, relative: string) {
    return call.kind === "edit" && call.toolName === "Edit"
      ? editFocus(path.join(this.workspaceRoot, relative), call.toolInput)
      : undefined;
  }

  private editNote(
    call: NormalizedCall,
    targets: readonly string[],
  ): string | undefined {
    const index = this.index();
    return editKnowledgeContext({
      relativePaths: targets.filter((target) => {
        const kind = classifyPath(target);
        return kind !== "kb" && kind !== "other";
      }),
      symbolsFor: (relative) => index.files[relative] ?? [],
      summarize: createEntitySummarizer(this.workspaceRoot),
      stateDir: this.stateDir,
      sessionId: this.shownKey,
      focusFor: (relative) => this.focusOf(call, relative),
      noteFor: (relative) =>
        classifyPath(relative) === "source" && index.manifest !== "unreadable"
          ? unownedSourceNote(
              relative,
              requirementCandidatesForPath(
                this.workspaceRoot,
                relative,
                undefined,
                requestWords(this.decision()),
              ),
            )
          : undefined,
      workspaceRoot: this.workspaceRoot,
      files: index.files,
    });
  }

  /** The firm requirement an edit changes, once per requirement per session. */
  private firmNote(
    call: NormalizedCall,
    targets: readonly string[],
  ): string | undefined {
    if (!confirmFirmEdits(this.env)) return undefined;
    if (
      call.kind === "edit" &&
      removesOnlyDeadImplementsComments(
        call.filePath,
        call.toolInput,
        this.workspaceRoot,
      )
    )
      return undefined;
    const files = this.index().files;
    const summarize = createEntitySummarizer(this.workspaceRoot);
    for (const relative of targets) {
      if (classifyPath(relative) !== "source") continue;
      const focus = this.focusOf(call, relative);
      const {
        ids,
        symbol,
        targets: reviewTargets,
      } = firmRequirementsTouched({
        symbols: files[relative] ?? [],
        focus,
        wholeFile: focus === undefined,
        absolutePath: path.join(this.workspaceRoot, relative),
        summarize,
        confirmed: settledFirmRequirements(this.decision()),
      });
      if (ids.length === 0) continue;
      settleFirmRequirements(this.decision(), ids);
      return firmEditNotice(
        symbol ? `${symbol.title} in ${relative}` : relative,
        ids.map(summarize),
        firmReviewInput(relative, reviewTargets, this.workspaceRoot),
      );
    }
    return undefined;
  }

  /**
   * Record what a finished call did and return the context it earns: the
   * requirements behind the code it read, and the rule-capture template on
   * the first source edit of a session whose prompt stated a rule.
   */
  afterTool(
    toolName: string,
    args: unknown,
    outcome: ToolOutcome,
    sessionCwd: string,
  ): string | undefined {
    if (this.schemaRefusal() !== undefined) return undefined;
    const call = normalizeToolCall(toolName, args);
    const cwd = this.callCwd(call, sessionCwd);
    this.markKibiWrites(toolName, args, call, outcome);
    const engine = this.engine(sessionCwd);
    const exitCode = outcome.failed ? 1 : outcome.exitCode;
    const exit = exitCode === undefined ? {} : { exitCode };
    if (isKibiMcpToolName(toolName)) {
      engine.onPostToolUse({
        toolName,
        toolInput: args as Record<string, unknown>,
        cwd,
        ...exit,
      });
      return undefined;
    }
    // A failed edit wrote nothing; a failed command may have written first.
    if (outcome.failed && (call.kind === "edit" || call.kind === "patch"))
      return undefined;
    let wroteSource = false;
    if (call.kind === "edit") {
      engine.onPostToolUse({ toolName: "edit", filePath: call.filePath, cwd });
    } else if (call.kind === "patch") {
      engine.onPostToolUse({
        toolName: "apply_patch",
        patchText: call.patch,
        cwd,
      });
    } else if (call.kind === "shell") {
      engine.onPostToolUse({
        toolName: "Bash",
        commandText: call.command,
        cwd,
        ...exit,
      });
    }
    wroteSource = this.targets(call, cwd).some(
      (target) => classifyPath(target) === "source",
    );
    const notes: (string | undefined)[] = [this.readRows(call, cwd)];
    if (wroteSource) {
      markDecisionFlag(this.decision(), "source-edited");
      notes.push(claimRuleCaptureTemplate(this.decision(), true));
    }
    return joined(notes);
  }

  private markKibiWrites(
    toolName: string,
    args: unknown,
    call: NormalizedCall,
    outcome: ToolOutcome,
  ): void {
    if (outcome.failed) return;
    const operation = isKibiMcpToolName(toolName)
      ? canonicalKbToolName(toolName)
      : undefined;
    // Only a requirement write is a record of a decision; deletes, proofs
    // and review receipts are other KB writes.
    const effect =
      operation !== undefined
        ? kbCallEffect(operation, args as Record<string, unknown>)
        : call.kind === "shell"
          ? kibiCliEffect(call.command)
          : "read";
    if (effect !== "writes-requirement") return;
    markDecisionFlag(this.decision(), "kb-recorded");
    if (
      isRequirementUpsert(
        call.kind === "shell" ? { command: call.command } : args,
      )
    )
      markDecisionFlag(this.decision(), "requirement-recorded");
  }

  /** Requirement rows for the code a read, search or command puts in view. */
  private readRows(call: NormalizedCall, cwd: string): string | undefined {
    let admits: ((relativePath: string) => boolean) | undefined;
    let reads: Parameters<typeof hookReadRows>[0] = [];
    if (call.kind === "read") {
      const absolute = path.resolve(cwd, call.filePath);
      if (!fs.existsSync(absolute)) return undefined;
      reads = [
        {
          absolute,
          directory: false,
          ...(call.focus ? { focus: call.focus } : {}),
        },
      ];
    } else if (call.kind === "search") {
      const read = searchToolRead({
        pattern: call.pattern,
        path: call.path,
        cwd,
      });
      reads = read ? [read] : [];
      admits = call.glob === undefined ? undefined : globFilter(call.glob);
    } else if (call.kind === "shell") {
      reads = shellToolReadViews("Bash", { command: call.command }, cwd);
    }
    if (reads.length === 0) return undefined;
    return hookReadRows(reads, {
      workspaceRoot: this.workspaceRoot,
      files: this.index().files,
      isSource: (relativePath) => classifyPath(relativePath) === "source",
      admits,
      summarize: createEntitySummarizer(this.workspaceRoot),
      stateDir: this.stateDir,
      sessionKey: this.shownKey,
    })?.text;
  }

  /**
   * Choices that wait for the person and changed after the session's one stop
   * reminder, to be said with the next prompt.
   */
  waitingNote(): string | undefined {
    if (this.schemaRefusal() !== undefined) return undefined;
    if (!snippetSlotTaken(this.stateDir, this.stopSlot())) return undefined;
    return claimWaitingNote(this.decision(), this.workspaceRoot);
  }

  private stopSlot(): string {
    return `${this.sessionId}\u0000stop-reminder`;
  }

  /**
   * The one reminder of the session, when a turn is about to end with a
   * decision unrecorded, a signoff view not shown or edits not checked.
   */
  stopReminder(): string | undefined {
    if (this.schemaRefusal() !== undefined) return undefined;
    const slot = this.stopSlot();
    if (snippetSlotTaken(this.stateDir, slot)) return undefined;
    // What only the person can decide is said first.
    const waiting = claimWaitingNote(this.decision(), this.workspaceRoot);
    const capture = claimCaptureReminder(this.decision())
      ? captureReminder(sessionRulePhrase(this.decision()))
      : undefined;
    const decisions =
      capture === undefined
        ? claimStopDecisionNote(this.decision(), this.workspaceRoot)
        : undefined;
    const reminder = joined([
      waiting,
      capture,
      decisions,
      this.engine(this.workspaceRoot).onStop().advisory,
    ]);
    if (reminder !== undefined) claimSnippetSlot(this.stateDir, slot);
    return reminder;
  }
}

function joined(notes: readonly (string | undefined)[]): string | undefined {
  const present = notes.filter((note): note is string => note !== undefined);
  return present.length > 0 ? present.join("\n\n") : undefined;
}
