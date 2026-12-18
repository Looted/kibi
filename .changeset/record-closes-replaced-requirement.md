---
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
---

<!-- release: fix -->

**`kb_record` with `supersedes` closes the replaced requirement.** The replaced requirement no longer stays open (`superseded-requirement-open`); when it is firm and the call carries no words of the person to close it, the result returns the `kb_upsert` call that closes it, with a placeholder for those words.
