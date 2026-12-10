---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
---

<!-- release: behaviour -->

**Read rows carry their reason, and called rows count toward the row cap.** Every row a read or search hook shows now ends with `; why: <the sentence of the recorded reason that states its purpose>`, cut on a word boundary at about 120 characters (titles at about 60), so an agent sees why a rule exists and not only that it does. The purpose sentence is the first one that says what the rule is for ("is there to", "so that", "to bound", "to prevent" and the like), so a backstory that opens the reason is skipped, even when it fills the excerpt the summary keeps (the summary now carries the purpose sentence of the whole reason as `why.purpose`); without such a sentence it is the first one. A row without a recorded reason is unchanged.

Rows for code the lines in view call, or for a setting they read, now count toward the same cap as the rows of the code in view: three rows per event, five for a whole file. They are chosen in this order: firm rows of the focused symbol, settings read on the lines in view, functions called on them, the other rows of the code in view; a whole-file read uses the same order, with every line in view. A called row names its file by base name (`via maxRefundsPerDay (billing.config.ts)`). The event limits rise from 700 to 1,000 characters (1,100 to 1,500 for a whole file) so three rows with reasons fit; the session's 10 rows and 2,300 characters are unchanged. A requirement the lines in view reach through a call or a setting is shown within the event limits even when the session's characters are spent, like a requirement of a symbol in view.

Technical summary: `rowText` in `read-context.ts` builds the row with `cutWords` and the first sentence of the reason; `appendRows` replaces `appendCalledRows` and takes in-view and called candidates in one ordered list, sharing the event's remaining characters evenly among the rows still to come; `describeEntity` takes an optional title length.
