---
"@getkibi/core": patch
---

<!-- release: performance -->

**Large proof runs recompute less.** With 33,000 distinct inputs against a memo of 32,768, a second pass recomputed 413 of them instead of all 33,000 (76 ms instead of 486 ms).

Technical summary: a full memo gives up one entry picked at random instead of emptying itself. <!-- test: packages/core/tests/requirement_proof.plt::pure_memo_does_not_clear_everything_when_full -->
