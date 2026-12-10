---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: behaviour -->

**Agents ask less when a change stays inside what the person said.** The session brief and the `kibi-usage` and `kibi-decisions` skills now treat a request as a question only when it would make a recorded rule false or defeat its why. A change the rule's why allows that only goes past words nobody said, such as a list the person left open or an operation the rule's test does not cover, is a task: the agent makes it and corrects the record's wording.

`kb_record` and `kb_upsert` add a note to `nextActions` and `warnings` when a requirement's statement says "only", "solely", "exclusively", "nothing but", "nothing else" or "no other" and the person's words cited as `origin.ref` (a `human` origin) contain none of them, so the agent writes the statement in the person's scope. The write still succeeds, and an update that leaves the statement unchanged adds no note. The new `closing-words.ts` module holds the check.
