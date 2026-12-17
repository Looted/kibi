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

**`kb_record` reads a reason sent inside `properties`.** `why` and `dropsReason` found in `properties` are moved to the top level and listed in `aliasesApplied`, instead of the record being refused as missing its reason. `kb_upsert` still refuses them as misplaced, and the "Corrected input" it shows is now the input as sent, with the field moved in the retry.
