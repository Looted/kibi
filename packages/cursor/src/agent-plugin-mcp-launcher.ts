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
 * The MCP launcher of the portable Agent Plugin (bin/mcp-launcher.mjs).
 *
 * Agent Plugins clients start a plugin's MCP server in the plugin's own
 * folder, so the project is often not the working directory. This wrapper finds
 * the directory the session works in and hands it to the bundled copy of the
 * launcher kibi-antigravity ships, which starts the project's own
 * `@getkibi/mcp`, asks the client for its MCP roots, or serves a server that
 * routes each call by its `workspaceRoot`. Nothing is downloaded.
 */

import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  KIBI_WORKSPACE_ENV_KEYS,
  realPathOf,
  resolveKibiWorkspace,
} from "@getkibi/agent-core/workspace-optin";

/**
 * Variables in which hosts name the session's project directory for the
 * processes they start. `PWD` is not one of them: it is the fallback below.
 */
const SESSION_DIRECTORY_ENV_KEYS = [
  "CLAUDE_PROJECT_DIR",
  "COPILOT_SESSION_CWD",
  "ANTIGRAVITY_WORKSPACE",
  "PLUGIN_WORKSPACE",
  "WORKSPACE_FOLDER_PATHS",
] as const;

function isInside(directory: string, parent: string): boolean {
  const relative = path.relative(parent, directory);
  return !relative.startsWith("..") && !path.isAbsolute(relative);
}

function namedDirectories(value: string | undefined): string[] {
  // An unset variable reads as "undefined", which is no absolute path.
  return String(value)
    .split(path.delimiter)
    .map((entry) => entry.trim())
    .filter((entry) => path.isAbsolute(entry));
}

/**
 * The folder the host variables name, when they all name one Kibi project (a
 * shell's inherited `PWD` only when no host names a folder). Each variable
 * stands for the first Kibi folder of its list, else for its first folder, so
 * a host that names a project without Kibi is not overruled by another's.
 */
function namedProject(
  env: NodeJS.ProcessEnv,
  pluginRoot: string,
): string | undefined {
  const named = SESSION_DIRECTORY_ENV_KEYS.map((key) =>
    namedDirectories(env[key]),
  ).filter((folders) => folders.length > 0);
  const lists = named.length > 0 ? named : [namedDirectories(env.PWD)];
  const choices = lists.flatMap((folders) => {
    const projects = folders
      .filter((directory) => !isInside(directory, pluginRoot))
      .map((directory) => ({
        directory,
        ...resolveKibiWorkspace(directory, env),
      }));
    const choice = projects.find((project) => project.optedIn) ?? projects[0];
    return choice ? [choice] : [];
  });
  const [first] = choices;
  if (!first?.optedIn) return undefined;
  const root = realPathOf(first.root);
  return choices.every((choice) => realPathOf(choice.root) === root)
    ? first.directory
    : undefined;
}

/**
 * The directory the launcher takes the session to work in. A working directory
 * outside the plugin is the client's own and is kept, whether or not it is a
 * Kibi workspace: a variable inherited from another host never outranks it.
 * Only a server started inside the plugin looks at the folders hosts name.
 * Undefined when those give no project: the client's MCP roots decide, and
 * nothing is looked for around the plugin's own folder.
 */
function sessionDirectory(
  env: NodeJS.ProcessEnv,
  cwd: string,
  pluginRoot: string,
): string | undefined {
  if (KIBI_WORKSPACE_ENV_KEYS.some((key) => env[key]?.trim())) return cwd;
  if (!isInside(cwd, pluginRoot)) return cwd;
  return namedProject(env, pluginRoot);
}

type LauncherOptions = {
  env: NodeJS.ProcessEnv;
  pluginRoot: string;
  identity: { label: string; mcpHost: string | null };
};

type Launcher = {
  runLauncher(options: LauncherOptions & { cwd: string }): Promise<number>;
  /** Asks the client for its MCP roots without looking at any directory. */
  serveDeferred(options: LauncherOptions): Promise<number>;
};

async function launchPortableMcp(
  pluginRoot: string,
  launcher: Launcher,
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
): Promise<number> {
  const options: LauncherOptions = {
    // PLUGIN_ROOT would let the launcher fall back to a Kibi project around
    // the plugin's own folder, over the client's working directory and roots.
    env: { ...env, PLUGIN_ROOT: undefined },
    pluginRoot,
    // The host is unknown: the server learns the client's name on initialize.
    identity: { label: "kibi-agent-plugin", mcpHost: null },
  };
  const directory = sessionDirectory(env, cwd, pluginRoot);
  return directory === undefined
    ? launcher.serveDeferred(options)
    : launcher.runLauncher({ ...options, cwd: directory });
}

/** True when `entry` is the script Node was started with. */
function isEntrypoint(entry: string | undefined, url: string): boolean {
  // An imported module has no entry of its own: `existsSync` answers false.
  return (
    existsSync(entry as string) &&
    realpathSync(entry as string) === realpathSync(fileURLToPath(url))
  );
}

/**
 * Run the launcher when `scriptUrl` is the script Node was started with. It
 * loads the launcher copied next to the script, one folder below the plugin.
 */
export async function runIfEntrypoint(
  entry: string | undefined,
  scriptUrl: string,
  load = (): Launcher =>
    createRequire(scriptUrl)("./kibi-mcp-launcher.cjs") as Launcher,
): Promise<void> {
  if (!isEntrypoint(entry, scriptUrl)) return;
  const pluginRoot = path.dirname(path.dirname(fileURLToPath(scriptUrl)));
  process.exitCode = await launchPortableMcp(pluginRoot, load());
}

await runIfEntrypoint(process.argv[1], import.meta.url);
