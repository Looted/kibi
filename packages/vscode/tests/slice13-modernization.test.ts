import { describe, expect, test } from "bun:test";
import fs from "node:fs";
import path from "node:path";

const VSCODE_ROOT = path.resolve(import.meta.dir, "..");

describe("kibi-vscode Slice 13 modernization contracts", () => {
  test("gates activation on workspaceContains:.kb/manifest.json instead of onStartupFinished", () => {
    const pkg = JSON.parse(
      fs.readFileSync(path.join(VSCODE_ROOT, "package.json"), "utf8"),
    ) as { activationEvents: string[] };
    expect(pkg.activationEvents).toContain(
      "workspaceContains:.kb/manifest.json",
    );
    expect(pkg.activationEvents).not.toContain("onStartupFinished");
  });

  test("registers traceability providers for TSX, JSX, Python, Go, Rust, Java, C#, Prolog, and more", () => {
    const source = fs.readFileSync(
      path.join(VSCODE_ROOT, "src/activation/traceability.ts"),
      "utf8",
    );
    for (const lang of [
      "typescript",
      "typescriptreact",
      "javascript",
      "javascriptreact",
      "python",
      "go",
      "rust",
      "java",
      "csharp",
      "prolog",
    ]) {
      expect(source).toContain(`language: "${lang}"`);
    }
  });

  test("watches journaled .kb/branches/*/CURRENT and symbol-coordinates.yaml in treeView and codeLensProvider", () => {
    const treeViewSrc = fs.readFileSync(
      path.join(VSCODE_ROOT, "src/activation/treeView.ts"),
      "utf8",
    );
    const codeLensSrc = fs.readFileSync(
      path.join(VSCODE_ROOT, "src/codeLensProvider.ts"),
      "utf8",
    );
    expect(treeViewSrc).toContain("branches/*/CURRENT");
    expect(treeViewSrc).toContain("symbol-coordinates.yaml");
    expect(codeLensSrc).toContain("branches/*/CURRENT");
  });
});
