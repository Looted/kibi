---
"kibi-vscode": patch
---

<!-- release: fix -->

**Modernized `kibi-vscode` activation, journaled branch watchers, multi-language traceability, and `browseLinkedEntities` arguments.** The VS Code extension now activates only in Kibi workspaces (`workspaceContains:.kb/manifest.json`), watches `.kb/branches/*/CURRENT` and `.kb/symbol-coordinates.yaml`, serves CodeLens/Hover/CodeActions across all Kibi-supported languages, passes structured relationship objects from `KibiCodeActionProvider`, and resolves `master` without falling back to `develop`.

- Replaced `onStartupFinished` with `workspaceContains:.kb/manifest.json` in `packages/vscode/package.json` and expanded `SOURCE_SELECTOR` in `packages/vscode/src/activation/traceability.ts` to cover TSX, JSX, Python, Go, Rust, Java, C#, PHP, C/C++, Shell, Ruby, HCL, and Prolog. <!-- test: packages/vscode/tests/slice13-modernization.test.ts::gates activation on workspaceContains:.kb/manifest.json instead of onStartupFinished -->
- Updated `treeView.ts` and `codeLensProvider.ts` to watch `.kb/branches/*/CURRENT` and `.kb/symbol-coordinates.yaml`, fixed `codeActionProvider.ts` to pass structured `{ type, from, to }` relationships, removed the hardcoded `master -> develop` fallback in `treeProvider.ts`, and added monorepo `packages/mcp/bin/kibi-mcp` resolution in `activation/mcp.ts`. <!-- test: packages/vscode/tests/slice13-modernization.test.ts::watches journaled .kb/branches/*/CURRENT and symbol-coordinates.yaml in treeView and codeLensProvider -->
