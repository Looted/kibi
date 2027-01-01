/**
 * Kibi's warn-during-work hooks for OpenClaw. One plugin serves the whole
 * Gateway: each tool call is matched to the Kibi project that owns the files
 * it names, and each session keeps one hook engine per project. Nothing here
 * asks for approval, and the only call blocked is one that opens a pull
 * request or marks one ready while an assumption is open.
 */
import { createHash } from "node:crypto";
import path from "node:path";

import { pullRequestRefusal } from "@getkibi/agent-core/assumptions";
import { shellKibiChecks } from "@getkibi/agent-core/bash-command";
import { checkoutSessionNote } from "@getkibi/agent-core/checkout-hooks";
import {
  type DecisionSession,
  awaitsPerson,
  claimGuardedChangeNotice,
  claimWaitingNote,
  confirmFirmEdits,
  firmEditNotice,
  firmRequirementsTouched,
  firmReviewInput,
  settleFirmRequirements,
  settledFirmRequirements,
} from "@getkibi/agent-core/decision-guard";
import {
  type HookEngine,
  type ToolHookEvent,
  createHookEngine,
} from "@getkibi/agent-core/hook-engine";
import {
  KIBI_WORKSPACE_ARGUMENT,
  canonicalKbToolName,
} from "@getkibi/agent-core/kb-mcp-tools";
import { kbSchemaHookGate } from "@getkibi/agent-core/kb-schema";
import { loadKnowledgeIndex } from "@getkibi/agent-core/knowledge-index";
import {
  type GuardedChange,
  guardedChangeNotice,
  guardedChangeOf,
  guardedChangeOfShellCommand,
} from "@getkibi/agent-core/level-guard";
import { isSourceImpactRelevantPath } from "@getkibi/agent-core/path-policy";
import { pluginOfferSessionNote } from "@getkibi/agent-core/plugin-offers";
import {
  createEntitySummarizer,
  editFocus,
  fileKnowledgeSnippet,
} from "@getkibi/agent-core/snippets";
import { ownedRelativePath } from "@getkibi/agent-core/workspace-optin";

import {
  EDIT_TOOLS,
  type ToolParams,
  baseDirectory,
  execCommand,
  kibiToolName,
  namedPaths,
  projectOf,
  replacementInput,
  stringField,
  touchedProjects,
} from "./tool-call.js";

/*
 * The part of OpenClaw's plugin API this plugin uses, as OpenClaw 2026.12.20
 * declares it. The plugin imports nothing from `openclaw`: a plain entry
 * object is what `definePluginEntry` returns, and the Gateway supplies `api`.
 */

export interface HookContext {
  readonly sessionKey?: string;
  readonly sessionId?: string;
  readonly runId?: string;
  /** Where the turn's prompt came from; set by the host, not by its text. */
  readonly inputProvenance?: {
    readonly kind?: string;
    readonly sourceTool?: string;
    /** The run that launched the command an exec completion is about. */
    readonly runId?: string;
  };
}

export interface PromptBuildEvent {
  readonly prompt?: string;
}

export interface BeforeToolCallEvent {
  readonly toolName: string;
  readonly params: Record<string, unknown>;
  readonly toolCallId?: string;
  readonly derivedPaths?: readonly string[];
}

/**
 * This plugin rewrites params, and blocks only a pull request held back by an
 * open assumption. It never asks for approval.
 */
export interface BeforeToolCallResult {
  readonly params?: Record<string, unknown>;
  readonly block?: boolean;
  readonly blockReason?: string;
}

export interface ToolResult {
  readonly content?: readonly unknown[];
  readonly details?: unknown;
}

export interface ToolResultEvent {
  readonly toolCallId: string;
  readonly toolName: string;
  readonly args: Record<string, unknown>;
  /** The agent's own workspace unless the session is bound to a project. */
  readonly cwd?: string;
  readonly isError?: boolean;
  readonly result: ToolResult;
}

export interface FinalizeEvent {
  readonly sessionId?: string;
  readonly sessionKey?: string;
  readonly stopHookActive?: boolean;
}

export interface PromptResult {
  readonly appendContext: string;
}

export interface SessionEndEvent {
  readonly sessionKey?: string;
  readonly sessionId?: string;
  readonly reason?: string;
}

export interface FinalizeResult {
  readonly action: "revise";
  readonly reason: string;
  readonly retry: {
    readonly instruction: string;
    readonly maxAttempts: number;
  };
}

export interface PluginApi {
  on(
    hook: "before_tool_call",
    handler: (
      event: BeforeToolCallEvent,
      context: HookContext,
    ) => BeforeToolCallResult | undefined,
    options?: { readonly priority?: number },
  ): void;
  on(
    hook: "before_agent_finalize",
    handler: (
      event: FinalizeEvent,
      context?: HookContext,
    ) => FinalizeResult | undefined,
  ): void;
  on(
    hook: "before_prompt_build",
    handler: (
      event: PromptBuildEvent,
      context?: HookContext,
    ) => PromptResult | undefined,
  ): void;
  on(
    hook: "session_end",
    handler: (event: SessionEndEvent, context?: HookContext) => undefined,
  ): void;
  registerAgentToolResultMiddleware(
    middleware: (
      event: ToolResultEvent,
      context: HookContext,
    ) => { result: ToolResult } | undefined,
    options: { readonly runtimes: readonly "openclaw"[] },
  ): void;
}

export interface KibiOpenClawOptions {
  readonly env?: NodeJS.ProcessEnv;
  /** Where session state lives; defaults to a per-user temp directory. */
  readonly stateBaseDir?: string;
}

/** Calls whose result has not arrived yet; the oldest are dropped. */
export const MAX_PENDING_CALLS = 256;

export interface Project {
  readonly engine: HookEngine;
  briefed: boolean;
}

export interface Session {
  readonly id: string;
  /** The Kibi project of the session's last call that named one. */
  current?: string;
  /** The working directory of the session's last finished call. */
  cwd?: string;
  readonly projects: Map<string, Project>;
  /** Stop reminders not yet seen to be answered, by project. */
  readonly owed: Map<string, Reminder>;
  /** `exec` commands still running when their call returned, by process id. */
  readonly yielded: Map<string, YieldedExec>;
}

export interface YieldedExec {
  readonly runId: string | undefined;
  readonly params: ToolParams;
  /** Where a Kibi check among them counts once it passes; else empty. */
  readonly checks: readonly { readonly root: string; readonly base: string }[];
  /** Files written while it ran, which its result does not cover. */
  readonly editedLater: Set<string>;
}

export interface Reminder {
  readonly text: string;
  readonly files: readonly string[];
  /** The reminder holds a choice only the person can make. */
  readonly waiting?: boolean;
}

export interface PendingCall {
  readonly params: ToolParams;
  readonly notes: readonly string[];
}

/** What one Gateway's plugin instance remembers between hooks. */
export interface PluginState {
  readonly env: NodeJS.ProcessEnv;
  readonly stateBaseDir: string | undefined;
  readonly sessions: Map<string, Session>;
  readonly pending: Map<string, PendingCall>;
}

function sessionKeyOf(...sources: (HookContext | undefined)[]): string {
  for (const source of sources) {
    if (source?.sessionKey) return source.sessionKey;
  }
  for (const source of sources) {
    if (source?.sessionId) return source.sessionId;
  }
  return "default";
}

/** A state-store session id that holds no path or separator character. */
export function safeSessionId(sessionKey: string): string {
  return `openclaw-${createHash("sha256").update(sessionKey).digest("hex").slice(0, 32)}`;
}

/** Runs a hook body; a failure of Kibi never fails the agent's tool call. */
function quietly<T>(body: () => T): T | undefined {
  try {
    return body();
  } catch {
    return undefined;
  }
}

function decisionSession(engine: HookEngine): DecisionSession {
  return {
    stateDir: path.dirname(engine.stateStore.sessionsDir),
    sessionId: engine.stateStore.sessionId,
  };
}

/** A call as the hook engine reads it: the file, patch or command it names. */
function engineEvent(
  toolName: string,
  params: ToolParams,
  cwd: string,
): ToolHookEvent {
  const command = execCommand(toolName, params);
  const filePath = stringField(params, "path");
  const patchText = stringField(params, "input");
  return {
    toolName,
    toolInput: params,
    cwd,
    ...(command === undefined ? {} : { commandText: command }),
    ...(filePath === undefined ? {} : { filePath }),
    ...(patchText === undefined ? {} : { patchText }),
  };
}

function exitCodeOf(event: ToolResultEvent): number | undefined {
  const details = event.result.details as { exitCode?: unknown } | undefined;
  const exitCode = details?.exitCode;
  return typeof exitCode === "number" ? exitCode : undefined;
}

function failed(event: ToolResultEvent): boolean {
  return event.isError === true || (exitCodeOf(event) ?? 0) !== 0;
}

/**
 * Whether the call is known to have succeeded. An `exec` still running when
 * it yields reports no exit code, so it has not passed anything yet.
 */
function succeeded(event: ToolResultEvent): boolean {
  if (failed(event)) return false;
  return event.toolName !== "exec" || exitCodeOf(event) !== undefined;
}

function sessionFor(state: PluginState, key: string): Session {
  let session = state.sessions.get(key);
  if (!session) {
    session = {
      id: safeSessionId(key),
      projects: new Map(),
      owed: new Map(),
      yielded: new Map(),
    };
    state.sessions.set(key, session);
  }
  return session;
}

function projectFor(
  state: PluginState,
  session: Session,
  root: string,
): Project {
  let project = session.projects.get(root);
  if (!project) {
    project = {
      engine: createHookEngine({
        cwd: root,
        sessionId: session.id,
        env: {},
        ...(state.stateBaseDir ? { stateBaseDir: state.stateBaseDir } : {}),
      }),
      briefed: false,
    };
    session.projects.set(root, project);
  }
  return project;
}

/** The session brief, the first time a session reaches a project. */
export function sessionBrief(
  state: PluginState,
  session: Session,
  root: string,
): string | undefined {
  const project = projectFor(state, session, root);
  if (project.briefed) return undefined;
  project.briefed = true;
  const gate = kbSchemaHookGate(root, "session-start");
  if (gate.refused) return `Kibi project ${root}:\n${gate.notice}`;
  return [
    `Kibi project ${root}:`,
    project.engine.onSessionStart().advisory,
    `Kibi tools are the kibi__kb_* tools; a call without ${KIBI_WORKSPACE_ARGUMENT} is answered for the project you last worked in.`,
    checkoutSessionNote(root),
    // The Gateway's Kibi server runs unattached, so only the brief carries it.
    pluginOfferSessionNote(root),
  ]
    .filter(Boolean)
    .join("\n");
}

/** Warnings about firm requirements and decisions the person makes. */
export function warnBeforeEdit(
  state: PluginState,
  session: Session,
  root: string,
  event: BeforeToolCallEvent,
  base: string | undefined,
): string[] {
  if (kbSchemaHookGate(root, "other").refused) return [];
  const { toolName, params } = event;
  const engine = projectFor(state, session, root).engine;
  const guard = decisionSession(engine);
  const input = replacementInput(params);
  const changes: (GuardedChange | undefined)[] = [];
  const command = execCommand(toolName, params);
  if (command !== undefined) {
    changes.push(guardedChangeOfShellCommand(root, command, base ?? root));
  }
  const relatives = namedPaths({
    toolName,
    params,
    base,
    derivedPaths: event.derivedPaths,
  })
    .map((file) => ownedRelativePath(root, file))
    .filter((relative): relative is string => relative !== undefined);
  if (EDIT_TOOLS.has(toolName)) {
    for (const relativePath of relatives) {
      changes.push(
        guardedChangeOf({
          workspaceRoot: root,
          toolName,
          toolInput: input,
          relativePath,
        }),
      );
    }
  }
  const notes = changes
    .filter((change): change is GuardedChange => change !== undefined)
    .filter((change) => claimGuardedChangeNotice(guard, change))
    .map(guardedChangeNotice);

  const writes = EDIT_TOOLS.has(toolName) || command !== undefined;
  if (!writes || !confirmFirmEdits(state.env)) return notes;
  const sources = relatives.filter(isSourceImpactRelevantPath);
  if (sources.length === 0) return notes;
  const index = loadKnowledgeIndex(root);
  const summarize = createEntitySummarizer(root);
  for (const relative of sources) {
    const absolute = path.join(root, relative);
    const focus = editFocus(absolute, input, base ?? root);
    const { ids, symbol, targets } = firmRequirementsTouched({
      symbols: index.files[relative] ?? [],
      focus,
      wholeFile: focus === undefined,
      absolutePath: absolute,
      summarize,
      confirmed: settledFirmRequirements(guard),
    });
    if (ids.length === 0) continue;
    settleFirmRequirements(guard, ids);
    notes.push(
      firmEditNotice(
        symbol ? `${symbol.title} in ${relative}` : relative,
        ids.map(summarize),
        firmReviewInput(relative, targets, root),
      ),
    );
  }
  return notes;
}

/**
 * Why a call that opens a pull request or marks one ready may not run while an
 * assumption is open. It is judged by the projects the call touches. A call
 * that names no file or directory, as a pull request tool does, is judged by
 * the project the session last worked in.
 */
function heldPullRequest(
  session: Session,
  event: BeforeToolCallEvent,
  roots: readonly string[],
  base: string | undefined,
): string | undefined {
  const nowhere =
    execCommand(event.toolName, event.params) === undefined ||
    base === undefined;
  const judged =
    roots.length === 0 && nowhere && session.current !== undefined
      ? [session.current]
      : roots;
  return judged
    .filter((root) => !kbSchemaHookGate(root, "other").refused)
    .map((root) => pullRequestRefusal(root, event.toolName, event.params))
    .find((reason) => reason !== undefined);
}

export function beforeToolCall(
  state: PluginState,
  event: BeforeToolCallEvent,
  context: HookContext,
): BeforeToolCallResult | undefined {
  const key = sessionKeyOf(context);
  const session = sessionFor(state, key);
  const kibiTool = kibiToolName(event.toolName);
  let params: ToolParams = event.params;
  const notes: string[] = [];
  let rewritten: BeforeToolCallResult | undefined;
  if (kibiTool !== undefined) {
    const named = stringField(params, KIBI_WORKSPACE_ARGUMENT);
    let root = named === undefined ? undefined : projectOf(named);
    if (root !== undefined) session.current = root;
    if (named === undefined && session.current !== undefined) {
      root = session.current;
      params = { ...params, [KIBI_WORKSPACE_ARGUMENT]: root };
      rewritten = { params: { ...params } };
    }
    const change =
      root === undefined || kbSchemaHookGate(root, "other").refused
        ? undefined
        : guardedChangeOf({
            workspaceRoot: root,
            toolName: canonicalKbToolName(kibiTool),
            toolInput: params,
          });
    if (
      change !== undefined &&
      claimGuardedChangeNotice(
        decisionSession(projectFor(state, session, root as string).engine),
        change,
      )
    ) {
      notes.push(guardedChangeNotice(change));
    }
  } else {
    const roots = touchedProjects({
      toolName: event.toolName,
      params,
      cwd: session.cwd,
      derivedPaths: event.derivedPaths,
    });
    const base = baseDirectory(params, session.cwd);
    const reason = heldPullRequest(session, event, roots, base);
    if (reason !== undefined) return { block: true, blockReason: reason };
    if (roots[0] !== undefined) session.current = roots[0];
    const command = execCommand(event.toolName, params);
    for (const root of roots) {
      const advisory = projectFor(state, session, root).engine.onPreToolUse(
        engineEvent(event.toolName, params, base ?? root),
      ).advisory;
      if (advisory) notes.push(advisory);
      notes.push(...warnBeforeEdit(state, session, root, event, base));
    }
  }
  if (event.toolCallId) {
    state.pending.set(`${key}\n${event.toolCallId}`, { params, notes });
    for (const stale of state.pending.keys()) {
      if (state.pending.size <= MAX_PENDING_CALLS) break;
      state.pending.delete(stale);
    }
  }
  return rewritten;
}

function detailsOf(event: ToolResultEvent) {
  return (event.result.details ?? {}) as {
    status?: unknown;
    sessionId?: unknown;
  };
}

/** A yielded command ended: a passing Kibi check now counts like any other. */
function settleYielded(
  state: PluginState,
  session: Session,
  processId: string,
  passed: boolean,
): void {
  const yielded = session.yielded.get(processId);
  if (!yielded) return;
  session.yielded.delete(processId);
  if (!passed) return;
  for (const { root, base } of yielded.checks) {
    const { engine } = projectFor(state, session, root);
    const unchecked = new Set(engine.stateStore.getUncheckedEdits());
    engine.onPostToolUse({
      ...engineEvent("exec", yielded.params, base),
      exitCode: 0,
    });
    for (const file of yielded.editedLater) {
      const relative = ownedRelativePath(root, file);
      if (relative !== undefined && unchecked.has(relative)) {
        engine.stateStore.recordEdit(relative);
      }
    }
  }
}

/** Follows yielded commands through the calls that start, pass and end them. */
export function trackYielded(
  state: PluginState,
  session: Session,
  call: {
    readonly event: ToolResultEvent;
    readonly params: ToolParams;
    readonly roots: readonly string[];
    readonly runId: string | undefined;
  },
): void {
  const { event, params, roots, runId } = call;
  const { toolName } = event;
  const base = baseDirectory(params, event.cwd);
  if (toolName === "exec" || (EDIT_TOOLS.has(toolName) && !failed(event))) {
    const written = namedPaths({ toolName, params, base });
    for (const { editedLater } of session.yielded.values()) {
      for (const file of written) editedLater.add(file);
    }
  }
  const { status, sessionId } = detailsOf(event);
  if (typeof sessionId !== "string") return;
  if (toolName === "process" && status !== "running") {
    const passed = status === "completed" && exitCodeOf(event) === 0;
    settleYielded(state, session, sessionId, passed);
  }
  if (toolName !== "exec" || status !== "running") return;
  const command = execCommand(toolName, params) ?? "";
  const checks = roots
    .map((root) => ({ root, base: base ?? root }))
    .filter(
      ({ root, base }) => shellKibiChecks(command, base, root).length > 0,
    );
  session.yielded.set(sessionId, {
    runId,
    params,
    checks,
    editedLater: new Set(),
  });
  for (const stale of session.yielded.keys()) {
    if (session.yielded.size <= MAX_PENDING_CALLS) break;
    session.yielded.delete(stale);
  }
}

/**
 * The first header of an exec completion turn, in every form OpenClaw 2026.12.20
 * writes one: bare, `:`, `with no output.`, and the two for a shortened output.
 */
const EXEC_COMPLETION =
  /^\[OpenClaw exec completion\]\nExec (completed|failed) \(([^\s(),]{1,8}), (code \d+|signal \S+|unknown exit code), [^()\n]*\)(?::|, last \d+ of \d+ output chars(?: \(process log has the rest\))?:| with no output\.)?(?=\n|$)/;

/**
 * Settles the yielded command a completion turn reports first. OpenClaw wakes
 * the session with text only: one entry per finished command, a header and then
 * its raw output, joined by newlines. Output can hold a line that reads like a
 * header, so only the header that opens the turn is known to be OpenClaw's; a
 * command batched behind another stays owed. The text is read only when the
 * host marks the turn as coming from `exec`, and the header's 8 characters of
 * the process id must match one command of the launching run.
 */
export function settleCompletions(
  state: PluginState,
  event: PromptBuildEvent,
  context: HookContext | undefined,
): void {
  const session = state.sessions.get(sessionKeyOf(context));
  const source = context?.inputProvenance;
  if (!session || source?.kind !== "internal_system") return;
  if (source.sourceTool !== "exec") return;
  const header = EXEC_COMPLETION.exec(event.prompt ?? "");
  if (!header) return;
  const [, verb, name, exit] = header;
  const named = [...session.yielded].filter(
    ([id, { runId }]) => id.slice(0, 8) === name && runId === source.runId,
  );
  if (named.length !== 1) return;
  const passed = verb === "completed" && exit === "code 0";
  settleYielded(state, session, named[0]?.[0] as string, passed);
}

/** The requirements linked to each file an edit changed. */
export function editSnippets(
  root: string,
  toolName: string,
  params: ToolParams,
  base: string,
): string[] {
  if (kbSchemaHookGate(root, "other").refused) return [];
  if (!EDIT_TOOLS.has(toolName) && toolName !== "exec") return [];
  const files = namedPaths({ toolName, params, base })
    .map((file) => ownedRelativePath(root, file))
    .filter((relative): relative is string => relative !== undefined);
  if (files.length === 0) return [];
  const index = loadKnowledgeIndex(root);
  const summarize = createEntitySummarizer(root);
  return files.flatMap((relativePath) => {
    const snippet = fileKnowledgeSnippet({
      relativePath,
      symbols: index.files[relativePath] ?? [],
      surface: "edit",
      summarize,
    });
    return snippet ? [snippet] : [];
  });
}

export function afterToolCall(
  state: PluginState,
  event: ToolResultEvent,
  context: HookContext,
): { result: ToolResult } | undefined {
  const key = sessionKeyOf(context);
  const session = sessionFor(state, key);
  const call = state.pending.get(`${key}\n${event.toolCallId}`);
  state.pending.delete(`${key}\n${event.toolCallId}`);
  const params = call?.params ?? event.args;
  if (event.cwd) session.cwd = event.cwd;
  // The engine clears owed edits only for a call that exited with 0.
  const exitCode = succeeded(event) ? 0 : 1;
  const kibiTool = kibiToolName(event.toolName);
  const notes: string[] = [];
  let roots: string[];
  if (kibiTool !== undefined) {
    const named = stringField(params, KIBI_WORKSPACE_ARGUMENT);
    const root = named === undefined ? session.current : projectOf(named);
    roots = root === undefined ? [] : [root];
  } else {
    roots = touchedProjects({
      toolName: event.toolName,
      params,
      cwd: event.cwd,
    });
    if (roots[0] !== undefined) session.current = roots[0];
  }
  for (const root of roots) {
    const opening = sessionBrief(state, session, root);
    if (opening) notes.push(opening);
  }
  notes.push(...(call?.notes ?? []));
  for (const root of roots) {
    const base = baseDirectory(params, event.cwd) ?? root;
    const advisory = projectFor(state, session, root).engine.onPostToolUse({
      ...(kibiTool === undefined
        ? engineEvent(event.toolName, params, base)
        : { toolName: kibiTool, toolInput: params, cwd: root }),
      exitCode,
    }).advisory;
    if (advisory) notes.push(advisory);
    if (!failed(event) && kibiTool === undefined) {
      notes.push(...editSnippets(root, event.toolName, params, base));
    }
  }
  trackYielded(state, session, {
    event,
    params,
    roots,
    runId: context.runId,
  });
  if (notes.length === 0) return undefined;
  return {
    result: {
      ...event.result,
      content: [
        ...(event.result.content ?? []),
        { type: "text", text: notes.join("\n\n") },
      ],
    },
  };
}

/**
 * One reminder covering every project the session left unchecked. OpenClaw
 * drops a revision after a turn that had side effects, so the reminder is
 * also kept for the session's next prompt.
 */
export function remindBeforeFinalize(
  state: PluginState,
  event: FinalizeEvent,
  context: HookContext | undefined,
): FinalizeResult | undefined {
  const session = state.sessions.get(sessionKeyOf(context, event));
  if (!session || event.stopHookActive) return undefined;
  const reminders: string[] = [];
  for (const [root, { engine }] of session.projects) {
    const files = engine.stateStore.getUncheckedEdits();
    const unchecked = engine.onStop().advisory;
    // What only the person can decide is said first.
    const waiting = kbSchemaHookGate(root, "other").refused
      ? undefined
      : claimWaitingNote(decisionSession(engine), root, Boolean(unchecked));
    const advisory = [waiting, unchecked].filter(Boolean).join("\n");
    if (!advisory) continue;
    const text = `In ${root} (pass ${KIBI_WORKSPACE_ARGUMENT}: ${JSON.stringify(root)}): ${advisory}`;
    session.owed.set(root, {
      text,
      files,
      ...(waiting === undefined ? {} : { waiting: true }),
    });
    reminders.push(text);
  }
  if (reminders.length === 0) return undefined;
  const text = reminders.join("\n");
  return {
    action: "revise",
    reason: text,
    retry: { instruction: text, maxAttempts: 1 },
  };
}

/** A reminder whose files are still unchecked when the next prompt is built. */
export function remindAtNextPrompt(
  state: PluginState,
  context: HookContext | undefined,
): PromptResult | undefined {
  const session = state.sessions.get(sessionKeyOf(context));
  if (!session) return undefined;
  const still = [...session.owed].filter(
    ([root, { files, waiting }]) =>
      (waiting === true && awaitsPerson(root)) ||
      projectFor(state, session, root)
        .engine.stateStore.getUncheckedEdits()
        .some((file) => files.includes(file)),
  );
  session.owed.clear();
  if (still.length === 0) return undefined;
  return {
    appendContext: [
      "Kibi, from your last turn:",
      ...still.map(([, { text }]) => text),
    ].join("\n"),
  };
}

function endSession(
  state: PluginState,
  event: SessionEndEvent,
  context: HookContext | undefined,
): undefined {
  const key = sessionKeyOf(context, event);
  // A compacted session continues, but its agent no longer holds the brief.
  if (event.reason === "compaction") {
    for (const project of state.sessions.get(key)?.projects.values() ?? []) {
      project.briefed = false;
    }
  } else {
    state.sessions.delete(key);
  }
  return undefined;
}

export function createKibiOpenClaw(options: KibiOpenClawOptions = {}) {
  const state: PluginState = {
    env: options.env ?? process.env,
    stateBaseDir: options.stateBaseDir,
    sessions: new Map(),
    pending: new Map(),
  };
  return {
    register(api: PluginApi): void {
      api.on(
        "before_tool_call",
        (event, context) =>
          quietly(() => beforeToolCall(state, event, context)),
        { priority: 50 },
      );
      api.registerAgentToolResultMiddleware(
        (event, context) => quietly(() => afterToolCall(state, event, context)),
        { runtimes: ["openclaw"] },
      );
      api.on("before_agent_finalize", (event, context) =>
        quietly(() => remindBeforeFinalize(state, event, context)),
      );
      api.on("before_prompt_build", (event, context) => {
        quietly(() => settleCompletions(state, event, context));
        return quietly(() => remindAtNextPrompt(state, context));
      });
      api.on("session_end", (event, context) =>
        quietly(() => endSession(state, event, context)),
      );
    },
  };
}
