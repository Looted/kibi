---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`plannedFacts` keep their `document`.** `kb_upsert` and `kb_supersede` now write the `document` of each planned fact instead of dropping it.
