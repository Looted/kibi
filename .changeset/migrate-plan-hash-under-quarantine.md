---
"@getkibi/cli": patch
---

<!-- release: fix -->

**The `kibi migrate` plan hash holds still while a source is quarantined.** Every read took the quarantined file for a new change and synced again, which moved the KB snapshot and with it the hash you had to approve. <!-- test: packages/cli/tests/consumer/store-freshness.test.ts::prints the same plan hash for the same inputs -->
