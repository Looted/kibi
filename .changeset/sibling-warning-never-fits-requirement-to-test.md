---
"@getkibi/cli": patch
"@getkibi/mcp": patch
---

<!-- release: fix -->

**The `kb_upsert` sibling warning no longer asks for a requirement to be rewritten to a new value.** <!-- test: packages/cli/tests/consumer/stale-siblings.test.ts::the dry run of a shared value lists the siblings without writing --> It says a requirement changes only for what the person stated, and every step it lists is a `kb_query` that reads the sibling. <!-- test: packages/cli/tests/consumer/stale-siblings.test.ts::the dry run of a shared value lists the siblings without writing -->
