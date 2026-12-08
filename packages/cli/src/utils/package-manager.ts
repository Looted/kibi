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

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

export type PackageManager = "npm" | "pnpm" | "yarn" | "bun";

const LOCKFILES: ReadonlyArray<readonly [string, PackageManager]> = [
  ["pnpm-lock.yaml", "pnpm"],
  ["yarn.lock", "yarn"],
  ["bun.lock", "bun"],
  ["bun.lockb", "bun"],
  ["package-lock.json", "npm"],
  ["npm-shrinkwrap.json", "npm"],
];

function declaredManager(dir: string): PackageManager | undefined {
  try {
    const manifest = JSON.parse(
      readFileSync(path.join(dir, "package.json"), "utf8"),
    ) as { packageManager?: unknown };
    const name =
      typeof manifest.packageManager === "string"
        ? manifest.packageManager.split("@")[0]
        : undefined;
    return name === "pnpm" ||
      name === "yarn" ||
      name === "bun" ||
      name === "npm"
      ? name
      : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The package manager of the project at `root`: the nearest lockfile, or
 * package.json `packageManager` field, at `root` or above it (a workspace
 * member's lockfile sits at the workspace root). npm when there is none.
 */
export function projectPackageManager(root: string): PackageManager {
  let dir = path.resolve(root);
  for (;;) {
    for (const [lockfile, manager] of LOCKFILES)
      if (existsSync(path.join(dir, lockfile))) return manager;
    const declared = declaredManager(dir);
    if (declared !== undefined) return declared;
    const parent = path.dirname(dir);
    if (parent === dir) return "npm";
    dir = parent;
  }
}

const DEV_INSTALL: Readonly<Record<PackageManager, string>> = {
  npm: "npm install --save-dev",
  pnpm: "pnpm add -D",
  yarn: "yarn add -D",
  bun: "bun add -d",
};

const UNINSTALL: Readonly<Record<PackageManager, string>> = {
  npm: "npm uninstall",
  pnpm: "pnpm remove",
  yarn: "yarn remove",
  bun: "bun remove",
};

/**
 * The command that adds `packages` as dev dependencies of the project at
 * `root` with its own package manager, so a pnpm, Yarn or Bun project is not
 * told to run npm and end up with a second lockfile.
 */
export function devInstallCommand(
  root: string,
  packages: readonly string[],
): string {
  return `${DEV_INSTALL[projectPackageManager(root)]} ${packages.join(" ")}`;
}

/** The command that removes `packages` with the project's package manager. */
export function uninstallCommand(
  root: string,
  packages: readonly string[],
): string {
  return `${UNINSTALL[projectPackageManager(root)]} ${packages.join(" ")}`;
}

/** The command that installs the dependencies package.json declares. */
export function installDependenciesCommand(root: string): string {
  return `${projectPackageManager(root)} install`;
}
