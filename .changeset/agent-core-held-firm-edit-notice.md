---
"@getkibi/agent-core": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-vibe": patch
---

<!-- release: internal -->

**Firm-edit notice wording for a held edit.** `firmEditNotice` takes a `held` flag in place of `appliedAlready`, and `settleFirmRequirements` returns whether the mark was written. The Cursor, ZCode and Vibe hook bundles are rebuilt with them; their behaviour is unchanged.
