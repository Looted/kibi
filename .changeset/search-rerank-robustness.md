---
"@getkibi/plugin-search-rerank": patch
"@getkibi/plugin-sdk": patch
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**The search reranker copes with slow, failed and concurrent runs.** A third-party rerank provider may now move only the ten leading cards unless it declares a `limit`, and a question too long for the model is left as ranked. A loaded model is released after ten idle minutes.

- An order that moves a card past the provider's limit is refused. <!-- test: packages/cli/tests/search-rerank-route.test.ts::refuses an order that moves a card past the provider's limit -->
- The order of a `kept` answer is ignored. <!-- test: packages/cli/tests/search-rerank-route.test.ts::ignores the order of a kept answer -->
- A question of more than 96 model tokens is neither reordered nor labelled. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::leave a question that is too long as it was, unlabelled -->
- Only one process holds the download lock, however many start at once. <!-- test: packages/plugin-search-rerank/tests/store.test.ts::has one holder when many processes find it stale or free -->
- A download that is still receiving is never taken for dead. <!-- test: packages/plugin-search-rerank/tests/store.test.ts::is kept fresh by a download that is still receiving -->
- An interrupted download leaves no partial file behind. <!-- test: packages/plugin-search-rerank/tests/store.test.ts::leaves no part file when a body breaks off -->
- A finished runtime install is never removed by another installer. <!-- test: packages/plugin-search-rerank/tests/runtime-store.test.ts::keeps the install that finished first -->
- A failed confidence-label job is not started again for six hours. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::do not start a failed null job again before its retry time -->
- A failed model load is tried again by a later search. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::load the model again after a failed load -->

Technical summary: the lock is taken with an exclusive create and a stale one is broken under an exclusive directory; holders refresh it as they work; `searchRerank` capabilities may declare `limit`; pruning of probe results counts only finished results; entry paths are checked while the runtime is unpacked.
