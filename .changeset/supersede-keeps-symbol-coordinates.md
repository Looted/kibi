---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A symbol re-pointed by `kb_supersede` keeps its source coordinates.** The command syncs the symbols it moved right after the write, so their source file and line are not left empty until the next sync.
