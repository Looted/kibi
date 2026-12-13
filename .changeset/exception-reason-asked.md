---
"@getkibi/agent-core": patch
"@getkibi/cli": minor
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**A requirement that leaves something out of its rule now gets a required step asking for the person's reason.** When `kb_record` or `kb_upsert` writes a statement with a sentence such as "existing bins are left untouched", "except …", "apart from …", "other than …", "excluding …", "does not apply to …" or "leave … as it is", and the requirement's `rests_on` holds nothing the person said about it, the result carries a required `kb_upsert` next action that quotes that sentence and asks for their reason for leaving it out (how many, whose, for how long, who handles it), to be recorded in `rests_on` in their words. A `rests_on` entry counts only when it occurs in the words cited in `origin.ref` and shares at least two meaningful words with the sentence; a fact the agent read in the code does not. A write that sets neither the statement nor `rests_on`, and a requirement the agent chose itself, are not asked. The `kibi-usage` skill now says an exception's reason belongs in `restsOn`.
