/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * The DeepSeek Harness (dsh) plugin. For an agent whose session directory is
 * in a Kibi workspace it mounts, in the agent's own scope, the session brief,
 * the project's Kibi MCP server and the Kibi skills, and adds Kibi context at
 * the lifecycle points below. It never rejects a step, denies only a call
 * that opens a pull request or marks one ready while an assumption is open,
 * and swallows its own errors into a warning.
 */
import { fileURLToPath } from "node:url";
import type { Context } from "@deepseek-ai/cordis";
import { createUserMessage } from "@deepseek-ai/dsh-llm";
import * as McpClient from "@deepseek-ai/dsh-mcp-client";
import * as SkillFilesystem from "@deepseek-ai/dsh-skill-filesystem";
import { resolveMcpLaunchPlan } from "@getkibi/agent-core/mcp-launcher";
import { PLUGIN_OFFER_HOOK_ENV } from "@getkibi/agent-core/plugin-offers";
import { resolveKibiWorkspace } from "@getkibi/agent-core/workspace-optin";
import type { DshAgent, DshEvents, DshUserMessage } from "./dsh-types.js";
import { KibiSession, MCP_SERVER_NAME } from "./session.js";

export const name = "kibi";

export const SKILLS_DIR = fileURLToPath(new URL("../skills", import.meta.url));

export type Config = {
  /** Where per-session markers live; defaults to a per-user temp directory. */
  readonly stateDir?: string;
};

type Held = {
  session: KibiSession;
  /** Notes computed before a call, keyed by its call id. */
  pending: Map<string, string>;
};

function directoryOf(ctx: Context, agent: DshAgent): string {
  const service = (ctx as unknown as DshEvents).get("workingDirectory");
  return (
    service?.get(agent.session) ?? agent.session.header.cwd ?? process.cwd()
  );
}

/**
 * dsh drops variables whose name contains KEY from a server's environment.
 * That keeps `GIT_CONFIG_COUNT` and its values but drops `GIT_CONFIG_KEY_<n>`,
 * and Git then refuses to run. These name settings, not secrets.
 */
export function gitConfigKeys(env: NodeJS.ProcessEnv): Record<string, string> {
  return Object.fromEntries(
    Object.entries(env).flatMap(([key, value]) =>
      /^GIT_CONFIG_KEY_\d+$/.test(key) && value !== undefined
        ? [[key, value]]
        : [],
    ),
  );
}

function kibiMessage(text: string, summary: string): DshUserMessage {
  return createUserMessage({
    content: [{ type: "text", text }],
    source: { kind: "kibi", form: "notice", summary },
  } as never) as unknown as DshUserMessage;
}

export function apply(context: Context, config: Config = {}): void {
  const ctx = context as unknown as DshEvents;
  const agents = new WeakMap<object, Promise<Held | undefined>>();

  const warn = (error: unknown): void => {
    ctx.logger.warn(
      `kibi: ${error instanceof Error ? error.message : String(error)}`,
    );
  };

  async function mount(agent: DshAgent): Promise<Held | undefined> {
    const workspace = resolveKibiWorkspace(directoryOf(context, agent));
    if (!workspace.optedIn) return undefined;
    const header = agent.session.header;
    const session = new KibiSession({
      workspaceRoot: workspace.root,
      sessionId:
        header.origin === "subagent" && header.parentSession !== undefined
          ? header.parentSession
          : header.id,
      ...(config.stateDir === undefined ? {} : { stateDir: config.stateDir }),
    });
    const held: Held = { session, pending: new Map() };
    const brief = session.brief();
    await agent.ctx
      .plugin({
        name: "kibi-brief",
        inject: ["systemPrompt"],
        apply(scope: DshEvents) {
          scope.systemPrompt.section({
            name: "kibi",
            order: 9000,
            text: brief,
            interpolate: false,
          });
        },
      })
      .then(undefined, warn);
    if (session.schemaRefusal() !== undefined) return held;
    await agent.ctx
      .plugin(SkillFilesystem, {
        providerName: MCP_SERVER_NAME,
        includeDefaultRoots: false,
        customSkillDirs: [SKILLS_DIR],
        watch: false,
      })
      .then(undefined, warn);
    const plan = resolveMcpLaunchPlan(workspace.root);
    if (plan === null) {
      ctx.logger.warn(
        `kibi: no project-local @getkibi/mcp in ${workspace.root}; the Kibi MCP tools are not connected`,
      );
      return held;
    }
    await agent.ctx
      .plugin(McpClient, {
        transport: "stdio",
        serverName: MCP_SERVER_NAME,
        command: plan.command,
        args: [...plan.args],
        cwd: plan.cwd,
        // The system prompt brief carries the plugin offer, not the server.
        env: {
          ...gitConfigKeys(process.env),
          ...plan.extraEnv,
          [PLUGIN_OFFER_HOOK_ENV]: "1",
        },
        startupTimeoutMs: 30_000,
      })
      .then(undefined, warn);
    return held;
  }

  /** The agent's Kibi state, mounted once; undefined outside Kibi. */
  function heldFor(agent: DshAgent): Promise<Held | undefined> {
    let held = agents.get(agent);
    if (held === undefined) {
      held = mount(agent).catch((error: unknown) => {
        warn(error);
        return undefined;
      });
      agents.set(agent, held);
    }
    return held;
  }

  /** Run a Kibi step for the agent; a failure is a warning, never an error. */
  async function guarded<T>(
    agent: DshAgent | undefined,
    step: (held: Held) => T,
  ): Promise<T | undefined> {
    if (agent === undefined) return undefined;
    const held = await heldFor(agent);
    if (held === undefined) return undefined;
    try {
      return step(held);
    } catch (error) {
      warn(error);
      return undefined;
    }
  }

  ctx.on("agent/created", async ({ agent }) => {
    await heldFor(agent);
  });

  ctx.on("session/event", (changed, event) => {
    if (event.type !== "compaction/end" || event.data?.error !== undefined)
      return;
    const agent = ctx.get("agents")?.get(changed.id);
    if (agent === undefined) return;
    void guarded(agent, (held) => held.session.contextCompacted());
  });

  ctx.on("agent/pre-step", async ({ agent, messages }, next) => {
    const decision = await next();
    if (decision.kind !== "enter") return decision;
    const prompt = messages
      .filter((message) => message.source.kind === "user")
      .flatMap((message) => message.content)
      .map((block) => (block.type === "text" ? block.text : ""))
      .join("\n")
      .trim();
    if (prompt === "") return decision;
    const notes = await guarded(agent, (held) => {
      // A call that never finished, such as a denied one, leaves its note.
      held.pending.clear();
      const rule = held.session.promptNote(prompt);
      const waiting = held.session.waitingNote();
      return [
        ...(rule === undefined
          ? []
          : [kibiMessage(rule, "Kibi: this prompt states a rule")]),
        ...(waiting === undefined
          ? []
          : [kibiMessage(waiting, "Kibi: a choice is waiting for you")]),
      ];
    });
    return notes === undefined || notes.length === 0
      ? decision
      : {
          ...decision,
          messages: [...decision.messages, ...notes],
        };
  });

  ctx.on("tools/pre-execute", async (exec, next) => {
    const refusal = await guarded(exec.agent, (held) =>
      held.session.pullRequestRefusal(exec.name, exec.arguments),
    );
    if (refusal !== undefined) return { kind: "deny", reason: refusal };
    await guarded(exec.agent, (held) => {
      const note = held.session.beforeTool(
        exec.name,
        exec.arguments,
        directoryOf(context, exec.agent as DshAgent),
      );
      if (note !== undefined) held.pending.set(exec.callId, note);
    });
    return next();
  });

  ctx.on("tools/post-execute", async (exec, result, next) => {
    const decision = await next();
    const note = await guarded(exec.agent, (held) => {
      const before = held.pending.get(exec.callId);
      held.pending.delete(exec.callId);
      const after = held.session.afterTool(
        exec.name,
        exec.arguments,
        { failed: result.isError, exitCode: exitCodeOf(result.value) },
        directoryOf(context, exec.agent as DshAgent),
      );
      return [before, after].filter(Boolean).join("\n\n") || undefined;
    });
    return note === undefined
      ? decision
      : {
          ...decision,
          additionalContexts: [
            ...(decision.additionalContexts ?? []),
            kibiMessage(note, `Kibi context for ${exec.name}`),
          ],
        };
  });

  ctx.on("agent/turn-stopping", async ({ agent }) => {
    await guarded(agent, (held) => held.pending.clear());
    // A subagent's edits are reminded about once, by its parent.
    if (agent.session.header.origin === "subagent") return;
    await guarded(agent, (held) => {
      const reminder = held.session.stopReminder();
      if (reminder !== undefined)
        agent.steer(kibiMessage(reminder, "Kibi reminder before finishing"));
    });
  });
}

function exitCodeOf(value: unknown): number | undefined {
  const code = (value as { exitCode?: unknown } | null | undefined)?.exitCode;
  return typeof code === "number" ? code : undefined;
}
