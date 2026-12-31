---
"@getkibi/plugin-search-rerank": minor
"@getkibi/plugin-sdk": minor
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**The search confidence label is calibrated against the knowledge base's own requirements.** The first search of a changed knowledge base is labelled too, and naming the files you are working on can raise a label.

- A search is labelled before the knowledge base's own scores are computed. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::labels from the prior at once and from the knowledge base later -->
- The scores compare requirement titles with requirements of other areas, not unrelated questions. <!-- test: packages/plugin-search-rerank/tests/pseudo-nulls.test.ts::pairs each probe with three requirements of other areas -->
- A leading requirement implemented in a named file raises the label. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::reads the cards in their new order -->
- A file with no linked requirement never lowers a label. <!-- test: packages/plugin-search-rerank/tests/anchor.test.ts::never lowers a band for a missing link -->

Technical summary: the confidence model has five features and new frozen parameters (`assets/s4-bands.json`). `SearchRerankInput` replaces `candidatesFor(query)` with `requirements()` and adds `contextPaths`; candidates carry `folded`.
