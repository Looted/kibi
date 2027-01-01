---
"@getkibi/cli": minor
"@getkibi/runtime": patch
"@getkibi/mcp": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
"@getkibi/opencode": patch
"@getkibi/pi": patch
"@getkibi/openclaw": patch
"@getkibi/dsh": patch
---

<!-- release: behaviour -->

**`kb_record` takes a short `title`.** Pass a name for the rule and `kb_record` records it, trimmed, and builds the id from its words; left out, the title is derived from the statement as before. A `title` sent to `kb_record` was ignored until now. <!-- test: packages/cli/tests/consumer/derived-titles.test.ts::kb_record takes the title the caller passes and names the id from it -->

`kb_record`, `kb_upsert` and `kb_supersede` now warn, and still write, when a requirement's title is over 100 characters. <!-- test: packages/cli/tests/consumer/quality-warnings.test.ts::a title over 100 characters is written and warned on by upsert, record and supersede -->
