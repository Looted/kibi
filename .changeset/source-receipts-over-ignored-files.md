---
"@getkibi/cli": patch
"@getkibi/core": patch
---

<!-- release: fix -->

**A source proof receipt goes stale when a Git-ignored file its binding covers changes.** The workspace snapshot leaves ignored files and `docs/` out, so it no longer vouches for a test that reads the project: its receipt has to match the current binding, also in `strict-snapshot` mode. The binding covers the files listed for its reader, or the source file of the code symbol it reads, not what that file imports. Receipts of other tests are judged as before. A checkout where such a file is missing or generated differently shows the receipt as stale until the test is proven there. <!-- test: packages/cli/tests/consumer/source-receipt-ignored-files.test.ts::goes stale when the Git-ignored file it read changes (per-contract) -->
