---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-claude": patch
"kibi-zcode": patch
"kibi-vibe": patch
"kibi-antigravity": patch
"@getkibi/opencode": patch
---

<!-- release: fix -->

**`kb_upsert` and `kb_validate_upsert` accept a link-only write.** `properties` is no longer required, so a write that only adds relationships needs just `type` and `id`.
