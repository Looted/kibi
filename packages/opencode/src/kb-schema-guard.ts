import { newerKbSchemaRefusal } from "@getkibi/agent-core/kb-schema";

import * as logger from "./logger.js";
import { type ToastCapableClient, sendToast } from "./toast.js";

/** The hook that adds to the system prompt, where the upgrade notice goes. */
const SYSTEM_TRANSFORM = "experimental.chat.system.transform";

/** Hooks that only register Kibi's bundled skills and read no KB record. */
const UNGUARDED_HOOKS: ReadonlySet<string> = new Set(["config"]);

/**
 * Wrap the plugin's hooks so that a KB a newer Kibi wrote is refused: the
 * hooks do nothing with it (no snippets, no guards, no `kibi sync` or
 * `kibi check`, which the CLI refuses too), and the system prompt of every
 * turn carries the upgrade message instead. Checked on each call, since the
 * KB can change under a running host (a pull, a branch switch).
 */
export function guardHooksForNewerKbSchema<T extends object>(
  hooks: T,
  worktree: string,
  client?: ToastCapableClient,
): T {
  let reported = false;
  const report = (message: string): void => {
    if (reported) return;
    reported = true;
    logger.error(`kibi-opencode: ${message}`);
    if (client !== undefined) {
      void sendToast(client, {
        variant: "error",
        title: "Kibi OpenCode",
        message,
        duration: 12000,
      });
    }
  };
  const guarded: Record<string, unknown> = {};
  for (const [name, hook] of Object.entries(hooks)) {
    if (typeof hook !== "function" || UNGUARDED_HOOKS.has(name)) {
      guarded[name] = hook;
      continue;
    }
    guarded[name] = (...args: unknown[]): unknown => {
      const refusal = newerKbSchemaRefusal(worktree);
      if (refusal === null) {
        reported = false;
        return (hook as (...rest: unknown[]) => unknown)(...args);
      }
      report(refusal.message);
      if (name === SYSTEM_TRANSFORM) {
        const output = args[1] as { system: string[] };
        if (!output.system.includes(refusal.message)) {
          output.system.push(refusal.message);
        }
      }
      return undefined;
    };
  }
  return guarded as T;
}
