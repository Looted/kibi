import { existsSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Codex runs a plugin's hooks only after the person has trusted them: the
 * review prompt of the interactive client, or a `[hooks.state."<plugin
 * id>:hooks/hooks.json:<event>:<group>:<index>"]` table with `trusted_hash`
 * in `config.toml`. Untrusted hooks are skipped without a message, which
 * leaves the MCP tools and skills working and the hooks silent. A plugin
 * update changes the content hash and asks for the review again, which this
 * cannot see without Codex's hash, so only the absence of any trust is read.
 */

/** The hooks `hooks/hooks.json` of the Codex plugin declares. */
export const CODEX_PLUGIN_HOOK_COUNT = 5;

export type CodexHookTrust = Readonly<{
  /** The Codex configuration file read. */
  configPath: string;
  /** Whether `config.toml` has an enabled Kibi plugin table. */
  installed: boolean;
  /** How many of the plugin's hooks have a recorded trust. */
  trustedHooks: number;
}>;

/** Codex's home: `CODEX_HOME`, else `~/.codex`. */
export function codexHome(
  env: NodeJS.ProcessEnv = process.env,
  home: string = os.homedir(),
): string {
  return env.CODEX_HOME && env.CODEX_HOME.length > 0
    ? env.CODEX_HOME
    : path.join(home, ".codex");
}

/**
 * Reads the Kibi plugin's enablement and hook trust from the user-level
 * `config.toml`. Undefined when the file is absent or not readable.
 */
export function readCodexHookTrust(
  configPath: string = path.join(codexHome(), "config.toml"),
): CodexHookTrust | undefined {
  if (!existsSync(configPath)) return undefined;
  let text: string;
  try {
    text = readFileSync(configPath, "utf8");
  } catch {
    return undefined;
  }
  let installed = false;
  let trustedHooks = 0;
  let table = "";
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    const header = /^\[([^\[\]].*)\]\s*(?:#.*)?$/.exec(line);
    if (header) {
      table = header[1] ?? "";
      continue;
    }
    if (
      /^plugins\.["']kibi-codex@[^"']*["']$/.test(table) &&
      /^enabled\s*=\s*true\b/.test(line)
    )
      installed = true;
    if (
      /^hooks\.state\.["']kibi-codex@[^"']*:hooks\/hooks\.json:/.test(table) &&
      /^trusted_hash\s*=\s*["']\S+["']/.test(line)
    )
      trustedHooks += 1;
  }
  return { configPath, installed, trustedHooks };
}
