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
import { resolveKibiWorkspace } from "./workspace-optin.js";

export type McpBinarySource =
  | "node_modules_bin"
  | "monorepo_bin"
  | "npx_no_install";

export interface McpLaunchPlan {
  readonly workspaceRoot: string;
  readonly optedIn: boolean;
  readonly command: string;
  readonly args: readonly string[];
  readonly source: McpBinarySource;
  readonly env: Readonly<Record<string, string>>;
}

/**
 * Locate the project-local `kibi-mcp` binary without invoking global installs.
 */
export function findLocalKibiMcpBin(
  workspaceRoot: string,
): { readonly binPath: string; readonly source: Exclude<McpBinarySource, "npx_no_install"> } | null {
  const root = path.resolve(workspaceRoot);
  const binName = process.platform === "win32" ? "kibi-mcp.cmd" : "kibi-mcp";
  const nodeModulesBin = path.join(root, "node_modules", ".bin", binName);
  if (fs.existsSync(nodeModulesBin)) {
    return { binPath: nodeModulesBin, source: "node_modules_bin" };
  }
  const monorepoBin = path.join(root, "packages", "mcp", "bin", "kibi-mcp");
  if (fs.existsSync(monorepoBin)) {
    return { binPath: monorepoBin, source: "monorepo_bin" };
  }
  return null;
}

/**
 * Build a typed, deterministic launch plan for starting the project-local
 * `@getkibi/mcp` stdio server from any host adapter or editor extension.
 */
export function resolveMcpLaunchPlan(
  startDir?: string,
  env: NodeJS.ProcessEnv = process.env,
): McpLaunchPlan {
  const { root, optedIn } = resolveKibiWorkspace(startDir, env);
  const local = findLocalKibiMcpBin(root);
  const launchEnv: Record<string, string> = {
    KIBI_WORKSPACE: root,
  };
  if (env.KIBI_TELEMETRY_INTERNAL) {
    launchEnv.KIBI_TELEMETRY_INTERNAL = env.KIBI_TELEMETRY_INTERNAL;
  }

  if (local !== null) {
    const isJsEntry = local.source === "monorepo_bin";
    return {
      workspaceRoot: root,
      optedIn,
      command: isJsEntry ? process.execPath : local.binPath,
      args: isJsEntry ? [local.binPath] : [],
      source: local.source,
      env: launchEnv,
    };
  }

  return {
    workspaceRoot: root,
    optedIn,
    command: process.platform === "win32" ? "npx.cmd" : "npx",
    args: ["--no-install", "kibi-mcp"],
    source: "npx_no_install",
    env: launchEnv,
  };
}
