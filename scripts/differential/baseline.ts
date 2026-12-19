import { isNewerVersion } from "./markers.js";

/** The published packages the corpus drives, by the name release.json lists. */
export const BASELINE_PACKAGES = [
  "@getkibi/cli",
  "@getkibi/mcp",
  "@getkibi/codex",
] as const;

export type BaselinePackages = Readonly<{
  release: string;
  /** Package name to published version. */
  versions: Readonly<Record<(typeof BASELINE_PACKAGES)[number], string>>;
  /**
   * Every package of the release to its published version, or only the
   * packages above when the checkout's release history does not list it.
   */
  all: Readonly<Record<string, string>>;
}>;

export const RELEASE_HISTORY_PATH = "releases/history.json";

function readManifest(value: unknown): BaselinePackages {
  const manifest = value as {
    release?: unknown;
    packages?: Record<string, unknown>;
  };
  if (
    typeof manifest?.release !== "string" ||
    manifest.packages === undefined ||
    manifest.packages === null
  ) {
    throw new Error("release manifest has no release or packages");
  }
  const versions: Record<string, string> = {};
  for (const name of BASELINE_PACKAGES) {
    const version = manifest.packages[name];
    if (typeof version !== "string") {
      throw new Error(`release manifest lists no version for ${name}`);
    }
    versions[name] = version;
  }
  const all: Record<string, string> = {};
  for (const [name, version] of Object.entries(manifest.packages)) {
    if (typeof version === "string") all[name] = version;
  }
  return {
    release: manifest.release,
    versions: versions as BaselinePackages["versions"],
    all,
  };
}

export function parseReleaseManifest(text: string): BaselinePackages {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("release manifest is not valid JSON");
  }
  return readManifest(parsed);
}

export type ManifestSources = Readonly<{
  env: Readonly<Record<string, string | undefined>>;
  readFile(path: string): string;
  /** The version npm serves under the `latest` dist-tag of a package. */
  npmLatest(name: string): Promise<string>;
}>;

function releasesIn(historyText: string | undefined): BaselinePackages[] {
  if (historyText === undefined) return [];
  let history: unknown;
  try {
    history = JSON.parse(historyText);
  } catch {
    return [];
  }
  if (!Array.isArray(history)) return [];
  const releases: BaselinePackages[] = [];
  for (const entry of history) {
    try {
      releases.push(readManifest(entry));
    } catch {
      // An entry that is not a release manifest cannot be the baseline.
    }
  }
  return releases;
}

/**
 * The release that shipped these package versions, from the release history
 * this checkout carries. A checkout that predates the published release does
 * not list it, and then every published version is newer than everything the
 * history names. Published versions that match no release while one of them
 * is not newer than the history mean npm's `latest` tags are mid-publish.
 */
function releaseOf(
  versions: BaselinePackages["versions"],
  historyText: string | undefined,
): BaselinePackages | undefined {
  const releases = releasesIn(historyText);
  for (const release of releases) {
    if (
      BASELINE_PACKAGES.every(
        (name) => release.versions[name] === versions[name],
      )
    ) {
      return release;
    }
  }
  const newerThanHistory = BASELINE_PACKAGES.every((name) =>
    releases.every((release) =>
      isNewerVersion(versions[name], release.versions[name]),
    ),
  );
  if (!newerThanHistory) {
    throw new Error(
      "npm latest versions match no release in releases/history.json; a publish may be in progress, rerun later",
    );
  }
  return undefined;
}

/**
 * The last published release: an explicit file (for offline runs), else the
 * versions npm serves as `latest`. Master's release.json names a release as
 * soon as it merges, before npm has the packages, so it is not read.
 * `historyFile` names the release history of this checkout, which says what
 * else the published release carried.
 */
export async function resolveBaseline(
  sources: ManifestSources,
  historyFile: string,
): Promise<BaselinePackages> {
  const override = sources.env.KIBI_DIFFERENTIAL_RELEASE_JSON;
  if (override !== undefined && override !== "") {
    return parseReleaseManifest(sources.readFile(override));
  }
  const versions: Record<string, string> = {};
  for (const name of BASELINE_PACKAGES) {
    try {
      versions[name] = (await sources.npmLatest(name)).trim();
    } catch (error) {
      throw new Error(
        `could not read the last published ${name} from npm: ${(error as Error).message}`,
      );
    }
  }
  const typed = versions as BaselinePackages["versions"];
  let history: string | undefined;
  try {
    history = sources.readFile(historyFile);
  } catch {
    history = undefined;
  }
  return (
    releaseOf(typed, history) ?? {
      release: "npm-latest",
      versions: typed,
      all: { ...versions },
    }
  );
}

export function baselineCacheKey(baseline: BaselinePackages): string {
  return `kibi-differential-${baseline.release}-${BASELINE_PACKAGES.map((name) => baseline.versions[name]).join("-")}`;
}
