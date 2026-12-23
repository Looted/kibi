---
"@getkibi/cli": patch
---

<!-- release: performance -->
**Faster warm `kb_search` execution.** `kb_search` now overlaps its Prolog freshness check with corpus index preparation and memoizes per-file existence checks, cutting cold-process search execution from 2,268 ms to 1,458 ms (36% faster, measured on Kibi's 12,945-entity repository KB).

In `executeSearch`, `inspectQueryFreshness` and `searchDecisions` now run concurrently via `Promise.all` (starting `inspectQueryFreshness` first so its Prolog IPC request executes in the engine daemon while JavaScript builds the retrieval index). In `prepare`, `existsSync` results are memoized per file path (reducing `existsSync` calls on Kibi's KB from 904 to 499). Also raises `repo-search-thresholds.json` `maxP50Ms` / `maxP95Ms` to 3000 / 3600 ms with maintainer approval to absorb GitHub-hosted runner CPU variance.
