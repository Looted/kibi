---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**A `Why this changed` section is kept as written, and the staged gate checks the supersede reason.** `kb_upsert` and `kb_supersede` no longer fold that section into `Why`, and `kibi check --staged` now reports a staged requirement that replaces another without a reason, which the consistency gates used to let through.
