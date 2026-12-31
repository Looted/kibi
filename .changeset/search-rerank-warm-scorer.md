---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/plugin-search-rerank": patch
"@getkibi/runtime": patch
---

<!-- release: performance, highlight -->

**CLI searches no longer load the reranking model each time.** With the engine running, a `kibi search` took a median 5.3 s instead of 6.3 s (40 searches of Kibi's own knowledge base, 4 CPU cores),. Nothing needs to be configured.

The engine that already runs for a workspace and branch keeps the reranking model loaded for CLI, hook and MCP searches. A search scores in its own process when there is no engine, when the engine is of another version or has another plugin build, or when it does not answer within five seconds.
<!-- test: packages/cli/tests/engine-score.test.ts::is what the bundled reranker of a workspace's registry asks first -->
