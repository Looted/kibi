---
"@getkibi/agent-core": patch
---

<!-- release: behaviour -->

**Downstream requirement rows ignore words most of the module's rules share.** A rule from a file that imports the one you read or edit is shown only when it shares a word with your code that is not common to the module, so a generic word such as "document" no longer lets unrelated rules in or lets them outrank the one that matters.

A word is common when it appears in more than a third of the candidate firm requirements, once there are at least six candidates; below that nothing is common. It then neither passes the relevance floor nor adds to a rule's score. When every word of the code in view is common, all shared words count as before, and when the code in view has no words nothing is filtered.
