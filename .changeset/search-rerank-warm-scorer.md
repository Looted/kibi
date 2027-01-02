---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/plugin-search-rerank": patch
"@getkibi/runtime": patch
---

<!-- release: performance, highlight -->

**CLI searches no longer load the reranking model each time.** With the engine running, a `kibi search` took a median 4.1 s instead of 5.2 s when it loaded the model itself (40 searches of Kibi's own knowledge base each way, 4 CPU cores). The engine now holds the model, about 0.6 GB of memory, until ten minutes after the last search. Nothing needs to be configured.

The engine that already runs for a workspace and branch keeps the reranking model loaded for CLI, hook and MCP searches, in a child process of its own, so that scoring does not delay the engine's other requests and a crash in the native runtime fails only the batch being scored. <!-- test: packages/cli/tests/engine-score.test.ts::stays up when the scorer's process crashes -->
Batches are scored one at a time.
A search scores in its own process when there is no engine, when the engine is of another version or has another plugin build, or when it does not score the batch within five seconds.
<!-- test: packages/cli/tests/engine-score-daemon.test.ts::is what the bundled reranker of a workspace's registry asks first -->
