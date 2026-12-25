#!/usr/bin/env node

/**
 * Consumer-side entrypoint for Cursor's MCP process launcher.
 */

/**
 * Launch the kibi-mcp package installed by the consumer project.
 *
 * Cursor resolves this command from the plugin-root manifest, but the process
 * cwd is host-controlled and is not a reliable consumer workspace (it may be
 * the plugin directory or another host directory). This adapter deliberately
 * knows nothing about the Kibi source tree: it resolves the unrelated consumer
 * workspace from Cursor's workspace-folder data or explicit environment,
 * finds that workspace's kibi-mcp package, and runs its declared bin with the
 * consumer as both cwd and KIBI_WORKSPACE.
 */

import { spawn } from "node:child_process";
import * as fs from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_NAME = "@getkibi/mcp";
// kibi-mcp is the package's earlier, unscoped name; projects that have not
// moved to @getkibi/mcp yet still install it. Both declare the kibi-mcp bin.
const PACKAGE_NAMES = [PACKAGE_NAME, "kibi-mcp"];
const BIN_NAME = "kibi-mcp";
const PLACEHOLDER_PATTERN = /\$\{[^}]+\}/;
const SIGNAL_EXIT_CODES = {
  SIGHUP: 129,
  SIGINT: 130,
  SIGTERM: 143,
  SIGBREAK: 148,
};

function readJson(path) {
  return JSON.parse(fs.readFileSync(path, "utf8"));
}

function isDirectory(path) {
  try {
    return fs.statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function isPlaceholder(value) {
  return PLACEHOLDER_PATTERN.test(value.trim());
}

function normalizeWorkspacePath(value, baseDirectory) {
  const trimmed = typeof value === "string" ? value.trim() : "";
  if (!trimmed || isPlaceholder(trimmed)) return null;
  const candidate = isAbsolute(trimmed)
    ? trimmed
    : resolve(baseDirectory, trimmed);
  return isDirectory(candidate) ? resolve(candidate) : null;
}

/**
 * Cursor has used both a platform-delimited string and a JSON-like list for
 * workspace-folder environment values. Accept both without treating a
 * literal unresolved placeholder as a path relative to the plugin directory.
 */
export function parseWorkspaceFolderPaths(value) {
  if (typeof value !== "string" || !value.trim()) return [];
  const trimmed = value.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed.filter((item) => typeof item === "string");
      }
    } catch {
      // Fall through to the platform-delimited form.
    }
  }

  const separator = process.platform === "win32" ? ";" : ":";
  const separated = trimmed.split(separator);
  const values =
    separated.length === 1 && trimmed.includes(",")
      ? trimmed.split(",")
      : separated;
  return values
    .flatMap((item) =>
      process.platform === "win32" ? item.split(",") : [item],
    )
    .map((item) => item.trim())
    .filter(Boolean);
}

export function nextAncestorDirectory(current) {
  const parent = dirname(current);
  return parent === current ? undefined : parent;
}

export function packageJsonForResolvedFile(startPath) {
  let current = resolve(startPath);
  try {
    if (!fs.statSync(current).isDirectory()) current = dirname(current);
  } catch {
    current = dirname(current);
  }

  while (current !== undefined) {
    const packageJsonPath = join(current, "package.json");
    if (fs.existsSync(packageJsonPath)) {
      try {
        const packageJson = readJson(packageJsonPath);
        if (PACKAGE_NAMES.includes(packageJson.name)) {
          return { packageJsonPath, packageRoot: current, packageJson };
        }
      } catch {
        // Keep walking if a parent package manifest is malformed.
      }
    }
    current = nextAncestorDirectory(current);
  }
  return null;
}

function isWithinRoot(rootPath, candidatePath) {
  const relativePath = relative(resolve(rootPath), resolve(candidatePath));
  return (
    relativePath === "" ||
    (!relativePath.startsWith("..") && !isAbsolute(relativePath))
  );
}

export function hasConsumerNodeModulesLink(workspaceRoot, packageRoot) {
  return PACKAGE_NAMES.some((packageName) => {
    try {
      const linkPath = join(workspaceRoot, "node_modules", packageName);
      const linkedRoot = fs.realpathSync(linkPath);
      return (
        isWithinRoot(linkedRoot, packageRoot) ||
        isWithinRoot(packageRoot, linkedRoot)
      );
    } catch {
      return false;
    }
  });
}

export function isProjectScopedPackage(workspaceRoot, packageRoot) {
  if (isWithinRoot(workspaceRoot, packageRoot)) return true;

  // pnpm can expose a package through a symlink whose realpath is outside the
  // workspace. Require that the consumer's node_modules entry points to it;
  // this rejects arbitrary NODE_PATH/global packages while retaining that
  // package-manager layout. Yarn PnP has no node_modules entry, so only its
  // active resolver hook may authorize an out-of-tree package.
  return (
    hasConsumerNodeModulesLink(workspaceRoot, packageRoot) ||
    Boolean(process.versions.pnp)
  );
}

/**
 * Resolve the consumer's package through Node's project-scoped resolver. This
 * works with npm, pnpm, Yarn, and Bun layouts, unlike a hard-coded .bin path.
 */
export function resolveProjectLocalMcp(workspaceRoot) {
  const root = resolve(workspaceRoot);
  const consumerRequire = createRequire(join(root, "package.json"));
  let packageInfo = null;

  for (const packageName of PACKAGE_NAMES) {
    try {
      packageInfo = packageJsonForResolvedFile(
        consumerRequire.resolve(`${packageName}/package.json`),
      );
    } catch {
      try {
        packageInfo = packageJsonForResolvedFile(
          consumerRequire.resolve(packageName),
        );
      } catch {
        packageInfo = null;
      }
    }
    if (packageInfo) break;
  }

  if (!packageInfo) {
    throw new Error(
      `[KIBI-CURSOR] No project-local ${PACKAGE_NAME} package was found for ${root}. ` +
        `Install it in that workspace (for example: npm install --save-dev ${PACKAGE_NAME}) and reload Cursor. ` +
        `The plugin launcher does not use a global ${PACKAGE_NAME}; to use one, add the manual MCP entry from the kibi-cursor README instead.`,
    );
  }

  if (!isProjectScopedPackage(root, packageInfo.packageRoot)) {
    throw new Error(
      `[KIBI-CURSOR] Resolved ${PACKAGE_NAME} outside the consumer workspace: ${packageInfo.packageRoot}. Install it in ${root}; global, plugin-local, and ambient NODE_PATH packages are not supported.`,
    );
  }

  const declaredBin = packageInfo.packageJson.bin;
  const binEntry =
    typeof declaredBin === "string"
      ? declaredBin
      : declaredBin && typeof declaredBin === "object"
        ? declaredBin[BIN_NAME]
        : undefined;
  if (typeof binEntry !== "string" || !binEntry) {
    throw new Error(
      `[KIBI-CURSOR] Project-local ${PACKAGE_NAME} does not declare a ${BIN_NAME} executable.`,
    );
  }

  const binPath = resolve(packageInfo.packageRoot, binEntry);
  if (!fs.existsSync(binPath)) {
    throw new Error(
      `[KIBI-CURSOR] Project-local ${PACKAGE_NAME} declares a missing executable: ${binPath}. Reinstall the workspace dependency and reload Cursor.`,
    );
  }

  return {
    packageRoot: packageInfo.packageRoot,
    packageJsonPath: packageInfo.packageJsonPath,
    packageJson: packageInfo.packageJson,
    binPath,
  };
}

export function hasDeclaredProjectDependency(workspaceRoot) {
  const packageJsonPath = join(workspaceRoot, "package.json");
  if (!fs.existsSync(packageJsonPath)) return false;
  try {
    const packageJson = readJson(packageJsonPath);
    return [
      packageJson.dependencies,
      packageJson.devDependencies,
      packageJson.optionalDependencies,
      packageJson.peerDependencies,
    ].some((dependencies) =>
      Boolean(
        dependencies &&
          typeof dependencies === "object" &&
          PACKAGE_NAMES.some((packageName) => dependencies[packageName]),
      ),
    );
  } catch {
    return false;
  }
}

function isDemonstrablyProjectWorkspace(workspaceRoot) {
  return (
    fs.existsSync(join(workspaceRoot, ".git")) ||
    fs.existsSync(join(workspaceRoot, ".kb")) ||
    hasDeclaredProjectDependency(workspaceRoot)
  );
}

function usableWorkspaceCandidates(values, baseDirectory) {
  return values
    .map((value) => normalizeWorkspacePath(value, baseDirectory))
    .filter((value, index, all) => value && all.indexOf(value) === index)
    .filter((value) => {
      try {
        resolveProjectLocalMcp(value);
        return true;
      } catch {
        return false;
      }
    });
}

function chooseSingleWorkspace(candidates, source) {
  if (candidates.length > 1) {
    throw new Error(
      `[KIBI-CURSOR] ${source} names multiple workspaces with project-local ${PACKAGE_NAME}: ${candidates.join(", ")}. Open a single-root workspace or set KIBI_WORKSPACE to one root.`,
    );
  }
  return candidates[0];
}

/** Resolve the consumer workspace without ever defaulting to the plugin root. */
export function resolveWorkspaceRoot(explicitWorkspace, options = {}) {
  const cwd = resolve(options.cwd ?? process.cwd());
  const env = options.env ?? process.env;

  if (typeof explicitWorkspace === "string" && explicitWorkspace.trim()) {
    const explicit = normalizeWorkspacePath(explicitWorkspace, cwd);
    // Cursor can leave ${workspaceFolder} unresolved. It is invalid, so allow
    // the environment fallbacks below rather than resolving it under cwd.
    if (explicit) return explicit;
  }

  const folderCandidates = chooseSingleWorkspace(
    usableWorkspaceCandidates(
      parseWorkspaceFolderPaths(env.WORKSPACE_FOLDER_PATHS),
      cwd,
    ),
    "WORKSPACE_FOLDER_PATHS",
  );
  if (folderCandidates) return folderCandidates;

  for (const name of ["KIBI_WORKSPACE", "CURSOR_WORKSPACE"]) {
    const candidate = chooseSingleWorkspace(
      usableWorkspaceCandidates([env[name]], cwd),
      name,
    );
    if (candidate) return candidate;
  }

  // A plugin installation is commonly the current cwd. Only use it when
  // project markers make it demonstrably a consumer project and its local
  // package can be resolved; never use an ambient/plugin-local package merely
  // because it happens to be on disk.
  if (isDemonstrablyProjectWorkspace(cwd)) {
    try {
      resolveProjectLocalMcp(cwd);
      return cwd;
    } catch {
      // Continue to the actionable error below.
    }
  }

  throw new Error(
    `[KIBI-CURSOR] Unable to determine a consumer workspace. Cursor must provide \${workspaceFolder}, WORKSPACE_FOLDER_PATHS, KIBI_WORKSPACE, or CURSOR_WORKSPACE; the selected workspace must contain project-local ${PACKAGE_NAME}.`,
  );
}

export function signalExitCode(signal) {
  return SIGNAL_EXIT_CODES[signal] ?? 1;
}

export function isLaunchEntrypoint(argv1, moduleUrl) {
  const entrypoint = argv1 ? resolve(argv1) : undefined;
  return entrypoint === resolve(fileURLToPath(moduleUrl));
}

export async function runLaunchEntrypoint(
  argv = process.argv.slice(2),
  env = process.env,
) {
  const exitCode = await launchKibiMcp(argv, env);
  process.exitCode = exitCode;
  return exitCode;
}

/** Spawn the project-local MCP server and mirror its transport and exit state. */
export function launchKibiMcp(
  argv = process.argv.slice(2),
  env = process.env,
  spawnImpl = spawn,
) {
  const [explicitWorkspace, ...childArgs] = argv;
  let workspaceRoot;
  let projectLocal;
  try {
    workspaceRoot = resolveWorkspaceRoot(explicitWorkspace, {
      cwd: process.cwd(),
      env,
    });
    projectLocal = resolveProjectLocalMcp(workspaceRoot);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    process.stderr.write(`${message}\n`);
    return Promise.resolve(1);
  }

  const child = spawnImpl(
    process.execPath,
    [projectLocal.binPath, ...childArgs],
    {
      cwd: workspaceRoot,
      env: {
        ...env,
        // Attach without pinning: a pinned server (KIBI_WORKSPACE) disables
        // per-call workspace routing, so worktree calls would be answered from
        // this checkout. An operator-set KIBI_WORKSPACE still passes through.
        KIBI_MCP_ATTACH_ROOT: workspaceRoot,
        // Identify the host on usage rows. This never enables telemetry;
        // KIBI_DIAGNOSTIC_MODE stays the operator's explicit opt-in and is
        // passed through untouched.
        KIBI_MCP_HOST: "cursor",
        // This plugin's session-start hook shows the plugin offer.
        KIBI_OFFER_IN_SESSION_START: "1",
      },
      stdio: ["inherit", "inherit", "inherit"],
    },
  );

  return new Promise((resolveExit) => {
    let finished = false;
    const signalHandlers = new Map();
    const finish = (exitCode) => {
      if (finished) return;
      finished = true;
      for (const [signal, handler] of signalHandlers) {
        process.removeListener(signal, handler);
      }
      resolveExit(exitCode);
    };

    for (const signal of ["SIGHUP", "SIGINT", "SIGTERM", "SIGBREAK"]) {
      if (process.platform === "win32" && signal !== "SIGBREAK") continue;
      const handler = () => {
        if (!child.killed) child.kill(signal);
      };
      signalHandlers.set(signal, handler);
      process.once(signal, handler);
    }

    child.once("error", (error) => {
      process.stderr.write(
        `[KIBI-CURSOR] Failed to start project-local ${PACKAGE_NAME}: ${error.message}\n`,
      );
      finish(1);
    });
    child.once("close", (code, signal) => {
      finish(signal ? signalExitCode(signal) : (code ?? 1));
    });
  });
}

export async function runLaunchIfEntrypoint(
  isEntrypoint = isLaunchEntrypoint(process.argv[1], import.meta.url),
  start = runLaunchEntrypoint,
) {
  if (!isEntrypoint) return;
  await start();
}

await runLaunchIfEntrypoint();
