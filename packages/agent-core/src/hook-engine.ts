/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import fs from "node:fs";
import path from "node:path";
import {
  commandCreatedPaths,
  commandDeletedPaths,
  commandEditPaths,
  requestChecksWorkingTree,
  shellKibiChecks,
  shellToolCommand,
} from "./bash-command.js";
import { ensureGitOnPath } from "./git-executable.js";
import {
  canonicalKbToolName,
  isKibiMcpToolName,
  reviewedSourceFiles,
} from "./kb-mcp-tools.js";
import { classifyPath, extractPatchFilePaths } from "./path-policy.js";
import { SESSION_BRIEF } from "./session-brief.js";
import {
  type SessionStateStore,
  createSessionStateStore,
} from "./session-state-store.js";
import { MAX_REMINDER_PATHS } from "./snippets.js";
import {
  ownedRelativePath,
  realPathOf,
  resolveKibiWorkspace,
} from "./workspace-optin.js";

/**
 * What a hook tells its host. The engine never blocks, denies or asks: during
 * work it only advises the agent, and the commit gate is what blocks.
 */
export type HookDecision = {
  readonly action: "allow";
  readonly advisory?: string;
};

export interface ReadHookEvent {
  readonly filePath: string;
  /** The call's working directory; defaults to the session's. */
  readonly cwd?: string;
}

export interface ToolHookEvent {
  readonly toolName: string;
  readonly filePath?: string;
  readonly patchText?: string;
  readonly commandText?: string;
  readonly toolInput?: Readonly<Record<string, unknown>>;
  /** The call's working directory; defaults to the session's. */
  readonly cwd?: string;
  /** A host with no event before a call asks for the warnings after it. */
  readonly alreadyRan?: boolean;
}

export interface PostToolUseHookEvent extends ToolHookEvent {
  /**
   * The call's exit status, non-zero when it failed. A host whose post-tool
   * event fires only for successful calls omits it.
   */
  readonly exitCode?: number;
}

export interface StopHookEvent {
  /** True when this stop follows a turn the Stop hook itself continued. */
  readonly stopHookActive?: boolean;
}

export interface HookEngineOptions {
  /** The session's working directory. */
  readonly cwd?: string;
  readonly sessionId?: string;
  readonly stateBaseDir?: string;
  readonly env?: NodeJS.ProcessEnv;
}

export interface HookEngine {
  readonly workspaceRoot: string;
  readonly optedIn: boolean;
  readonly stateStore: SessionStateStore;
  onSessionStart(): HookDecision;
  onRead(event: ReadHookEvent): HookDecision;
  onPreToolUse(event: ToolHookEvent): HookDecision;
  onPostToolUse(event: PostToolUseHookEvent): HookDecision;
  onStop(event?: StopHookEvent): HookDecision;
}

/** File-writing tool names across hosts, lower-cased. */
const EDIT_TOOLS: ReadonlySet<string> = new Set([
  "apply_patch",
  "edit",
  "edit_file",
  "editnotebook",
  "multi_replace_file_content",
  "multiedit",
  "notebookedit",
  "patch",
  "replace_file_content",
  "search_replace",
  "strreplace",
  "write",
  "write_file",
  "write_to_file",
]);

const ALLOW: HookDecision = { action: "allow" };

function advise(advisory: string): HookDecision {
  return { action: "allow", advisory };
}

/** Vibe prefixes its file and shell tools with `file_system.`. */
function bareToolName(toolName: string): string {
  const name = toolName.trim();
  return name.startsWith("file_system.")
    ? name.slice("file_system.".length)
    : name;
}

/** `shown` are the files named; `total` also counts those left for later. */
function stopReminder(shown: readonly string[], total: number): string {
  const more = total > shown.length ? ` and ${total - shown.length} more` : "";
  return `Kibi: ${total} source ${total === 1 ? "file" : "files"} changed this session without a Kibi impact check: ${shown.join(", ")}${more}. Run kb_check({changed:true, sourceFiles:${JSON.stringify(shown)}}) before finishing; the commit gate judges the same changes.`;
}

/**
 * Put an installed Git on PATH for a hook run or a plugin, only once its
 * payload names a Kibi project: elsewhere Kibi leaves the host's PATH alone.
 */
export function ensureGitForKibiProject(
  payload: unknown,
  env: NodeJS.ProcessEnv = process.env,
): void {
  const record = Object(payload) as Record<string, unknown>;
  const first = (value: unknown) => (Array.isArray(value) ? value[0] : value);
  // The folder names the hosts send, best first.
  const named = [
    record.cwd,
    first(record.workspace_roots),
    first(record.workspaceRoots),
    first(record.workspacePaths),
    env.CLAUDE_PROJECT_DIR,
  ].find((value) => typeof value === "string" && value.trim() !== "");
  if (resolveKibiWorkspace(named as string | undefined, env).optedIn)
    ensureGitOnPath();
}

/**
 * One lifecycle engine for the host hook adapters: it tracks the source files
 * a session edits, warns about direct `.kb/` writes and reminds once about
 * edits no later impact check covered. It is silent outside a Kibi workspace,
 * and a failure of its own state never fails the host's hook.
 */
export function createHookEngine(options: HookEngineOptions = {}): HookEngine {
  const resolved = resolveKibiWorkspace(options.cwd, options.env);
  const workspaceRoot = realPathOf(resolved.root);
  const optedIn = resolved.optedIn;
  // The session's guards read Git, which may not be on this host's PATH.
  if (optedIn) ensureGitOnPath();
  const sessionCwd = options.cwd?.trim() || workspaceRoot;
  const stateStore = createSessionStateStore({
    workspaceRoot,
    sessionId: options.sessionId ?? "",
    ...(options.stateBaseDir ? { baseDir: options.stateBaseDir } : {}),
  });

  const guarded = (handler: () => HookDecision): HookDecision => {
    if (!optedIn) return ALLOW;
    try {
      return handler();
    } catch (error) {
      return advise(
        `Kibi: this hook could not run, so session tracking may be incomplete (${error instanceof Error ? error.message : String(error)}).`,
      );
    }
  };

  const relativeTo = (cwd: string, filePath: string): string | undefined =>
    ownedRelativePath(workspaceRoot, filePath, cwd);

  const shellCommand = (event: ToolHookEvent): string | undefined =>
    event.commandText ??
    shellToolCommand(bareToolName(event.toolName), event.toolInput);

  /**
   * Workspace files a call writes, by edit tool or in-place shell command.
   * `others` adds what a shell command names beyond the files that exist:
   * before the call those it may create, after it those it removed.
   */
  const writtenPaths = (
    event: ToolHookEvent,
    cwd: string,
    others: (command: string) => string[],
  ): string[] => {
    let raw: string[];
    if (EDIT_TOOLS.has(bareToolName(event.toolName).toLowerCase())) {
      // Codex carries the apply_patch envelope as the call's command.
      // rationale: any text without a patch header names no file.
      // Stryker disable next-line StringLiteral
      const patch = event.patchText ?? event.commandText ?? "";
      raw = [
        // rationale: a placeholder name is neither source nor .kb.
        // Stryker disable next-line ArrayDeclaration
        ...(event.filePath ? [event.filePath] : []),
        ...extractPatchFilePaths(patch),
      ];
    } else {
      const command = shellCommand(event);
      raw =
        command === undefined
          ? // rationale: a placeholder name is neither source nor .kb.
            // Stryker disable next-line ArrayDeclaration
            []
          : [...commandEditPaths(command, cwd), ...others(command)];
    }
    const owned = raw
      .map((filePath) => relativeTo(cwd, filePath))
      .filter((relative): relative is string => relative !== undefined);
    return [...new Set(owned)];
  };

  /**
   * Record the files an impact check covered; a check that names none covers
   * every pending edit. A relative name is read from the call's cwd when that
   * file exists, else from the workspace root. Files edited after the check
   * stay unchecked.
   */
  const acknowledge = (
    files: readonly string[],
    cwd: string,
    // rationale: a placeholder name is no edited file.
    // Stryker disable next-line ArrayDeclaration
    editedAfter: readonly string[] = [],
  ): void => {
    const paths =
      files.length === 0
        ? stateStore.getUncheckedEdits()
        : files
            .map((file) =>
              relativeTo(
                fs.existsSync(path.resolve(cwd, file)) ? cwd : workspaceRoot,
                file,
              ),
            )
            .filter((relative): relative is string => relative !== undefined);
    const later = new Set(
      editedAfter.map((filePath) => relativeTo(cwd, filePath)),
    );
    const covered = paths.filter((relative) => !later.has(relative));
    if (covered.length > 0) stateStore.recordImpactCheck(covered);
  };

  const rememberDeletedBefore = (event: ToolHookEvent, cwd: string): void => {
    const command = shellCommand(event);
    if (command === undefined || event.alreadyRan) return;
    // rationale: an undefined entry matches no deleted path in the set
    // Stryker disable MethodExpression,ConditionalExpression
    const gone = commandDeletedPaths(command, cwd, workspaceRoot)
      .map((filePath) => relativeTo(cwd, filePath))
      .filter((relative): relative is string => relative !== undefined);
    // Stryker restore MethodExpression,ConditionalExpression
    // rationale: skips a write that would store what is already there
    // Stryker disable next-line ConditionalExpression,BooleanLiteral
    if (gone.length === 0 && !stateStore.read().deletedBefore) return;
    stateStore.update((current) => ({ ...current, deletedBefore: gone }));
  };

  const acknowledgeMcpCall = (event: ToolHookEvent, cwd: string): void => {
    const operation = canonicalKbToolName(event.toolName);
    const input = event.toolInput ?? {};
    const payload = (input.arguments ?? input.args ?? input) as Record<
      string,
      unknown
    >;
    if (operation === "kb_check") {
      // A check of the index or a commit range leaves pending edits pending.
      if (!requestChecksWorkingTree(payload)) return;
      const files = [payload.sourceFiles, payload.sourceFile]
        .flat()
        .filter((file): file is string => typeof file === "string");
      if (
        files.length > 0 ||
        payload.changed === true ||
        payload.includeWorkingTreeDiff === true
      ) {
        acknowledge(files, cwd);
      }
      return;
    }
    const reviewed = reviewedSourceFiles(String(operation), payload);
    if (reviewed.length > 0) acknowledge(reviewed, cwd);
  };

  return {
    workspaceRoot,
    optedIn,
    stateStore,
    onSessionStart(): HookDecision {
      return guarded(() => advise(SESSION_BRIEF));
    },
    onRead(event: ReadHookEvent): HookDecision {
      return guarded(() => {
        const relative = relativeTo(event.cwd ?? sessionCwd, event.filePath);
        if (relative && classifyPath(relative) !== "kb") {
          stateStore.recordRead(relative);
        }
        return ALLOW;
      });
    },
    onPreToolUse(event: ToolHookEvent): HookDecision {
      return guarded(() => {
        const cwd = event.cwd ?? sessionCwd;
        const kbPaths = writtenPaths(event, cwd, (command) =>
          commandCreatedPaths(command, cwd, event.alreadyRan),
        ).filter((relative) => classifyPath(relative) === "kb");
        rememberDeletedBefore(event, cwd);
        return kbPaths.length === 0
          ? ALLOW
          : advise(
              `Kibi: ${kbPaths.join(", ")} is Kibi-managed knowledge. Write it with kb_upsert, kb_record or kb_delete: a direct edit bypasses validation.`,
            );
      });
    },
    onPostToolUse(event: PostToolUseHookEvent): HookDecision {
      return guarded(() => {
        const cwd = event.cwd ?? sessionCwd;
        const failed = event.exitCode !== undefined && event.exitCode !== 0;
        // OpenCode names Kibi MCP tools `kibi_kb_*`.
        if (
          isKibiMcpToolName(event.toolName) ||
          event.toolName.startsWith("kibi_kb_")
        ) {
          if (!failed) acknowledgeMcpCall(event, cwd);
          return ALLOW;
        }
        // A failed command may still have written files before it failed.
        // What was gone before the command ran is not its deletion, though a
        // directory or glob it names covers it.
        const before = new Set(stateStore.read().deletedBefore);
        const written = writtenPaths(event, cwd, (command) =>
          commandDeletedPaths(command, cwd, workspaceRoot).filter(
            (absolute) => !before.has(relativeTo(cwd, absolute) as string),
          ),
        );
        for (const relative of written) {
          if (classifyPath(relative) === "source") {
            stateStore.recordEdit(relative);
          }
        }
        const command = shellCommand(event);
        if (command !== undefined && !failed) {
          for (const check of shellKibiChecks(command, cwd, workspaceRoot)) {
            acknowledge(check.sourceFiles, cwd, check.editedAfter);
          }
        }
        return ALLOW;
      });
    },
    onStop(event: StopHookEvent = {}): HookDecision {
      return guarded(() => {
        // One continuation per stop: never remind while a Stop hook already did.
        if (event.stopHookActive) return ALLOW;
        const pending = stateStore.claimUncheckedReminders(MAX_REMINDER_PATHS);
        return pending.files.length === 0
          ? ALLOW
          : advise(stopReminder(pending.files, pending.total));
      });
    },
  };
}
