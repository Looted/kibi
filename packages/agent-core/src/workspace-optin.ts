import fs from "node:fs";
import path from "node:path";

/**
 * Workspace opt-in for the Kibi agent plugins (Claude Code, Codex, ZCode).
 *
 * A plugin may be installed and enabled globally, but it must stay silent in
 * workspaces that never adopted Kibi. A workspace is opted in when its Kibi
 * project root owns `.kb/manifest.json` (the lifecycle manifest `kibi init`
 * creates). Executable availability, global installation, or plugin
 * enablement never count as opt-in.
 *
 * Root resolution mirrors the Kibi MCP workspace resolver: an explicit
 * `KIBI_WORKSPACE` / `KIBI_PROJECT_ROOT` / `KIBI_ROOT` environment override
 * wins, then the walk from the session directory stops at the first
 * `.kb/manifest.json` (opted in) or `.git` boundary (not opted in, unless the
 * boundary directory itself is opted in). Stopping at `.git` keeps sibling and
 * enclosing repositories — including unrelated checkouts above a worktree —
 * from leaking opt-in into this workspace; a Git worktree carries its own
 * `.git` file, so its root is evaluated independently of the main checkout.
 *
 * The plugins' standalone `bin/mcp-launcher.cjs` scripts keep their own copy
 * of this walk because they run without any installed dependency.
 */

export const KIBI_WORKSPACE_ENV_KEYS = [
  "KIBI_WORKSPACE",
  "KIBI_PROJECT_ROOT",
  "KIBI_ROOT",
] as const;

export type KibiWorkspaceResolution = {
  /** Kibi project root used for opt-in and state isolation. */
  root: string;
  /** True only when `root/.kb/manifest.json` exists. */
  optedIn: boolean;
};

function nextAncestorDirectory(current: string): string | undefined {
  const parent = path.dirname(current);
  return parent === current ? undefined : parent;
}

function hasKibiManifest(directory: string): boolean {
  return fs.existsSync(path.join(directory, ".kb", "manifest.json"));
}

function hasGitBoundary(directory: string): boolean {
  return fs.existsSync(path.join(directory, ".git"));
}

export function resolveKibiWorkspace(
  startDir: string | undefined,
  env: NodeJS.ProcessEnv = process.env,
): KibiWorkspaceResolution {
  for (const key of KIBI_WORKSPACE_ENV_KEYS) {
    const value = env[key]?.trim();
    if (value) {
      const root = path.resolve(value);
      return { root, optedIn: hasKibiManifest(root) };
    }
  }

  const start = path.resolve(startDir?.trim() ? startDir : process.cwd());
  let current: string | undefined = start;
  while (current !== undefined) {
    if (hasKibiManifest(current)) {
      return { root: current, optedIn: true };
    }
    if (hasGitBoundary(current)) {
      return { root: current, optedIn: false };
    }
    current = nextAncestorDirectory(current);
  }

  // The walk checked `start` for a manifest first, so reaching the
  // filesystem root means the start directory is not opted in.
  return { root: start, optedIn: false };
}

/**
 * Return true only when `filePath` is inside `workspaceRoot` AND does not
 * cross a nested `.git` or `.kb/manifest.json` boundary (such as a Git
 * worktree under `.worktrees/<branch>/...`). Prevents an outer checkout's
 * hooks from firing on edits isolated inside a nested worktree or sub-repo.
 */
export function isOwnedByWorkspace(
  workspaceRoot: string,
  filePath: string,
): boolean {
  const root = path.resolve(workspaceRoot);
  const resolved = path.isAbsolute(filePath)
    ? path.resolve(filePath)
    : path.resolve(root, filePath);
  const rel = path.relative(root, resolved);
  if (rel.startsWith("..") || path.isAbsolute(rel)) {
    return false;
  }

  let current: string | undefined = path.dirname(resolved);
  while (current !== undefined && current !== root) {
    if (hasGitBoundary(current) || hasKibiManifest(current)) {
      return false;
    }
    const parent = nextAncestorDirectory(current);
    if (parent === undefined) {
      return false;
    }
    current = parent;
  }
  return current === root;
}
