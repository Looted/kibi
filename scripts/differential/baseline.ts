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
}>;

export const RELEASE_MANIFEST_URL =
  "https://raw.githubusercontent.com/Looted/kibi/master/packages/core/release.json";

export function parseReleaseManifest(text: string): BaselinePackages {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error("release manifest is not valid JSON");
  }
  const manifest = parsed as {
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
  return {
    release: manifest.release,
    versions: versions as BaselinePackages["versions"],
  };
}

export type ManifestSources = Readonly<{
  env: Readonly<Record<string, string | undefined>>;
  readFile(path: string): string;
  fetchText(url: string): Promise<string>;
  gitShow(ref: string, path: string): string;
}>;

/**
 * The last published release: an explicit file (for offline runs), then
 * release.json on master over HTTPS, then the local `origin/master` ref.
 */
export async function resolveBaseline(
  sources: ManifestSources,
): Promise<BaselinePackages> {
  const failures: string[] = [];
  const override = sources.env.KIBI_DIFFERENTIAL_RELEASE_JSON;
  if (override !== undefined && override !== "") {
    return parseReleaseManifest(sources.readFile(override));
  }
  try {
    return parseReleaseManifest(await sources.fetchText(RELEASE_MANIFEST_URL));
  } catch (error) {
    failures.push(`${RELEASE_MANIFEST_URL}: ${(error as Error).message}`);
  }
  try {
    return parseReleaseManifest(
      sources.gitShow("origin/master", "packages/core/release.json"),
    );
  } catch (error) {
    failures.push(`origin/master: ${(error as Error).message}`);
  }
  throw new Error(
    `could not read the last published release.\n${failures.join("\n")}`,
  );
}

export function baselineCacheKey(baseline: BaselinePackages): string {
  return `kibi-differential-${baseline.release}-${BASELINE_PACKAGES.map((name) => baseline.versions[name]).join("-")}`;
}
