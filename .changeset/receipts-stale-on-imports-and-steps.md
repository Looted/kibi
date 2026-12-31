---
"@getkibi/cli": minor
"@getkibi/core": minor
---

<!-- release: behaviour -->

**A receipt goes stale when an import or a proof step changes.** A change to a file that the proved code imports or reads, ignored files included, now makes the receipt stale, and so does a change to the test's proof steps. <!-- test: packages/cli/tests/consumer/proof-staleness.test.ts::a file the proved code imports or reads changes, ignored ones included --> <!-- test: packages/cli/tests/consumer/proof-staleness.test.ts::the test's proof steps change -->

Technical summary:

- Imports are followed through relative paths, re-exports, `import()` and `require.resolve` calls, `.d.ts` type files and literal file paths; a path computed at run time is not seen, and a link that leads out of the workspace is not followed.
- Receipts written before this release stay current on their old binding until a newer receipt replaces it or they expire, at most seven days after they were written.
