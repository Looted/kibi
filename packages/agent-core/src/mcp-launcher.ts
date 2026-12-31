/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import fs from "node:fs";
import path from "node:path";
import {
  findRepositoryMarker,
  mainCheckoutOfWorktree,
} from "./version-control.js";
import { resolveKibiWorkspace } from "./workspace-optin.js";

export type McpBinarySource = "project_package" | "monorepo_package";

export interface McpLaunchPlan {
  readonly workspaceRoot: string;
  /** Always the running Node executable, so no shell or `.cmd` shim is needed. */
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
  readonly source: McpBinarySource;
  /** Variables to merge over the host's environment, not to replace it with. */
  readonly extraEnv: Readonly<Record<string, string>>;
}

// `kibi-mcp` is the package's name from before the move to the @getkibi scope.
const MCP_PACKAGES = ["@getkibi/mcp", "kibi-mcp"];

type Manifest = { name?: unknown; bin?: unknown };

function readManifest(packageDir: string): Manifest | undefined {
  let manifest: Manifest | undefined;
  try {
    manifest = JSON.parse(
      fs.readFileSync(path.join(packageDir, "package.json"), "utf8"),
    ) as Manifest;
  } catch {
    // No readable manifest: not an installed package.
  }
  return manifest;
}

/** The script a package declares as its `kibi-mcp` bin, when it exists. */
function declaredBin(packageDir: string, manifest: Manifest): string | null {
  const bin =
    typeof manifest.bin === "string"
      ? manifest.bin
      : (manifest.bin as Record<string, unknown> | undefined)?.["kibi-mcp"];
  if (typeof bin !== "string") return null;
  const script = path.resolve(packageDir, bin);
  return fs.existsSync(script) ? script : null;
}

type LocalBin = {
  readonly binPath: string;
  readonly source: McpBinarySource;
};

/**
 * The installed package's bin in `directory`'s own `node_modules`: undefined
 * when neither package is there, null when one is but declares no script.
 */
function installedBin(directory: string): LocalBin | null | undefined {
  for (const name of MCP_PACKAGES) {
    const packageDir = path.join(directory, "node_modules", name);
    const manifest = readManifest(packageDir);
    if (manifest) {
      const binPath = declaredBin(packageDir, manifest);
      return binPath ? { binPath, source: "project_package" } : null;
    }
  }
  return undefined;
}

/**
 * The installation from `root` up to the checkout's top directory: undefined
 * when the checkout holds none, null when the one it holds cannot run.
 */
function checkoutBin(root: string, top: string): LocalBin | null | undefined {
  for (let current = root; ; current = path.dirname(current)) {
    const installed = installedBin(current);
    if (installed !== undefined) return installed;
    if (current === top) break;
  }
  const packageDir = path.join(root, "packages", "mcp");
  const manifest = readManifest(packageDir);
  if (manifest?.name !== "@getkibi/mcp") return undefined;
  const binPath = declaredBin(packageDir, manifest);
  return binPath ? { binPath, source: "monorepo_package" } : null;
}

/**
 * The `kibi-mcp` script of the project's own installation: the nearest
 * `node_modules` package from the workspace up to its Git root (only the
 * workspace's where there is no Git), else Kibi's own `packages/mcp` in a
 * checkout of Kibi. A linked worktree that has neither runs the main
 * checkout's, looked for in the same way. Global and enclosing installations
 * are never used.
 */
export function findLocalKibiMcpBin(
  workspaceRoot: string,
  env: NodeJS.ProcessEnv = process.env,
): LocalBin | null {
  const root = path.resolve(workspaceRoot);
  const marker = findRepositoryMarker(root, env);
  const top = marker === null ? root : path.dirname(marker);
  const own = checkoutBin(root, top);
  // rationale: without a marker the worktree read finds nothing either
  // Stryker disable next-line ConditionalExpression
  if (own !== undefined || marker === null) return own ?? null;
  const main = mainCheckoutOfWorktree(marker);
  if (main === null) return null;
  return checkoutBin(path.join(main, path.relative(top, root)), main) ?? null;
}

/**
 * How to start the project-local `@getkibi/mcp` stdio server, or null when the
 * workspace has not adopted Kibi or holds no installation of it.
 */
export function resolveMcpLaunchPlan(
  startDir?: string,
  env: NodeJS.ProcessEnv = process.env,
): McpLaunchPlan | null {
  const { root, optedIn } = resolveKibiWorkspace(startDir, env);
  const local = optedIn ? findLocalKibiMcpBin(root, env) : null;
  if (local === null) return null;
  return {
    workspaceRoot: root,
    command: process.execPath,
    args: [local.binPath],
    cwd: root,
    source: local.source,
    // Attach without pinning: KIBI_WORKSPACE would turn off per-call
    // workspace routing and answer worktree calls from this checkout.
    extraEnv: { KIBI_MCP_ATTACH_ROOT: root },
  };
}
