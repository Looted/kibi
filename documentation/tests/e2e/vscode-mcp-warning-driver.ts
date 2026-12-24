/*
 * Activates the built VS Code extension in one workspace and prints the
 * warnings it showed, as a JSON array. Used by
 * vscode-extension-lifecycle.e2e.ts.
 *
 * Only the workspace's own kibi-mcp files exist for the extension, so a server
 * installed on this machine cannot change the outcome.
 */
import { mock } from "bun:test";
import { createRequire } from "node:module";
import { basename, sep } from "node:path";
import {
  getVscodeMockModule,
  resetVscodeMock,
} from "../../../packages/vscode/tests/shared/vscode-mock";

const require = createRequire(import.meta.url);
const [workspaceRoot = "", distPath = ""] = process.argv.slice(2);
if (!workspaceRoot || !distPath) {
  console.error("usage: vscode-mcp-warning-driver.ts <workspaceRoot> <dist>");
  process.exit(2);
}

const fs = require("node:fs") as { existsSync: (path: string) => boolean };
const existsSync = fs.existsSync;
fs.existsSync = (path) =>
  (!basename(String(path)).startsWith("kibi-mcp") ||
    String(path).startsWith(`${workspaceRoot}${sep}`)) &&
  existsSync(path);

resetVscodeMock();
mock.module("vscode", () => getVscodeMockModule());
const vscode = getVscodeMockModule();

const warnings: string[] = [];
(vscode.window as unknown as Record<string, unknown>).showWarningMessage = mock(
  async (message: string) => {
    warnings.push(message);
    return undefined;
  },
);
Object.assign(vscode.workspace as Record<string, unknown>, {
  workspaceFolders: [
    { uri: { fsPath: workspaceRoot, path: workspaceRoot, scheme: "file" } },
  ],
});

(require(distPath) as { activate: (context: unknown) => void }).activate({
  subscriptions: [],
});
console.log(JSON.stringify(warnings));
process.exit(0);
