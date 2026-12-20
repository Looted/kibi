import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  LAYOUTS,
  type Layout,
  PACKAGE_MANAGERS,
  type PackageManager,
  installKibi,
  projectFiles,
  tarballOverrides,
} from "../../../../scripts/install-layouts.js";

/**
 * Runs the consumer suites against an installed Kibi: one package manager, one
 * layout (Kibi at the repository root, or in a member folder of a workspace),
 * installed from the packed tarballs. Selected by `KIBI_MATRIX_MANAGER`,
 * `KIBI_MATRIX_LAYOUT` and `KIBI_TEST_TARBALLS` (the folder `npm pack` wrote
 * the tarballs to); with none of them set the suites run the built source.
 */

export type MatrixCell = Readonly<{
  manager: PackageManager;
  layout: Layout;
  tarballs: string;
}>;

/** The matrix cell the environment selects, or null for the built source. */
export function matrixCellFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): MatrixCell | null {
  const manager = env.KIBI_MATRIX_MANAGER;
  const layout = env.KIBI_MATRIX_LAYOUT;
  if (manager === undefined && layout === undefined) return null;
  if (
    !(PACKAGE_MANAGERS as readonly (string | undefined)[]).includes(manager)
  ) {
    throw new Error(
      `KIBI_MATRIX_MANAGER must be one of ${PACKAGE_MANAGERS.join(", ")}, got ${String(manager)}`,
    );
  }
  if (!(LAYOUTS as readonly (string | undefined)[]).includes(layout)) {
    throw new Error(
      `KIBI_MATRIX_LAYOUT must be one of ${LAYOUTS.join(", ")}, got ${String(layout)}`,
    );
  }
  const tarballs = env.KIBI_TEST_TARBALLS;
  if (tarballs === undefined || tarballs === "") {
    throw new Error(
      "KIBI_TEST_TARBALLS must name the folder of packed tarballs",
    );
  }
  return {
    manager: manager as PackageManager,
    layout: layout as Layout,
    tarballs: path.resolve(tarballs),
  };
}

/**
 * `PATH` without any folder that holds a `kibi`: a hook that finds the CLI on
 * `PATH` would hide a failure to find the installed one.
 */
export function pathWithoutKibi(
  searchPath: string = process.env.PATH ?? "",
  exists: (file: string) => boolean = existsSync,
): string {
  return searchPath
    .split(path.delimiter)
    .filter((folder) => folder !== "" && !exists(path.join(folder, "kibi")))
    .join(path.delimiter);
}

/** What installing Kibi into a case's folder left there. */
export type Installed = Readonly<{
  /** Absolute path of the installed `kibi`. */
  kibi: string;
  /** Project files (relative) that belong in a repository's history. */
  tracked: readonly string[];
  /** Install output lines that fail the install. */
  problems: readonly string[];
}>;

/**
 * Installs the cell's project (the tarballs, under its package manager and
 * layout) into `root`, as a person adding Kibi to a repository would.
 */
export function installInto(cell: MatrixCell, root: string): Installed {
  const overrides = tarballOverrides(cell.tarballs, ["@getkibi/cli"]);
  const result = installKibi({
    manager: cell.manager,
    layout: cell.layout,
    projectDir: root,
    overrides,
    env: { PATH: pathWithoutKibi() },
  });
  return {
    kibi: result.kibi,
    tracked: Object.keys(projectFiles(cell.manager, cell.layout, overrides)),
    problems: result.problems.map((problem) => problem.line),
  };
}

/** What a case's repository ignores locally: installed packages and lockfiles. */
export const LOCAL_EXCLUDES = [
  "node_modules/",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
];

/** Hides the install's own files from `git status` without a tracked ignore file. */
export function excludeInstall(root: string): void {
  const info = path.join(root, ".git", "info");
  mkdirSync(info, { recursive: true });
  writeFileSync(path.join(info, "exclude"), `${LOCAL_EXCLUDES.join("\n")}\n`);
}
