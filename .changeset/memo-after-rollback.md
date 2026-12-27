---
"@getkibi/core": patch
---

<!-- release: fix -->

**A rolled-back change no longer answers later reads.** An entity read inside a transaction that was rolled back could be served from the memo to the next transaction that reached the same store generation. <!-- test: packages/core/tests/entity_memo.plt::memo_never_serves_an_entity_of_a_rolled_back_transaction -->
