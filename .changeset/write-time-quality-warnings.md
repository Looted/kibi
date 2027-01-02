---
"@getkibi/cli": minor
"@getkibi/mcp": patch
---

<!-- release: behaviour -->

**`kb_upsert` and `kb_record` warn about knowledge that reads badly later, and still write it.** A write is warned on when a title is cut off, when a fact title is a key and a value or a clause number, when a requirement holds four or more must, never, always or shall or five or more sentences, and when a scenario or test is linked to four or more current requirements. A new requirement (from `kb_record`, `kb_upsert` or `kb_supersede`) also gets up to three current requirements closest in words to it, to check for a duplicate; updates and plan steps are not compared, and past two seconds the warning says the list was skipped and names `kb_search`. <!-- test: packages/cli/tests/consumer/quality-warnings.test.ts::a cut title, a bundled statement, a near duplicate and a shared test are warned on and written -->
