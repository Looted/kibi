---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/plugin-treesitter": patch
---

<!-- release: fix -->

**TypeScript directory-barrel proof loading, oversized Tree-sitter refusals, MCP schema parity, and detached-HEAD proof dry runs.** Proof code evaluators running under Node.js 22 and 24 now resolve relative TypeScript directory barrels (`./dir` -> `./dir/index.ts`) alongside `.js`-to-`.ts` imports, oversized Tree-sitter inputs satisfy the `kibi.symbol-extractor.v2` failure contract, MCP `kb_check` preserves cancellation and indexed engine ports, and `kibi proof compact --dry-run` works on detached HEAD checkouts without mutating global `console` streams during auto-compile.

- `TS_RESOLVE_HOOKS` now retries `ERR_UNSUPPORTED_DIR_IMPORT` as well as `ERR_MODULE_NOT_FOUND` (stripping trailing slashes before probing TypeScript suffixes) so Node `--experimental-strip-types` evaluators load relative directory barrels.
- `@getkibi/plugin-treesitter` refuses inputs over `1,048,576` UTF-16 code units or `2,097,152` UTF-8 bytes with `TREESITTER_INPUT_LIMIT` and empty `uncoveredRanges`, enforces queue-wait deadlines before worker acquisition, drains queued waiters when worker respawn fails, and adds `TreeSitterWorkerPool.dispose()`. <!-- test: packages/cli/tests/consumer/phase1-loader-mcp-and-plugin-contracts.test.ts::refuses oversized Tree-sitter input with TREESITTER_INPUT_LIMIT while CLI check stays clean -->
- `jsonSchemaToZod` now enforces exact single-branch matching for typeless `oneOf` schemas and validates typed `additionalProperties` object maps instead of falling back to unconstrained objects, while `handleKbCheck` delegates context construction to `createDiscoveryContext`.
- `kibi proof compact`, `kibi proof migrate-legacy`, and `kibi proof prune` now declare valid `"kb-write"` effects (and `"kb-read"` for `kibi proof compact --dry-run`) so detached HEAD checkouts allow dry-run compaction while `kibi proof prune` refuses detached writes. <!-- test: packages/cli/tests/consumer/phase1-loader-mcp-and-plugin-contracts.test.ts::allows proof compact dry-run on detached HEAD while proof prune refuses detached writes -->
- `ensureBranchStoreCompiled` threads an explicit `log` output sink through `syncCommand` and `refreshManifestCoordinates` instead of mutating `console.log` and `console.info` across `await` boundaries.
