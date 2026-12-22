/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import path from "node:path";
import { isKibiMcpToolName } from "./kb-mcp-tools.js";
import { SESSION_BRIEF } from "./session-brief.js";
import {
  type SessionStateStore,
  type SessionStateStoreOptions,
  createSessionStateStore,
} from "./session-state-store.js";
import {
  isOwnedByWorkspace,
  resolveKibiWorkspace,
} from "./workspace-optin.js";

export type HookDecision =
  | { readonly action: "allow"; readonly advisory?: string }
  | { readonly action: "block"; readonly reason: string };

export interface ReadHookEvent {
  readonly filePath: string;
  readonly offset?: number;
  readonly limit?: number;
}

export interface PreToolUseHookEvent {
  readonly toolName: string;
  readonly filePath?: string;
  readonly patchText?: string;
  readonly removedLines?: readonly string[];
  readonly addedLines?: readonly string[];
}

export interface PostToolUseHookEvent {
  readonly toolName: string;
  readonly filePath?: string;
  readonly patchText?: string;
  readonly commandText?: string;
  readonly toolInput?: Readonly<Record<string, unknown>>;
}

export interface HookEngineOptions {
  readonly cwd?: string;
  readonly sessionId?: string;
  readonly stateBaseDir?: string;
  readonly env?: NodeJS.ProcessEnv;
}

const DEAD_IMPLEMENTS_COMMENT_RE = /^\s*(?:\/\/|#|\/\*+|\*)\s*implements\b/i;
const APPLY_PATCH_PATH_RE =
  /^\*\*\*\s+(?:Update|Add|Delete)\s+File:\s+(.+?)\s*$/gm;
const MUTATING_TOOL_NAMES: ReadonlySet<string> = new Set([
  "write",
  "edit",
  "multiedit",
  "write_file",
  "edit_file",
  "replace_file_content",
  "multi_replace_file_content",
  "write_to_file",
  "apply_patch",
  "notebookedit",
]);

/**
 * True when an edit only removes dead `// implements ...` traceability
 * comments without adding or removing any functional code lines.
 */
export function isDeadImplementsCommentOnlyDiff(
  removedLines: readonly string[],
  addedLines: readonly string[],
): boolean {
  const nonEmptyAdded = addedLines.filter((line) => line.trim() !== "");
  const nonEmptyRemoved = removedLines.filter((line) => line.trim() !== "");
  if (nonEmptyAdded.length > 0 || nonEmptyRemoved.length === 0) {
    return false;
  }
  return nonEmptyRemoved.every((line) => DEAD_IMPLEMENTS_COMMENT_RE.test(line));
}

/**
 * Extract all target file paths from an `apply_patch` unified patch payload.
 */
export function extractApplyPatchPaths(patchText: string): readonly string[] {
  const seen = new Set<string>();
  const paths: string[] = [];
  for (const match of patchText.matchAll(APPLY_PATCH_PATH_RE)) {
    const raw = match[1]?.trim();
    if (raw && !seen.has(raw)) {
      seen.add(raw);
      paths.push(raw);
    }
  }
  return paths;
}

/**
 * Normalize a Read hook's line window. When `offset` is provided without
 * `limit`, default to reading through EOF (`endLine: Number.POSITIVE_INFINITY`)
 * instead of truncating to a single line.
 */
export function resolveReadLineWindow(
  offset?: number,
  limit?: number,
): { readonly startLine: number; readonly endLine: number } {
  const startLine =
    typeof offset === "number" && Number.isFinite(offset) && offset >= 1
      ? Math.floor(offset)
      : 1;
  if (typeof limit === "number" && Number.isFinite(limit) && limit >= 1) {
    return { startLine, endLine: startLine + Math.floor(limit) - 1 };
  }
  return { startLine, endLine: Number.POSITIVE_INFINITY };
}

/**
 * True only when `filePath` is directly under `<workspaceRoot>/.kb/` (root-only
 * `.kb/` guard — does not trigger on nested worktrees or unrelated `.kb` names).
 */
export function isDirectRootKbPath(
  workspaceRoot: string,
  filePath: string,
): boolean {
  if (!isOwnedByWorkspace(workspaceRoot, filePath)) {
    return false;
  }
  const root = path.resolve(workspaceRoot);
  const resolved = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(root, filePath);
  const rel = path.relative(root, resolved).replace(/\\/g, "/");
  return rel === ".kb" || rel.startsWith(".kb/");
}

/**
 * Non-greedy extractor for `sourceFiles` passed to `kibi check --input -` in
 * a shell command string (e.g. `printf '%s' '{"changed":true,"sourceFiles":["a.ts"]}' | npx --no-install kibi check --input -`).
 */
export function extractShellKibiCheckPaths(
  commandText: string,
): readonly string[] {
  if (!/\bkibi\s+check\b/.test(commandText)) {
    return [];
  }
  const paths: string[] = [];
  const jsonObjects = commandText.match(/\{[^{}]*"sourceFiles"\s*:\s*\[[^\]]*\][^{}]*\}/g);
  if (!jsonObjects) {
    return paths;
  }
  for (const snippet of jsonObjects) {
    try {
      const parsed = JSON.parse(snippet) as { sourceFiles?: unknown };
      if (Array.isArray(parsed.sourceFiles)) {
        for (const entry of parsed.sourceFiles) {
          if (typeof entry === "string" && entry.trim() !== "") {
            paths.push(entry.trim());
          }
        }
      }
    } catch {
      // Ignore non-JSON shell fragments.
    }
  }
  return paths;
}

export interface HookEngine {
  readonly workspaceRoot: string;
  readonly optedIn: boolean;
  readonly stateStore: SessionStateStore;
  onSessionStart(): HookDecision;
  onRead(event: ReadHookEvent): HookDecision;
  onPreToolUse(event: PreToolUseHookEvent): HookDecision;
  onPostToolUse(event: PostToolUseHookEvent): HookDecision;
  onStop(): HookDecision;
}

/**
 * Create a canonical cross-host hook engine shared by Antigravity, Claude Code,
 * Codex, Cursor, OpenCode, Vibe, and ZCode adapters.
 */
export function createHookEngine(options: HookEngineOptions = {}): HookEngine {
  const resolved = resolveKibiWorkspace(options.cwd, options.env);
  const workspaceRoot = resolved.root;
  const optedIn = resolved.optedIn;
  const storeOptions: SessionStateStoreOptions = {
    workspaceRoot,
    sessionId: options.sessionId ?? "default",
    ...(options.stateBaseDir ? { baseDir: options.stateBaseDir } : {}),
  };
  const stateStore = createSessionStateStore(storeOptions);

  const collectTargetPaths = (
    filePath?: string,
    patchText?: string,
  ): readonly string[] => {
    const out: string[] = [];
    if (filePath && filePath.trim() !== "") {
      out.push(filePath.trim());
    }
    if (patchText && patchText.trim() !== "") {
      out.push(...extractApplyPatchPaths(patchText));
    }
    return out;
  };

  const toRepoRelative = (filePath: string): string | null => {
    const full = path.isAbsolute(filePath)
      ? path.resolve(filePath)
      : path.resolve(workspaceRoot, filePath);
    const rel = path.relative(workspaceRoot, full).replace(/\\/g, "/");
    if (rel === "" || rel.startsWith("..") || path.isAbsolute(rel)) {
      return null;
    }
    return rel;
  };

  return {
    workspaceRoot,
    optedIn,
    stateStore,
    onSessionStart(): HookDecision {
      if (!optedIn) {
        return { action: "allow" };
      }
      return { action: "allow", advisory: SESSION_BRIEF };
    },
    onRead(event: ReadHookEvent): HookDecision {
      if (!optedIn) {
        return { action: "allow" };
      }
      if (!isOwnedByWorkspace(workspaceRoot, event.filePath)) {
        return { action: "allow" };
      }
      const rel = toRepoRelative(event.filePath);
      if (rel && !rel.startsWith(".kb/")) {
        resolveReadLineWindow(event.offset, event.limit);
        stateStore.recordRead(rel);
      }
      return { action: "allow" };
    },
    onPreToolUse(event: PreToolUseHookEvent): HookDecision {
      if (!optedIn) {
        return { action: "allow" };
      }
      const normalizedTool = event.toolName.trim().toLowerCase();
      if (!MUTATING_TOOL_NAMES.has(normalizedTool)) {
        return { action: "allow" };
      }
      if (
        event.removedLines &&
        event.addedLines &&
        isDeadImplementsCommentOnlyDiff(event.removedLines, event.addedLines)
      ) {
        return { action: "allow" };
      }
      const targets = collectTargetPaths(event.filePath, event.patchText);
      for (const target of targets) {
        if (isDirectRootKbPath(workspaceRoot, target)) {
          return {
            action: "block",
            reason: `Kibi: direct edits to ${toRepoRelative(target) ?? target} are blocked; use Kibi operations (kb_upsert, kb_record, kb_delete) instead.`,
          };
        }
      }
      return { action: "allow" };
    },
    onPostToolUse(event: PostToolUseHookEvent): HookDecision {
      if (!optedIn) {
        return { action: "allow" };
      }
      if (
        isKibiMcpToolName(event.toolName) &&
        /kb_check$/i.test(event.toolName)
      ) {
        const sourceFiles = event.toolInput?.sourceFiles;
        if (Array.isArray(sourceFiles)) {
          const checked = sourceFiles
            .filter((item): item is string => typeof item === "string")
            .filter((item) => isOwnedByWorkspace(workspaceRoot, item))
            .map((item) => toRepoRelative(item))
            .filter((item): item is string => item !== null);
          if (checked.length > 0) {
            stateStore.recordImpactCheck(checked);
          }
        }
        return { action: "allow" };
      }

      if (event.commandText) {
        const checked = extractShellKibiCheckPaths(event.commandText)
          .filter((item) => isOwnedByWorkspace(workspaceRoot, item))
          .map((item) => toRepoRelative(item))
          .filter((item): item is string => item !== null);
        if (checked.length > 0) {
          stateStore.recordImpactCheck(checked);
        }
        return { action: "allow" };
      }

      const normalizedTool = event.toolName.trim().toLowerCase();
      if (!MUTATING_TOOL_NAMES.has(normalizedTool)) {
        return { action: "allow" };
      }
      const targets = collectTargetPaths(event.filePath, event.patchText);
      for (const target of targets) {
        if (!isOwnedByWorkspace(workspaceRoot, target)) {
          continue;
        }
        if (isDirectRootKbPath(workspaceRoot, target)) {
          continue;
        }
        const rel = toRepoRelative(target);
        if (rel) {
          stateStore.recordEdit(rel);
        }
      }
      return { action: "allow" };
    },
    onStop(): HookDecision {
      if (!optedIn) {
        return { action: "allow" };
      }
      const unchecked = stateStore
        .getUncheckedEdits()
        .filter((rel) => isOwnedByWorkspace(workspaceRoot, rel));
      if (unchecked.length === 0) {
        return { action: "allow" };
      }
      return {
        action: "block",
        reason: `Kibi: ${unchecked.length} source file(s) changed this session without a Kibi impact check: ${unchecked.join(", ")}. Run kb_check({changed:true, sourceFiles:${JSON.stringify(unchecked)}}) before finishing.`,
      };
    },
  };
}
