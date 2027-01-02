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

import { existsSync } from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import {
  KIBI_LEVELS,
  isKibiLevel,
  kibiLevelSettingName,
  readKibiLevel,
} from "@getkibi/agent-core/kibi-level";
import { findRepositoryMarker } from "@getkibi/agent-core/version-control";
import { BranchResolutionFailure } from "../cli-errors.js";
import { classifyActivation } from "../operations/bootstrap/activation.js";
import { workspaceReferenceLanguageNote } from "../plugins/reference-language-suggestion.js";
import { nodeFilesystem } from "../public/operations/node-ports.js";
import { noteCliDetail, noteCliErrorCategory } from "../usage-telemetry.js";
import { resolveBranchAttachment } from "../utils/branch-resolver.js";
import { readLegacyKbConfig } from "../utils/config.js";
import {
  type GitRepositoryContext,
  resolveGitRepository,
} from "../utils/git-repository-context.js";
import { adoptNoGitStore } from "../vcs/no-git-adoption.js";
import {
  reportAgentInstructions,
  writeAgentInstructions,
} from "./agent-instructions.js";
import {
  scaffoldCheckWorkflow,
  scaffoldGitHubIntegration,
} from "./github-init.js";
import {
  type DetectedHookManager,
  HOOK_SNIPPET_FORMATS,
  type HookSnippetFormat,
  detectHookManager,
  hookManagerCoverage,
  hookManagerSnippet,
} from "./hook-managers.js";
import { installScriptName, syncPrepareScript } from "./hooks-install.js";
import {
  MANAGED_HOOK_NAMES,
  copySchemaFiles,
  createKbDirectoryStructure,
  createManifestFile,
  ensureSymbolsManifestFile,
  installGitHooks,
  isManagedHookName,
  isRepositoryManagedHooksDir,
  updateGitIgnore,
} from "./init-helpers.js";
import { initCanAsk, settleKibiLevel } from "./init-level.js";
import {
  SETUP_CHOICE_NAMES,
  type SetupChoices,
  readSetupChoices,
  writeSetupChoices,
} from "./setup-choices.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface InitOptions {
  hooks?: boolean;
  github?: boolean;
  badgeOnly?: boolean;
  printHook?: string;
  format?: string;
  /** Explicit setup choices; undefined keeps the recorded (or default) one. */
  autoSync?: boolean;
  prepareHooks?: boolean;
  agentInstructions?: boolean;
  ciGate?: boolean;
  /** The Kibi level to record; asked at a terminal when not given. */
  level?: string;
  /** Allow changing an already-recorded Kibi level non-interactively. */
  changeLevel?: boolean;
}

/**
 * Settles the setup choices for this run: flags given now win and are
 * recorded; a repository with no recorded choices gets the defaults written
 * down on its first init, so every clone and harness reads the same answer.
 */
function settleSetupChoices(
  projectRoot: string,
  options: InitOptions,
): SetupChoices {
  const explicit: Partial<Record<keyof SetupChoices, boolean>> = {};
  for (const name of SETUP_CHOICE_NAMES) {
    if (options[name] !== undefined) explicit[name] = options[name];
  }
  const recorded = readSetupChoices(projectRoot);
  const choices: SetupChoices = {
    autoSync: explicit.autoSync ?? recorded.autoSync,
    prepareHooks: explicit.prepareHooks ?? recorded.prepareHooks,
    agentInstructions: explicit.agentInstructions ?? recorded.agentInstructions,
    ciGate: explicit.ciGate ?? recorded.ciGate,
  };
  let written: string | null = null;
  try {
    written = writeSetupChoices(
      projectRoot,
      recorded.source === "defaults" ? choices : explicit,
    );
  } catch (error) {
    console.error(
      `Warning: could not record Kibi setup choices (${(error as Error).message}); this run used them without recording.`,
    );
  }
  if (written !== null)
    console.log(
      `✓ Recorded Kibi setup choices in ${written} (autoSync: ${choices.autoSync}, prepareHooks: ${choices.prepareHooks}, agentInstructions: ${choices.agentInstructions}, ciGate: ${choices.ciGate})`,
    );
  return choices;
}

/** Keeps the package.json prepare step in line with the hooks choice. */
function reconcilePrepareScript(
  projectRoot: string,
  enabled: boolean,
  managedByHookManager: boolean,
): void {
  if (managedByHookManager) return;
  const result = syncPrepareScript(projectRoot, enabled);
  const script = installScriptName(projectRoot);
  switch (result) {
    case "added":
    case "appended":
      console.log(
        `✓ Added Kibi's hook install to the package.json ${script} script, so every install of this repository's dependencies installs the hooks`,
      );
      return;
    case "updated":
      console.log(
        `✓ Updated Kibi's hook install in the package.json ${script} script so it finds @getkibi/cli or kibi-cli, also in a subfolder or workspace member`,
      );
      return;
    case "removed":
      console.log(
        `✓ Removed Kibi's hook install from the package.json ${script} script (prepareHooks: false)`,
      );
      return;
    case "no-package-json":
      if (enabled)
        console.log(
          "  No package.json at the repository root: each clone installs Kibi's hooks with 'kibi init'.",
        );
      return;
    case "unreadable-package-json":
      console.error(
        "Warning: package.json could not be parsed; Kibi's hook install was not added to its prepare script.",
      );
  }
}

/**
 * Hooks owned by a hook manager are left to it: Kibi installs nothing into
 * the hooks directory and prints the manager configuration that runs Kibi's
 * commands for every hook the manager does not visibly cover yet.
 */
function reportHookManager(
  manager: DetectedHookManager,
  worktreeRoot: string,
): void {
  const gaps = hookManagerCoverage(manager.name, worktreeRoot).filter(
    (entry) => entry.missing.length > 0,
  );
  const owner = `Git hooks are managed by ${manager.name} (${manager.configPath})`;
  if (gaps.length === 0) {
    console.log(
      `✓ ${owner}, which already runs Kibi's hook commands; Kibi installed no hooks of its own.`,
    );
    return;
  }
  const hooks = gaps.map((entry) => entry.hook);
  console.log(
    `! ${owner}; Kibi installed no hooks of its own. ${manager.configPath} does not visibly run Kibi's commands for: ${hooks.join(", ")}. Add this (running the same commands through a task runner or script works too), or Kibi enforcement stays OFF for those hooks:\n`,
  );
  console.log(hookManagerSnippet(manager.name, hooks));
  console.log(
    `  Print it again with: kibi init --print-hook ${hooks.length === 1 ? hooks[0] : "all"} --format ${manager.name}`,
  );
}

async function initNextAction(projectRoot: string): Promise<string> {
  const sourceFiles = await nodeFilesystem.glob(
    [
      ".kb/requirements/**/*.md",
      ".kb/scenarios/**/*.md",
      ".kb/tests/**/*.md",
      ".kb/adrs/**/*.md",
      ".kb/adr/**/*.md",
      ".kb/flags/**/*.md",
      ".kb/events/**/*.md",
      ".kb/facts/**/*.md",
    ],
    { cwd: projectRoot },
  );
  const activation = await classifyActivation(
    {
      workspaceRoot: projectRoot,
      signal: new AbortController().signal,
      clock: () => new Date(),
      fs: nodeFilesystem,
    },
    sourceFiles,
  );
  switch (activation.activationState) {
    case "root_active_seeded":
      return "  Next: your repository already has seeded Kibi knowledge; continue working with your coding agent.";
    case "root_partial":
      return "  Next: run 'kibi doctor' to repair degraded Kibi infrastructure before bootstrapping.";
    default:
      return "  Next: ask your coding agent “Bootstrap Kibi for this repository.”";
  }
}

export async function initCommand(
  options: InitOptions,
): Promise<{ exitCode: number }> {
  if (options.format !== undefined && options.printHook === undefined) {
    console.error("Error: --format applies only to --print-hook.");
    return { exitCode: 1 };
  }
  if (options.printHook !== undefined) {
    // Print-only mode: emit a delegation snippet for a hook Kibi does not
    // own and touch nothing, not even the repository context.
    const printHook = options.printHook;
    if (printHook !== "all" && !isManagedHookName(printHook)) {
      console.error(
        `Error: unknown hook '${printHook}' for --print-hook. Expected one of: ${MANAGED_HOOK_NAMES.join(", ")}, all.`,
      );
      return { exitCode: 1 };
    }
    const format = options.format ?? "shell";
    if (!(HOOK_SNIPPET_FORMATS as readonly string[]).includes(format)) {
      console.error(
        `Error: unknown --format '${format}' for --print-hook. Expected one of: ${HOOK_SNIPPET_FORMATS.join(", ")}.`,
      );
      return { exitCode: 1 };
    }
    process.stdout.write(
      hookManagerSnippet(
        format as HookSnippetFormat,
        printHook === "all" ? MANAGED_HOOK_NAMES : [printHook],
      ),
    );
    return { exitCode: 0 };
  }

  if (
    options.level !== undefined &&
    !isKibiLevel(options.level.trim().toLowerCase())
  ) {
    noteCliErrorCategory("INVALID_LEVEL");
    console.error(
      `Error: unknown --level '${options.level}'. Expected one of: ${KIBI_LEVELS.join(", ")}.`,
    );
    return { exitCode: 1 };
  }

  if (options.badgeOnly === true && options.github !== true) {
    noteCliErrorCategory("INVALID_OPTIONS");
    console.error(
      "Error: --badge-only requires --github. The recommended integration is `kibi init --github` (badge + full report).",
    );
    return { exitCode: 1 };
  }

  // Resolve the repository once and derive every project path from Git's own
  // answer, so init works from linked worktrees (.git is a file there) and
  // from subdirectories (cwd has no .kb or .git at all). Bare repositories,
  // unreadable contexts, and operational Git refusals are rejected before any
  // workspace write. A directory outside any repository is initialized on
  // the no-Git store, with the advisory to use Git.
  const resolution = resolveGitRepository(process.cwd());
  // A repository whose Git executable cannot be found is initialized from its
  // own files; the branch resolver below refuses when they are not certain.
  const { gitMissing = false } = resolution as { gitMissing?: boolean };
  if (resolution.status === "git-refused" && !gitMissing) {
    noteCliErrorCategory("GIT_REPOSITORY_UNREADABLE");
    console.error(`Error: ${resolution.reason}`);
    console.error(
      "Kibi cannot verify this directory's Git context; refusing to create workspace state.",
    );
    return { exitCode: 1 };
  }
  if (resolution.status === "unsupported") {
    noteCliErrorCategory("UNSUPPORTED_REPOSITORY");
    console.error(`Error: ${resolution.reason}`);
    console.error(
      "Kibi requires a working-tree checkout; refusing to create workspace state.",
    );
    return { exitCode: 1 };
  }
  // Only a resolved repository carries a context.
  const { context: repoContext = null } = resolution as {
    context?: GitRepositoryContext;
  };
  // With no Git context, a marker (there only when Git is missing) names the
  // project root.
  const marker = findRepositoryMarker(process.cwd());
  const projectRoot =
    repoContext?.worktreeRoot ??
    (marker === null ? process.cwd() : path.dirname(marker));
  const kbDir = path.join(projectRoot, ".kb");
  const kbExists = existsSync(kbDir);

  // Resolve the exact active Git branch against the project root (not cwd):
  // recovery journals, legacy stores, and identity manifests are read from
  // the same .kb tree init is about to write. Outside Git this is the
  // reserved no-Git store, never a default branch.
  let currentBranch: string;
  const result = resolveBranchAttachment(projectRoot);

  if ("error" in result) {
    // Nothing is written: a repository whose branch cannot be resolved is
    // refused with a coded reason (recorded for telemetry) and one step.
    const failure = new BranchResolutionFailure(result);
    noteCliErrorCategory(failure.code);
    console.error(`Error: ${failure.message}`);
    return { exitCode: 1 };
  }
  if (result.migrationRequired) {
    noteCliErrorCategory("LEGACY_BRANCH_STORAGE");
    console.error(
      `Error: KB is attached through legacy branch storage for '${result.gitBranch}'. Run 'kibi branch migrate --from ${result.kbBranch} --to ${result.gitBranch}' to preview it, then add '--apply --approval-hash <hash>' first.`,
    );
    return { exitCode: 1 };
  }
  currentBranch = result.kbBranch;

  if (
    options.level !== undefined &&
    !initCanAsk() &&
    options.changeLevel !== true
  ) {
    const requestedLevel = options.level.trim().toLowerCase();
    const recorded = readKibiLevel(projectRoot);
    if (
      recorded.source !== "default" &&
      recorded.invalid === undefined &&
      recorded.level !== requestedLevel
    ) {
      const where = kibiLevelSettingName(projectRoot);
      noteCliErrorCategory("LEVEL_CHANGE_REQUIRES_CONFIRMATION");
      console.error(
        `Error: this project already records Kibi level '${recorded.level}' in ${where}. Changing the Kibi level is the person's decision: run 'kibi init --level ${requestedLevel}' at a terminal, or pass --change-level if the person explicitly asked to change it.`,
      );
      return { exitCode: 1 };
    }
  }

  try {
    // A repository created since Kibi last ran without Git takes over the
    // knowledge recorded there before init lays out the branch store.
    const adopted = adoptNoGitStore(projectRoot, result);
    if (adopted !== null)
      console.log(
        `✓ Knowledge recorded without Git now belongs to branch '${adopted.branch}' (${adopted.files} source file(s) sealed for it)`,
      );
    if (kbExists) {
      console.log(
        "✓ .kb/ directory already exists; completing missing infrastructure",
      );
    }
    // A directory left by a tool or interrupted setup is not a complete KB.
    // Reconcile missing infrastructure on every invocation, preserving sources.
    // A legacy .kb/config.json belongs to 'kibi migrate': a fresh manifest
    // would claim the latest schema (skipping the legacy steps) and a fresh
    // symbols manifest would block the move of the real one.
    const legacyConfig = readLegacyKbConfig(projectRoot).kind !== "none";
    createKbDirectoryStructure(kbDir, currentBranch);
    if (!legacyConfig && !existsSync(path.join(kbDir, "manifest.json"))) {
      createManifestFile(kbDir);
    }
    updateGitIgnore(projectRoot);
    const schemaSourceDir = path.resolve(__dirname, "..", "..", "schema");
    await copySchemaFiles(kbDir, schemaSourceDir);

    if (legacyConfig) {
      console.log(
        "! Legacy .kb/config.json found; left .kb/manifest.json and .kb/symbols.yaml to 'kibi migrate --yes', which moves the existing knowledge and runs every schema step.",
      );
    } else {
      ensureSymbolsManifestFile(projectRoot);
    }

    const choices = settleSetupChoices(projectRoot, options);
    const level =
      options.changeLevel === true
        ? await settleKibiLevel(
            projectRoot,
            options.level,
            initCanAsk(),
            undefined,
            { changeLevel: true },
          )
        : await settleKibiLevel(projectRoot, options.level, initCanAsk());
    if ("error" in level) {
      noteCliErrorCategory("LEVEL_CHANGE_REQUIRES_CONFIRMATION");
      console.error(`Error: ${level.error}`);
      return { exitCode: 1 };
    }
    noteCliDetail({ level: level.level });
    if (level.warning !== undefined) console.warn(level.warning);
    if (level.written !== null)
      console.log(`✓ Recorded Kibi level ${level.level} in ${level.written}`);
    if (choices.agentInstructions) {
      reportAgentInstructions(
        writeAgentInstructions(projectRoot, result.noGit !== undefined),
      );
    }

    if (options.hooks) {
      const manager = repoContext
        ? detectHookManager(
            repoContext.worktreeRoot,
            repoContext.effectiveHooksDir,
            repoContext.hooksPathConfig,
          )
        : null;
      if (!repoContext) {
        console.log(
          gitMissing
            ? "- Git hooks: NOT CHECKED and not installed; Git is missing. Run `kibi hooks install` once it is available."
            : "- Git hooks: not installed; this directory has no Git repository",
        );
      } else if (manager) {
        reportHookManager(manager, repoContext.worktreeRoot);
      } else if (!isRepositoryManagedHooksDir(repoContext)) {
        // core.hooksPath is only the culprit when it is configured; the
        // default hooks directory can also escape the repository through a
        // symlink, and blaming a setting the operator never made misleads.
        const cause = repoContext.hooksPathConfig
          ? "core.hooksPath points outside this repository"
          : "The Git hooks directory resolves outside this repository (for example through a symlink)";
        console.error(
          `Warning: ${cause} (${repoContext.effectiveHooksDir}); refusing to install hooks into unrelated directories. Kibi enforcement stays OFF for this repository until the hooks path is repository-managed.`,
        );
      } else {
        installGitHooks(repoContext.effectiveHooksDir, {
          hooksPathOrigin: repoContext.hooksPathOrigin,
        });
        if (repoContext.isLinkedWorktree && !repoContext.hooksPathConfig) {
          // Only the default common hooks directory is shared by Git across
          // worktrees; a configured hooksPath resolves per checkout.
          console.log(
            `✓ Repository-common hooks directory shared with all worktrees (${repoContext.effectiveHooksDir})`,
          );
        }
      }
      reconcilePrepareScript(
        projectRoot,
        choices.prepareHooks,
        manager !== null,
      );
    }

    console.log(
      "\n✓ Kibi initialized. Kibi infrastructure is ready for this repository.",
    );
    console.log("  No product knowledge was inferred or changed by kibi init.");
    if (kbExists) {
      console.log("  Existing Kibi source knowledge was preserved.");
    }
    const vcsNotice = result.noGit?.notice ?? result.gitMissing?.notice;
    if (vcsNotice !== undefined) console.log(`! ${vcsNotice}`);
    console.log(
      legacyConfig
        ? "  Next: run 'kibi migrate --yes' to move the legacy knowledge into .kb/."
        : await initNextAction(projectRoot),
    );
    const plugins = workspaceReferenceLanguageNote(projectRoot);
    if (plugins !== null) console.log(`  Suggested plugin: ${plugins}`);
    console.log(
      "  Optional diagnostic: run 'kibi doctor' if setup appears degraded.",
    );

    if (options.github === true) {
      scaffoldGitHubIntegration({
        cwd: projectRoot,
        badgeOnly: options.badgeOnly === true,
      });
    }
    if (choices.ciGate) {
      scaffoldCheckWorkflow(projectRoot);
    }

    return { exitCode: 0 };
  } catch (error) {
    noteCliErrorCategory("INIT_FAILED");
    console.error("Error during initialization:", error);
    return { exitCode: 1 };
  }
}
