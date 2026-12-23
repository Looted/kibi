---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/plugin-treesitter": patch
---

<!-- release: fix -->

**TypeScript directory-barrel proof loading, oversized Tree-sitter refusals, MCP schema parity, and detached-HEAD proof dry runs.** Proof code evaluators running under Node.js 22 and 24 now resolve relative TypeScript directory barrels (`./dir` -> `./dir/index.ts`) alongside `.js`-to-`.ts` imports, oversized Tree-sitter inputs satisfy the `kibi.symbol-extractor.v2` failure contract, MCP `kb_check` preserves cancellation and indexed engine ports, and `kibi proof compact --dry-run` works on detached HEAD checkouts.

- `TS_RESOLVE_HOOKS` now retries `ERR_UNSUPPORTED_DIR_IMPORT` as well as `ERR_MODULE_NOT_FOUND`, so Node `--experimental-strip-types` evaluators load relative directory barrels. As in TypeScript, `./limits` loads `limits.ts` before `limits/index.ts`, while `.`, `..` and a specifier ending in `/` load the directory index. <!-- test: packages/cli/tests/consumer/phase1-loader-mcp-and-plugin-contracts.test.ts::evaluates a TypeScript module importing a directory barrel under Node strip-types -->
- `@getkibi/plugin-treesitter` refuses inputs over `1,048,576` UTF-16 code units or `2,097,152` UTF-8 bytes with `TREESITTER_INPUT_LIMIT` and empty `uncoveredRanges`, enforces queue-wait deadlines before worker acquisition, drains queued waiters when worker respawn fails, and adds `TreeSitterWorkerPool.dispose()`, after which requests fail with a "worker pool was disposed" diagnostic. <!-- test: packages/cli/tests/consumer/phase1-loader-mcp-and-plugin-contracts.test.ts::refuses oversized Tree-sitter input with TREESITTER_INPUT_LIMIT while CLI check stays clean -->
- `jsonSchemaToZod` now enforces exact single-branch matching for typeless `oneOf` schemas and advertises typed `additionalProperties` object maps in the `tools/list` schemas instead of unconstrained objects (tool arguments were already checked against the full contract, so accepted inputs do not change), while `handleKbCheck` delegates context construction to `createDiscoveryContext`.
- MCP `tools/list` now shows `kb_ingest_proof.artifact` as a one-line summary instead of the full proof-run schema (the argument is still checked against the full schema), and the `kb_query.type` description no longer repeats the list of values that its `enum` already publishes.
- `kibi proof compact`, `kibi proof migrate-legacy`, and `kibi proof prune` now declare valid `"kb-write"` effects (and `"kb-read"` for `kibi proof compact --dry-run`) so detached HEAD checkouts allow dry-run compaction while `kibi proof prune` refuses detached writes. <!-- test: packages/cli/tests/consumer/phase1-loader-mcp-and-plugin-contracts.test.ts::allows proof compact dry-run on detached HEAD while proof prune refuses detached writes -->
- `ensureBranchStoreCompiled` threads an explicit `log` output sink through `syncCommand` and `refreshManifestCoordinates` instead of mutating `console.log` and `console.info` across `await` boundaries, so an MCP server's other output is not redirected while a first-use compile is running.
