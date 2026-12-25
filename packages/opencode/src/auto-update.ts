import { execFile } from "node:child_process";
import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import * as logger from "./logger.js";

const PACKAGE_NAME = "@getkibi/opencode";
/** The plugin's earlier, unscoped npm name, still in older opencode.json files. */
const LEGACY_PACKAGE_NAME = "kibi-opencode";
const PACKAGE_NAMES = [PACKAGE_NAME, LEGACY_PACKAGE_NAME] as const;
export type KibiOpencodePackageName = (typeof PACKAGE_NAMES)[number];

/** npm's dist-tags endpoint for one of the plugin's names. */
export function distTagsUrl(packageName: KibiOpencodePackageName): string {
  return `https://registry.npmjs.org/-/package/${packageName.replace("/", "%2f")}/dist-tags`;
}
const NPM_FETCH_TIMEOUT_MS = 5000;
const EXACT_SEMVER_REGEX =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;

export interface KibiOpencodePluginEntry {
  entry: string;
  /** The npm name the entry names: @getkibi/opencode, or kibi-opencode. */
  packageName: KibiOpencodePackageName;
  isPinned: boolean;
  requestedVersion: string | null;
  configPath: string;
  /** The host whose configuration names the entry. */
  host: "opencode" | "kilo";
}

export type AutoUpdateStatus =
  | "disabled"
  | "plugin-not-found"
  | "current-version-unknown"
  | "latest-version-unknown"
  | "up-to-date"
  | "pinned"
  | "update-available"
  | "updated"
  | "install-failed";

export interface AutoUpdateResult {
  status: AutoUpdateStatus;
  currentVersion?: string;
  latestVersion?: string;
}

export interface AutoUpdateInput {
  directory: string;
  enabled: boolean;
}

export interface AutoUpdateRunnerDeps {
  getCurrentVersion: () => string | null;
  getLatestVersion: (
    channel?: string,
    packageName?: KibiOpencodePackageName,
  ) => Promise<string | null>;
  invalidatePackage: () => boolean;
  runInstall: () => Promise<boolean>;
  notify: (message: string) => Promise<void>;
  log: (message: string, metadata?: Record<string, unknown>) => void;
}

type SemverCore = [major: number, minor: number, patch: number];

interface ParsedSemver {
  core: SemverCore;
  prerelease: string[];
}

interface PackageJsonLike {
  name?: unknown;
  version?: unknown;
}

interface DistTagsLike {
  latest?: unknown;
  [key: string]: unknown;
}

/**
 * Parsed JSON, or null when it does not parse. Only named fields are read
 * from the result, and a scalar or array has none of them.
 */
function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    return JSON.parse(raw) as Record<string, unknown> | null;
  } catch (err: unknown) {
    logger.info("auto-update: failed to parse JSON", {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  }
}

function stripJsonComments(raw: string): string {
  // A line comment takes the whitespace before it, which JSON never needs.
  return raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*/gm, "");
}

type ConfigPath = { file: string; host: KibiOpencodePluginEntry["host"] };

export function configPaths(directory: string): ConfigPath[] {
  const home = os.homedir();
  const opencode = [
    path.join(directory, "opencode.json"),
    path.join(directory, "opencode.jsonc"),
    path.join(directory, ".opencode", "opencode.json"),
    path.join(directory, ".opencode", "opencode.jsonc"),
    path.join(home, ".config", "opencode", "opencode.json"),
    path.join(home, ".config", "opencode", "opencode.jsonc"),
  ];
  // Kilo Code CLI loads this plugin too, from its own configuration files.
  const kilo = [
    path.join(directory, "kilo.json"),
    path.join(directory, "kilo.jsonc"),
    path.join(directory, ".kilo", "kilo.json"),
    path.join(directory, ".kilo", "kilo.jsonc"),
    path.join(home, ".config", "kilo", "kilo.json"),
    path.join(home, ".config", "kilo", "kilo.jsonc"),
  ];
  return [
    ...opencode.map((file): ConfigPath => ({ file, host: "opencode" })),
    ...kilo.map((file): ConfigPath => ({ file, host: "kilo" })),
  ];
}

function pluginEntryFor(
  candidate: string,
  packageName: KibiOpencodePackageName,
  configPath: string,
): Omit<KibiOpencodePluginEntry, "host"> | null {
  if (candidate === packageName) {
    return {
      entry: candidate,
      packageName,
      isPinned: false,
      requestedVersion: null,
      configPath,
    };
  }
  if (candidate.startsWith(`${packageName}@`)) {
    const requestedVersion = candidate.slice(packageName.length + 1).trim();
    return {
      entry: candidate,
      packageName,
      isPinned: EXACT_SEMVER_REGEX.test(requestedVersion),
      requestedVersion,
      configPath,
    };
  }
  if (candidate.startsWith("file://") && candidate.includes(packageName)) {
    return {
      entry: candidate,
      packageName,
      isPinned: true,
      requestedVersion: null,
      configPath,
    };
  }
  return null;
}

export function findKibiOpencodePluginEntry(
  directory: string,
): KibiOpencodePluginEntry | null {
  for (const { file: configPath, host } of configPaths(directory)) {
    if (!fs.existsSync(configPath)) {
      continue;
    }

    const parsed = parseJsonObject(
      stripJsonComments(fs.readFileSync(configPath, "utf8")),
    );
    const plugins = parsed?.plugin;
    if (!Array.isArray(plugins)) {
      continue;
    }

    for (const candidate of plugins) {
      if (typeof candidate !== "string") {
        continue;
      }
      for (const packageName of PACKAGE_NAMES) {
        const entry = pluginEntryFor(candidate, packageName, configPath);
        if (entry) return { ...entry, host };
      }
    }
  }

  return null;
}

function getOpenCodeConfigDir(): string {
  if (process.platform === "win32") {
    const appData =
      process.env.APPDATA ?? path.join(os.homedir(), "AppData", "Roaming");
    return path.join(appData, "opencode");
  }
  return path.join(os.homedir(), ".config", "opencode");
}

function getOpenCodeCacheRoot(): string {
  if (process.platform === "win32") {
    const localAppData =
      process.env.LOCALAPPDATA ?? path.join(os.homedir(), "AppData", "Local");
    return path.join(localAppData, "opencode");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Caches", "opencode");
  }
  return path.join(
    process.env.XDG_CACHE_HOME ?? path.join(os.homedir(), ".cache"),
    "opencode",
  );
}

function getOpenCodePackagesCacheDir(): string {
  return path.join(getOpenCodeCacheRoot(), "packages");
}

function parseSemver(version: string): ParsedSemver | null {
  const match = version.match(
    /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
  );
  if (!match) {
    return null;
  }
  // The digit groups always convert to whole numbers.
  return {
    core: [Number(match[1]), Number(match[2]), Number(match[3])],
    prerelease: match[4]?.split(".") ?? [],
  };
}

function isNumericPrereleaseIdentifier(value: string): boolean {
  return /^(0|[1-9]\d*)$/.test(value);
}

function comparePrereleaseIdentifiers(left: string, right: string): number {
  const leftIsNumeric = isNumericPrereleaseIdentifier(left);
  const rightIsNumeric = isNumericPrereleaseIdentifier(right);
  if (leftIsNumeric && rightIsNumeric) {
    return Number(left) - Number(right);
  }
  if (leftIsNumeric) {
    return -1;
  }
  if (rightIsNumeric) {
    return 1;
  }
  // "variant" is the default sensitivity for comparisons.
  return left.localeCompare(right, "en");
}

/** Whether prerelease `left` ranks above `right`; empty means a release. */
function isPrereleaseGreater(left: string[], right: string[]): boolean {
  if (left.length === 0) {
    return right.length > 0;
  }
  if (right.length === 0) {
    return false;
  }
  for (let index = 0; index < left.length; index += 1) {
    const rightPart = right[index];
    if (rightPart === undefined) {
      // Equal so far and longer: more identifiers rank higher.
      return true;
    }
    const comparison = comparePrereleaseIdentifiers(
      left[index] as string,
      rightPart,
    );
    if (comparison < 0) {
      return false;
    }
    if (comparison > 0) {
      return true;
    }
  }
  return false;
}

function isSemverGreaterThan(candidate: string, current: string): boolean {
  const candidateVersion = parseSemver(candidate);
  const currentVersion = parseSemver(current);
  if (!candidateVersion || !currentVersion) {
    return false;
  }
  for (const index of [0, 1, 2] as const) {
    if (candidateVersion.core[index] > currentVersion.core[index]) {
      return true;
    }
    if (candidateVersion.core[index] < currentVersion.core[index]) {
      return false;
    }
  }
  return isPrereleaseGreater(
    candidateVersion.prerelease,
    currentVersion.prerelease,
  );
}

function readVersionFromPackageJson(
  packageJsonPath: string | null,
): string | null {
  // existsSync answers false for a null path as well.
  if (!fs.existsSync(packageJsonPath as string)) {
    return null;
  }
  const parsed = parseJsonObject(
    fs.readFileSync(packageJsonPath as string, "utf8"),
  ) as PackageJsonLike | null;
  return typeof parsed?.version === "string" ? parsed.version : null;
}

export function findPackageJsonUp(startUrl: string): string | null {
  let current = path.dirname(fileURLToPath(startUrl));
  while (true) {
    const packageJsonPath = path.join(current, "package.json");
    if (fs.existsSync(packageJsonPath)) {
      const parsed = parseJsonObject(
        fs.readFileSync(packageJsonPath, "utf8"),
      ) as PackageJsonLike | null;
      if (
        parsed?.name === PACKAGE_NAME ||
        parsed?.name === LEGACY_PACKAGE_NAME
      ) {
        return packageJsonPath;
      }
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return null;
    }
    current = parent;
  }
}

export function getCachedPluginVersion(): string | null {
  const packageJsonCandidates = installDirs().flatMap((dir) =>
    PACKAGE_NAMES.map((packageName) =>
      path.join(dir, "node_modules", packageName, "package.json"),
    ),
  );

  for (const candidate of packageJsonCandidates) {
    const version = readVersionFromPackageJson(candidate);
    if (version) {
      return version;
    }
  }

  return readVersionFromPackageJson(findPackageJsonUp(import.meta.url));
}

/** The directories OpenCode installs plugins into, in lookup order. */
function installDirs(): string[] {
  return [
    getOpenCodeConfigDir(),
    getOpenCodeCacheRoot(),
    getOpenCodePackagesCacheDir(),
  ];
}

export async function getLatestPluginVersion(
  channel = "latest",
  packageName: KibiOpencodePackageName = PACKAGE_NAME,
): Promise<string | null> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), NPM_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(distTagsUrl(packageName), {
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!response.ok) {
      return null;
    }
    const tags = (await response.json()) as DistTagsLike;
    const selected = tags[channel] ?? tags.latest;
    return typeof selected === "string" ? selected : null;
  } catch (err: unknown) {
    logger.info("auto-update: failed to fetch latest version", {
      error: err instanceof Error ? err.message : String(err),
    });
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function removePackageDir(dir: string): boolean {
  if (!fs.existsSync(dir)) {
    return false;
  }
  fs.rmSync(dir, { recursive: true });
  return true;
}

function removeSpecifierCacheDirs(cacheDir: string): boolean {
  let removed = false;
  // Bun keeps `<name>@<specifier>` directories; a scoped name nests them
  // under its scope directory.
  for (const packageName of PACKAGE_NAMES) {
    const slash = packageName.lastIndexOf("/");
    const dir =
      slash === -1
        ? cacheDir
        : path.join(cacheDir, packageName.slice(0, slash));
    const prefix = `${packageName.slice(slash + 1)}@`;
    if (!fs.existsSync(dir)) continue;
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name.startsWith(prefix)) {
        fs.rmSync(path.join(dir, entry.name), { recursive: true });
        removed = true;
      }
    }
  }
  return removed;
}

function removeEveryPath(paths: string[]): boolean {
  let removed = false;
  for (const targetPath of paths) {
    if (removePackageDir(targetPath)) {
      removed = true;
    }
  }
  return removed;
}

function removeSpecifiersFromEveryDir(dirs: string[]): boolean {
  let removed = false;
  for (const dir of dirs) {
    if (removeSpecifierCacheDirs(dir)) {
      removed = true;
    }
  }
  return removed;
}

export function invalidateKibiOpencodePackage(): boolean {
  const configDir = getOpenCodeConfigDir();
  const cacheRoot = getOpenCodeCacheRoot();
  const packagesCacheDir = getOpenCodePackagesCacheDir();
  const removedPackageDirs = removeEveryPath(
    [configDir, cacheRoot, packagesCacheDir].flatMap((dir) =>
      PACKAGE_NAMES.map((packageName) =>
        path.join(dir, "node_modules", packageName),
      ),
    ),
  );
  const removedSpecifierDirs = removeSpecifiersFromEveryDir([
    cacheRoot,
    packagesCacheDir,
  ]);
  const removedLock = removeEveryPath([
    path.join(cacheRoot, "bun.lock"),
    path.join(cacheRoot, "bun.lockb"),
    path.join(packagesCacheDir, "bun.lock"),
    path.join(packagesCacheDir, "bun.lockb"),
  ]);
  return removedPackageDirs || removedSpecifierDirs || removedLock;
}

/** The directory OpenCode installs the plugin into. */
export function activeInstallWorkspace(): string {
  const packagesCacheDir = getOpenCodePackagesCacheDir();
  for (const dir of [getOpenCodeConfigDir(), getOpenCodeCacheRoot()]) {
    const installed = PACKAGE_NAMES.some((packageName) =>
      fs.existsSync(
        path.join(dir, "node_modules", packageName, "package.json"),
      ),
    );
    if (installed) return dir;
  }
  return packagesCacheDir;
}

export function runBunInstallForOpenCodePlugin(): Promise<boolean> {
  return new Promise((resolve) => {
    const workspace = activeInstallWorkspace();
    fs.mkdirSync(workspace, { recursive: true });
    execFile("bun", ["install"], { cwd: workspace }, (error) => {
      resolve(error === null);
    });
  });
}

function channelForEntry(entry: KibiOpencodePluginEntry): string {
  if (!entry.requestedVersion || entry.isPinned) {
    return "latest";
  }
  return entry.requestedVersion;
}

export function createAutoUpdateRunner(deps: AutoUpdateRunnerDeps) {
  return async function runAutoUpdate(
    input: AutoUpdateInput,
  ): Promise<AutoUpdateResult> {
    if (!input.enabled) {
      deps.log("auto-update: disabled");
      return { status: "disabled" };
    }

    const pluginEntry = findKibiOpencodePluginEntry(input.directory);
    if (!pluginEntry) {
      deps.log("auto-update: Kibi OpenCode plugin entry not found");
      return { status: "plugin-not-found" };
    }

    const currentVersion =
      deps.getCurrentVersion() ?? pluginEntry.requestedVersion;
    if (!currentVersion) {
      deps.log("auto-update: current version unknown");
      return { status: "current-version-unknown" };
    }

    if (
      pluginEntry.packageName === LEGACY_PACKAGE_NAME &&
      !pluginEntry.entry.startsWith("file://")
    ) {
      await deps.notify(
        `${LEGACY_PACKAGE_NAME} has moved to ${PACKAGE_NAME}. Replace "${pluginEntry.entry}" with "${PACKAGE_NAME}" in the plugin list of ${pluginEntry.configPath}.`,
      );
    }

    const latestVersion = await deps.getLatestVersion(
      channelForEntry(pluginEntry),
      pluginEntry.packageName,
    );
    if (!latestVersion) {
      deps.log("auto-update: latest version unknown");
      return { status: "latest-version-unknown", currentVersion };
    }

    if (!isSemverGreaterThan(latestVersion, currentVersion)) {
      deps.log("auto-update: plugin already up to date", {
        currentVersion,
        latestVersion,
      });
      return { status: "up-to-date", currentVersion, latestVersion };
    }

    if (pluginEntry.isPinned) {
      await deps.notify(
        `${pluginEntry.packageName} ${latestVersion} is available; current plugin entry is pinned to ${currentVersion}.`,
      );
      deps.log("auto-update: exact semver pin detected, skipping install", {
        currentVersion,
        latestVersion,
        entry: pluginEntry.entry,
      });
      return { status: "pinned", currentVersion, latestVersion };
    }

    // The updater only knows OpenCode's cache; a Kilo user is told instead.
    if (pluginEntry.host === "kilo") {
      await deps.notify(
        `${pluginEntry.packageName} ${latestVersion} is available; this Kilo runs ${currentVersion}. Delete the ${pluginEntry.packageName}* folders under Kilo's package cache (~/.cache/kilo/packages) and restart Kilo.`,
      );
      return { status: "update-available", currentVersion, latestVersion };
    }

    deps.invalidatePackage();
    const installed = await deps.runInstall();
    if (!installed) {
      await deps.notify(
        `${pluginEntry.packageName} ${latestVersion} is available, but automatic install failed.`,
      );
      return { status: "install-failed", currentVersion, latestVersion };
    }

    await deps.notify(
      `${pluginEntry.packageName} updated from ${currentVersion} to ${latestVersion}. Restart OpenCode to apply.`,
    );
    return { status: "updated", currentVersion, latestVersion };
  };
}

export async function notifyAutoUpdate(message: string): Promise<void> {
  logger.info(message);
}

export const runKibiOpencodeAutoUpdate = createAutoUpdateRunner({
  getCurrentVersion: getCachedPluginVersion,
  getLatestVersion: getLatestPluginVersion,
  invalidatePackage: invalidateKibiOpencodePackage,
  runInstall: runBunInstallForOpenCodePlugin,
  notify: notifyAutoUpdate,
  log: (message, metadata) => logger.info(message, metadata),
});
