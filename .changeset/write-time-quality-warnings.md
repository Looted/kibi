---
"@getkibi/cli": minor
"@getkibi/mcp": patch
---

<!-- release: behaviour -->

**`kb_upsert` and `kb_record` warn about knowledge that reads badly later, and still write it.** A write is warned on when a title is cut off or was shortened, when a fact title is a key and a value or a clause number, when a requirement holds four or more must, never, always or shall or five or more sentences, and when a scenario or test is linked to four or more current requirements. A new or restated requirement also gets up to three current requirements that search puts closest to it, to check for a duplicate. <!-- test: packages/cli/tests/consumer/quality-warnings.test.ts::a cut title, a bundled statement, a near duplicate and a shared test are warned on and written -->
