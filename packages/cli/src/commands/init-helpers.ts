/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  constants,
  type Stats,
  chmodSync,
  copyFileSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  statSync,
  writeFileSync,
} from "node:fs";
import * as path from "node:path";
import fg from "fast-glob";
import {
  getBranchDiagnostic,
  resolveActiveBranch,
} from "../utils/branch-resolver.js";
import {
  branchStorePath,
  ensureBranchStoreManifest,
} from "../utils/branch-store-locator.js";
import type { GitRepositoryContext } from "../utils/git-repository-context.js";
import { defaultKbManifest, writeKbManifest } from "../utils/kb-manifest.js";
import { ENTITY_LANES, KB_PATHS } from "../utils/kb-paths.js";
import { SYMBOLS_MANIFEST_COMMENT_BLOCK } from "./sync/manifest.js";

// Git executes hooks in a non-login POSIX /bin/sh where version managers
// (nvm, volta, fnm, asdf, mise) and Homebrew are often off PATH. Probe their
// standard locations for an executable `node` before resolving `kibi`, so
// both `#!/usr/bin/env node` shebangs and globally-installed CLIs work.
const KIBI_NODE_RESOLVER = `if ! command -v node >/dev/null 2>&1; then
  kibi_node_dir=""
  _kibi_pick_node() {
    kibi_suffix="$1"
    shift
    kibi_best_dir=""
    kibi_best_maj=-1
    kibi_best_min=-1
    kibi_best_pat=-1
    for kibi_cand in "$@"; do
      [ -f "$kibi_cand" ] && [ -x "$kibi_cand" ] || continue
      kibi_ver="\${kibi_cand%/$kibi_suffix}"
      kibi_ver="\${kibi_ver##*/}"
      kibi_ver="\${kibi_ver#v}"
      kibi_ver="\${kibi_ver%%-*}"
      kibi_maj="\${kibi_ver%%.*}"
      kibi_rest="\${kibi_ver#*.}"
      if [ "$kibi_rest" = "$kibi_ver" ]; then
        kibi_min=0
        kibi_pat=0
      else
        kibi_min="\${kibi_rest%%.*}"
        kibi_pat="\${kibi_rest#*.}"
        if [ "$kibi_pat" = "$kibi_rest" ]; then
          kibi_pat=0
        else
          kibi_pat="\${kibi_pat%%.*}"
        fi
      fi
      case "\${kibi_maj:-x}:\${kibi_min:-x}:\${kibi_pat:-x}" in
        *[!0-9:]*) continue ;;
      esac
      if [ "$kibi_maj" -gt "$kibi_best_maj" ] ||
         { [ "$kibi_maj" -eq "$kibi_best_maj" ] && [ "$kibi_min" -gt "$kibi_best_min" ]; } ||
         { [ "$kibi_maj" -eq "$kibi_best_maj" ] && [ "$kibi_min" -eq "$kibi_best_min" ] && [ "$kibi_pat" -gt "$kibi_best_pat" ]; }; then
        kibi_best_maj="$kibi_maj"
        kibi_best_min="$kibi_min"
        kibi_best_pat="$kibi_pat"
        kibi_best_dir="\${kibi_cand%/node}"
      fi
    done
    kibi_node_dir="$kibi_best_dir"
  }
  kibi_nvm_dir="\${NVM_DIR:-\${HOME:+$HOME/.nvm}}"
  if [ -n "$kibi_nvm_dir" ] && [ -d "$kibi_nvm_dir" ]; then
    if [ -f "$kibi_nvm_dir/current/bin/node" ] && [ -x "$kibi_nvm_dir/current/bin/node" ]; then
      kibi_node_dir="$kibi_nvm_dir/current/bin"
    fi
    if [ -z "$kibi_node_dir" ] && [ -f "$kibi_nvm_dir/alias/default" ] && [ -r "$kibi_nvm_dir/alias/default" ]; then
      kibi_alias=""
      read -r kibi_alias < "$kibi_nvm_dir/alias/default" || true
      kibi_hops=0
      while [ -n "$kibi_alias" ] && [ "$kibi_hops" -lt 5 ]; do
        case "$kibi_alias" in *..*|/*) break ;; esac
        if [ -f "$kibi_nvm_dir/alias/$kibi_alias" ] && [ -r "$kibi_nvm_dir/alias/$kibi_alias" ]; then
          kibi_next=""
          read -r kibi_next < "$kibi_nvm_dir/alias/$kibi_alias" || true
          kibi_alias="$kibi_next"
          kibi_hops=$((kibi_hops + 1))
        else
          break
        fi
      done
      case "\${kibi_alias#v}" in
        ""|*[!0-9.]*) ;;
        *)
          kibi_prefix="v\${kibi_alias#v}"
          if [ -f "$kibi_nvm_dir/versions/node/$kibi_prefix/bin/node" ] && [ -x "$kibi_nvm_dir/versions/node/$kibi_prefix/bin/node" ]; then
            kibi_node_dir="$kibi_nvm_dir/versions/node/$kibi_prefix/bin"
          else
            _kibi_pick_node "bin/node" "$kibi_nvm_dir"/versions/node/"$kibi_prefix".*/bin/node
          fi
          ;;
      esac
    fi
    if [ -z "$kibi_node_dir" ]; then
      _kibi_pick_node "bin/node" "$kibi_nvm_dir"/versions/node/*/bin/node
    fi
  fi
  if [ -z "$kibi_node_dir" ]; then
    kibi_volta_dir="\${VOLTA_HOME:-\${HOME:+$HOME/.volta}}"
    if [ -n "$kibi_volta_dir" ] && [ -f "$kibi_volta_dir/bin/node" ] && [ -x "$kibi_volta_dir/bin/node" ]; then
      kibi_node_dir="$kibi_volta_dir/bin"
    fi
  fi
  if [ -z "$kibi_node_dir" ]; then
    for kibi_fnm_dir in "\${FNM_DIR:-}" "\${XDG_DATA_HOME:+$XDG_DATA_HOME/fnm}" "\${HOME:+$HOME/.local/share/fnm}" "\${HOME:+$HOME/.fnm}"; do
      [ -n "$kibi_fnm_dir" ] || continue
      if [ -f "$kibi_fnm_dir/aliases/default/bin/node" ] && [ -x "$kibi_fnm_dir/aliases/default/bin/node" ]; then
        kibi_node_dir="$kibi_fnm_dir/aliases/default/bin"
        break
      fi
      if [ -d "$kibi_fnm_dir/node-versions" ]; then
        _kibi_pick_node "installation/bin/node" "$kibi_fnm_dir"/node-versions/*/installation/bin/node
        if [ -n "$kibi_node_dir" ]; then
          break
        fi
      fi
    done
  fi
  if [ -z "$kibi_node_dir" ]; then
    kibi_asdf_dir="\${ASDF_DATA_DIR:-\${HOME:+$HOME/.asdf}}"
    kibi_mise_dir="\${MISE_DATA_DIR:-\${XDG_DATA_HOME:+$XDG_DATA_HOME/mise}}"
    if [ -z "$kibi_mise_dir" ] && [ -n "\${HOME:-}" ]; then
      kibi_mise_dir="$HOME/.local/share/mise"
    fi
    for kibi_cand_dir in "\${kibi_asdf_dir:+$kibi_asdf_dir/shims}" "\${kibi_mise_dir:+$kibi_mise_dir/shims}" "/opt/homebrew/bin" "/usr/local/bin"; do
      if [ -n "$kibi_cand_dir" ] && [ -f "$kibi_cand_dir/node" ] && [ -x "$kibi_cand_dir/node" ]; then
        kibi_node_dir="$kibi_cand_dir"
        break
      fi
    done
  fi
  unset -f _kibi_pick_node 2>/dev/null || true
  if [ -n "$kibi_node_dir" ]; then
    PATH="\${kibi_node_dir}\${PATH:+:$PATH}"
    export PATH
  fi
fi
if ! command -v node >/dev/null 2>&1; then
  echo "kibi: cannot locate 'node' on PATH or in standard version-manager locations (nvm, volta, fnm, asdf, mise, /opt/homebrew/bin, /usr/local/bin)." >&2
  echo "Ensure Node.js is on PATH for Git hooks, and run 'kibi sync' from your shell so the branch store is not left stale." >&2
  exit 1
fi`;

// Git executes hooks with the caller's PATH, which does not include
// node_modules/.bin, so a locally installed kibi CLI would not resolve.
// Each hook resolves Node.js and the kibi binary up front: PATH first
// (including any probed version-manager bin dir), then a walk up from the
// repository root (git runs hooks from the top of the working tree) for
// local npm/bun dependencies, then the folders of tracked package.json files
// that declare the CLI (Kibi installed in a subfolder or a pnpm workspace
// member), and last a Yarn Plug'n'Play project, which has no
// node_modules/.bin and runs the CLI through "yarn kibi". Commands run
// through kibi_run, which picks the route that was found.
const KIBI_BIN_RESOLVER = `${KIBI_NODE_RESOLVER}
KIBI_BIN="$(command -v kibi 2>/dev/null || true)"
KIBI_YARN_DIR=""
if [ -z "$KIBI_BIN" ]; then
  kibi_dir="$PWD"
  while [ -n "$kibi_dir" ] && [ "$kibi_dir" != "/" ]; do
    if [ -x "$kibi_dir/node_modules/.bin/kibi" ]; then
      KIBI_BIN="$kibi_dir/node_modules/.bin/kibi"
      break
    fi
    kibi_parent="\${kibi_dir%/*}"
    if [ -z "$kibi_parent" ] || [ "$kibi_parent" = "$kibi_dir" ]; then
      break
    fi
    kibi_dir="$kibi_parent"
  done
fi
if [ -z "$KIBI_BIN" ]; then
  kibi_found="$(git ls-files -- package.json '*/package.json' 2>/dev/null | while IFS= read -r kibi_manifest; do
    kibi_member="$PWD/\${kibi_manifest%package.json}"
    grep -qE '"(@getkibi/cli|kibi-cli)"' "$kibi_manifest" 2>/dev/null || continue
    if [ -x "\${kibi_member}node_modules/.bin/kibi" ]; then
      printf 'bin:%s\\n' "\${kibi_member}node_modules/.bin/kibi"
      break
    fi
    if [ -f "\${kibi_member}.pnp.cjs" ]; then
      printf 'yarn:%s\\n' "\${kibi_member%/}"
      break
    fi
  done)"
  case "$kibi_found" in
    bin:*) KIBI_BIN="\${kibi_found#bin:}" ;;
    yarn:*) KIBI_YARN_DIR="\${kibi_found#yarn:}" ;;
  esac
fi
if [ -n "$KIBI_YARN_DIR" ] && ! command -v yarn >/dev/null 2>&1; then
  KIBI_YARN_DIR=""
fi
if [ -z "$KIBI_BIN" ] && [ -z "$KIBI_YARN_DIR" ]; then
  echo "kibi: cannot locate the kibi CLI (checked PATH, node_modules/.bin up from the repository root, the folders of package.json files that declare @getkibi/cli, and Yarn Plug'n'Play)." >&2
  echo "Install @getkibi/cli as a dependency of a package.json in this repository (or globally), then run 'kibi hooks install'." >&2
  exit 1
fi
kibi_run() {
  if [ -n "$KIBI_BIN" ]; then
    "$KIBI_BIN" "$@"
  else
    (cd "$KIBI_YARN_DIR" && yarn kibi "$@")
  fi
}`;

/** Whether `file` is an executable regular file. */
function isExecutableFile(file: string): boolean {
  try {
    const stats = statSync(file);
    // rationale: every caller reads the result as a truthy test, so an
    // undefined result from an empty catch block behaves exactly like false.
    // Stryker disable BlockStatement
    return (
      stats.isFile() &&
      (process.platform === "win32" || (stats.mode & 0o111) !== 0)
    );
  } catch {
    // Stryker restore BlockStatement
    return false;
  }
}

/**
 * Where the managed hooks find the kibi CLI when Git runs them at the top of
 * the working tree, by the same steps the hook's resolver takes: PATH, a walk
 * up from the repository root, the folders of tracked package.json files that
 * declare the CLI, then a Yarn Plug'n'Play project there. Undefined when the
 * hooks would stop with "cannot locate the kibi CLI".
 */
export function hookKibiCliRoute(
  repositoryRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): string | undefined {
  // rationale: an unset PATH has no entries; any placeholder entry is a
  // relative directory that holds no kibi or yarn.
  // Stryker disable next-line StringLiteral
  const pathEntries = (env.PATH ?? "").split(path.delimiter);
  for (const dir of pathEntries) {
    if (dir && isExecutableFile(path.join(dir, "kibi")))
      return path.join(dir, "kibi");
  }
  let dir = path.resolve(repositoryRoot);
  for (;;) {
    const bin = path.join(dir, "node_modules", ".bin", "kibi");
    if (isExecutableFile(bin)) return bin;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  const listed = spawnSync(
    "git",
    ["ls-files", "--", "package.json", "*/package.json"],
    {
      cwd: repositoryRoot,
      encoding: "utf8",
    },
  );
  if (listed.status !== 0) return undefined;
  // rationale: the trailing empty entry names the repository root, which is
  // unreadable as a file and skipped by the catch below like any other.
  // Stryker disable next-line MethodExpression
  for (const manifest of listed.stdout.split("\n").filter(Boolean)) {
    let declares: boolean;
    try {
      // rationale: an unreadable manifest declares nothing, so skipping it
      // and falling through to the declares check behave the same.
      // Stryker disable BlockStatement
      declares = /"(@getkibi\/cli|kibi-cli)"/.test(
        readFileSync(path.join(repositoryRoot, manifest)).toString(),
      );
    } catch {
      // Stryker restore BlockStatement
      continue;
    }
    if (!declares) continue;
    const member = path.join(repositoryRoot, path.dirname(manifest));
    const bin = path.join(member, "node_modules", ".bin", "kibi");
    if (isExecutableFile(bin)) return bin;
    const yarnOnPath = pathEntries.some(
      (entry) => entry && isExecutableFile(path.join(entry, "yarn")),
    );
    if (yarnOnPath && existsSync(path.join(member, ".pnp.cjs")))
      return `yarn kibi (in ${member})`;
  }
  return undefined;
}

const POST_CHECKOUT_HOOK = `#!/bin/sh
# post-checkout hook for kibi
# Parameters: old_ref new_ref branch_flag
# branch_flag is 1 for branch checkout, 0 for file checkout
# Refresh branch/worktree assumptions after checkout so advisory plugin state
# starts from synced KB data instead of stale in-memory cache assumptions.
# Uses default non-coordinate-writing sync to avoid writing
# committed symbol artifacts during automatic hook execution.

old_ref=$1
new_ref=$2
branch_flag=$3

# File checkouts never refresh the KB; skip binary resolution so sandboxed
# test workspaces without an installed kibi CLI can restore tracked files.
if [ "$branch_flag" != "1" ]; then
  exit 0
fi

${KIBI_BIN_RESOLVER}

# Branch stores are derived from the checked-out tracked sources. Never copy
# the old branch's compiled store during checkout.
kibi_run sync
`;

const POST_MERGE_HOOK = `#!/bin/sh
# post-merge hook for kibi
# Parameter: squash_flag (not used)
# Refresh KB state after merge so branch-level assumptions remain current.
# Uses default non-coordinate-writing sync to avoid writing
# committed symbol artifacts during automatic hook execution.

${KIBI_BIN_RESOLVER}

kibi_run sync
`;

const POST_REWRITE_HOOK = `#!/bin/sh
# post-rewrite hook for kibi
# Triggered after git rebase, git commit --amend, etc.
# Parameter: rewrite_type (rebase or amend)
# Uses default non-coordinate-writing sync to avoid writing
# committed symbol artifacts during automatic hook execution.

rewrite_type=$1

${KIBI_BIN_RESOLVER}

if [ "$rewrite_type" = "rebase" ]; then
  kibi_run sync
fi
`;

const PRE_COMMIT_HOOK = `#!/bin/sh
# pre-commit hook for kibi
# Hard enforcement boundary: commits are blocked only here via kibi check.
# The OpenCode plugin remains advisory and must not replace this gate.
# Behavior-changing source edits require staged Kibi impact evidence
# (KB entity docs under .kb/, or authored symbols metadata covering every
# staged declaration). Test-only and docs-only edits are exempt.
# The symbols manifest is checked against the exact staged snapshot before
# traceability validation; symbol coordinates are derived locally and never
# committed. The check never stages files on the user's behalf.

set -e

${KIBI_BIN_RESOLVER}

kibi_run check-generated --staged --changed-only
kibi_run check --staged
`;

const PRE_MERGE_COMMIT_HOOK = `#!/bin/sh
# pre-merge-commit hook for kibi
# Refuses a merge commit on the default branch while the person has not
# answered an assumption the change was made on. Other branches go through.

if [ -d .kb/assumptions ]; then
  set -e
  ${KIBI_BIN_RESOLVER}
  kibi_run hooks guard pre-merge-commit "$@"
fi
`;

const PRE_PUSH_HOOK = `#!/bin/sh
# pre-push hook for kibi
# Refuses a push to the default branch while the person has not
# answered an assumption the change was made on. Other branches go through.

set -e

${KIBI_BIN_RESOLVER}

kibi_run hooks guard pre-push "$@"
`;

export async function getCurrentBranch(
  cwd: string = process.cwd(),
): Promise<string> {
  const result = resolveActiveBranch(cwd);

  if ("error" in result) {
    console.error(getBranchDiagnostic(undefined, result.error));
    throw new Error(`Failed to resolve active branch: ${result.error}`);
  }

  return result.branch;
}

export function createKbDirectoryStructure(
  kbDir: string,
  currentBranch: string,
): void {
  // Preflight all directories before writing; never follow a substituted lane
  // into another location while completing a partial installation.
  const directories = [
    kbDir,
    path.join(kbDir, "schema"),
    ...ENTITY_LANES.map((lane) => path.join(kbDir, lane)),
    path.join(kbDir, "branches"),
    branchStorePath(path.dirname(kbDir), currentBranch),
  ];
  for (const directory of directories) {
    try {
      if (!lstatSync(directory).isDirectory()) {
        throw new Error(
          `Refusing to initialize non-directory or symlink: ${directory}`,
        );
      }
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
  for (const directory of directories)
    mkdirSync(directory, { recursive: true });
  ensureBranchStoreManifest(path.dirname(kbDir), currentBranch);
  console.log("✓ Ensured .kb/ directory structure");
  console.log(`✓ Verified hashed branch store for ${currentBranch}`);
}

export function createManifestFile(kbDir: string): void {
  writeKbManifest(path.dirname(kbDir), defaultKbManifest());
  console.log("✓ Created Kibi lifecycle manifest at .kb/manifest.json");
}

/** Adds the canonical derived entries to .gitignore; true when it changed the file. */
export function updateGitIgnore(
  cwd: string,
  options: Readonly<{ afterLegacyStorageMove?: boolean }> = {},
): boolean {
  const gitignorePath = path.join(cwd, ".gitignore");
  const gitignoreContent = existsSync(gitignorePath)
    ? readFileSync(gitignorePath, "utf8")
    : "";

  const ensureEntry = (current: string, entry: string): string => {
    const lines = current.split(/\r?\n/).map((line) => line.trim());
    if (lines.includes(entry)) {
      return current;
    }

    return current ? `${current.trimEnd()}\n${entry}\n` : `${entry}\n`;
  };

  // Derived runtime state stays ignored. Authored knowledge lanes, the
  // symbols manifest, relationship shards, schema, and the lifecycle
  // manifest stay committable. `.kb/migrations/` is derived runtime
  // audit state, `.kb/quarantine/` holds the compiled stores `kibi gc --force`
  // set aside (never project knowledge), and `.kb/symbol-coordinates.yaml` is derived from source
  // by every sync; neither is tracked project knowledge.
  let updatedContent = stripLegacyKibiGitIgnoreStanza(
    gitignoreContent,
    options.afterLegacyStorageMove === true,
  );
  for (const entry of CANONICAL_DERIVED_GITIGNORE_ENTRIES) {
    updatedContent = ensureEntry(updatedContent, entry);
  }
  if (existsSync(path.join(cwd, "node_modules"))) {
    const lines = updatedContent.split(/\r?\n/).map((line) => line.trim());
    if (!lines.includes("node_modules") && !lines.includes("node_modules/")) {
      updatedContent = ensureEntry(updatedContent, "node_modules/");
    }
  }

  if (updatedContent !== gitignoreContent) {
    writeFileSync(gitignorePath, updatedContent);
    console.log("✓ Configured .gitignore for the canonical .kb/ layout");
    return true;
  }
  return false;
}

/** Exact derived-runtime entries owned by current Kibi init/migrate. */
const CANONICAL_DERIVED_GITIGNORE_ENTRIES = [
  ".kb/branches/",
  ".kb/recovery/",
  ".kb/proof/runs/",
  ".kb/briefs/",
  ".kb/migrations/",
  ".kb/quarantine/",
  ".kb/symbol-coordinates.yaml",
  ".kb/usage.log",
  ".env.kibi",
] as const;

/**
 * Pre-canonical Kibi init wrote a blanket `.kb/` fence and then
 * re-included only config/schema/relationship artifacts. After the
 * knowledge cutover that fence would keep `.kb/requirements/*` ignored.
 */
const LEGACY_KIBI_GITIGNORE_FENCE = ".kb/";
const LEGACY_KIBI_GITIGNORE_REINCLUDES = [
  "!.kb/",
  "!.kb/config.json",
  "!.kb/schema/",
  "!.kb/relationships/",
  "!.kb/relationships/*.yaml",
] as const;

/**
 * The first releases wrote the fence alone, without re-includes. It is
 * dropped only when a legacy storage move has just put the knowledge lanes
 * under `.kb/`: a repository that already has the canonical layout and
 * ignores `.kb/` chose to.
 */
function stripLegacyKibiGitIgnoreStanza(
  content: string,
  afterLegacyStorageMove: boolean,
): string {
  const lines = content.split(/\r?\n/);
  const trimmed = lines.map((line) => line.trim());
  const hasFence = trimmed.includes(LEGACY_KIBI_GITIGNORE_FENCE);
  const hasReinclude = LEGACY_KIBI_GITIGNORE_REINCLUDES.some((entry) =>
    trimmed.includes(entry),
  );
  if (!hasFence || !(hasReinclude || afterLegacyStorageMove)) {
    return content;
  }
  const drop = new Set<string>([
    LEGACY_KIBI_GITIGNORE_FENCE,
    ...LEGACY_KIBI_GITIGNORE_REINCLUDES,
  ]);
  const kept = lines.filter((line) => !drop.has(line.trim()));
  while (kept.at(-1) === "") {
    kept.pop();
  }
  return kept.map((line) => `${line}\n`).join("");
}

export function ensureSymbolsManifestFile(cwd: string): void {
  const symbolsRelPath = KB_PATHS.symbolsManifest;
  const symbolsPath = path.join(cwd, symbolsRelPath);
  if (existsSync(symbolsPath)) {
    return;
  }

  mkdirSync(path.dirname(symbolsPath), { recursive: true });
  writeFileSync(symbolsPath, `${SYMBOLS_MANIFEST_COMMENT_BLOCK}symbols: []\n`);
  console.log(`✓ Created ${symbolsRelPath}`);
}

export async function copySchemaFiles(
  kbDir: string,
  schemaSourceDir: string,
): Promise<void> {
  const schemaFiles = await fg("*.pl", {
    cwd: schemaSourceDir,
    absolute: false,
  });

  for (const file of schemaFiles) {
    const sourcePath = path.join(schemaSourceDir, file);
    const destPath = path.join(kbDir, "schema", file);
    // Init completes missing schema files; existing files belong to the current
    // installation and must not be overwritten by a repeated initialization.
    try {
      copyFileSync(sourcePath, destPath, constants.COPYFILE_EXCL);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      if (!lstatSync(destPath).isFile()) {
        throw new Error(
          `Refusing non-file or symlink schema destination: ${destPath}`,
        );
      }
    }
  }
  console.log(`✓ Ensured ${schemaFiles.length} schema files`);
}

// Both markers are plain text without regular-expression metacharacters, so
// they are embedded in patterns as they are.
export const KIBI_HOOK_BEGIN = "# BEGIN kibi-managed";
const KIBI_HOOK_END = "# END kibi-managed";

function writeExecutable(hookPath: string, content: string): void {
  writeFileSync(hookPath, content);
  chmodSync(hookPath, 0o755);
}

export type InstallHookResult =
  | "installed"
  | "updated"
  | "skipped-foreign"
  | "skipped-symlink"
  | "skipped-unsupported";

/** Hook names `kibi init` manages, in install order. */
export const MANAGED_HOOK_NAMES = [
  "post-checkout",
  "post-merge",
  "post-rewrite",
  "pre-commit",
  "pre-merge-commit",
  "pre-push",
] as const;

export type ManagedHookName = (typeof MANAGED_HOOK_NAMES)[number];

export function isManagedHookName(value: string): value is ManagedHookName {
  return (MANAGED_HOOK_NAMES as readonly string[]).includes(value);
}

/**
 * A copy-paste snippet for wiring Kibi into a hook that Kibi does not own
 * (hand-written, husky, lefthook, ...). It reuses the managed template's
 * KIBI_BIN resolution, so a project-local kibi CLI is found even though git
 * does not put node_modules/.bin on PATH, and every command propagates its
 * failure so the delegation is never weaker than the template it replaces.
 */
export function hookDelegationSnippet(hook: ManagedHookName): string {
  const header = [
    `# Kibi ${hook} delegation (printed by 'kibi init --print-hook ${hook}').`,
    `# Paste into your existing ${hook} hook; it runs the same Kibi commands`,
    "# as the Kibi-managed template.",
  ].join("\n");
  const guarded = (condition: string, commands: string): string => {
    const body = `${KIBI_BIN_RESOLVER}\n${commands}`.replace(/^(?=.)/gm, "  ");
    return `${header}\nif ${condition}; then\n${body}\nfi\n`;
  };
  switch (hook) {
    case "pre-commit":
      return `${header}\n${KIBI_BIN_RESOLVER}\nkibi_run check-generated --staged --changed-only || exit $?\nkibi_run check --staged || exit $?\n`;
    case "post-checkout":
      // Only branch checkouts refresh the KB; file checkouts are skipped.
      return guarded('[ "$3" = "1" ]', "kibi_run sync");
    case "post-merge":
      return `${header}\n${KIBI_BIN_RESOLVER}\nkibi_run sync\n`;
    case "post-rewrite":
      return guarded('[ "$1" = "rebase" ]', "kibi_run sync");
    case "pre-merge-commit":
      return guarded(
        "[ -d .kb/assumptions ]",
        'kibi_run hooks guard pre-merge-commit "$@" || exit $?',
      );
    case "pre-push":
      return `${header}\n${KIBI_BIN_RESOLVER}\nkibi_run hooks guard pre-push "$@" || exit $?\n`;
  }
}

function hookIntegrationRecipe(hook: ManagedHookName): string {
  // Recipes must name the exact checks the Kibi template runs for that hook;
  // the printed snippet adds CLI resolution and failure propagation.
  const printHook = `print a copy-paste snippet that resolves a project-local kibi with 'kibi init --print-hook ${hook}'`;
  switch (hook) {
    case "pre-commit":
      return `delegate from that hook to both 'kibi check-generated --staged --changed-only' and 'kibi check --staged' (both must succeed); ${printHook}`;
    case "post-checkout":
      return `delegate from that hook to 'kibi sync' on branch checkouts (the template skips file checkouts); ${printHook}`;
    case "post-merge":
      return `delegate from that hook to 'kibi sync'; ${printHook}`;
    case "post-rewrite":
      return `delegate from that hook to 'kibi sync' after rebase rewrites; ${printHook}`;
    case "pre-merge-commit":
    case "pre-push":
      return `delegate from that hook to 'kibi hooks guard ${hook} "$@"'; ${printHook}`;
  }
}

export function installHook(
  hookPath: string,
  content: string,
): InstallHookResult {
  const kibiSection = `${KIBI_HOOK_BEGIN}\n${content}\n${KIBI_HOOK_END}`;

  let hookStats: Stats;
  try {
    hookStats = lstatSync(hookPath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      // Missing hook: create it through the parent directory. Refuse when an
      // ancestor is itself a symlink whose target leaves the resolved path
      // (realpath is checked by the caller's hooks-dir guard).
      writeExecutable(hookPath, `#!/bin/sh\n${kibiSection}\n`);
      return "installed";
    }
    console.error(
      `! Unable to inspect ${hookPath}: ${(error as Error).message}; leaving it untouched.`,
    );
    return "skipped-unsupported";
  }

  if (hookStats.isSymbolicLink()) {
    // Never follow a symlinked hook: read/write/chmod would modify an
    // arbitrary target outside our guard. Dangling symlinks are treated the
    // same (the intended target must not be auto-created either).
    return "skipped-symlink";
  }
  if (!hookStats.isFile()) {
    return "skipped-unsupported";
  }

  try {
    const existing = readFileSync(hookPath).toString();

    if (
      existing.includes(KIBI_HOOK_BEGIN) &&
      existing.includes(KIBI_HOOK_END)
    ) {
      // Replace only the kibi-managed section, preserving any user-authored content
      const updated = existing.replace(
        new RegExp(`${KIBI_HOOK_BEGIN}[\\s\\S]*?${KIBI_HOOK_END}`),
        kibiSection,
      );
      writeExecutable(hookPath, updated);
      return "updated";
    }
    if (existing.trim().length > 0) {
      // A hook we did not write: never overwrite foreign enforcement.
      return "skipped-foreign";
    }

    // A blank hook file: nothing of it is worth keeping.
    writeExecutable(hookPath, `#!/bin/sh\n\n${kibiSection}\n`);
    return "installed";
  } catch (error) {
    console.error(
      `! Unable to read ${hookPath}: ${(error as Error).message}; leaving it untouched.`,
    );
    return "skipped-unsupported";
  }
}

export interface GitHookInstallResult {
  hook: ManagedHookName;
  result: InstallHookResult;
}

/** Kibi-managed hooks in install order, with the template each one installs. */
const MANAGED_HOOK_TEMPLATES: readonly (readonly [
  GitHookInstallResult["hook"],
  string,
])[] = [
  ["post-checkout", POST_CHECKOUT_HOOK],
  ["post-merge", POST_MERGE_HOOK],
  ["post-rewrite", POST_REWRITE_HOOK],
  ["pre-commit", PRE_COMMIT_HOOK],
  ["pre-merge-commit", PRE_MERGE_COMMIT_HOOK],
  ["pre-push", PRE_PUSH_HOOK],
];

function managedHookBody(template: string): string {
  return template.replace("#!/bin/sh\n", "");
}

/**
 * Installed kibi-managed hooks whose managed section differs from what this
 * CLI installs, such as a pre-commit gate written before `check-generated`
 * joined it. User-authored hooks without kibi markers are not reported.
 */
export function outdatedManagedHooks(hooksDir: string): string[] {
  const managed = new RegExp(
    `${KIBI_HOOK_BEGIN}\\n([\\s\\S]*?)\\n${KIBI_HOOK_END}`,
  );
  return MANAGED_HOOK_TEMPLATES.filter(([hook, template]) => {
    const hookPath = path.join(hooksDir, hook);
    if (!existsSync(hookPath)) return false;
    const section = managed.exec(readFileSync(hookPath).toString());
    return section !== null && section[1] !== managedHookBody(template);
  }).map(([hook]) => hook);
}

/**
 * SHA-256 of the kibi-managed sections this CLI installs. Two builds that
 * carry the same version string but different templates get different
 * digests, so a refresh planned against one template is never applied by
 * another.
 */
export function managedHookTemplatesDigest(): string {
  const hash = createHash("sha256");
  for (const [hook, template] of MANAGED_HOOK_TEMPLATES) {
    hash.update(`${hook}\0${managedHookBody(template)}\0`);
  }
  return hash.digest("hex");
}

/**
 * Rewrites the kibi-managed section of each named hook with this CLI's
 * template, keeping user-authored lines around it. Hooks without a
 * kibi-managed section are left alone: a refresh never installs a hook the
 * project did not already let Kibi manage.
 */
export function refreshManagedHooks(
  hooksDir: string,
  hooks: readonly string[],
): GitHookInstallResult[] {
  const wanted = new Set(hooks);
  return MANAGED_HOOK_TEMPLATES.filter(([hook]) => {
    const hookPath = path.join(hooksDir, hook);
    return (
      wanted.has(hook) &&
      existsSync(hookPath) &&
      readFileSync(hookPath).toString().includes(KIBI_HOOK_BEGIN)
    );
  }).map(([hook, template]) => ({
    hook,
    result: installHook(path.join(hooksDir, hook), managedHookBody(template)),
  }));
}

/** Whether any hook in the directory carries a kibi-managed section. */
export function hasManagedHooks(hooksDir: string): boolean {
  return MANAGED_HOOK_TEMPLATES.some(([hook]) => {
    const hookPath = path.join(hooksDir, hook);
    return (
      existsSync(hookPath) &&
      readFileSync(hookPath).toString().includes(KIBI_HOOK_BEGIN)
    );
  });
}

export function installGitHooks(
  hooksDir: string,
  options: {
    hooksPathOrigin?: string | null;
    /** Where install notes go; `kibi hooks install --quiet` passes a no-op. */
    log?: (message: string) => void;
  } = {},
): GitHookInstallResult[] {
  const log = options.log ?? ((message: string) => console.log(message));
  mkdirSync(hooksDir, { recursive: true });

  const results: GitHookInstallResult[] = MANAGED_HOOK_TEMPLATES.map(
    ([hook, template]) => ({
      hook,
      result: installHook(path.join(hooksDir, hook), managedHookBody(template)),
    }),
  );

  for (const { hook, result } of results) {
    if (result === "skipped-foreign") {
      log(
        `! ${hook}: existing non-Kibi hook left untouched; Kibi enforcement is NOT installed for this hook. To integrate: ${hookIntegrationRecipe(hook)}.`,
      );
    } else if (result === "skipped-symlink") {
      log(
        `! ${hook}: hook is a symlink; Kibi never edits symlink targets. Manage the target manually (${hookIntegrationRecipe(hook)}).`,
      );
    } else if (result === "skipped-unsupported") {
      log(`! ${hook}: hook path is not a regular file; left untouched.`);
    }
  }
  const installedOrUpdated = results.filter(
    (entry) => entry.result === "installed" || entry.result === "updated",
  );
  if (installedOrUpdated.length > 0) {
    log(
      `✓ Installed/updated Kibi git hooks at ${hooksDir} (${installedOrUpdated.map((entry) => entry.hook).join(", ")})`,
    );
  } else {
    log(
      `! No Kibi git hooks installed at ${hooksDir} (all hooks were skipped).`,
    );
  }
  if (options.hooksPathOrigin) {
    // Configuration/location reporting stays neutral about what happened:
    // the per-hook lines and the aggregate above carry the install verdict.
    log(
      `! core.hooksPath is configured (${options.hooksPathOrigin}); the effective hooks directory for THIS checkout is ${hooksDir}. Git resolves a relative hooks path separately under every worktree, so coverage of other worktrees is INCOMPLETE/UNVERIFIED: commit a versioned launcher that delegates to kibi, or run 'kibi init' in each checkout. Kibi will not change core.hooksPath.`,
    );
  }
  return results;
}

/**
 * A hooks directory may be auto-managed only when Git resolves it inside this
 * repository: under the common Git directory (the default hooks location) or
 * under the current worktree root (repository-local relative core.hooksPath).
 * Anything else — global configs, other repositories, external directories —
 * must never receive auto-installed hooks.
 */
export function isRepositoryManagedHooksDir(
  context: GitRepositoryContext,
): boolean {
  const realpathAllowMissingTail = (candidate: string): string | null => {
    let current = path.resolve(candidate);
    const missingSegments: string[] = [];

    while (true) {
      try {
        return path.resolve(realpathSync.native(current), ...missingSegments);
      } catch (error) {
        const code = (error as NodeJS.ErrnoException).code;
        if (code !== "ENOENT" && code !== "ENOTDIR") return null;

        // A dangling symlink cannot be canonicalized. Do not treat it as an
        // ordinary missing suffix: mkdir could follow it into an external
        // directory when Git's hooks path is created.
        try {
          if (lstatSync(current).isSymbolicLink()) return null;
        } catch (statError) {
          const statCode = (statError as NodeJS.ErrnoException).code;
          if (statCode !== "ENOENT" && statCode !== "ENOTDIR") return null;
        }

        const parent = path.dirname(current);
        if (parent === current) return null;
        missingSegments.unshift(path.basename(current));
        current = parent;
      }
    }
  };

  const isWithin = (candidate: string, root: string) => {
    // The root itself is "" relative to it, which passes every test below.
    const relative = path.relative(root, candidate);
    return (
      relative !== ".." &&
      !relative.startsWith(`..${path.sep}`) &&
      !path.isAbsolute(relative)
    );
  };

  const hooksDir = realpathAllowMissingTail(context.effectiveHooksDir);
  const commonGitDir = realpathAllowMissingTail(context.commonGitDir);
  const worktreeRoot = realpathAllowMissingTail(context.worktreeRoot);
  if (!hooksDir || !commonGitDir || !worktreeRoot) return false;

  // The default hooks dir in a linked worktree is shared under the common Git
  // directory, which can sit outside the current worktree root.
  return isWithin(hooksDir, commonGitDir) || isWithin(hooksDir, worktreeRoot);
}
