---
"@getkibi/core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**Faster checks, engine framing, and Markdown body search.** `kb_check` supersession cycle analysis runs 782x faster on a 400-node chain (1,948.76 ms to 2.49 ms), authored-KB check rules run 48% faster across Kibi's 12,948-entity KB (1,230.68 ms to 638.10 ms), 8 MiB chunked engine socket frames decode 131x faster (1,176.79 ms to 8.94 ms), and engine socket path resolution runs 7.3x faster (19.00 ms to 2.60 ms per 500 calls).

- Replace quadratic `supersession_cycles/2` BFS reachability in `checks.pl` with $O((V + E) \log V)$ Tarjan strongly connected components and `assoc`-backed reachability while preserving identical findings. <!-- test: packages/cli/tests/prolog/slice5-cache-framing-and-snapshot.test.ts::indexes Markdown body tokens without leaking search_tokens and matches baseline check findings -->
- Bound `PrologProcess` and `EngineDaemon` query caches by entry count and byte size, preserve cached answers across `PrologProcess.queryRead` read-only calls while invalidating on non-cacheable `query` and `kb_log_*` mutations, memoize validated `runtimeDirectory()` lookups, and accumulate engine socket frames in $O(N)$ without per-chunk buffer copies. <!-- test: packages/cli/tests/prolog/slice5-cache-framing-and-snapshot.test.ts::indexes Markdown body tokens without leaking search_tokens and matches baseline check findings -->
- Share one call-scoped `AuthoredKbSnapshot` across `kb_check` authored-KB collectors, share call-scoped workspace snapshots per `kb_apply_plan` bootstrap checkpoint, memoize `kibi sync` file/manifest hashes, index Markdown body search tokens during `kibi sync` without exposing internal `search_tokens` properties, and validate `SearchTokenCache` entries by file `stat` metadata before reading Markdown bodies. <!-- test: packages/cli/tests/prolog/slice5-cache-framing-and-snapshot.test.ts::indexes Markdown body tokens without leaking search_tokens and matches baseline check findings -->
