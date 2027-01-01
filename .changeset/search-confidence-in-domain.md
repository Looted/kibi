---
"@getkibi/plugin-search-rerank": minor
"@getkibi/plugin-sdk": minor
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**The search confidence label is calibrated against the knowledge base's own requirements.** The first search of a changed knowledge base is labelled too, and naming the files you are working on can raise a label. A file is named by its path from the workspace root, or an absolute path inside it.

- A search is labelled before the knowledge base's own scores are computed. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::labels from the prior at once and from the knowledge base later -->
- The scores compare requirement titles with requirements of other areas, not unrelated questions. <!-- test: packages/plugin-search-rerank/tests/pseudo-nulls.test.ts::pairs each probe with three requirements of other areas -->
- Until at least ten of those scores exist, a fixed prior is used. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::keeps the prior while there are too few pseudo-null scores -->
- A requirement implemented in a named file raises `low confidence` to `weak` when it is among the three leading cards. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::lifts low confidence for a linked leading card only -->
- It raises `weak` to `governing` only when it is the first card and the no-rule probability is below 0.5. <!-- test: packages/plugin-search-rerank/tests/anchor.test.ts::lifts weak to governing only for the first card, leaning that way -->
- A file name that isn't its path from the workspace root, part of a path or a file outside the workspace raises nothing; a file at the root is named by its bare name. <!-- test: packages/plugin-search-rerank/tests/anchor.test.ts::links nothing for a basename or a partial path -->
- A file with no linked requirement never lowers a label. <!-- test: packages/plugin-search-rerank/tests/anchor.test.ts::never lowers a band for a missing link -->

Technical summary: the confidence model has five features and new frozen parameters (`assets/s4-bands.json`). `SearchRerankInput` adds `workspaceRoot` and `contextPaths`, and candidates carry `folded`. `candidatesFor(query)` was removed from `SearchRerankInput` in favour of `requirements()`, so third-party providers must update.
