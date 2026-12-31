/*
 Kibi — repo-local, per-branch, queryable long-term memory for software projects
 Copyright (C) 2026 Piotr Franczyk

 This program is free software: you can redistribute it and/or modify
 it under the terms of the GNU Affero General Public License as published by
 the Free Software Foundation, either version 3 of the License, or
 (at your option) any later version.

 This program is distributed in the hope that it will be useful,
 but WITHOUT ANY WARRANTY; without even the implied warranty of
 MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 GNU Affero General Public License for more details.

 You should have received a copy of the GNU Affero General Public License
 along with this program.  If not, see <https://www.gnu.org/licenses/>.
*/

import * as fs from "node:fs";
import { join } from "node:path";
import {
  PluginValidationError,
  type ProjectKibiConfig,
  legacyKibiPackageName,
  validateProjectKibiConfig,
} from "@getkibi/plugin-sdk";

export type ProjectPackageManifest = Readonly<{
  name?: string;
  dependencies?: Readonly<Record<string, string>>;
  devDependencies?: Readonly<Record<string, string>>;
  optionalDependencies?: Readonly<Record<string, string>>;
  peerDependencies?: Readonly<Record<string, string>>;
  kibi?: unknown;
}>;

export function readProjectPackageJson(
  workspaceRoot: string,
): ProjectPackageManifest {
  const packageJsonPath = join(workspaceRoot, "package.json");
  if (!fs.existsSync(packageJsonPath)) {
    throw new PluginValidationError(
      "MISSING_PACKAGE_JSON",
      `No package.json found at ${packageJsonPath}`,
    );
  }
  let parsed: unknown;
  try {
    // String(buffer) decodes UTF-8.
    parsed = JSON.parse(String(fs.readFileSync(packageJsonPath)));
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new PluginValidationError(
      "INVALID_PACKAGE_JSON",
      `Failed to parse package.json: ${message}`,
    );
  }
  if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
    throw new PluginValidationError(
      "INVALID_PACKAGE_JSON",
      "package.json must be a JSON object",
    );
  }
  return parsed as ProjectPackageManifest;
}

/**
 * Whether this process answers reads of a KB dependency (KIBI_KB_DEPENDENCY,
 * set by the dependency scope and the MCP dependency router).
 */
export function servesKbDependency(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return (env.KIBI_KB_DEPENDENCY?.trim() ?? "") !== "";
}

/**
 * Read and validate `package.json#kibi` for capability-plugin activation.
 * Missing package.json, `kibi`, or `kibi.plugins` yields empty config
 * (builtin-only), matching historical workspaces without a package manifest.
 */
export function readProjectKibiConfig(
  workspaceRoot: string,
  /**
   * Read a KB dependency's settings too, for a caller that only compares them
   * and loads nothing they name.
   */
  { asData = false }: Readonly<{ asData?: boolean }> = {},
): ProjectKibiConfig {
  // A process serving a KB dependency runs inside another repository's
  // checkout. That repository's package.json must not choose code to load:
  // a dependency is read with the built-in providers only.
  if (!asData && servesKbDependency()) {
    return {};
  }
  const packageJsonPath = join(workspaceRoot, "package.json");
  if (!fs.existsSync(packageJsonPath)) {
    return {};
  }
  const manifest = readProjectPackageJson(workspaceRoot);
  return validateProjectKibiConfig(manifest.kibi);
}

export type ConfiguredCapabilityPluginDiagnostic = Readonly<{
  package: string;
  capability: string;
  mode: string;
  /** True when the package is listed in dependencies, devDependencies, or optionalDependencies. */
  declared: boolean;
}>;

function dependencyDeclared(
  manifest: ProjectPackageManifest,
  packageName: string,
): boolean {
  // The unscoped kibi-plugin-* name forwards to the @getkibi package.
  const names = [packageName, legacyKibiPackageName(packageName)];
  return [
    manifest.dependencies,
    manifest.devDependencies,
    manifest.optionalDependencies,
  ].some(
    (dependencies) =>
      Boolean(dependencies) &&
      names.some(
        (name) =>
          name !== undefined &&
          Object.prototype.hasOwnProperty.call(dependencies, name),
      ),
  );
}

/**
 * Parsed `package.json#kibi.plugins` rows. Does not import plugin modules.
 */
// covered_by TEST-e2e-capability-plugins
export function describeConfiguredCapabilityPlugins(
  workspaceRoot: string,
): readonly ConfiguredCapabilityPluginDiagnostic[] {
  const config = readProjectKibiConfig(workspaceRoot);
  const plugins = config.plugins ?? [];
  if (plugins.length === 0) return [];
  const manifest = readProjectPackageJson(workspaceRoot);
  const rows: ConfiguredCapabilityPluginDiagnostic[] = [];
  for (const plugin of plugins) {
    const declared = dependencyDeclared(manifest, plugin.package);
    // validateProjectKibiConfig keeps only the capabilities it validated, so
    // every listed entry is present.
    for (const [capability, entry] of Object.entries(plugin.capabilities)) {
      rows.push({
        package: plugin.package,
        capability,
        mode: entry.mode,
        declared,
      });
    }
  }
  return rows;
}
