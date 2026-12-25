import { expect } from "bun:test";
import path from "node:path";
import { createV2Setup } from "../../packages/opencode/src/opencode-v2";
import kibiOpencodePlugin from "../../packages/opencode/src/plugin";
import type { HostSession } from "./drivers";
import { FIRM_FILE, SOURCE_FILE, createWorkspace } from "./workspace";

type Hooks = Awaited<ReturnType<typeof kibiOpencodePlugin>>;

/**
 * OpenCode through the plugin entry v1 calls directly, or through the v2
 * entry's tool bridge. OpenCode 1.19 loads both entries in one process and the
 * v1 hooks carry the prompt and idle events, so the v2 session sends its
 * tool events through the v2 bridge and its prompt and idle events to those
 * shared v1 hooks.
 */
export async function openOpenCodeSession(
  entry: "v1" | "v2",
  options?: { root?: string },
): Promise<HostSession> {
  const root = options?.root ?? createWorkspace();
  const prompts: string[] = [];
  const sessionID = `matrix-opencode-${path.basename(root)}`;
  const hooks: Hooks = await kibiOpencodePlugin({
    directory: root,
    worktree: root,
    client: {
      app: { log: async () => {} },
      session: {
        prompt: async (payload: {
          body: { parts: Array<{ text: string }> };
        }) => {
          prompts.push(...payload.body.parts.map((part) => part.text));
        },
      },
    },
  } as never);

  type ToolEvent = {
    tool: string;
    sessionID: string;
    id: string;
    input: Record<string, unknown>;
    status: "completed";
    result: { output: string };
  };
  let before: ((event: ToolEvent) => Promise<void> | void) | undefined;
  let after: ((event: ToolEvent) => Promise<void> | void) | undefined;
  if (entry === "v2") {
    const setup = createV2Setup(async () => hooks);
    await setup({
      location: { directory: root, project: { directory: root } },
      tool: {
        hook: (async (name: string, callback: never) => {
          if (name === "execute.before") before = callback;
          else after = callback;
          return { dispose: () => {} };
        }) as never,
      },
    });
  }

  const before_ = async (
    tool: string,
    args: Record<string, unknown>,
  ): Promise<string> => {
    try {
      if (entry === "v2")
        await before?.({
          tool,
          sessionID,
          id: "call",
          input: args,
          status: "completed",
          result: { output: "" },
        });
      else
        await hooks["tool.execute.before"]?.({ tool, sessionID } as never, {
          args,
        });
      return "";
    } catch (error) {
      // The firm-edit notice is thrown to hold the edit once.
      return String((error as Error).message);
    }
  };
  const after_ = async (
    tool: string,
    args: Record<string, unknown>,
  ): Promise<string> => {
    const output = { output: "" };
    if (entry === "v2") {
      const execution: ToolEvent = {
        tool,
        sessionID,
        id: "call",
        input: args,
        status: "completed",
        result: output,
      };
      await after?.(execution);
      return JSON.stringify(execution.result);
    }
    await hooks["tool.execute.after"]?.(
      { tool, sessionID, args } as never,
      output as never,
    );
    return output.output;
  };
  const file = (relative: string) => path.join(root, relative);

  return {
    root,
    sessionStart: async () => "",
    prompt: async (text) => {
      await hooks["chat.message"]?.(
        { sessionID } as never,
        {
          parts: [{ type: "text", text }],
        } as never,
      );
      return "";
    },
    read: async () => after_("read", { filePath: file(FIRM_FILE) }),
    editFirm: () => before_("write", { filePath: file(FIRM_FILE) }),
    changeLevel: async () => {
      const args = { command: "npx kibi init --level remember" };
      const name = entry === "v2" ? "shell" : "bash";
      // The call is never held: the notice is the output's, not a throw.
      expect(await before_(name, args)).toBe("");
      return after_(name, args);
    },
    editSource: async () => {
      const args = { filePath: file(SOURCE_FILE) };
      return [await before_("write", args), await after_("write", args)].join(
        "\n",
      );
    },
    mcp: (operation, payload) => after_(`kibi_${operation}`, payload),
    shell: (command) => after_(entry === "v2" ? "shell" : "bash", { command }),
    stop: async () => {
      await hooks.event?.({
        event: { type: "session.idle", properties: { sessionID } },
      } as never);
      return prompts.splice(0).join("\n");
    },
    systemTransform: async () => {
      const output = { system: [] as string[] };
      await hooks["experimental.chat.system.transform"]?.(
        { sessionID } as never,
        output as never,
      );
      return output.system.join("\n");
    },
    close: () => {},
  };
}
