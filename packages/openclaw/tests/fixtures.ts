import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import {
  type BeforeToolCallEvent,
  type BeforeToolCallResult,
  type FinalizeEvent,
  type FinalizeResult,
  type HookContext,
  type PluginApi,
  type PromptBuildEvent,
  type PromptResult,
  type SessionEndEvent,
  type ToolResult,
  type ToolResultEvent,
  createKibiOpenClaw,
} from "../src/plugin.js";

const roots: string[] = [];

export function cleanUp(): void {
  for (const root of roots.splice(0)) {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

export function tempDir(prefix = "kibi-openclaw-"): string {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), prefix)));
  roots.push(root);
  return root;
}

export function write(root: string, relative: string, content: string): string {
  const target = path.join(root, relative);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content);
  return target;
}

export const SOURCE = "export function roundTotal() {\n  return 1;\n}\n";

/**
 * A Kibi project whose roundTotal implements a firm rule. The requirement id
 * differs from every file name stem.
 */
export function project(
  parent: string = tempDir(),
  name = "shop",
  manifest = "{}\n",
): string {
  const root = path.join(parent, name);
  write(root, ".kb/manifest.json", manifest);
  write(
    root,
    ".kb/symbols.yaml",
    [
      "symbols:",
      "  - id: SYM-round",
      "    title: roundTotal",
      "    sourceFile: src/checkout.ts",
      "    relationships:",
      "      - type: implements",
      "        target: REQ-cents",
      "",
    ].join("\n"),
  );
  write(
    root,
    ".kb/requirements/REQ-cents.md",
    "---\nid: REQ-cents\ntitle: Totals round to cents\nstatus: open\nrequired_evidence: tested\norigin:\n  kind: human\n  recorded_at: '2026-10-01T00:00:00Z'\n---\n",
  );
  write(root, "src/checkout.ts", SOURCE);
  write(root, "src/other.ts", "export const other = 1;\n");
  return root;
}

type Before = (
  event: BeforeToolCallEvent,
  context: HookContext,
) => BeforeToolCallResult | undefined;
type Middleware = (
  event: ToolResultEvent,
  context: HookContext,
) => { result: ToolResult } | undefined;
type Finalize = (
  event: FinalizeEvent,
  context?: HookContext,
) => FinalizeResult | undefined;

type Prompt = (
  event: PromptBuildEvent,
  context?: HookContext,
) => PromptResult | undefined;
type End = (event: SessionEndEvent, context?: HookContext) => undefined;

/** A Gateway as the plugin sees it: the hooks it registered, run by hand. */
export function gateway(env: NodeJS.ProcessEnv = {}) {
  const hooks = new Map<string, unknown>();
  let middleware: Middleware | undefined;
  const api: PluginApi = {
    on(hook: string, handler: unknown) {
      hooks.set(hook, handler);
    },
    registerAgentToolResultMiddleware(fn) {
      middleware = fn;
    },
  };
  createKibiOpenClaw({ env, stateBaseDir: tempDir("kibi-state-") }).register(
    api,
  );

  const session: HookContext = {
    sessionKey: "agent:main:one",
    sessionId: "s1",
  };
  let calls = 0;
  const before = (event: BeforeToolCallEvent, context: HookContext = session) =>
    (hooks.get("before_tool_call") as Before)(event, context);
  const after = (event: ToolResultEvent, context: HookContext = session) =>
    (middleware as Middleware)(event, context);

  /** One whole tool call: the pre hook, the tool itself, then its result. */
  const call = (
    toolName: string,
    params: Record<string, unknown>,
    extra: {
      context?: HookContext;
      cwd?: string;
      isError?: boolean;
      details?: unknown;
      derivedPaths?: string[];
      run?: () => void;
    } = {},
  ) => {
    const toolCallId = `call-${++calls}`;
    const context = extra.context ?? session;
    const pre = before(
      {
        toolName,
        params,
        toolCallId,
        ...(extra.derivedPaths ? { derivedPaths: extra.derivedPaths } : {}),
      },
      context,
    );
    extra.run?.();
    const post = after(
      {
        toolCallId,
        toolName,
        args: pre?.params ?? params,
        ...(extra.cwd ? { cwd: extra.cwd } : {}),
        ...(extra.isError ? { isError: true } : {}),
        result: {
          content: [{ type: "text", text: "ok" }],
          ...(extra.details ? { details: extra.details } : {}),
        },
      },
      context,
    );
    const added = post?.result.content?.slice(1) ?? [];
    return {
      params: pre?.params,
      notes: added.map((block) => (block as { text: string }).text).join("\n"),
      result: post?.result,
    };
  };

  const finalize = (
    event: FinalizeEvent = { sessionKey: "agent:main:one" },
    context?: HookContext,
  ) => (hooks.get("before_agent_finalize") as Finalize)(event, context);
  const prompt = (
    context: HookContext | undefined = session,
    event: PromptBuildEvent = {},
  ) => (hooks.get("before_prompt_build") as Prompt)(event, context);
  const endSession = (event: SessionEndEvent, context?: HookContext) =>
    (hooks.get("session_end") as End)(event, context);

  return { before, after, call, finalize, prompt, endSession };
}
