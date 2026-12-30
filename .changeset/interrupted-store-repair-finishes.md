---
"@getkibi/core": patch
---

<!-- release: fix -->

**An interrupted branch store repair is finished.** A repair of a doubled snapshot that stops before the clean snapshot is written is completed and reported by a later attach. <!-- test: packages/core/tests/kb.plt::attach_finishes_an_interrupted_repair -->

Technical summary: a pending record is written before the repair and removed only once no journal is left, so a flush that keeps the journal is retried. <!-- test: packages/core/tests/kb.plt::attach_keeps_checking_until_the_clean_snapshot_is_written -->
