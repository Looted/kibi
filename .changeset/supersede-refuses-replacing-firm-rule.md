---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: behaviour -->

**A firm requirement can no longer be replaced without the person's words.** `kb_supersede` now checks the requirement being replaced, not only the new one: replacing a firm rule, or writing a firm replacement, is refused with `firm_without_human_words` unless `origin.ref` quotes the person.
