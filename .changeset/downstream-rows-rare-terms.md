---
"@getkibi/agent-core": patch
---

<!-- release: behaviour -->

**Downstream requirement rows ignore words most of the module's rules share.** A rule from a file that imports the one you read or edit is shown only when it shares a word with your code that is not common to the module, so a generic word such as "document" no longer lets unrelated rules in or lets them outrank the one that matters.

A word is common when it appears in more than half of the current firm requirements implemented by linked code in the module of the code in view (its directory) and the files that import it directly, once there are at least three such rules. Rules elsewhere in the index do not count. Common words neither pass the relevance floor nor add to a rule's score, but only while some rule still shares another word: when none does, every shared word counts as before, and when the code in view has no words nothing is filtered. The fan-in caps still count every importer whose rules share any word with the code in view, so widely imported files stay quiet.
