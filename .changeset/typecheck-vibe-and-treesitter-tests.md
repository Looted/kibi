---
"@getkibi/plugin-treesitter": patch
---

<!-- release: internal -->

**Strict TypeScript checking for Vibe and Tree-sitter test suites.** All `kibi-vibe` and `@getkibi/plugin-treesitter` test suites are now authored in strict erasable TypeScript and checked by `tsc -b`. <!-- test: scripts/tests/tsconfig-contract.test.ts::repository tsconfig strictness and project-references contract > vibe and plugin-treesitter test suites are authored as strict .test.ts files with zero untyped .test.js or .test.mjs leftovers -->

Migrates `packages/vibe/tests/*.test.mjs` and `packages/plugin-treesitter/tests/*.test.js` to `.test.ts` under `packages/vibe/tsconfig.json` and `tsconfig.plugin-tests.json`, updates the Tree-sitter Stryker lane to run the `.test.ts` files with the Bun runner, and updates `npm test` and the proof steps to run them on Node with `--experimental-strip-types`, which needs Node 22.6 or newer. It also enforces zero untyped `.test.js` / `.test.mjs` regressions in those suites. <!-- test: scripts/tests/mutation-workflow-contract.test.ts::tree-sitter reader mutation contract > every mutation-*.test.ts of the plugin is registered -->
