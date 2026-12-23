---
"@getkibi/cli": patch
---

<!-- release: fix -->

**A number the store cannot hold is refused by name.** `kibi upsert` refuses an infinity, or an integer too large to be exact, with `retryable: false`. <!-- test: packages/cli/tests/consumer/unstorable-numbers.test.ts::upsert refuses %s (%s) %s as not retryable -->
