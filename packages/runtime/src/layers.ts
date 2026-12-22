/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

/**
 * Canonical internal layering order owned by `@getkibi/runtime`
 * (superseding ADR-002 via ADR-runtime-layered-ownership):
 *   domain -> engine -> operations
 *
 * Adapters (`@getkibi/cli`, `@getkibi/mcp`, editor/host plugins) depend on
 * `@getkibi/runtime` rather than reaching across CLI command modules.
 */
export const RUNTIME_LAYER_ORDER = [
  "domain",
  "engine",
  "operations",
] as const;

export type RuntimeLayer = (typeof RUNTIME_LAYER_ORDER)[number];

/**
 * Import path prefixes forbidden inside `@getkibi/runtime` source modules so
 * CLI presentation/command code never leaks back into the shared runtime.
 */
export const FORBIDDEN_RUNTIME_IMPORT_PREFIXES = [
  "@getkibi/cli/commands",
  "../cli/src/commands",
  "../../cli/src/commands",
] as const;

/**
 * Packages that `@getkibi/mcp` must not declare as runtime dependencies once
 * decoupled onto `@getkibi/runtime` and `yaml` v2.
 */
export const FORBIDDEN_MCP_DEPENDENCIES = [
  "@getkibi/cli",
  "js-yaml",
  "gray-matter",
  "cli-table3",
  "commander",
] as const;

export interface LayerBoundaryViolation {
  readonly file: string;
  readonly specifier: string;
  readonly reason: string;
}

const IMPORT_SPECIFIER_RE =
  /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

/**
 * Inspect TypeScript source text for forbidden cross-layer import specifiers.
 */
export function findForbiddenLayerImports(
  file: string,
  source: string,
  forbiddenPrefixes: readonly string[],
): readonly LayerBoundaryViolation[] {
  const violations: LayerBoundaryViolation[] = [];
  for (const match of source.matchAll(IMPORT_SPECIFIER_RE)) {
    const specifier = match[1] ?? match[2];
    if (specifier === undefined) continue;
    for (const prefix of forbiddenPrefixes) {
      if (specifier === prefix || specifier.startsWith(`${prefix}/`)) {
        violations.push({
          file,
          specifier,
          reason: `Forbidden import '${specifier}' violates layer boundary prefix '${prefix}'`,
        });
      }
    }
  }
  return violations;
}
