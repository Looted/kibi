---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kb_supersede` honours `dropsReason`.** A reason for dropping an assumption or relationship of the replaced requirement is now applied and noted in the plan, as it already was in `kb_upsert`.
