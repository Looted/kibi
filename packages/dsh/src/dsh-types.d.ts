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
 * The parts of the DeepSeek Harness plugin API this package uses, as declared
 * by @deepseek-ai/dsh-agent, dsh-tools, dsh-session and dsh-system-prompt
 * 0.3.0-rc.4 to 0.4.0-alpha.1. They are written out here because dsh is a
 * developer preview whose packages peer-depend on most of the harness.
 */
export type DshContentBlock =
  | { readonly type: "text"; readonly text: string }
  | { readonly type: "image" };

export type DshUserMessage = {
  readonly content: readonly DshContentBlock[];
  readonly source: { readonly kind: string };
};

export type DshSession = {
  readonly id: string;
  readonly header: {
    readonly id: string;
    readonly cwd?: string;
    readonly parentSession?: string;
    readonly origin?: string;
  };
};

export type DshAgent = {
  readonly id: string;
  readonly session: DshSession;
  /** The agent's own scope: what is mounted here serves this agent only. */
  readonly ctx: {
    plugin(plugin: unknown, config?: unknown): PromiseLike<unknown>;
  };
  steer(message: DshUserMessage): void;
};

export type DshToolExecution = {
  readonly callId: string;
  readonly name: string;
  readonly arguments: unknown;
  readonly agent?: DshAgent;
};

export type DshToolResult = {
  readonly isError: boolean;
  readonly value?: unknown;
};

export type DshPreStepDecision =
  | { readonly kind: "reject" }
  | { readonly kind: "enter"; readonly messages: DshUserMessage[] };

export type DshPreToolDecision =
  | { readonly kind: "allow" | "cancel" }
  | { readonly kind: "deny"; readonly reason: string }
  | { readonly kind: "ask"; readonly reason?: string };

export type DshPostToolDecision = {
  readonly kind: "accept" | "block";
  readonly additionalContexts?: DshUserMessage[];
};

type Listeners = {
  "agent/created": (payload: { agent: DshAgent }) => Promise<void>;
  "agent/pre-step": (
    payload: { agent: DshAgent; messages: DshUserMessage[] },
    next: () => Promise<DshPreStepDecision>,
  ) => Promise<DshPreStepDecision>;
  "agent/turn-stopping": (payload: { agent: DshAgent }) => Promise<void>;
  "session/event": (
    session: DshSession,
    event: { type: string; data?: { error?: unknown } },
  ) => void;
  "tools/pre-execute": (
    exec: DshToolExecution,
    next: () => Promise<DshPreToolDecision>,
  ) => Promise<DshPreToolDecision>;
  "tools/post-execute": (
    exec: DshToolExecution,
    result: DshToolResult,
    next: () => Promise<DshPostToolDecision>,
  ) => Promise<DshPostToolDecision>;
};

export type DshEvents = {
  on<E extends keyof Listeners>(event: E, listener: Listeners[E]): void;
  get(
    service: "workingDirectory",
  ): { get(session: DshSession): string | null | undefined } | undefined;
  get(service: "agents"): { get(id: string): DshAgent | undefined } | undefined;
  readonly logger: { warn(message: string): void };
  readonly systemPrompt: {
    section(section: {
      name: string;
      order: number;
      text: string;
      interpolate?: boolean;
    }): void;
  };
};
