---
"kibi-vscode": patch
---

<!-- release: fix -->

**The VS Code Kibi tree shows facts and the links under `.kb/relationships`.** Facts have their own group, and entities expand to what the relationship files link them to. <!-- test: packages/vscode/tests/tree-provider.mutation.test.ts::link entities that name each other in no frontmatter -->
