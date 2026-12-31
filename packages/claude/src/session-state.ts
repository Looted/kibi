import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { type KbEffect, kbEffectOf } from "@getkibi/agent-core/kb-mcp-tools";
import { stateKeyPath } from "@getkibi/agent-core/session-state-store";

/**
 * Per-session hook memory, stored as an append-only JSONL journal.
 *
 * Claude Code runs hooks for parallel tool calls concurrently, so a
 * read-modify-write JSON file would lose updates. Each hook instead appends
 * one small event line (a single O_APPEND write) and state is the replay of
 * the journal. The journal lives under `CLAUDE_PLUGIN_DATA`, keyed by the
 * hashed workspace root and session id, so sessions and worktrees never see
 * each other's state.
 */

export type SessionEvent =
  /** A snippet was shown for a path (`read` or `edit` surface). */
  | { kind: "shown"; surface: "read" | "edit"; path: string }
  /** A one-per-session notice was shown. */
  | { kind: "notice"; name: string }
  /** The agent used Kibi; paths/ids it explored. */
  | {
      kind: "kb";
      operation: string;
      /** What the call wrote (absent in older journals: the operation's own effect). */
      effect?: KbEffect;
      paths: string[];
      ids: string[];
    }
  /**
   * A file was changed by an edit tool or a shell command. `edit`
   * fingerprints the edit that landed (absent in older journals): only the
   * edit the person was asked about confirms its firm requirements.
   */
  | { kind: "edited"; path: string; pathKind: string; edit?: string }
  /** A shell command started (epoch milliseconds), to attribute its writes. */
  | { kind: "command_started"; at: number }
  /** A check acknowledged pending edits (all of them when `all`). */
  | { kind: "checked"; paths: string[]; all: boolean }
  /** A Stop reminder named these paths. */
  | { kind: "reminded"; paths: string[] }
  /**
   * The host dropped the conversation context (SessionStart after a compact
   * or clear), so everything shown so far is gone from the model's view.
   */
  | { kind: "context_reset" }
  /**
   * The person submitted a prompt: its topic words, whether it reads as a
   * rule or decision ("must", "never", "from now on"), and the phrase that
   * makes it read so (empty when it does not; absent in older journals).
   */
  | {
      kind: "prompt";
      words: string[];
      rule: boolean;
      phrase?: string;
      reason?: string | undefined;
    }
  /**
   * An edit of `path` was put to the person because it changes code that
   * implements these firm requirements, at `at` (epoch milliseconds; absent
   * in older journals). `edit` fingerprints the asked edit (absent in older
   * journals), so a receipt lets only that edit through.
   */
  | {
      kind: "firm_asked";
      path: string;
      ids: string[];
      at?: number;
      edit?: string;
    }
  /**
   * The retried edit of `path` passed because a keeps receipt covered these
   * requirements, not because the person allowed it, so landing it confirms
   * nothing.
   */
  | { kind: "firm_reviewed"; path: string; ids: string[] }
  /** A tool call arrived without an id (see HookInput.callId). */
  | { kind: "unnamed_call" }
  /**
   * PreToolUse context the host may not have shown, kept until a PostToolUse
   * can say it.
   */
  | { kind: "held"; text: string }
  /** The held context was said. */
  | { kind: "held_said" };

export type SessionState = {
  shownRead: Set<string>;
  shownEdit: Set<string>;
  notices: Set<string>;
  kbUsed: boolean;
  exploredPaths: Set<string>;
  exploredIds: Set<string>;
  /** Edited source paths not yet acknowledged by a later check. */
  pendingSource: string[];
  reminded: Set<string>;
  /** Start of the latest shell command, when one was recorded. */
  commandStartedAt: number | undefined;
  /** Topic words of the latest prompt. */
  requestWords: string[];
  /** The phrase of the latest prompt this session that read as a rule. */
  rulePhrase: string | undefined;
  /** The reason that prompt gave ("because ...", "so that ..."), if any. */
  ruleReason: string | undefined;
  /** Firm requirements whose edit was put to the person, by edited path. */
  firmAsked: Map<string, string[]>;
  /**
   * When this session last put an edit of each firm requirement's code to
   * the person (epoch milliseconds): a keeps receipt recorded since lets the
   * retried edit through.
   */
  firmAskedAt: Map<string, number>;
  /**
   * The fingerprint of the edit last put to the person for each firm
   * requirement: a keeps receipt lets only a retry of that edit through.
   */
  firmAskedEdit: Map<string, string>;
  /** Firm requirements the person let an edit change this session. */
  firmConfirmed: Set<string>;
  /** True once any source file was changed this session. */
  sourceEdited: boolean;
  /** True once the agent wrote to the knowledge base this session. */
  kbRecorded: boolean;
  /**
   * How often the host dropped the conversation context: requirement rows
   * shown before a reset may be shown again after it.
   */
  contextResets: number;
  /** True once a tool call of this session arrived without an id. */
  unnamedCalls: boolean;
  /** PreToolUse context still to be said by a PostToolUse. */
  held: string[];
};

const JOURNAL = "session.jsonl";

export function workspaceDataDir(
  pluginData: string | undefined,
  workspaceRoot: string,
): string | undefined {
  if (!pluginData) return undefined;
  const key = createHash("sha256")
    .update(stateKeyPath(path.resolve(workspaceRoot)))
    .digest("hex")
    .slice(0, 32);
  return path.join(pluginData, "workspaces", key);
}

export function sessionDir(
  workspaceDir: string | undefined,
  sessionId: string | undefined,
): string | undefined {
  if (!workspaceDir) return undefined;
  const trimmed = sessionId?.trim() ?? "";
  const key =
    trimmed.length > 0
      ? createHash("sha256").update(trimmed).digest("hex").slice(0, 32)
      : "unattributed";
  return path.join(workspaceDir, "sessions", key);
}

export function emptySessionState(): SessionState {
  return {
    shownRead: new Set(),
    shownEdit: new Set(),
    notices: new Set(),
    kbUsed: false,
    exploredPaths: new Set(),
    exploredIds: new Set(),
    pendingSource: [],
    reminded: new Set(),
    commandStartedAt: undefined,
    requestWords: [],
    rulePhrase: undefined,
    ruleReason: undefined,
    firmAsked: new Map(),
    firmAskedAt: new Map(),
    firmAskedEdit: new Map(),
    firmConfirmed: new Set(),
    sourceEdited: false,
    kbRecorded: false,
    contextResets: 0,
    unnamedCalls: false,
    held: [],
  };
}

export function applyEvent(state: SessionState, event: SessionEvent): void {
  switch (event.kind) {
    case "shown":
      (event.surface === "read" ? state.shownRead : state.shownEdit).add(
        event.path,
      );
      return;
    case "notice":
      state.notices.add(event.name);
      return;
    case "kb":
      state.kbUsed = true;
      if (
        (event.effect ?? kbEffectOf(event.operation)) === "writes-requirement"
      )
        state.kbRecorded = true;
      for (const explored of event.paths) state.exploredPaths.add(explored);
      for (const id of event.ids) state.exploredIds.add(id);
      return;
    case "edited": {
      // The asked edit reached PostToolUse, so the person allowed it and
      // accepted the firm requirements its confirmation named. Any other
      // edit of the file (one that changes no firm code, after the person
      // declined the asked one) confirms nothing.
      const asked = state.firmAsked.get(event.path);
      if (asked !== undefined && event.edit !== undefined)
        for (const id of asked)
          if (state.firmAskedEdit.get(id) === event.edit)
            state.firmConfirmed.add(id);
      state.firmAsked.delete(event.path);
      if (event.pathKind !== "source") return;
      state.sourceEdited = true;
      // A later edit invalidates an earlier check and reminder for the path.
      state.pendingSource = [
        ...state.pendingSource.filter((pending) => pending !== event.path),
        event.path,
      ];
      state.reminded.delete(event.path);
      return;
    }
    case "checked":
      state.pendingSource = event.all
        ? []
        : state.pendingSource.filter(
            (pending) => !event.paths.includes(pending),
          );
      return;
    case "reminded":
      for (const reminded of event.paths) state.reminded.add(reminded);
      return;
    case "command_started":
      state.commandStartedAt = Math.max(state.commandStartedAt ?? 0, event.at);
      return;
    case "prompt":
      state.requestWords = event.words;
      if (event.phrase) {
        state.rulePhrase = event.phrase;
        state.ruleReason = event.reason || undefined;
      }
      return;
    case "firm_asked":
      // One prompt is put at a time: an earlier prompt for this same edit
      // that named other files was not the one the person answers, so what
      // it named stays unconfirmed.
      if (event.edit !== undefined)
        for (const [askedPath, askedIds] of state.firmAsked) {
          if (askedPath === event.path) continue;
          const left = askedIds.filter(
            (id) => state.firmAskedEdit.get(id) !== event.edit,
          );
          if (left.length > 0) state.firmAsked.set(askedPath, left);
          else state.firmAsked.delete(askedPath);
        }
      state.firmAsked.set(event.path, [
        ...new Set([...(state.firmAsked.get(event.path) ?? []), ...event.ids]),
      ]);
      if (event.at !== undefined)
        for (const id of event.ids) state.firmAskedAt.set(id, event.at);
      for (const id of event.ids)
        if (event.edit === undefined) state.firmAskedEdit.delete(id);
        else state.firmAskedEdit.set(id, event.edit);
      return;
    case "firm_reviewed": {
      const left = (state.firmAsked.get(event.path) ?? []).filter(
        (id) => !event.ids.includes(id),
      );
      if (left.length > 0) state.firmAsked.set(event.path, left);
      else state.firmAsked.delete(event.path);
      return;
    }
    case "context_reset":
      state.contextResets++;
      // Snippets, notices and Kibi lookups shown before the reset are no
      // longer in context, so they may be shown again. Pending edits and
      // their reminders describe work done, not context, and are kept.
      state.shownRead.clear();
      state.shownEdit.clear();
      state.notices.clear();
      state.exploredPaths.clear();
      state.exploredIds.clear();
      state.held = [];
      return;
    case "unnamed_call":
      state.unnamedCalls = true;
      return;
    case "held":
      state.held.push(event.text);
      return;
    case "held_said":
      state.held = [];
      return;
  }
}

/**
 * The session journal of the session directory `dir`, as a list so a host
 * without one passes none.
 */
export function sessionJournal(dir: string | undefined): string[] {
  return dir ? [path.join(dir, JOURNAL)] : [];
}

export function loadSessionState(dir: string | undefined): SessionState {
  const state = emptySessionState();
  if (!dir) return state;
  let journal: string;
  try {
    journal = fs.readFileSync(path.join(dir, JOURNAL), "utf8");
  } catch {
    return state;
  }
  for (const line of journal.split("\n")) {
    // An empty line fails to parse like a torn one.
    try {
      applyEvent(state, JSON.parse(line) as SessionEvent);
    } catch {
      // A torn or foreign line is skipped; the rest of the journal still applies.
    }
  }
  return state;
}

export function appendSessionEvents(
  dir: string | undefined,
  events: readonly SessionEvent[],
): void {
  if (!dir || events.length === 0) return;
  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.appendFileSync(
      path.join(dir, JOURNAL),
      events.map((event) => `${JSON.stringify(event)}\n`).join(""),
    );
  } catch {
    // Hook memory is best effort; failure means a snippet may repeat.
  }
}
