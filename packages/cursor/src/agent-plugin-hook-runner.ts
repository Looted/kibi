#!/usr/bin/env node
/**
 * The hook handler of the portable Agent Plugins 1.1.0 artifact
 * (`agent-plugin/hooks.json`). It reads one portable event from stdin, maps
 * it onto the shared @getkibi/agent-core hook logic and writes the portable
 * result, or nothing when Kibi has nothing to say.
 *
 * Only the portable input fields decide what it does: `hook_event_name`,
 * `session_id`, `cwd`, `prompt`, `continuation_active`, `tool_use_id` and
 * `tool_profile`. No client-specific tool name, input shape or environment
 * variable does, with two exceptions. The `mcp` profile does not name the
 * server, so `tool_name` is read to tell a Kibi call from another server's
 * tool of the same name. And `tool_name` with `tool_input` are read, beside
 * the profile, to tell whether a pending call opens a pull request.
 *
 * It returns one decision on a tool call: `deny` for a call that opens a pull
 * request or marks one ready while an assumption is open. It never returns
 * `allow`, which would skip the client's permission prompt, and it blocks
 * nothing else during work. Any internal failure writes nothing and exits 0.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { pullRequestRefusal } from "@getkibi/agent-core/assumptions";
import {
  commandDeletedPaths,
  commandEditPaths,
  commandReadViews,
  kibiInitLevelTarget,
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
  firmEditAfterNotice,
  firmRequirementsTouched,
  firmReviewInput,
  isRequirementUpsert,
  markDecisionFlag,
  recordRequest,
  requestWords,
  rulePromptNote,
  sessionRulePhrase,
  settleFirmRequirements,
  settledFirmRequirements,
  startDecisionSession,
  statedReason,
} from "@getkibi/agent-core/decision-guard";
import { ensureGitForKibiProject } from "@getkibi/agent-core/hook-engine";
import { createHookEngine } from "@getkibi/agent-core/hook-engine";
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
import { hostKbEffect } from "@getkibi/agent-core/kb-mcp-tools";
import { kbSchemaHookGate } from "@getkibi/agent-core/kb-schema";
import { loadKnowledgeIndex } from "@getkibi/agent-core/knowledge-index";
import {
  type GuardedChange,
  committedContent,
  guardedChangeNotice,
  guardedChangeOf,
  guardedChangeSince,
} from "@getkibi/agent-core/level-guard";
import { classifyPath, toWorkspacePath } from "@getkibi/agent-core/path-policy";
import { pluginOfferSessionNote } from "@getkibi/agent-core/plugin-offers";
import { hookReadRows } from "@getkibi/agent-core/read-context";
import { requirementCandidatesForPath } from "@getkibi/agent-core/requirement-candidates";
import { recordRoute } from "@getkibi/agent-core/route-trace";
import { sessionBriefWith } from "@getkibi/agent-core/session-brief";
import {
  defaultStateBaseDir,
  stateKeyPath,
} from "@getkibi/agent-core/session-state-store";
import {
  createEntitySummarizer,
  editKnowledgeContext,
  implementedRequirementIds,
  unownedSourceNote,
} from "@getkibi/agent-core/snippets";
import { resolveKibiWorkspace } from "@getkibi/agent-core/workspace-optin";

/**
 * The portable result of one event. An absent result is written as no bytes:
 * `{}` is not a valid no-opinion result.
 */
export type AgentPluginHookResult =
  | { additional_context: string }
  | { decision: "deny"; reason: string }
  | { decision: "continue"; reason: string };

export type AgentPluginHookEnvironment = {
  /** Process environment; defaults to process.env. */
  env?: NodeJS.ProcessEnv;
};

/** The line after the shared session brief: where the workflow guidance lives. */
export const AGENT_PLUGIN_SESSION_NOTE =
  "Workflow guidance: the kibi-usage skill (kb_skills with action load, or `npx --no-install kibi skills load kibi-usage`).";

/** Host name of this adapter's telemetry and usage rows. */
const HOST = "agent-plugin";

type Fields = Record<string, unknown>;

type FileOperation = { path: string; from?: string };

/** The parts of a portable `tool_profile` this adapter gives a meaning to. */
export type ToolProfile =
  | { name: "mcp"; operation: string; args: Fields; failed: boolean }
  | { name: "shell"; command: string; exitCode?: number }
  | { name: "file.read"; path: string; failed: boolean }
  | { name: "file.modify"; operations: FileOperation[]; failed: boolean };

export type AgentPluginEvent = {
  event: string;
  sessionId: string | undefined;
  cwd: string;
  prompt: string | undefined;
  continuationActive: boolean;
  toolUseId: string | undefined;
  profile: ToolProfile | undefined;
};

function fieldsOf(value: unknown): Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Fields)
    : {};
}

function text(value: unknown): string | undefined {
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

function modifiedFiles(operations: unknown): FileOperation[] {
  if (!Array.isArray(operations)) return [];
  return operations.flatMap((entry) => {
    const operation = fieldsOf(entry);
    if (operation.kind === "move") {
      const from = text(operation.from);
      const to = text(operation.to);
      return from && to ? [{ path: to, from }] : [];
    }
    const target = text(operation.path);
    return target &&
      (operation.kind === "edit" ||
        operation.kind === "write" ||
        operation.kind === "delete")
      ? [{ path: target }]
      : [];
  });
}

/**
 * The portable view of a call. A profile name this version does not know, or
 * one whose input is not the portable shape, gives none.
 */
export function parseToolProfile(value: unknown): ToolProfile | undefined {
  const profile = fieldsOf(value);
  const input = fieldsOf(profile.input);
  const result = fieldsOf(profile.result);
  const failed = typeof result.error === "string";
  switch (profile.name) {
    case "mcp": {
      const operation = text(input.name);
      return operation
        ? {
            name: "mcp",
            operation,
            args: fieldsOf(input.arguments),
            failed: result.isError === true,
          }
        : undefined;
    }
    case "shell": {
      const command = text(input.command);
      if (!command) return undefined;
      return {
        name: "shell",
        command,
        ...(typeof result.exit_code === "number"
          ? { exitCode: result.exit_code }
          : {}),
      };
    }
    case "file.read": {
      const file = text(input.path);
      return file ? { name: "file.read", path: file, failed } : undefined;
    }
    case "file.modify": {
      const operations = modifiedFiles(input.operations);
      return operations.length > 0
        ? { name: "file.modify", operations, failed }
        : undefined;
    }
    // rationale: falling out of the switch returns undefined as well.
    // Stryker disable next-line ConditionalExpression
    default:
      return undefined;
  }
}

/** One portable event input, or undefined when it names no event or cwd. */
export function parseAgentPluginEvent(
  raw: unknown,
): AgentPluginEvent | undefined {
  const input = fieldsOf(raw);
  const event = text(input.hook_event_name);
  const cwd = text(input.cwd);
  if (!event || !cwd) return undefined;
  return {
    event,
    cwd,
    sessionId: text(input.session_id),
    prompt: text(input.prompt),
    continuationActive: input.continuation_active === true,
    toolUseId: text(input.tool_use_id),
    profile: ofKibi(
      parseToolProfile(input.tool_profile),
      text(input.tool_name),
    ),
  };
}

/**
 * A Kibi tool as clients name it: the whole server name is `kibi` or
 * `kibi-<suffix>`, before the tool in `<server>-kb_x`, `<server>_kb_x`,
 * `<server>__kb_x`, `mcp__<server>__kb_x` (a Claude plugin's server has
 * `plugin_<plugin>_` before its name) or `mcp_<server>.kb_x`. Cursor's
 * `MCP:kb_x` names no server.
 */
const KIBI_TOOL_NAME =
  /^(?:MCP:|kibi(?:-[a-z0-9-]+)?(?:-|_{1,3})|mcp__(?:plugin_[a-z0-9-]+_)?kibi(?:-[a-z0-9-]+)?__|mcp_kibi(?:-[a-z0-9-]+)?\.)kb_[a-z_]+$/i;

/**
 * The profile without an `mcp` call of another server: clients name the server
 * in the tool name, the profile does not.
 */
function ofKibi(
  profile: ToolProfile | undefined,
  toolName: string | undefined,
): ToolProfile | undefined {
  if (profile?.name !== "mcp") return profile;
  const name = String(toolName);
  return KIBI_TOOL_NAME.test(name) && name.endsWith(profile.operation)
    ? profile
    : undefined;
}

/**
 * Where session state lives: the client's persistent directory for this
 * plugin (`PLUGIN_DATA`, which the specification requires), else a per-user
 * temp directory, split by workspace so one project's edits never show up in
 * another's reminder.
 */
export function agentPluginStateDir(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv,
): string {
  const base = env.PLUGIN_DATA?.trim() || defaultStateBaseDir();
  const key = createHash("sha256")
    .update(stateKeyPath(path.resolve(workspaceRoot)))
    .digest("hex")
    .slice(0, 32);
  return path.join(base, "workspaces", key);
}

/** bin/hook-runner.mjs sits one level below the plugin root. */
export function pluginVersion(moduleUrl = import.meta.url): string | null {
  return readPackageVersion(
    path.join(path.dirname(fileURLToPath(moduleUrl)), "..", "plugin.json"),
  );
}

function hashed(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 32);
}

/** Where a session's notices wait for their calls to finish. */
function heldNoticeDir(
  stateDir: string,
  sessionId: string | undefined,
): string {
  return path.join(stateDir, "held-notices", hashed(String(sessionId)));
}

/** The marker of a notice a PreToolUse held for its call's PostToolUse. */
function heldNoticePath(
  stateDir: string,
  sessionId: string | undefined,
  toolUseId: string,
): string {
  return path.join(heldNoticeDir(stateDir, sessionId), hashed(toolUseId));
}

/**
 * Forget the notices of calls that never finished, such as denied ones: at a
 * new request or a stop no call of the session is still waiting.
 */
function dropHeldNotices(
  stateDir: string,
  sessionId: string | undefined,
): void {
  fs.rmSync(heldNoticeDir(stateDir, sessionId), {
    recursive: true,
    force: true,
  });
}

/**
 * A Kibi call that lowers a requirement's evidence can only be told from the
 * requirement as it is before the call, and PreToolUse cannot speak: keep the
 * change for the same call's PostToolUse.
 */
function holdLoweringNotice(
  workspaceRoot: string,
  stateDir: string,
  event: AgentPluginEvent,
): void {
  const { profile, toolUseId } = event;
  // rationale: a profile of another kind names no Kibi operation, so
  // guardedChangeOf finds nothing for it either way.
  // Stryker disable next-line ConditionalExpression
  if (profile?.name !== "mcp" || toolUseId === undefined) return;
  const change = guardedChangeOf({
    workspaceRoot,
    toolName: profile.operation,
    toolInput: profile.args,
  });
  if (change === undefined) return;
  const marker = heldNoticePath(stateDir, event.sessionId, toolUseId);
  fs.mkdirSync(path.dirname(marker), { recursive: true, mode: 0o700 });
  fs.writeFileSync(marker, JSON.stringify(change), { mode: 0o600 });
}

function takeLoweringNotice(
  stateDir: string,
  sessionId: string | undefined,
  toolUseId: string | undefined,
): GuardedChange | undefined {
  if (toolUseId === undefined) return undefined;
  const marker = heldNoticePath(stateDir, sessionId, toolUseId);
  try {
    const change = JSON.parse(fs.readFileSync(marker, "utf8")) as GuardedChange;
    fs.rmSync(marker);
    return change;
  } catch {
    // No notice was held for this call.
  }
  return undefined;
}

/** The notices of changes the person decides, each once per session. */
function guardedNotices(
  session: DecisionSession,
  changes: readonly (GuardedChange | undefined)[],
): string[] {
  return changes
    .filter((change) => change !== undefined)
    .filter((change) => claimGuardedChangeNotice(session, change))
    .map(guardedChangeNotice);
}

/**
 * Changes of the Kibi level or of a requirement's floor among files a call
 * wrote, judged against the last commit since the call has already run. Other
 * files give none.
 */
function changesSinceCommit(
  workspaceRoot: string,
  relativePaths: readonly string[],
): (GuardedChange | undefined)[] {
  return relativePaths.map((relative) =>
    guardedChangeSince(
      workspaceRoot,
      relative,
      committedContent(workspaceRoot, relative),
    ),
  );
}

/**
 * What the agent is told about files it has changed: firm requirements the
 * change may break, then the requirements the files implement, or that a
 * source file has none.
 */
function editContext(
  workspaceRoot: string,
  stateDir: string,
  session: DecisionSession,
  relativePaths: readonly string[],
  env: NodeJS.ProcessEnv,
  trace: HookTrace,
): string[] {
  const targets = relativePaths.filter(
    (relative) => classifyPath(relative) !== "kb",
  );
  const first = targets[0];
  if (first === undefined) return [];
  const index = loadKnowledgeIndex(workspaceRoot, stateDir);
  const summarize = createEntitySummarizer(workspaceRoot);
  trace.pathKind = classifyPath(first);
  trace.requirementIds = implementedRequirementIds(index.files[first] ?? []);
  const notes: string[] = [];
  const words = requestWords(session);
  if (targets.some((relative) => classifyPath(relative) === "source")) {
    markDecisionFlag(session, "source-edited");
    const template = claimRuleCaptureTemplate(session);
    if (template !== undefined) notes.push(template);
  }
  if (confirmFirmEdits(env)) {
    // The portable profile names no lines, so an edit counts as touching the
    // whole file.
    for (const relative of targets) {
      const touched = firmRequirementsTouched({
        symbols: index.files[relative] ?? [],
        focus: undefined,
        wholeFile: true,
        absolutePath: path.join(workspaceRoot, relative),
        summarize,
        confirmed: settledFirmRequirements(session),
      });
      if (touched.ids.length === 0) continue;
      settleFirmRequirements(session, touched.ids);
      notes.push(
        firmEditAfterNotice(
          relative,
          touched.ids.map(summarize),
          firmReviewInput(relative, touched.targets, workspaceRoot),
        ),
      );
      break;
    }
  }
  const knowledge = editKnowledgeContext({
    relativePaths: targets,
    symbolsFor: (relative) => index.files[relative] ?? [],
    summarize,
    stateDir,
    sessionId: session.sessionId,
    workspaceRoot,
    files: index.files,
    noteFor: (relative) =>
      classifyPath(relative) === "source" && index.manifest !== "unreadable"
        ? unownedSourceNote(
            relative,
            requirementCandidatesForPath(
              workspaceRoot,
              relative,
              undefined,
              words,
            ),
          )
        : undefined,
  });
  if (knowledge !== undefined) notes.push(knowledge);
  return notes;
}

/** Requirement rows for the code a read or a shell command put in view. */
function readContext(
  workspaceRoot: string,
  stateDir: string,
  sessionId: string | undefined,
  reads: Parameters<typeof hookReadRows>[0],
  trace: HookTrace,
): string | undefined {
  const rows = hookReadRows(reads, {
    workspaceRoot,
    files: loadKnowledgeIndex(workspaceRoot, stateDir).files,
    isSource: (relative) => classifyPath(relative) === "source",
    summarize: createEntitySummarizer(workspaceRoot),
    stateDir,
    sessionKey: sessionId,
  });
  if (!rows) return undefined;
  trace.action = "read_snippet";
  trace.requirementIds = rows.ids;
  return rows.text;
}

/** Workspace-relative forms of the paths the workspace owns, once each. */
function owned(
  workspaceRoot: string,
  cwd: string,
  paths: readonly string[],
): string[] {
  const relative = paths.map(
    (candidate) => toWorkspacePath(workspaceRoot, candidate, cwd)?.relative,
  );
  return [...new Set(relative.filter((entry) => entry !== undefined))];
}

/** Track a completed call and say what it brings into view. */
function postToolUse(
  workspaceRoot: string,
  stateDir: string,
  event: AgentPluginEvent,
  env: NodeJS.ProcessEnv,
  trace: HookTrace,
): string | undefined {
  const { profile, cwd, sessionId } = event;
  if (profile === undefined) return undefined;
  const engine = createHookEngine({
    cwd,
    env,
    stateBaseDir: path.join(stateDir, "engine"),
    // rationale: an undefined sessionId reads as an absent one.
    // Stryker disable next-line ConditionalExpression
    ...(sessionId === undefined ? {} : { sessionId }),
  });
  const session: DecisionSession = { stateDir, sessionId };
  const notes: string[] = [];
  const remember = (toolName: string, toolInput: Fields): void => {
    if (hostKbEffect(toolName, toolInput) !== "writes-requirement") return;
    markDecisionFlag(session, "kb-recorded");
    if (isRequirementUpsert(toolInput)) {
      markDecisionFlag(session, "requirement-recorded");
    }
  };

  switch (profile.name) {
    case "mcp": {
      const held = takeLoweringNotice(stateDir, sessionId, event.toolUseId);
      // A tool of another server is not Kibi's to judge; the shared checks
      // below know Kibi's operations by name and ignore the rest.
      if (profile.failed) break;
      const toolName = `mcp__kibi__${profile.operation}`;
      engine.onPostToolUse({ toolName, toolInput: profile.args, cwd });
      remember(toolName, profile.args);
      notes.push(...guardedNotices(session, [held]));
      break;
    }
    case "shell": {
      const { command, exitCode } = profile;
      const call = {
        // rationale: the engine reads a shell call from commandText, whatever
        // the tool is called.
        // Stryker disable next-line StringLiteral
        toolName: "shell",
        commandText: command,
        cwd,
        // rationale: an undefined exitCode reads as an absent one.
        // Stryker disable next-line ConditionalExpression
        ...(exitCode === undefined ? {} : { exitCode }),
      };
      const warned = engine.onPreToolUse({
        ...call,
        alreadyRan: true,
      }).advisory;
      if (warned !== undefined) notes.push(warned);
      engine.onPostToolUse(call);
      const succeeded = exitCode === undefined || exitCode === 0;
      if (succeeded) remember("shell", { command });
      const written = owned(workspaceRoot, cwd, commandEditPaths(command, cwd));
      const removed = owned(
        workspaceRoot,
        cwd,
        commandDeletedPaths(command, cwd, workspaceRoot),
      );
      if (removed.some((relative) => classifyPath(relative) === "source")) {
        markDecisionFlag(session, "source-edited");
      }
      const settings =
        succeeded && kibiInitLevelTarget(command) !== undefined
          ? // rationale: the level the last commit set is compared with the
            // level now for either file, so either entry reports the change.
            // Stryker disable next-line StringLiteral
            ["package.json", ".kb/setup.json"]
          : // rationale: a path that is no settings file has no change.
            // Stryker disable next-line ArrayDeclaration
            [];
      notes.push(
        ...guardedNotices(
          session,
          changesSinceCommit(workspaceRoot, [
            ...written,
            ...removed,
            ...settings,
          ]),
        ),
        ...editContext(workspaceRoot, stateDir, session, written, env, trace),
      );
      if (written.length > 0) trace.action = "shell_edit_note";
      const rows = readContext(
        workspaceRoot,
        stateDir,
        sessionId,
        commandReadViews(command, cwd),
        trace,
      );
      if (rows !== undefined) notes.push(rows);
      break;
    }
    case "file.read": {
      if (profile.failed) break;
      const rows = readContext(
        workspaceRoot,
        stateDir,
        sessionId,
        [{ absolute: path.resolve(cwd, profile.path), directory: false }],
        trace,
      );
      if (rows !== undefined) notes.push(rows);
      break;
    }
    case "file.modify": {
      if (profile.failed) break;
      const paths = profile.operations.flatMap((operation) =>
        operation.from === undefined
          ? [operation.path]
          : [operation.from, operation.path],
      );
      for (const filePath of paths) {
        const call = { toolName: "edit", filePath, cwd };
        const warned = engine.onPreToolUse(call).advisory;
        if (warned !== undefined) notes.push(warned);
        engine.onPostToolUse(call);
      }
      const written = owned(workspaceRoot, cwd, paths);
      notes.push(
        ...guardedNotices(session, changesSinceCommit(workspaceRoot, written)),
        ...editContext(workspaceRoot, stateDir, session, written, env, trace),
      );
      trace.action = notes.length > 0 ? "edit_snippet" : "edit_silent";
      break;
    }
  }
  return notes.length > 0 ? notes.join("\n\n") : undefined;
}

/** Opt-in `.kb/usage.log` rows for Kibi lookups and edits. */
function recordToolTelemetry(
  workspaceRoot: string,
  stateDir: string,
  event: AgentPluginEvent,
  startedAt: Date,
  env: NodeJS.ProcessEnv,
): void {
  const { profile } = event;
  // rationale: appendHookUsageRows writes nothing when tracing is off, and a
  // call with no profile would only throw into the caller's catch.
  // Stryker disable next-line ConditionalExpression,LogicalOperator
  if (!hookTracesWanted(env) || profile === undefined) return;
  const hostTool = profile.name;
  // rationale: a call of another profile has no command to trace, and a row
  // without an action is never written.
  // Stryker disable ConditionalExpression,ArrayDeclaration
  const kbUsage =
    profile.name === "mcp"
      ? kbUsageTrace(`mcp__kibi__${profile.operation}`, profile.args)
      : profile.name === "shell"
        ? kbUsageTrace("shell", { command: profile.command })
        : undefined;
  let traces = kbUsage ? [kbUsage] : [];
  if (profile.name === "file.modify") {
    const files = loadKnowledgeIndex(workspaceRoot, stateDir).files;
    traces = editTraces(
      owned(
        workspaceRoot,
        event.cwd,
        profile.operations.map((operation) => operation.path),
      ),
      // rationale: a placeholder entry names no requirement either.
      // Stryker disable next-line ArrayDeclaration
      (relative) => implementedRequirementIds(files[relative] ?? []),
    );
  }
  // Stryker restore ConditionalExpression,ArrayDeclaration
  appendHookUsageRows(
    {
      host: HOST,
      packageVersion: pluginVersion(),
      workspaceRoot,
      event: "PostToolUse",
      sessionId: event.sessionId,
      hostTool,
      startedAt,
    },
    traces,
    env,
  );
}

/**
 * The end-of-turn request: record the decision behind the change, show the
 * signoff view, check the edits no impact check covered. Each is asked once.
 */
function stop(
  workspaceRoot: string,
  stateDir: string,
  event: AgentPluginEvent,
  env: NodeJS.ProcessEnv,
  trace: HookTrace,
): AgentPluginHookResult | undefined {
  // One continuation per stop: never ask while a Stop hook already continued.
  if (event.continuationActive) return undefined;
  const session: DecisionSession = { stateDir, sessionId: event.sessionId };
  const capture = claimCaptureReminder(session)
    ? captureReminder(sessionRulePhrase(session))
    : undefined;
  const signoff = claimStopDecisionNote(session, workspaceRoot);
  const unchecked = createHookEngine({
    cwd: event.cwd,
    env,
    stateBaseDir: path.join(stateDir, "engine"),
    // rationale: an undefined sessionId reads as an absent one.
    // Stryker disable next-line ConditionalExpression
    ...(event.sessionId === undefined ? {} : { sessionId: event.sessionId }),
  }).onStop().advisory;
  const parts = [capture, signoff, unchecked].filter(
    (part): part is string => part !== undefined,
  );
  // What only the person can decide is said first.
  const waiting = claimWaitingNote(session, workspaceRoot, parts.length > 0);
  if (waiting !== undefined) parts.unshift(waiting);
  const reason = parts.join("\n");
  if (reason === "") return undefined;
  trace.action = capture
    ? "stop_capture_reminder"
    : signoff || waiting
      ? "stop_signoff_reminder"
      : "stop_reminder";
  return { decision: "continue", reason };
}

/**
 * Why a pending call that opens a pull request or marks one ready may not run
 * while an assumption is open; undefined for every other call. Clients name
 * their tools and inputs as they like, so the portable profile is read too.
 */
function heldPullRequest(
  workspaceRoot: string,
  rawInput: unknown,
): string | undefined {
  const input = fieldsOf(rawInput);
  const native = pullRequestRefusal(
    workspaceRoot,
    text(input.tool_name),
    input.tool_input,
  );
  if (native !== undefined) return native;
  const profile = parseToolProfile(input.tool_profile);
  if (profile?.name === "shell") {
    // A command needs no tool name to be read.
    return pullRequestRefusal(workspaceRoot, undefined, {
      command: profile.command,
    });
  }
  return profile?.name === "mcp"
    ? pullRequestRefusal(workspaceRoot, profile.operation, profile.args)
    : undefined;
}

function context(value: string | undefined): AgentPluginHookResult | undefined {
  return value === undefined ? undefined : { additional_context: value };
}

/**
 * The portable result of one event, or undefined for no opinion. Silent in a
 * workspace that never adopted Kibi, and writes no state there.
 */
export async function runHook(
  rawInput: unknown,
  environment: AgentPluginHookEnvironment = {},
): Promise<AgentPluginHookResult | undefined> {
  const startedAt = new Date();
  const env = environment.env ?? process.env;
  const event = parseAgentPluginEvent(rawInput);
  if (event === undefined) return undefined;
  const workspace = resolveKibiWorkspace(event.cwd, env);
  if (!workspace.optedIn) return undefined;
  const root = workspace.root;
  const stateDir = agentPluginStateDir(root, env);
  // A KB a newer Kibi wrote may hold records this build would misread.
  // rationale: the gate answers every kind but the two named ones alike.
  // Stryker disable StringLiteral
  const gate = kbSchemaHookGate(
    root,
    event.event === "SessionStart"
      ? "session-start"
      : event.event === "UserPromptSubmit"
        ? "prompt"
        : "other",
    stateDir,
  );
  // Stryker restore StringLiteral
  if (gate.refused) return context(gate.notice ?? undefined);

  const session: DecisionSession = { stateDir, sessionId: event.sessionId };
  const trace: HookTrace = {};
  try {
    switch (event.event) {
      case "SessionStart":
        trace.action = "session_start";
        startDecisionSession(session, "startup");
        return context(
          sessionBriefWith([
            AGENT_PLUGIN_SESSION_NOTE,
            checkoutSessionNote(root) ?? "",
            pluginOfferSessionNote(root) ?? "",
          ]),
        );
      case "UserPromptSubmit": {
        dropHeldNotices(stateDir, event.sessionId);
        // rationale: no placeholder text states a rule either.
        // Stryker disable next-line StringLiteral
        const prompt = event.prompt ?? "";
        const rule = recordRequest(session, prompt, { workspaceRoot: root });
        trace.action =
          rule === undefined ? "prompt_silent" : "prompt_rule_note";
        return context(
          rule === undefined
            ? undefined
            : rulePromptNote(rule, statedReason(prompt, root)),
        );
      }
      case "PreToolUse": {
        // The one call these hooks decide: the person answers first.
        const refusal = heldPullRequest(root, rawInput);
        if (refusal !== undefined) {
          trace.action = "pull_request_refused";
          return { decision: "deny", reason: refusal };
        }
        holdLoweringNotice(root, stateDir, event);
        return undefined;
      }
      case "PostToolUse":
        try {
          recordToolTelemetry(root, stateDir, event, startedAt, env);
        } catch {
          // Telemetry is best effort and must never change the hook's output.
        }
        return context(postToolUse(root, stateDir, event, env, trace));
      case "Stop":
        dropHeldNotices(stateDir, event.sessionId);
        return stop(root, stateDir, event, env, trace);
      // rationale: falling out of the switch returns undefined as well.
      // Stryker disable next-line ConditionalExpression
      default:
        return undefined;
    }
  } finally {
    appendHookUsage(
      {
        host: HOST,
        packageVersion: pluginVersion(),
        workspaceRoot: root,
        event: event.event,
        sessionId: event.sessionId,
        hostTool: event.profile?.name,
        trace,
        startedAt,
      },
      env,
    );
    await finishHookTelemetry(
      // rationale: only names the event when the anonymous telemetry queue is
      // flushed, which a test cannot observe without sending it.
      // Stryker disable next-line ObjectLiteral
      { event: event.event, workspaceRoot: root, sessionId: event.sessionId },
      env,
    );
  }
}

export async function main(): Promise<void> {
  recordRoute("hook", HOST);
  const payload = parseStdinJson(await readStdin());
  ensureGitForKibiProject(payload);
  const result = await runHook(payload);
  if (result !== undefined) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
  }
}

export function isInvokedAsCli(
  argv1: string | undefined,
  moduleUrl: string,
): boolean {
  if (!argv1) return false;
  // A client may run the plugin through a symlinked directory, where the path
  // it names differs from the module's resolved location.
  const resolved = path.resolve(argv1);
  let real = resolved;
  try {
    real = fs.realpathSync(resolved);
  } catch {
    // Not a file: compare the path as written.
  }
  return [resolved, real].some(
    (candidate) => moduleUrl === pathToFileURL(candidate).href,
  );
}

/** Fail open: an internal error writes nothing and leaves the exit status 0. */
export async function runHookCli(start = main): Promise<void> {
  try {
    await start();
  } catch {
    // No portable result.
  }
}

export async function runHookCliIfMain(
  isMain = isInvokedAsCli(process.argv[1], import.meta.url),
  start: () => Promise<void> = runHookCli,
): Promise<void> {
  if (!isMain) return;
  await start();
}

void runHookCliIfMain();
