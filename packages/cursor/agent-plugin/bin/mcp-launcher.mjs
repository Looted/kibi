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
function sessionDirectory(env, cwd, pluginRoot) {
  if (KIBI_WORKSPACE_ENV_KEYS.some((key) => env[key]?.trim()))
    return cwd;
  const named = SESSION_DIRECTORY_ENV_KEYS.flatMap((key) => namedDirectories(env[key]));
  const hints = named.length > 0 ? named : namedDirectories(env.PWD);
  const candidates = [cwd, ...hints].filter((directory) => !isInside(directory, pluginRoot));
  return candidates.find((directory) => resolveKibiWorkspace(directory, env).optedIn) ?? cwd;
}
async function launchPortableMcp(pluginRoot, launcher, env = process.env, cwd = process.cwd()) {
  return launcher.runLauncher({
    env,
    cwd: sessionDirectory(env, cwd, pluginRoot),
    pluginRoot,
    identity: { label: "kibi-agent-plugin", mcpHost: null }
  });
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
  runIfEntrypoint,
  sessionDirectory
};
