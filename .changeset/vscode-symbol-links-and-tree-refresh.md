---
"kibi-vscode": patch
---

<!-- release: fix -->

**The VS Code extension shows a symbol's links again and stays quiet outside Kibi projects.** "Browse linked entities", the Code Lens and the tree read the typed `relationships` that `.kb/symbols.yaml` records, where they read only the older `links` list before. <!-- test: packages/vscode/tests/editor-traceability.test.ts::Browse linked entities lists a symbol's related entities -->

- The extension activates on startup only in a workspace folder that has `.kb/manifest.json`. <!-- test: packages/vscode/tests/editor-traceability.test.ts::a workspace without a KB manifest does not activate on startup -->
- CodeLens, hovers and code actions cover every language Kibi extracts symbols from, Terraform and HCL included. <!-- test: packages/vscode/tests/editor-traceability.test.ts::the providers serve every language Kibi extracts symbols from -->
- The tree refreshes when an entity document, a symbol file or a branch store's `CURRENT` pointer changes, once for a burst of changes. <!-- test: packages/vscode/tests/editor-traceability.test.ts::an edited requirement document shows after its change event -->
- A request made while the tree is loading waits for that load instead of showing empty groups, and a change during a load shows the newest data. <!-- test: packages/vscode/tests/editor-traceability.test.ts::calls during a load share it and see all of it -->
- The tree no longer looks for a branch-named `kb.rdf` file, which no current KB writes.
- In a Kibi source checkout, the MCP server is also found at `packages/mcp/bin/kibi-mcp`, only when the workspace has a KB manifest, and activation no longer warns that no server was found when that one, or a project-local one, exists. <!-- test: packages/vscode/tests/editor-traceability.test.ts::runs only for a workspace with a KB manifest -->
