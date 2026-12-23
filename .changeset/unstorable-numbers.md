---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A number the store cannot hold is refused by name.** <!-- test: packages/cli/tests/consumer/unstorable-numbers.test.ts::upsert refuses %s (%s) %s as not retryable --> `kibi upsert` refuses an infinity, or an integer too large to be exact, with `retryable: false`. <!-- test: packages/cli/tests/consumer/unstorable-numbers.test.ts::upsert refuses %s (%s) %s as not retryable --> `kibi sync` quarantines only the Markdown file that holds such an integer. <!-- test: packages/cli/tests/consumer/unstorable-numbers.test.ts::sync quarantines a source holding an unsafe integer and compiles the rest -->
