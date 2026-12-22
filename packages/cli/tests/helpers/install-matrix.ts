import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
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

const KIBI_BIN_NAMES = new Set(["kibi", "kibi.cmd", "kibi.exe", "kibi.ps1"]);
const TOOLCHAIN_BIN_NAMES = ["node", "npm", "pnpm", "yarn", "bun", "git", "sh"];

const maskedDirs = new Map<string, string>();
let maskedCleanupRegistered = false;

function maskKibiInSharedDir(folder: string): string {
  const cached = maskedDirs.get(folder);
  if (cached !== undefined && existsSync(cached)) return cached;
  const shimDir = mkdtempSync(path.join(os.tmpdir(), "kibi-nokibi-path-"));
  for (const entry of readdirSync(folder)) {
    if (KIBI_BIN_NAMES.has(entry)) continue;
    try {
      symlinkSync(path.join(folder, entry), path.join(shimDir, entry));
    } catch {
      // Skip entries that cannot be linked.
    }
  }
  maskedDirs.set(folder, shimDir);
  if (!maskedCleanupRegistered) {
    maskedCleanupRegistered = true;
    process.once("exit", () => {
      for (const dir of maskedDirs.values()) {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }
  return shimDir;
}

/**
 * `PATH` without any `kibi` binary: a hook that finds the CLI on `PATH` would
 * hide a failure to find the installed one. When a directory on `PATH` hosts
 * both `kibi` and a shared toolchain binary (`node`, `npm`, `pnpm`, `yarn`,
 * `bun`, `git`, `sh`), a filtered symlink directory without `kibi` stands in
 * for it so the toolchain remains reachable.
 */
export function pathWithoutKibi(
  searchPath: string = process.env.PATH ?? "",
  exists: (file: string) => boolean = existsSync,
): string {
  const result: string[] = [];
  for (const folder of searchPath.split(path.delimiter)) {
    if (folder === "") continue;
    const hasKibi = [...KIBI_BIN_NAMES].some((name) =>
      exists(path.join(folder, name)),
    );
    if (!hasKibi) {
      result.push(folder);
      continue;
    }
    const hostsToolchain =
      existsSync(folder) &&
      TOOLCHAIN_BIN_NAMES.some((tool) => exists(path.join(folder, tool)));
    if (hostsToolchain) {
      result.push(maskKibiInSharedDir(folder));
    }
  }
  return result.join(path.delimiter);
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
