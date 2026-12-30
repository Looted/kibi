---
"@getkibi/plugin-search-rerank": minor
"@getkibi/plugin-sdk": minor
"@getkibi/cli": minor
"@getkibi/agent-core": minor
"@getkibi/runtime": patch
---

<!-- release: new, highlight -->

**Search reorders its leading cards with a cross-encoder.** On its first search `kb_search` downloads a small reranking model and the ONNX runtime that runs it, in the background, and then uses them to reorder the ten leading decision cards. An install of Kibi carries neither. Until both are there, and wherever it cannot run, search ranks as before; `KIBI_SEARCH_RERANK=0` turns it off. An answer can also carry an advisory confidence label: `governing`, `weak` or `no rule found`. <!-- test: packages/cli/tests/search-rerank.test.ts::an unavailable or unloadable reranker leaves the answer as it was -->

Technical summary: new `kibi.search-rerank.v1` capability in the plugin SDK and a bundled `@getkibi/plugin-search-rerank`, asked only when a meaning ranking was fused. The model (mixedbread-ai/mxbai-rerank-xsmall-v1, int8, about 96 MB with its tokenizer) is pinned to one revision, verified by SHA-256 and cached per user. The runtime (onnxruntime-node 1.31.1, verified by sha512 before unpacking, no install scripts) is a download of about 115 MB of which 26 to 48 MB are kept for the platform; Intel Macs have no build and rank as before. `kibi doctor` reports the reranker's state. The lists of CI and test-run environment variables moved to `@getkibi/plugin-sdk/automation-env`, which `@getkibi/agent-core` now depends on and re-exports, so a plugin needs only the SDK.
