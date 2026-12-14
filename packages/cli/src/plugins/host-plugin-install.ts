import { existsSync, readFileSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type KibiReleaseManifest,
  matchesListedVersion,
} from "../kibi-release.js";

/**
 * Host plugins that OpenCode installs for itself (from its `plugin` array
 * into its own cache, never from the project's `node_modules`), so the
 * release check that resolves packages from this CLI's install graph cannot
 * see them. Found from OpenCode's own config files and cache directories.
 */

const OPENCODE_PACKAGES = ["@getkibi/opencode", "kibi-opencode"] as const;
const EXACT_VERSION =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** How an installed plugin version was found. */
export type HostPluginSource =
  /** An exact version in the plugin array of an OpenCode config file. */
  | "pinned_entry"
  /** A package OpenCode installed into its config or cache directory. */
  | "installed_package";

export type HostPluginInstall = Readonly<{
  host: "opencode";
  packageName: string;
  version: string;
  source: HostPluginSource;
  /** The config file or install directory, for the message. */
  location: string;
}>;

export type HostPluginEnvironment = Readonly<{
  home?: string;
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
}>;

function openCodeConfigDir(
  environment: Required<HostPluginEnvironment>,
): string {
  if (environment.platform === "win32") {
    return path.join(
      environment.env.APPDATA ??
        path.join(environment.home, "AppData", "Roaming"),
      "opencode",
    );
  }
  return path.join(environment.home, ".config", "opencode");
}

function openCodeCacheRoot(
  environment: Required<HostPluginEnvironment>,
): string {
  if (environment.platform === "win32") {
    return path.join(
      environment.env.LOCALAPPDATA ??
        path.join(environment.home, "AppData", "Local"),
      "opencode",
    );
  }
  if (environment.platform === "darwin") {
    return path.join(environment.home, "Library", "Caches", "opencode");
  }
  return path.join(
    environment.env.XDG_CACHE_HOME ?? path.join(environment.home, ".cache"),
    "opencode",
  );
}

function readJson(file: string, comments: boolean): unknown {
  try {
    const raw = readFileSync(file, "utf8");
    return JSON.parse(
      comments
        ? raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*/gm, "")
        : raw,
    );
  } catch {
    // A missing or malformed file names no plugin.
    return undefined;
  }
}

function versionOf(
  packageJson: string,
  packageName: string,
): string | undefined {
  const parsed = readJson(packageJson, false) as {
    name?: unknown;
    version?: unknown;
  } | null;
  return parsed?.name === packageName && typeof parsed.version === "string"
    ? parsed.version
    : undefined;
}

function pinnedEntries(
  workspaceRoot: string,
  environment: Required<HostPluginEnvironment>,
): HostPluginInstall[] {
  const home = environment.home;
  const files = [
    path.join(workspaceRoot, "opencode.json"),
    path.join(workspaceRoot, "opencode.jsonc"),
    path.join(workspaceRoot, ".opencode", "opencode.json"),
    path.join(workspaceRoot, ".opencode", "opencode.jsonc"),
    path.join(home, ".config", "opencode", "opencode.json"),
    path.join(home, ".config", "opencode", "opencode.jsonc"),
  ];
  const found: HostPluginInstall[] = [];
  for (const file of new Set(files)) {
    const plugins = (readJson(file, true) as { plugin?: unknown } | null)
      ?.plugin;
    if (!Array.isArray(plugins)) continue;
    for (const entry of plugins) {
      if (typeof entry !== "string") continue;
      for (const packageName of OPENCODE_PACKAGES) {
        const prefix = `${packageName}@`;
        if (!entry.startsWith(prefix)) continue;
        const version = entry.slice(prefix.length).trim();
        if (EXACT_VERSION.test(version))
          found.push({
            host: "opencode",
            packageName,
            version,
            source: "pinned_entry",
            location: file,
          });
      }
    }
  }
  return found;
}

function installedPackages(
  environment: Required<HostPluginEnvironment>,
): HostPluginInstall[] {
  const cacheRoot = openCodeCacheRoot(environment);
  const directories = [
    openCodeConfigDir(environment),
    cacheRoot,
    path.join(cacheRoot, "packages"),
  ];
  const found: HostPluginInstall[] = [];
  const add = (packageJson: string, packageName: string, location: string) => {
    const version = versionOf(packageJson, packageName);
    if (version !== undefined)
      found.push({
        host: "opencode",
        packageName,
        version,
        source: "installed_package",
        location,
      });
  };
  for (const directory of directories) {
    for (const packageName of OPENCODE_PACKAGES) {
      add(
        path.join(directory, "node_modules", packageName, "package.json"),
        packageName,
        directory,
      );
      // Bun keeps one `<name>@<specifier>` directory per requested version;
      // a scoped name nests it under its scope directory.
      const slash = packageName.lastIndexOf("/");
      const parent =
        slash === -1
          ? directory
          : path.join(directory, packageName.slice(0, slash));
      const prefix = `${packageName.slice(slash + 1)}@`;
      if (!existsSync(parent)) continue;
      let entries: string[] = [];
      try {
        entries = readdirSync(parent).filter((name) => name.startsWith(prefix));
      } catch {
        // An unreadable cache directory lists no installs.
      }
      for (const entry of entries)
        add(
          path.join(parent, entry, "node_modules", packageName, "package.json"),
          packageName,
          path.join(parent, entry),
        );
    }
  }
  return found;
}

/** The OpenCode plugin versions this machine and workspace would load. */
export function findHostPluginInstalls(
  workspaceRoot: string,
  environment: HostPluginEnvironment = {},
): HostPluginInstall[] {
  const resolved: Required<HostPluginEnvironment> = {
    home: environment.home ?? os.homedir(),
    platform: environment.platform ?? process.platform,
    env: environment.env ?? process.env,
  };
  return [
    ...pinnedEntries(workspaceRoot, resolved),
    ...installedPackages(resolved),
  ];
}

function core(version: string): number[] {
  return String(version.split(/[-+]/)[0])
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
}

/** Whether `left` is an older release than `right` (prereleases compare by their core). */
export function isOlderVersion(left: string, right: string): boolean {
  const a = core(left);
  const b = core(right);
  for (let index = 0; index < 3; index += 1) {
    if ((a[index] ?? 0) !== (b[index] ?? 0))
      return (a[index] ?? 0) < (b[index] ?? 0);
  }
  return false;
}

export type HostPluginSkew = Readonly<{
  install: HostPluginInstall;
  listed: string;
  /** `older`: update the plugin; `newer`: update the Kibi CLI packages. */
  direction: "older" | "newer";
}>;

/** Installed host plugins whose version is not the one the release lists. */
export function hostPluginSkew(
  release: KibiReleaseManifest,
  installs: readonly HostPluginInstall[],
): HostPluginSkew[] {
  const skews: HostPluginSkew[] = [];
  for (const install of installs) {
    const listed =
      release.packages["@getkibi/opencode"] ??
      release.packages["kibi-opencode"];
    if (listed === undefined || matchesListedVersion(install.version, listed))
      continue;
    skews.push({
      install,
      listed,
      direction: isOlderVersion(install.version, listed) ? "older" : "newer",
    });
  }
  return skews;
}

/** The step that brings one skewed plugin install to the release. */
export function hostPluginUpgrade(skew: HostPluginSkew): string {
  const { install, listed } = skew;
  if (skew.direction === "newer")
    return `Update the Kibi packages beside it: npm install --save-dev @getkibi/cli@latest @getkibi/mcp@latest @getkibi/core@latest (Kibi lists @getkibi/opencode ${listed}).`;
  if (install.source === "pinned_entry")
    return `Change "${install.packageName}@${install.version}" in ${install.location} to "@getkibi/opencode" (it then updates itself) or to "@getkibi/opencode@${listed}", then restart OpenCode.`;
  return `Restart OpenCode so its updater refreshes the plugin, or run: cd ${install.location} && bun add @getkibi/opencode@${listed}`;
}
