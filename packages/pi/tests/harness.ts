import { createKibiExtension } from "../src/extension";

/**
 * A stand-in for Pi: it records the extension's handlers and MCP server, and
 * keeps the session's custom messages the way Pi's session manager does.
 */

// biome-ignore lint/suspicious/noExplicitAny: handlers take Pi's event shapes.
type Handler = (event: any, ctx: any) => any;

export type CustomMessage = {
  customType: string;
  content: string;
  display: boolean;
};

export type PiHarnessOptions = {
  readonly cwd: string;
  readonly stateRoot?: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly trusted?: boolean;
  readonly sessionId?: string;
};

export type ToolRun = {
  readonly id?: string;
  readonly parentToolCallId?: string;
  readonly isError?: boolean;
  readonly structuredContent?: unknown;
  readonly output?: string;
};

export function createPiHarness(options: PiHarnessOptions) {
  const handlers = new Map<string, Handler>();
  const servers = new Map<string, Record<string, unknown>>();
  const entries: Array<Record<string, unknown>> = [];
  const pi = {
    on(event: string, handler: Handler) {
      handlers.set(event, handler);
    },
    registerMcpServer(name: string, config: Record<string, unknown>) {
      servers.set(name, config);
    },
  };
  createKibiExtension({
    ...(options.env ? { env: options.env } : {}),
    ...(options.stateRoot ? { stateRoot: options.stateRoot } : {}),
  })(pi as never);

  const ctx = {
    cwd: options.cwd,
    isProjectTrusted: () => options.trusted ?? true,
    sessionManager: {
      getSessionId: () => options.sessionId ?? "pi-session",
      buildContextEntries: () => entries,
    },
  };

  const emit = async (event: string, payload: Record<string, unknown> = {}) =>
    await handlers.get(event)?.({ type: event, ...payload }, ctx);

  let calls = 0;
  const keep = (message: CustomMessage) => {
    entries.push({ type: "custom_message", ...message });
  };

  const toolCall = async (
    toolName: string,
    input: Record<string, unknown>,
    run: ToolRun = {},
  ) =>
    await emit("tool_call", {
      toolName,
      input,
      toolCallId: run.id ?? "call",
      ...(run.parentToolCallId
        ? { parentToolCallId: run.parentToolCallId }
        : {}),
    });

  const toolResult = async (
    toolName: string,
    input: Record<string, unknown>,
    run: ToolRun = {},
  ): Promise<string> => {
    const original = { type: "text", text: run.output ?? "output" };
    const result = await emit("tool_result", {
      toolName,
      input,
      toolCallId: run.id ?? "call",
      ...(run.parentToolCallId
        ? { parentToolCallId: run.parentToolCallId }
        : {}),
      content: [original],
      isError: run.isError ?? false,
      ...(run.structuredContent === undefined
        ? {}
        : { structuredContent: run.structuredContent }),
    });
    return result === undefined
      ? ""
      : result.content
          .slice(1)
          .map((block: { text: string }) => block.text)
          .join("\n");
  };

  return {
    handlers,
    servers,
    entries,
    ctx,
    emit,
    toolCall,
    toolResult,
    async start(reason = "startup") {
      await emit("session_start", { reason });
    },
    /** The message the extension adds before a run, kept in the session. */
    async beforeRun(): Promise<CustomMessage | undefined> {
      const result = await emit("before_agent_start", {});
      if (result?.message) keep(result.message);
      return result?.message;
    },
    async input(text: string, source = "interactive") {
      await emit("input", { text, source });
    },
    /** One whole call: before it runs, then its result. */
    async tool(
      toolName: string,
      input: Record<string, unknown>,
      run: ToolRun = {},
    ): Promise<string> {
      calls += 1;
      const id = run.id ?? `call-${calls}`;
      await toolCall(toolName, input, { ...run, id });
      return toolResult(toolName, input, { ...run, id });
    },
    /** The reminder added before the run settles, if any. */
    async settle(outcome = "completed") {
      const result = await emit("agent_before_settle", {
        outcome,
        entries: [],
      });
      for (const entry of result?.entries ?? []) entries.push(entry);
      return result;
    },
  };
}
