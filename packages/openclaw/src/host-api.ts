/**
 * The part of OpenClaw's plugin API this plugin uses, as OpenClaw 2026.12.20
 * declares it. The plugin imports nothing from `openclaw`: a plain entry
 * object is what `definePluginEntry` returns, and the Gateway supplies `api`.
 */

export interface HookContext {
  readonly sessionKey?: string;
  readonly sessionId?: string;
}

export interface BeforeToolCallEvent {
  readonly toolName: string;
  readonly params: Record<string, unknown>;
  readonly toolCallId?: string;
  readonly derivedPaths?: readonly string[];
}

/** This plugin only rewrites params: it never blocks or asks for approval. */
export interface BeforeToolCallResult {
  readonly params?: Record<string, unknown>;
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
      event: unknown,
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
