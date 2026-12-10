---
"@getkibi/agent-core": patch
"@getkibi/cli": patch
"@getkibi/mcp": patch
"@getkibi/runtime": patch
"kibi-claude": patch
"@getkibi/codex": patch
"@getkibi/cursor": patch
"kibi-zcode": patch
"kibi-antigravity": patch
"kibi-vibe": patch
---

<!-- release: new, highlight -->

**A firm requirement now comes with the other rules on its code path.** `kb_query`, `kb_search` (when its first result is a firm requirement) and `kb_review_firm_edit` list up to five other current requirements linked to the same code path, each with its reason, and ask that one question to the person name every one the change touches. Nothing is added when there are none.

The code path is the file the firm requirement's symbols are in, plus the symbols its code calls and the settings it reads. The rows are ranked as the read hooks rank theirs, the listing stays within 1,500 characters, and the result carries it as `otherRules` plus an `ask_person` entry in `nextActions`. The session brief, the `kibi-usage` and `kibi-decisions` skills and the Antigravity rules say that a question names every recorded rule the change touches.

Technical summary: `otherRulesOnCodePath` in `read-context.ts` reuses the whole-file and called-symbol candidates of the read rows; `readEntitySummary` takes `{ doubt: false }` to skip Git reads for the listed rows, and `workspaceKnowledgeIndex` shares the manifest index with `linkedCodeOf`. The envelope lifts `nextActions` of `kb_query` and `kb_review_firm_edit` as it does for `kb_search`.

A requirement linked only to a setting the code reads counts too: a setting read by the firm requirement's own symbols is listed first (source `setting`), one read elsewhere in the same files comes after the rest. `kibi query <type> --id <id>` prints the same `otherRules` and `nextActions` as `kb_query`: as a JSON object with `entities`, `otherRules` and `nextActions` when there are other rules, a listing after the table otherwise.
