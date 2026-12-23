---
"@getkibi/cli": patch
---

<!-- release: behaviour -->

**Sync sets aside a test whose committed proof receipts were rewritten.** `kibi sync` compares a test's receipts with the last commit and quarantines the file when one was changed, or removed with nothing as new left; restore it with `git checkout HEAD -- <file>`. A test document that was moved is compared with the file that held the same test.

- The quarantined test keeps its last compiled receipts, every other source compiles, and `kibi status` and `kibi check` report it (`PROOF_RECEIPT_HISTORY_REWRITTEN`). <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::kibi sync quarantines a test whose committed receipt history was rewritten -->
- The baseline is Git, not the compiled store, so discarding a receipt that was never committed syncs cleanly. <!-- test: packages/cli/tests/consumer/phase1-storage-sandbox-and-rebase.test.ts::kibi sync accepts the committed receipts after an uncommitted one is discarded -->
- Proof ingest, compaction and pruning, which keep a newer receipt, are accepted.
