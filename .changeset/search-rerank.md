---
"@getkibi/plugin-search-rerank": minor
"@getkibi/plugin-sdk": minor
"@getkibi/cli": minor
"@getkibi/agent-core": minor
"@getkibi/runtime": patch
---

<!-- release: new, highlight -->

**Search reorders its leading cards with a cross-encoder.** Where a native ONNX runtime is available, `kb_search` downloads a small reranking model in the background on its first search and then uses it to reorder the ten leading decision cards. Until the model is there, and wherever it cannot run, search ranks as before; `KIBI_SEARCH_RERANK=0` turns it off. An answer can also carry an advisory confidence label: `governing`, `weak` or `no rule found`. <!-- test: packages/cli/tests/search-rerank.test.ts::an unavailable or unloadable reranker leaves the answer as it was -->

Technical summary: new `kibi.search-rerank.v1` capability in the plugin SDK and a bundled `@getkibi/plugin-search-rerank`, asked only when a meaning ranking was fused. The model (mixedbread-ai/mxbai-rerank-xsmall-v1, int8, about 96 MB with its tokenizer) is pinned to one revision, verified by SHA-256 and cached per user. `kibi doctor` reports the reranker's state.
