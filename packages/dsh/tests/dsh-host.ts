/** The parts of dsh the tests stand in for: an agent and a booted kernel. */
import path from "node:path";
import { Context } from "@deepseek-ai/cordis";
import * as plugin from "../src/index.js";
import { makeTempDir } from "./workspace-fixture.js";

export type Decision = {
  kind: string;
  messages?: { source: { kind: string } }[];
  additionalContexts?: { content: { text: string }[] }[];
};

type Mounted = { name: string; config: Record<string, unknown> };

/** An agent whose scope records what the plugin mounts in it. */
export function fakeAgent(
  cwd: string,
  options: { origin?: string; parent?: string; failMount?: string } = {},
) {
  const mounted: Mounted[] = [];
  const sections: { name: string; text: string }[] = [];
  const steered: { content: { text: string }[] }[] = [];
  const id = `agent-${path.basename(cwd)}-${options.origin ?? "root"}`;
  return {
    mounted,
    sections,
    steered,
    agent: {
      id,
      session: {
        id,
        header: {
          id,
          cwd,
          ...(options.origin ? { origin: options.origin } : {}),
          ...(options.parent ? { parentSession: options.parent } : {}),
        },
      },
      ctx: {
        async plugin(value: unknown, config?: Record<string, unknown>) {
          const mountedName = (value as { name: string }).name;
          if (mountedName === options.failMount)
            throw new Error(`cannot mount ${mountedName}`);
          mounted.push({ name: mountedName, config: config ?? {} });
          if (mountedName === "kibi-brief")
            (value as { apply(scope: unknown): void }).apply({
              systemPrompt: {
                section: (section: { name: string; text: string }) =>
                  sections.push(section),
              },
            });
        },
      },
      steer: (message: { content: { text: string }[] }) =>
        steered.push(message),
    },
  };
}

/** A booted Cordis kernel with the plugin, and its events as dsh fires them. */
export async function boot(warnings: string[] = []) {
  const ctx = new Context();
  ctx.logger.warn = (message: string) => warnings.push(message);
  const agents = new Map<string, unknown>();
  ctx.provide("agents", { get: (id: string) => agents.get(id) });
  const stateDir = makeTempDir("kibi-dsh-state-");
  await ctx.plugin(plugin as never, { stateDir } as never);
  const events = ctx as unknown as {
    serial(name: string, ...args: unknown[]): Promise<unknown>;
    emit(name: string, ...args: unknown[]): void;
    waterfall(name: string, ...args: unknown[]): Promise<Decision>;
  };
  return {
    ctx,
    events,
    async created(agent: { id: string }) {
      agents.set(agent.id, agent);
      await events.serial("agent/created", { agent, source: "startup" });
    },
    preStep(agent: unknown, text: string, kind = "user") {
      const messages = [
        { source: { kind }, content: [{ type: "text", text }] },
        { source: { kind: "tool" }, content: [{ type: "image" }] },
      ];
      return events.waterfall(
        "agent/pre-step",
        { agent, messages },
        async () => ({ kind: "enter", messages }),
      );
    },
    async call(
      agent: unknown,
      name: string,
      args: unknown,
      value: unknown = {},
    ) {
      const exec = { agent, name, arguments: args, callId: `call-${name}` };
      const allowed = await events.waterfall(
        "tools/pre-execute",
        exec,
        async () => ({ kind: "allow" }),
      );
      if ((allowed as Decision).kind !== "allow")
        throw new Error("the plugin changed a tool permission decision");
      return events.waterfall(
        "tools/post-execute",
        exec,
        { isError: false, value },
        async () => ({ kind: "accept" }),
      );
    },
  };
}
