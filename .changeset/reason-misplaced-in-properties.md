---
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

**A `why` or `dropsReason` sent inside `properties` is refused as misplaced.** `kb_upsert` and `kb_record` used to report such a reason as missing when it superseded a requirement (the reason was sent, only in the wrong place) and as an unknown property otherwise. The refusal now says that `why` and `dropsReason` belong at the top level of the input, not in `properties`, and shows the same input with the field moved. This check runs before the supersede-reason rule.
