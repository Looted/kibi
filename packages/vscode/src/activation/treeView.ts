/*
 * Tree view registration utilities for Kibi VS Code extension
 */
import * as vscode from "vscode";
import { KIBI_REFRESH_TREE_COMMAND, KIBI_VIEW_ID } from "../extensionIds";
import { KibiTreeDataProvider } from "../treeProvider";

export interface TreeViewRegistrationResult {
  treeDataProvider: KibiTreeDataProvider;
  treeView: vscode.TreeView<unknown>;
  refreshCommand: vscode.Disposable;
  watcher: vscode.FileSystemWatcher;
}

/**
 * Registers the Kibi tree view with file system watcher for auto-refresh.
 */
export function registerTreeView(
  context: vscode.ExtensionContext,
  output: vscode.OutputChannel,
  workspaceRoot: string,
  workspaceFolderUri: vscode.Uri,
): TreeViewRegistrationResult {
  const treeDataProvider = new KibiTreeDataProvider(workspaceRoot, output);

  const treeView = vscode.window.createTreeView(KIBI_VIEW_ID, {
    treeDataProvider: treeDataProvider,
    showCollapseAll: true,
  });
  output.appendLine(`Tree view registered: ${KIBI_VIEW_ID}`);

  const refreshCommand = vscode.commands.registerCommand(
    KIBI_REFRESH_TREE_COMMAND,
    () => {
      treeDataProvider.refresh();
    },
  );

  // Watch journaled branch heads, symbol coordinates, and legacy RDF files for auto-refresh
  const watcher = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(
      workspaceFolderUri,
      ".kb/{branches/*/CURRENT,branches/**/kb.rdf,symbols.yaml,symbol-coordinates.yaml}",
    ),
  );
  watcher.onDidChange(() => treeDataProvider.refresh());
  watcher.onDidCreate(() => treeDataProvider.refresh());
  watcher.onDidDelete(() => treeDataProvider.refresh());

  return {
    treeDataProvider,
    treeView,
    refreshCommand,
    watcher,
  };
}
