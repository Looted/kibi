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

import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

/**
 * The command that runs the project's local kibi, chosen from its lockfile so
 * a pnpm, Yarn or Bun repository is not told to use npm.
 */
export function localKibiCommand(cwd: string): string {
  const has = (file: string) => existsSync(path.join(cwd, file));
  if (has("pnpm-lock.yaml")) return "pnpm exec kibi";
  if (has("yarn.lock")) return "yarn exec -- kibi";
  if (has("bun.lock") || has("bun.lockb")) return "bunx --no-install kibi";
  return "npm exec --no -- kibi";
}

/** Longest a probe of a driver command may take. */
const PROBE_TIMEOUT_MS = 30_000;

/** The arguments Git appends to the configured driver command. */
const DRIVER_ARGUMENTS = " merge-driver %O %A %B";

/** A runner command that ends in the `kibi` binary. */
const KIBI_RUNNER = /(?:^|[\s/"'])kibi(?:\.(?:cmd|exe))?["']?$/;

/** Quotes a path for a POSIX shell (Git runs merge drivers through sh). */
function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

/** Unquotes a single-quoted POSIX path produced by {@link shellQuote}. */
function unquotePosixPath(command: string): string | null {
  if (!/^'(?:[^']|'\\'')*'$/.test(command)) return null;
  return command.slice(1, -1).replaceAll("'\\''", "'");
}

/** The line `kibi --version` prints, which no other tool's version matches. */
const KIBI_VERSION_LINE = /^Kibi \d/m;

/**
 * Whether `command --version` runs from the repository root and answers with
 * Kibi's own version line. Exit status alone is not enough: `yarn exec kibi
 * --version` prints Yarn's version and exits 0 when no kibi is installed.
 */
function commandRuns(
  cwd: string,
  command: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  // On win32, `spawnSync(..., { shell: true })` runs through `cmd.exe`, where
  // single quotes are literal characters (while Git runs merge drivers through
  // POSIX sh). Unquote POSIX-single-quoted paths and double-quote them for
  // cmd.exe when probing on Windows.
  const unquoted = platform === "win32" ? unquotePosixPath(command) : null;
  const cmdLine =
    unquoted === null
      ? `${command} --version`
      : `"${path.normalize(unquoted).replaceAll('"', '""')}" --version`;
  const probe = spawnSync(cmdLine, {
    cwd,
    shell: true,
    // rationale: without an encoding stdout is a Buffer, which the pattern
    // reads as the same text.
    // Stryker disable next-line StringLiteral
    encoding: "utf8",
    // rationale: only stdout is read; whether the probe's stdin and stderr
    // are ignored or piped changes nothing it reports.
    // Stryker disable next-line ArrayDeclaration,StringLiteral
    stdio: ["ignore", "pipe", "ignore"],
    // A runner may print a lot before or after the version line; past the
    // buffer the probe is killed and reads as not running.
    maxBuffer: 16 * 1024 * 1024,
    timeout: PROBE_TIMEOUT_MS,
  });
  return probe.status === 0 && KIBI_VERSION_LINE.test(probe.stdout);
}

/** Folders of tracked `package.json` files below the root, shallowest first. */
function memberFolders(cwd: string): string[] {
  return gitOutput(cwd, ["ls-files", "--", "*/package.json"])
    .split("\n")
    .filter((entry) => entry !== "")
    .map((entry) => path.posix.dirname(entry.replaceAll("\\", "/")))
    .sort((left, right) => left.split("/").length - right.split("/").length);
}

/**
 * The command Git can run from the repository root to reach this project's
 * Kibi: the lockfile's runner when it resolves, else the `kibi` binary
 * installed in a member folder (the places the hooks look). Null when none
 * answers `--version` with Kibi's version line, so no driver is set that
 * would fail every merge.
 */
export function resolveKibiDriverCommand(
  cwd: string,
  platform: NodeJS.Platform = process.platform,
): string | null {
  const local = localKibiCommand(cwd);
  if (commandRuns(cwd, local, platform)) return local;
  const binNames =
    platform === "win32" ? ["kibi.cmd", "kibi.exe", "kibi"] : ["kibi"];
  for (const folder of memberFolders(cwd)) {
    for (const name of binNames) {
      if (!existsSync(path.join(cwd, folder, "node_modules", ".bin", name)))
        continue;
      const bin = `${folder}/node_modules/.bin/${name}`;
      // Single-quoted: Git runs the driver through POSIX sh, and a folder name
      // may hold spaces or shell metacharacters like `$`, `` ` ``, or `"`.
      const command = shellQuote(bin);
      if (commandRuns(cwd, command, platform)) return command;
    }
  }
  return null;
}

/** The gap {@link manifestMergeDriverGaps} reports for a missing attribute. */
export const MERGE_ATTRIBUTE_GAP =
  ".kb/symbols.yaml is not routed to merge=kibi";

/** The gap {@link manifestMergeDriverGaps} reports for an unset driver. */
export const MERGE_DRIVER_GAP = "merge.kibi.driver is not set";

/** The gap reported for a Kibi driver command that does not run. */
export const MERGE_DRIVER_BROKEN_GAP =
  "merge.kibi.driver names a kibi command that does not run";

/** What to do when the configured driver command cannot run. */
export const MERGE_DRIVER_BROKEN_SETUP =
  "Run: git config --unset merge.kibi.driver, then kibi hooks install (it sets a command that runs from the repository root), or point merge.kibi.driver at a command that runs 'kibi merge-driver %O %A %B' from there.";

/**
 * How to route the authored manifests to `kibi merge-driver`. Given the
 * gaps {@link manifestMergeDriverGaps} found, it names only the missing
 * steps, so a repository whose `.gitattributes` already routes the manifests
 * is not told to add them again.
 */
export function mergeDriverSetup(
  cwd?: string,
  gaps: readonly string[] = [MERGE_ATTRIBUTE_GAP, MERGE_DRIVER_GAP],
): string {
  if (gaps.length === 1 && gaps[0] === MERGE_DRIVER_BROKEN_GAP)
    return MERGE_DRIVER_BROKEN_SETUP;
  const command =
    cwd === undefined ? "npm exec --no -- kibi" : localKibiCommand(cwd);
  const attribute = gaps.includes(MERGE_ATTRIBUTE_GAP)
    ? 'Add to .gitattributes: ".kb/symbols.yaml merge=kibi" and ".kb/relationships/*.yaml merge=kibi"'
    : "";
  const driver = gaps.includes(MERGE_DRIVER_GAP)
    ? `git config merge.kibi.driver "${command} merge-driver %O %A %B"`
    : "";
  const steps =
    attribute && driver
      ? `${attribute}; then run: ${driver}`
      : attribute || `Run: ${driver}`;
  return `${steps} (see docs/cli-reference.md#kibi-merge-driver-base-current-other).`;
}

/** The npm form of {@link mergeDriverSetup}. */
export const MERGE_DRIVER_SETUP = mergeDriverSetup();

/** Trimmed stdout of a git command, or "" when it fails. */
function gitOutput(cwd: string, args: readonly string[]): string {
  let output = "";
  try {
    output = execFileSync("git", [...args], {
      cwd,
      encoding: "utf8",
      // rationale: this only keeps git's stderr off the console; stdout is
      // piped either way.
      // Stryker disable next-line ArrayDeclaration
      stdio: ["ignore", "pipe", "ignore"],
    }).trim();
  } catch {
    // Not a work tree, or the config key is unset: no answer.
  }
  return output;
}

function hasSymbolRecords(cwd: string): boolean {
  try {
    return /^\s*-\s+id\s*:/m.test(
      readFileSync(path.join(cwd, ".kb", "symbols.yaml")).toString(),
    );
  } catch {
    // No manifest yet: nothing to merge.
  }
  return false;
}

/**
 * What keeps Git from resolving `.kb/symbols.yaml` with `kibi merge-driver`:
 * the attribute that routes the file to it, and the driver command. Empty
 * when both are set, and null outside a Git work tree or while the
 * manifest holds no symbol records (nothing to conflict on yet).
 */
export function manifestMergeDriverGaps(cwd: string): string[] | null {
  if (gitOutput(cwd, ["rev-parse", "--is-inside-work-tree"]) !== "true") {
    return null;
  }
  if (!hasSymbolRecords(cwd)) return null;
  const attribute = gitOutput(cwd, ["check-attr", "merge", ".kb/symbols.yaml"]);
  const routed = attribute.endsWith(": merge: kibi");
  const driver = gitOutput(cwd, ["config", "--get", "merge.kibi.driver"]);
  // A command that runs kibi is run once; any other driver is the person's
  // own and is taken as configured.
  const broken =
    driver.endsWith(DRIVER_ARGUMENTS) &&
    KIBI_RUNNER.test(driver.slice(0, -DRIVER_ARGUMENTS.length)) &&
    !commandRuns(cwd, driver.slice(0, -DRIVER_ARGUMENTS.length));
  return [
    ...(routed ? [] : [MERGE_ATTRIBUTE_GAP]),
    ...(driver ? [] : [MERGE_DRIVER_GAP]),
    ...(broken ? [MERGE_DRIVER_BROKEN_GAP] : []),
  ];
}

/** Whether `.gitattributes` routes the Kibi manifests to merge=kibi. */
function routesManifests(cwd: string): boolean {
  return gitOutput(cwd, ["check-attr", "merge", ".kb/symbols.yaml"]).endsWith(
    ": merge: kibi",
  );
}

/** What {@link setMergeDriver} did. */
export type MergeDriverOutcome =
  | { readonly status: "set"; readonly command: string }
  | {
      readonly status:
        | "present"
        | "unrouted"
        | "unavailable"
        | "unresolved"
        | "failed";
    };

/**
 * Wires the driver `.gitattributes` already routes the manifests to: when
 * `merge=kibi` is set for `.kb/symbols.yaml` and no `merge.kibi.driver` is
 * configured at any level, it sets it in this repository's own Git config to
 * the project-local `kibi merge-driver` command, once that command has been
 * seen to run from the repository root (else it stays unset and the outcome
 * is "unresolved"). A value already set, in the
 * repository or globally, is never overwritten, and the global config is
 * never written.
 */
export function setMergeDriver(cwd: string): MergeDriverOutcome {
  if (gitOutput(cwd, ["rev-parse", "--is-inside-work-tree"]) !== "true")
    return { status: "unavailable" };
  if (!routesManifests(cwd)) return { status: "unrouted" };
  if (gitOutput(cwd, ["config", "--get", "merge.kibi.driver"]) !== "")
    return { status: "present" };
  const runner = resolveKibiDriverCommand(cwd);
  if (runner === null) return { status: "unresolved" };
  const command = `${runner}${DRIVER_ARGUMENTS}`;
  try {
    execFileSync("git", ["config", "--local", "merge.kibi.driver", command], {
      cwd,
      // rationale: only keeps git's output off the console.
      // Stryker disable next-line ArrayDeclaration
      stdio: ["ignore", "ignore", "ignore"],
    });
  } catch {
    // A read-only config: the person is told how to set it.
    return { status: "failed" };
  }
  return { status: "set", command };
}
