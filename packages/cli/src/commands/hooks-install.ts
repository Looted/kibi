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

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";
import { noteCliErrorCategory } from "../usage-telemetry.js";
import { resolveGitRepository } from "../utils/git-repository-context.js";
import {
  MERGE_DRIVER_GAP,
  mergeDriverSetup,
  setMergeDriver,
} from "../utils/merge-driver-setup.js";
import { refuseWithoutGit } from "../vcs/git-boundary.js";
import { detectHookManager } from "./hook-managers.js";
import {
  installGitHooks,
  isRepositoryManagedHooksDir,
} from "./init-helpers.js";
import { serializeJson } from "./setup-choices.js";

/**
 * The package.json `prepare` command that installs Kibi's git hooks on every
 * dependency install, so a fresh clone gets them without anyone running
 * `kibi init`. Git never clones `.git/hooks`.
 *
 * It is a node one-liner rather than `kibi hooks install`: a production or
 * Docker install (`npm ci --omit=dev`) still runs `prepare` but has no kibi
 * binary, and a bare command would fail that install. `|| true` is not an
 * option either, because Windows runs npm scripts through cmd.exe.
 * It holds no `&&`, because steps of the script are split on it, and it
 * looks for the CLI from the install folder first, then from the folder of
 * every tracked package.json, so a workspace member's dependency counts.
 */
export const KIBI_PREPARE_COMMAND =
  "node -e \"const p=require('path'),c=require('child_process'),t=d=>{for(const n of['@getkibi/cli','kibi-cli'])try{return require.resolve(n+'/bin/kibi',{paths:[d]})}catch{}};let b=t(process.cwd());if(!b){let f=[];try{f=c.execFileSync('git',['ls-files','--','*/package.json'],{encoding:'utf8'}).split(String.fromCharCode(10))}catch{}for(const m of f)if(m)if(b=t(p.resolve(p.dirname(m))))break}if(!b)process.exit(0);c.spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})\"";

/**
 * Prepare commands earlier releases wrote. Each resolves only one package
 * name, so a project that moves between kibi-cli and @getkibi/cli would
 * silently stop installing hooks; an exact match is rewritten to the
 * current command. A step the person wrote themselves is left as it is.
 */
const EARLIER_PREPARE_COMMANDS: readonly string[] = [
  "node -e \"let b;for(const n of['@getkibi/cli','kibi-cli'])try{b=require.resolve(n+'/bin/kibi');break}catch{}if(!b)process.exit(0);require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})\"",
  "node -e \"let b;try{b=require.resolve('kibi-cli/bin/kibi')}catch{process.exit(0)}require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})\"",
  "node -e \"let b;try{b=require.resolve('@getkibi/cli/bin/kibi')}catch{process.exit(0)}require('child_process').spawnSync(process.execPath,[b,'hooks','install','--quiet'],{stdio:'inherit'})\"",
];

/** Recognizes Kibi's prepare step in any form a user may have written. */
const KIBI_PREPARE_PATTERN = /\bkibi\s+hooks\s+install\b|'hooks',\s*'install'/;

export type PrepareScriptResult =
  | "added"
  | "appended"
  | "present"
  | "updated"
  | "removed"
  | "absent"
  | "no-package-json"
  | "unreadable-package-json";

function splitSteps(script: string): string[] {
  return script
    .split("&&")
    .map((step) => step.trim())
    .filter((step) => step.length > 0);
}

/**
 * Whether the repository uses Yarn 2 or newer (Berry), which runs a root
 * `postinstall` script on install but never `prepare`.
 */
export function usesYarnBerry(
  worktreeRoot: string,
  manifest?: Record<string, unknown>,
): boolean {
  if (existsSync(path.join(worktreeRoot, ".yarnrc.yml"))) return true;
  let packageManager = manifest?.packageManager;
  if (manifest === undefined) {
    try {
      // rationale: an unreadable manifest leaves packageManager undefined,
      // which is not Yarn Berry either, so the catch answer is unobservable.
      // Stryker disable BlockStatement
      packageManager = (
        JSON.parse(
          readFileSync(path.join(worktreeRoot, "package.json"), "utf8"),
        ) as Record<string, unknown>
      ).packageManager;
    } catch {
      return false;
    }
  }
  // Stryker restore BlockStatement
  return (
    typeof packageManager === "string" &&
    /^yarn@(?:[2-9]|\d{2,})\./.test(packageManager)
  );
}

/** The root package.json script that runs on every dependency install. */
export function installScriptName(
  worktreeRoot: string,
  manifest?: Record<string, unknown>,
): "prepare" | "postinstall" {
  return usesYarnBerry(worktreeRoot, manifest) ? "postinstall" : "prepare";
}

/**
 * Adds (enabled) or removes (disabled) Kibi's step of the root package.json
 * `prepare` script (`postinstall` under Yarn 2 or newer, which never runs
 * `prepare`). A repository without a root package.json is left alone:
 * Kibi never creates one, and its hooks then come from `kibi init`.
 */
export function syncPrepareScript(
  worktreeRoot: string,
  enabled: boolean,
): PrepareScriptResult {
  const packagePath = path.join(worktreeRoot, "package.json");
  if (!existsSync(packagePath)) return "no-package-json";
  let raw: string;
  let manifest: Record<string, unknown>;
  try {
    raw = readFileSync(packagePath, "utf8");
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed))
      return "unreadable-package-json";
    manifest = parsed as Record<string, unknown>;
  } catch {
    return "unreadable-package-json";
  }
  const scripts =
    typeof manifest.scripts === "object" &&
    manifest.scripts !== null &&
    !Array.isArray(manifest.scripts)
      ? (manifest.scripts as Record<string, unknown>)
      : {};
  const scriptName = installScriptName(worktreeRoot, manifest);
  const current =
    typeof scripts[scriptName] === "string"
      ? (scripts[scriptName] as string)
      : "";
  const hasKibi = KIBI_PREPARE_PATTERN.test(current);

  let next: string | undefined;
  let result: PrepareScriptResult;
  if (enabled) {
    if (hasKibi) {
      const steps = splitSteps(current);
      if (!steps.some((step) => EARLIER_PREPARE_COMMANDS.includes(step)))
        return "present";
      next = steps
        .map((step) =>
          EARLIER_PREPARE_COMMANDS.includes(step) ? KIBI_PREPARE_COMMAND : step,
        )
        .join(" && ");
      scripts[scriptName] = next;
      writeFileSync(packagePath, serializeJson(manifest, raw));
      return "updated";
    }
    const blank = current.trim() === "";
    next = blank
      ? KIBI_PREPARE_COMMAND
      : `${current} && ${KIBI_PREPARE_COMMAND}`;
    result = blank ? "added" : "appended";
  } else {
    if (!hasKibi) return "absent";
    const remaining = splitSteps(current).filter(
      (step) => !KIBI_PREPARE_PATTERN.test(step),
    );
    next = remaining.length > 0 ? remaining.join(" && ") : undefined;
    result = "removed";
  }

  // The script moves to the end; an undefined one is left out of the JSON.
  const { [scriptName]: _previous, ...otherScripts } = scripts;
  manifest.scripts = { ...otherScripts, [scriptName]: next };
  writeFileSync(packagePath, serializeJson(manifest, raw));
  return result;
}

/** Whether the root package.json `prepare` script runs Kibi's hook install. */
export function hasKibiPrepareScript(worktreeRoot: string): boolean {
  try {
    const manifest = JSON.parse(
      readFileSync(path.join(worktreeRoot, "package.json"), "utf8"),
    ) as { scripts: Record<string, unknown> };
    // A manifest without scripts throws here and counts as no script.
    const prepare =
      manifest.scripts[
        installScriptName(worktreeRoot, manifest as Record<string, unknown>)
      ];
    return typeof prepare === "string" && KIBI_PREPARE_PATTERN.test(prepare);
  } catch {
    return false;
  }
}

/**
 * Whether the root package.json `prepare` script still runs one of the
 * one-name commands earlier releases wrote: after a move between kibi-cli
 * and @getkibi/cli it finds nothing and a fresh clone silently gets no hooks.
 */
export function hasEarlierKibiPrepareStep(worktreeRoot: string): boolean {
  try {
    const manifest = JSON.parse(
      readFileSync(path.join(worktreeRoot, "package.json"), "utf8"),
    ) as { scripts: Record<string, unknown> };
    const prepare =
      manifest.scripts[
        installScriptName(worktreeRoot, manifest as Record<string, unknown>)
      ];
    // A script that is no string has no split method: splitSteps throws and
    // the catch below answers false.
    return splitSteps(prepare as string).some((step) =>
      EARLIER_PREPARE_COMMANDS.includes(step),
    );
  } catch {
    return false;
  }
}

export type HooksInstallOutcome =
  | "installed"
  | "not-a-repository"
  | "not-initialized"
  | "ci"
  | "hook-manager"
  | "external-hooks-dir";

/** Why no Git work tree was found, as a refusal code. */
const NO_WORK_TREE_CATEGORIES = {
  "not-a-repository": "GIT_REQUIRED",
  "git-unavailable": "GIT_NOT_AVAILABLE",
  "git-refused": "GIT_REPOSITORY_UNREADABLE",
  unsupported: "GIT_REQUIRED",
} as const;

function isCi(env: NodeJS.ProcessEnv): boolean {
  const value = env.CI;
  return (
    value !== undefined && value !== "" && value !== "0" && value !== "false"
  );
}

/**
 * `kibi hooks install`: Kibi's git hooks for this checkout, and the one piece
 * of repository config the checked-in `.gitattributes` needs: the
 * `merge.kibi.driver` it routes the manifests to, set when it is unset.
 * With --quiet (the `prepare` script) it never fails the install that runs it
 * and prints only when it installed or set something: outside a Git work tree,
 * in CI, or before `kibi init`, it does nothing, and where a hook manager owns
 * the hooks it installs none.
 */
export async function hooksInstallCommand(
  options: { quiet?: boolean } = {},
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ exitCode: number; outcome: HooksInstallOutcome }> {
  const quiet = options.quiet === true;
  const note = (message: string) => {
    if (!quiet) console.log(message);
  };
  const done = (outcome: HooksInstallOutcome, exitCode = 0) => ({
    exitCode,
    outcome,
  });

  if (quiet && isCi(env)) return done("ci");
  // Outside any repository a quiet install (a prepare script) stays silent;
  // an explicit one is refused with the Git-free way to finish a change.
  if (!quiet) {
    const refusal = refuseWithoutGit(
      process.cwd(),
      "git_hooks",
      "kibi hooks install",
    );
    if (refusal !== null) return done("not-a-repository", refusal.exitCode);
  }
  const resolution = resolveGitRepository(process.cwd());
  if (resolution.status !== "ok") {
    note("No Git work tree here; no hooks to install.");
    // A quiet run exits 0, where no category is sent.
    noteCliErrorCategory(NO_WORK_TREE_CATEGORIES[resolution.status]);
    return done("not-a-repository", quiet ? 0 : 1);
  }
  const context = resolution.context;
  if (!existsSync(path.join(context.worktreeRoot, ".kb", "manifest.json"))) {
    note("Kibi is not initialized in this repository; run 'kibi init' first.");
    noteCliErrorCategory("KIBI_NOT_INITIALIZED");
    return done("not-initialized", quiet ? 0 : 1);
  }
  // Not a hook: a fresh clone has the .gitattributes routing but not the
  // repository config that names the driver, so this is where it is set.
  const driver = setMergeDriver(context.worktreeRoot);
  if (driver.status === "set")
    console.log(
      `${quiet ? "kibi: " : ""}Set merge.kibi.driver in this repository's Git config to "${driver.command}", so .kb/symbols.yaml merges resolve by record id.`,
    );
  else if (driver.status === "failed")
    note(
      `Could not set merge.kibi.driver. ${mergeDriverSetup(context.worktreeRoot, [MERGE_DRIVER_GAP])}`,
    );
  else if (driver.status === "unresolved")
    note(
      `Left merge.kibi.driver unset: no kibi command runs from the repository root, and a driver that cannot run makes every .kb/symbols.yaml merge conflict. Install Kibi where the repository root can run it, or set merge.kibi.driver to a command that runs 'kibi merge-driver %O %A %B' from there.`,
    );
  const manager = detectHookManager(
    context.worktreeRoot,
    context.effectiveHooksDir,
    context.hooksPathConfig,
  );
  if (manager !== null) {
    note(
      `Git hooks are managed by ${manager.name} (${manager.configPath}); Kibi installs none of its own. 'kibi doctor' checks that ${manager.name} runs Kibi's commands.`,
    );
    return done("hook-manager");
  }
  if (!isRepositoryManagedHooksDir(context)) {
    note(
      `The Git hooks directory resolves outside this repository (${context.effectiveHooksDir}); Kibi installs no hooks there.`,
    );
    noteCliErrorCategory("EXTERNAL_HOOKS_DIR");
    return done("external-hooks-dir", quiet ? 0 : 1);
  }
  const results = installGitHooks(context.effectiveHooksDir, {
    hooksPathOrigin: context.hooksPathOrigin,
    ...(quiet ? { log: () => undefined } : {}),
  });
  if (quiet) {
    const installed = results
      .filter((entry) => entry.result === "installed")
      .map((entry) => entry.hook);
    if (installed.length > 0)
      console.log(`kibi: installed git hooks (${installed.join(", ")})`);
  }
  return done("installed");
}
