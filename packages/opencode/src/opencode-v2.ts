/**
 * OpenCode v2 plugin API bridge.
 *
 * OpenCode v2 loads a plugin module only when its default export is a
 * definition object shaped `{ id, setup }` (or `{ id, effect }`). `setup`
 * receives a domain-based `Context` and returns an optional cleanup function;
 * it no longer receives the v1 `PluginInput` nor returns a `Hooks` object.
 *
 * OpenCode v1 (>= 1.4) loads `{ id, server }` definitions. This module builds
 * a single definition object that satisfies both loaders: v1 calls `server`
 * with the legacy input, v2 calls `setup` with the domain context. The v2 path
 * re-synthesizes the legacy `PluginInput` from the context, runs the existing
 * v1 plugin to obtain its hooks, and registers each hook on the matching v2
 * domain.
 *
 * Hook mapping:
 * - `experimental.chat.system.transform` -> `session.hook("context")`
 * - `tool.execute.after`                 -> `tool.hook("execute.after")`
 * - `event` (tool + file lifecycle)      -> `tool.hook("execute.after")`
 *   (v2 publishes no `file.*` bus events, so file lifecycle events are derived
 *   from completed `edit`, `write`, and `patch` tool calls)
 * - `config` (bootstrap command)         -> `command.transform(editor.add)`
 * - `config` (native skills)             -> `skill.transform(editor.add)` on
 *   `@opencode/plugin` 2.x, `skill.transform(draft.source)` on the
 *   `@opencode-ai/plugin` 1.19 preview (OpenCode v2 has no config hook; the
 *   editor is feature-detected, and an editor with neither is left alone)
 * - `chat.message`                       -> `session.hook("prompt")`
 * - `event` `session.idle`               -> `session.hook("experimental.idle")`
 *   (the reminder goes out through `session.synthetic`, else `session.prompt`)
 * - `chat.params`                        -> dropped (the v1 hook only logs)
 *
 * Toasts and `client.app.log` have no v2 Context equivalent; the plugin already
 * treats a missing `client` as "no UI/log transport" and degrades to its local
 * logger without toasts. OpenCode 2.x does not show a plugin's stderr in its
 * log file or TUI either, so the v2 setup also appends Kibi's operational
 * messages to a log file (`operationalLogFile()`) and names it in its notice.
 *
 * OpenCode 2.x (2.4 and later) publishes its plugin API as `@opencode/plugin`
 * (scope `@opencode`); `@opencode-ai/plugin` 1.19 only previews v2 and its
 * editors differ (`SkillDraft.source` instead of `SkillEditor.add`, no
 * `CommandEditor.add`, no `location`, `session` or `tool` domain). Every
 * transform callback Kibi registers runs later inside OpenCode, where a throw
 * disables the whole plugin, so each is wrapped by `guardTransform`.
 *
 * The v2 types below are deliberately structural and minimal so the package
 * does not need a dependency on the v2 plugin SDK.
 */
import fs from "node:fs";
import path from "node:path";
import {
  bundledSkills,
  bundledSkillsDirectory,
  skillDirectorySource,
} from "./kibi-skills.js";
import { isV1Loaded, resetV1Loaded } from "./load-state.js";
import {
  error as logOperationalError,
  operationalLogFile,
  setLogFile,
} from "./logger.js";
import type { Hooks, Plugin, PluginInput } from "./plugin.js";

export const KIBI_OPENCODE_PLUGIN_ID = "kibi-opencode";

export interface V2Registration {
  readonly dispose: () => Promise<void> | void;
}

export interface V2SystemPart {
  type: string;
  text?: string;
  [key: string]: unknown;
}

export interface V2SessionPromptHookInput {
  readonly sessionID: string;
  readonly messageID?: string;
  readonly prompt?: { readonly text?: string; readonly files?: unknown };
  readonly delivery?: unknown;
}

export interface V2SessionIdleHookInput {
  readonly sessionID: string;
  readonly background?: ReadonlyArray<unknown>;
}

export interface V2SessionContextHookInput {
  readonly sessionID: string;
  readonly agent?: string;
  system: V2SystemPart[];
  [key: string]: unknown;
}

export type V2ToolExecuteBeforeInput = {
  readonly tool: string;
  readonly sessionID: string;
  readonly agent?: string;
  readonly messageID?: string;
  readonly id?: string;
  readonly input: unknown;
};

export type V2ToolExecuteAfterInput = {
  readonly tool: string;
  readonly sessionID: string;
  readonly agent?: string;
  readonly messageID?: string;
  readonly id?: string;
  readonly input: unknown;
} & (
  | { readonly status: "completed"; result?: unknown }
  | { readonly status: "error"; error?: unknown }
);

export interface V2CommandPrompt {
  readonly text?: string;
  readonly files?: unknown;
  readonly agents?: unknown;
  readonly skills?: unknown;
}

export interface V2CommandInvocation {
  readonly sessionID: string;
  readonly delivery?: unknown;
  readonly prompt?: V2CommandPrompt;
}

export interface V2CommandDefinition {
  readonly name: string;
  readonly description?: string;
  readonly execute: (input: V2CommandInvocation) => Promise<void>;
}

export interface V2CommandEditor {
  /** Absent on the 1.19 preview's `CommandDraft`, which can only list, update and remove. */
  add?(definition: V2CommandDefinition): void;
}

/** The part of the v2 agent editor (`AgentDraft` / `AgentEditor`) Kibi uses to carry its guidance. */
export interface V2AgentDraft {
  list?(): ReadonlyArray<{
    readonly id: string;
    readonly system?: string;
    readonly hidden?: boolean;
  }>;
  update?(id: string, update: (agent: { system?: string }) => void): void;
}

/** Subset of the OpenCode v2 plugin `Context` used by kibi-opencode. */
export interface V2PluginContext {
  /** Not offered by the `@opencode-ai/plugin` 1.19.6 preview; the working directory then stands in. */
  readonly location?: {
    readonly directory: string;
    readonly project?: { readonly directory?: string };
  };
  readonly session?: {
    hook(
      name: "context",
      callback: (input: V2SessionContextHookInput) => Promise<void> | void,
    ): Promise<V2Registration>;
    hook(
      name: "prompt",
      callback: (input: V2SessionPromptHookInput) => Promise<void> | void,
    ): Promise<V2Registration>;
    hook(
      name: "experimental.idle",
      callback: (input: V2SessionIdleHookInput) => Promise<void> | void,
    ): Promise<V2Registration>;
    /** A message that does not count as the person's prompt (`SessionApi.synthetic`). */
    synthetic?(input: {
      sessionID: string;
      text: string;
      delivery?: unknown;
    }): Promise<unknown>;
    prompt?(input: {
      sessionID: string;
      text: string;
      delivery?: unknown;
      files?: unknown;
      agents?: unknown;
      skills?: unknown;
    }): Promise<unknown>;
  };
  readonly tool?: {
    hook(
      name: "execute.before",
      callback: (input: V2ToolExecuteBeforeInput) => Promise<void> | void,
    ): Promise<V2Registration>;
    hook(
      name: "execute.after",
      callback: (input: V2ToolExecuteAfterInput) => Promise<void> | void,
    ): Promise<V2Registration>;
  };
  readonly command?: {
    transform(
      callback: (editor: V2CommandEditor) => void,
    ): Promise<V2Registration>;
  };
  readonly agent?: {
    transform(
      callback: (draft: V2AgentDraft) => Promise<void> | void,
    ): Promise<V2Registration>;
  };
  readonly skill?: {
    transform(
      callback: (draft: V2SkillDraft) => Promise<void> | void,
    ): Promise<V2Registration>;
  };
}

/** A skill as `@opencode/plugin` 2.x's `SkillEditor.add` takes it (`Skill.Info`). */
export interface V2SkillInfo {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly path: string;
  readonly content: string;
}

/**
 * The editor of the v2 `skill` domain. `@opencode/plugin` 2.x offers the
 * `SkillEditor` (`list`, `get`, `add`, `update`, `remove`); the
 * `@opencode-ai/plugin` 1.19 preview offers the `SkillDraft` (`source`,
 * `list`). Either set may be absent, so Kibi tests for the method it calls.
 */
export interface V2SkillDraft {
  source?(source: { readonly type: "directory"; readonly path: string }): void;
  add?(skill: V2SkillInfo): void;
  get?(id: string): unknown;
  list?(): ReadonlyArray<{ readonly id?: string }>;
}

export type V2Cleanup = () => Promise<void> | void;

export interface KibiOpencodePluginDefinition {
  readonly id: string;
  /** OpenCode v1 entrypoint (`{ id, server }` definition). */
  readonly server: Plugin;
  /** OpenCode v2 entrypoint (`{ id, setup }` definition). */
  readonly setup: (context: V2PluginContext) => Promise<V2Cleanup>;
}

type FileLifecycleEventType = "file.created" | "file.edited" | "file.deleted";

type LegacyEvent = { type: string; properties: Record<string, unknown> };

/** Builds the legacy v1 `PluginInput` from a v2 domain context. */
export function legacyInputFromV2Context(
  context: V2PluginContext,
): PluginInput {
  const directory = context.location?.directory ?? process.cwd();
  const worktree = context.location?.project?.directory ?? directory;
  const session = context.session;
  const sendPrompt = async (sessionID: string, text: string) => {
    // A synthetic message is not taken for the person's own prompt, so the
    // reminder is not read back as a stated rule.
    if (typeof session?.synthetic === "function") {
      await session.synthetic({ sessionID, text });
    } else if (typeof session?.prompt === "function") {
      await session.prompt({ sessionID, text });
    }
  };
  return { worktree, directory, sendPrompt };
}

function stringField(value: unknown, key: string): string | undefined {
  // Primitives have none of the looked-up fields.
  const field = (value as Record<string, unknown> | null | undefined)?.[key];
  return typeof field === "string" && field.length > 0 ? field : undefined;
}

const PATCH_MARKERS: ReadonlyArray<readonly [string, FileLifecycleEventType]> =
  [
    ["*** Add File: ", "file.created"],
    ["*** Update File: ", "file.edited"],
    ["*** Delete File: ", "file.deleted"],
  ];
const PATCH_MOVE_MARKER = "*** Move to: ";

/**
 * Extracts file lifecycle operations from an OpenCode `patch` tool body.
 * An `Update File` followed by `Move to` removes the source and writes the
 * destination, so it becomes a delete of the source and a create of the
 * destination.
 */
export function extractPatchFileOperations(
  patchText: string,
): Array<{ type: FileLifecycleEventType; file: string }> {
  const operations: Array<{ type: FileLifecycleEventType; file: string }> = [];
  for (const rawLine of patchText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.startsWith(PATCH_MOVE_MARKER)) {
      const destination = line.slice(PATCH_MOVE_MARKER.length).trim();
      const previous = operations[operations.length - 1];
      // The line is trimmed, so the destination is never empty.
      if (previous?.type === "file.edited") {
        previous.type = "file.deleted";
        operations.push({ type: "file.created", file: destination });
      }
      continue;
    }
    for (const [marker, type] of PATCH_MARKERS) {
      if (line.startsWith(marker)) {
        // The line is trimmed, so a matched marker is followed by a name.
        operations.push({ type, file: line.slice(marker.length).trim() });
        break;
      }
    }
  }
  return operations;
}

type CompletedToolResult =
  | { output?: { existed?: unknown } | string | null }
  | null
  | undefined;

/**
 * Whether a completed `write` made a new file. The check made before the
 * call (`existedBefore`) is what to trust; without it the result's own
 * `existed` flag, then OpenCode 2.x's "Created file ..." output line.
 */
function writeCreatedFile(
  result: CompletedToolResult,
  existedBefore: boolean | undefined,
): boolean {
  if (existedBefore !== undefined) return !existedBefore;
  const output = result?.output;
  if (typeof output === "string") return output.startsWith("Created file");
  return output?.existed === false;
}

/**
 * Translates a v2 `tool.execute.after` hook payload into the legacy bus events
 * the v1 `event` hook understands.
 *
 * Workspace file changes are not available here. On OpenCode v2.0.32,
 * `event.subscribe()` delivers `filesystem.changed` only for the VCS HEAD file,
 * and a bash `rm`/`mv` or `git checkout -- <file>` publishes nothing a plugin
 * can turn into `file.created` / `file.edited` / `file.deleted`.
 */
export function legacyEventsFromToolExecution(
  input: V2ToolExecuteAfterInput,
  directory: string,
  existedBefore?: boolean,
): LegacyEvent[] {
  const events: LegacyEvent[] = [
    {
      type: "tool.execute.after",
      properties: {
        tool: input.tool,
        sessionID: input.sessionID,
        ...(input.id !== undefined ? { callID: input.id } : {}),
        status: input.status,
        args: input.input,
      },
    },
  ];
  if (input.status !== "completed") return events;

  const resolve = (file: string) =>
    path.isAbsolute(file) ? file : path.resolve(directory, file);

  if (input.tool === "edit" || input.tool === "write") {
    const file =
      stringField(input.input, "path") ?? stringField(input.input, "filePath");
    if (file) {
      const created =
        input.tool === "write" &&
        writeCreatedFile(input.result as CompletedToolResult, existedBefore);
      events.push({
        type: created ? "file.created" : "file.edited",
        properties: { file: resolve(file) },
      });
    }
  } else if (input.tool === "patch" || input.tool === "apply_patch") {
    const patchText = stringField(input.input, "patchText");
    if (patchText) {
      for (const op of extractPatchFileOperations(patchText)) {
        events.push({ type: op.type, properties: { file: resolve(op.file) } });
      }
    }
  }
  return events;
}

/**
 * OpenCode v2 runs plugin hooks without catching their errors, so a throw
 * would fail the model request or tool call that triggered the hook. Kibi's
 * hooks are advisory: report the failure and let the host continue.
 */
function guardHook<T>(
  hook: string,
  callback: (input: T) => Promise<void>,
): (input: T) => Promise<void> {
  return async (input) => {
    try {
      await callback(input);
    } catch (err) {
      logOperationalError(`OpenCode v2 ${hook} hook failed`, {
        hook,
        error: describeError(err),
      });
    }
  };
}

/**
 * A transform callback runs later, inside OpenCode, so `attempt` cannot catch
 * its throw and OpenCode would disable the whole plugin. Report the failure and
 * let the host continue; an asynchronous callback is handled the same way.
 */
function guardTransform<T>(
  domain: string,
  callback: (draft: T) => Promise<void> | void,
): (draft: T) => Promise<void> | void {
  const report = (err: unknown) =>
    logOperationalError(`OpenCode v2 ${domain} transform failed`, {
      domain,
      error: describeError(err),
    });
  return (draft) => {
    try {
      const pending = callback(draft);
      return pending === undefined ? undefined : pending.catch(report);
    } catch (err) {
      report(err);
      return undefined;
    }
  };
}

function systemText(parts: readonly V2SystemPart[]): string[] {
  return parts.map((part) => (typeof part.text === "string" ? part.text : ""));
}

async function registerSystemTransform(
  context: V2PluginContext,
  hook: NonNullable<Hooks["experimental.chat.system.transform"]>,
): Promise<V2Registration | undefined> {
  if (!context.session) return undefined;
  return context.session.hook(
    "context",
    guardHook("session.context", async (request) => {
      const existing = systemText(request.system);
      const output = { system: [...existing] };
      await hook({}, output);
      for (const text of output.system.slice(existing.length)) {
        if (typeof text === "string" && text !== "") {
          request.system.push({ type: "text", text });
        }
      }
    }),
  );
}

/** Legacy v1 `tool.execute.after` output synthesized from a v2 payload. */
export function legacyToolOutput(
  input: V2ToolExecuteAfterInput,
): Record<string, unknown> {
  return input.status === "completed"
    ? { status: "completed", result: input.result }
    : { status: "error", error: input.error };
}

/**
 * Appends a Kibi note to a completed v2 tool result so the agent sees it.
 *
 * A v2 tool result is `{ output?, content?, metadata? }` where `content` is a
 * string or an array of `{ type: "text" | "file", ... }` parts and is what the
 * model reads. Errored executions and empty notes leave the result untouched.
 * Returns whether the note was written.
 */
export function appendNoteToV2Result(
  execution: V2ToolExecuteAfterInput,
  note: string,
): boolean {
  if (note.trim() === "" || execution.status !== "completed") return false;
  const result = execution.result;
  if (result === null || typeof result !== "object") return false;
  const target = result as {
    content?: unknown;
    output?: unknown;
  };
  if (Array.isArray(target.content)) {
    target.content.push({ type: "text", text: note });
  } else if (typeof target.content === "string") {
    target.content =
      target.content === "" ? note : `${target.content}\n\n${note}`;
  } else if (typeof target.output === "string") {
    target.output = target.output === "" ? note : `${target.output}\n\n${note}`;
  } else if (target.output === undefined) {
    target.content = [{ type: "text", text: note }];
  } else {
    // Structured output without text content: keep it visible next to the note.
    target.content = [
      { type: "text", text: JSON.stringify(target.output) },
      { type: "text", text: note },
    ];
  }
  return true;
}

const WRITE_TRACKER_LIMIT = 256;

/**
 * Notes, before each `write`, whether its file already exists, so the call's
 * outcome says "created" without reading the tool's output text. A call the
 * before hook held never reaches the after hook, so the notes are capped.
 */
export interface WriteTracker {
  note(execution: V2ToolExecuteBeforeInput): void;
  take(execution: V2ToolExecuteAfterInput): boolean | undefined;
}

export function createWriteTracker(directory: string): WriteTracker {
  const existed = new Map<string, boolean>();
  const keyOf = (execution: V2ToolExecuteBeforeInput, file: string) =>
    execution.id ?? `${execution.sessionID}\0${file}`;
  const fileOf = (execution: V2ToolExecuteBeforeInput) =>
    stringField(execution.input, "path") ??
    stringField(execution.input, "filePath");
  return {
    note(execution) {
      if (execution.tool !== "write") return;
      const file = fileOf(execution);
      if (file === undefined) return;
      const absolute = path.isAbsolute(file)
        ? file
        : path.resolve(directory, file);
      existed.set(keyOf(execution, file), fs.existsSync(absolute));
      if (existed.size > WRITE_TRACKER_LIMIT) {
        // A Map iterates in insertion order: drop the oldest note.
        existed.delete(existed.keys().next().value as string);
      }
    },
    take(execution) {
      if (execution.tool !== "write") return undefined;
      const file = fileOf(execution);
      if (file === undefined) return undefined;
      const key = keyOf(execution, file);
      const before = existed.get(key);
      existed.delete(key);
      return before;
    },
  };
}

async function registerToolBeforeBridge(
  context: V2PluginContext,
  beforeHook: Hooks["tool.execute.before"] | undefined,
  tracker: WriteTracker,
): Promise<V2Registration | undefined> {
  if (!context.tool) return undefined;
  return context.tool.hook("execute.before", async (execution) => {
    tracker.note(execution);
    // Let intentional firm-edit / guarded-change throws propagate so OpenCode
    // holds the edit once before it touches governed source code.
    await beforeHook?.(
      {
        tool: execution.tool,
        sessionID: execution.sessionID,
      },
      { args: execution.input },
    );
  });
}

async function registerToolBridge(
  context: V2PluginContext,
  hooks: Pick<Hooks, "event" | "tool.execute.after">,
  directory: string,
  tracker: WriteTracker,
): Promise<V2Registration | undefined> {
  if (!context.tool) return undefined;
  const eventHook = hooks.event;
  const afterHook = hooks["tool.execute.after"];
  return context.tool.hook(
    "execute.after",
    guardHook("tool.execute.after", async (execution) => {
      const existedBefore = tracker.take(execution);
      if (afterHook) {
        const legacyOut = legacyToolOutput(execution);
        await afterHook(
          {
            tool: execution.tool,
            sessionID: execution.sessionID,
            args: execution.input,
          },
          legacyOut,
        );
        // The legacy hook appends its note to a fresh object; carry it over
        // to the result OpenCode v2 hands to the model.
        if (typeof legacyOut.output === "string") {
          appendNoteToV2Result(execution, legacyOut.output);
        }
      }
      if (eventHook) {
        for (const event of legacyEventsFromToolExecution(
          execution,
          directory,
          existedBefore,
        )) {
          await eventHook({ event } as unknown as Parameters<
            typeof eventHook
          >[0]);
        }
      }
    }),
  );
}

/**
 * Applies the command arguments to a legacy template the way OpenCode expands
 * its own template commands: `$ARGUMENTS` is replaced, otherwise non-empty
 * arguments are appended after a blank line.
 */
export function commandText(
  template: string,
  args: string | undefined,
): string {
  const input = args ?? "";
  if (template.includes("$ARGUMENTS")) {
    return template.replaceAll("$ARGUMENTS", () => input).trim();
  }
  return input.trim() ? `${template}\n\n${input}`.trim() : template;
}

type LegacyCommandEntry = { template?: unknown; description?: unknown };

async function registerCommands(
  context: V2PluginContext,
  hook: NonNullable<Hooks["config"]>,
): Promise<V2Registration | undefined> {
  if (!context.command) return undefined;
  const scratch: { command: Record<string, LegacyCommandEntry> } = {
    command: {},
  };
  await hook(scratch as unknown as Parameters<typeof hook>[0]);
  const entries: Array<[string, string, string | undefined]> = [];
  for (const [name, entry] of Object.entries(scratch.command)) {
    if (typeof entry?.template !== "string") continue;
    const description =
      typeof entry.description === "string" ? entry.description : undefined;
    entries.push([name, entry.template, description]);
  }
  if (entries.length === 0) return undefined;
  const session = context.session;
  return context.command.transform(
    guardTransform("command.transform", (editor) => {
      // The 1.19 preview's CommandDraft cannot add a command.
      if (typeof editor.add !== "function") return;
      for (const [name, template, description] of entries) {
        editor.add({
          name,
          ...(description !== undefined ? { description } : {}),
          execute: async (invocation) => {
            if (!session?.prompt) return;
            const prompt = invocation.prompt;
            await session.prompt({
              sessionID: invocation.sessionID,
              text: commandText(template, prompt?.text),
              ...(invocation.delivery !== undefined
                ? { delivery: invocation.delivery }
                : {}),
              ...(prompt?.files !== undefined ? { files: prompt.files } : {}),
              ...(prompt?.agents !== undefined
                ? { agents: prompt.agents }
                : {}),
              ...(prompt?.skills !== undefined
                ? { skills: prompt.skills }
                : {}),
            });
          },
        });
      }
    }),
  );
}

/**
 * OpenCode v2 offers no per-request context hook, so Kibi's prompt guidance
 * becomes part of each visible agent's system text instead: the legacy hook
 * runs on that text and what it adds is kept (it skips text that already
 * carries its marker, so a reload adds nothing twice).
 */
export async function registerAgentGuidance(
  context: V2PluginContext,
  hook: NonNullable<Hooks["experimental.chat.system.transform"]>,
): Promise<V2Registration | undefined> {
  if (!context.agent) return undefined;
  return context.agent.transform(
    guardTransform("agent.transform", async (draft) => {
      if (
        typeof draft.list !== "function" ||
        typeof draft.update !== "function"
      )
        return;
      for (const agent of draft.list()) {
        if (agent.hidden === true) continue;
        const existing = agent.system === undefined ? [] : [agent.system];
        const output = { system: [...existing] };
        await hook({}, output);
        const added = output.system
          .slice(existing.length)
          .filter((text) => typeof text === "string" && text !== "");
        if (added.length === 0) continue;
        draft.update(agent.id, (target) => {
          target.system = [...existing, ...added].join("\n\n");
        });
      }
    }),
  );
}

/** The session hooks that carry the decision capture, and what each one does. */
const SESSION_DECISION_HOOKS = {
  prompt: "the prompt hook (rule capture notes)",
  "experimental.idle": "the idle hook (the record-or-signoff reminders)",
} as const;

type SessionDecisionHook = keyof typeof SESSION_DECISION_HOOKS;

/**
 * Bridges the v1 `chat.message` and `session.idle` behaviour: a stated rule is
 * noted when the person's prompt is admitted, and the record or signoff
 * reminder goes out when the session is about to go idle. Returns what was
 * registered and the hooks this OpenCode refused.
 */
export async function registerSessionDecisionBridge(
  context: V2PluginContext,
  hooks: Pick<Hooks, "chat.message" | "event">,
): Promise<{
  registrations: V2Registration[];
  unavailable: SessionDecisionHook[];
}> {
  const registrations: V2Registration[] = [];
  const unavailable: SessionDecisionHook[] = [];
  const session = context.session;
  const chatMessage = hooks["chat.message"];
  const event = hooks.event;
  const register = async (
    name: SessionDecisionHook,
    add: (() => Promise<V2Registration>) | undefined,
  ) => {
    try {
      if (typeof session?.hook !== "function" || add === undefined) {
        throw new Error(`session.hook("${name}") is not offered`);
      }
      registrations.push(await add());
    } catch (err) {
      unavailable.push(name);
      logOperationalError(`OpenCode v2 session.${name} registration failed`, {
        hook: name,
        error: describeError(err),
      });
    }
  };
  if (chatMessage) {
    await register(
      "prompt",
      session &&
        (() =>
          session.hook(
            "prompt",
            guardHook("session.prompt", async (input) => {
              await chatMessage({ sessionID: input.sessionID }, {
                parts: [{ type: "text", text: input.prompt?.text ?? "" }],
              } as unknown as Parameters<typeof chatMessage>[1]);
            }),
          )),
    );
  }
  if (event) {
    await register(
      "experimental.idle",
      session &&
        (() =>
          session.hook(
            "experimental.idle",
            guardHook("session.idle", async (input) => {
              // Work still running wakes the session again; remind then.
              if ((input.background?.length ?? 0) > 0) return;
              await event({
                event: {
                  type: "session.idle",
                  properties: { sessionID: input.sessionID },
                },
              } as unknown as Parameters<typeof event>[0]);
            }),
          )),
    );
  }
  return { registrations, unavailable };
}

/**
 * What this OpenCode lacks, as one line, or undefined when nothing is missing.
 * `unavailableHooks` are session hooks the host refused when Kibi registered them.
 */
export function missingV2Domains(
  context: V2PluginContext,
  unavailableHooks: readonly SessionDecisionHook[] = [],
): string | undefined {
  const missing: string[] = [];
  if (!context.tool)
    missing.push(
      "tool before/after hooks (the firm-requirement edit hold, requirement rows after reads and the held-rule notes)",
    );
  if (!context.session)
    missing.push(
      "prompt and idle hooks (rule capture notes and the record-or-signoff reminders)",
    );
  else {
    for (const hook of unavailableHooks) {
      missing.push(SESSION_DECISION_HOOKS[hook]);
    }
  }
  if (!context.command)
    missing.push("a command registry (the /kibi-bootstrap command)");
  return missing.length === 0 ? undefined : missing.join("; ");
}

/**
 * Makes the skills this package ships native OpenCode skills, through
 * whichever skill editor the host offers: a directory source (1.19 preview),
 * or each skill added once as `Skill.Info` (`@opencode/plugin` 2.x; a skill
 * the editor already lists is not added again, so a reload adds nothing
 * twice). An editor with neither method is left alone.
 */
export async function registerSkills(
  context: V2PluginContext,
  directory: string | undefined,
): Promise<V2Registration | undefined> {
  if (!context.skill || directory === undefined) return undefined;
  return context.skill.transform(
    guardTransform("skill.transform", (draft) => {
      if (typeof draft.source === "function") {
        draft.source(skillDirectorySource(directory));
        return;
      }
      if (typeof draft.add !== "function") return;
      const known = new Set(
        (draft.list?.() ?? []).map((skill) => skill.id as string | undefined),
      );
      for (const skill of bundledSkills(directory)) {
        if (known.has(skill.id) || draft.get?.(skill.id) !== undefined)
          continue;
        draft.add(skill);
      }
    }),
  );
}

function describeError(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * Creates the OpenCode v2 `setup` function for a v1-style plugin.
 * A registration failure on one domain does not prevent the others.
 */
export function createV2Setup(
  plugin: Plugin,
  v1Loaded: () => boolean = isV1Loaded,
): (context: V2PluginContext) => Promise<V2Cleanup> {
  return async (context) => {
    const input = legacyInputFromV2Context(context);
    // Read before the plugin runs below: that run marks the process too.
    const v1Covers = v1Loaded();
    // OpenCode 2.x shows a plugin's stderr nowhere a person looks, so what
    // Kibi reports is also written to a file the notice below names.
    const logFile = operationalLogFile();
    if (!v1Covers) setLogFile(logFile);
    const hooks = await plugin(input);
    if (!v1Covers) resetV1Loaded();
    const registrations: V2Registration[] = [];
    const attempt = async (
      domain: string,
      register: () => Promise<V2Registration | undefined>,
    ) => {
      try {
        const registration = await register();
        if (registration) registrations.push(registration);
      } catch (err) {
        // Missing or incompatible domain: keep the remaining hooks working,
        // but surface the failure — v2 has no structured log transport.
        logOperationalError(`OpenCode v2 ${domain} registration failed`, {
          domain,
          error: describeError(err),
        });
      }
    };

    const systemTransform = hooks["experimental.chat.system.transform"];
    if (systemTransform) {
      await attempt("session.context", () =>
        registerSystemTransform(context, systemTransform),
      );
    }
    const beforeTool = hooks["tool.execute.before"];
    // The before hook also notes whether a file a `write` targets exists, which
    // is how the after hook tells a new file from an overwrite.
    const tracker = createWriteTracker(input.directory);
    if (beforeTool || hooks.event) {
      await attempt("tool.execute.before", () =>
        registerToolBeforeBridge(context, beforeTool, tracker),
      );
    }
    if (hooks.event || hooks["tool.execute.after"]) {
      await attempt("tool.execute.after", () =>
        registerToolBridge(context, hooks, input.directory, tracker),
      );
    }
    let unavailableHooks: SessionDecisionHook[] = [];
    // OpenCode 1.19 has no session domain and its v1 hooks carry the decisions.
    if (!v1Covers && context.session) {
      const bridge = await registerSessionDecisionBridge(context, hooks);
      registrations.push(...bridge.registrations);
      unavailableHooks = bridge.unavailable;
    }
    // OpenCode 1.19 loads both entries in one process. The v1 hooks then carry
    // the guidance and the guards, so v2 adds only what v1 cannot: its skills.
    if (!v1Covers && systemTransform && !context.session) {
      await attempt("agent.transform", () =>
        registerAgentGuidance(context, systemTransform),
      );
    }
    const missing = v1Covers
      ? undefined
      : missingV2Domains(context, unavailableHooks);
    if (missing !== undefined) {
      // Said once, where the person can see it, so a v2 session is not
      // mistaken for one with the v1 guards.
      logOperationalError(
        `kibi-opencode: this OpenCode's v2 plugin API does not offer ${missing}. Skills and prompt guidance still load; run Kibi's guards through OpenCode v1 or the Kibi CLI and kibi check --staged. Kibi's own messages on this OpenCode are appended to ${logFile}.`,
        { domain: "v2-capabilities" },
      );
    }
    await attempt("skill.transform", () =>
      registerSkills(context, bundledSkillsDirectory()),
    );
    const configHook = hooks.config;
    if (configHook) {
      await attempt("command.transform", () =>
        registerCommands(context, configHook),
      );
    }

    return async () => {
      for (const registration of registrations.reverse()) {
        try {
          await registration.dispose();
        } catch (err) {
          // best-effort cleanup; keep disposing the remaining registrations
          logOperationalError("OpenCode v2 registration cleanup failed", {
            error: describeError(err),
          });
        }
      }
    };
  };
}

/**
 * Builds a plugin definition accepted by both OpenCode v1 (`server`) and
 * OpenCode v2 (`setup`).
 */
export function createPluginDefinition(
  plugin: Plugin,
): KibiOpencodePluginDefinition {
  return {
    id: KIBI_OPENCODE_PLUGIN_ID,
    server: plugin,
    setup: createV2Setup(plugin),
  };
}
