---
"@getkibi/cli": patch
---

<!-- release: new -->

**Warnings keep stopgaps from being lost.** The stopgap note quotes the right sentence, and rewriting a reason so that it drops a stopgap now warns.

The note for a reason that reads like a stopgap now quotes every sentence that matches, up to two, strongest cue first, instead of the first sentence that contains a weak cue such as "until". `kb_upsert` also warns when an update rewrites a requirement's reason, the requirement has no `rests_on`, and the old reason had a stopgap sentence the new one no longer contains: the warning quotes the dropped sentence so it can be recorded in `rests_on` or cited as no longer holding.
