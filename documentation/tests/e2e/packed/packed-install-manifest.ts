import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join, sep } from "node:path";
import type { Tarballs } from "./helpers.js";
import {
  hostSwiplPlatformPackage,
  languagePackDirs,
} from "./packed-packages.js";

/** Prepare owned install metadata for an atomic staging-to-cache rename.
 * Return an exact rollback for a publisher that loses the rename race. */
export function relocatePackedInstallMetadata(
  prefix: string,
  stagingTarballsRoot: string,
  publishedTarballsRoot: string,
): () => void {
  const originals = new Map<string, Buffer>();
  for (const name of [
    "package.json",
    "pnpm-workspace.yaml",
    "package-lock.json",
    "node_modules/.package-lock.json",
  ]) {
    const file = join(prefix, name);
    if (existsSync(file)) originals.set(file, readFileSync(file));
  }
  const restore = () => {
    for (const [file, content] of originals) writeFileSync(file, content);
  };
  const from = JSON.stringify(`file:${stagingTarballsRoot}${sep}`).slice(1, -1);
  const to = JSON.stringify(`file:${publishedTarballsRoot}${sep}`).slice(1, -1);
  try {
    for (const [file, content] of originals) {
      const text = content.toString("utf8");
      const relocated = text.replaceAll(from, to);
      if (relocated !== text) writeFileSync(file, relocated, "utf8");
    }
  } catch (error) {
    restore();
    throw error;
  }
  return restore;
}

export function writePackedInstallManifest(
  prefix: string,
  tarballs: Tarballs,
  options: { includeCompleteInventory?: boolean } = {},
): void {
  const packageFiles = {
    "@getkibi/core": `file:${tarballs.core}`,
    "@getkibi/agent-core": `file:${tarballs["agent-core"]}`,
    "@getkibi/cli": `file:${tarballs.cli}`,
    "@getkibi/runtime": `file:${tarballs.runtime}`,
    "@getkibi/mcp": `file:${tarballs.mcp}`,
    "@getkibi/opencode": `file:${tarballs.opencode}`,
    "@getkibi/codex": `file:${tarballs.codex}`,
    "@getkibi/cursor": `file:${tarballs.cursor}`,
    "@getkibi/pi": `file:${tarballs.pi}`,
    // Capability-plugin defaults required by kibi-cli; optional plugins stay
    // out unless a consumer explicitly needs the complete packed inventory.
    "@getkibi/plugin-sdk": `file:${tarballs["plugin-sdk"]}`,
    "@getkibi/plugin-builtin": `file:${tarballs["plugin-builtin"]}`,
    "@getkibi/plugin-search-hints": `file:${tarballs["plugin-search-hints"]}`,
    "@getkibi/plugin-search-rerank": `file:${tarballs["plugin-search-rerank"]}`,
    ...(options.includeCompleteInventory
      ? {
          "@getkibi/plugin-jev": `file:${tarballs["plugin-jev"]}`,
          "@getkibi/plugin-ui": `file:${tarballs["plugin-ui"]}`,
          "@getkibi/plugin-local-semantic": `file:${tarballs["plugin-local-semantic"]}`,
          "@getkibi/plugin-onboarding": `file:${tarballs["plugin-onboarding"]}`,
          "@getkibi/plugin-sql": `file:${tarballs["plugin-sql"]}`,
          "@getkibi/plugin-treesitter": `file:${tarballs["plugin-treesitter"]}`,
          "@getkibi/openclaw": `file:${tarballs.openclaw}`,
          "@getkibi/dsh": `file:${tarballs.dsh}`,
          ...Object.fromEntries(
            languagePackDirs.map((pack) => [
              `@getkibi/${pack}`,
              `file:${tarballs[pack]}`,
            ]),
          ),
        }
      : {}),
    // kibi-cli and kibi-runtime depend on the resolver; its platform packages
    // are optional and absent from these local installs.
    "@getkibi/swipl": `file:${tarballs.swipl}`,
    // The host's bundled SWI-Prolog, when the tarball set carries one. Absent
    // for ci-pack sets, which use the system swipl.
    ...(tarballs.swiplPlatform
      ? { [hostSwiplPlatformPackage()]: `file:${tarballs.swiplPlatform}` }
      : {}),
  };
  const workspaceOverrides = [
    "overrides:",
    ...Object.entries(packageFiles).map(
      ([packageName, tarballPath]) =>
        `  ${JSON.stringify(packageName)}: ${JSON.stringify(tarballPath)}`,
    ),
    "allowBuilds:",
    "  msgpackr-extract: true",
    "",
  ].join("\n");
  writeFileSync(
    join(prefix, "package.json"),
    JSON.stringify(
      {
        name: "kibi-packed-e2e",
        private: true,
        dependencies: packageFiles,
      },
      null,
      2,
    ),
    "utf8",
  );
  writeFileSync(
    join(prefix, "pnpm-workspace.yaml"),
    workspaceOverrides,
    "utf8",
  );
}
