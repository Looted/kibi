---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"@getkibi/plugin-sdk": patch
"@getkibi/plugin-builtin": patch
"@getkibi/plugin-jev": patch
"@getkibi/plugin-local-semantic": patch
"@getkibi/plugin-search-hints": patch
"@getkibi/plugin-treesitter": patch
"@getkibi/plugin-ui": patch
"kibi-antigravity": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-zcode": patch
"kibi-vibe": patch
---

<!-- release: internal -->

**One TypeScript baseline and one `tsc -b` project graph.** The repository's `tsconfig*.json` files extend `tsconfig.base.json` and are reached from the root `tsconfig.json` references, so `bun run typecheck` is a single incremental `tsc -b`. <!-- test: scripts/tests/tsconfig-contract.test.ts::workspace package tsconfigs are composite and root tsconfig.json#references reaches all project configs for tsc -b -->

- The baseline turns on `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitReturns`, `noFallthroughCasesInSwitch`, `noImplicitOverride`, `noPropertyAccessFromIndexSignature` and `verbatimModuleSyntax`. Configurations still relax some of these: `noPropertyAccessFromIndexSignature` stays on in `runtime`, `plugin-jev`, `plugin-local-semantic`, `plugin-search-hints`, `plugin-treesitter` and `plugin-ui`, and most test configurations and the scripts configuration also turn off `exactOptionalPropertyTypes` and `noUncheckedIndexedAccess`. Biome's `useLiteralKeys` is off in the sources of those six packages.
- The type check covers what the configurations include. End-to-end `*.e2e.ts` files, `test/host-matrix` and package build scripts are outside it.
- Incremental build info lives in each project's output folder and is left out of the published tarball, so removing `dist/` makes the next `tsc -b` emit it again. <!-- test: scripts/tests/tsconfig-contract.test.ts::tsc -b emits again after dist/ is removed -->
- Published packages carry no `.d.ts.map` files, and `@getkibi/mcp` now ships `.d.ts` files.
- Imports that no code used are removed, so `verbatimModuleSyntax` keeps none of them in the emitted JavaScript. <!-- test: scripts/tests/tsconfig-contract.test.ts::package sources emit the same JavaScript without verbatimModuleSyntax -->
- The `kibi-vibe` tarball leaves out the type-check-only `bin/hooks/kibi-guard.d.mts`.
- `packages/vibe` no longer turns off `noImplicitAny`, `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes`, and `packages/cli` and `packages/mcp` exclude `src/**/*.test.ts` instead of every file with `test` in its name.
