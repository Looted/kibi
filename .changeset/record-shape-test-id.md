---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: fix -->

**The `kb_record` line in the session instructions says what `test` takes.** `test` is shown as `TEST-id`, so an agent that never opens the full schema passes a TEST entity id instead of a file path. The gloss comes from the operation schema, and the field description says the same.
