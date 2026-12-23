---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: performance -->

**Faster `review-firm-edit` on large knowledge bases.** `kibi review-firm-edit` and `kb_review_firm_edit` read the knowledge base in batched git calls and once per call, instead of once per file and per verdict. On Kibi's own knowledge base (about 8,500 files), a dry run of one sibling-rule verdict went from 567 seconds to 4 seconds, and 35 verdicts take under 20 seconds.

A staged review reads the Git index's knowledge the same batched way. Other commands that read the Git blobs of a change now read them in the same size-bounded batches.
