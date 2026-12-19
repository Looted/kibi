import path from "node:path";
import {
  BASELINE_PACKAGES,
  type BaselinePackages,
  baselineCacheKey,
} from "./baseline.js";
import type { Spawn } from "./harness.js";
import type { Side } from "./types.js";

export type SideDeps = Readonly<{
  spawn: Spawn;
  exists(file: string): boolean;
  mkdir(directory: string): void;
  writeFile(file: string, text: string): void;
  readFile(file: string): string;
  env: Readonly<Record<string, string | undefined>>;
}>;

const ENTRIES = {
  kibi: ["@getkibi/cli", "bin/kibi"],
  kibiMcp: ["@getkibi/mcp", "bin/kibi-mcp"],
  codexHookRunner: ["@getkibi/codex", "bin/hook-runner.mjs"],
} as const;

/** The last published packages, installed once per release into the cache. */
export async function installBaseline(
  baseline: BaselinePackages,
  cacheRoot: string,
  deps: SideDeps,
): Promise<Side> {
  const directory = path.join(cacheRoot, baselineCacheKey(baseline));
  const marker = path.join(
    directory,
    "node_modules",
    "@getkibi",
    "cli",
    "package.json",
  );
  if (!deps.exists(marker)) {
    deps.mkdir(directory);
    deps.writeFile(
      path.join(directory, "package.json"),
      `${JSON.stringify({ name: "kibi-differential-baseline", private: true })}\n`,
    );
    const specs = BASELINE_PACKAGES.map(
      (name) => `${name}@${baseline.versions[name]}`,
    );
    const result = await deps.spawn(
      "npm",
      ["install", "--no-audit", "--no-fund", "--loglevel=error", ...specs],
      { cwd: directory, env: deps.env, timeoutMs: 600_000 },
    );
    if (result.code !== 0 || !deps.exists(marker)) {
      throw new Error(
        `npm install of ${specs.join(" ")} failed (exit ${result.code}):\n${result.stderr}`,
      );
    }
  }
  const at = (entry: readonly [string, string]): string =>
    path.join(directory, "node_modules", entry[0], entry[1]);
  return {
    name: "baseline",
    label: `release ${baseline.release} (${BASELINE_PACKAGES.map((name) => `${name} ${baseline.versions[name]}`).join(", ")})`,
    versions: [
      baseline.release,
      ...BASELINE_PACKAGES.map((name) => baseline.versions[name]),
    ],
    kibi: at(ENTRIES.kibi),
    kibiMcp: at(ENTRIES.kibiMcp),
    codexHookRunner: at(ENTRIES.codexHookRunner),
  };
}

const CANDIDATE_PACKAGES = {
  "@getkibi/cli": "packages/cli",
  "@getkibi/mcp": "packages/mcp",
  "@getkibi/codex": "packages/codex",
} as const;

/** This checkout's built packages. */
export function candidateSide(
  repoRoot: string,
  deps: Pick<SideDeps, "readFile">,
): Side {
  const versions: string[] = [];
  const release = JSON.parse(
    deps.readFile(path.join(repoRoot, "packages/core/release.json")),
  ) as { release: string };
  versions.push(release.release);
  for (const folder of Object.values(CANDIDATE_PACKAGES)) {
    const manifest = JSON.parse(
      deps.readFile(path.join(repoRoot, folder, "package.json")),
    ) as {
      version: string;
    };
    versions.push(manifest.version);
  }
  const at = (entry: readonly [string, string]): string =>
    path.join(
      repoRoot,
      CANDIDATE_PACKAGES[entry[0] as keyof typeof CANDIDATE_PACKAGES],
      entry[1],
    );
  return {
    name: "candidate",
    label: "this checkout",
    versions,
    kibi: at(ENTRIES.kibi),
    kibiMcp: at(ENTRIES.kibiMcp),
    codexHookRunner: at(ENTRIES.codexHookRunner),
  };
}
