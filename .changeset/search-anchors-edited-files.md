---
"@getkibi/plugin-search-rerank": minor
"@getkibi/plugin-sdk": minor
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**The search confidence label also reads the files you are editing.** A requirement implemented in a file with uncommitted changes raises a label as a named file does, so you no longer have to name the file.

- Staged, unstaged and new files count; files Git ignores and the knowledge base's own do not. <!-- test: packages/cli/tests/edited-files.test.ts::names the workspace's uncommitted edits from its own root -->
- A search in a clean tree, or outside a Git work tree, has no edited files. <!-- test: packages/cli/tests/edited-files.test.ts::is empty in a clean tree and outside Git -->
- At most 200 files count, staged ones first. <!-- test: packages/cli/tests/edited-files.test.ts::keeps at most the cap, tracked edits first -->
- An edited file with no linked requirement never lowers a label. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::anchors on edited files beside the named ones, only raising -->
- The cards and their order are the same with and without edits. <!-- test: packages/cli/tests/search-rerank-route.test.ts::hands the provider the files with uncommitted edits -->

Technical summary: `SearchRerankInput` adds the optional `editedPaths()`.
