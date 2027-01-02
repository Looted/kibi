---
"@getkibi/cli": patch
"@getkibi/mcp": patch
---

<!-- release: fix -->

**Values that differ only in symbols get their own fact ids.** Modeled claims whose values differ only in symbols, such as `a+b` and `a*b` or `^^` and `**`, now get different fact ids instead of overwriting each other. Ids for values made only of letters, digits, spaces, dots, underscores and hyphens do not change, and a claim modeled again keeps the id of the fact that already holds the same value. <!-- test: packages/cli/tests/utils/strict-modeling.test.ts::values that differ only in symbols get different ids -->
