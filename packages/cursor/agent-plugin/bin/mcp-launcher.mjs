// src/agent-plugin-mcp-launcher.ts
import { existsSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import path2 from "node:path";
import { fileURLToPath } from "node:url";

// ../agent-core/dist/workspace-optin.js
import fs from "node:fs";
import path from "node:path";
var KIBI_WORKSPACE_ENV_KEYS = [
  "KIBI_WORKSPACE",
  "KIBI_PROJECT_ROOT",
  "KIBI_ROOT"
];
function nextAncestorDirectory(current) {
  const parent = path.dirname(current);
  return parent === current ? undefined : parent;
}
function hasKibiManifest(directory) {
  return fs.existsSync(path.join(directory, ".kb", "manifest.json"));
}
function hasGitBoundary(directory) {
  return fs.existsSync(path.join(directory, ".git"));
}
function resolveKibiWorkspace(startDir, env = process.env) {
  for (const key of KIBI_WORKSPACE_ENV_KEYS) {
    const value = env[key]?.trim();
    if (value) {
      const root = path.resolve(value);
      return { root, optedIn: hasKibiManifest(root) };
    }
  }
  const start = path.resolve(startDir?.trim() ? startDir : process.cwd());
  let current = start;
  while (current !== undefined) {
    if (hasKibiManifest(current)) {
      return { root: current, optedIn: true };
    }
    if (hasGitBoundary(current)) {
      return { root: current, optedIn: false };
    }
    current = nextAncestorDirectory(current);
  }
  return { root: start, optedIn: false };
}
var MAX_LINK_HOPS = 40;
function linkTargetOf(entry) {
  try {
    return fs.readlinkSync(entry);
  } catch {
    return;
  }
}
function realPathOf(target, hops = 0) {
  const resolved = path.resolve(target);
  try {
    return fs.realpathSync(resolved);
  } catch {
    const parent = path.dirname(resolved);
    if (parent === resolved)
      return resolved;
    const realParent = realPathOf(parent, hops);
    const entry = path.join(realParent, path.basename(resolved));
    const link = linkTargetOf(entry);
    return link === undefined || hops >= MAX_LINK_HOPS ? entry : realPathOf(path.resolve(realParent, link), hops + 1);
  }
}

// src/agent-plugin-mcp-launcher.ts
var SESSION_DIRECTORY_ENV_KEYS = [
  "CLAUDE_PROJECT_DIR",
  "COPILOT_SESSION_CWD",
  "ANTIGRAVITY_WORKSPACE",
  "PLUGIN_WORKSPACE",
  "WORKSPACE_FOLDER_PATHS"
];
function isInside(directory, parent) {
  const relative = path2.relative(parent, directory);
  return !relative.startsWith("..") && !path2.isAbsolute(relative);
}
function namedDirectories(value) {
  return String(value).split(path2.delimiter).map((entry) => entry.trim()).filter((entry) => path2.isAbsolute(entry));
}
function namedProject(env, pluginRoot) {
  const named = SESSION_DIRECTORY_ENV_KEYS.map((key) => namedDirectories(env[key])).filter((folders) => folders.length > 0);
  const lists = named.length > 0 ? named : [namedDirectories(env.PWD)];
  const choices = lists.flatMap((folders) => {
    const projects = folders.filter((directory) => !isInside(directory, pluginRoot)).map((directory) => ({
      directory,
      ...resolveKibiWorkspace(directory, env)
    }));
    const choice = projects.find((project) => project.optedIn) ?? projects[0];
    return choice ? [choice] : [];
  });
  const [first] = choices;
  if (!first?.optedIn)
    return;
  const root = realPathOf(first.root);
  return choices.every((choice) => realPathOf(choice.root) === root) ? first.directory : undefined;
}
function sessionDirectory(env, cwd, pluginRoot) {
  if (KIBI_WORKSPACE_ENV_KEYS.some((key) => env[key]?.trim()))
    return cwd;
  if (!isInside(cwd, pluginRoot))
    return cwd;
  return namedProject(env, pluginRoot);
}
async function launchPortableMcp(pluginRoot, launcher, env = process.env, cwd = process.cwd()) {
  const options = {
    env: { ...env, PLUGIN_ROOT: undefined },
    pluginRoot,
    identity: { label: "kibi-agent-plugin", mcpHost: null }
  };
  const directory = sessionDirectory(env, cwd, pluginRoot);
  return directory === undefined ? launcher.serveDeferred(options) : launcher.runLauncher({ ...options, cwd: directory });
}
function isEntrypoint(entry, url) {
  return existsSync(entry) && realpathSync(entry) === realpathSync(fileURLToPath(url));
}
async function runIfEntrypoint(entry, scriptUrl, load = () => createRequire(scriptUrl)("./kibi-mcp-launcher.cjs")) {
  if (!isEntrypoint(entry, scriptUrl))
    return;
  const pluginRoot = path2.dirname(path2.dirname(fileURLToPath(scriptUrl)));
  process.exitCode = await launchPortableMcp(pluginRoot, load());
}
await runIfEntrypoint(process.argv[1], import.meta.url);
export {
  runIfEntrypoint
};
