import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, isAbsolute, join, relative, resolve } from "node:path";
import { isGeneratedSource } from "@getkibi/agent-core/generated-sources";
import {
  type ProjectPluginEntry,
  validateProjectKibiConfig,
} from "@getkibi/plugin-sdk";
import type { ProjectKibiConfig } from "@getkibi/plugin-sdk";
import { SYMBOL_EXTRACTOR_V2_CAPABILITY_ID } from "@getkibi/plugin-sdk";
import type { GitChangeSnapshot } from "../traceability/git-change-snapshot.js";
import type { Fingerprint } from "../traceability/impact-review.js";
import { fingerprint } from "../traceability/impact-review.js";
import {
  APPROVED_SOURCE_ANALYZERS,
  type ApprovedSourceAnalyzer,
} from "./approved-source-analyzers.js";

import { readProjectKibiConfig } from "./project-config.js";
import { CapabilityRegistry } from "./registry.js";
import { resolveProjectLocalPackage } from "./resolve-package.js";
import {
  type SourceAnalysisService,
  createSourceAnalysisService,
} from "./source-analysis-service.js";

function digestFile(root: string, file: string): string {
  const candidate = resolve(root, file);
  const rel = relative(root, candidate);
  // rationale: path.relative only returns an absolute path across Windows
  // drives, so on the POSIX test hosts the isAbsolute guards are always false.
  // Stryker disable next-line ConditionalExpression
  if (!rel || rel.startsWith("..") || isAbsolute(rel))
    throw new Error(`Invalid approved asset path: ${file}`);
  const actual = realpathSync(candidate);
  const actualRel = relative(realpathSync(root), actual);
  // rationale: as above, isAbsolute is always false on POSIX hosts.
  // Stryker disable next-line ConditionalExpression
  if (actualRel.startsWith("..") || isAbsolute(actualRel))
    throw new Error(`Approved asset escapes its package: ${file}`);
  return createHash("sha256").update(readFileSync(actual)).digest("hex");
}

/**
 * A file whose installed bytes are not the approved ones. A caller that can say
 * how to repair it reads the package, its folder and the file off the error.
 */
class AnalyzerIntegrityError extends Error {
  constructor(
    readonly packageName: string,
    readonly folder: string,
    readonly file: string,
  ) {
    super(`Source analyzer integrity mismatch: ${file}`);
  }
}

function verifyFiles(
  packageName: string,
  root: string,
  files: Readonly<Record<string, string>>,
  seen?: (file: string) => void,
): void {
  if (Object.keys(files).length === 0)
    throw new Error("An approved analyzer must pin its executable closure");
  for (const [file, expected] of Object.entries(files)) {
    refusePackagesBeside(root, file);
    seen?.(join(root, file));
    if (digestFile(root, file) !== expected)
      throw new AnalyzerIntegrityError(packageName, root, file);
  }
}

/**
 * An approved file imports from the nearest node_modules folder, and the
 * approved dependencies are verified as the package root resolves them, so no
 * folder between the two may hold packages of its own.
 */
function refusePackagesBeside(root: string, file: string): void {
  for (let folder = dirname(file); folder !== "."; folder = dirname(folder))
    if (existsSync(join(root, folder, "node_modules")))
      throw new Error(
        `Unapproved packages beside approved files: ${folder}/node_modules`,
      );
}

function dependencyRoot(importer: string, packageName: string): string {
  const require = createRequire(join(importer, "package.json"));
  let current = dirname(require.resolve(packageName));
  for (;;) {
    try {
      const json = JSON.parse(
        readFileSync(join(current, "package.json"), "utf8"),
      ) as { name?: unknown };
      if (json.name === packageName) return current;
    } catch {
      /* Walk through a package's dist directories. */
    }
    const parent = dirname(current);
    if (parent === current)
      throw new Error(`Cannot locate approved dependency: ${packageName}`);
    current = parent;
  }
}

/**
 * Identify the host's first-party builtin analyzer by its published package
 * identity. Content integrity of an installed release is the package
 * manager's job; hashing the installed tree made the fingerprint differ
 * between a workspace checkout, an npm install and a bundled runtime.
 */
export function builtinRuntimeIdentity(
  manifest: { name?: unknown; version?: unknown } = createRequire(
    import.meta.url,
  )("@getkibi/plugin-builtin/package.json"),
): { name: string; version: string } {
  if (
    manifest.name !== "@getkibi/plugin-builtin" ||
    typeof manifest.version !== "string"
  )
    throw new Error("Builtin source analyzer identity is invalid");
  return { name: manifest.name, version: manifest.version };
}

/** Hash the exact trusted source-extractor activation and its host-pinned closure. */
export function fingerprintMaintenanceSourceSet(
  workspaceRoot: string,
  projectConfig: ProjectKibiConfig,
  approvals: readonly ApprovedSourceAnalyzer[] = APPROVED_SOURCE_ANALYZERS,
): Fingerprint {
  const sourceEntries = (projectConfig.plugins ?? [])
    .map((entry) => ({
      package: entry.package,
      capability: entry.capabilities[SYMBOL_EXTRACTOR_V2_CAPABILITY_ID] ?? null,
    }))
    .filter((entry) => entry.capability !== null)
    .sort((a, b) => a.package.localeCompare(b.package));
  const bindings = sourceEntries.map(({ package: packageName, capability }) => {
    const approval = approvals.find((item) => item.packageName === packageName);
    if (!approval)
      throw new Error(
        `Source analyzer is not approved for impact review: ${packageName}`,
      );
    const resolved = resolveProjectLocalPackage(workspaceRoot, packageName);
    const entryRelative = relative(
      resolved.packageRoot,
      resolved.entryPath,
    ).replaceAll("\\", "/");
    if (!approval.files[entryRelative])
      throw new Error(
        "Source analyzer entrypoint is outside its approved closure",
      );
    return {
      packageName,
      capability,
      approvalFingerprint: verifyApprovedSourceAnalyzer(
        resolved.packageRoot,
        approval,
      ),
    };
  });
  return fingerprint({
    contractVersion: "kibi.maintenance-source-set.v2",
    builtinRuntime: builtinRuntimeIdentity(),
    sdkContract: SYMBOL_EXTRACTOR_V2_CAPABILITY_ID,
    bindings,
  });
}

/** Verify the exact host-approved closure before any plugin entrypoint executes. */
export function verifyApprovedSourceAnalyzer(
  root: string,
  approval: ApprovedSourceAnalyzer,
  /** Hears each file of the closure before it is read. */
  seen?: (file: string) => void,
): string {
  verifyFiles(approval.packageName, root, approval.files, seen);
  const manifest = JSON.parse(
    readFileSync(join(root, "package.json"), "utf8"),
  ) as { name?: unknown; version?: unknown };
  if (
    manifest.name !== approval.packageName ||
    manifest.version !== approval.version
  )
    throw new Error(
      "Source analyzer package identity does not match host approval",
    );
  for (const dependency of approval.dependencies) {
    const depRoot = dependencyRoot(root, dependency.packageName);
    verifyFiles(dependency.packageName, depRoot, dependency.files, seen);
    const metadata = JSON.parse(
      readFileSync(join(depRoot, "package.json"), "utf8"),
    ) as { version?: unknown };
    if (metadata.version !== dependency.version)
      throw new Error(
        `Unapproved source runtime version: ${dependency.packageName}`,
      );
  }
  return createHash("sha256").update(JSON.stringify(approval)).digest("hex");
}

/**
 * Why a file refused for its missing kibi-lang pack does not need it: the
 * project declined the pack, or a tool generated the file. Null when the
 * file needs the pack, so the staged gate keeps blocking until it is
 * installed.
 */
export function languagePackWaiver(
  workspaceRoot: string,
  config: ProjectKibiConfig,
): (filePath: string, content: string, pack: string) => string | null {
  const declined = new Set(config.declinedLanguagePacks);
  return (filePath, content, pack) =>
    declined.has(pack)
      ? `${pack} is listed in package.json kibi.declinedLanguagePacks, so no grammar reads ${filePath}`
      : isGeneratedSource(workspaceRoot, filePath, content, {
            ...(config.generatedPaths
              ? { patterns: config.generatedPaths }
              : {}),
          })
        ? `${filePath} is generated (linguist-generated or a generator header), so it does not need ${pack}`
        : null;
}

/** Maintenance resolves source capabilities only; unrelated plugin code is never imported. */
export function createMaintenanceSourceAnalysisService(
  workspaceRoot: string,
  projectConfig?: ProjectKibiConfig,
  approvals: readonly ApprovedSourceAnalyzer[] = APPROVED_SOURCE_ANALYZERS,
): SourceAnalysisService {
  const config = projectConfig ?? readProjectKibiConfig(workspaceRoot);
  const fingerprints: Record<string, string> = {};
  const sourceEntries = (config.plugins ?? []).flatMap((entry) => {
    const capability = entry.capabilities[SYMBOL_EXTRACTOR_V2_CAPABILITY_ID];
    return capability ? [{ package: entry.package, capability }] : [];
  });
  const registry = new CapabilityRegistry({
    workspaceRoot,
    projectConfig: {
      plugins: sourceEntries.map((entry) => ({
        package: entry.package,
        capabilities: { [SYMBOL_EXTRACTOR_V2_CAPABILITY_ID]: entry.capability },
      })),
    },
  });
  return createSourceAnalysisService({
    registry,
    providerFingerprints: fingerprints,
    languagePackWaiver: languagePackWaiver(workspaceRoot, config),
    resolveExtractorsV2: async () => {
      for (const entry of sourceEntries) {
        const approval = approvals.find(
          (item) => item.packageName === entry.package,
        );
        if (!approval)
          throw new Error(
            `Source analyzer is not approved for maintenance: ${entry.package}`,
          );
        const resolved = resolveProjectLocalPackage(
          workspaceRoot,
          entry.package,
        );
        const entryRelative = relative(
          resolved.packageRoot,
          resolved.entryPath,
        ).replaceAll("\\", "/");
        if (!approval.files[entryRelative])
          throw new Error(
            "Source analyzer entrypoint is outside its approved closure",
          );
        fingerprints[entry.package] = verifyApprovedSourceAnalyzer(
          resolved.packageRoot,
          approval,
        );
      }
      return registry.resolveSymbolExtractorsV2();
    },
  });
}

/** Capture activation with the same source snapshot and retain baseline analyzers for code changes. */
export function readSnapshotSourceConfig(
  snapshot: GitChangeSnapshot,
  trustedTree?: string,
): ProjectKibiConfig {
  const readConfig = (tree: string): ProjectKibiConfig => {
    const entry = snapshot
      .readGit(["ls-tree", tree, "--", "package.json"])
      .toString("utf8");
    if (!entry) return {};
    if (!/^100(?:644|755) blob /.test(entry))
      throw new Error(
        "Source analyzer configuration must be a regular snapshot file",
      );
    return validateProjectKibiConfig(
      JSON.parse(
        snapshot.readGit(["show", `${tree}:package.json`]).toString("utf8"),
      ).kibi,
    );
  };
  if (trustedTree !== undefined) return readConfig(trustedTree);
  const entries = new Map<string, ProjectPluginEntry>();
  const head = readConfig(snapshot.headTree);
  for (const entry of head.plugins ?? []) entries.set(entry.package, entry);
  let declinedLanguagePacks = head.declinedLanguagePacks ?? [];
  let generatedPaths = head.generatedPaths ?? [];
  const configurationPaths = new Set([
    "package.json",
    "bun.lock",
    "package-lock.json",
    "pnpm-lock.yaml",
    "yarn.lock",
  ]);
  if (
    snapshot.inventory.some(
      (file) =>
        !configurationPaths.has(file.path) && !file.path.startsWith(".kb/"),
    )
  ) {
    const base = readConfig(snapshot.baseTree);
    // A pack declined in the same change as the source it would read does
    // not count yet, like a plugin downgraded in that change.
    const baseDeclined = new Set(base.declinedLanguagePacks);
    declinedLanguagePacks = declinedLanguagePacks.filter((pack) =>
      baseDeclined.has(pack),
    );
    // Generated paths relax the commit gate, so a change to source is
    // judged by the patterns committed before it.
    generatedPaths = base.generatedPaths ?? [];
    for (const entry of base.plugins ?? []) {
      const baseline = entry.capabilities[SYMBOL_EXTRACTOR_V2_CAPABILITY_ID];
      if (!baseline || baseline.mode === "shadow") continue;
      const selected = entries.get(entry.package)?.capabilities[
        SYMBOL_EXTRACTOR_V2_CAPABILITY_ID
      ];
      if (selected?.mode === "shadow")
        throw new Error(
          `Cannot downgrade active source analyzer '${entry.package}' to shadow while changing source; separate the configuration change`,
        );
      if (!selected) entries.set(entry.package, entry);
    }
  }
  return {
    plugins: [...entries.values()],
    ...(declinedLanguagePacks.length > 0 ? { declinedLanguagePacks } : {}),
    ...(generatedPaths.length > 0 ? { generatedPaths } : {}),
  };
}
