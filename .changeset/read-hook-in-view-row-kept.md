---
"@getkibi/agent-core": patch
---

<!-- release: fix -->

**A read hook no longer drops the rule that governs the code in view.** A requirement that a symbol in view implements, and that the session has not shown yet, is now shown even when earlier hooks spent the session's character budget; only the event's own limits apply. When rows tie, a requirement with `rests_on` comes before one without.

Before, a later whole-file read of a config file could show only another requirement that sorted first by id and omit the firm requirement with `rests_on` that governs it. The session's character budget still limits the busy-file line and the hint, and the session's 10-row cap and the once-per-session rule are unchanged. Every host that builds read rows through the shared composer gets the change.
