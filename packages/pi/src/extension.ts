/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";

import type {
  ExtensionAPI,
  ExtensionContext,
} from "@earendil-works/pi-coding-agent";
import {
  finishHookTelemetry,
  readPackageVersion,
} from "@getkibi/agent-core/hook-usage-log";
import { resolveMcpLaunchPlan } from "@getkibi/agent-core/mcp-launcher";
import { PLUGIN_OFFER_HOOK_ENV } from "@getkibi/agent-core/plugin-offers";
import { recordRoute } from "@getkibi/agent-core/route-trace";

import { type KibiAccess, KibiSession } from "./session.js";

/** The custom entry types this extension adds to a session. */
export const BRIEF_TYPE = "kibi-brief";
export const NOTE_TYPE = "kibi-note";
export const REMINDER_TYPE = "kibi-reminder";

export type KibiExtensionOptions = {
  readonly env?: NodeJS.ProcessEnv;
  /** Where session markers live; defaults to a per-user temp directory. */
  readonly stateRoot?: string;
};

// dist/extension.js sits one level below the package root.
const PACKAGE_VERSION = readPackageVersion(
  path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "package.json"),
);

/** Whether the conversation the model sees already holds the session brief. */
function briefed(ctx: ExtensionContext): boolean {
  return ctx.sessionManager
    .buildContextEntries()
    .some(
      (entry) =>
        entry.type === "custom_message" && entry.customType === BRIEF_TYPE,
    );
}

/**
 * Register the workspace's own `kibi-mcp` with Pi's MCP client, when the
 * project is trusted and has one. A server of the same name in `mcp.json`
 * takes precedence in Pi.
 */
function registerKibiMcp(
  pi: ExtensionAPI,
  ctx: ExtensionContext,
  env: NodeJS.ProcessEnv,
): KibiAccess {
  // The server is code from the project, so Pi's project trust governs it.
  if (!ctx.isProjectTrusted()) return "cli";
  const plan = resolveMcpLaunchPlan(ctx.cwd, env);
  if (plan === null) return "cli";
  pi.registerMcpServer("kibi", {
    // A Bun-compiled Pi is not a JavaScript runtime for another script.
    command: process.versions.bun === undefined ? plan.command : "node",
    args: [...plan.args],
    cwd: plan.cwd,
    // The session brief carries the plugin offer, not the server.
    env: { ...plan.extraEnv, [PLUGIN_OFFER_HOOK_ENV]: "1" },
    // Declared to the model like built-in tools, as on the other hosts.
    exposure: "direct",
    description: "Kibi: this repository's requirements and decisions.",
  });
  return "mcp";
}

/**
 * The Pi extension. It maps Pi's events onto the shared Kibi hook behaviour:
 * it adds context, blocks only a call that opens a pull request or marks one
 * ready while an assumption is open, stays silent outside a Kibi workspace,
 * and a failure of its own never reaches Pi.
 */
export function createKibiExtension(options: KibiExtensionOptions = {}) {
  return function kibi(pi: ExtensionAPI): void {
    const env = options.env ?? process.env;
    let current: { key: string; session: KibiSession } | undefined;
    let access: KibiAccess = "cli";

    const sessionOf = (ctx: ExtensionContext): KibiSession | undefined => {
      const sessionId = ctx.sessionManager.getSessionId();
      const key = `${sessionId}\u0000${ctx.cwd}`;
      if (current?.key === key) return current.session;
      const session = KibiSession.open({
        cwd: ctx.cwd,
        sessionId,
        env,
        packageVersion: PACKAGE_VERSION,
        ...(options.stateRoot ? { stateRoot: options.stateRoot } : {}),
      });
      current = session ? { key, session } : undefined;
      return session;
    };

    /** Run `handler` for a Kibi workspace; any failure leaves Pi untouched. */
    const guarded = <Result>(
      ctx: ExtensionContext,
      handler: (session: KibiSession) => Result,
    ): Result | undefined => {
      try {
        const session = sessionOf(ctx);
        if (session === undefined) return undefined;
        recordRoute("hook", "pi", env);
        return handler(session);
      } catch {
        // Kibi context is advisory: Pi goes on as if the hook had not run.
        return undefined;
      }
    };

    pi.on("session_start", (event, ctx) => {
      guarded(ctx, (session) => {
        session.start(event.reason === "resume");
        access = registerKibiMcp(pi, ctx, env);
      });
    });

    pi.on("input", (event, ctx) => {
      if (event.source === "extension") return;
      guarded(ctx, (session) => session.prompt(event.text));
    });

    pi.on("before_agent_start", (_event, ctx) =>
      guarded(ctx, (session) => {
        const seen = briefed(ctx);
        const content = session.runContext(seen, access);
        return content === undefined
          ? undefined
          : {
              message: {
                customType: seen ? NOTE_TYPE : BRIEF_TYPE,
                content,
                display: false,
              },
            };
      }),
    );

    pi.on("tool_call", (event, ctx) =>
      guarded(ctx, (session) => {
        // The one call Kibi blocks, so that the person decides first.
        const reason = session.pullRequestRefusal(event);
        if (reason !== undefined) return { block: true, reason };
        session.beforeTool(event, event.parentToolCallId);
        return undefined;
      }),
    );

    pi.on("tool_result", (event, ctx) =>
      guarded(ctx, (session) => {
        const text = session.afterTool(event, event.parentToolCallId);
        if (text === undefined) return undefined;
        return {
          content: [...event.content, { type: "text" as const, text }],
          // Replacing the content alone would drop the structured result.
          ...(event.structuredContent === undefined
            ? {}
            : { structuredContent: event.structuredContent }),
        };
      }),
    );

    pi.on("agent_before_settle", (event, ctx) => {
      // An aborted or failed run is left as it ended.
      if (event.outcome !== "completed") return undefined;
      return guarded(ctx, (session) => {
        const content = session.beforeSettle();
        if (content === undefined) return undefined;
        return {
          entries: [
            ...event.entries,
            {
              type: "custom_message" as const,
              customType: REMINDER_TYPE,
              content,
              display: false,
            },
          ],
          continue: true,
        };
      });
    });

    pi.on("session_shutdown", async (_event, ctx) => {
      await guarded(ctx, (session) =>
        finishHookTelemetry(
          {
            event: "sessionend",
            workspaceRoot: session.workspaceRoot,
            sessionId: ctx.sessionManager.getSessionId(),
          },
          env,
        ),
      );
    });
  };
}
