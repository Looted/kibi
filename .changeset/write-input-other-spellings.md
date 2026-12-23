---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"@getkibi/agent-core": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"@getkibi/opencode": patch
"kibi-claude": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: fix -->

**Writes spelled another of Kibi's ways are now read.** `kb_upsert` now takes any entity field sent beside `properties`, prose beside or inside the wrong object, `statement` and `drops_reason`, and `file` for `sourceFile` (and the reverse in `kb_record`), and records what the canonical input records. <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::requirement fields beside properties are read into it --> <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::prose in properties is the document body --> `kb_delete`, `kb_supersede` (including `saidBy` and `quote` for its `origin`) and `kb_review_firm_edit` take their equivalent forms too, and the agent hooks read such a call the way the write does. <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::an empty list beside a filled one is absent from kb_delete --> <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::kb_supersede takes restsOn as rests_on --> <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::one flat review is reviews: [it] --> One value given twice is read once and the dropped copy is listed. Two forms with different values are refused, naming both, and write nothing. <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::camelCase fact fields are their snake_case fields -->

Technical summary: the readings are listed in `aliasesApplied` on the CLI JSON route and MCP. When a retry leaves out or replaces a value the caller sent, the refusal names it. <!-- test: packages/mcp/tests/server/input-forms-consumer.test.ts::keeps or names each value sent, for each operation that recovers input --> The messages for an unknown `test` in `kb_record`, and for `kb_delete` and `kb_apply_plan` input errors, say what to pass. The bundled skills give the CLI route for tools a session does not list.
