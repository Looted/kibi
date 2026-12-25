import { existsSync, readFileSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  type KibiReleaseManifest,
  matchesListedVersion,
} from "../kibi-release.js";

/**
 * Host plugins that a host installs for itself (OpenCode from its `plugin`
 * array into its own cache, Codex and Cursor from their plugin marketplaces
 * into their own plugin directories, never from the project's
 * `node_modules`), so the release check that resolves packages from this
 * CLI's install graph cannot see them. Found from each host's own config
 * files and plugin directories.
 *
 * Only the hosts whose plugin the release manifest lists have a version to
 * compare; the other hosts' plugins ship with the repository's marketplace
 * and are named as not checked, never counted as a match.
 */

/** The host plugins the release manifest lists a version for. */
export const CHECKED_PLUGIN_HOSTS = [
  "opencode",
  "codex",
  "cursor",
  "pi",
  "dsh",
] as const;
export type CheckedPluginHost = (typeof CHECKED_PLUGIN_HOSTS)[number];

/** The agent hosts whose plugin the release manifest lists no version of. */
export const UNCHECKED_PLUGIN_HOSTS = [
  "claude",
  "zcode",
  "antigravity",
  "vibe",
  "openclaw",
] as const;

/** The release-manifest packages of each checked host's plugin, first listed wins. */
const HOST_PACKAGES: Readonly<Record<CheckedPluginHost, readonly string[]>> = {
  opencode: ["@getkibi/opencode", "kibi-opencode"],
  codex: ["@getkibi/codex"],
  cursor: ["@getkibi/cursor"],
  pi: ["@getkibi/pi"],
  dsh: ["@getkibi/dsh"],
};

/** The plugin id each marketplace host installs the package under. */
const MARKETPLACE_PLUGIN_IDS = {
  codex: { id: "kibi-codex", manifest: ".codex-plugin" },
  cursor: { id: "kibi-cursor", manifest: ".cursor-plugin" },
} as const;

const OPENCODE_PACKAGES = HOST_PACKAGES.opencode;
const EXACT_VERSION =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

/** How an installed plugin version was found. */
export type HostPluginSource =
  /** An exact version in the plugin array of an OpenCode config file. */
  | "pinned_entry"
  /** A package OpenCode installed into its config or cache directory. */
  | "installed_package"
  /** A plugin a host's marketplace installed into the host's plugin directory. */
  | "marketplace_plugin"
  /** A package installed into a dsh (DeepSeek Harness) profile. */
  | "dsh_profile";

export type HostPluginInstall = Readonly<{
  host: CheckedPluginHost;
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

function codexHome(environment: Required<HostPluginEnvironment>): string {
  return environment.env.CODEX_HOME ?? path.join(environment.home, ".codex");
}

function listDirectory(directory: string): string[] {
  try {
    return readdirSync(directory);
  } catch {
    // A missing or unreadable plugin directory lists no installs.
    return [];
  }
}

/**
 * Plugins a host's marketplace installed: a plugin directory per version
 * (`<plugins>/cache/<marketplace>/<id>/<version>`), or one local copy
 * (`<plugins>/local/<id>`), each with the host's plugin manifest.
 */
function marketplaceInstalls(
  host: "codex" | "cursor",
  pluginsDirectory: string,
): HostPluginInstall[] {
  const { id, manifest } = MARKETPLACE_PLUGIN_IDS[host];
  const packageName = HOST_PACKAGES[host][0] as string;
  const directories = [path.join(pluginsDirectory, "local", id)];
  const cache = path.join(pluginsDirectory, "cache");
  for (const marketplace of listDirectory(cache)) {
    for (const version of listDirectory(path.join(cache, marketplace, id)))
      directories.push(path.join(cache, marketplace, id, version));
  }
  const found: HostPluginInstall[] = [];
  for (const directory of directories) {
    const parsed = readJson(
      path.join(directory, manifest, "plugin.json"),
      false,
    ) as { name?: unknown; version?: unknown } | null;
    if (parsed?.name === id && typeof parsed.version === "string")
      found.push({
        host,
        packageName,
        version: parsed.version,
        source: "marketplace_plugin",
        location: directory,
      });
  }
  return found;
}

/**
 * The package `pi install npm:@getkibi/pi` installed: under Pi's agent
 * directory, or under the project's `.pi` for a `-l` install.
 */
function piInstalls(
  workspaceRoot: string,
  environment: Required<HostPluginEnvironment>,
): HostPluginInstall[] {
  const packageName = HOST_PACKAGES.pi[0] as string;
  const agentDir =
    environment.env.PI_CODING_AGENT_DIR ??
    path.join(environment.home, ".pi", "agent");
  const found: HostPluginInstall[] = [];
  for (const directory of new Set([
    path.join(agentDir, "npm"),
    path.join(workspaceRoot, ".pi", "npm"),
  ])) {
    const version = versionOf(
      path.join(directory, "node_modules", packageName, "package.json"),
      packageName,
    );
    if (version !== undefined)
      found.push({
        host: "pi",
        packageName,
        version,
        source: "installed_package",
        location: directory,
      });
  }
  return found;
}

/** A dsh plugin install per profile (`$DSH_HOME/profiles/<name>`). */
function dshProfileInstalls(
  environment: Required<HostPluginEnvironment>,
): HostPluginInstall[] {
  const dshHome =
    environment.env.DSH_HOME?.trim() || path.join(environment.home, ".dsh");
  const profiles = path.join(dshHome, "profiles");
  const packageName = HOST_PACKAGES.dsh[0] as string;
  const found: HostPluginInstall[] = [];
  for (const profile of listDirectory(profiles)) {
    const location = path.join(profiles, profile);
    const version = versionOf(
      path.join(location, "node_modules", packageName, "package.json"),
      packageName,
    );
    if (version !== undefined)
      found.push({
        host: "dsh",
        packageName,
        version,
        source: "dsh_profile",
        location,
      });
  }
  return found;
}

/** The plugin versions of every checked host this machine and workspace would load. */

export function findHostPluginInstalls(
  workspaceRoot: string,
  environment: HostPluginEnvironment = {},
): HostPluginInstall[] {
  const platform = environment.platform ?? process.platform;
  const env = environment.env ?? process.env;
  const envHome = platform === "win32" ? env.USERPROFILE || env.HOME : env.HOME;
  const resolved: Required<HostPluginEnvironment> = {
    home: environment.home ?? (envHome || os.homedir()),
    platform,
    env,
  };
  return [
    ...pinnedEntries(workspaceRoot, resolved),
    ...installedPackages(resolved),
    ...marketplaceInstalls("codex", path.join(codexHome(resolved), "plugins")),
    ...marketplaceInstalls(
      "cursor",
      path.join(resolved.home, ".cursor", "plugins"),
    ),
    ...piInstalls(workspaceRoot, resolved),
    ...dshProfileInstalls(resolved),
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

/** The version the release lists for a host's plugin, or undefined. */
export function listedPluginVersion(
  release: KibiReleaseManifest,
  host: CheckedPluginHost,
): string | undefined {
  for (const packageName of HOST_PACKAGES[host]) {
    const listed = release.packages[packageName];
    if (listed !== undefined) return listed;
  }
  return undefined;
}

/** Installed host plugins whose version is not the one the release lists. */
export function hostPluginSkew(
  release: KibiReleaseManifest,
  installs: readonly HostPluginInstall[],
): HostPluginSkew[] {
  const skews: HostPluginSkew[] = [];
  for (const install of installs) {
    const listed = listedPluginVersion(release, install.host);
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
  const name = install.packageName;
  if (skew.direction === "newer")
    return `Update the Kibi packages beside it: npm install --save-dev @getkibi/cli@latest @getkibi/mcp@latest @getkibi/core@latest (Kibi lists ${name} ${listed}).`;
  if (install.host === "codex")
    return `Update the kibi-codex plugin in ${install.location} from Codex's /plugins (or run: codex plugin marketplace add Looted/kibi), then restart Codex (Kibi lists ${name} ${listed}).`;
  if (install.host === "cursor")
    return `Update the kibi-cursor plugin in ${install.location} (reinstall it from the Kibi marketplace, or copy the installed ${name} ${listed} over it), then reload Cursor.`;
  if (install.host === "pi")
    return `Update the Pi package in ${install.location}: run pi install npm:${name}@${listed} (with -l for a project install), then restart Pi.`;
  if (install.host === "dsh")
    return `Run: dsh plugin --profile ${path.basename(install.location)} add ${name}@${listed}, then restart dsh (Kibi lists ${name} ${listed}).`;
  if (install.source === "pinned_entry")
    return `Change "${name}@${install.version}" in ${install.location} to "@getkibi/opencode" (it then updates itself) or to "@getkibi/opencode@${listed}", then restart OpenCode.`;
  return `Restart OpenCode so its updater refreshes the plugin, or run: cd ${install.location} && bun add @getkibi/opencode@${listed}`;
}
