/*
 * Kibi — repo-local, per-branch, queryable long-term memory for software projects
 * Copyright (C) 2026 Piotr Franczyk
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 *
 * This program is distributed in the hope that it will be useful,
 * but WITHOUT ANY WARRANTY; without even the implied warranty of
 * MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE.  See the
 * GNU Affero General Public License for more details.
 *
 * You should have received a copy of the GNU Affero General Public License
 * along with this program.  If not, see <https://www.gnu.org/licenses/>.
 */
import { newerKbSchemaRefusal } from "@getkibi/agent-core/kb-schema";
import * as vscode from "vscode";
import {
  getWorkspaceFolderUri,
  registerContextOnOpen,
  registerMcpServerProvider,
  registerNavigationCommands,
  registerSignoff,
  registerTraceability,
  registerTreeView,
  resolveWorkspaceRoot,
  validateMcpServerPath,
} from "./activation";
// Flag to ensure workspace features are initialized exactly once (idempotency)
let workspaceFeaturesInitialized = false;

export function _resetWorkspaceFeaturesForTests(): void {
  workspaceFeaturesInitialized = false;
}

/**
 * Shared helper to initialize all workspace-dependent features.
 * Called either immediately during activation or deferred via workspace folder change listener.
 */
function initializeWorkspaceFeatures(
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel,
  workspaceRoot: string,
): void {
  // A KB a newer Kibi wrote would be misread by this build: show the upgrade
  // message and register nothing that reads it (tree, lenses, MCP server).
  const refusal = newerKbSchemaRefusal(workspaceRoot);
  if (refusal !== null) {
    output.appendLine(refusal.message);
    void vscode.window.showWarningMessage(refusal.message);
    return;
  }

  // Idempotency: ensure features are initialized exactly once
  if (workspaceFeaturesInitialized) {
    output.appendLine(
      "Workspace features already initialized. Skipping duplicate initialization.",
    );
    return;
  }
  workspaceFeaturesInitialized = true;

  const workspaceFolderUri = getWorkspaceFolderUri(workspaceRoot);

  // Keep validateMcpServerPath non-blocking - it logs warnings but doesn't fail activation
  validateMcpServerPath(output, workspaceRoot);

  const mcpProviderRegistration = registerMcpServerProvider(
    output,
    workspaceRoot,
  );

  const treeViewResult = registerTreeView(
    context,
    output,
    workspaceRoot,
    workspaceFolderUri,
  );

  // Register tree view

  const navigationCommands = registerNavigationCommands(
    output,
    treeViewResult.treeDataProvider,
  );

  const traceabilityResult = registerTraceability(
    context,
    output,
    workspaceRoot,
    treeViewResult.treeDataProvider,
  );

  registerContextOnOpen(context, output, workspaceRoot);
  registerSignoff(context, output, workspaceRoot);

  // Traceability parts that failed to initialize have no registration.
  const traceabilityRegistrations = [
    traceabilityResult.browseLinkedEntitiesCommand,
    traceabilityResult.codeActionRegistration,
    traceabilityResult.codeLensRegistration,
    traceabilityResult.hoverRegistration,
  ].filter((registration) => registration !== undefined);

  context.subscriptions.push(
    treeViewResult.watcher,
    treeViewResult.treeView,
    treeViewResult.refreshCommand,
    navigationCommands.openEntityCommand,
    navigationCommands.openEntityByIdCommand,
    navigationCommands.openTreeItemSourceCommand,
    navigationCommands.focusKnowledgeBaseCommand,
    ...traceabilityRegistrations,
    ...(mcpProviderRegistration ? [mcpProviderRegistration] : []),
  );

  output.appendLine("Kibi extension activation complete.");
}

export function activate(context: vscode.ExtensionContext) {
  const output = vscode.window.createOutputChannel("Kibi");
  output.appendLine("Activating Kibi extension...");
  context.subscriptions.push(output);

  const workspaceRoot = resolveWorkspaceRoot(output);
  if (!workspaceRoot) {
    // Workspace not available at activation time.
    // Register a listener to initialize features when a workspace becomes available.
    output.appendLine(
      "Workspace folder not available. Deferring activation until workspace opens...",
    );
    const workspaceFolderChangeListener =
      vscode.workspace.onDidChangeWorkspaceFolders(() => {
        const newWorkspaceRoot = resolveWorkspaceRoot(output);
        if (newWorkspaceRoot) {
          // Workspace is now available - initialize features
          initializeWorkspaceFeatures(context, output, newWorkspaceRoot);
        }
      });
    context.subscriptions.push(workspaceFolderChangeListener);
    return;
  }

  // Workspace is immediately available - initialize features now
  initializeWorkspaceFeatures(context, output, workspaceRoot);
}

export function deactivate() {}
