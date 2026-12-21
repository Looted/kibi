---
"@getkibi/cli": patch
---

<!-- release: internal -->

**Advance full-KB indexed projection by consumed IDs.** `queryEntityChunks` forwards the total matched IDs consumed across chunks when reported by the port, and `loadIndexedEntityProjection` advances its offset by `consumed` so an indexed ID without an entity neither re-reads earlier rows nor fails as an incomplete page.
