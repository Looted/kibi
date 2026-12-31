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

/** Most symlinks followed to a path that does not exist, as the kernel does. */
const MAX_LINK_HOPS = 40;

function linkTargetOf(entry: string): string | undefined {
  try {
    return fs.readlinkSync(entry);
  } catch {
    // rationale: an empty handler also returns undefined.
    // Stryker disable next-line BlockStatement
    return undefined;
  }
}

/**
 * `target` with every symlink resolved. A path that does not exist yet keeps
 * its missing tail below the nearest ancestor that does, and a symlink to a
 * missing file is still followed: a write through it creates that file.
 */
export function realPathOf(target: string, hops = 0): string {
  const resolved = path.resolve(target);
  try {
    return fs.realpathSync(resolved);
  } catch {
    const parent = path.dirname(resolved);
    if (parent === resolved) return resolved;
    const realParent = realPathOf(parent, hops);
    const entry = path.join(realParent, path.basename(resolved));
    const link = linkTargetOf(entry);
    return link === undefined || hops >= MAX_LINK_HOPS
      ? entry
      : realPathOf(path.resolve(realParent, link), hops + 1);
  }
}

/**
 * True when a directory strictly between `filePath` and `root` is a boundary;
 * `filePath` must lie below `root`. Directories are compared with
 * `paths.relative`, which ignores case on Windows, so a path on `c:\\` under a
 * root on `C:\\` stops at that root.
 */
export function hasNestedBoundary(
  root: string,
  filePath: string,
  paths: Pick<typeof path, "dirname" | "relative"> = path,
  isBoundary: (directory: string) => boolean = (directory) =>
    hasGitBoundary(directory) || hasKibiManifest(directory),
): boolean {
  for (
    let current = paths.dirname(filePath);
    paths.relative(root, current) !== "";
    current = paths.dirname(current)
  ) {
    if (isBoundary(current)) return true;
  }
  return false;
}

/** `target` relative to `root`, or undefined when it is not below it. */
function below(root: string, target: string): string | undefined {
  const relative = path.relative(root, target);
  return relative === "" ||
    relative === ".." ||
    relative.startsWith(`..${path.sep}`) ||
    path.isAbsolute(relative)
    ? undefined
    : relative;
}

/** Whether the knowledge base records code in a file under `directory`. */
function recordsCodeUnder(root: string, directory: string): boolean {
  let manifest: Buffer | undefined;
  try {
    manifest = fs.readFileSync(path.join(root, ".kb", "symbols.yaml"));
  } catch {
    // No readable manifest records nothing: `undefined` matches no line.
  }
  const escaped = directory.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `^[ \\t-]*sourceFile:[ \\t]*["']?(?:\\./)?${escaped}/`,
    "m",
  ).test(String(manifest));
}

/**
 * The path of a file the workspace reaches through one of its own directory
 * symlinks that leads out of it: `.kb/`, or a source directory the knowledge
 * base records code in. Any other link out of the workspace, and a link to a
 * file, leaves the file unowned.
 */
function linkedOutPath(
  workspaceRoot: string,
  root: string,
  logical: string,
): string | undefined {
  const relative =
    below(path.resolve(workspaceRoot), logical) ?? below(root, logical);
  if (relative === undefined) return undefined;
  const segments = relative.split(path.sep);
  const depth = segments.findIndex(
    (_, index) =>
      linkTargetOf(path.join(root, ...segments.slice(0, index + 1))) !==
      undefined,
  );
  // With no link, or a linked file, nothing lies below the target.
  const linked = segments.slice(0, depth + 1);
  const target = realPathOf(path.join(root, ...linked));
  // A second link below the first must not lead on elsewhere.
  if (below(target, realPathOf(logical)) === undefined) return undefined;
  const name = linked.join("/");
  if (name !== ".kb") {
    // A linked checkout or Kibi workspace of its own is not this one's.
    if (hasNestedBoundary(root, path.join(root, relative))) return undefined;
    if (!recordsCodeUnder(root, name)) return undefined;
  }
  return segments.join("/");
}

/**
 * `filePath` relative to `workspaceRoot` (forward slashes), or undefined when
 * the workspace does not own it: it lies outside the root, or below a nested
 * `.git` or `.kb/manifest.json` boundary (such as a Git worktree under
 * `.worktrees/<branch>/`). A relative `filePath` resolves against `cwd`.
 * Symlinks are resolved on both sides first; only the workspace's own `.kb/`
 * and recorded source directories may be linked out of it (see
 * {@link linkedOutPath}).
 */
export function ownedRelativePath(
  workspaceRoot: string,
  filePath: string,
  cwd: string = workspaceRoot,
): string | undefined {
  const root = realPathOf(workspaceRoot);
  const logical = path.resolve(cwd, filePath);
  const resolved = realPathOf(logical);
  const relative = below(root, resolved);
  if (relative === undefined)
    return linkedOutPath(workspaceRoot, root, logical);
  if (hasNestedBoundary(root, resolved)) return undefined;
  return relative.split(path.sep).join("/");
}

/** True when the workspace owns `filePath` (see {@link ownedRelativePath}). */
export function isOwnedByWorkspace(
  workspaceRoot: string,
  filePath: string,
): boolean {
  return ownedRelativePath(workspaceRoot, filePath) !== undefined;
}
