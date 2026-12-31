/*
 * Tree view registration utilities for Kibi VS Code extension
 */
import * as vscode from "vscode";
import { KIBI_REFRESH_TREE_COMMAND, KIBI_VIEW_ID } from "../extensionIds";
import { debounce } from "../shared/debounce";
import {
  CANONICAL_ENTITY_PATHS,
  KibiTreeDataProvider,
  RELATIONSHIPS_DIR,
} from "../treeProvider";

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

  // Refresh on what the tree reads (entity documents, relationship records and
  // the symbol files),
  // and on a branch store's head pointer, which moves with each KB write.
  const watched = [
    "branches/*/CURRENT",
    "symbols.yaml",
    "symbol-coordinates.yaml",
    ...Object.values(CANONICAL_ENTITY_PATHS).map(
      (dir) => `${dir.slice(".kb/".length)}/*.md`,
    ),
    `${RELATIONSHIPS_DIR.slice(".kb/".length)}/*.yaml`,
  ];
  const watcher = vscode.workspace.createFileSystemWatcher(
    new vscode.RelativePattern(
      workspaceFolderUri,
      `.kb/{${watched.join(",")}}`,
    ),
  );
  // One KB write or checkout touches many files: refresh once per burst.
  const refresh = debounce(() => treeDataProvider.refresh(), 500);
  watcher.onDidChange(refresh);
  watcher.onDidCreate(refresh);
  watcher.onDidDelete(refresh);
  context.subscriptions.push({ dispose: refresh.cancel });

  return {
    treeDataProvider,
    treeView,
    refreshCommand,
    watcher,
  };
}
