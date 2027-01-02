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

/**
 * Finding Git when it is not on PATH. A Git installed after a terminal or app
 * started is not on that process's PATH yet, so before Kibi treats Git as
 * missing it looks in the usual install locations. Only absolute, fixed
 * locations are read: never the current directory or the workspace, where a
 * planted `git` executable could sit.
 */

import { execFileSync } from "node:child_process";
import { statSync } from "node:fs";
import * as path from "node:path";

/** What the lookup reads from the machine. */
export interface GitLookupHost {
  readonly platform: NodeJS.Platform;
  /** The environment whose PATH is searched and extended. */
  readonly env: NodeJS.ProcessEnv;
  /** Whether `file` is a file this user can run. */
  isExecutable(file: string): boolean;
  /** Stdout of a run that exited successfully, else null. */
  run(file: string, args: readonly string[]): string | null;
  /** Where Git may be installed, best first. */
  locations(host: GitLookupHost): Iterable<string>;
}

const REGISTRY_KEYS = [
  "HKLM\\SOFTWARE\\GitForWindows",
  // A 32-bit Git for Windows records itself here on 64-bit Windows.
  "HKLM\\SOFTWARE\\WOW6432Node\\GitForWindows",
  "HKCU\\SOFTWARE\\GitForWindows",
];

const UNIX_LOCATIONS = ["/usr/bin/git", "/usr/local/bin/git", "/bin/git"];

const MAC_LOCATIONS = [
  "/opt/homebrew/bin/git",
  "/usr/local/bin/git",
  "/usr/bin/git",
];

/** The InstallPath Git for Windows records, or null. */
function registryInstallPath(host: GitLookupHost, key: string): string | null {
  const root = host.env.SystemRoot;
  // reg.exe by its absolute path: a bare name is also searched for in the
  // current directory on Windows.
  if (root === undefined || !path.win32.isAbsolute(root)) return null;
  const output = host.run(path.win32.join(root, "System32", "reg.exe"), [
    "query",
    key,
    "/v",
    "InstallPath",
  ]);
  // A failed query reads as the text "null", which has no InstallPath line.
  const match = /^\s*InstallPath\s+REG_SZ\s+(.*\S)/m.exec(String(output));
  const installed = match?.[1];
  if (installed === undefined) return null;
  // reg.exe writes in the console's OEM code page, so a folder with other than
  // ASCII letters does not survive being read as UTF-8.
  return installed.includes("\uFFFD")
    ? powershellInstallPath(host, root, key)
    : installed;
}

/** The same value through PowerShell, asked to answer in UTF-8. */
function powershellInstallPath(
  host: GitLookupHost,
  root: string,
  key: string,
): string | null {
  const hives: Record<string, string> = {
    HKLM: "HKEY_LOCAL_MACHINE",
    HKCU: "HKEY_CURRENT_USER",
  };
  const value = `Registry::${key.replace(/HK(?:LM|CU)/, (hive) => hives[hive] as string)}`;
  const output = host.run(
    path.win32.join(
      root,
      "System32",
      "WindowsPowerShell",
      "v1.0",
      "powershell.exe",
    ),
    [
      "-NoProfile",
      "-NonInteractive",
      "-Command",
      `[Console]::OutputEncoding=[Text.Encoding]::UTF8; (Get-ItemProperty -LiteralPath '${value}').InstallPath`,
    ],
  );
  return output?.trim() || null;
}

function* windowsLocations(host: GitLookupHost): Generator<string> {
  const under = function* (base: string | undefined, ...parts: string[]) {
    if (base !== undefined && path.win32.isAbsolute(base))
      yield path.win32.join(base, ...parts);
  };
  const { env } = host;
  yield* under(env.ProgramFiles, "Git", "cmd", "git.exe");
  yield* under(env.ProgramW6432, "Git", "cmd", "git.exe");
  yield* under(env["ProgramFiles(x86)"], "Git", "cmd", "git.exe");
  yield* under(env.LOCALAPPDATA, "Programs", "Git", "cmd", "git.exe");
  // The registry is read only when no usual folder has Git.
  for (const key of REGISTRY_KEYS) {
    const installed = registryInstallPath(host, key);
    yield* under(installed ?? undefined, "cmd", "git.exe");
  }
  yield* under(env.USERPROFILE, "scoop", "shims", "git.exe");
}

/** The usual places Git is installed on the host's platform, best first. */
export function gitInstallLocations(host: GitLookupHost): Iterable<string> {
  if (host.platform === "win32") return windowsLocations(host);
  return host.platform === "darwin" ? MAC_LOCATIONS : UNIX_LOCATIONS;
}

/** Whether `file` is a file this user can run, as `platform` judges it. */
export function isExecutableFile(
  file: string,
  platform: NodeJS.Platform = process.platform,
): boolean {
  try {
    const stats = statSync(file);
    // Windows has no execute bits; Node reports none set there.
    return (
      stats.isFile() && (platform === "win32" || (stats.mode & 0o111) !== 0)
    );
  } catch {
    return false;
  }
}

function runForOutput(file: string, args: readonly string[]): string | null {
  try {
    return execFileSync(file, [...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 5_000,
      // rationale: windowsHide only keeps a console window from flashing on
      // Windows; nothing the call returns differs.
      // Stryker disable next-line BooleanLiteral
      windowsHide: true,
    });
  } catch {
    // No answer.
  }
  return null;
}

const SYSTEM_HOST: GitLookupHost = {
  platform: process.platform,
  env: process.env,
  isExecutable: isExecutableFile,
  run: runForOutput,
  locations: gitInstallLocations,
};

// Packages bundled with their own copy of this module share one override per
// process, so a test that replaces the machine replaces it for all of them.
// rationale: any key names the shared slot.
// Stryker disable next-line StringLiteral
const OVERRIDES: unique symbol = Symbol.for("kibi.git-lookup-override");
const shared = globalThis as { [OVERRIDES]?: Partial<GitLookupHost> };

/**
 * Replace parts of the machine the lookup reads, for tests; `{}` restores it.
 * No environment variable or setting reaches this.
 */
export function overrideGitLookup(replaced: Partial<GitLookupHost>): void {
  shared[OVERRIDES] = replaced;
}

/** The PATH variable's name: a copied Windows environment spells it `Path`. */
function pathKey(env: NodeJS.ProcessEnv): "PATH" | "Path" {
  return env.PATH === undefined && env.Path !== undefined ? "Path" : "PATH";
}

/** Whether running bare `git` would find an executable on PATH. */
function gitOnPath(host: GitLookupHost): boolean {
  const windows = host.platform === "win32";
  const { delimiter, isAbsolute, join } = windows ? path.win32 : path.posix;
  const names = windows ? ["git.exe", "git.com"] : ["git"];
  // rationale: any text standing in for a missing PATH is a relative entry,
  // which is skipped like the empty one.
  // Stryker disable next-line StringLiteral
  return (host.env[pathKey(host.env)] ?? "")
    .split(delimiter)
    .map((entry) => (windows ? entry.replaceAll('"', "") : entry))
    .some(
      (entry) =>
        // A relative entry names a folder under the current directory.
        isAbsolute(entry) &&
        names.some((name) => host.isExecutable(join(entry, name))),
    );
}

/**
 * When no `git` is on PATH, add the folder of an installed one to this
 * process's PATH, so every later `git` spawn and child process finds it.
 * Returns the Git that was added, or null when PATH already has one or none
 * was found. With `git` on PATH this spawns nothing. A failed search is not
 * remembered: a long-running server finds a Git installed after it started.
 */
export function ensureGitOnPath(
  host: GitLookupHost = { ...SYSTEM_HOST, ...shared[OVERRIDES] },
): string | null {
  if (gitOnPath(host)) return null;
  const { delimiter, dirname } =
    host.platform === "win32" ? path.win32 : path.posix;
  for (const candidate of host.locations(host)) {
    if (!host.isExecutable(candidate)) continue;
    if (!host.run(candidate, ["--version"])?.startsWith("git version "))
      continue;
    const key = pathKey(host.env);
    const current = host.env[key];
    // Added last: nothing already on PATH is shadowed by the folder's other
    // programs.
    host.env[key] = current
      ? `${current}${delimiter}${dirname(candidate)}`
      : dirname(candidate);
    return candidate;
  }
  return null;
}

/**
 * Whether a `git` executable can be found, adding an installed one that is
 * not on PATH. With `git` on PATH this spawns nothing.
 */
export function gitAvailable(
  host: GitLookupHost = { ...SYSTEM_HOST, ...shared[OVERRIDES] },
): boolean {
  return gitOnPath(host) || ensureGitOnPath(host) !== null;
}
