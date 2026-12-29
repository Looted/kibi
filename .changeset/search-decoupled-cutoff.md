---
"@getkibi/agent-core": minor
"@getkibi/cli": minor
"@getkibi/runtime": patch
"@getkibi/mcp": patch
---

<!-- release: performance -->

**Focused `kb_search` candidate pools via decoupled fusion floor and score-dropoff pruning.** `kb_search` now filters low-similarity vector noise (`< 0.42`) out of RRF fusion when word matches exist while keeping the advisory meaning-hints list at `0.27`, and prunes trailing candidates below `82%` of the top fused score—cutting `11+` candidate pools from `100%` to `0%–19%` and improving top-1 accuracy by `+2` to `+15` points across 207 dev queries (`kibi-repo-gold`, `align-dev`, `ikbr-dev`) while preserving `60%` hints recall on `kibi-hints-gold`. <!-- test: packages/agent-core/tests/retrieval.test.ts::minVectorScore keeps weak vectors out of RRF when words match, and minScoreRatio prunes trailing noise -->

### Technical summary

- Added optional `minVectorScore` and `minScoreRatio` controls to `RetrievalContext` in `@getkibi/agent-core/retrieval` (`retrieve()`), preserving backward compatibility for callers that omit them and falling back to `MIN_MEANING_SCORE` when no word matched.
- Exported `FUSION_MIN_MEANING_SCORE = 0.42` and `SCORE_DROPOFF_RATIO = 0.82` in `packages/cli/src/decision-search.ts` and wired them into `searchDecisions()` alongside the existing recorded limits (`MEANING_LIST_MIN_SCORE = 0.27`, `MEANING_WEIGHT = 0.5`, `DECISION_CARD_LIMIT = 5`, `MEANING_LIST_LIMIT = 7`, `WEAK_COVERAGE = 0.5`). <!-- test: packages/cli/tests/decision-search.test.ts::the limits are the recorded ones -->
