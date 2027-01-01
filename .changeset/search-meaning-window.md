---
"@getkibi/agent-core": minor
"@getkibi/plugin-search-rerank": minor
"@getkibi/plugin-sdk": minor
"@getkibi/cli": minor
---

<!-- release: behaviour -->

**Decisions found by meaning alone reach the ten leading search cards, the ones a reranker reads.** Up to three of those places go to the current decisions closest in meaning, even one that shares no word with the question. Without a reranker they are places 8 to 10, so such a card shows when `limit` is 8 or more (the default is 5); a reranker can also move it up.

- The first seven cards of the ranking keep their places. <!-- test: packages/cli/tests/decision-slotting.test.ts::keeps seven cards, then three by meaning -->
- A superseded, retired or other-scope decision is never placed this way. <!-- test: packages/cli/tests/decision-slotting.test.ts::leaves out decisions that cannot govern -->
- A search without a meaning ranking is ranked as before. <!-- test: packages/cli/tests/search-rerank-route.test.ts::keeps a window place for a decision found by meaning alone -->
- The reranker also reads a clear first ranking when the decision closest in meaning is outside its first three cards. <!-- test: packages/plugin-search-rerank/tests/plugin.test.ts::reads a clear first stage again when meaning disputes it -->
- The reranker judges a card found by meaning by its place in the meaning ranking, and never lower than by its first-stage signals. <!-- test: packages/plugin-search-rerank/tests/policy.test.ts::never loses what the first stage gave it, nor passes the best score -->
- A question that shares no word with any decision can now list up to three cards, marked close in meaning, as hints only: the search still answers and records itself as abstained, names no governing requirement and asks nothing about them. <!-- test: packages/cli/tests/search-rerank-route.test.ts::answers an abstention as one, with the cards as hints only -->

Technical summary: `SearchRerankInput` adds `contested`, candidates add `injected` and `vector`, and retrieval takes `include`.
