import path from "node:path";
import { boot, fakeAgent } from "../../packages/dsh/tests/dsh-host";
import type { HostSession } from "./drivers";
import { FIRM_FILE, SOURCE_FILE, createWorkspace } from "./workspace";

/**
 * DeepSeek Harness through the plugin's listeners on a booted Cordis kernel.
 * dsh takes no context from a pre-execute listener, so what a call earns
 * before it runs arrives with its result.
 */
export async function openDshSession(options?: {
  root?: string;
}): Promise<HostSession> {
  const root = options?.root ?? createWorkspace();
  const host = await boot();
  const { agent, sections, steered } = fakeAgent(root);

  const textsOf = (
    messages: readonly { content?: { text?: string }[] }[] = [],
  ): string =>
    messages
      .flatMap((message) => message.content ?? [])
      .map((block) => block.text ?? "")
      .join("\n");

  const call = async (name: string, args: unknown): Promise<string> => {
    const decision = await host.call(agent, name, args, { exitCode: 0 });
    return textsOf(decision.additionalContexts);
  };
  const edit = (relative: string): Promise<string> =>
    call("edit", {
      file_path: path.join(root, relative),
      old_string: "1",
      new_string: "2",
    });

  return {
    root,
    sessionStart: async () => {
      await host.created(agent);
      return sections.map((section) => section.text).join("\n");
    },
    prompt: async (text) => {
      const decision = await host.preStep(agent, text);
      // Only what the plugin appended: the first two messages are the host's.
      return textsOf(
        (decision.messages ?? []).slice(2) as {
          content?: { text?: string }[];
        }[],
      );
    },
    read: () => call("read", { file_path: path.join(root, FIRM_FILE) }),
    editFirm: () => edit(FIRM_FILE),
    changeLevel: () =>
      call("bash", { command: "npx kibi init --level remember" }),
    editSource: () => edit(SOURCE_FILE),
    mcp: (operation, payload) => call(`mcp__kibi__${operation}`, payload),
    shell: (command) => call("bash", { command }),
    stop: async () => {
      const before = steered.length;
      await host.events.serial("agent/turn-stopping", { agent });
      return textsOf(steered.slice(before));
    },
    close: () => {},
  };
}
