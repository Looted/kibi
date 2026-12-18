import path from "node:path";
import {
  KB_SCHEMA_NEWER_CODE,
  type NewerKbSchemaRefusal,
  newerKbSchemaRefusal,
} from "@getkibi/agent-core/kb-schema";
import type { Command } from "commander";
import { resolveKibiWorkspaceRoot } from "./env/bootstrap.js";
import { LATEST_KB_SCHEMA_VERSION } from "./utils/schema-version.js";

/**
 * Top-level commands that never read or write the KB (or must keep working to
 * report it): `doctor` shows the refusal as a failing row, `skills` prints
 * bundled text, `telemetry`, `usage-metrics` and `usage-remediation` handle
 * Kibi's own usage records, and `engine` stops or lists daemons.
 */
export const KB_SCHEMA_EXEMPT_COMMANDS: ReadonlySet<string> = new Set([
  "doctor",
  "skills",
  "telemetry",
  "usage-metrics",
  "usage-remediation",
  "engine",
]);

/** JSON operations that only print bundled skill text. */
export function isKbSchemaExemptOperation(operationName: string): boolean {
  return operationName.startsWith("kb_skills");
}

/** The refusal for the KB the command works on, or null. */
export function kbSchemaRefusalFor(
  workspaceRoot: string,
): NewerKbSchemaRefusal | null {
  return newerKbSchemaRefusal(workspaceRoot, LATEST_KB_SCHEMA_VERSION);
}

function topLevelCommand(command: Command): string {
  let current = command;
  while (current.parent?.parent) current = current.parent;
  return current.name();
}

/**
 * Refuse every command that works on a KB a newer Kibi wrote, before the
 * command opens or compiles anything. Routes that take `--input` refuse in
 * `runJsonInvocation` instead, so they answer with their JSON error envelope.
 */
export function registerKbSchemaGuard(program: Command): void {
  program.hook("preAction", (_root, actionCommand) => {
    if (KB_SCHEMA_EXEMPT_COMMANDS.has(topLevelCommand(actionCommand))) return;
    const options = actionCommand.opts<{ input?: unknown; schema?: boolean }>();
    if (options.input !== undefined || options.schema === true) return;
    const cwd = process.cwd();
    // `init` works on the current directory, never an enclosing KB.
    const root =
      topLevelCommand(actionCommand) === "init"
        ? path.resolve(cwd)
        : resolveKibiWorkspaceRoot(cwd);
    const refusal = kbSchemaRefusalFor(root);
    if (refusal === null) return;
    actionCommand.error(`Error [${KB_SCHEMA_NEWER_CODE}]: ${refusal.message}`, {
      exitCode: 1,
      code: "kibi.kbSchemaNewer",
    });
  });
}
